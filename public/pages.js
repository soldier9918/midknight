// Home, Explore, Pricing and Docs
MK.pages = (() => {
  'use strict';
  const { $, $$, esc, S, card, priceText, usd, unit, GROUPS, typesIn, family, line, view, route } = MK;

  const SAMPLES = {
    Video: ['A paper boat drifts down a rain-soaked street at night, neon reflections ripple', 'Slow dolly shot through a misty pine forest at dawn, light rays through branches', 'A fox trots across fresh snow under the northern lights, camera tracks alongside'],
    Image: ['A lighthouse on a cliff under a full moon, oil painting, thick brush strokes', 'Product photo of a ceramic coffee cup on dark slate, soft rim light', 'Isometric illustration of a cosy night-time bookshop, warm windows'],
    Audio: ['Welcome back. Tonight we are looking at how the moon shapes the tides.', 'Your order has shipped and will arrive on Thursday.', 'Good evening, and thank you for calling. How can I help?'],
    '3D': ['A vintage brass telescope on a wooden tripod', 'A small potted cactus in a terracotta pot', 'A low-poly wooden treasure chest'],
  };
  const T2X = { Video: 'text-to-video', Image: 'text-to-image', Audio: 'text-to-speech', '3D': 'text-to-3d' };

  function heroPicture() {
    return `<div class="win" aria-hidden="true"><div class="wbar"><i></i><i></i><i></i><span>midknight / seedance-2.5 / image-to-video</span></div>
      <div class="wbody"><div class="wform"><b>Prompt</b><p>Moonlight spills over the harbour as the boats rock gently, slow push in</p><b>Image</b><div class="wimg"></div><div class="wrow"><span>1080p</span><span>5 s</span><span>Audio on</span></div><div class="wbtn">Generate</div></div>
      <div class="wout"><svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="hs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1430"/><stop offset=".7" stop-color="#2a3d8f"/><stop offset="1" stop-color="#ff9a5c"/></linearGradient></defs><rect width="320" height="200" fill="url(#hs)"/>${[...Array(26)].map((_, i) => `<circle cx="${(i * 53) % 320}" cy="${(i * 29) % 110}" r="${i % 3 ? .7 : 1.2}" fill="#fff" opacity=".7"/>`).join('')}<g class="moon"><circle cx="230" cy="52" r="20" fill="#f4f1ea"/></g><path d="M0 150 Q80 140 160 152 T320 146 V200 H0Z" fill="#0a0f24"/><path class="wave" d="M0 160 Q40 154 80 160 T160 160 T240 160 T320 160 V200 H0Z" fill="#141c3d"/><g class="boat"><path d="M110 150h44l-6 10h-32z" fill="#f4f1ea"/><path d="M131 150V124l14 22z" fill="#ffb86b"/></g><rect x="230" y="152" width="3" height="40" fill="#f4f1ea" opacity=".25"/></svg>
      <div class="wstat"><span><i></i>Completed in 41 s</span><span class="dawn">$0.60</span></div></div></div></div>`;
  }

  function home() {
    const on = S.models;
    const fresh = ['bytedance/seedance-2.5/image-to-video', 'kling/kling-4.0/text-to-video', 'google/gemini-3.1-flash-image/text-to-image', 'openai/gpt-image-2.6-flare/text-to-image', 'alibaba/wan-3.0-prime/image-to-video', 'bfl/flux-2-pro-preview/text-to-image'].map(id => S.byId.get(id)).filter(Boolean);
    const fams = [...new Map(on.map(m => [line(m), on.filter(x => line(x) === line(m))])).entries()];
    const makers = Object.keys(S.providers).length;
    view().innerHTML = `
    <section class="hero"><div class="wrap hgrid">
      <div><span class="chip acc">${on.length} models · ${makers} makers · one API</span>
        <h1>Every leading AI model, one account, one API</h1>
        <p class="lede">Generate video, images, speech and 3D with Seedance, Kling, Wan, Hailuo, GPT Image, Nano Banana, FLUX and Tripo. Try them in the browser, then call the same models from your code.</p>
        <div class="row" style="margin-top:28px"><a class="btn" href="#explore">Explore models</a><a class="btn ghost" href="#docs">Read the API docs</a></div></div>
      ${heroPicture()}</div></section>

    <section class="band tight"><div class="wrap"><div class="head"><div><span class="chip acc">New</span><h2 style="margin-top:10px">Just added</h2></div><a class="btn ghost sm" href="#explore">All models</a></div>
      <div class="rail">${fresh.map(m => `<div class="newc">${card(m)}<a class="btn sm moon" href="#model/${esc(m.id)}">Try it</a></div>`).join('')}</div></div></section>

    <section class="band"><div class="wrap"><h2>Make something now</h2><p class="lede">Pick a medium, write a prompt and open it in the model's playground.</p>
      <div class="gen panel"><div class="gtabs" role="tablist">${GROUPS.map((g, i) => `<button type="button" role="tab" data-g="${g}" class="${i ? '' : 'on'}">${g}</button>`).join('')}</div>
        <div class="ggrid"><textarea id="gPrompt" aria-label="Prompt"></textarea><div class="gside"><label class="fld"><span>Model</span><select id="gModel"></select></label><button class="btn wide" id="gGo" type="button">Generate</button></div></div>
        <div class="row" id="gSamples" style="margin-top:12px"></div></div></div></section>

    <section class="band dev"><div class="wrap dgrid">
      <div><h2>Built for developers</h2><p class="lede">Every model you see runs through the same three calls: upload a file, start a run, read the result. Results are stored on our side, so links never expire.</p>
        <div class="row" style="margin-top:22px"><a class="btn" href="#docs">Quick start</a><a class="btn ghost" href="#dashboard/keys">Get an API key</a></div></div>
      <pre><code>curl -X POST ${esc(location.origin)}/api/v1/run/kling/kling-4.0/text-to-video \\
  -H "Authorization: Bearer $MIDKNIGHT_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt": "A fox runs through fresh snow at night", "duration": 5}'

# → { "data": { "id": "j_…", "status": "created", "cost": 0.75 } }

curl ${esc(location.origin)}/api/v1/jobs/j_… \\
  -H "Authorization: Bearer $MIDKNIGHT_KEY"</code></pre></div></section>

    <section class="band"><div class="wrap feats">
      <div><h3>One key, every maker</h3><p class="muted">ByteDance, Kling, Alibaba, MiniMax, OpenAI, Google, Black Forest Labs and Tripo behind a single API key and balance.</p></div>
      <div><h3>Pay per run</h3><p class="muted">No subscription. Top up your balance and each run shows its price before you press Generate. Failed runs are refunded automatically.</p></div>
      <div><h3>Results that stay</h3><p class="muted">Provider links expire within minutes or hours. We copy every result to storage, so your history keeps working.</p></div>
      <div><h3>Straight from the source</h3><p class="muted">Requests go directly to each model's own API, so you always get the maker's current version.</p></div></div></section>

    <section class="band"><div class="wrap"><div class="head"><h2>Featured models</h2><a class="btn ghost sm" href="#explore">See all ${on.length}</a></div>
      <div class="gtabs" id="showTabs">${GROUPS.map((g, i) => `<button type="button" data-g="${g}" class="${i ? '' : 'on'}">${g}</button>`).join('')}</div>
      <div class="cards" id="showGrid" style="margin-top:16px"></div></div></section>

    <section class="band"><div class="wrap"><h2>Model families</h2><p class="lede">Each family and the endpoints it offers.</p>
      <div class="fams">${fams.map(([ln, ms]) => `<div class="panel fam"><span class="muted small">${esc(ms[0].providerName)} · ${ms.length} endpoints</span><h3>${esc(ln)}</h3><div class="eps">${ms.slice(0, 6).map(m => `<a href="#model/${esc(m.id)}">${esc(m.name)} · ${esc(m.typeLabel)}</a>`).join('')}${ms.length > 6 ? `<a href="#explore/maker-${esc(ms[0].provider)}" class="muted">+${ms.length - 6} more</a>` : ''}</div></div>`).join('')}</div></div></div></section>

    <section class="band"><div class="wrap"><h2>Browse by task</h2>
      <div class="tasks">${GROUPS.flatMap(g => typesIn(g)).map(t => { const ms = on.filter(m => m.type === t); return `<a class="task" href="#explore/${t}"><b>${esc(ms[0].typeLabel)}</b><span>${ms.length} models</span></a>`; }).join('')}</div></div></section>

    <section class="band cta"><div class="wrap"><h2>Start making in the next minute</h2><p class="lede">Create an account, add credit and run any model from the browser or the API.</p>
      <div class="row" style="margin-top:22px;justify-content:center">${S.user ? '<a class="btn" href="#dashboard">Go to dashboard</a>' : '<a class="btn" href="#signup">Create free account</a>'}<a class="btn ghost" href="#pricing">See pricing</a></div></div></section>`;

    // generator widget
    let g = 'Video';
    const fill = () => {
      const list = on.filter(m => m.type === T2X[g]);
      $('#gModel').innerHTML = list.map(m => `<option value="${esc(m.id)}">${esc(m.name)} · ${esc(m.providerName)}</option>`).join('');
      $('#gPrompt').placeholder = SAMPLES[g][0];
      $('#gSamples').innerHTML = SAMPLES[g].map(s => `<button type="button" class="chip" style="cursor:pointer;border:0">${esc(s.length > 48 ? s.slice(0, 46) + '…' : s)}</button>`).join('');
      $$('#gSamples button').forEach((b, i) => b.addEventListener('click', () => { $('#gPrompt').value = SAMPLES[g][i]; }));
    };
    $$('.gen .gtabs button').forEach(b => b.addEventListener('click', () => { g = b.dataset.g; $$('.gen .gtabs button').forEach(x => x.classList.toggle('on', x === b)); fill(); }));
    $('#gGo').addEventListener('click', () => {
      const id = $('#gModel').value, text = $('#gPrompt').value.trim() || $('#gPrompt').placeholder;
      try { sessionStorage.setItem('mk.prefill', JSON.stringify({ id, text })); } catch {}
      location.hash = '#model/' + id;
    });
    fill();
    const show = grp => { const seen = new Set(); $('#showGrid').innerHTML = on.filter(m => m.group === grp && !seen.has(line(m) + m.type) && seen.add(line(m) + m.type)).slice(0, 8).map(card).join(''); };
    $$('#showTabs button').forEach(b => b.addEventListener('click', () => { $$('#showTabs button').forEach(x => x.classList.toggle('on', x === b)); show(b.dataset.g); }));
    show('Video');
  }

  /* ---------- Explore ---------- */
  function explore(filter = '') {
    const f = (filter || '').toLowerCase();
    const grp = GROUPS.find(g => g.toLowerCase() === f);
    const maker = f.startsWith('maker-') ? f.slice(6) : '';
    const type = !grp && !maker && f ? f : '';
    const title = grp || (maker ? S.providers[maker] : '') || (type ? S.models.find(m => m.type === type)?.typeLabel : '') || 'Explore models';
    const L = (href, text, n, on) => `<a class="${on ? 'on' : ''}" href="${href}">${esc(text)}<em>${n}</em></a>`;
    const side = GROUPS.map(g => `<h4>${g}</h4>` + L('#explore/' + g.toLowerCase(), 'All ' + g.toLowerCase(), S.models.filter(m => m.group === g).length, grp === g) + typesIn(g).map(t => L('#explore/' + t, S.models.find(m => m.type === t).typeLabel, S.models.filter(m => m.type === t).length, type === t)).join('')).join('')
      + '<h4>Makers</h4>' + Object.entries(S.providers).map(([k, v]) => L('#explore/maker-' + k, v, S.models.filter(m => m.provider === k).length, maker === k)).join('');
    view().innerHTML = `<div class="wrap xgrid"><aside class="side">${L('#explore', 'All models', S.models.length, !f)}${side}</aside>
      <section><div class="xbar"><h1>${esc(title)}</h1><input id="xq" type="search" placeholder="Search by name, maker or task" value="${esc(MK.exploreQ || '')}" aria-label="Search models">
      <select id="xsort" aria-label="Sort"><option value="feat">Featured</option><option value="price">Price: low to high</option><option value="name">Name A to Z</option></select></div><div id="xgrid"></div></section></div>`;
    const draw = () => {
      const q = ($('#xq').value || '').trim().toLowerCase(); MK.exploreQ = $('#xq').value;
      let list = S.models.filter(m => (!grp || m.group === grp) && (!maker || m.provider === maker) && (!type || m.type === type) && (!q || `${m.name} ${m.providerName} ${m.typeLabel} ${m.id}`.toLowerCase().includes(q)));
      const s = $('#xsort').value;
      if (s === 'price') list = [...list].sort((a, b) => a.price.usd - b.price.usd);
      if (s === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
      $('#xgrid').innerHTML = list.length ? `<p class="muted small" style="margin:0 0 12px">${list.length} models</p><div class="cards">${list.map(card).join('')}</div>` : `<div class="empty">No models match “${esc(q)}”.</div>`;
    };
    $('#xq').addEventListener('input', draw); $('#xsort').addEventListener('change', draw);
    draw();
  }

  /* ---------- Pricing ---------- */
  function pricing() {
    view().innerHTML = `<div class="wrap band"><h1 class="pt">Simple, per-run pricing</h1><p class="lede">No subscription and no minimum. Add credit, and each run is charged at the price below. If a run fails, the charge is refunded automatically.</p>
      <div class="pgrid"><div class="panel"><h3>Pay as you go</h3><p class="muted" style="margin:8px 0 16px">Top up any amount from $5. Credit never expires.</p><a class="btn wide" href="${S.user ? '#dashboard' : '#signup'}">${S.user ? 'Add credit' : 'Create account'}</a></div>
      <div class="panel"><h3>How prices work</h3><p class="muted" style="margin-top:8px">Video models are mostly priced per second of output. Images and 3D are priced per run, and speech per 1,000 characters. The playground shows the exact cost before you generate.</p></div>
      <div class="panel"><h3>Teams and volume</h3><p class="muted" style="margin-top:8px">Running at scale? Use the API with as many keys as you need. They all draw from one balance.</p></div></div>
      <div class="xbar" style="margin-top:40px"><h2>Model prices</h2><input id="pq" type="search" placeholder="Filter models" aria-label="Filter prices"></div>
      <div id="ptable"></div></div>`;
    const draw = () => {
      const q = $('#pq').value.toLowerCase();
      $('#ptable').innerHTML = GROUPS.map(g => {
        const ms = S.models.filter(m => m.group === g && (!q || `${m.name} ${m.providerName} ${m.typeLabel}`.toLowerCase().includes(q)));
        if (!ms.length) return '';
        return `<h3 style="margin:28px 0 10px">${g}</h3><table class="stack"><thead><tr><th>Model</th><th>Maker</th><th>Task</th><th class="num">Price</th></tr></thead><tbody>${ms.map(m => `<tr><td><a href="#model/${esc(m.id)}">${esc(m.name)}</a></td><td>${esc(m.providerName)}</td><td>${esc(m.typeLabel)}</td><td class="num dawn">${esc(usd(m.price.usd, 3))} ${esc(unit(m.price))}</td></tr>`).join('')}</tbody></table>`;
      }).join('') || '<div class="empty">No models match.</div>';
    };
    $('#pq').addEventListener('input', draw); draw();
  }

  /* ---------- Docs ---------- */
  function docs() {
    const o = location.origin;
    const sections = [
      ['quick-start', 'Quick start', `<ol class="steps"><li><a href="#signup">Create an account</a> and add credit in your dashboard.</li><li>Create an API key under <a href="#dashboard/keys">API keys</a>. It is shown once, so store it safely.</li><li>Start a run with <code>POST /api/v1/run/{model-id}</code>, then read the result with <code>GET /api/v1/jobs/{id}</code>.</li></ol>`],
      ['auth', 'Authentication', `<p>Send your key in the <code>Authorization</code> header on every request.</p><pre><code>Authorization: Bearer mk_your_key_here</code></pre><p class="muted small">Keys are tied to your account and draw from your balance. Delete a key in the dashboard to revoke it instantly.</p>`],
      ['upload', 'Upload a file', `<p>Models that take an image, video or audio accept either an https link or a file you upload here. Send the raw file with its content type. PNG, JPG, WebP, MP4, MOV, MP3 and WAV up to 200 MB are accepted.</p><pre><code>curl -X POST ${o}/api/upload \\
  -H "Authorization: Bearer $MIDKNIGHT_KEY" \\
  -H "Content-Type: image/png" \\
  --data-binary @photo.png

{ "data": { "url": "/files/u/Xb3…png", "mime": "image/png", "size": 482113 } }</code></pre><p>Pass the returned <code>url</code> as the value of the model's image or video field.</p>`],
      ['run', 'Run a model', `<p>Every model page lists its fields under the API tab. The body is a flat JSON object of those fields.</p><pre><code>curl -X POST ${o}/api/v1/run/bytedance/seedance-2.5/image-to-video \\
  -H "Authorization: Bearer $MIDKNIGHT_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt": "Waves roll in at dusk", "image": "/files/u/Xb3…png", "duration": 5}'

{ "data": { "id": "j_8Qw…", "status": "created", "cost": 0.6, "outputs": [] } }</code></pre><p>The cost is taken from your balance when the run starts and refunded if it fails.</p>`],
      ['result', 'Get the result', `<p>Poll every few seconds until <code>status</code> is <code>completed</code> or <code>failed</code>. Video usually takes 30 seconds to 5 minutes, images a few seconds.</p><pre><code>curl ${o}/api/v1/jobs/j_8Qw… -H "Authorization: Bearer $MIDKNIGHT_KEY"

{ "data": { "id": "j_8Qw…", "model": "bytedance/seedance-2.5/image-to-video",
  "status": "completed", "outputs": ["/files/o/kP2…mp4"], "cost": 0.6,
  "execution_ms": 48210, "error": null } }</code></pre><p>Output paths are relative to <code>${o}</code> and do not expire.</p>`],
      ['node', 'Node.js example', `<pre><code>const KEY = process.env.MIDKNIGHT_KEY, BASE = '${o}';
const h = { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };

const { data } = await (await fetch(BASE + '/api/v1/run/google/gemini-3.1-flash-image/text-to-image', {
  method: 'POST', headers: h, body: JSON.stringify({ prompt: 'A lighthouse under a full moon' })
})).json();

let job;
do {
  await new Promise(r => setTimeout(r, 3000));
  job = (await (await fetch(BASE + '/api/v1/jobs/' + data.id, { headers: h })).json()).data;
} while (!['completed', 'failed'].includes(job.status));
console.log(job.outputs.map(p => BASE + p));</code></pre>`],
      ['python', 'Python example', `<pre><code>import os, time, requests
BASE, KEY = "${o}", os.environ["MIDKNIGHT_KEY"]
h = {"Authorization": f"Bearer {KEY}"}

job = requests.post(f"{BASE}/api/v1/run/kling/kling-4.0/text-to-video", headers=h,
                    json={"prompt": "A fox runs through snow at night", "duration": 5}).json()["data"]
while job["status"] not in ("completed", "failed"):
    time.sleep(5)
    job = requests.get(f"{BASE}/api/v1/jobs/{job['id']}", headers=h).json()["data"]
print([BASE + p for p in job["outputs"]], job["error"])</code></pre>`],
      ['more', 'Other endpoints', `<table class="stack"><thead><tr><th>Endpoint</th><th>What it does</th></tr></thead><tbody>
        <tr><td><code>GET /api/v1/jobs?model=&amp;limit=50</code></td><td>Your recent runs, newest first</td></tr>
        <tr><td><code>GET /api/v1/balance</code></td><td>Your balance in USD</td></tr>
        <tr><td><code>GET /api/catalog</code></td><td>All models with their fields and prices (no key needed)</td></tr></tbody></table>`],
      ['errors', 'Errors', `<table class="stack"><thead><tr><th>Status</th><th>Meaning</th></tr></thead><tbody>
        <tr><td>400</td><td>A field is missing or invalid. The message names it.</td></tr><tr><td>401</td><td>No key, or the key was deleted.</td></tr>
        <tr><td>402</td><td>Not enough credit for this run.</td></tr><tr><td>404</td><td>Unknown model or job id.</td></tr>
        <tr><td>429</td><td>Too many runs in progress. Wait for one to finish.</td></tr><tr><td>503</td><td>The model is offline right now.</td></tr></tbody></table>`],
    ];
    view().innerHTML = `<div class="wrap dgrid2"><nav class="toc" aria-label="Docs sections"><h4>API docs</h4>${sections.map(([id, t]) => `<a href="#docs" data-to="${id}">${t}</a>`).join('')}<a href="#explore">Model IDs →</a></nav>
      <article class="doc"><h1 class="pt">Midknight API</h1><p class="lede">One REST API for every model on Midknight. Base URL: <code>${esc(o)}</code></p>${sections.map(([id, t, h]) => `<section id="d-${id}"><h2>${t}</h2>${h}</section>`).join('')}</article></div>`;
    $$('.toc a[data-to]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); document.getElementById('d-' + a.dataset.to).scrollIntoView({ behavior: 'smooth' }); }));
  }

  route(/^explore(?:\/(.+))?$/, explore);
  route(/^pricing$/, pricing);
  route(/^docs$/, docs);
  return { home, explore, pricing, docs };
})();
