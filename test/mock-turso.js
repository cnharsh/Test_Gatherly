'use strict';
// A stand-in for Turso's SQL-over-HTTP API (/v2/pipeline), backed by node:sqlite, for tests.
const http = require('node:http');
const { DatabaseSync } = require('node:sqlite');
module.exports = function mockTurso(port, token) {
  const db = new DatabaseSync(':memory:');
  const dec = a => a.type === 'null' ? null : a.type === 'integer' ? Number(a.value) : a.type === 'float' ? a.value : a.value;
  const enc = v => v === null || v === undefined ? { type: 'null' } : typeof v === 'number' ? (Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v }) : { type: 'text', value: String(v) };
  const srv = http.createServer((req, res) => {
    if (req.url !== '/v2/pipeline' || req.method !== 'POST') { res.writeHead(404); return res.end(); }
    if (req.headers.authorization !== 'Bearer ' + token) { res.writeHead(401); return res.end('unauthorized'); }
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      const { requests } = JSON.parse(b);
      const results = requests.map(r => {
        if (r.type === 'close') return { type: 'ok', response: { type: 'close' } };
        try {
          const st = db.prepare(r.stmt.sql), args = (r.stmt.args || []).map(dec);
          let rows = [], cols = [];
          if (st.columns().length) { rows = st.all(...args); cols = st.columns().map(c => ({ name: c.name })); } else st.run(...args);
          return { type: 'ok', response: { type: 'execute', result: { cols, rows: rows.map(row => cols.map(c => enc(row[c.name]))), affected_row_count: 0, last_insert_rowid: null } } };
        } catch (e) { return { type: 'error', error: { message: e.message } }; }
      });
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ baton: null, base_url: null, results }));
    });
  });
  return new Promise(ok => srv.listen(port, () => ok(srv)));
};
