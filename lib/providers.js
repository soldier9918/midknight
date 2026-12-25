// Direct adapters for each maker's own API.
// submit(model, input, key) returns either { task } (async, poll later) or { outputs } (finished now).
// poll(model, task, key) returns { status: 'running' } | { status: 'completed', outputs } | { status: 'failed', error }.
// An output is { url } | { b64, mime } | { hex, mime } — the server copies it to its own storage.
'use strict';
const media = require('./media');

const BASE = {
  byteplus: process.env.ARK_BASE || 'https://ark.ap-southeast.bytepluses.com/api/v3',
  kling: process.env.KLING_BASE || 'https://api-singapore.klingai.com',
  dashscope: process.env.DASHSCOPE_BASE || 'https://dashscope-intl.aliyuncs.com/api/v1',
  minimax: process.env.MINIMAX_BASE || 'https://api.minimax.io',
  openai: process.env.OPENAI_BASE || 'https://api.openai.com/v1',
  google: process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com/v1',
  bfl: process.env.BFL_BASE || 'https://api.bfl.ai/v1',
  tripo: process.env.TRIPO_BASE || 'https://api.tripo3d.ai/v2/openapi',
};

class ProviderError extends Error { constructor(m, status = 502) { super(m); this.status = status; } }

async function call(url, { key, auth = 'bearer', method = 'GET', body, form, headers = {} }) {
  const h = { ...headers };
  if (auth === 'bearer') h.Authorization = 'Bearer ' + key;
  if (auth === 'x-key') h['x-key'] = key;
  if (auth === 'goog') h['x-goog-api-key'] = key;
  if (body) h['Content-Type'] = 'application/json';
  let r;
  try { r = await fetch(url, { method, headers: h, body: form || (body ? JSON.stringify(body) : undefined) }); }
  catch (e) { throw new ProviderError('Could not reach the provider: ' + e.message); }
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { message: text.slice(0, 300) }; }
  if (!r.ok) {
    const msg = j?.error?.message || j?.message || j?.base_resp?.status_msg || j?.detail || j?.code || `HTTP ${r.status}`;
    throw new ProviderError(`${typeof msg === 'string' ? msg : JSON.stringify(msg)} (provider HTTP ${r.status})`);
  }
  return j;
}
const num = v => (v === '' || v == null ? undefined : Number(v));
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null));
const list = v => (Array.isArray(v) ? v : v ? [v] : []);

/* ---------- ByteDance (BytePlus ModelArk) ---------- */
const byteplusVideo = {
  async submit(m, inp, key) {
    const run = m.run, content = [{ type: 'text', text: inp.prompt }];
    if (inp.image) content.push({ type: 'image_url', image_url: { url: await media.dataUrl(inp.image) }, ...(inp.last_image ? { role: 'first_frame' } : {}) });
    if (inp.last_image) content.push({ type: 'image_url', image_url: { url: await media.dataUrl(inp.last_image) }, role: 'last_frame' });
    const body = clean({ model: run.model, content, ratio: inp.ratio || (inp.image ? run.ratio : undefined), resolution: inp.resolution, duration: num(inp.duration), seed: num(inp.seed), watermark: false, generate_audio: run.audio ? inp.audio !== false : undefined });
    const j = await call(BASE.byteplus + '/contents/generations/tasks', { key, method: 'POST', body });
    if (!j.id) throw new ProviderError('No task id returned');
    return { task: j.id };
  },
  async poll(m, id, key) {
    const j = await call(BASE.byteplus + '/contents/generations/tasks/' + encodeURIComponent(id), { key });
    if (j.status === 'succeeded') return { status: 'completed', outputs: [{ url: j.content?.video_url }] };
    if (['failed', 'expired', 'cancelled'].includes(j.status)) return { status: 'failed', error: j.error?.message || 'Generation ' + j.status };
    return { status: 'running' };
  },
};
const seedream = {
  async submit(m, inp, key) {
    const imgs = await Promise.all(list(inp.images).map(media.dataUrl));
    const body = clean({ model: m.run.model, prompt: inp.prompt, image: imgs.length > 1 ? imgs : imgs[0], size: inp.size || '2K', seed: num(inp.seed), response_format: 'url', watermark: false });
    const j = await call(BASE.byteplus + '/images/generations', { key, method: 'POST', body });
    const outs = (j.data || []).map(d => (d.url ? { url: d.url } : d.b64_json ? { b64: d.b64_json, mime: 'image/jpeg' } : null)).filter(Boolean);
    if (!outs.length) throw new ProviderError(j.error?.message || 'No image returned');
    return { outputs: outs };
  },
};

