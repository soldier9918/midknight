// Credit top-ups with Stripe Checkout (optional). No SDK needed.
// Set STRIPE_SECRET_KEY to enable. Set STRIPE_WEBHOOK_SECRET too so payments are credited
// even if the buyer closes the tab before returning to the site.
'use strict';
const crypto = require('crypto');
const { db, save } = require('./store');
const acc = require('./accounts');

const KEY = process.env.STRIPE_SECRET_KEY || '';
const WH = process.env.STRIPE_WEBHOOK_SECRET || '';
const enabled = () => !!KEY;

async function stripe(path, form) {
  const r = await fetch('https://api.stripe.com/v1' + path, {
    method: form ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + KEY, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Stripe error'), { status: 502 });
  return j;
}

async function checkout(user, usd, origin) {
  usd = Math.round(Number(usd) * 100) / 100;
  if (!(usd >= 5 && usd <= 1000)) throw Object.assign(new Error('Top-ups must be between $5 and $1,000.'), { status: 400 });
  const s = await stripe('/checkout/sessions', {
    mode: 'payment',
    success_url: `${origin}/billing/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/#dashboard`,
    client_reference_id: user.id,
    customer_email: user.email,
    'metadata[user]': user.id,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(Math.round(usd * 100)),
    'line_items[0][price_data][product_data][name]': 'Midknight credit',
  });
  return s.url;
}

// Credit a paid session exactly once
function apply(session) {
  if (session.payment_status !== 'paid' || db.payments[session.id]) return false;
  const u = db.users.find(x => x.id === session.metadata?.user);
  if (!u) return false;
  db.payments[session.id] = { userId: u.id, cents: session.amount_total, at: Date.now() };
  acc.credit(u, session.amount_total * 1e4, 'Top-up (Stripe)', session.id); // cents → micro-dollars
  save();
  return true;
}
async function confirm(sessionId) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId || '')) return false;
  return apply(await stripe('/checkout/sessions/' + sessionId));
}
function webhook(raw, sigHeader) {
  if (!WH) throw Object.assign(new Error('Webhook secret not set'), { status: 400 });
  const parts = Object.fromEntries(String(sigHeader || '').split(',').map(p => p.split('=')));
  const expected = crypto.createHmac('sha256', WH).update(`${parts.t}.${raw}`).digest('hex');
  const ok = parts.v1 && parts.v1.length === expected.length && crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
  if (!ok || Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) throw Object.assign(new Error('Bad signature'), { status: 400 });
  const ev = JSON.parse(raw);
  if (ev.type === 'checkout.session.completed') apply(ev.data.object);
}

module.exports = { enabled, checkout, confirm, webhook };
