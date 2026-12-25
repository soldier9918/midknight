// Midknight — AI model platform server (Node 18+, no dependencies)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { db, save, getPrices, savePrices, DIR } = require('./lib/store');
const { MODELS, PROVIDERS, byId } = require('./lib/catalog');
const acc = require('./lib/accounts');
const jobs = require('./lib/jobs');
const media = require('./lib/media');
const stripe = require('./lib/stripe');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', ...Object.fromEntries(Object.entries(media.EXT_MIME).map(([e, m]) => ['.' + e, m])) };
const SECURE = /^https:/.test(media.PUBLIC_URL);

const send = (res, status, obj, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(obj)); };
const fail = (status, message) => Object.assign(new Error(message), { status });

function body(req, limit = 30 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(fail(413, 'Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
    req.on('error', reject);
  });
}
const json = async req => { const t = await body(req); try { return JSON.parse(t || '{}'); } catch { throw fail(400, 'Body must be JSON'); } };

// login throttling
const tries = new Map();
function throttle(req) {
  const ip = req.socket.remoteAddress, now = Date.now(), t = tries.get(ip) || { n: 0, reset: now + 15 * 6e4 };
  if (now > t.reset) { t.n = 0; t.reset = now + 15 * 6e4; }
  if (++t.n > 20) throw fail(429, 'Too many attempts. Try again in 15 minutes.');
  tries.set(ip, t);
}
const sessionCookie = (token, maxAge) => `mk_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${SECURE ? '; Secure' : ''}`;

function publicModel(m) {
  const { run, ...rest } = m;
  return { ...rest, price: jobs.priceOf(m), online: !!jobs.providerKey(m) };
}

async function api(req, res, p) {
  const method = req.method;
  const user = acc.userFrom(req);
  const viaCookie = user && !String(req.headers.authorization || '').startsWith('Bearer ');
  // Cookie-authenticated writes must come from our own pages (blocks cross-site requests)
  if (viaCookie && method !== 'GET' && req.headers['x-mk'] !== '1') throw fail(403, 'Missing request header');
  const need = () => { if (!user) throw fail(401, 'Sign in first, or send an API key as "Authorization: Bearer mk_…".'); return user; };
  const admin = () => { if (!need().admin) throw fail(403, 'Admins only'); return user; };

  // ---- public ----
  if (p === '/api/catalog' && method === 'GET') return send(res, 200, { models: MODELS.filter(m => !m.adminOnly || user?.admin).map(publicModel), providers: Object.fromEntries(Object.entries(PROVIDERS).map(([k, v]) => [k, v.name])), defaultSeconds: { byteplus: 5, kling: 10, dashscope: 5, minimax: 6 }, stripe: stripe.enabled() });
  if (p === '/api/me' && method === 'GET') return send(res, 200, { user: acc.publicUser(user) });

  // ---- auth ----
  if (p === '/api/auth/signup' && method === 'POST') {
    throttle(req);
    const { email, password } = await json(req);
    const u = acc.signup(email, password);
    return send(res, 200, { user: acc.publicUser(u) }, { 'Set-Cookie': sessionCookie(acc.createSession(u), 30 * 86400) });
  }
  if (p === '/api/auth/login' && method === 'POST') {
    throttle(req);
    const { email, password } = await json(req);
    const u = acc.login(email, password);
    return send(res, 200, { user: acc.publicUser(u) }, { 'Set-Cookie': sessionCookie(acc.createSession(u), 30 * 86400) });
  }
  if (p === '/api/auth/logout' && method === 'POST') { acc.endSession(acc.cookie(req, 'mk_session')); return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) }); }

  // ---- uploads ----
  if (p === '/api/upload' && method === 'POST') { need(); const f = await media.saveUpload(req); return send(res, 200, { data: f }); }

  // ---- generation API (same for the website and API-key users) ----
  if (p.startsWith('/api/v1/run/') && method === 'POST') {
    const out = jobs.submit(need(), decodeURIComponent(p.slice('/api/v1/run/'.length)), await json(req));
    return send(res, 200, { data: out });
  }
  if (p.startsWith('/api/v1/jobs/') && method === 'GET') return send(res, 200, { data: jobs.get(need(), p.slice('/api/v1/jobs/'.length)) });
  if (p === '/api/v1/jobs' && method === 'GET') {
    const q = new URL(req.url, 'http://x').searchParams;
    return send(res, 200, { data: jobs.history(need(), { model: q.get('model') || '', limit: Number(q.get('limit')) || 50 }) });
  }
  if (p === '/api/v1/balance' && method === 'GET') return send(res, 200, { data: { balance: need().balance / acc.USD } });

  // ---- account ----
  if (p === '/api/keys' && method === 'GET') return send(res, 200, { data: acc.listKeys(need()) });
  if (p === '/api/keys' && method === 'POST') { const { name } = await json(req); return send(res, 200, { data: acc.createApiKey(need(), name) }); }
  if (p.startsWith('/api/keys/') && method === 'DELETE') { acc.deleteKey(need(), p.slice('/api/keys/'.length)); return send(res, 200, { ok: true }); }
  if (p === '/api/ledger' && method === 'GET') return send(res, 200, { data: acc.ledgerFor(need()) });
  if (p === '/api/billing/checkout' && method === 'POST') {
    if (!stripe.enabled()) throw fail(400, 'Card payments are not set up on this site yet.');
    const { usd } = await json(req);
    const origin = media.PUBLIC_URL || `http://${req.headers.host}`;
    return send(res, 200, { url: await stripe.checkout(need(), usd, origin) });
  }
  if (p === '/api/stripe/webhook' && method === 'POST') { stripe.webhook(await body(req, 1e6), req.headers['stripe-signature']); return send(res, 200, { received: true }); }

  // ---- admin ----
  if (p === '/api/admin/overview' && method === 'GET') {
    admin();
    const done = db.jobs.filter(j => j.status === 'completed');
    return send(res, 200, {
      providers: Object.entries(PROVIDERS).map(([k, v]) => ({ id: k, name: v.name, env: v.env, key: !!process.env[v.env], console: v.console })),
      users: db.users.map(u => ({ ...acc.publicUser(u), jobs: db.jobs.filter(j => j.userId === u.id).length })),
      stats: { users: db.users.length, jobs: db.jobs.length, completed: done.length, revenue: done.reduce((s, j) => s + j.cost, 0) / acc.USD },
      publicUrl: media.PUBLIC_URL || null, stripe: stripe.enabled(),
    });
  }
  if (p === '/api/admin/credit' && method === 'POST') {
    admin();
    const { userId, usd, note } = await json(req);
    const u = db.users.find(x => x.id === userId);
    const amt = Math.round(Number(usd) * acc.USD);
    if (!u || !Number.isFinite(amt) || amt === 0) throw fail(400, 'Pick a user and a non-zero amount');
    if (u.balance + amt < 0) throw fail(400, 'Balance cannot go below zero');
    acc.credit(u, amt, String(note || (amt > 0 ? 'Credit from admin' : 'Adjustment by admin')).slice(0, 80));
    return send(res, 200, { user: acc.publicUser(u) });
  }
  if (p === '/api/admin/prices' && method === 'PUT') {
    admin();
    const incoming = await json(req), next = {};
    for (const [mid, v] of Object.entries(incoming)) {
      const m = byId.get(mid);
      if (m && Number(v?.usd) >= 0) next[mid] = { per: m.price.per, usd: Number(v.usd) };
    }
    savePrices(next);
    return send(res, 200, { ok: true });
  }
  throw fail(404, 'Not found');
}

