// Uploads (user inputs) and outputs (results copied from providers so links never expire).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DIR } = require('./store');

const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const UPLOAD_TYPES = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/wav': 'wav',
};
const EXT_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', glb: 'model/gltf-binary', zip: 'application/zip' };
const MAX_UPLOAD = 200 * 1024 * 1024;

class MediaError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const rand = () => crypto.randomBytes(12).toString('base64url');

// Stream a raw request body (Content-Type = file type) to disk.
function saveUpload(req) {
  return new Promise((resolve, reject) => {
    const mime = String(req.headers['content-type'] || '').split(';')[0].trim();
    const ext = UPLOAD_TYPES[mime];
    if (!ext) return reject(new MediaError('Unsupported file type. Use PNG, JPG, WebP, MP4, MOV, MP3 or WAV.'));
    const name = `${rand()}.${ext}`, file = path.join(DIR, 'files/u', name);
    const out = fs.createWriteStream(file);
    let size = 0, failed = false;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_UPLOAD && !failed) { failed = true; out.destroy(); fs.rm(file, () => {}); req.destroy(); reject(new MediaError('File is larger than 200 MB.', 413)); }
    });
    req.pipe(out);
    out.on('finish', () => { if (!failed) resolve({ url: `/files/u/${name}`, mime, size }); });
    out.on('error', reject);
  });
}

// ---- resolving an input value (our /files URL, an external URL, or a data URL) ----
const localPath = v => {
  const rel = PUBLIC_URL && v.startsWith(PUBLIC_URL + '/files/') ? v.slice(PUBLIC_URL.length) : v;
  const m = /^\/files\/(u|o)\/([A-Za-z0-9_-]+\.[a-z0-9]+)$/.exec(rel);
  return m ? path.join(DIR, 'files', m[1], m[2]) : null;
};
const isInput = v => typeof v === 'string' && (!!localPath(v) || /^https:\/\/\S+$/i.test(v) || /^data:(image|video|audio)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/.test(v));

async function buffer(v) {
  const lp = localPath(v);
  if (lp) {
    if (!fs.existsSync(lp)) throw new MediaError('That uploaded file has expired. Upload it again.');
    return { buf: fs.readFileSync(lp), mime: EXT_MIME[path.extname(lp).slice(1)] || 'application/octet-stream' };
  }
  const d = /^data:([^;]+);base64,(.*)$/.exec(v);
  if (d) return { buf: Buffer.from(d[2], 'base64'), mime: d[1] };
  await assertPublicHost(v);
  const r = await fetch(v, { redirect: 'error' });
  if (!r.ok) throw new MediaError('Could not download ' + v);
  return { buf: Buffer.from(await r.arrayBuffer()), mime: (r.headers.get('content-type') || '').split(';')[0] || 'application/octet-stream' };
}
// Refuse links that point at private networks (stops users probing your server's network)
async function assertPublicHost(u) {
  const host = new URL(u).hostname;
  const { address } = await require('dns').promises.lookup(host);
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|f[cd]|fe80)/i.test(address) || address === '::') throw new MediaError('That link points to a private address.');
}
async function dataUrl(v) { if (v.startsWith('data:')) return v; const { buf, mime } = await buffer(v); return `data:${mime};base64,${buf.toString('base64')}`; }
async function rawBase64(v) { return (await dataUrl(v)).replace(/^data:[^;]+;base64,/, ''); }
function publicUrl(v) {
  if (/^https:\/\//i.test(v)) return v;
  const lp = localPath(v);
  if (lp && PUBLIC_URL) return PUBLIC_URL + v.replace(PUBLIC_URL, '');
  throw new MediaError('This model needs a public link to your file. Set PUBLIC_URL to your site\'s https address (see README), or paste an https link instead of uploading.');
}

// ---- saving outputs ----
async function saveOutput(item) {
  let buf, mime;
  if (item.url) {
    const r = await fetch(item.url, { headers: item.headers || {} });
    if (!r.ok) throw new MediaError(`Could not download the result (${r.status})`, 502);
    buf = Buffer.from(await r.arrayBuffer());
    mime = (r.headers.get('content-type') || '').split(';')[0];
  } else if (item.b64) { buf = Buffer.from(item.b64, 'base64'); }
  else if (item.hex) { buf = Buffer.from(item.hex, 'hex'); }
  mime = item.mime || mime;
  let ext = Object.entries(EXT_MIME).find(([, m]) => m === mime)?.[0];
  if (!ext && item.url) ext = (/\.([a-z0-9]{2,4})(\?|$)/i.exec(item.url)?.[1] || '').toLowerCase();
  if (!EXT_MIME[ext]) ext = item.ext || 'bin';
  const name = `${rand()}.${ext}`;
  fs.writeFileSync(path.join(DIR, 'files/o', name), buf);
  return `/files/o/${name}`;
}

module.exports = { saveUpload, isInput, buffer, dataUrl, rawBase64, publicUrl, saveOutput, MediaError, EXT_MIME, PUBLIC_URL };
