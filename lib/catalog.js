// Midknight model catalog.
// Every model here runs on its maker's own API (adapters in lib/providers.js).
// `price` is what YOUR users pay in USD. The defaults are examples only: set your own in
// the Admin page (saved to data/prices.json) so you stay above each provider's cost.
'use strict';

const PROVIDERS = {
  byteplus: { name: 'ByteDance', env: 'ARK_API_KEY', console: 'https://console.byteplus.com/ark' },
  kling: { name: 'Kling AI', env: 'KLING_API_KEY', console: 'https://app.klingai.com/global/dev' },
  dashscope: { name: 'Alibaba', env: 'DASHSCOPE_API_KEY', console: 'https://modelstudio.console.alibabacloud.com' },
  minimax: { name: 'MiniMax', env: 'MINIMAX_API_KEY', console: 'https://platform.minimax.io' },
  openai: { name: 'OpenAI', env: 'OPENAI_API_KEY', console: 'https://platform.openai.com/api-keys' },
  google: { name: 'Google', env: 'GEMINI_API_KEY', console: 'https://aistudio.google.com/apikey' },
  bfl: { name: 'Black Forest Labs', env: 'BFL_API_KEY', console: 'https://dashboard.bfl.ai' },
  tripo: { name: 'Tripo', env: 'TRIPO_API_KEY', console: 'https://platform.tripo3d.ai' },
};

/* ---------- field helpers ---------- */
const F = {
  prompt: (o = {}) => ({ name: 'prompt', kind: 'text', long: true, required: true, label: 'Prompt', ...o }),
  image: (name, label, o = {}) => ({ name, kind: 'image', label, ...o }),
  images: (name, label, max, o = {}) => ({ name, kind: 'images', label, max, ...o }),
  video: (name, label, o = {}) => ({ name, kind: 'video', label, ...o }),
  sel: (name, label, options, o = {}) => ({ name, kind: 'select', label, options: o.required ? options : ['', ...options], ...o }),
  bool: (name, label, def, o = {}) => ({ name, kind: 'bool', label, def, ...o }),
  num: (name, label, o = {}) => ({ name, kind: 'number', label, ...o }),
  seed: () => ({ name: 'seed', kind: 'number', label: 'Seed', hint: 'Leave blank for random.' }),
};
const firstFrame = F.image('image', 'Image', { required: true, hint: 'The first frame of the video.' });
const lastFrame = F.image('last_image', 'Last frame', { hint: 'Optional. The video ends on this image.' });
const AR = ['16:9', '9:16', '1:1', '4:3', '3:4'];

