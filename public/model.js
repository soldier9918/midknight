// Model page: playground, API tab, history tab and README
(() => {
  'use strict';
  const { $, $$, esc, S, api, usd, unit, priceText, card, toast, route, view, family, ago } = MK;

  const ABOUT = {
    'image-to-video': n => `${n} turns a still image into a video. Give it a first frame, describe the motion and the camera move, and it animates the scene while keeping the look of your image.`,
    'text-to-video': n => `${n} creates a video from a written description. Describe the subject, the action, the setting and the camera, and it renders the shot.`,
    'reference-to-video': n => `${n} builds a video around the people, products or styles in your reference images, keeping them consistent across the shot.`,
    'video-editing': n => `${n} edits an existing video from a written instruction: change the setting, swap objects or restyle the footage while keeping the motion.`,
    'motion-control': n => `${n} transfers the movement from a reference video onto the character in your image.`,
    'text-to-image': n => `${n} creates images from a text prompt, from photoreal scenes to illustration and graphic design.`,
    'image-editing': n => `${n} edits your images from a written instruction. Add, remove or restyle elements, or combine several images into one.`,
    'text-to-speech': n => `${n} turns text into natural speech in a choice of voices.`,
    'text-to-3d': n => `${n} generates a textured 3D model (GLB) from a short description.`,
    'image-to-3d': n => `${n} turns a photo of an object into a textured 3D model (GLB).`,
  };
  const TIPS = {
    Video: ['Describe motion and camera separately: what moves, then how the camera moves.', 'Keep one main action per clip. Longer clips cost more and drift more.', 'Use a sharp, well-lit first frame at the aspect ratio you want.'],
    Image: ['Lead with the subject, then style, lighting and composition.', 'For edits, say exactly what to change and what to keep.', 'Put any text you want rendered in quotation marks.'],
    Audio: ['Punctuation controls pacing: commas pause briefly, full stops pause longer.', 'Write numbers and abbreviations the way they should be spoken.'],
    '3D': ['Use one object on a plain background.', 'Front or three-quarter views give the best geometry.'],
  };
  const DUR = m => m.fields.find(f => f.name === 'duration');
  const defSeconds = m => S.defaultSeconds[m.provider] || 5;
  function estimate(m, v) {
    const p = m.price;
    const k = p.scale?.by[v[p.scale.field]] ?? 1;
    if (p.per === 'second') return p.usd * k * (Number(v.duration) || defSeconds(m));
    if (p.per === '1k_chars') return Math.max(0.001, p.usd * String(v.text || '').length / 1000);
    return p.usd;
  }
  const label = f => esc(f.label) + (f.required ? ' <span class="req">*</span>' : '');

  /* ---------- uploads ---------- */
  async function shrink(file) {
    if (!file.type.startsWith('image/') || (file.size < 6e6 && file.type !== 'image/webp')) return file;
    const url = URL.createObjectURL(file);
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, 3072 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return new Promise(ok => c.toBlob(b => ok(new File([b], 'image.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.92));
  }
  function upload(file, onProgress) {
    return new Promise(async (resolve, reject) => {
      if (!S.user) return reject(new Error('Sign in to upload files.'));
      const f = await shrink(file);
      const x = new XMLHttpRequest();
      x.open('POST', '/api/upload'); x.setRequestHeader('Content-Type', f.type); x.setRequestHeader('x-mk', '1');
      x.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total);
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status < 300 ? resolve(j.data.url) : reject(new Error(j.error || 'Upload failed')); };
      x.onerror = () => reject(new Error('Upload failed. Check your connection.'));
      x.send(f);
    });
  }
  const ACCEPT = { image: 'image/png,image/jpeg,image/webp', images: 'image/png,image/jpeg,image/webp', video: 'video/mp4,video/quicktime' };

  /* ---------- page ---------- */
  function page(id, tab) {
    const m = S.byId.get(id);
    if (!m) { view().innerHTML = `<div class="wrap band"><div class="empty">We couldn't find that model.<br><br><a class="btn ghost" href="#explore">Browse models</a></div></div>`; return; }
    const related = [...S.models.filter(x => x !== m && family(x) === family(m)), ...S.models.filter(x => x !== m && x.type === m.type && family(x) !== family(m))].slice(0, 8);
    view().innerHTML = `
    <div class="wrap mhead">
      <nav class="crumb" aria-label="Breadcrumb"><a href="#">Home</a> / <a href="#explore">Explore</a> / <a href="#explore/maker-${esc(m.provider)}">${esc(m.providerName)}</a> / <span>${esc(m.name)}</span></nav>
      <div class="mtitle"><div><h1>${esc(m.name)} <span class="muted">${esc(m.typeLabel)}</span></h1>
        <div class="row" style="margin-top:12px"><button class="chip mono idc" type="button" id="copyId" title="Copy model ID">${esc(m.id)} ⧉</button><a class="chip" href="#explore/maker-${esc(m.provider)}">${esc(m.providerName)}</a><a class="chip" href="#explore/${esc(m.type)}">${esc(m.typeLabel)}</a>${m.online ? '<span class="chip ok">Ready</span>' : '<span class="chip off">Offline</span>'}${m.adminOnly ? '<span class="chip">Only admins can see this</span>' : ''}</div></div>
        <a class="btn ghost sm" href="#docs">API docs</a></div>
      <div class="tabs" role="tablist"><button type="button" data-t="play" class="on">Playground</button><button type="button" data-t="api">API</button><button type="button" data-t="hist">History</button></div>
    </div>
    <div class="wrap" id="t-play"><div class="play">
      <form class="panel" id="form" novalidate><div class="ftop"><h3>Input</h3><button class="btn ghost sm" type="button" id="clear">Clear</button></div>
        ${m.online ? '' : `<div class="note" style="margin-bottom:14px">This model is offline: the site owner hasn't connected a ${esc(m.providerName)} key yet.</div>`}
        <div id="fields"></div>
        <button class="btn wide big" id="go" type="submit"></button>
        <p class="muted small" style="margin-top:10px;text-align:center" id="priceNote"></p></form>
      <div class="panel out"><div class="ftop"><h3>Output</h3><div class="row"><button class="btn ghost sm" type="button" id="jsonBtn" hidden>JSON</button><a class="btn ghost sm" id="dl" hidden target="_blank" rel="noopener" download>Download</a></div></div>
        <div class="screen" id="screen"><div class="idle">${MK.art(m)}<p>Your result will appear here.</p></div></div>
        <div class="status" id="status"><span><i class="dot"></i>Idle</span><span class="dawn">${esc(priceText(m))}</span></div>
        <pre id="json" hidden></pre></div>
    </div>
    <article class="readme">
      <section><h2>About ${esc(m.name)}</h2><p>${esc(ABOUT[m.type](m.name))} It runs on ${esc(m.providerName)}'s own API.</p></section>
      <section><h2>Parameters</h2><div class="scroll"><table class="stack"><thead><tr><th>Field</th><th>Type</th><th>Required</th><th>Options and notes</th></tr></thead><tbody>
        ${m.fields.map(f => `<tr><td><code>${esc(f.name)}</code></td><td>${{ text: 'string', image: 'image (file or https link)', images: `images (up to ${f.max})`, video: 'video (file or https link)', select: f.number ? 'integer' : 'string', bool: 'boolean', number: 'number' }[f.kind]}</td><td>${f.required ? 'Yes' : 'No'}</td><td>${f.kind === 'select' ? esc(f.options.filter(o => o !== '').join(', ')) + (f.unit ? ' ' + f.unit : '') : ''}${f.kind === 'number' && f.min != null ? `${f.min} to ${f.max}` : ''}${f.kind === 'bool' ? `Default ${f.def ? 'on' : 'off'}` : ''}${f.hint ? `<div class="muted small">${esc(f.hint)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div></section>
      <section><h2>Pricing</h2>${pricingTable(m)}</section>
      <section><h2>How to use it</h2><ol class="steps"><li>Fill in the required fields${m.fields.some(f => /image|video/.test(f.kind)) ? ', uploading files or pasting https links' : ''}.</li><li>Adjust the options, or leave them on their defaults.</li><li>Press Generate. The cost comes off your balance and is refunded if the run fails.</li><li>Download the result, or find it later under History.</li></ol></section>
      <section><h2>Tips</h2><ul class="steps">${TIPS[m.group].map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
      ${related.length ? `<section><h2>Related models</h2><div class="cards">${related.map(card).join('')}</div></section>` : ''}
    </article></div>
    <div class="wrap" id="t-api" hidden></div>
    <div class="wrap" id="t-hist" hidden></div>`;

    $('#copyId').addEventListener('click', async () => { try { await navigator.clipboard.writeText(m.id); toast('Model ID copied'); } catch { toast(m.id); } });
    $$('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.t)));
    function showTab(t) {
      $$('.tabs button').forEach(x => x.classList.toggle('on', x.dataset.t === t));
      for (const k of ['play', 'api', 'hist']) $('#t-' + k).hidden = k !== t;
      if (t === 'api') apiTab(m);
      if (t === 'hist') histTab(m);
    }
    playground(m);
    if (tab) showTab(tab);
  }

  function pricingTable(m) {
    const p = m.price;
    let rows;
    if (p.per === 'second' && p.scale) rows = Object.entries(p.scale.by).flatMap(([o, k]) => [5, 10].map(s => [`${esc(o)}, ${s} seconds`, p.usd * k * s]));
    else if (p.per === 'second') { const d = DUR(m); const secs = d ? d.options.filter(o => o !== '').map(Number) : [5, 10]; rows = secs.map(s => [`${s} seconds`, p.usd * s]); }
    else if (p.per === '1k_chars') rows = [[`500 characters`, p.usd / 2], ['1,000 characters', p.usd], ['5,000 characters', p.usd * 5]];
    else rows = [['Each run', p.usd]];
    return `<table style="max-width:520px"><thead><tr><th>Output</th><th class="num">Price</th></tr></thead><tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="num dawn">${usd(b, 3)}</td></tr>`).join('')}</tbody></table><p class="muted small" style="margin-top:8px">Base rate ${usd(p.usd, 3)} ${unit(p)}${p.scale ? ` at ${esc(Object.keys(p.scale.by).find(o => p.scale.by[o] === 1))}` : ''}.${p.per === 'second' && !DUR(m) ? ` Charged for ${defSeconds(m)} seconds unless the output is longer.` : ''}</p>`;
  }

  /* ---------- playground ---------- */
  function playground(m) {
    const draftKey = 'mk.draft.' + m.id;
    let v = {};
    try { v = JSON.parse(sessionStorage.getItem(draftKey) || '{}'); } catch {}
    try { const pf = JSON.parse(sessionStorage.getItem('mk.prefill') || 'null'); if (pf && pf.id === m.id) { v[m.fields[0].name] = pf.text; sessionStorage.removeItem('mk.prefill'); } } catch {}
    const keep = () => { try { sessionStorage.setItem(draftKey, JSON.stringify(v)); } catch {} };

    const fieldHtml = f => {
      const id = 'f_' + f.name, hint = f.hint ? `<span class="hint">${esc(f.hint)}</span>` : '';
      switch (f.kind) {
        case 'image': case 'video': return `<div class="fld"><span>${label(f)}</span><div class="dz" data-f="${esc(f.name)}"></div><input id="${id}" type="url" placeholder="or paste an https link" value="${esc(String(v[f.name] || '').startsWith('http') ? v[f.name] : '')}">${hint}</div>`;
        case 'images': return `<div class="fld"><span>${label(f)} <em class="muted small">up to ${f.max}</em></span><div class="thumbs" data-f="${esc(f.name)}"></div>${hint}</div>`;
        case 'select': return `<label class="fld"><span>${label(f)}</span><select id="${id}">${f.options.map(o => `<option value="${esc(o)}">${o === '' ? 'Default' : esc(o) + (f.unit ? ' ' + f.unit : '')}</option>`).join('')}</select>${hint}</label>`;
        case 'bool': return `<label class="toggle"><input id="${id}" type="checkbox"><span>${esc(f.label)}</span></label>`;
        case 'number': return `<label class="fld"><span>${label(f)}</span><input id="${id}" type="number" inputmode="decimal" ${f.min != null ? `min="${f.min}" max="${f.max}"` : ''} step="${f.step || 1}" placeholder="${f.def ?? ''}">${hint}</label>`;
        default: return f.long ? `<label class="fld"><span>${label(f)}</span><textarea id="${id}" maxlength="${f.name === 'text' ? 10000 : 5000}"></textarea>${hint}</label>` : `<label class="fld"><span>${label(f)}</span><input id="${id}" type="text">${hint}</label>`;
      }
    };
    $('#fields').innerHTML = m.fields.map(fieldHtml).join('');

    // set values
    for (const f of m.fields) {
      const el = $('#f_' + f.name);
      if (f.kind === 'bool') el.checked = v[f.name] ?? !!f.def;
      else if (['select', 'number', 'text'].includes(f.kind) && v[f.name] != null) el.value = v[f.name];
      if (!['select', 'number', 'text', 'bool'].includes(f.kind)) continue;
      el.addEventListener(f.kind === 'bool' || f.kind === 'select' ? 'change' : 'input', () => { v[f.name] = f.kind === 'bool' ? el.checked : el.value; keep(); price(); });
    }

    // single file drop zones
    $$('.dz').forEach(z => {
      const f = m.fields.find(x => x.name === z.dataset.f), link = $('#f_' + f.name);
      const paint = (state = '') => {
        const val = v[f.name];
        if (state) { z.innerHTML = state; return; }
        if (val && !String(val).startsWith('http')) z.innerHTML = `${f.kind === 'video' ? `<video src="${esc(val)}" muted playsinline controls></video>` : `<img src="${esc(val)}" alt="">`}<button class="btn ghost sm x" type="button">Remove</button>`;
        else z.innerHTML = `<label><input type="file" accept="${ACCEPT[f.kind]}"><b>Drop ${f.kind === 'video' ? 'a video' : 'an image'} or click to upload</b><span class="hint">${f.kind === 'video' ? 'MP4 or MOV' : 'PNG, JPG or WebP'}</span></label>`;
        z.querySelector('.x')?.addEventListener('click', () => { delete v[f.name]; keep(); paint(); });
        z.querySelector('input[type=file]')?.addEventListener('change', e => e.target.files[0] && take(e.target.files[0]));
      };
      const take = async file => {
        try { paint(`<div class="up"><b>Uploading ${esc(file.name)}</b><div class="bar"><i style="width:0"></i></div></div>`); v[f.name] = await upload(file, p => { const i = z.querySelector('.bar i'); if (i) i.style.width = Math.round(p * 100) + '%'; }); link.value = ''; keep(); paint(); }
        catch (e) { paint(); toast(e.message); if (!S.user) goLogin(); }
      };
      z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); });
      z.addEventListener('dragleave', () => z.classList.remove('over'));
      z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); });
      link.addEventListener('input', () => { if (link.value.trim()) { v[f.name] = link.value.trim(); } else if (String(v[f.name] || '').startsWith('http')) delete v[f.name]; keep(); });
      paint();
    });

    // multi-image fields
    $$('.thumbs').forEach(z => {
      const f = m.fields.find(x => x.name === z.dataset.f);
      const paint = () => {
        const list = v[f.name] || [];
        z.innerHTML = list.map((u, i) => `<div class="th"><img src="${esc(u)}" alt=""><button type="button" aria-label="Remove image ${i + 1}" data-i="${i}">×</button><span>@img${i + 1}</span></div>`).join('')
          + (list.length < f.max ? `<label class="th add"><input type="file" accept="${ACCEPT.images}" multiple><b>+</b><span>Add</span></label>` : '');
        $$('button[data-i]', z).forEach(b => b.addEventListener('click', () => { list.splice(Number(b.dataset.i), 1); v[f.name] = list; keep(); paint(); }));
        z.querySelector('input')?.addEventListener('change', async e => {
          const files = [...e.target.files].slice(0, f.max - list.length);
          z.querySelector('.add').innerHTML = '<b>…</b><span>Uploading</span>';
          for (const file of files) { try { list.push(await upload(file)); } catch (er) { toast(er.message); if (!S.user) goLogin(); break; } }
          v[f.name] = list; keep(); paint();
        });
      };
      paint();
    });

    const go = $('#go');
    function price() {
      const c = estimate(m, collect(true));
      go.textContent = S.user ? `Generate · ${usd(c, 3)}` : 'Sign in to generate';
      $('#priceNote').textContent = S.user ? `Balance ${usd(S.user.balance)}${S.user.balance < c ? ' · not enough, add credit in your dashboard' : ''}` : 'Free to create an account.';
      go.disabled = !m.online;
    }
    function collect(loose) {
      const out = {};
      for (const f of m.fields) {
        const el = $('#f_' + f.name);
        const val = ['select', 'number', 'text'].includes(f.kind) ? el.value.trim() : v[f.name];
        if (f.kind === 'bool') { out[f.name] = $('#f_' + f.name).checked; continue; }
        if (val === undefined || val === '' || (Array.isArray(val) && !val.length)) { if (f.required && !loose) throw new Error(`${f.label} is required.`); continue; }
        out[f.name] = f.kind === 'number' || (f.kind === 'select' && f.number) ? Number(val) : val;
      }
      return out;
    }
    price();

    $('#clear').addEventListener('click', () => { v = {}; keep(); playground(m); });
    $('#form').addEventListener('submit', async e => {
      e.preventDefault();
      if (!S.user) return goLogin();
      let input;
      try { input = collect(false); } catch (er) { return toast(er.message); }
      go.disabled = true;
      try {
        const { data } = await api('/api/v1/run/' + m.id, { method: 'POST', body: input });
        S.user.balance -= data.cost; MK.renderWho(); price();
        follow(m, data);
      } catch (er) { setStatus('bad', 'Failed'); $('#screen').innerHTML = `<div class="err">${esc(er.message)}</div>`; if (er.status === 402) toast('Add credit in your dashboard to keep going.'); }
      finally { go.disabled = !m.online; }
    });
  }

  function goLogin() { try { sessionStorage.setItem('mk.next', location.hash); } catch {} location.hash = '#login'; }

  function setStatus(cls, text, extra = '') { const s = $('#status'); if (s) s.innerHTML = `<span><i class="dot ${cls}"></i>${esc(text)}</span><span class="dawn">${extra}</span>`; }

  let follower = 0;
  async function follow(m, job) {
    const me = ++follower, t0 = Date.now();
    $('#screen').innerHTML = `<div class="idle"><div class="spin"></div><p>Working on it… video usually takes 30 seconds to a few minutes.</p></div>`;
    $('#dl').hidden = true; $('#jsonBtn').hidden = true;
    while (me === follower && $('#screen')) {
      const secs = Math.round((Date.now() - t0) / 1000);
      setStatus('run', job.status === 'created' ? `Starting · ${secs}s` : `Generating · ${secs}s`, usd(job.cost, 3));
      if (job.status === 'completed' || job.status === 'failed') break;
      await new Promise(r => setTimeout(r, 2500));
      try { job = (await api('/api/v1/jobs/' + job.id)).data; } catch {}
    }
    if (me !== follower || !$('#screen')) return;
    MK.refreshUser();
    const pj = $('#json'); pj.textContent = JSON.stringify(job, null, 2);
    $('#jsonBtn').hidden = false; $('#jsonBtn').onclick = () => { pj.hidden = !pj.hidden; };
    if (job.status === 'failed') { setStatus('bad', 'Failed · refunded'); $('#screen').innerHTML = `<div class="err">${esc(job.error || 'Generation failed.')}</div>`; return; }
    setStatus('ok', `Completed in ${Math.round(job.execution_ms / 1000)}s`, usd(job.cost, 3));
    $('#screen').innerHTML = outputs(m, job.outputs, true);
    const dl = $('#dl'); dl.href = job.outputs[0]; dl.hidden = false;
  }

  function outputs(m, outs, big) {
    if (m.output === 'video') return outs.map(u => `<video src="${esc(u)}" controls ${big ? 'autoplay loop' : 'preload="metadata"'} playsinline></video>`).join('');
    if (m.output === 'image') return `<div class="${outs.length > 1 ? 'igrid' : ''}">${outs.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Generated image" loading="lazy"></a>`).join('')}</div>`;
    if (m.output === 'audio') return outs.map(u => `<audio src="${esc(u)}" controls style="width:100%"></audio>`).join('');
    const glb = outs.find(u => u.endsWith('.glb')), poster = outs.find(u => !u.endsWith('.glb'));
    return glb ? `<model-viewer src="${esc(glb)}" ${poster ? `poster="${esc(poster)}"` : ''} camera-controls auto-rotate shadow-intensity="1" style="width:100%;height:${big ? 420 : 200}px;background:#05060a;border-radius:12px"></model-viewer>` : outs.map(u => `<a href="${esc(u)}">${esc(u)}</a>`).join('');
  }
  MK.outputs = outputs;

  /* ---------- API tab ---------- */
  function apiTab(m) {
    const ex = {};
    for (const f of m.fields) {
      if (f.kind === 'text' && f.required) ex[f.name] = f.name === 'text' ? 'Hello from Midknight.' : 'A lighthouse on a cliff under a full moon, waves below';
      else if (f.kind === 'image' && f.required) ex[f.name] = 'https://example.com/input.jpg';
      else if (f.kind === 'images' && f.required) ex[f.name] = ['https://example.com/input.jpg'];
      else if (f.kind === 'video' && f.required) ex[f.name] = 'https://example.com/input.mp4';
      else if (f.kind === 'select' && f.required) ex[f.name] = f.options[0];
    }
    const body = JSON.stringify(ex, null, 2), o = location.origin;
    const curl = `curl -X POST ${o}/api/v1/run/${m.id} \\\n  -H "Authorization: Bearer $MIDKNIGHT_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${body.replace(/'/g, "'\\''")}'\n\n# poll until "completed" or "failed"\ncurl ${o}/api/v1/jobs/<id> -H "Authorization: Bearer $MIDKNIGHT_KEY"`;
    const node = `const h = { Authorization: 'Bearer ' + process.env.MIDKNIGHT_KEY, 'Content-Type': 'application/json' };\nconst { data } = await (await fetch('${o}/api/v1/run/${m.id}', {\n  method: 'POST', headers: h,\n  body: JSON.stringify(${body.replace(/\n/g, '\n  ')})\n})).json();\nlet job = data;\nwhile (!['completed', 'failed'].includes(job.status)) {\n  await new Promise(r => setTimeout(r, 3000));\n  job = (await (await fetch('${o}/api/v1/jobs/' + job.id, { headers: h })).json()).data;\n}\nconsole.log(job.outputs.map(p => '${o}' + p));`;
    const py = `import os, time, requests\nh = {"Authorization": "Bearer " + os.environ["MIDKNIGHT_KEY"]}\njob = requests.post("${o}/api/v1/run/${m.id}", headers=h, json=${body.replace(/true/g, 'True').replace(/false/g, 'False')}).json()["data"]\nwhile job["status"] not in ("completed", "failed"):\n    time.sleep(3)\n    job = requests.get("${o}/api/v1/jobs/" + job["id"], headers=h).json()["data"]\nprint(job["outputs"], job["error"])`;
    const snips = { HTTP: curl, 'Node.js': node, Python: py };
    $('#t-api').innerHTML = `<div class="apigrid"><div><h2>Call ${esc(m.name)} from your code</h2><p class="lede">Endpoint <code>POST /api/v1/run/${esc(m.id)}</code>. Create a key under <a href="#dashboard/keys">API keys</a>, then use one of these.</p>
      <div class="gtabs" style="margin-top:18px">${Object.keys(snips).map((k, i) => `<button type="button" data-k="${k}" class="${i ? '' : 'on'}">${k}</button>`).join('')}</div>
      <div class="codebox"><button class="btn ghost sm copy" type="button">Copy</button><pre><code id="snip"></code></pre></div></div>
      <div class="panel"><h3>Response</h3><pre style="margin-top:12px"><code>{
  "data": {
    "id": "j_8Qw…",
    "model": "${esc(m.id)}",
    "status": "completed",
    "outputs": ["/files/o/kP2….${m.output === 'video' ? 'mp4' : m.output === 'image' ? 'png' : m.output === 'audio' ? 'mp3' : 'glb'}"],
    "cost": ${m.price.usd},
    "error": null
  }
}</code></pre><p class="muted small" style="margin-top:10px">Status moves from created to processing to completed or failed. Failed runs are refunded.</p></div></div>`;
    let cur = 'HTTP';
    const show = () => { $('#snip').textContent = snips[cur]; };
    $$('#t-api .gtabs button').forEach(b => b.addEventListener('click', () => { cur = b.dataset.k; $$('#t-api .gtabs button').forEach(x => x.classList.toggle('on', x === b)); show(); }));
    $('#t-api .copy').addEventListener('click', async e => { try { await navigator.clipboard.writeText(snips[cur]); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Select and copy'; } });
    show();
  }

  /* ---------- History tab ---------- */
  async function histTab(m) {
    const el = $('#t-hist');
    if (!S.user) { el.innerHTML = `<div class="empty" style="margin:28px 0">Sign in to see your runs. <a href="#login">Sign in</a></div>`; return; }
    el.innerHTML = '<p class="muted" style="margin:28px 0">Loading…</p>';
    try {
      const { data } = await api('/api/v1/jobs?model=' + encodeURIComponent(m.id));
      el.innerHTML = data.length ? `<div class="hist">${data.map(j => `<div class="panel">${j.status === 'completed' ? outputs(m, j.outputs.slice(0, 1), false) : `<div class="err">${esc(j.status === 'failed' ? j.error : 'In progress…')}</div>`}<p class="small" style="margin-top:8px">${esc(j.prompt || '')}</p><p class="muted small">${ago(j.created_at)} · ${usd(j.cost, 3)}</p></div>`).join('')}</div>`
        : `<div class="empty" style="margin:28px 0">No runs of ${esc(m.name)} yet.</div>`;
    } catch (e) { el.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  route(/^model\/(.+?)(?:~(api|hist))?$/, page);
})();
