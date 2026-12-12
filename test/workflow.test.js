'use strict';
// End-to-end API test of the whole workflow: create -> respond -> shortlist -> vote -> lock -> RSVP -> pay -> settle.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 3900 + Math.floor(Math.random() * 90);
const DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gatherly-')), 't.db');
let srv;
// `admin` is the host's session cookie
const call = async (p, { method = 'GET', body, admin, edit, root, origin } = {}) => {
  const h = { 'content-type': 'application/json' };
  if (admin) h.cookie = admin; if (edit) h['x-edit-token'] = edit; if (origin) h.origin = origin;
  const r = await fetch(`http://127.0.0.1:${PORT}/api${root ? '' : '/events'}${p}`, { method, headers: h, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};

let mock;
test.before(async () => {
  const env = { ...process.env, PORT, DB_PATH: DB, ANTHROPIC_API_KEY: '' };
  if (process.env.TEST_TURSO) { // run the same tests against the Turso HTTP backend
    mock = await require('./mock-turso.js')(PORT + 500, 'tok');
    Object.assign(env, { TURSO_DATABASE_URL: `http://127.0.0.1:${PORT + 500}`, TURSO_AUTH_TOKEN: 'tok' });
  }
  srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server.js')], { env, stdio: 'pipe' });
  srv.stderr.on('data', d => process.stderr.write(d));
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); return; } catch { await new Promise(r => setTimeout(r, 100)); } }
});
test.after(() => { srv.kill(); if (mock) mock.close(); });

test('host accounts', async () => {
  let r = await call('/auth/signup', { root: true, method: 'POST', body: { name: 'Host', email: 'Host@Example.com', password: 'short' } });
  assert.equal(r.status, 400);
  r = await call('/auth/signup', { root: true, method: 'POST', body: { name: 'Host', email: 'Host@Example.com', password: 'longenough1' } });
  assert.equal(r.status, 201); assert.match(r.cookie, /^gs=/);
  assert.equal((await call('/auth/signup', { root: true, method: 'POST', body: { name: 'H', email: 'host@example.com', password: 'longenough1' } })).status, 409);
  assert.equal((await call('/auth/login', { root: true, method: 'POST', body: { email: 'host@example.com', password: 'wrong-pass' } })).status, 401);
  r = await call('/auth/login', { root: true, method: 'POST', body: { email: 'host@example.com', password: 'longenough1' } });
  assert.equal(r.status, 200);
  const me = await call('/auth/me', { root: true, admin: r.cookie });
  assert.equal(me.json.user.email, 'host@example.com'); assert.equal(me.json.user.pass, undefined);
  await call('/auth/logout', { root: true, method: 'POST', admin: r.cookie });
  assert.equal((await call('/auth/me', { root: true, admin: r.cookie })).json.user, null);
  // cross-site write blocked
  assert.equal((await call('/auth/login', { root: true, method: 'POST', origin: 'https://evil.example', body: {} })).status, 403);
});

test('full organiser and guest workflow', async () => {
  assert.equal((await call('', { method: 'POST', body: { title: 'x', mode: 'B', dates: ['2027-02-06'] } })).status, 401);
  const adminToken = (await call('/auth/signup', { root: true, method: 'POST', body: { name: 'Anchor', email: 'anchor@example.com', password: 'password123' } })).cookie;
  const other = (await call('/auth/signup', { root: true, method: 'POST', body: { name: 'Other', email: 'other@example.com', password: 'password123' } })).cookie;
  let r = await call('', { method: 'POST', admin: adminToken, body: { title: 'Test reunion', mode: 'B', dates: ['2027-02-06', '2027-02-07'], budgetMin: 600, budgetMax: 1000, invitees: ['A', 'B', 'C'] } });
  assert.equal(r.status, 201); const { id } = r.json;
  const mine = await call('/my/events', { root: true, admin: adminToken });
  assert.equal(mine.json.events.length, 1); assert.equal(mine.json.events[0].title, 'Test reunion');
  assert.equal((await call('/my/events', { root: true, admin: other })).json.events.length, 0);

  assert.equal((await call(`/${id}/admin`, { admin: other })).status, 403);
  assert.equal((await call(`/${id}/admin`)).status, 403);
  const ans = [['A', ['2027-02-06'], 800, 1000, 2], ['B', ['2027-02-06', '2027-02-07'], 900, 1200, 1], ['C', ['2027-02-07'], 600, 700, 1]];
  const toks = [];
  for (const [name, avail, comfort, max, adults] of ans) {
    r = await call(`/${id}/responses`, { method: 'POST', body: { name, avail, comfort, max, adults, exp: ['DJ', 'Nope'], ref: toks[0] ? toks[0].id : 'bogus' } });
    assert.equal(r.status, 201); toks.push(r.json);
  }
  // only the owner of an answer can edit it
  assert.equal((await call(`/${id}/responses/${toks[0].id}`, { method: 'PUT', body: { name: 'X' }, edit: toks[1].editToken })).status, 403);
  r = await call(`/${id}`, { edit: toks[0].editToken });
  assert.equal(r.json.mine.name, 'A'); assert.deepEqual(r.json.mine.exp, ['DJ']); assert.equal(r.json.group.replied, 3);
  assert.equal(r.json.event.admin_token, undefined);
  assert.deepEqual(r.json.mine.referred, ['B', 'C']);

  // shortlist from the engine, then guests vote
  const E = require('../public/engine.js');
  let a = (await call(`/${id}/admin`, { admin: adminToken })).json;
  const st = E.stats(a.event, a.responses);
  assert.equal(st.best.d, '2027-02-06'); assert.equal(st.rec, 800);
  const opts = E.shortlist(a.event, st);
  assert.ok(opts.length >= 2);
  assert.equal((await call(`/${id}`, { method: 'PATCH', body: { options: opts }, admin: adminToken })).status, 200);
  for (const t of toks) await call(`/${id}/responses/${t.id}`, { method: 'PUT', body: { vote: opts[0].id }, edit: t.editToken });
  a = (await call(`/${id}/admin`, { admin: adminToken })).json;
  assert.equal(E.stats(a.event, a.responses).opts[0].fav, 3);

  // lock, RSVP, pay, expenses, settle
  await call(`/${id}`, { method: 'PATCH', body: { status: 'locked', locked: opts[0] }, admin: adminToken });
  await call(`/${id}/responses/${toks[0].id}`, { method: 'PUT', body: { rsvp: 'in' }, edit: toks[0].editToken });
  await call(`/${id}/responses/${toks[1].id}`, { method: 'PUT', body: { rsvp: 'in' }, edit: toks[1].editToken });
  assert.equal((await call(`/${id}/responses/${toks[0].id}`, { method: 'PATCH', body: { paid: true }, edit: toks[0].editToken })).status, 403);
  await call(`/${id}/responses/${toks[0].id}`, { method: 'PATCH', body: { paid: true }, admin: adminToken });
  await call(`/${id}/responses/${toks[1].id}`, { method: 'PATCH', body: { paid: true }, admin: adminToken });
  await call(`/${id}`, { method: 'PATCH', body: { expenses: [{ desc: 'Venue', amount: 2000 }] }, admin: adminToken });
  a = (await call(`/${id}/admin`, { admin: adminToken })).json;
  const m = E.money(a.event, a.responses);
  assert.equal(m.due, 2400); assert.equal(m.collected, 2400); assert.equal(m.balance, 400); assert.equal(Math.round(m.perAdult), 133);

  // AI coordinator falls back to rules without a key
  r = await call(`/${id}/ai`, { method: 'POST', admin: adminToken });
  assert.equal(r.json.source, 'rules'); assert.ok(r.json.summary.includes('locked'));
});