/* ---------- video ---------- */
const seedance = (id, name, model, { audio = true, t2v = true } = {}) => {
  const res = F.sel('resolution', 'Resolution', ['480p', '720p', '1080p']);
  const dur = F.sel('duration', 'Duration', [4, 5, 8, 10, 12], { number: true, unit: 's' });
  const extra = [...(audio ? [F.bool('audio', 'Generate audio', true)] : []), F.seed()];
  const out = [
    { id: `bytedance/${id}/image-to-video`, name, type: 'image-to-video', provider: 'byteplus', run: { kind: 'seedance', model, audio, ratio: 'adaptive' }, fields: [F.prompt(), firstFrame, lastFrame, res, dur, ...extra], price: { per: 'second', usd: 0.12 } },
  ];
  if (t2v) out.push({ id: `bytedance/${id}/text-to-video`, name, type: 'text-to-video', provider: 'byteplus', run: { kind: 'seedance', model, audio }, fields: [F.prompt(), F.sel('ratio', 'Aspect ratio', ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']), res, dur, ...extra], price: { per: 'second', usd: 0.12 } });
  return out;
};

const MODELS = [
  ...seedance('seedance-2.5', 'Seedance 2.5', 'dreamina-seedance-2-5-260628'),
  ...seedance('seedance-2.5-flash', 'Seedance 2.5 Flash', 'dreamina-seedance-2-5-flash-261115'),
  ...seedance('seedance-2.0', 'Seedance 2.0', 'dreamina-seedance-2-0-260128'),
  ...seedance('seedance-2.0-fast', 'Seedance 2.0 Fast', 'dreamina-seedance-2-0-fast-260128'),
  ...seedance('seedance-2.0-mini', 'Seedance 2.0 Mini', 'dreamina-seedance-2-0-mini-260615'),
  ...seedance('seedance-1.0-pro', 'Seedance 1.0 Pro', 'seedance-1-0-pro-250528', { audio: false }),
  ...seedance('seedance-1.0-pro-fast', 'Seedance 1.0 Pro Fast', 'seedance-1-0-pro-fast-251015', { audio: false }),

  // Kling (new API design: model in the URL path, Bearer API key)
  ...[['kling-4.0', 'Kling 4.0', ['720p', '1080p', '4k'], 30], ['kling-4.0-flash', 'Kling 4.0 Flash', ['720p'], 20]].flatMap(([slug, name, res, max]) => {
    const durs = [3, 5, 10, 15, 20, 30].filter(d => d <= max);
    const dur = F.sel('duration', 'Duration', durs, { number: true, unit: 's', hint: 'Blank uses the duration in your prompt, or 10 s.' });
    return [
      { id: `kling/${slug}/image-to-video`, name, type: 'image-to-video', provider: 'kling', run: { kind: 'kling-i2v', path: `image-to-video/${slug}` }, fields: [F.prompt(), firstFrame, lastFrame, F.sel('resolution', 'Resolution', res), dur], price: { per: 'second', usd: 0.15 } },
      { id: `kling/${slug}/text-to-video`, name, type: 'text-to-video', provider: 'kling', run: { kind: 'kling-t2v', path: `text-to-video/${slug}` }, fields: [F.prompt(), F.sel('aspect_ratio', 'Aspect ratio', ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']), F.sel('resolution', 'Resolution', res), dur], price: { per: 'second', usd: 0.15 } },
      { id: `kling/${slug}/reference-to-video`, name, type: 'reference-to-video', provider: 'kling', run: { kind: 'kling-omni', path: `omni-video/${slug}` }, fields: [F.prompt({ hint: 'Refer to images as @img1, @img2 and so on, in upload order.' }), F.images('images', 'Reference images', 7, { required: true }), F.sel('aspect_ratio', 'Aspect ratio', ['adaptive', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9']), F.sel('resolution', 'Resolution', res), dur], price: { per: 'second', usd: 0.15 } },
    ];
  }),
  { id: 'kling/kling-4.0/video-edit', name: 'Kling 4.0', type: 'video-editing', provider: 'kling', run: { kind: 'kling-omni', path: 'omni-video/kling-4.0', edit: true }, fields: [F.prompt({ hint: 'Say what to change and what to keep.' }), F.video('video', 'Video to edit', { required: true, hint: 'MP4 or MOV, 3 to 30 seconds.' }), F.images('images', 'Reference images', 4), F.bool('keep_audio', 'Keep the original audio', true), F.sel('resolution', 'Resolution', ['720p', '1080p', '4k'])], price: { per: 'second', usd: 0.18 } },
  { id: 'kling/kling-3.0/motion-control', name: 'Kling 3.0', type: 'motion-control', provider: 'kling', run: { kind: 'kling-motion', path: 'motion-control/kling-3.0' }, fields: [F.prompt({ required: false }), F.image('image', 'Character image', { required: true }), F.video('video', 'Motion video', { required: true, hint: 'MP4 or MOV, 3 to 30 seconds.' }), F.sel('character_orientation', 'Follow orientation of', ['video', 'image'], { required: true }), F.sel('resolution', 'Resolution', ['720p', '1080p']), F.bool('keep_audio', 'Keep the motion video audio', true)], price: { per: 'second', usd: 0.15 } },

  // Alibaba Wan (Model Studio)
  // Alibaba bills Wan 3.0 by resolution, so `scale` multiplies the 720P base rate (needs DASHSCOPE_BASE, see README).
  // `adminOnly` keeps a model out of the public catalog and API until you remove it.
  // Wan 3.0 test prices: 480P $0.04, 720P $0.086, 1080P $0.172 a second. 480P is below Alibaba's rate, so raise it before launch.
  ...[
    ['wan-3.0-prime', 'Wan 3.0 Prime', 'wan3.0-video-prime', 0.18, { '480P': 0.5, '720P': 1, '1080P': 2 }, {}],
    ['wan-3.0', 'Wan 3.0', 'wan3.0-video', 0.086, { '480P': 0.04 / 0.086, '720P': 1, '1080P': 2 }, { adminOnly: true }],
  ].map(([slug, name, model, base, by, extra]) => ({ id: `alibaba/${slug}/image-to-video`, name, type: 'image-to-video', provider: 'dashscope', run: { kind: 'wan3', model }, fields: [F.prompt({ required: false, hint: 'Optional. Describe the motion and the camera.' }), firstFrame, lastFrame, F.sel('resolution', 'Resolution', ['480P', '720P', '1080P'], { hint: 'Blank uses 720P.' }), F.sel('ratio', 'Aspect ratio', ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'], { hint: 'Blank follows your image.' }), F.sel('duration', 'Duration', [2, 3, 5, 8, 10, 15, 20, 30], { number: true, unit: 's', hint: 'Blank uses 5 s.' }), F.bool('audio', 'Generate audio', true), F.bool('prompt_extend', 'Expand prompt', true), F.seed()], price: { per: 'second', usd: base, scale: { field: 'resolution', by } }, ...extra })),
  { id: 'alibaba/wan-2.7/image-to-video', name: 'Wan 2.7', type: 'image-to-video', provider: 'dashscope', run: { kind: 'wan-media', model: 'wan2.7-i2v' }, fields: [F.prompt(), firstFrame, lastFrame, F.sel('resolution', 'Resolution', ['720P', '1080P']), F.sel('duration', 'Duration', [5, 10, 15], { number: true, unit: 's' }), F.bool('prompt_extend', 'Expand prompt', true), F.seed()], price: { per: 'second', usd: 0.08 } },
  { id: 'alibaba/wan-2.7/text-to-video', name: 'Wan 2.7', type: 'text-to-video', provider: 'dashscope', run: { kind: 'wan-t2v', model: 'wan2.7-t2v' }, fields: [F.prompt(), F.sel('ratio', 'Aspect ratio', AR), F.sel('resolution', 'Resolution', ['720P', '1080P']), F.sel('duration', 'Duration', [5, 10, 15], { number: true, unit: 's' }), F.bool('prompt_extend', 'Expand prompt', true), F.seed()], price: { per: 'second', usd: 0.08 } },
  ...[['wan-2.6', 'Wan 2.6', 'wan2.6-i2v'], ['wan-2.6-flash', 'Wan 2.6 Flash', 'wan2.6-i2v-flash']].map(([slug, name, model]) => ({ id: `alibaba/${slug}/image-to-video`, name, type: 'image-to-video', provider: 'dashscope', run: { kind: 'wan-imgurl', model }, fields: [F.prompt(), firstFrame, F.sel('resolution', 'Resolution', ['720P', '1080P']), F.sel('duration', 'Duration', [5, 10, 15], { number: true, unit: 's' }), F.bool('audio', 'Generate audio', true), F.bool('prompt_extend', 'Expand prompt', true)], price: { per: 'second', usd: 0.06 } })),
  { id: 'alibaba/wan-2.6/image-edit', name: 'Wan 2.6 Image', type: 'image-editing', provider: 'dashscope', run: { kind: 'wan-image', model: 'wan2.6-image' }, fields: [F.prompt(), F.images('images', 'Images', 4, { required: true }), F.sel('size', 'Size', ['1K', '2K']), F.bool('prompt_extend', 'Expand prompt', true)], price: { per: 'run', usd: 0.04 } },

  // MiniMax
  ...[['hailuo-2.3', 'Hailuo 2.3', 'MiniMax-Hailuo-2.3', ['768P', '1080P'], true], ['hailuo-2.3-fast', 'Hailuo 2.3 Fast', 'MiniMax-Hailuo-2.3-Fast', ['768P', '1080P'], false], ['hailuo-02', 'Hailuo 02', 'MiniMax-Hailuo-02', ['512P', '768P', '1080P'], true]].flatMap(([slug, name, model, res, t2v]) => {
    const common = [F.sel('resolution', 'Resolution', res), F.sel('duration', 'Duration', [6, 10], { number: true, unit: 's', hint: '1080P supports 6 s only.' }), F.bool('prompt_optimizer', 'Optimise prompt', true)];
    return [
      { id: `minimax/${slug}/image-to-video`, name, type: 'image-to-video', provider: 'minimax', run: { kind: 'hailuo', model }, fields: [F.prompt(), firstFrame, ...common], price: { per: 'run', usd: 0.45 } },
      ...(t2v ? [{ id: `minimax/${slug}/text-to-video`, name, type: 'text-to-video', provider: 'minimax', run: { kind: 'hailuo', model }, fields: [F.prompt(), ...common], price: { per: 'run', usd: 0.45 } }] : []),
    ];
  }),
  ...[['speech-2.8-hd', 'Speech 2.8 HD'], ['speech-2.8-turbo', 'Speech 2.8 Turbo']].map(([model, name]) => ({
    id: `minimax/${model}/text-to-speech`, name, type: 'text-to-speech', provider: 'minimax', run: { kind: 'minimax-tts', model },
    fields: [{ name: 'text', kind: 'text', long: true, required: true, label: 'Text', hint: 'Up to 10,000 characters.' }, F.sel('voice_id', 'Voice', ['English_Graceful_Lady', 'English_Insightful_Speaker', 'English_radiant_girl', 'English_Persuasive_Man', 'English_Lucky_Robot', 'Japanese_Whisper_Belle'], { required: true }), F.num('speed', 'Speed', { min: 0.5, max: 2, step: 0.1, def: 1 }), F.num('pitch', 'Pitch', { min: -12, max: 12, step: 1, def: 0 }), F.sel('format', 'Format', ['mp3', 'wav', 'flac'])],
    price: { per: '1k_chars', usd: 0.12 },
  })),

  // OpenAI GPT Image
  ...[['gpt-image-2', 'GPT Image 2'], ['gpt-image-2.6-flare', 'GPT Image 2.6 Flare'], ['gpt-image-2.6-sunburst', 'GPT Image 2.6 Sunburst']].flatMap(([model, name]) => {
    const opts = [F.sel('size', 'Size', ['1024x1024', '1024x1536', '1536x1024', 'auto']), F.sel('quality', 'Quality', ['low', 'medium', 'high', 'auto']), F.sel('background', 'Background', ['auto', 'transparent', 'opaque']), F.sel('output_format', 'Format', ['png', 'jpeg', 'webp'])];
    return [
      { id: `openai/${model}/text-to-image`, name, type: 'text-to-image', provider: 'openai', run: { kind: 'openai-image', model }, fields: [F.prompt(), ...opts], price: { per: 'run', usd: 0.06 } },
      { id: `openai/${model}/edit`, name, type: 'image-editing', provider: 'openai', run: { kind: 'openai-edit', model }, fields: [F.prompt(), F.images('images', 'Images', 8, { required: true }), ...opts], price: { per: 'run', usd: 0.08 } },
    ];
  }),

  // Google Nano Banana (Gemini API)
  ...[['gemini-3.1-flash-image', 'Nano Banana 2', true], ['gemini-3-pro-image', 'Nano Banana Pro', true], ['gemini-3.1-flash-lite-image', 'Nano Banana 2 Lite', false]].flatMap(([model, name, sizes]) => {
    const opts = [F.sel('aspect_ratio', 'Aspect ratio', ['1:1', '16:9', '9:16', '4:3', '3:4']), ...(sizes ? [F.sel('image_size', 'Size', ['1K', '2K', '4K'])] : [])];
    return [
      { id: `google/${model}/text-to-image`, name, type: 'text-to-image', provider: 'google', run: { kind: 'gemini-image', model }, fields: [F.prompt(), ...opts], price: { per: 'run', usd: 0.06 } },
      { id: `google/${model}/edit`, name, type: 'image-editing', provider: 'google', run: { kind: 'gemini-image', model }, fields: [F.prompt(), F.images('images', 'Images', sizes ? 6 : 1, { required: true }), ...opts], price: { per: 'run', usd: 0.06 } },
    ];
  }),

  // ByteDance Seedream (BytePlus image generation)
  ...[['seedream-5.0-pro', 'Seedream 5.0 Pro', 'seedream-5-0-pro-260628'], ['seedream-5.0-lite', 'Seedream 5.0 Lite', 'seedream-5-0-260128']].flatMap(([slug, name, model]) => [
    { id: `bytedance/${slug}/text-to-image`, name, type: 'text-to-image', provider: 'byteplus', run: { kind: 'seedream', model }, fields: [F.prompt(), F.sel('size', 'Size', ['1K', '2K', '4K']), F.seed()], price: { per: 'run', usd: 0.05 } },
    { id: `bytedance/${slug}/edit`, name, type: 'image-editing', provider: 'byteplus', run: { kind: 'seedream', model }, fields: [F.prompt(), F.images('images', 'Images', 10, { required: true }), F.sel('size', 'Size', ['1K', '2K', '4K']), F.seed()], price: { per: 'run', usd: 0.05 } },
  ]),

  // Black Forest Labs FLUX.2
  ...[['flux-2-pro-preview', 'FLUX.2 Pro'], ['flux-2-max', 'FLUX.2 Max'], ['flux-2-flex', 'FLUX.2 Flex'], ['flux-2-klein-9b', 'FLUX.2 Klein 9B']].flatMap(([ep, name]) => {
    const size = [F.sel('aspect', 'Size', ['1024x1024', '1440x1024', '1024x1440', '1920x1080', '1080x1920'], { required: true })];
    return [
      { id: `bfl/${ep}/text-to-image`, name, type: 'text-to-image', provider: 'bfl', run: { kind: 'flux', path: ep }, fields: [F.prompt(), ...size, F.seed()], price: { per: 'run', usd: 0.06 } },
      { id: `bfl/${ep}/edit`, name, type: 'image-editing', provider: 'bfl', run: { kind: 'flux', path: ep }, fields: [F.prompt(), F.images('images', 'Images', 4, { required: true }), F.seed()], price: { per: 'run', usd: 0.06 } },
    ];
  }),

  // Tripo 3D
  { id: 'tripo/tripo-3d/text-to-3d', name: 'Tripo 3D', type: 'text-to-3d', provider: 'tripo', run: { kind: 'tripo', type: 'text_to_model' }, fields: [F.prompt(), { name: 'negative_prompt', kind: 'text', label: 'Negative prompt' }, F.bool('pbr', 'PBR materials', true)], price: { per: 'run', usd: 0.4 } },
  { id: 'tripo/tripo-3d/image-to-3d', name: 'Tripo 3D', type: 'image-to-3d', provider: 'tripo', run: { kind: 'tripo', type: 'image_to_model' }, fields: [F.image('image', 'Image', { required: true, hint: 'A clear shot of one object.' }), F.bool('pbr', 'PBR materials', true)], price: { per: 'run', usd: 0.5 } },
];

const TYPE_LABEL = { 'image-to-video': 'Image to video', 'text-to-video': 'Text to video', 'reference-to-video': 'Reference to video', 'video-editing': 'Video editing', 'motion-control': 'Motion control', 'text-to-image': 'Text to image', 'image-editing': 'Image editing', 'text-to-speech': 'Text to speech', 'text-to-3d': 'Text to 3D', 'image-to-3d': 'Image to 3D' };
const GROUP = t => /video|motion/.test(t) ? 'Video' : /image/.test(t) && !/3d/.test(t) ? 'Image' : /speech/.test(t) ? 'Audio' : '3D';

for (const m of MODELS) {
  m.providerName = PROVIDERS[m.provider].name;
  m.group = GROUP(m.type);
  m.typeLabel = TYPE_LABEL[m.type];
  m.output = m.group === 'Video' ? 'video' : m.group === 'Image' ? 'image' : m.group === 'Audio' ? 'audio' : 'model';
}

const byId = new Map(MODELS.map(m => [m.id, m]));
module.exports = { PROVIDERS, MODELS, byId, TYPE_LABEL };
