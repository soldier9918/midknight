// Users, sessions, API keys and credit balances.
// Balances are stored in micro-dollars (1 USD = 1,000,000) so maths stays exact.
'use strict';
const crypto = require('crypto');
const { db, save, id, sha } = require('./store');

const USD = 1e6;
const SIGNUP_USD = Number(process.env.SIGNUP_CREDITS_USD || 0);
const SESSION_DAYS = 30;

class AuthError extends Error { constructor(m, status = 401) { super(m); this.status = status; } }

const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const publicUser = u => u && ({ id: u.id, email: u.email, admin: !!u.admin, balance: u.balance / USD, createdAt: u.createdAt });

function signup(email, password) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new AuthError('Enter a valid email address.', 400);
  if (String(password || '').length < 8) throw new AuthError('Use a password of at least 8 characters.', 400);
  if (db.users.some(u => u.email === email)) throw new AuthError('An account with that email already exists. Sign in instead.', 409);
  const salt = crypto.randomBytes(16).toString('hex');
  const u = { id: id('u_'), email, salt, hash: scrypt(password, salt), admin: db.users.length === 0, balance: Math.round(SIGNUP_USD * USD), createdAt: Date.now() };
  db.users.push(u);
  if (u.balance) addLedger(u, u.balance, 'Welcome credit');
  save();
  return u;
}

function login(email, password) {
  const u = db.users.find(x => x.email === String(email || '').trim().toLowerCase());
  const ok = u && crypto.timingSafeEqual(Buffer.from(scrypt(String(password || ''), u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
  if (!ok) throw new AuthError('Wrong email or password.');
  return u;
}

function createSession(u) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.sessions[sha(token)] = { userId: u.id, exp: Date.now() + SESSION_DAYS * 864e5 };
  save();
  return token;
}
function endSession(token) { if (token) { delete db.sessions[sha(token)]; save(); } }

function createApiKey(u, name) {
  const key = 'mk_' + crypto.randomBytes(24).toString('base64url');
  const rec = { id: id('k_'), userId: u.id, name: String(name || 'API key').slice(0, 60), hash: sha(key), preview: key.slice(0, 7) + '…' + key.slice(-4), createdAt: Date.now(), lastUsed: null };
  db.apiKeys.push(rec); save();
  return { ...publicKey(rec), key };
}
const publicKey = k => ({ id: k.id, name: k.name, preview: k.preview, createdAt: k.createdAt, lastUsed: k.lastUsed });
const listKeys = u => db.apiKeys.filter(k => k.userId === u.id).map(publicKey);
function deleteKey(u, kid) { const i = db.apiKeys.findIndex(k => k.id === kid && k.userId === u.id); if (i >= 0) { db.apiKeys.splice(i, 1); save(); } }

function cookie(req, name) {
  const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(req.headers.cookie || '');
  return m ? decodeURIComponent(m[1]) : null;
}
// Session cookie (website) or Bearer API key (programmatic)
function userFrom(req) {
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer mk_')) {
    const k = db.apiKeys.find(x => x.hash === sha(auth.slice(7).trim()));
    if (!k) return null;
    if (!k.lastUsed || Date.now() - k.lastUsed > 6e4) { k.lastUsed = Date.now(); save(); }
    return db.users.find(u => u.id === k.userId) || null;
  }
  const t = cookie(req, 'mk_session');
  const s = t && db.sessions[sha(t)];
  if (!s || s.exp < Date.now()) return null;
  return db.users.find(u => u.id === s.userId) || null;
}

function addLedger(u, amount, note, ref) {
  db.ledger.push({ id: id('t_'), userId: u.id, amount, balance: u.balance, note, ref: ref || null, at: Date.now() });
}
function charge(u, amount, note, ref) {
  if (u.balance < amount) throw new AuthError(`Not enough credit. This run costs $${(amount / USD).toFixed(4)} and your balance is $${(u.balance / USD).toFixed(4)}. Top up in your dashboard.`, 402);
  u.balance -= amount; addLedger(u, -amount, note, ref); save();
}
function credit(u, amount, note, ref) { u.balance += amount; addLedger(u, amount, note, ref); save(); }
const ledgerFor = (u, limit = 100) => db.ledger.filter(t => t.userId === u.id).slice(-limit).reverse().map(t => ({ ...t, amount: t.amount / USD, balance: t.balance / USD }));

module.exports = { USD, AuthError, signup, login, createSession, endSession, createApiKey, listKeys, deleteKey, userFrom, cookie, charge, credit, ledgerFor, publicUser };
