// Midknight front end — shared helpers, state, header/footer and router
window.MK = (() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = { models: [], providers: {}, defaultSeconds: {}, stripe: false, user: null, byId: new Map() };
  const view = () => $('#view');

  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { ...(opts.headers || {}) }, credentials: 'same-origin' };
    if (init.method !== 'GET') init.headers['x-mk'] = '1';
    if (opts.body !== undefined) {
      if (opts.raw) init.body = opts.body;
      else { init.body = JSON.stringify(opts.body); init.headers['Content-Type'] = 'application/json'; }
    }
    const r = await fetch(path, init);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || `Request failed (${r.status})`), { status: r.status });
    return j;
  }

  /* ---------- formatting ---------- */
  const usd = (v, d) => { const n = Number(v || 0), s = n.toFixed(d ?? (Math.abs(n) < 0.1 && n !== 0 ? 3 : 2)); return (n < 0 ? '−$' : '$') + s.replace('-', '').replace(/(\.\d\d\d*?)0+$/, '$1'); };
  const unit = p => p.per === 'second' ? 'per second' : p.per === '1k_chars' ? 'per 1,000 characters' : 'per run';
  const priceText = m => `${m.price.scale ? 'from ' : ''}${usd(m.price.usd * (m.price.scale ? Math.min(...Object.values(m.price.scale.by)) : 1))} ${unit(m.price).replace('per ', '/ ').replace('1,000 characters', '1k chars').replace('second', 'sec').replace('run', 'run')}`;
  const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : new Date(t).toLocaleDateString(); };
  const GROUPS = ['Video', 'Image', 'Audio', '3D'];
  const typesIn = g => [...new Set(S.models.filter(m => m.group === g).map(m => m.type))];
  const family = m => m.id.split('/')[1];
  // product line: 'Seedance 2.5 Flash' -> 'Seedance', 'GPT Image 2.6 Flare' -> 'GPT Image'
  const line = m => (m.provider === 'minimax' && m.type === 'text-to-speech' ? 'MiniMax Speech' : m.name.replace(/\s*(\d|FLUX\.2|3D).*$/, '').replace(/^$/, 'FLUX.2') || m.name);

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200); }

  /* ---------- generated artwork: a small night scene per model ---------- */
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function art(m) {
    const h = hash(family(m) + m.type), hue = [222, 248, 200, 265, 12, 32, 175][h % 7], uid = 'a' + h.toString(36) + (m.type.length);
    const stars = [...Array(14)].map((_, i) => `<circle cx="${(h >>> (i % 20)) % 320}" cy="${((h * (i + 3)) >>> 5) % 100}" r="${(i % 3) * .5 + .6}" fill="#fff" opacity="${.3 + (i % 4) * .15}"/>`).join('');
    let fg = '';
    if (m.group === 'Video') fg = `<rect x="104" y="48" width="112" height="72" rx="10" fill="#0007" stroke="#fff5"/><path d="M152 70v28l24-14z" fill="#fff"/>`;
    else if (m.group === 'Image') fg = `<rect x="110" y="40" width="100" height="84" rx="8" fill="#fff1" stroke="#fff6"/><path d="M118 116l26-30 18 18 14-12 26 24z" fill="#fff8"/><circle cx="188" cy="60" r="8" fill="#ffd8a8"/>`;
    else if (m.group === 'Audio') fg = [...Array(20)].map((_, i) => { const v = 8 + ((h >>> i) % 46) * (1 - Math.abs(i - 10) / 12); return `<rect x="${92 + i * 7}" y="${84 - v / 2}" width="4" height="${v}" rx="2" fill="#fffc"/>`; }).join('');
    else fg = `<path d="M160 40 204 64 204 112 160 136 116 112 116 64Z" fill="#fff2" stroke="#fff6"/><path d="M160 40 204 64 160 88 116 64Z" fill="#fff6"/><path d="M160 88V136" stroke="#fff6"/>`;
    return `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 18%)"/><stop offset="1" stop-color="hsl(${(hue + 30) % 360} 60% 42%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#${uid})"/>${stars}<circle cx="${250 + h % 40}" cy="34" r="16" fill="#f4f1ea" opacity=".9"/><circle cx="${258 + h % 40}" cy="29" r="15" fill="hsl(${hue} 55% 20%)"/><path d="M0 150 Q80 ${128 + h % 14} 160 146 T320 140 V180 H0Z" fill="#0006"/>${fg}</svg>`;
  }

  const card = m => `<a class="card" href="#model/${esc(m.id)}"><div class="thumb">${art(m)}</div><div class="body"><span class="prov">${esc(m.providerName)}</span><span class="name">${esc(m.name)}</span><span class="muted small">${esc(m.typeLabel)}</span><div class="meta"><span class="price">${esc(priceText(m))}</span>${m.online ? '' : '<span class="chip off">Offline</span>'}</div></div></a>`;

  /* ---------- header & footer ---------- */
  function renderWho() {
    const u = S.user, el = $('#who');
    if (!u) { el.innerHTML = `<a class="btn ghost sm" href="#login">Sign in</a><a class="btn sm" href="#signup">Sign up</a>`; return; }
    el.innerHTML = `<a class="bal" href="#dashboard" title="Balance">${usd(u.balance)}</a>
      <div class="menu" id="menu"><button type="button" aria-label="Account menu" aria-expanded="false">${esc(u.email[0].toUpperCase())}</button>
      <div class="drop"><span>${esc(u.email)}</span><a href="#dashboard">Dashboard</a><a href="#history">History</a><a href="#dashboard/keys">API keys</a>${u.admin ? '<a href="#admin">Admin</a>' : ''}<button type="button" id="logout">Sign out</button></div></div>`;
    const menu = $('#menu'), b = menu.querySelector('button');
    b.addEventListener('click', e => { e.stopPropagation(); menu.classList.toggle('open'); b.setAttribute('aria-expanded', menu.classList.contains('open')); });
    $('#logout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); S.user = null; await loadCatalog().catch(() => {}); renderWho(); location.hash = '#'; toast('Signed out'); });
  }
  document.addEventListener('click', () => $('#menu')?.classList.remove('open'));
  async function refreshUser() { try { S.user = (await api('/api/me')).user; } catch { S.user = null; } renderWho(); }

  function renderFoot() {
    const fams = [...new Map(S.models.map(m => [line(m), m])).values()].slice(0, 10);
    $('#foot').innerHTML = `<div class="wrap"><div class="fgrid">
      <div><a class="brand" href="#"><img src="/logo.svg" width="26" height="26" alt=""><span>Midknight</span></a><p class="muted small" style="margin-top:12px;max-width:26em">Video, image, speech and 3D models from their makers, behind one account and one API.</p></div>
      <div><h4>Product</h4><a href="#explore">Explore models</a><a href="#pricing">Pricing</a><a href="#docs">API docs</a><a href="#dashboard">Dashboard</a></div>
      <div><h4>Categories</h4>${GROUPS.map(g => `<a href="#explore/${g.toLowerCase()}">${g}</a>`).join('')}</div>
      <div><h4>Models</h4>${fams.map(m => `<a href="#model/${esc(m.id)}">${esc(line(m))}</a>`).join('')}</div>
      <div><h4>Account</h4><a href="#signup">Create account</a><a href="#login">Sign in</a><a href="#history">History</a><a href="#dashboard/keys">API keys</a></div>
    </div><div class="fbase"><span>© ${new Date().getFullYear()} Midknight</span><span>Model names and trademarks belong to their owners.</span></div></div>`;
  }

  /* ---------- router ---------- */
  const routes = [];
  const route = (re, fn) => routes.push([re, fn]);
  function go() {
    const h = decodeURIComponent(location.hash.slice(1));
    $$('.nav a').forEach(a => a.classList.toggle('on', h.startsWith(a.dataset.nav)));
    for (const [re, fn] of routes) { const m = re.exec(h); if (m) { fn(...m.slice(1)); return; } }
    MK.pages.home();
  }
  window.addEventListener('hashchange', () => { go(); window.scrollTo(0, 0); });
  $('#topSearch').addEventListener('submit', e => { e.preventDefault(); MK.exploreQ = $('#topQ').value; location.hash = '#explore'; if (location.hash === '#explore') go(); });

  // Signing in or out can change which models are visible, so this runs again then
  async function loadCatalog() {
    const c = await api('/api/catalog');
    S.models = c.models; S.providers = c.providers; S.defaultSeconds = c.defaultSeconds; S.stripe = c.stripe;
    S.byId = new Map(c.models.map(m => [m.id, m]));
  }
  async function boot() {
    try { await loadCatalog(); } catch { view().innerHTML = '<div class="wrap band"><div class="empty">Could not reach the server.</div></div>'; return; }
    renderFoot();
    await refreshUser();
    go();
  }

  return { $, $$, esc, S, api, usd, unit, priceText, ago, art, card, toast, route, go, boot, loadCatalog, refreshUser, renderWho, GROUPS, typesIn, family, line, view };
})();