/* ---------- Kling AI ---------- */
const klingPoll = async (m, id, key) => {
  const j = await call(BASE.kling + '/tasks?task_ids=' + encodeURIComponent(id), { key });
  const t = Array.isArray(j.data) ? j.data[0] : j.data;
  if (!t) return { status: 'running' };
  if (t.status === 'succeeded') return { status: 'completed', outputs: (t.outputs || []).filter(o => o.url && (!o.type || o.type === 'video' || o.type === 'image')).map(o => ({ url: o.url })) };
  if (t.status === 'failed') return { status: 'failed', error: t.message || 'Generation failed' };
  return { status: 'running' };
};
const klingSubmit = async (m, key, body) => {
  const j = await call(`${BASE.kling}/${m.run.path}`, { key, method: 'POST', body });
  if (!j.data?.id) throw new ProviderError(j.message || 'No task id returned');
  return { task: j.data.id };
};
const kling = {
  async submit(m, inp, key) {
    const k = m.run.kind;
    const settings = clean({ resolution: inp.resolution, duration: num(inp.duration), aspect_ratio: inp.aspect_ratio });
    const opt = s => (Object.keys(s).length ? { settings: s } : {});
    if (k === 'kling-t2v') return klingSubmit(m, key, { prompt: inp.prompt, ...opt(settings) });
    if (k === 'kling-i2v') {
      const contents = [{ type: 'prompt', text: inp.prompt }, { type: 'first_frame', url: await media.rawBase64(inp.image) }];
      if (inp.last_image) contents.push({ type: 'last_frame', url: await media.rawBase64(inp.last_image) });
      return klingSubmit(m, key, { contents, ...opt(settings) });
    }
    if (k === 'kling-omni') {
      const contents = [{ type: 'prompt', text: inp.prompt }];
      const imgs = list(inp.images);
      for (let i = 0; i < imgs.length; i++) contents.push({ type: 'refer_image', url: await media.rawBase64(imgs[i]), id: 'img' + (i + 1) });
      if (m.run.edit) {
        contents.push({ type: 'base_video', url: media.publicUrl(inp.video), id: 'video1' });
        settings.audio = inp.keep_audio === false ? 'native' : 'original';
      }
      return klingSubmit(m, key, { contents, ...opt(settings) });
    }
    if (k === 'kling-motion') {
      const contents = [];
      if (inp.prompt) contents.push({ type: 'prompt', text: inp.prompt });
      contents.push({ type: 'image', url: await media.rawBase64(inp.image) }, { type: 'video', url: media.publicUrl(inp.video) });
      return klingSubmit(m, key, { contents, settings: clean({ character_orientation: inp.character_orientation || 'video', resolution: inp.resolution, audio: inp.keep_audio === false ? 'off' : 'original' }) });
    }
    throw new ProviderError('Unknown Kling model kind');
  },
  poll: klingPoll,
};