function serveFile(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const isMedia = file.includes(path.sep + 'files' + path.sep);
    const head = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': isMedia ? 'public, max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' };
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range && isMedia) {
      const start = range[1] ? Number(range[1]) : st.size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (start >= st.size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  try {
    if (p.startsWith('/api/')) return await api(req, res, p);
    if (p === '/billing/return') {
      const sid = new URL(req.url, 'http://x').searchParams.get('session_id');
      try { await stripe.confirm(sid); } catch {}
      res.writeHead(302, { Location: '/#dashboard' }); return res.end();
    }
    if (p.startsWith('/files/')) {
      const m = /^\/files\/(u|o)\/([A-Za-z0-9_-]+\.[a-z0-9]+)$/.exec(p);
      if (!m) { res.writeHead(404); return res.end(); }
      return serveFile(req, res, path.join(DIR, 'files', m[1], m[2]));
    }
    const file = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : p));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file)) return serveFile(req, res, path.join(PUBLIC, 'index.html'));
    serveFile(req, res, file);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    send(res, status, { error: status === 500 ? 'Server error' : e.message });
  }
}).listen(PORT, () => {
  jobs.resume();
  console.log(`Midknight running on http://localhost:${PORT}`);
  for (const [, v] of Object.entries(PROVIDERS)) console.log(`  ${v.name.padEnd(18)} ${process.env[v.env] ? 'ready' : 'offline (set ' + v.env + ')'}`);
  if (!media.PUBLIC_URL) console.log('  Note: set PUBLIC_URL to your https address so video-input models (Kling edit, motion control) can read uploads.');
  if (!db.users.length) console.log('  The first account you create becomes the admin.');
});
