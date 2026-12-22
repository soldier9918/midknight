// Tiny JSON-file database. Fine for a single server and thousands of users.
// For heavy traffic, swap this module for Postgres; the rest of the app only uses these functions.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
for (const d of ['', 'files/u', 'files/o']) fs.mkdirSync(path.join(DIR, d), { recursive: true });
const FILE = path.join(DIR, 'db.json');
const PRICES = path.join(DIR, 'prices.json');

const empty = () => ({ users: [], sessions: {}, apiKeys: [], jobs: [], ledger: [], payments: {} });
let db = empty();
try { db = { ...empty(), ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}

let timer = null;
function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  }, 150);
}
function flush() { if (timer) { clearTimeout(timer); timer = null; fs.writeFileSync(FILE, JSON.stringify(db)); } }
process.on('exit', flush);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { flush(); process.exit(0); });

const id = (p = '') => p + crypto.randomBytes(9).toString('base64url');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

let prices = {};
try { prices = JSON.parse(fs.readFileSync(PRICES, 'utf8')); } catch {}
function savePrices(p) { prices = p; fs.writeFileSync(PRICES, JSON.stringify(p, null, 2)); }

module.exports = { db, save, id, sha, DIR, getPrices: () => prices, savePrices };
