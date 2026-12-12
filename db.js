'use strict';
/* Database layer with one async interface and two backends:
   - local SQLite file (Node's built-in node:sqlite), used when TURSO_DATABASE_URL is not set
   - Turso (hosted SQLite) over its HTTP API, used when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set.
   Turso's free plan lets the app run on hosts without a persistent disk (for example Render's free tier). */
const fs = require('node:fs');
const path = require('node:path');

function local(file) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL');
  const cache = new Map();
  const st = sql => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  const plain = r => r ? Object.assign({}, r) : r;
  return {
    kind: 'sqlite file ' + file,
    async all(sql, args = []) { return st(sql).all(...args).map(plain); },
    async get(sql, args = []) { return plain(st(sql).get(...args)); },
    async run(sql, args = []) { st(sql).run(...args); },
    async batch(sqls) { for (const s of sqls) db.exec(s); }
  };
}

function turso(rawUrl, token) {
  const base = rawUrl.replace(/^libsql:\/\//, 'https://').replace(/\/+$/, '');
  const enc = v => v === null || v === undefined ? { type: 'null' }
    : typeof v === 'number' ? (Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v })
    : typeof v === 'boolean' ? { type: 'integer', value: v ? '1' : '0' }
    : { type: 'text', value: String(v) };
  const dec = v => !v || v.type === 'null' ? null : v.type === 'integer' ? Number(v.value) : v.type === 'float' ? Number(v.value) : v.value;
  async function pipeline(stmts) {
    const body = { requests: stmts.map(s => ({ type: 'execute', stmt: { sql: s.sql, args: (s.args || []).map(enc) } })).concat({ type: 'close' }) };
    let r;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        r = await fetch(base + '/v2/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
        if (r.status < 500) break;
      } catch (e) { if (attempt === 2) throw e; }
      await new Promise(ok => setTimeout(ok, 300 * (attempt + 1)));
    }
    if (!r.ok) throw new Error('Turso HTTP ' + r.status + ': ' + (await r.text()).slice(0, 200));
    const j = await r.json();
    return j.results.slice(0, stmts.length).map(x => {
      if (x.type !== 'ok') throw new Error('Turso: ' + ((x.error && x.error.message) || 'query failed'));
      const res = x.response.result, cols = res.cols.map(c => c.name);
      return res.rows.map(row => Object.fromEntries(row.map((v, i) => [cols[i], dec(v)])));
    });
  }
  return {
    kind: 'turso ' + base.replace(/^https:\/\//, ''),
    async all(sql, args = []) { return (await pipeline([{ sql, args }]))[0]; },
    async get(sql, args = []) { return (await pipeline([{ sql, args }]))[0][0]; },
    async run(sql, args = []) { await pipeline([{ sql, args }]); },
    async batch(sqls) { await pipeline(sqls.map(sql => ({ sql }))); }
  };
}

module.exports = function open() {
  const url = process.env.TURSO_DATABASE_URL, token = process.env.TURSO_AUTH_TOKEN;
  if (url) { if (!token) throw new Error('TURSO_DATABASE_URL is set but TURSO_AUTH_TOKEN is missing'); return turso(url, token); }
  return local(process.env.DB_PATH || path.join(__dirname, 'data', 'gatherly.db'));
};
