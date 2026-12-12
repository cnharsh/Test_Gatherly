(() => {
'use strict';
const E = window.Engine;
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { fdt, rs, pct } = E;
const wa = t => 'https://wa.me/?text=' + encodeURIComponent(t);
const partLink = id => location.origin + '/e/' + id;
const refLink = (id, rid) => location.origin + '/e/' + id + '?ref=' + encodeURIComponent(rid);
const store = {
  get(k, d) { try { const v = localStorage.getItem('gatherly:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gatherly:' + k, JSON.stringify(v)); } catch (e) {} }
};
let ME = null;
async function api(path, { method = 'GET', body, edit, root } = {}) {
  const h = { 'content-type': 'application/json' };
  if (edit) h['x-edit-token'] = edit;
  const r = await fetch((root ? '/api' : '/api/events') + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status });
  return j;
}
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2400); }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { toast('Could not copy. Select the text instead.'); } }
function drawNav() {
  $('#nav').innerHTML = ME
    ? `<a class="navlink" href="/dashboard" data-nav>My events</a><button class="btn white" data-logout>Log out</button>`
    : `<a class="navlink" href="/login" data-nav>Log in</a><a class="btn white" href="/signup" data-nav>Sign up</a>`;
}
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-logout]')) return;
  try { await api('/auth/logout', { method: 'POST', root: true }); } catch (x) {}
  ME = null; drawNav(); nav('/');
});
function needLogin() { nav('/login?next=' + encodeURIComponent(location.pathname + location.search)); }
function bars(rows) {
  return rows.map(([l, w, v, w2]) => `<div class="bar"><span>${esc(l)}</span><i>${w2 != null ? `<span class="y" style="width:${w2}%"></span>` : ''}<span style="width:${w}%"></span></i><b>${esc(v)}</b></div>`).join('');
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- routing + live updates ---------- */
let stream = null, onClick = null;
function live(id, fn) {
  if (stream) stream.close();
  let t; stream = new EventSource('/api/events/' + id + '/stream');
  stream.onmessage = () => { clearTimeout(t); t = setTimeout(fn, 250); };
}
function nav(p) { history.pushState(null, '', p); route(); }
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-nav]');
  if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); nav(a.getAttribute('href')); return; }
  const b = e.target.closest('[data-act]');
  if (b && onClick) onClick(b.dataset.act, b, e);
});
window.addEventListener('popstate', route);
function route() {
  if (stream) { stream.close(); stream = null; }
  onClick = null; window.scrollTo(0, 0);
  drawNav();
  const p = location.pathname; let m;
  if (p === '/login' || p === '/signup') return ME ? nav(nextUrl()) : viewAuth(p.slice(1));
  if (p === '/dashboard') return ME ? viewDashboard() : needLogin();
  if (p === '/new') return ME ? viewNew() : needLogin();
  if (p === '/explore') return viewExplore();
  if ((m = p.match(/^\/x\/([a-z0-9-]+)/))) return viewListing(m[1]);
  if ((m = p.match(/^\/e\/([a-z0-9]+)/))) return viewPart(m[1]);
  if ((m = p.match(/^\/events\/([a-z0-9]+)/))) return ME ? viewAdmin(m[1]) : needLogin();
  viewHome();
}

/* ---------- listing art and cards ---------- */
const ART = {
  Rooftop: ['#1d1a2b', '#ffc93c', '<rect x="30" y="58" width="22" height="42" fill="#e8452c"/><rect x="56" y="44" width="26" height="56" fill="#fff"/><rect x="86" y="64" width="20" height="36" fill="#e8452c"/><circle cx="122" cy="30" r="12" fill="#ffc93c"/><path d="M20 100h140" stroke="#ffc93c" stroke-width="4"/>'],
  Banquet: ['#e8452c', '#fff', '<path d="M80 20v16M56 36h48l-6 14H62z" fill="#ffc93c" stroke="#ffc93c"/><rect x="34" y="70" width="92" height="8" rx="4" fill="#fff"/><path d="M44 78v22M116 78v22" stroke="#fff" stroke-width="5"/><circle cx="52" cy="62" r="6" fill="#1d1a2b"/><circle cx="80" cy="62" r="6" fill="#1d1a2b"/><circle cx="108" cy="62" r="6" fill="#1d1a2b"/>'],
  Farmhouse: ['#2f6b3f', '#ffc93c', '<path d="M30 70l26-22 26 22v30H30z" fill="#fff"/><rect x="48" y="80" width="14" height="20" fill="#e8452c"/><circle cx="116" cy="58" r="18" fill="#7fc47f"/><rect x="113" y="70" width="6" height="30" fill="#5b3a1e"/><circle cx="130" cy="26" r="10" fill="#ffc93c"/>'],
  'Café': ['#ffc93c', '#1d1a2b', '<path d="M50 52h50v26a20 20 0 0 1-20 20h-10a20 20 0 0 1-20-20z" fill="#fff"/><path d="M100 60h8a10 10 0 0 1 0 20h-8" stroke="#fff" stroke-width="6" fill="none"/><path d="M64 26c-6 8 6 12 0 20M80 22c-6 8 6 12 0 20" stroke="#e8452c" stroke-width="4" fill="none"/>'],
  Activity: ['#3b2a8a', '#ffc93c', '<circle cx="62" cy="68" r="26" fill="#e8452c"/><circle cx="54" cy="60" r="4" fill="#1d1a2b"/><circle cx="66" cy="56" r="4" fill="#1d1a2b"/><circle cx="68" cy="70" r="4" fill="#1d1a2b"/><path d="M108 44l8 16 18 2-13 12 4 18-17-9-16 9 3-18-13-12 18-2z" fill="#ffc93c"/>'],
  Resort: ['#0f6f7a', '#ffc93c', '<circle cx="110" cy="36" r="16" fill="#ffc93c"/><path d="M14 82c14-10 28 10 42 0s28 10 42 0 28 10 42 0 14 10 20 6v22H14z" fill="#7fd3dc"/><path d="M46 80V44M46 44c-16 0-22 8-22 8M46 44c16 0 22 8 22 8M46 44c-8-10-18-10-18-10M46 44c8-10 18-10 18-10" stroke="#fff" stroke-width="4" fill="none"/>'],
  Entertainment: ['#e8452c', '#ffc93c', '<path d="M54 40h52l-6 50H60z" fill="#1d1a2b"/><rect x="48" y="34" width="64" height="10" rx="3" fill="#1d1a2b"/><path d="M118 30l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#ffc93c"/><path d="M40 60l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff"/>'],
  Brewery: ['#7a3b12', '#ffc93c', '<rect x="54" y="40" width="44" height="58" rx="6" fill="#ffc93c"/><path d="M98 52h10a10 10 0 0 1 0 20h-10" stroke="#ffc93c" stroke-width="6" fill="none"/><path d="M50 40c0-12 52-12 52 0" fill="#fff"/><circle cx="62" cy="34" r="8" fill="#fff"/><circle cx="90" cy="34" r="8" fill="#fff"/>'],
  Outdoor: ['#1f4e79', '#ffc93c', '<path d="M10 100l44-58 24 30 18-22 54 50z" fill="#fff"/><path d="M54 42l10 14H44z" fill="#cfe3f5"/><circle cx="126" cy="30" r="12" fill="#ffc93c"/>'],
  Cruise: ['#123f6b', '#ffc93c', '<path d="M30 74h100l-14 22H44z" fill="#fff"/><rect x="56" y="54" width="44" height="20" fill="#e8452c"/><rect x="70" y="40" width="12" height="14" fill="#ffc93c"/><path d="M10 104c16-8 32 8 48 0s32 8 48 0 32 8 54 0" stroke="#7fb6e6" stroke-width="4" fill="none"/>'],
  Adventure: ['#0f6f7a', '#ffc93c', '<path d="M10 78c16-10 32 10 48 0s32 10 48 0 32 10 54 0v30H10z" fill="#7fd3dc"/><path d="M50 70l50-20" stroke="#e8452c" stroke-width="10" stroke-linecap="round"/><path d="M118 62l12-30 12 30z" fill="#ffc93c"/>']
};
function art(cat, big) {
  const [bg, , icon] = ART[cat] || ART.Activity;
  return `<svg viewBox="0 0 160 110" class="art${big ? ' big' : ''}" role="img" aria-label="${esc(cat)}"><rect width="160" height="110" fill="${bg}"/>${icon}</svg>`;
}
const OCC_ICON = { Reunion: 'Rooftop', Birthday: 'Entertainment', 'Office party': 'Activity', "Friends' meetup": 'Café', 'Family function': 'Banquet', 'Group trip': 'Outdoor' };
function listingCard(l) {
  return `<a class="lcard" href="/x/${esc(l.id)}" data-nav>${art(l.category)}<div class="lbody"><div class="small mute">${esc(l.kind)} · ${esc(l.category)} · ${esc(l.area)}, ${esc(l.city)}</div><h3>${esc(l.title)}</h3><div class="small">${esc(l.blurb)}</div><div class="lfoot"><b>From ${rs(l.priceFrom)}</b><span class="small mute">/person · ${l.groupMin}–${l.groupMax} people</span></div></div></a>`;
}
let META = null;
async function meta() { if (!META) META = await api('/meta', { root: true }); return META; }

