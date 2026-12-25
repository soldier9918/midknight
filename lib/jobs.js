// Runs generations: validates input, charges credit, calls the provider,
// polls in the background, copies results to local storage, refunds on failure.
'use strict';
const { db, save, id, getPrices } = require('./store');
const { byId, PROVIDERS } = require('./catalog');
const { adapterFor, ProviderError } = require('./providers');
const media = require('./media');
const acc = require('./accounts');

const POLL_MS = Number(process.env.POLL_MS || 5000);
const MAX_MS = 60 * 60 * 1000;
const MAX_RUNNING_PER_USER = Number(process.env.MAX_RUNNING_PER_USER || 5);
class JobError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

const providerKey = m => process.env[PROVIDERS[m.provider].env] || '';
const priceOf = m => ({ ...m.price, ...(getPrices()[m.id] || {}) });
const DEFAULT_SECONDS = { byteplus: 5, kling: 10, dashscope: 5, minimax: 6 };

function estimate(m, inp = {}) {
  const p = priceOf(m);
  const k = p.scale?.by[inp[p.scale.field]] ?? 1;
  if (p.per === 'second') return p.usd * k * (Number(inp.duration) || DEFAULT_SECONDS[m.provider] || 5);
  if (p.per === '1k_chars') return Math.max(0.001, p.usd * String(inp.text || '').length / 1000);
  return p.usd;
}

function validate(m, input) {
  const out = {};
  for (const f of m.fields) {
    let v = input?.[f.name];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
    if (empty) { if (f.required) throw new JobError(`${f.label} is required.`); continue; }
    switch (f.kind) {
      case 'image': case 'video': if (!media.isInput(v)) throw new JobError(`${f.label} must be an uploaded file or an https link.`); break;
      case 'images': v = Array.isArray(v) ? v : [v]; if (v.length > f.max) throw new JobError(`${f.label}: up to ${f.max} files.`); if (!v.every(media.isInput)) throw new JobError(`${f.label} must be uploaded files or https links.`); break;
      case 'select': if (!f.options.map(String).includes(String(v))) throw new JobError(`Invalid ${f.label}.`); if (f.number) v = Number(v); break;
      case 'bool': v = v === true || v === 'true'; break;
      case 'number': v = Number(v); if (!Number.isFinite(v) || (f.min != null && v < f.min) || (f.max != null && v > f.max)) throw new JobError(`Invalid ${f.label}.`); break;
      default: v = String(v).slice(0, 20000);
    }
    out[f.name] = v;
  }
  return out;
}

const view = j => ({ id: j.id, model: j.model, status: j.status, outputs: j.outputs, error: j.error, cost: j.cost / acc.USD, prompt: j.prompt, created_at: j.createdAt, completed_at: j.completedAt || null, execution_ms: j.completedAt ? j.completedAt - j.createdAt : null });

function submit(user, modelId, input) {
  const m = byId.get(modelId);
  if (!m || (m.adminOnly && !user.admin)) throw new JobError('Unknown model.', 404);
  if (!providerKey(m)) throw new JobError(`${m.name} is offline: this site has no ${m.providerName} key yet.`, 503);
  if (db.jobs.filter(j => j.userId === user.id && (j.status === 'created' || j.status === 'processing')).length >= MAX_RUNNING_PER_USER) throw new JobError(`You already have ${MAX_RUNNING_PER_USER} generations running. Wait for one to finish.`, 429);
  const clean = validate(m, input);
  const cost = Math.round(estimate(m, clean) * acc.USD);
  const job = { id: id('j_'), userId: user.id, model: m.id, input: clean, prompt: String(clean.prompt || clean.text || '').slice(0, 300), status: 'created', outputs: [], error: null, cost, task: null, createdAt: Date.now() };
  acc.charge(user, cost, `${m.name} · ${m.typeLabel}`, job.id);
  db.jobs.push(job); save();
  run(job);
  return view(job);
}

async function run(job) {
  const m = byId.get(job.model);
  try {
    const r = await adapterFor(m).submit(m, job.input, providerKey(m));
    slim(job);
    if (r.outputs) return finish(job, r.outputs);
    job.task = r.task; job.status = 'processing'; job.errors = 0; save();
    later(job);
  } catch (e) { slim(job); fail(job, e.message); }
}

// Inline base64 inputs can be huge; keep only links in the database
function slim(job) {
  for (const [k, v] of Object.entries(job.input)) {
    if (typeof v === 'string' && v.startsWith('data:')) job.input[k] = '(inline file)';
    if (Array.isArray(v)) job.input[k] = v.map(x => (typeof x === 'string' && x.startsWith('data:') ? '(inline file)' : x));
  }
}

function later(job) { setTimeout(() => tick(job), POLL_MS); }
async function tick(job) {
  const m = byId.get(job.model);
  if (Date.now() - job.createdAt > MAX_MS) return fail(job, 'Timed out after 60 minutes.');
  try {
    const r = await adapterFor(m).poll(m, job.task, providerKey(m));
    job.errors = 0;
    if (r.status === 'completed') return finish(job, r.outputs);
    if (r.status === 'failed') return fail(job, r.error);
  } catch (e) {
    if (++job.errors >= 8) return fail(job, e.message);
  }
  later(job);
}

async function finish(job, outputs) {
  try {
    const saved = [];
    for (const o of outputs.filter(o => o && (o.url || o.b64 || o.hex))) saved.push(await media.saveOutput(o));
    if (!saved.length) return fail(job, 'The provider returned no output.');
    job.outputs = saved; job.status = 'completed'; job.completedAt = Date.now();
    save();
  } catch (e) { fail(job, e.message); }
}

function fail(job, msg) {
  job.status = 'failed'; job.error = String(msg || 'Generation failed').slice(0, 500); job.completedAt = Date.now();
  const u = db.users.find(x => x.id === job.userId);
  if (u && job.cost && !job.refunded) { job.refunded = true; acc.credit(u, job.cost, 'Refund: generation failed', job.id); }
  save();
}

// After a restart, pick up anything still in flight
function resume() {
  for (const j of db.jobs) {
    if (j.status === 'processing' && j.task) later(j);
    else if (j.status === 'created') fail(j, 'Interrupted by a server restart.');
  }
}

const get = (user, jid) => { const j = db.jobs.find(x => x.id === jid && (x.userId === user.id || user.admin)); if (!j) throw new JobError('Not found.', 404); return view(j); };
const history = (user, { model, limit = 50 } = {}) => db.jobs.filter(j => j.userId === user.id && (!model || j.model === model)).slice(-Math.min(200, limit)).reverse().map(view);

module.exports = { submit, get, history, resume, estimate, priceOf, providerKey, JobError, ProviderError };
