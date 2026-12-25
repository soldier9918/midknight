// Sign in / sign up, dashboard, history and admin
(() => {
  'use strict';
  const { $, $$, esc, S, api, usd, toast, route, view, ago, unit } = MK;

  function auth(mode) {
    const signup = mode === 'signup';
    if (S.user) { location.hash = '#dashboard'; return; }
    view().innerHTML = `<div class="wrap authw"><form class="panel auth" id="af" novalidate>
      <img src="/logo.svg" width="44" height="44" alt=""><h1>${signup ? 'Create your account' : 'Welcome back'}</h1>
      <p class="muted">${signup ? 'One account for every model on Midknight.' : 'Sign in to run models and see your history.'}</p>
      <label class="fld"><span>Email</span><input id="ae" type="email" autocomplete="email" required></label>
      <label class="fld"><span>Password</span><input id="ap" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="8" required>${signup ? '<span class="hint">At least 8 characters.</span>' : ''}</label>
      <div id="aerr"></div>
      <button class="btn wide" type="submit">${signup ? 'Create account' : 'Sign in'}</button>
      <p class="muted small" style="text-align:center;margin-top:14px">${signup ? 'Already have an account? <a href="#login">Sign in</a>' : 'New here? <a href="#signup">Create an account</a>'}</p></form></div>`;
    $('#ae').focus();
    $('#af').addEventListener('submit', async e => {
      e.preventDefault();
      const b = e.target.querySelector('button[type=submit]'); b.disabled = true;
      try {
        const { user } = await api(signup ? '/api/auth/signup' : '/api/auth/login', { method: 'POST', body: { email: $('#ae').value, password: $('#ap').value } });
        S.user = user; await MK.loadCatalog().catch(() => {}); MK.renderWho();
        toast(signup ? 'Account created' : 'Signed in');
        let next = '#dashboard'; try { next = sessionStorage.getItem('mk.next') || next; sessionStorage.removeItem('mk.next'); } catch {}
        location.hash = next;
      } catch (er) { $('#aerr').innerHTML = `<div class="err" style="margin-bottom:14px">${esc(er.message)}</div>`; b.disabled = false; }
    });
  }

  const needUser = () => { if (!S.user) { try { sessionStorage.setItem('mk.next', location.hash); } catch {} location.hash = '#login'; return false; } return true; };

  async function dashboard(section) {
    if (!needUser()) return;
    await MK.refreshUser();
    const u = S.user;
    view().innerHTML = `<div class="wrap band dash">
      <div class="head"><div><h1 class="pt" style="font-size:clamp(30px,4vw,44px)">Dashboard</h1><p class="muted">${esc(u.email)}${u.admin ? ' · <a href="#admin">Admin</a>' : ''}</p></div><a class="btn" href="#explore">Run a model</a></div>
      <div class="dgrid3">
        <div class="panel balc"><span class="muted small">Balance</span><b class="bignum">${usd(u.balance)}</b>
          ${S.stripe ? `<div class="row amts">${[10, 25, 50, 100].map(a => `<button class="btn ghost sm" type="button" data-a="${a}">$${a}</button>`).join('')}</div><div class="row"><input id="amt" type="number" min="5" max="1000" step="1" placeholder="Other amount" aria-label="Top-up amount" style="flex:1"><button class="btn" id="topup" type="button">Add credit</button></div><p class="muted small">Card payments by Stripe. Credit never expires.</p>`
            : `<p class="muted small">Card top-ups aren't switched on for this site yet. Ask the site owner to add credit to your account.</p>`}</div>
        <div class="panel"><div class="ftop"><h3>Recent runs</h3><a class="btn ghost sm" href="#history">All</a></div><div id="recent"><p class="muted">Loading…</p></div></div>
      </div>
      <div class="panel" id="keys" style="margin-top:16px"><div class="ftop"><h3>API keys</h3><form class="row" id="kf"><input id="kn" placeholder="Key name, e.g. production" aria-label="Key name" maxlength="60" style="width:240px"><button class="btn sm" type="submit">Create key</button></form></div>
        <div id="newKey"></div><div id="klist"></div><p class="muted small" style="margin-top:10px">Send a key as <code>Authorization: Bearer mk_…</code>. See the <a href="#docs">API docs</a>.</p></div>
      <div class="panel" style="margin-top:16px"><h3>Transactions</h3><div id="ledger" class="scroll" style="margin-top:10px"></div></div></div>`;

    if (S.stripe) {
      const buy = async usdAmt => { try { const { url } = await api('/api/billing/checkout', { method: 'POST', body: { usd: usdAmt } }); location.href = url; } catch (e) { toast(e.message); } };
      $$('.amts button').forEach(b => b.addEventListener('click', () => buy(Number(b.dataset.a))));
      $('#topup').addEventListener('click', () => buy(Number($('#amt').value)));
    }
    const loadKeys = async () => {
      const { data } = await api('/api/keys');
      $('#klist').innerHTML = data.length ? `<table class="stack"><thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th></th></tr></thead><tbody>${data.map(k => `<tr><td>${esc(k.name)}</td><td><code>${esc(k.preview)}</code></td><td>${ago(k.createdAt)}</td><td>${k.lastUsed ? ago(k.lastUsed) : 'Never'}</td><td class="num"><button class="btn ghost sm" type="button" data-del="${esc(k.id)}">Delete</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">No keys yet.</p>';
      $$('[data-del]').forEach(b => b.addEventListener('click', async () => { if (b.dataset.sure) { await api('/api/keys/' + b.dataset.del, { method: 'DELETE' }); toast('Key deleted'); loadKeys(); } else { b.dataset.sure = 1; b.textContent = 'Confirm delete'; } }));
    };
    $('#kf').addEventListener('submit', async e => {
      e.preventDefault();
      const { data } = await api('/api/keys', { method: 'POST', body: { name: $('#kn').value || 'API key' } });
      $('#kn').value = '';
      $('#newKey').innerHTML = `<div class="note keyshow"><b>Copy your new key now. It won't be shown again.</b><div class="row" style="margin-top:8px"><code style="flex:1">${esc(data.key)}</code><button class="btn sm" type="button" id="ck">Copy</button></div></div>`;
      $('#ck').addEventListener('click', async () => { try { await navigator.clipboard.writeText(data.key); toast('Key copied'); } catch { toast('Select the key and copy it'); } });
      loadKeys();
    });
    loadKeys();
    api('/api/v1/jobs?limit=6').then(({ data }) => {
      $('#recent').innerHTML = data.length ? `<div class="rlist">${data.map(j => { const m = S.byId.get(j.model); return `<a href="#model/${esc(j.model)}"><span><b>${esc(m ? m.name : j.model)}</b> <span class="muted small">${esc(m ? m.typeLabel : '')}</span><br><span class="muted small">${esc((j.prompt || '').slice(0, 70))}</span></span><span class="num"><span class="chip ${j.status === 'completed' ? 'ok' : j.status === 'failed' ? 'off' : 'acc'}">${esc(j.status)}</span><br><span class="muted small">${ago(j.created_at)}</span></span></a>`; }).join('')}</div>` : '<p class="muted">Nothing yet. <a href="#explore">Pick a model</a> to start.</p>';
    });
    api('/api/ledger').then(({ data }) => {
      $('#ledger').innerHTML = data.length ? `<table class="stack"><thead><tr><th>When</th><th>What</th><th class="num">Amount</th><th class="num">Balance</th></tr></thead><tbody>${data.slice(0, 50).map(t => `<tr><td>${new Date(t.at).toLocaleString()}</td><td>${esc(t.note)}</td><td class="num" style="color:${t.amount < 0 ? 'var(--ink)' : 'var(--ok)'}">${t.amount < 0 ? '−' : '+'}${usd(Math.abs(t.amount), 3)}</td><td class="num">${usd(t.balance, 3)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No transactions yet.</p>';
    });
    if (section === 'keys') $('#keys').scrollIntoView();
  }

  async function history() {
    if (!needUser()) return;
    view().innerHTML = `<div class="wrap band"><h1 class="pt" style="font-size:clamp(30px,4vw,44px)">History</h1><p class="lede">Every run on your account. Results are stored, so links keep working.</p><div class="row" style="margin:20px 0"><select id="hf" style="width:auto" aria-label="Filter by type"><option value="">All types</option>${MK.GROUPS.map(g => `<option>${g}</option>`).join('')}</select></div><div id="hl"><p class="muted">Loading…</p></div></div>`;
    const { data } = await api('/api/v1/jobs?limit=200');
    const draw = () => {
      const g = $('#hf').value;
      const list = data.filter(j => !g || S.byId.get(j.model)?.group === g);
      $('#hl').innerHTML = list.length ? `<div class="hist">${list.map(j => { const m = S.byId.get(j.model) || { output: 'video', name: j.model }; return `<div class="panel">${j.status === 'completed' ? MK.outputs(m, j.outputs.slice(0, 1), false) : `<div class="${j.status === 'failed' ? 'err' : 'note'}">${esc(j.status === 'failed' ? j.error : 'In progress…')}</div>`}<p style="margin-top:8px"><a href="#model/${esc(j.model)}">${esc(m.name)}</a> <span class="muted small">${esc(m.typeLabel || '')}</span></p><p class="muted small">${esc((j.prompt || '').slice(0, 120))}</p><p class="muted small">${ago(j.created_at)} · ${usd(j.cost, 3)}${j.outputs[0] ? ` · <a href="${esc(j.outputs[0])}" target="_blank" rel="noopener" download>Download</a>` : ''}</p></div>`; }).join('')}</div>` : '<div class="empty">No runs yet.</div>';
    };
    $('#hf').addEventListener('change', draw); draw();
  }

  async function admin() {
    if (!needUser()) return;
    if (!S.user.admin) { view().innerHTML = '<div class="wrap band"><div class="empty">Admins only.</div></div>'; return; }
    const d = await api('/api/admin/overview');
    view().innerHTML = `<div class="wrap band"><h1 class="pt" style="font-size:clamp(30px,4vw,44px)">Admin</h1>
      <div class="stats">${[['Users', d.stats.users], ['Runs', d.stats.jobs], ['Completed', d.stats.completed], ['Charged', usd(d.stats.revenue)]].map(([a, b]) => `<div class="panel"><span class="muted small">${a}</span><b class="bignum">${b}</b></div>`).join('')}</div>
      <div class="panel" style="margin-top:16px"><h3>Provider keys</h3><p class="muted small" style="margin:6px 0 12px">Set these as environment variables on the server, then restart it. Models from a provider without a key show as Offline.</p>
        <table class="stack"><thead><tr><th>Provider</th><th>Variable</th><th>Status</th><th></th></tr></thead><tbody>${d.providers.map(p => `<tr><td>${esc(p.name)}</td><td><code>${esc(p.env)}</code></td><td>${p.key ? '<span class="chip ok">Connected</span>' : '<span class="chip off">Missing</span>'}</td><td class="num"><a href="${esc(p.console)}" target="_blank" rel="noopener">Get a key</a></td></tr>`).join('')}</tbody></table>
        <p class="small" style="margin-top:12px">${d.publicUrl ? `Public URL: <code>${esc(d.publicUrl)}</code>` : '<span class="dawn">PUBLIC_URL is not set.</span> Video-input models (Kling video edit and motion control) need it so the provider can fetch uploaded videos.'} · Card payments: ${d.stripe ? 'on' : 'off (set STRIPE_SECRET_KEY)'}</p></div>
      <div class="panel" style="margin-top:16px"><h3>Users</h3><div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Email</th><th>Joined</th><th class="num">Runs</th><th class="num">Balance</th><th>Add or remove credit</th></tr></thead><tbody>${d.users.map(u => `<tr><td>${esc(u.email)}${u.admin ? ' <span class="chip acc">admin</span>' : ''}</td><td>${new Date(u.createdAt).toLocaleDateString()}</td><td class="num">${u.jobs}</td><td class="num" data-bal="${esc(u.id)}">${usd(u.balance, 3)}</td><td><form class="row cf" data-u="${esc(u.id)}"><input type="number" step="0.01" placeholder="USD, e.g. 10 or -2" aria-label="Amount" style="width:150px"><button class="btn sm" type="submit">Apply</button></form></td></tr>`).join('')}</tbody></table></div></div>
      <div class="panel" style="margin-top:16px"><div class="ftop"><h3>Prices</h3><button class="btn sm" id="savep" type="button">Save prices</button></div>
        <p class="muted small" style="margin:6px 0 12px">What your users pay. The starting prices are examples only, so check each provider's current rates and set yours above them.</p>
        <div class="scroll"><table class="stack"><thead><tr><th>Model</th><th>Maker</th><th>Unit</th><th class="num">USD</th></tr></thead><tbody>${S.models.map(m => `<tr><td>${esc(m.name)} <span class="muted small">${esc(m.typeLabel)}</span></td><td>${esc(m.providerName)}</td><td>${esc(unit(m.price))}</td><td class="num"><input type="number" step="0.001" min="0" value="${m.price.usd}" data-p="${esc(m.id)}" aria-label="Price for ${esc(m.name)} ${esc(m.typeLabel)}" style="width:110px"></td></tr>`).join('')}</tbody></table></div></div></div>`;
    $$('.cf').forEach(f => f.addEventListener('submit', async e => {
      e.preventDefault();
      try { const { user } = await api('/api/admin/credit', { method: 'POST', body: { userId: f.dataset.u, usd: Number(f.querySelector('input').value) } }); $(`[data-bal="${user.id}"]`).textContent = usd(user.balance, 3); f.querySelector('input').value = ''; toast('Balance updated'); if (user.id === S.user.id) MK.refreshUser(); }
      catch (er) { toast(er.message); }
    }));
    $('#savep').addEventListener('click', async () => {
      const body = {}; $$('[data-p]').forEach(i => { body[i.dataset.p] = { usd: Number(i.value) }; });
      try { await api('/api/admin/prices', { method: 'PUT', body }); const c = await api('/api/catalog'); S.models = c.models; S.byId = new Map(c.models.map(m => [m.id, m])); toast('Prices saved'); } catch (er) { toast(er.message); }
    });
  }

  route(/^login$/, () => auth('login'));
  route(/^signup$/, () => auth('signup'));
  route(/^dashboard(?:\/(keys))?$/, dashboard);
  route(/^history$/, history);
  route(/^admin$/, admin);
})();