/* ---------- Alibaba (Model Studio / DashScope) ---------- */
const dsSubmit = async (path, key, body) => {
  const j = await call(BASE.dashscope + path, { key, method: 'POST', headers: { 'X-DashScope-Async': 'enable' }, body });
  if (!j.output?.task_id) throw new ProviderError(j.message || 'No task id returned');
  return { task: j.output.task_id };
};
const dashscope = {
  async submit(m, inp, key) {
    const k = m.run.kind, VID = '/services/aigc/video-generation/video-synthesis';
    if (k === 'wan-media') {
      const mediaIn = [{ type: 'first_frame', url: await media.dataUrl(inp.image) }];
      if (inp.last_image) mediaIn.push({ type: 'last_frame', url: await media.dataUrl(inp.last_image) });
      return dsSubmit(VID, key, { model: m.run.model, input: { prompt: inp.prompt, media: mediaIn }, parameters: clean({ resolution: inp.resolution, duration: num(inp.duration), prompt_extend: inp.prompt_extend, seed: num(inp.seed), watermark: false }) });
    }
    if (k === 'wan3') {
      const mediaIn = [{ type: 'first_frame', url: await media.dataUrl(inp.image) }];
      if (inp.last_image) mediaIn.push({ type: 'last_frame', url: await media.dataUrl(inp.last_image) });
      // Resolution and duration are always sent, so what Alibaba bills matches what we charged
      return dsSubmit(VID, key, { model: m.run.model, input: clean({ prompt: inp.prompt, media: mediaIn }), parameters: clean({ resolution: inp.resolution || '720P', ratio: inp.ratio || 'adaptive', duration: num(inp.duration) || 5, audio: inp.audio !== false, prompt_extend: inp.prompt_extend !== false, seed: num(inp.seed), watermark: false }) });
    }
    if (k === 'wan-t2v') return dsSubmit(VID, key, { model: m.run.model, input: { prompt: inp.prompt }, parameters: clean({ resolution: inp.resolution, ratio: inp.ratio, duration: num(inp.duration), prompt_extend: inp.prompt_extend, seed: num(inp.seed), watermark: false }) });
    if (k === 'wan-imgurl') return dsSubmit(VID, key, { model: m.run.model, input: { prompt: inp.prompt, img_url: await media.dataUrl(inp.image) }, parameters: clean({ resolution: inp.resolution, duration: num(inp.duration), audio: inp.audio, prompt_extend: inp.prompt_extend, watermark: false }) });
    if (k === 'wan-image') {
      const content = [{ text: inp.prompt }];
      for (const im of list(inp.images)) content.push({ image: await media.dataUrl(im) });
      return dsSubmit('/services/aigc/image-generation/generation', key, { model: m.run.model, input: { messages: [{ role: 'user', content }] }, parameters: clean({ size: inp.size || '1K', n: 1, enable_interleave: false, prompt_extend: inp.prompt_extend, watermark: false }) });
    }
    throw new ProviderError('Unknown Wan model kind');
  },
  async poll(m, id, key) {
    const j = await call(BASE.dashscope + '/tasks/' + encodeURIComponent(id), { key });
    const o = j.output || {}, s = o.task_status;
    if (s === 'SUCCEEDED') {
      if (o.video_url) return { status: 'completed', outputs: [{ url: o.video_url }] };
      const imgs = (o.choices || []).flatMap(c => list(c.message?.content)).filter(c => c.image).map(c => ({ url: c.image }));
      return imgs.length ? { status: 'completed', outputs: imgs } : { status: 'failed', error: 'No output returned' };
    }
    if (['FAILED', 'CANCELED', 'UNKNOWN'].includes(s)) return { status: 'failed', error: o.message || o.code || 'Generation failed' };
    return { status: 'running' };
  },
};