/* ---------- home ---------- */
const HERO_SVG = `<svg viewBox="0 0 420 300" role="img" aria-label="Friends' replies converging on one agreed plan"><defs><g id="av"><circle r="22"/><circle cy="-5" r="7" fill="currentColor"/><path d="M-12 14a12 10 0 0 1 24 0" fill="currentColor"/></g></defs>
<g stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-dasharray="4 6" fill="none"><path d="M60 58C120 70 150 110 160 125"/><path d="M60 165C100 160 120 155 140 152"/><path d="M85 250C120 230 150 210 170 195"/><path d="M215 55V105"/><path d="M360 60C320 80 290 100 280 112"/><path d="M370 170C330 165 310 160 285 155"/><path d="M340 250C310 230 280 210 260 195"/></g>
<use href="#av" x="55" y="50" fill="#ffc93c" color="#1d1a2b"/><use href="#av" x="45" y="165" fill="#fff" color="#e8452c"/><use href="#av" x="75" y="258" fill="#1d1a2b" color="#ffc93c"/><use href="#av" x="215" y="32" fill="#ffc93c" color="#1d1a2b"/><use href="#av" x="370" y="48" fill="#fff" color="#e8452c"/><use href="#av" x="385" y="170" fill="#1d1a2b" color="#ffc93c"/><use href="#av" x="345" y="262" fill="#ffc93c" color="#1d1a2b"/>
<g font-family="Inter,sans-serif" font-size="11" font-weight="600" fill="#1d1a2b"><rect x="82" y="22" width="56" height="22" rx="11" fill="#fff"/><text x="94" y="37">Sat 23?</text><rect x="240" y="16" width="62" height="22" rx="11" fill="#fff"/><text x="251" y="31">₹800 ok</text><rect x="290" y="198" width="58" height="22" rx="11" fill="#fff"/><text x="301" y="213">+2 kids</text><rect x="100" y="268" width="66" height="22" rx="11" fill="#fff"/><text x="111" y="283">DJ please</text></g>
<rect x="130" y="108" width="166" height="88" rx="16" fill="#fff"/><text x="150" y="137" font-family="Sora,sans-serif" font-weight="700" font-size="14" fill="#e8452c">It's happening!</text><text x="150" y="159" font-family="Inter,sans-serif" font-size="12" fill="#1d1a2b">Sat 23 Jan · Lunch</text><text x="150" y="178" font-family="Inter,sans-serif" font-size="12" fill="#1d1a2b">₹800 / person · 18 people</text>
<circle cx="283" cy="110" r="16" fill="#ffc93c"/><path d="M275 110l6 6 10-11" stroke="#1d1a2b" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
async function viewHome() {
  document.title = 'Gatherly · Group get-togethers without the endless back-and-forth';
  const resp = store.get('answered', []);
  app.innerHTML = `<section class="hero"><div class="wrap"><div><h1>Your get-together is waiting</h1>
  <p>Reunions, birthdays, office parties and group trips. Find a venue, share one link, and Gatherly turns everyone's dates, budgets and wishes into one plan the group agrees on.</p>
  <form class="search" id="hs" role="search"><label for="h-city" class="sr">City</label><select id="h-city" name="city"><option value="">Any city</option></select><input name="q" aria-label="What are you looking for" placeholder="Rooftop, farmhouse, karaoke…"><button class="red" type="submit">Explore</button></form>
  <div class="names" id="h-occ" style="margin-top:12px"></div>
  ${ME ? '' : '<p class="small" style="opacity:.92;margin-top:14px">Invited to an event? Just open the link your host shared, no account needed.</p>'}</div>${HERO_SVG}</div></section>
  ${resp.length ? `<section class="band"><div class="wrap"><h2>Events you've replied to</h2><div class="evs">${resp.map(x => `<a class="card ev" href="/e/${esc(x.id)}" data-nav><span class="chip">Guest</span><h3>${esc(x.title)}</h3></a>`).join('')}</div></div></section>` : ''}
  <section class="band"><div class="wrap"><h2>Explore by occasion</h2><div class="occs" id="h-occs"></div></div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><div class="btns" style="justify-content:space-between;align-items:end;margin:0"><div><h2>Venues and experiences for groups</h2><p class="small mute" style="margin:4px 0 0">Sample listings while we onboard partners</p></div><a class="btn ghost" href="/explore" data-nav>Explore all</a></div><div class="lgrid" id="h-list"><p class="mute">Loading…</p></div></div></section>
  <section class="band"><div class="wrap"><h2>How it works</h2><div class="steps">
  <div class="card"><b>1. Create</b>Sign up as a host and start an event, from scratch or from a venue package. Propose plans or let Gatherly plan from broad guidelines.</div>
  <div class="card"><b>2. Share</b>Send the referral link to your WhatsApp group. Guests answer a one-minute form with no app or sign-up, and can pass the link on.</div>
  <div class="card"><b>3. Agree</b>Your dashboard shows the best date, the budget that suits the group and who's left out. Shortlist, vote, lock.</div>
  <div class="card"><b>4. Enjoy</b>Share the itinerary, run quick polls, chat with the group, and track contributions and expenses.</div>
  </div></div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><h2>Everything your group needs in one place</h2><div class="feats">
  ${[['Invite with one link', 'A referral link for WhatsApp. Guests can bring in friends who are missing, and you see who brought whom.'], ['Agree on date and budget', 'Everyone picks dates and a budget; Gatherly finds the plan that works for most people.'], ['Shared itinerary', 'One timeline everyone can see, from arrivals to the group photo.'], ['Quick polls', 'Dress code, cake flavour, theme: settle it in a tap.'], ['Group chat', 'Keep event talk in one thread instead of a busy WhatsApp group.'], ['Split the costs', 'Track who has paid, log expenses and see the refund or top-up per person.']].map(([t, d]) => `<div class="card"><h3>${t}</h3><p class="small" style="margin:0">${d}</p></div>`).join('')}
  </div></div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><h2>Explore by city</h2><div class="cities" id="h-cities"></div></div></section>
  <section class="cta"><div class="wrap"><h2>From “Let's meet sometime” to “It's happening!”</h2><div class="btns" style="justify-content:center">${ME ? '<a class="btn yel" href="/new" data-nav>Start an event</a><a class="btn ghost" href="/dashboard" data-nav>My events</a>' : '<a class="btn yel" href="/signup" data-nav>Create a free host account</a><button class="btn ghost" data-act="demo">Try the demo</button>'}</div></div></section>`;
  onClick = async a => { if (a === 'demo') { try { ME = (await api('/auth/demo', { method: 'POST', root: true })).user; nav('/events/demo2012'); } catch (x) { toast(x.message); } } };
  $('#hs').addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.target); const qs = new URLSearchParams(); for (const [k, v] of f) if (v) qs.set(k, v); nav('/explore' + (qs.toString() ? '?' + qs : '')); });
  try {
    const [m, { listings }] = await Promise.all([meta(), api('/listings', { root: true })]);
    if (!$('#h-city')) return;
    $('#h-city').insertAdjacentHTML('beforeend', m.cities.map(c => `<option>${esc(c)}</option>`).join(''));
    $('#h-occ').innerHTML = m.occasions.map(o => `<a class="chip occ" href="/explore?occasion=${encodeURIComponent(o)}" data-nav>${esc(o)}</a>`).join('');
    $('#h-occs').innerHTML = m.occasions.map(o => `<a class="otile" href="/explore?occasion=${encodeURIComponent(o)}" data-nav>${art(OCC_ICON[o])}<b>${esc(o)}</b></a>`).join('');
    $('#h-cities').innerHTML = m.cities.map(c => `<a class="ctile" href="/explore?city=${encodeURIComponent(c)}" data-nav><b>${esc(c)}</b><span class="small">${(n => n + ' listing' + (n === 1 ? '' : 's'))(listings.filter(l => l.city === c).length)}</span></a>`).join('');
    $('#h-list').innerHTML = listings.slice(0, 8).map(listingCard).join('');
  } catch (x) { const el = $('#h-list'); if (el) el.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
}

/* ---------- explore + listing ---------- */
async function viewExplore() {
  document.title = 'Explore venues and experiences · Gatherly';
  const qs = new URLSearchParams(location.search);
  app.innerHTML = `<section class="evhead"><div class="wrap pad"><h1>Explore venues and experiences</h1><p style="margin:0">Group-friendly packages to anchor your event. <span style="opacity:.85">Sample listings while we onboard partners.</span></p>
  <form class="search" id="xs" role="search" style="margin-top:16px"><select name="city" aria-label="City"><option value="">Any city</option></select><input name="q" aria-label="Search" value="${esc(qs.get('q') || '')}" placeholder="Rooftop, farmhouse, karaoke…"><button class="yel" type="submit">Search</button></form>
  <div class="names" id="x-occ" style="margin-top:12px"></div></div></section>
  <div class="wrap band"><p class="small mute" id="x-count"></p><div class="lgrid" id="x-list"><p class="mute">Loading…</p></div></div>`;
  const m = await meta().catch(() => ({ cities: [], occasions: [] }));
  const city = qs.get('city') || '', occ = qs.get('occasion') || '';
  $('#xs [name=city]').insertAdjacentHTML('beforeend', m.cities.map(c => `<option ${c === city ? 'selected' : ''}>${esc(c)}</option>`).join(''));
  const link = o => { const n = new URLSearchParams(location.search); if (o === occ || !o) n.delete('occasion'); else n.set('occasion', o); return '/explore' + (n.toString() ? '?' + n : ''); };
  $('#x-occ').innerHTML = `<a class="chip occ ${occ ? '' : 'on'}" href="${esc(link(''))}" data-nav>All occasions</a>` + m.occasions.map(o => `<a class="chip occ ${o === occ ? 'on' : ''}" href="${esc(link(o))}" data-nav>${esc(o)}</a>`).join('');
  $('#xs').addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.target); const n = new URLSearchParams(); for (const [k, v] of f) if (v) n.set(k, v); if (occ) n.set('occasion', occ); nav('/explore' + (n.toString() ? '?' + n : '')); });
  try {
    const { listings } = await api('/listings?' + new URLSearchParams({ city, occasion: occ, q: qs.get('q') || '' }), { root: true });
    $('#x-count').textContent = listings.length + ' listing' + (listings.length === 1 ? '' : 's') + (city ? ' in ' + city : '') + (occ ? ' for ' + occ.toLowerCase() : '');
    $('#x-list').innerHTML = listings.length ? listings.map(listingCard).join('') : '<div class="card wide"><p class="mute" style="margin:0">Nothing matches yet. Try another city or occasion, or plan without a venue.</p><div class="btns"><a class="btn red" href="/new" data-nav>Plan without a venue</a></div></div>';
  } catch (x) { $('#x-list').innerHTML = `<p class="err">${esc(x.message)}</p>`; }
}
async function viewListing(lid) {
  app.innerHTML = '<div class="wrap band"><p class="mute">Loading…</p></div>';
  let l; try { l = (await api('/listings/' + lid, { root: true })).listing; } catch (x) { app.innerHTML = `<div class="wrap band"><h1>Listing not found</h1><a class="btn" href="/explore" data-nav>Explore listings</a></div>`; return; }
  document.title = l.title + ' · Gatherly';
  app.innerHTML = `<div class="wrap band"><a class="small" href="/explore" data-nav>← All listings</a><div class="ldetail">${art(l.category, true)}<div>
  <div class="small mute">${esc(l.kind)} · ${esc(l.category)} · Sample listing</div><h1 style="font-size:clamp(28px,4vw,42px);margin:6px 0">${esc(l.title)}</h1><p class="mute" style="margin:0">${esc(l.area)}, ${esc(l.city)}</p>
  <p style="font-size:18px">${esc(l.blurb)}</p>
  <div class="rec" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))"><div><small>From</small><b>${rs(l.priceFrom)}</b><small>per person</small></div><div><small>Group size</small><b>${l.groupMin}–${l.groupMax}</b><small>people</small></div></div>
  <h3 style="margin-top:20px">Package includes</h3><ul class="ticks">${l.includes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <div class="names" style="margin-top:12px">${l.occasions.map(o => `<span class="chip">${esc(o)}</span>`).join('')}</div>
  <div class="card" style="margin-top:20px"><h3>Plan with this ${esc(l.kind.toLowerCase())}</h3><p class="small mute" style="margin-top:-4px">Start a group event around this package: Gatherly collects everyone's dates and budget, then you book.</p>
  <div class="btns"><button class="red" data-act="plan">Start an event with this</button></div><div id="attach"></div></div></div></div></div>`;
  onClick = async (a, b) => {
    if (a === 'plan') { const t = '/new?listing=' + encodeURIComponent(l.id); ME ? nav(t) : nav('/signup?next=' + encodeURIComponent(t)); }
    if (a === 'attach') { const eid = $('#att-ev').value; if (!eid) return; try { await api('/' + eid, { method: 'PATCH', body: { listingId: l.id } }); toast('Added to your event'); nav('/events/' + eid); } catch (x) { toast(x.message); } }
  };
  if (ME) try {
    const { events } = await api('/my/events', { root: true });
    if (events.length && $('#attach')) $('#attach').innerHTML = `<label for="att-ev">Or add it to one of your events</label><div class="row" style="grid-template-columns:minmax(0,1fr) auto"><select id="att-ev">${events.map(e => `<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}</select><button class="ghost" data-act="attach">Add to event</button></div>`;
  } catch (x) {}
}

/* ---------- sign up / log in ---------- */
function viewAuth(mode) {
  const up = mode === 'signup', next = location.search;
  document.title = (up ? 'Sign up' : 'Log in') + ' · Gatherly';
  app.innerHTML = `<section class="band"><div class="wrap" style="max-width:460px"><div class="card">
  <h1 style="font-size:32px">${up ? 'Create your host account' : 'Welcome back'}</h1><p class="mute">${up ? 'Free. Create events, share referral links and run everything from one dashboard.' : 'Log in to see your events and dashboards.'}</p>
  <form id="af" novalidate>${up ? '<label for="a-n">Your name</label><input id="a-n" name="name" autocomplete="name" maxlength="80" required>' : ''}
  <label for="a-e">Email</label><input id="a-e" name="email" type="email" autocomplete="email" maxlength="254" required>
  <label for="a-p">Password${up ? ' <span class="small mute">at least 8 characters</span>' : ''}</label><input id="a-p" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="8" required>
  <p id="aerr" class="err" role="alert"></p><button class="red" type="submit" style="width:100%">${up ? 'Create account' : 'Log in'}</button></form>
  <p class="small" style="margin-bottom:0">${up ? `Already have an account? <a href="/login${esc(next)}" data-nav>Log in</a>` : `New to Gatherly? <a href="/signup${esc(next)}" data-nav>Create an account</a>`}</p></div></div></section>`;
  $('#af').addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.target), err = $('#aerr'), b = e.target.querySelector('button'); err.textContent = ''; b.disabled = true;
    try { ME = (await api('/auth/' + mode, { method: 'POST', root: true, body: Object.fromEntries(f) })).user; nav(nextUrl()); }
    catch (x) { err.textContent = x.message; b.disabled = false; }
  });
  $(up ? '#a-n' : '#a-e').focus();
}