test('rejects bad input', async () => {
  const c = (await call('/auth/signup', { root: true, method: 'POST', body: { name: 'V', email: 'v@example.com', password: 'password123' } })).cookie;
  assert.equal((await call('', { method: 'POST', admin: c, body: { title: '' } })).status, 400);
  assert.equal((await call('', { method: 'POST', admin: c, body: { title: 'x', mode: 'B', dates: [] } })).status, 400);
  assert.equal((await call('/nope1234')).status, 404);
});

test('listings, venue, itinerary, polls and chat', async () => {
  const L = await call('/listings?city=Gurugram', { root: true });
  assert.ok(L.json.listings.length > 0 && L.json.listings.every(l => l.city === 'Gurugram'));
  const host = (await call('/auth/signup', { root: true, method: 'POST', body: { name: 'Pat', email: 'pat@example.com', password: 'password123' } })).cookie;
  const lid = L.json.listings[0].id;
  const { id } = (await call('', { method: 'POST', admin: host, body: { title: 'Team day', mode: 'B', dates: ['2027-03-06'], listingId: lid } })).json;
  let a = (await call(`/${id}/admin`, { admin: host })).json;
  assert.equal(a.event.listing.id, lid);
  await call(`/${id}`, { method: 'PATCH', admin: host, body: { itinerary: [{ time: '10:00', title: 'Arrive' }], polls: [{ q: 'Lunch?', options: [{ t: 'Pizza' }, { t: 'Thali' }] }] } });
  a = (await call(`/${id}/admin`, { admin: host })).json;
  const poll = a.event.polls[0];
  // guest cannot chat before answering
  assert.equal((await call(`/${id}/messages`, { method: 'POST', body: { text: 'hi' } })).status, 403);
  const g = (await call(`/${id}/responses`, { method: 'POST', body: { name: 'Sam', avail: ['2027-03-06'] } })).json;
  await call(`/${id}/responses/${g.id}`, { method: 'PUT', edit: g.editToken, body: { pollVotes: { [poll.id]: poll.options[1].id } } });
  const pub = (await call(`/${id}`, { edit: g.editToken })).json;
  assert.equal(pub.group.pollTally[poll.id][poll.options[1].id], 1);
  assert.equal(pub.event.itinerary[0].title, 'Arrive');
  assert.equal((await call(`/${id}/messages`, { method: 'POST', edit: g.editToken, body: { text: 'Hello all' } })).status, 201);
  await call(`/${id}/messages`, { method: 'POST', admin: host, body: { text: 'Welcome!' } });
  const msgs = (await call(`/${id}/messages`, { edit: g.editToken })).json.messages;
  assert.deepEqual(msgs.map(m => [m.author, m.role]), [['Sam', 'guest'], ['Pat', 'host']]);
  assert.equal((await call(`/${id}/messages/${msgs[0].id}`, { method: 'DELETE', edit: g.editToken })).status, 403);
  assert.equal((await call(`/${id}/messages/${msgs[0].id}`, { method: 'DELETE', admin: host })).status, 200);
});