/* ---------- MiniMax ---------- */
const mmCheck = j => { if (j.base_resp && j.base_resp.status_code !== 0) throw new ProviderError('MiniMax: ' + j.base_resp.status_msg); return j; };
const minimax = {
  async submit(m, inp, key) {
    if (m.run.kind === 'minimax-tts') {
      const j = mmCheck(await call(BASE.minimax + '/v1/t2a_v2', { key, method: 'POST', body: { model: m.run.model, text: inp.text, stream: false, voice_setting: clean({ voice_id: inp.voice_id, speed: num(inp.speed), vol: 1, pitch: num(inp.pitch) }), audio_setting: { format: inp.format || 'mp3' }, output_format: 'hex' } }));
      if (!j.data?.audio) throw new ProviderError('No audio returned');
      const fmt = inp.format || 'mp3';
      return { outputs: [{ hex: j.data.audio, mime: fmt === 'mp3' ? 'audio/mpeg' : fmt === 'wav' ? 'audio/wav' : 'audio/flac' }] };
    }
    const body = clean({ model: m.run.model, prompt: inp.prompt, first_frame_image: inp.image ? await media.dataUrl(inp.image) : undefined, resolution: inp.resolution, duration: num(inp.duration), prompt_optimizer: inp.prompt_optimizer });
    const j = mmCheck(await call(BASE.minimax + '/v1/video_generation', { key, method: 'POST', body }));
    if (!j.task_id) throw new ProviderError('No task id returned');
    return { task: j.task_id };
  },
  async poll(m, id, key) {
    const j = mmCheck(await call(BASE.minimax + '/v1/query/video_generation?task_id=' + encodeURIComponent(id), { key }));
    if (j.status === 'Fail') return { status: 'failed', error: 'Generation failed' };
    if (j.status !== 'Success') return { status: 'running' };
    const f = mmCheck(await call(BASE.minimax + '/v1/files/retrieve?file_id=' + encodeURIComponent(j.file_id), { key }));
    return f.file?.download_url ? { status: 'completed', outputs: [{ url: f.file.download_url }] } : { status: 'failed', error: 'No download link returned' };
  },
};

/* ---------- OpenAI ---------- */
const openai = {
  async submit(m, inp, key) {
    const opts = clean({ size: inp.size, quality: inp.quality, background: inp.background, output_format: inp.output_format });
    const fmt = inp.output_format || 'png';
    let j;
    if (m.run.kind === 'openai-image') {
      j = await call(BASE.openai + '/images/generations', { key, method: 'POST', body: { model: m.run.model, prompt: inp.prompt, n: 1, ...opts } });
    } else {
      const form = new FormData();
      form.append('model', m.run.model); form.append('prompt', inp.prompt);
      for (const [k, v] of Object.entries(opts)) form.append(k, String(v));
      let i = 0;
      for (const im of list(inp.images)) { const { buf, mime } = await media.buffer(im); form.append('image[]', new Blob([buf], { type: mime }), `image${++i}.${mime.split('/')[1] || 'png'}`); }
      j = await call(BASE.openai + '/images/edits', { key, method: 'POST', form });
    }
    const outs = (j.data || []).map(d => (d.b64_json ? { b64: d.b64_json, mime: 'image/' + (fmt === 'jpeg' ? 'jpeg' : fmt) } : d.url ? { url: d.url } : null)).filter(Boolean);
    if (!outs.length) throw new ProviderError('No image returned');
    return { outputs: outs };
  },
};

/* ---------- Google (Gemini API, Nano Banana) ---------- */
const google = {
  async submit(m, inp, key) {
    const parts = [{ text: inp.prompt }];
    for (const im of list(inp.images)) { const { buf, mime } = await media.buffer(im); parts.push({ inline_data: { mime_type: mime, data: buf.toString('base64') } }); }
    const image = clean({ aspectRatio: inp.aspect_ratio, imageSize: inp.image_size });
    const body = { contents: [{ parts }], generationConfig: { responseModalities: ['IMAGE'], ...(Object.keys(image).length ? { responseFormat: { image } } : {}) } };
    const j = await call(`${BASE.google}/models/${m.run.model}:generateContent`, { key, auth: 'goog', method: 'POST', body });
    const outs = (j.candidates?.[0]?.content?.parts || []).map(p => p.inlineData || p.inline_data).filter(Boolean).map(d => ({ b64: d.data, mime: d.mimeType || d.mime_type || 'image/png' }));
    if (!outs.length) throw new ProviderError(j.candidates?.[0]?.finishReason ? 'No image returned (' + j.candidates[0].finishReason + ')' : 'No image returned');
    return { outputs: outs };
  },
};