/* ---------- host: my events ---------- */
async function viewDashboard() {
  document.title = 'My events · Gatherly';
  app.innerHTML = `<section class="band"><div class="wrap"><div class="btns" style="justify-content:space-between;align-items:center;margin:0"><div><h1 style="font-size:clamp(28px,4vw,40px)">My events</h1><p class="mute" style="margin:4px 0 0">Hi ${esc(ME.name)}. Open an event to see its dashboard and share its referral link.</p></div><a class="btn red" href="/new" data-nav>Start an event</a></div><div class="evs" id="mylist"><p class="mute">Loading…</p></div></div></section>`;
  try {
    const { events } = await api('/my/events', { root: true });
    $('#mylist').innerHTML = events.length ? events.map(x => {
      const tot = Math.max(x.invited, x.replied);
      return `<a class="card ev" href="/events/${esc(x.id)}" data-nav><span class="chip ${x.status === 'locked' ? 'y' : ''}">${x.status === 'locked' ? "It's happening" : 'Collecting answers'}</span><h3>${esc(x.title)}</h3>
      <div class="small mute">${esc([x.meal, x.city].filter(Boolean).join(' · '))}</div>
      <div class="prog" style="height:10px"><span style="width:${pct(x.replied, tot)}%"></span></div>
      <div class="small"><b>${x.replied}</b>${tot ? ' of ' + tot : ''} replied${x.status === 'locked' ? ` · <b>${x.confirmed}</b> confirmed · ${esc(fdt(x.locked && x.locked.date))}` : x.bestDate ? ` · best date ${esc(fdt(x.bestDate))} (${x.bestCount})` : ''}</div></a>`;
    }).join('') : `<div class="card wide"><h3>No events yet</h3><p class="mute">Start your first event, then share its referral link in your WhatsApp group.</p><a class="btn red" href="/new" data-nav>Start an event</a></div>`;
  } catch (x) { if (x.status === 401) { ME = null; return needLogin(); } $('#mylist').innerHTML = `<p class="err">${esc(x.message)}</p>`; }
}

/* ---------- create ---------- */
async function viewNew() {
  document.title = 'Start an event · Gatherly';
  let dates = [], pkg = null;
  const lid = new URLSearchParams(location.search).get('listing');
  if (lid) try { pkg = (await api('/listings/' + lid, { root: true })).listing; } catch (e) {}
  app.innerHTML = `<section class="band"><div class="wrap" style="max-width:860px">
  <h1 style="font-size:clamp(30px,4vw,42px)">Start an event</h1><p class="mute">You'll get a referral link to share in your WhatsApp group, and the event appears in My events.</p>
  ${pkg ? `<div class="card pkg">${art(pkg.category)}<div><div class="small mute">Venue package</div><b>${esc(pkg.title)}</b><div class="small">${esc(pkg.area)}, ${esc(pkg.city)} · from ${rs(pkg.priceFrom)}/person</div></div></div>` : ''}
  <form id="nf" novalidate>
  <div class="row"><div><label for="n-title">Event name</label><input id="n-title" name="title" placeholder="Class of 2012 reunion" maxlength="120" required></div><div><label for="n-anchor">Your name</label><input id="n-anchor" name="anchor" placeholder="Harsh" maxlength="80"></div></div>
  <div class="row"><div><label for="n-city">City or area</label><input id="n-city" name="city" placeholder="Delhi NCR" maxlength="80"></div><div><label for="n-meal">Format</label><select id="n-meal" name="meal"><option>Lunch</option><option>Dinner</option><option>Full-day outing</option><option>Evening party</option><option>Weekend trip</option></select></div><div><label for="n-dl">Reply by</label><input id="n-dl" name="deadline" type="date"></div></div>
  <label>How do you want to plan?</label>
  <div class="mode"><label><input type="radio" name="mode" value="B" checked><b>Let Gatherly plan</b>Set guidelines; everyone shares dates, budget and wishes, and Gatherly builds the options.</label><label><input type="radio" name="mode" value="A"><b>I'll propose plans</b>Offer two or three complete options and let the group vote.</label></div>
  <div id="mB"><div class="row"><div><label for="n-bmin">Budget from (₹ per person)</label><input id="n-bmin" name="bmin" type="number" step="100" min="0" value="700"></div><div><label for="n-bmax">Budget up to (₹ per person)</label><input id="n-bmax" name="bmax" type="number" step="100" min="0" value="1000"></div></div>
  <label for="n-date">Candidate dates</label><div class="row" style="grid-template-columns:minmax(0,1fr) auto"><input id="n-date" type="date"><button type="button" class="ghost" data-act="adddate">Add date</button></div><div class="picks" id="ndates" style="margin-top:10px"></div>
  <label for="n-guide">Guidelines for the group</label><textarea id="n-guide" name="guide" rows="2" maxlength="600" placeholder="Lunch with food and drinks, families welcome"></textarea></div>
  <div id="mA" hidden><label>Plans to vote on</label><div class="small mute">Name, date, price per person, venue options</div><div id="nopts"></div><button type="button" class="ghost" data-act="addopt" style="margin-top:10px">Add a plan</button></div>
  <label for="n-inv">Who's invited? <span class="mute small">One name per line, so Gatherly can track who hasn't replied</span></label><textarea id="n-inv" name="inv" rows="4" placeholder="Aman&#10;Priya&#10;Rohit"></textarea>
  <p id="nerr" class="err" role="alert"></p>
  <div class="btns"><button class="red" type="submit">Create event</button><a class="btn ghost" href="/dashboard" data-nav>Cancel</a></div>
  </form></div></section>`;
  const addOpt = () => { const d = document.createElement('div'); d.className = 'optrow'; d.innerHTML = '<input aria-label="Plan name" name="olabel" placeholder="Saturday lunch" maxlength="120"><input aria-label="Date" name="odate" type="date"><input aria-label="Price per person" name="oprice" type="number" step="100" min="0" placeholder="₹800"><input aria-label="Venue" name="ovenue" placeholder="Venue X, Y or Z" maxlength="160"><button type="button" class="x" data-act="rmopt" aria-label="Remove plan">×</button>'; $('#nopts').append(d); };
  const drawDates = () => { $('#ndates').innerHTML = dates.sort().map(d => `<span class="chip y dchip">${esc(fdt(d))}<button type="button" data-act="rmdate" data-v="${esc(d)}" aria-label="Remove ${esc(fdt(d))}">×</button></span>`).join(''); };
  addOpt(); addOpt();
  if (pkg) { $('#n-city').value = pkg.city; $('#n-bmin').value = pkg.priceFrom; $('#n-bmax').value = Math.ceil(pkg.priceFrom * 1.4 / 100) * 100; $('#n-guide').value = 'At ' + pkg.title + ', ' + pkg.area + ': ' + pkg.includes.join(', '); }
  $('#nf').addEventListener('change', e => { if (e.target.name === 'mode') { const a = e.target.value === 'A'; $('#mA').hidden = !a; $('#mB').hidden = a; } });
  $('#n-date').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-act=adddate]').click(); } });
  onClick = (a, b) => {
    if (a === 'addopt') addOpt();
    if (a === 'rmopt') b.closest('.optrow').remove();
    if (a === 'adddate') { const v = $('#n-date').value; if (v && !dates.includes(v)) dates.push(v); $('#n-date').value = ''; drawDates(); }
    if (a === 'rmdate') { dates = dates.filter(d => d !== b.dataset.v); drawDates(); }
  };
  $('#nf').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target), err = $('#nerr'); err.textContent = '';
    const mode = f.get('mode');
    const ev = { listingId: pkg ? pkg.id : undefined, title: f.get('title'), anchor: f.get('anchor'), city: f.get('city'), meal: f.get('meal'), deadline: f.get('deadline'), mode, guidelines: f.get('guide'),
      invitees: String(f.get('inv') || '').split(/\n|,/).map(s => s.trim()).filter(Boolean), budgetMin: +f.get('bmin') || 0, budgetMax: +f.get('bmax') || 0, dates: [...dates] };
    if (!String(ev.title).trim()) { err.textContent = 'Give the event a name.'; return; }
    if (mode === 'A') {
      const L = f.getAll('olabel'), D = f.getAll('odate'), P = f.getAll('oprice'), V = f.getAll('ovenue');
      ev.options = L.map((l, i) => ({ id: E.rid(), label: l.trim(), date: D[i], price: +P[i] || 0, venue: V[i] })).filter(o => o.label && o.date);
      if (ev.options.length < 2) { err.textContent = 'Add at least two plans, each with a name and a date.'; return; }
      const ps = ev.options.map(o => o.price); ev.budgetMin = Math.min(...ps); ev.budgetMax = Math.max(...ps);
    } else {
      if (!dates.length) { err.textContent = 'Add at least one candidate date.'; return; }
      if (ev.budgetMax < ev.budgetMin) { err.textContent = 'The upper budget should be at least the lower one.'; return; }
    }
    const b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try {
      const r = await api('', { method: 'POST', body: ev });
      try { sessionStorage.setItem('gatherly:new', r.id); } catch (x) {}
      nav('/events/' + r.id);
    } catch (x) { if (x.status === 401) { ME = null; return needLogin(); } err.textContent = x.message; b.disabled = false; }
  });
}