/* ---------- Black Forest Labs ---------- */
const bfl = {
  async submit(m, inp, key) {
    const body = { prompt: inp.prompt, ...clean({ seed: num(inp.seed) }) };
    const imgs = list(inp.images);
    if (imgs.length) { for (let i = 0; i < imgs.length; i++) body[i ? `input_image_${i + 1}` : 'input_image'] = await media.rawBase64(imgs[i]); }
    else { const [w, h] = String(inp.aspect || '1024x1024').split('x').map(Number); body.width = w; body.height = h; }
    const j = await call(`${BASE.bfl}/${m.run.path}`, { key, auth: 'x-key', method: 'POST', body });
    if (!j.polling_url) throw new ProviderError('No polling link returned');
    return { task: j.polling_url };
  },
  async poll(m, url, key) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !/(^|\.)bfl\.ai$/.test(u.hostname)) { if (!process.env.BFL_BASE) return { status: 'failed', error: 'Unexpected polling link' }; }
    const j = await call(url, { key, auth: 'x-key' });
    if (j.status === 'Ready') return { status: 'completed', outputs: [{ url: j.result?.sample }] };
    if (['Error', 'Failed', 'Content Moderated', 'Request Moderated', 'Task not found'].includes(j.status)) return { status: 'failed', error: j.status };
    return { status: 'running' };
  },
};

/* ---------- Tripo ---------- */
const tripo = {
  async submit(m, inp, key) {
    const body = { type: m.run.type, pbr: inp.pbr !== false };
    if (m.run.type === 'text_to_model') Object.assign(body, clean({ prompt: inp.prompt, negative_prompt: inp.negative_prompt }));
    else {
      const { buf, mime } = await media.buffer(inp.image);
      const form = new FormData();
      form.append('file', new Blob([buf], { type: mime }), mime === 'image/png' ? 'input.png' : 'input.jpg');
      const up = await call(BASE.tripo + '/upload', { key, method: 'POST', form });
      const token = up.data?.image_token || up.data?.file_token;
      if (!token) throw new ProviderError('Tripo upload failed');
      body.file = { type: mime === 'image/png' ? 'png' : 'jpg', file_token: token };
    }
    const j = await call(BASE.tripo + '/task', { key, method: 'POST', body });
    if (j.code && j.code !== 0) throw new ProviderError('Tripo: ' + (j.message || j.code));
    if (!j.data?.task_id) throw new ProviderError('No task id returned');
    return { task: j.data.task_id };
  },
  async poll(m, id, key) {
    const j = await call(BASE.tripo + '/task/' + encodeURIComponent(id), { key });
    const d = j.data || {};
    if (d.status === 'success') {
      const o = d.output || {};
      const outs = [o.pbr_model || o.model || o.base_model].filter(Boolean).map(url => ({ url, mime: 'model/gltf-binary', ext: 'glb' }));
      if (o.rendered_image) outs.push({ url: o.rendered_image });
      return outs.length ? { status: 'completed', outputs: outs } : { status: 'failed', error: 'No model returned' };
    }
    if (['failed', 'cancelled', 'banned', 'expired', 'unknown'].includes(d.status)) return { status: 'failed', error: 'Generation ' + d.status };
    return { status: 'running' };
  },
};

const ADAPTERS = { byteplus: { seedance: byteplusVideo, seedream }, kling, dashscope, minimax, openai, google, bfl, tripo };
function adapterFor(m) {
  const a = ADAPTERS[m.provider];
  return m.provider === 'byteplus' ? a[m.run.kind] : a;
}

module.exports = { adapterFor, ProviderError };