/* ---------- participant ---------- */
function viewPart(id) {
  const S = { ev: null, group: null, mine: null, dirty: false };
  const refQ = new URLSearchParams(location.search).get('ref');
  if (refQ) { try { sessionStorage.setItem('gatherly:ref:' + id, refQ); } catch (e) {} }
  const refOf = () => { try { return sessionStorage.getItem('gatherly:ref:' + id) || ''; } catch (e) { return ''; } };
  const tokenOf = () => (store.get('resp:' + id, null) || {}).token;
  async function load() {
    try {
      const r = await api('/' + id, { edit: tokenOf() });
      Object.assign(S, { ev: r.event, group: r.group, mine: r.mine });
      if (S.mine) { try { S.chat = (await api('/' + id + '/messages', { edit: tokenOf() })).messages; } catch (e) { S.chat = null; } }
      render();
    } catch (x) {
      app.innerHTML = `<div class="wrap band"><h1>${x.status === 404 ? 'Event not found' : 'Could not load the event'}</h1><p class="mute">${esc(x.status === 404 ? 'Check the link with the person who shared it.' : x.message)}</p><a class="btn" href="/" data-nav>Go to Gatherly</a></div>`;
    }
  }
  function head() {
    const ev = S.ev, g = S.group, tot = Math.max(g.invited, g.replied);
    return `<div class="names"><span class="chip ${ev.status === 'locked' ? 'y' : ''}">${ev.status === 'locked' ? "It's happening" : 'Collecting answers'}</span>${ev.anchor ? `<span class="chip">Organised by ${esc(ev.anchor)}</span>` : ''}</div>
    <h1>${esc(ev.title)}</h1><div>${esc([ev.meal, ev.city, ev.mode === 'B' && ev.budgetMin ? rs(ev.budgetMin) + '–' + rs(ev.budgetMax) + ' per person' : '', ev.deadline ? 'reply by ' + fdt(ev.deadline) : ''].filter(Boolean).join(' · '))}</div>
    ${ev.guidelines ? `<p style="margin:6px 0 0;opacity:.92">${esc(ev.guidelines)}</p>` : ''}
    <div style="margin-top:14px"><b>${g.replied}${tot ? ' of ' + tot : ''} replied</b>${ev.status === 'locked' ? ` · ${g.confirmed} confirmed` : ''}<div class="prog" style="background:#ffffff40;max-width:520px"><span style="width:${pct(g.replied, tot)}%;background:var(--yel)"></span></div><div class="names">${g.names.slice(0, 40).map(n => `<span class="chip">${esc(n)}</span>`).join('')}</div></div>`;
  }
  function render() {
    const ev = S.ev; document.title = ev.title + ' · Gatherly';
    if (!$('#p-head')) app.innerHTML = `<section class="evhead"><div class="wrap pad" id="p-head"></div></section><div class="wrap"><div class="pane" id="p-body"></div><div id="p-chat" style="padding-bottom:24px"></div></div>`;
    $('#p-head').innerHTML = head();
    if (!S.dirty) form();
    renderChat();
  }
  function form() {
    const ev = S.ev, mine = S.mine || {};
    const ck = (a, v) => (a || []).includes(v) ? 'checked' : '';
    let h = '';
    if (ev.status === 'locked' && ev.locked) {
      const L = ev.locked, due = (+L.price || 0) * (+mine.adults || 1);
      h += `<div class="card lock formcard"><h2>It's happening!</h2><p style="font-size:18px"><b>${esc(L.label)}</b><br>${esc(fdt(L.date))}${L.venue ? ' · ' + esc(L.venue) : ''} · ${rs(L.price)} per person</p>
      <div class="btns" style="margin:0"><button data-act="rsvp" data-v="in" class="${mine.rsvp === 'in' ? 'red' : 'ghost'}" aria-pressed="${mine.rsvp === 'in'}">I'm in</button><button data-act="rsvp" data-v="out" class="${mine.rsvp === 'out' ? 'red' : 'ghost'}" aria-pressed="${mine.rsvp === 'out'}">Can't make it</button></div>
      ${mine.rsvp === 'in' ? `<p style="margin-bottom:0">Your contribution: <b>${rs(due)}</b>${+mine.adults === 2 ? ' for 2 adults' : ''} · ${mine.paid ? '<b>received, thank you</b>' : `please pay ${esc(ev.anchor || 'the organiser')}`}</p>` : ''}</div>`;
    }
    const it = ev.itinerary || [], Lg = ev.listing;
    if (Lg || it.length) h += `<div class="card formcard" style="margin-bottom:16px"><h3>The plan</h3>${Lg ? `<div class="pkg">${art(Lg.category)}<div><div class="small mute">Venue · sample listing</div><b>${esc(Lg.title)}</b><div class="small">${esc(Lg.area)}, ${esc(Lg.city)}</div><div class="small mute">${esc((Lg.includes || []).join(' · '))}</div></div></div>` : ''}${it.length ? `<ol class="itin">${it.map(x => `<li><span class="t">${esc(x.time || '')}${x.date ? `<br><span class="small mute">${esc(fdt(x.date))}</span>` : ''}</span><div><b>${esc(x.title)}</b>${x.note ? `<div class="small mute">${esc(x.note)}</div>` : ''}</div></li>`).join('')}</ol>` : ''}</div>`;
    const polls = (ev.polls || []);
    if (polls.length) h += `<div class="card formcard" style="margin-bottom:16px"><h3>Quick polls</h3>${polls.map(pl => { const t = (S.group.pollTally || {})[pl.id] || {}, tot = Object.values(t).reduce((a, b) => a + b, 0), my = (mine.pollVotes || {})[pl.id];
      return `<div class="opt"><b>${esc(pl.q)}</b>${pl.closed ? '<span class="small mute">Voting closed</span>' : S.mine ? '' : '<span class="small mute">Send your answers below to vote</span>'}<div class="names">${pl.options.map(o => `<button class="${my === o.id ? 'red' : 'ghost'}" data-act="pvote" data-p="${esc(pl.id)}" data-o="${esc(o.id)}" ${pl.closed || !S.mine ? 'disabled' : ''} aria-pressed="${my === o.id}">${esc(o.t)} · ${t[o.id] || 0}</button>`).join('')}</div><span class="small mute">${tot} vote${tot === 1 ? '' : 's'}</span></div>`; }).join('')}</div>`;
    if (S.mine) {
      const myLink = refLink(id, S.mine.id), ref = mine.referred || [];
      h += `<div class="card formcard" style="margin-bottom:16px"><h3>Know someone who's missing?</h3><p class="small mute" style="margin-top:-4px">Share your personal referral link with friends from the group who aren't on the list yet. ${esc(ev.anchor || 'The host')} will see who you brought in.</p>
      <div class="invite" style="margin-top:8px"><code style="background:var(--bg)">${esc(myLink)}</code><button class="ghost" data-act="copyref">Copy</button><a class="btn" href="${esc(wa(`Hey! We're planning ${ev.title}. Add your dates and preferences here, it takes a minute:
${myLink}`))}" target="_blank" rel="noopener">Share on WhatsApp</a></div>
      ${ref.length ? `<p class="small" style="margin-bottom:0">You've brought in: <b>${ref.map(esc).join(', ')}</b></p>` : ''}</div>`;
    }
    h += `<form id="rform" class="card formcard" novalidate><h2>${S.mine ? 'Your answers' : 'Tell the group what works for you'}</h2><p class="mute small">${S.mine ? 'Change anything and save again. Only you can edit your answers, from this phone or browser.' : 'Takes about a minute. No sign-up needed.'}</p>
    <label for="r-name">Your name</label><input id="r-name" name="name" maxlength="60" value="${esc(mine.name || '')}" placeholder="Name as the group knows you" autocomplete="name" required>`;
    if ((ev.options || []).length) h += `<h3 style="margin-top:22px">Vote on the plans</h3><p class="small mute">Pick your favourite and tick every plan you could make.</p>` + ev.options.map(o => `<div class="opt"><b>${esc(o.label)}</b><span class="small mute">${esc(fdt(o.date))} · ${rs(o.price)} per person${o.venue ? ' · ' + esc(o.venue) : ''}</span><div class="names" style="gap:16px"><label><input type="radio" name="vote" value="${esc(o.id)}" ${mine.vote === o.id ? 'checked' : ''}> My favourite</label><label><input type="checkbox" name="ok" value="${esc(o.id)}" ${ck(mine.ok, o.id)}> I can make this</label></div></div>`).join('');
    if (ev.mode === 'B') h += `<label>Which dates work for you?</label><div class="picks">${(ev.dates || []).map(d => `<label class="pick"><input type="checkbox" name="avail" value="${esc(d)}" ${ck(mine.avail, d)}>${esc(fdt(d))}</label>`).join('')}</div>
      <div class="row"><div><label for="r-c">Comfortable spend per person (₹)</label><input id="r-c" name="comfort" type="number" inputmode="numeric" step="100" min="0" value="${esc(mine.comfort || '')}" placeholder="${esc(ev.budgetMin || 800)}"></div><div><label for="r-m">Most you'd stretch to (₹)</label><input id="r-m" name="max" type="number" inputmode="numeric" step="100" min="0" value="${esc(mine.max || '')}" placeholder="${esc(ev.budgetMax || 1200)}"></div></div>`;
    h += `<div class="row"><div><label for="r-a">Adults coming</label><select id="r-a" name="adults"><option value="1">Just me</option><option value="2" ${+mine.adults === 2 ? 'selected' : ''}>Me + spouse/partner</option></select></div><div><label for="r-k">Children</label><input id="r-k" name="kids" type="number" inputmode="numeric" min="0" max="10" value="${esc(mine.kids || 0)}"></div>
    <div><label for="r-f">Food</label><select id="r-f" name="food">${[['either', 'No preference'], ['veg', 'Vegetarian'], ['nonveg', 'Non-vegetarian']].map(([v, t]) => `<option value="${v}" ${mine.food === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label for="r-d">Drinks</label><select id="r-d" name="drinks"><option value="yes" ${mine.drinks ? 'selected' : ''}>Yes please</option><option value="no" ${mine.drinks === false ? 'selected' : ''}>Not for me</option></select></div></div>
    <label>What would make it fun?</label><div class="picks">${E.EXP.map(x => `<label class="pick"><input type="checkbox" name="exp" value="${esc(x)}" ${ck(mine.exp, x)}>${esc(x)}</label>`).join('')}</div>
    <div class="row"><div><label for="r-ar">Preferred area</label><input id="r-ar" name="area" maxlength="120" value="${esc(mine.area || '')}" placeholder="South Delhi, Gurugram…"></div><div><label for="r-n">Anything else?</label><input id="r-n" name="notes" maxlength="400" value="${esc(mine.notes || '')}" placeholder="Need parking, wheelchair access…"></div></div>
    <div class="btns"><button class="red" type="submit">${S.mine ? 'Save changes' : 'Send my answers'}</button></div><p id="rmsg" role="status" class="small"></p></form>`;
    $('#p-body').innerHTML = h; S.dirty = false;
    const fm = $('#rform');
    fm.addEventListener('input', () => { S.dirty = true; });
    fm.addEventListener('change', () => { S.dirty = true; });
    fm.addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(fm), m = $('#rmsg');
      const r = { name: String(f.get('name') || '').trim(), avail: f.getAll('avail'), comfort: +f.get('comfort') || 0, max: +f.get('max') || 0, adults: +f.get('adults') || 1, kids: +f.get('kids') || 0, food: f.get('food'), drinks: f.get('drinks') === 'yes', exp: f.getAll('exp'), area: f.get('area') || '', notes: f.get('notes') || '', vote: f.get('vote') || '', ok: f.getAll('ok') };
      if (!r.name) { m.textContent = 'Please add your name.'; $('#r-name').focus(); return; }
      if (ev.mode === 'B' && !r.avail.length && !(ev.options || []).length) { m.textContent = 'Pick at least one date that works, or none if none do and say so in the notes.'; }
      try { await saveMine(r); S.dirty = false; toast('Saved. Thanks!'); await load(); }
      catch (x) { m.textContent = x.message; }
    });
  }
  async function saveMine(r) {
    const saved = store.get('resp:' + id, null);
    if (saved && S.mine) await api(`/${id}/responses/${saved.rid}`, { method: 'PUT', body: r, edit: saved.token });
    else {
      const x = await api(`/${id}/responses`, { method: 'POST', body: Object.assign({ ref: refOf() }, r) });
      store.set('resp:' + id, { rid: x.id, token: x.editToken });
      const ans = store.get('answered', []).filter(a => a.id !== id); ans.unshift({ id, title: S.ev.title }); store.set('answered', ans.slice(0, 50));
    }
  }
  function renderChat() {
    const el = $('#p-chat'); if (!el) return;
    if ($('#gc-t') && $('#gc-t').value) return; // don't wipe a message being typed
    if (!S.mine) { el.innerHTML = '<div class="card formcard"><h3>Group chat</h3><p class="mute" style="margin:0">Send your answers to join the group chat.</p></div>'; return; }
    const msgs = S.chat || [];
    el.innerHTML = `<div class="card formcard"><h3>Group chat</h3><div class="chat">${msgs.length ? msgs.map(m => `<div class="cm ${m.role === 'host' ? 'host' : ''}"><div class="small"><b>${esc(m.author)}</b>${m.role === 'host' ? ' · host' : ''} · <span class="mute">${esc(new Date(m.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</span></div><p>${esc(m.text)}</p></div>`).join('') : '<p class="mute">No messages yet. Say hello!</p>'}</div>
    <form id="gcf" class="row" style="grid-template-columns:minmax(0,1fr) auto;align-items:end;margin-top:12px"><div><label for="gc-t" class="sr">Message</label><input id="gc-t" maxlength="1000" placeholder="Write to the group…" autocomplete="off"></div><button class="red" type="submit">Send</button></form></div>`;
    const box = $('#p-chat .chat'); if (box) box.scrollTop = box.scrollHeight;
    $('#gcf').addEventListener('submit', async e => {
      e.preventDefault(); const inp = $('#gc-t'), t = inp.value.trim(); if (!t) return;
      try { await api('/' + id + '/messages', { method: 'POST', body: { text: t }, edit: tokenOf() }); inp.value = ''; await load(); } catch (x) { toast(x.message); }
    });
  }
  onClick = async (a, b) => {
    if (a === 'copyref' && S.mine) copy(refLink(id, S.mine.id));
    if (a === 'pvote' && S.mine) {
      try { await saveMine({ pollVotes: Object.assign({}, S.mine.pollVotes || {}, { [b.dataset.p]: b.dataset.o }) }); await load(); } catch (x) { toast(x.message); }
    }
    if (a === 'rsvp') {
      const name = ($('#r-name') || {}).value?.trim() || (S.mine || {}).name;
      if (!name) { toast('Add your name in the form first'); $('#r-name')?.focus(); return; }
      try { await saveMine(Object.assign({ name }, S.mine ? {} : {}, { rsvp: b.dataset.v })); toast(b.dataset.v === 'in' ? "You're in!" : 'Thanks for letting everyone know'); S.dirty = false; await load(); }
      catch (x) { toast(x.message); }
    }
  };
  app.innerHTML = '<div class="wrap band"><p class="mute">Loading event…</p></div>';
  load(); live(id, load);
}

/* ---------- organiser dashboard ---------- */
function viewAdmin(id) {
  const S = { ev: null, list: [], tab: 'overview', ai: null, aiBusy: false, confirmDel: null, setDates: null };
  let justMade = false; try { justMade = sessionStorage.getItem('gatherly:new') === id; } catch (e) {}
  const A = (path, o = {}) => api('/' + id + path, o);
  async function load() {
    try {
      const [r, c] = await Promise.all([A('/admin'), A('/messages').catch(() => ({ messages: [] }))]);
      S.ev = r.event; S.list = r.responses; S.chat = c.messages;
      render();
    } catch (x) {
      if (x.status === 401) { ME = null; return needLogin(); }
      app.innerHTML = `<div class="wrap band"><h1>${x.status === 403 ? "This isn't one of your events" : x.status === 404 ? 'Event not found' : 'Could not load the event'}</h1><p class="mute">${esc(x.status === 403 ? 'You are logged in as ' + ME.email + '. Log in with the account that created it, or open the guest page.' : x.message)}</p><div class="btns"><a class="btn" href="/dashboard" data-nav>My events</a><a class="btn ghost" href="/e/${esc(id)}" data-nav>Guest page</a></div></div>`;
    }
  }
  const patch = async body => { try { await A('', { method: 'PATCH', body }); await load(); } catch (x) { if (x.status === 401) { ME = null; return needLogin(); } toast(x.message); } };
  function render() {
    const ev = S.ev, st = E.stats(ev, S.list), L = partLink(id);
    document.title = ev.title + ' · Organiser · Gatherly';
    S.msgs = E.messages(ev, st, L);
    if (S.ai && S.ai.source === 'ai') for (const m of S.msgs) { const t = S.ai[m.key]; if (t) m.text = String(t).split('{LINK}').join(L); }
    const invite = S.msgs.find(m => m.key === 'invite').text;
    const tabs = [['overview', 'Overview'], ['plan', 'Venue & plan'], ['chat', `Chat (${(S.chat || []).length})`], ['messages', 'AI & messages'], ['money', 'Money'], ['answers', `Answers (${st.n})`], ['settings', 'Settings']];
    app.innerHTML = `<section class="evhead"><div class="wrap"><div class="names"><a class="chip y" href="/dashboard" data-nav style="text-decoration:none">← My events</a><span class="chip">${ev.status === 'locked' ? "It's happening" : 'Collecting answers'}</span><span class="chip">${ev.mode === 'A' ? 'Group votes on plans' : 'Gatherly plans'}</span></div>
    <h1>${esc(ev.title)}</h1><div>${esc([ev.meal, ev.city, ev.mode === 'B' && ev.budgetMin ? rs(ev.budgetMin) + '–' + rs(ev.budgetMax) + ' per person' : '', ev.deadline ? 'reply by ' + fdt(ev.deadline) : ''].filter(Boolean).join(' · '))}</div>
    ${justMade ? `<div class="notice"><b>Event created.</b> Share the referral link below with your participants. Anyone with it can answer; no account needed. You'll find this dashboard any time under My events.</div>` : ''}
    <div class="small" style="margin-top:14px;font-weight:600">Participant referral link</div>
    <div class="invite" style="margin-top:6px"><code>${esc(L)}</code><button class="white" data-act="copylink">Copy link</button><a class="btn white" href="${esc(wa(invite))}" target="_blank" rel="noopener">Invite on WhatsApp</a><a class="btn ghost" style="color:#fff!important;box-shadow:inset 0 0 0 1.5px #ffffffa0" href="/e/${esc(id)}" target="_blank" rel="noopener">Open guest page</a></div>
    <div class="tabs" role="tablist">${tabs.map(([v, t]) => `<button role="tab" data-act="tab" data-v="${v}" aria-selected="${S.tab === v}">${esc(t)}</button>`).join('')}</div></div></section>
    <div class="wrap"><div class="pane" id="a-body"></div></div>`;
    const body = { overview, plan, chat, messages, money, answers, settings }[S.tab](ev, st);
    $('#a-body').innerHTML = body;
    if (S.tab === 'settings') bindSettings(ev);
    if (S.tab === 'money') bindMoney(ev);
    if (S.tab === 'plan') bindPlan(ev);
    if (S.tab === 'chat') bindChat();
  }

  function overview(ev, st) {
    let h = '<div class="dash">';
    const tot = Math.max(st.inv.length, st.n);
    if (ev.status === 'locked' && ev.locked) {
      const L = ev.locked, ad = st.rin.reduce((a, r) => a + (+r.adults || 1), 0), kd = st.rin.reduce((a, r) => a + (+r.kids || 0), 0);
      h += `<div class="rec"><div><small>Locked plan</small><b style="font-size:22px">${esc(L.label)}</b></div><div><small>Date</small><b>${esc(fdt(L.date))}</b></div><div><small>Confirmed</small><b>${st.rin.length}</b><small>${ad} adults, ${kd} children</small></div><div><small>To collect</small><b>${rs(ad * (+L.price || 0))}</b><small>${rs(L.price)} × ${ad} adults</small></div></div>
      <div class="card"><h3>Who's in</h3><div class="names">${st.rin.map(r => `<span class="chip g">${esc(r.name)}</span>`).join('') || '<span class="mute small">No confirmations yet. Send the announcement from AI & messages.</span>'}</div>${st.rout.length ? `<div class="small mute" style="margin-top:10px">Can't make it</div><div class="names">${st.rout.map(r => `<span class="chip">${esc(r.name)}</span>`).join('')}</div>` : ''}<div class="btns"><button class="ghost" data-act="unlock">Reopen planning</button></div></div>`;
    } else if (ev.mode === 'B' && st.best) {
      h += `<div class="rec"><div><small>Best date</small><b>${esc(fdt(st.best.d))}</b><small>${st.best.who.length} of ${st.n} can make it</small></div><div><small>Budget that suits the group</small><b>${rs(st.rec)}</b><small>per person, comfortable for ${st.recShare}%</small></div><div><small>Expected headcount</small><b>${st.head.ad + st.head.k}</b><small>${st.head.ad} adults, ${st.head.k} children</small></div><div><small>Top asks</small><b style="font-size:20px">${esc(st.exp.slice(0, 2).map(x => x.e).join(' & ') || 'None yet')}</b></div></div>`;
    }
    h += `<div class="card"><h3>Responses</h3><div class="big">${st.n}<span class="mute" style="font-size:18px"> of ${tot || '?'} replied</span></div><div class="prog"><span style="width:${pct(st.n, tot)}%"></span></div>
    ${st.pending.length ? `<div class="small mute">Waiting on</div><div class="names">${st.pending.map(p => `<span class="chip">${esc(p)}</span>`).join('')}</div><div class="btns"><a class="btn ghost" href="${esc(wa((S.msgs.find(m => m.key === 'reminder') || {}).text || ''))}" target="_blank" rel="noopener">Nudge them on WhatsApp</a></div>` : st.inv.length ? '<p class="small">Everyone on the invite list has replied.</p>' : '<p class="small mute">Add invitees in Settings to track who hasn\'t replied.</p>'}</div>`;
    if (ev.mode === 'B' && st.n) {
      h += `<div class="card"><h3>Which date works</h3>${bars(st.dates.map(x => [fdt(x.d), pct(x.who.length, st.n), x.who.length]))}</div>`;
      if (st.steps.length) h += `<div class="card"><h3>What people can spend</h3><div class="small mute">Among people free on the best date. <span style="color:var(--red)">■</span> comfortable <span style="color:#d9a400">■</span> would stretch</div>${bars(st.steps.map(s => [rs(s.p), pct(s.c, st.pool.length), s.c + '/' + st.pool.length, pct(s.m, st.pool.length)]))}</div>`;
      const risks = [];
      if (st.missing.length && st.best) risks.push(`Can't make ${fdt(st.best.d)}: ${st.missing.map(r => r.name).join(', ')}`);
      if (st.priced.length) risks.push(`${rs(st.rec)} is above the limit of: ${st.priced.map(r => r.name).join(', ')}`);
      if (st.pending.length) risks.push(`${st.pending.length} invitees haven't replied yet`);
      if (risks.length) h += `<div class="card"><h3>Conflicts to resolve</h3><ul class="risk">${risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>`;
    }
    if (st.opts.length) {
      const mx = Math.max(1, st.n);
      h += `<div class="card"><h3>Plan ranking</h3><div class="small mute">How many can make each plan, and how many picked it as their favourite</div>${st.opts.map(o => `<div style="margin-top:12px"><b>${esc(o.label)}</b><div class="small mute">${esc(fdt(o.date))} · ${rs(o.price)}${o.venue ? ' · ' + esc(o.venue) : ''}</div>${bars([['Can make it', pct(o.ok, mx), o.ok], ['Favourite', pct(o.fav, mx), o.fav]])}${ev.status !== 'locked' ? `<button class="ghost" data-act="lock" data-o="${esc(o.id)}">Lock this plan</button>` : ''}</div>`).join('')}</div>`;
    }
    if (ev.status !== 'locked' && ev.mode === 'B' && st.best) {
      h += `<div class="card"><h3>Next step</h3>${st.opts.length ? '<p>The shortlist is out for voting. Send it from AI & messages, then lock a plan once votes settle.</p>' : '<p>Turn the answers into up to three plans and let the group vote, or lock the best plan directly.</p>'}<div class="btns">${st.opts.length ? '<button class="ghost" data-act="clearshort">Withdraw shortlist</button>' : '<button class="red" data-act="shortlist">Build shortlist for voting</button>'}<button class="ghost" data-act="lockrec">Lock ${esc(fdt(st.best.d))} at ${rs(st.rec)}</button></div></div>`;
    }
    const refs = {}; st.list.forEach(r => { if (r.ref) refs[r.ref] = (refs[r.ref] || 0) + 1; });
    const top = Object.entries(refs).map(([rid, n]) => [(st.list.find(x => x.id === rid) || {}).name || 'Someone', n]).sort((a, b) => b[1] - a[1]);
    if (top.length) h += `<div class="card"><h3>Referrals</h3><p class="small mute" style="margin-top:-4px">Guests who joined through another guest's link</p>${bars(top.slice(0, 6).map(([n, c]) => [n, pct(c, top[0][1]), c]))}</div>`;
    if (st.n) h += `<div class="card"><h3>Food, drinks and fun</h3>${bars([['Vegetarian', pct(st.food.veg, st.n), st.food.veg], ['Non-veg', pct(st.food.nonveg, st.n), st.food.nonveg], ['No preference', pct(st.food.either, st.n), st.food.either], ['Want drinks', pct(st.drinks, st.n), st.drinks]])}${bars(st.exp.slice(0, 5).map(x => [x.e, pct(x.n, st.n), x.n]))}</div>`;
    else h += '<div class="card wide"><p class="mute" style="margin:0">No answers yet. Share the guest link in your WhatsApp group.</p></div>';
    return h + '</div>';
  }

  function messages(ev, st) {
    const ai = S.ai;
    return `<div class="dash"><div class="card wide"><h3>AI coordinator</h3><p class="small mute">Reads every answer, spots conflicts, recommends the next step and rewrites the messages below for your group.</p>
    <button class="red" data-act="ai" ${S.aiBusy ? 'disabled' : ''}>${S.aiBusy ? 'Thinking…' : ai ? 'Ask again' : 'Ask the AI coordinator'}</button>
    ${ai ? `<div style="margin-top:14px">${ai.note ? `<p class="small mute">${esc(ai.note)}</p>` : ''}${ai.source === 'rules' && !ai.note ? '<p class="small mute">Built-in analysis. Add an Anthropic API key on the server for Claude-written advice and messages.</p>' : ''}<p>${esc(ai.summary)}</p><p><b>Recommendation:</b> ${esc(ai.recommendation)}</p>${(ai.risks || []).length ? `<ul class="risk">${ai.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}</div>` : ''}</div>
    ${S.msgs.map((m, i) => `<div class="card msg"><b>${esc(m.title)}</b><p>${esc(m.text)}</p><div class="names"><button class="ghost" data-act="copymsg" data-i="${i}">Copy</button><a class="btn" href="${esc(wa(m.text))}" target="_blank" rel="noopener">Send on WhatsApp</a></div></div>`).join('')}</div>`;
  }

  function plan(ev, st) {
    const L = ev.listing, it = ev.itinerary || [], polls = ev.polls || [];
    const venue = L ? `<div class="pkg">${art(L.category)}<div><div class="small mute">${esc(L.kind)} · ${esc(L.category)} · sample listing</div><b style="font-size:18px">${esc(L.title)}</b><div class="small">${esc(L.area)}, ${esc(L.city)} · from ${rs(L.priceFrom)}/person</div><div class="small mute">${esc((L.includes || []).join(' · '))}</div></div></div><div class="btns"><a class="btn ghost" href="/x/${esc(L.id)}" data-nav>View package</a><a class="btn ghost" href="/explore${ev.city ? '?city=' + encodeURIComponent(ev.city) : ''}" data-nav>Change venue</a><button class="ghost" data-act="rmvenue">Remove</button></div>`
      : `<p class="mute" style="margin-top:0">No venue yet. Browse group packages, or keep planning and add one later.</p><a class="btn red" href="/explore${ev.city ? '?city=' + encodeURIComponent(ev.city) : ''}" data-nav>Browse venues and experiences</a>`;
    const pollHtml = polls.map(pl => {
      const votes = pl.options.map(o => st.list.filter(r => (r.pollVotes || {})[pl.id] === o.id).length), tot = votes.reduce((a, b) => a + b, 0);
      return `<div class="opt"><div class="btns" style="margin:0;justify-content:space-between;align-items:center"><b>${esc(pl.q)}</b><span class="chip ${pl.closed ? '' : 'y'}">${pl.closed ? 'Closed' : 'Open'} · ${tot} vote${tot === 1 ? '' : 's'}</span></div>${bars(pl.options.map((o, i) => [o.t, pct(votes[i], Math.max(1, tot)), votes[i]]))}<div class="names"><button class="ghost" data-act="pollclose" data-p="${esc(pl.id)}">${pl.closed ? 'Reopen' : 'Close poll'}</button><button class="ghost" data-act="pollrm" data-p="${esc(pl.id)}">Delete</button></div></div>`;
    }).join('');
    return `<div class="dash"><div class="card"><h3>Venue</h3>${venue}</div>
    <div class="card"><h3>Itinerary</h3><p class="small mute" style="margin-top:-4px">Guests see this on the event page.</p>${it.length ? `<ol class="itin">${it.map(x => `<li><span class="t">${esc(x.time || '')}${x.date ? `<br><span class="small mute">${esc(fdt(x.date))}</span>` : ''}</span><div><b>${esc(x.title)}</b>${x.note ? `<div class="small mute">${esc(x.note)}</div>` : ''}</div><button class="x" data-act="itrm" data-i="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">×</button></li>`).join('')}</ol>` : '<p class="small mute">Nothing planned yet.</p>'}
    <form id="itf" novalidate><div class="row" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><div><label for="it-t">Time</label><input id="it-t" name="time" type="time"></div><div><label for="it-d">Date <span class="small mute">optional</span></label><input id="it-d" name="date" type="date" value="${esc(ev.locked ? ev.locked.date : '')}"></div></div><label for="it-ti">What's happening</label><input id="it-ti" name="title" maxlength="120" placeholder="Group photo"><label for="it-n">Note <span class="small mute">optional</span></label><input id="it-n" name="note" maxlength="300"><div class="btns"><button class="red" type="submit">Add to itinerary</button></div></form></div>
    <div class="card"><h3>Quick polls</h3><p class="small mute" style="margin-top:-4px">Settle the small stuff: dress code, cake, theme.</p>${pollHtml || '<p class="small mute">No polls yet.</p>'}
    <form id="pf" novalidate style="margin-top:12px"><label for="p-q">Question</label><input id="p-q" name="q" maxlength="160" placeholder="Dress code?"><label for="p-o">Options <span class="small mute">one per line, 2 to 8</span></label><textarea id="p-o" name="opts" rows="3" placeholder="Casual&#10;Ethnic&#10;Smart casual"></textarea><div class="btns"><button class="red" type="submit">Create poll</button></div></form></div></div>`;
  }
  function bindPlan(ev) {
    $('#itf').addEventListener('submit', e => {
      e.preventDefault(); const f = new FormData(e.target), title = String(f.get('title') || '').trim();
      if (!title) { toast("Add what's happening"); return; }
      patch({ itinerary: (ev.itinerary || []).concat({ id: E.rid(), time: f.get('time'), date: f.get('date'), title, note: f.get('note') }) });
    });
    $('#pf').addEventListener('submit', e => {
      e.preventDefault(); const f = new FormData(e.target), q = String(f.get('q') || '').trim(), opts = String(f.get('opts') || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8);
      if (!q || opts.length < 2) { toast('Add a question and at least two options'); return; }
      patch({ polls: (ev.polls || []).concat({ id: E.rid(), q, closed: false, options: opts.map(t => ({ id: E.rid(), t })) }) });
    });
  }
  function chat() {
    const msgs = S.chat || [];
    return `<div class="card formcard"><h3>Group chat</h3><p class="small mute" style="margin-top:-4px">Guests can post once they've answered. You can remove messages.</p>
    <div class="chat">${msgs.length ? msgs.map(m => `<div class="cm ${m.role === 'host' ? 'host' : ''}"><div class="small"><b>${esc(m.author)}</b>${m.role === 'host' ? ' · host' : ''} · <span class="mute">${esc(new Date(m.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</span> <button class="linkbtn" data-act="msgrm" data-m="${esc(m.id)}">remove</button></div><p>${esc(m.text)}</p></div>`).join('') : '<p class="mute">No messages yet.</p>'}</div>
    <form id="cf" class="row" style="grid-template-columns:minmax(0,1fr) auto;align-items:end;margin-top:12px"><div><label for="c-t" class="sr">Message</label><input id="c-t" name="text" maxlength="1000" placeholder="Write to the group…" autocomplete="off"></div><button class="red" type="submit">Send</button></form></div>`;
  }
  function bindChat() {
    const box = $('.chat'); if (box) box.scrollTop = box.scrollHeight;
    $('#cf').addEventListener('submit', async e => {
      e.preventDefault(); const t = $('#c-t').value.trim(); if (!t) return;
      try { await A('/messages', { method: 'POST', body: { text: t } }); await load(); $('#c-t') && $('#c-t').focus(); } catch (x) { toast(x.message); }
    });
  }

  function money(ev) {
    if (ev.status !== 'locked' || !ev.locked) return '<div class="card"><h3>Money</h3><p class="mute" style="margin:0">Lock a plan first. Then you can track who has paid, log what you spend and settle up with the group.</p></div>';
    const m = E.money(ev, S.list);
    const settle = !m.adults ? 'No one has confirmed yet.' : Math.abs(m.perAdult) < 1 ? 'All square: what was collected matches what was spent.' : m.perAdult > 0 ? `Refund ${rs(m.perAdult)} to each paying adult (${rs(m.balance)} left over).` : `Collect ${rs(-m.perAdult)} more from each adult (${rs(-m.balance)} short).`;
    return `<div class="dash"><div class="rec"><div><small>To collect</small><b>${rs(m.due)}</b><small>${rs(m.price)} × ${m.adults} adult${m.adults === 1 ? '' : 's'}</small></div><div><small>Collected</small><b>${rs(m.collected)}</b><small>${rs(m.pending)} still due</small></div><div><small>Spent</small><b>${rs(m.spent)}</b><small>${m.expenses.length} expense${m.expenses.length === 1 ? '' : 's'}</small></div><div><small>Balance</small><b>${m.balance < 0 ? '−' : ''}${rs(Math.abs(m.balance))}</b><small>after spending</small></div></div>
    <div class="card"><h3>Contributions</h3>${m.people.length ? `<table><thead><tr><th>Name</th><th>Due</th><th></th></tr></thead><tbody>${m.people.map(p => `<tr><td>${esc(p.name)}${p.adults > 1 ? ' <span class="small mute">(2 adults)</span>' : ''}</td><td>${rs(p.due)}</td><td style="text-align:end"><button class="${p.paid ? 'red' : 'ghost'}" data-act="paid" data-r="${esc(p.id)}" data-v="${p.paid ? 0 : 1}">${p.paid ? 'Paid' : 'Mark paid'}</button></td></tr>`).join('')}</tbody></table>` : '<p class="mute">No one has confirmed yet.</p>'}</div>
    <div class="card"><h3>Expenses</h3><form id="xf" class="row" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr) auto;align-items:end"><div><label for="x-d">What for</label><input id="x-d" name="desc" maxlength="120" placeholder="Venue advance" required></div><div><label for="x-a">Amount (₹)</label><input id="x-a" name="amount" type="number" min="0" step="1" inputmode="numeric" required></div><button class="red" type="submit">Add</button></form>
    ${m.expenses.length ? `<table style="margin-top:12px"><tbody>${m.expenses.map(x => `<tr><td>${esc(x.desc)}</td><td>${rs(x.amount)}</td><td style="text-align:end"><button class="ghost" data-act="rmexp" data-x="${esc(x.id)}" aria-label="Remove ${esc(x.desc)}">Remove</button></td></tr>`).join('')}</tbody></table>` : '<p class="small mute">Nothing logged yet.</p>'}</div>
    <div class="card"><h3>Settle up</h3><p style="font-size:18px;margin:0">${esc(settle)}</p><p class="small mute">Shared equally per adult among people who confirmed.</p></div></div>`;
  }
  function bindMoney(ev) {
    const f = $('#xf'); if (!f) return;
    f.addEventListener('submit', e => {
      e.preventDefault(); const d = new FormData(f), desc = String(d.get('desc') || '').trim(), amount = +d.get('amount') || 0;
      if (!desc || !amount) { toast('Add what it was for and the amount'); return; }
      patch({ expenses: (ev.expenses || []).concat({ id: E.rid(), desc, amount }) });
    });
  }

  function answers(ev, st) {
    if (!st.n) return '<div class="card"><p class="mute" style="margin:0">No answers yet.</p></div>';
    return `<div class="card"><div class="btns" style="margin:0 0 12px;justify-content:space-between;align-items:center"><h3 style="margin:0">All answers</h3><button class="ghost" data-act="csv">Download CSV</button></div><div class="scroll"><table class="stack"><thead><tr><th>Name</th>${ev.mode === 'B' ? '<th>Dates</th><th>Budget</th>' : ''}${(ev.options || []).length ? '<th>Favourite</th>' : ''}<th>Coming</th><th>Food</th><th>Wants</th><th>Invited by</th><th>RSVP</th><th></th></tr></thead><tbody>${st.list.map(r => `<tr><td>${esc(r.name)}</td>${ev.mode === 'B' ? `<td>${esc((r.avail || []).slice().sort().map(fdt).join(', '))}</td><td>${r.comfort ? esc(rs(r.comfort) + (r.max > r.comfort ? ' – ' + rs(r.max) : '')) : ''}</td>` : ''}${(ev.options || []).length ? `<td>${esc((ev.options.find(o => o.id === r.vote) || {}).label || '')}</td>` : ''}<td>${esc((+r.adults || 1) + (+r.kids ? ' + ' + r.kids + ' kids' : ''))}</td><td>${esc({ veg: 'Veg', nonveg: 'Non-veg', either: 'Any' }[r.food] || '')}${r.drinks ? ', drinks' : ''}</td><td>${esc((r.exp || []).join(', '))}${r.area ? '. Area: ' + esc(r.area) : ''}${r.notes ? '. ' + esc(r.notes) : ''}</td><td>${esc((st.list.find(x => x.id === r.ref) || {}).name || '')}</td><td>${esc(r.rsvp === 'in' ? 'In' : r.rsvp === 'out' ? 'Out' : '')}</td><td><button class="${S.confirmDel === r.id ? 'red' : 'ghost'}" data-act="del" data-r="${esc(r.id)}">${S.confirmDel === r.id ? 'Confirm remove' : 'Remove'}</button></td></tr>`).join('')}</tbody></table></div></div>`;
  }
  function csv(ev, st) {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const head = ['Name', 'Invited by', 'Dates', 'Comfortable', 'Max', 'Adults', 'Kids', 'Food', 'Drinks', 'Wants', 'Area', 'Notes', 'Favourite plan', 'RSVP', 'Paid'];
    const rows = st.list.map(r => [r.name, (st.list.find(x => x.id === r.ref) || {}).name || '', (r.avail || []).join(' '), r.comfort, r.max, r.adults, r.kids, r.food, r.drinks ? 'yes' : 'no', (r.exp || []).join('; '), r.area, r.notes, ((ev.options || []).find(o => o.id === r.vote) || {}).label || '', r.rsvp || '', r.paid ? 'yes' : '']);
    return [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
  }

  function settings(ev) {
    S.setDates = S.setDates || [...(ev.dates || [])];
    return `<form id="sf" class="card formcard" novalidate><h3>Event details</h3>
    <div class="row"><div><label for="s-t">Event name</label><input id="s-t" name="title" maxlength="120" value="${esc(ev.title)}"></div><div><label for="s-an">Organiser name</label><input id="s-an" name="anchor" maxlength="80" value="${esc(ev.anchor || '')}"></div></div>
    <div class="row"><div><label for="s-c">City or area</label><input id="s-c" name="city" maxlength="80" value="${esc(ev.city || '')}"></div><div><label for="s-m">Format</label><input id="s-m" name="meal" maxlength="80" value="${esc(ev.meal || '')}"></div><div><label for="s-dl">Reply by</label><input id="s-dl" name="deadline" type="date" value="${esc(ev.deadline || '')}"></div></div>
    ${ev.mode === 'B' ? `<div class="row"><div><label for="s-b1">Budget from (₹)</label><input id="s-b1" name="budgetMin" type="number" step="100" min="0" value="${esc(ev.budgetMin)}"></div><div><label for="s-b2">Budget up to (₹)</label><input id="s-b2" name="budgetMax" type="number" step="100" min="0" value="${esc(ev.budgetMax)}"></div></div>
    <label for="s-date">Candidate dates</label><div class="row" style="grid-template-columns:minmax(0,1fr) auto"><input id="s-date" type="date"><button type="button" class="ghost" data-act="sadd">Add date</button></div><div class="picks" id="sdates" style="margin-top:10px">${S.setDates.map(d => `<span class="chip y dchip">${esc(fdt(d))}<button type="button" data-act="srm" data-v="${esc(d)}" aria-label="Remove ${esc(fdt(d))}">×</button></span>`).join('')}</div>` : ''}
    <label for="s-g">Guidelines</label><textarea id="s-g" name="guidelines" rows="2" maxlength="600">${esc(ev.guidelines || '')}</textarea>
    <label for="s-i">Invitees <span class="small mute">one per line</span></label><textarea id="s-i" name="invitees" rows="6">${esc((ev.invitees || []).join('\n'))}</textarea>
    <p id="serr" class="err" role="alert"></p><div class="btns"><button class="red" type="submit">Save details</button></div>
    </form>`;
  }
  function bindSettings(ev) {
    const f = $('#sf');
    f.addEventListener('submit', e => {
      e.preventDefault(); const d = new FormData(f), err = $('#serr');
      const body = { title: d.get('title'), anchor: d.get('anchor'), city: d.get('city'), meal: d.get('meal'), deadline: d.get('deadline'), guidelines: d.get('guidelines'), invitees: String(d.get('invitees') || '').split(/\n|,/).map(s => s.trim()).filter(Boolean) };
      if (!String(body.title).trim()) { err.textContent = 'The event needs a name.'; return; }
      if (ev.mode === 'B') {
        body.budgetMin = +d.get('budgetMin') || 0; body.budgetMax = +d.get('budgetMax') || 0; body.dates = S.setDates;
        if (!S.setDates.length) { err.textContent = 'Keep at least one candidate date.'; return; }
        if (body.budgetMax < body.budgetMin) { err.textContent = 'The upper budget should be at least the lower one.'; return; }
      }
      S.setDates = null; patch(body).then(() => toast('Saved'));
    });
  }

  onClick = async (a, b) => {
    const ev = S.ev; if (!ev) return;
    const st = () => E.stats(ev, S.list);
    if (a === 'tab') { S.tab = b.dataset.v; S.confirmDel = null; S.setDates = null; render(); }
    else if (a === 'copylink') copy(partLink(id));
    else if (a === 'copymsg') copy((S.msgs[+b.dataset.i] || {}).text || '');
    else if (a === 'shortlist') { const o = E.shortlist(ev, st()); if (o.length) { await patch({ options: o }); toast('Shortlist ready. Send it from AI & messages.'); } }
    else if (a === 'clearshort') patch({ options: [] });
    else if (a === 'lock') { const o = (ev.options || []).find(x => x.id === b.dataset.o); if (o) { await patch({ status: 'locked', locked: o }); toast("Locked. It's happening!"); } }
    else if (a === 'lockrec') { const s = st(); if (s.best) { await patch({ status: 'locked', locked: { label: E.shortlist(ev, s)[0].label, date: s.best.d, price: s.rec, venue: '' } }); toast("Locked. It's happening!"); } }
    else if (a === 'unlock') patch({ status: 'open', locked: null });
    else if (a === 'ai' && !S.aiBusy) {
      S.aiBusy = true; render();
      try { S.ai = await A('/ai', { method: 'POST' }); } catch (x) { toast(x.message); }
      S.aiBusy = false; render();
    }
    else if (a === 'paid') { try { await A('/responses/' + b.dataset.r, { method: 'PATCH', body: { paid: b.dataset.v === '1' } }); await load(); } catch (x) { toast(x.message); } }
    else if (a === 'rmvenue') patch({ listingId: null });
    else if (a === 'itrm') patch({ itinerary: (ev.itinerary || []).filter(x => x.id !== b.dataset.i) });
    else if (a === 'pollclose') patch({ polls: (ev.polls || []).map(p => p.id === b.dataset.p ? Object.assign({}, p, { closed: !p.closed }) : p) });
    else if (a === 'pollrm') patch({ polls: (ev.polls || []).filter(p => p.id !== b.dataset.p) });
    else if (a === 'msgrm') { try { await A('/messages/' + b.dataset.m, { method: 'DELETE' }); await load(); } catch (x) { toast(x.message); } }
    else if (a === 'rmexp') patch({ expenses: (ev.expenses || []).filter(x => x.id !== b.dataset.x) });
    else if (a === 'del') {
      if (S.confirmDel !== b.dataset.r) { S.confirmDel = b.dataset.r; render(); return; }
      S.confirmDel = null;
      try { await A('/responses/' + b.dataset.r, { method: 'DELETE' }); await load(); toast('Answer removed'); } catch (x) { toast(x.message); }
    }
    else if (a === 'csv') download((ev.title || 'gatherly').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-') + '-answers.csv', csv(ev, st()));
    else if (a === 'sadd') { const v = $('#s-date').value; if (v && !S.setDates.includes(v)) { S.setDates.push(v); S.setDates.sort(); } keepSettings(); }
    else if (a === 'srm') { S.setDates = S.setDates.filter(d => d !== b.dataset.v); keepSettings(); }
  };
  function keepSettings() { // redraw date chips without losing typed values
    $('#sdates').innerHTML = S.setDates.map(d => `<span class="chip y dchip">${esc(fdt(d))}<button type="button" data-act="srm" data-v="${esc(d)}" aria-label="Remove ${esc(fdt(d))}">×</button></span>`).join('');
    $('#s-date').value = '';
  }
  app.innerHTML = '<div class="wrap band"><p class="mute">Loading dashboard…</p></div>';
  load();
  live(id, () => { const ae = document.activeElement; if (S.tab !== 'settings' && !(ae && ae.closest('#a-body form') && ae.value)) load(); });
}

function nextUrl() { const n = new URLSearchParams(location.search).get('next'); return n && /^\/[a-z0-9/?=&._-]*$/i.test(n) && !n.startsWith('//') ? n : '/dashboard'; }
(async () => { try { ME = (await api('/auth/me', { root: true })).user; } catch (e) { ME = null; } route(); })();
})();
