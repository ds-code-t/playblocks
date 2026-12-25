import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = process.env.PB_BENCH_DIR || 'C:/pb/gcc/ai/scratch-B';
const require = createRequire(path.join(ROOT, 'package.json'));
fs.appendFileSync(path.join(ROOT, 'pids.txt'), `${process.pid}\tfollowup\t${new Date().toISOString()}\n`);

const db = new DatabaseSync(path.join(ROOT, 'corpus.db'));
const out = {};

function time(fn) {
  fn();
  const samples = [];
  let result;
  for (let i = 0; i < 5; i++) {
    const t0 = process.hrtime.bigint();
    result = fn();
    samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  samples.sort((a, b) => a - b);
  return { medianMs: Math.round(samples[2] * 1000) / 1000, result };
}

const quoted = '"CHK-408-UNIQUE-TOKEN"';
out.trigramQuoted = time(() =>
  db.prepare(`SELECT rowid AS id FROM events_tri WHERE events_tri MATCH ? ORDER BY rowid LIMIT 3`).all(quoted),
);
out.trigramPhrase = time(() =>
  db.prepare(`SELECT rowid AS id FROM events_tri WHERE events_tri MATCH ? ORDER BY rowid LIMIT 3`).all('UNIQUE'),
);

let snippet;
try {
  snippet = db.prepare(
    `SELECT rowid AS id, snippet(events_fts, 0, '[', ']', '…', 12) AS snip FROM events_fts WHERE events_fts MATCH 'TypeError' ORDER BY rowid LIMIT 1`,
  ).get();
} catch (e) {
  snippet = { error: String(e.message || e) };
}
out.snippet = snippet;
if (snippet && snippet.snip) out.snippetChars = snippet.snip.length;

const mem = new DatabaseSync(':memory:');
mem.exec(`CREATE TABLE e (id INTEGER PRIMARY KEY, msg TEXT)`);
mem.exec(`CREATE VIRTUAL TABLE f USING fts5(msg, content='e', content_rowid='id')`);
mem.prepare('INSERT INTO e VALUES (?, ?)').run(1, 'TimeoutError: deadline exceeded');
mem.exec(`INSERT INTO f(f) VALUES('rebuild')`);
mem.exec(`CREATE VIRTUAL TABLE g USING fts5(msg, tokenize='trigram')`);
mem.prepare('INSERT INTO g(msg) VALUES (?)').run('TimeoutError: deadline exceeded');
out.unicode61_error_in_TimeoutError = mem.prepare(`SELECT rowid FROM f WHERE f MATCH 'error'`).all();
out.unicode61_TimeoutError = mem.prepare(`SELECT rowid FROM f WHERE f MATCH 'TimeoutError'`).all();
out.trigram_error = mem.prepare(`SELECT rowid FROM g WHERE g MATCH 'error'`).all();
out.like_error = mem.prepare(`SELECT id FROM e WHERE msg LIKE '%error%'`).all();

let dbstat;
try {
  dbstat = db.prepare(`SELECT name, sum(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC`).all();
} catch (e) {
  dbstat = { error: String(e.message || e) };
}
out.dbstat = dbstat;

const plain = path.join(ROOT, 'plain.db');
try { fs.unlinkSync(plain); } catch {}
const src = db.prepare('SELECT id, run, step, k, status, url, substr(msg,1,160) AS msg FROM events WHERE k IN (\'error\', \'net\', \'log\')').all();
const dst = new DatabaseSync(plain);
dst.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, run INTEGER, step INTEGER, k TEXT, status INTEGER, url TEXT, msg TEXT)');
dst.exec('CREATE INDEX ix_run_step ON events(run, step)');
const ins = dst.prepare('INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?)');
dst.exec('BEGIN');
for (const r of src) ins.run(r.id, r.run, r.step, r.k, r.status, r.url, r.msg);
dst.exec('COMMIT');
dst.close();
out.plainBytes = fs.statSync(plain).size;
out.plainRows = src.length;

const initSqlJs = require('sql.js');
const wasmDir = path.dirname(require.resolve('sql.js'));
const SQL = await initSqlJs({ locateFile: (f) => path.join(wasmDir, f) });
const sdb = new SQL.Database(fs.readFileSync(plain));
const t0 = process.hrtime.bigint();
const res = sdb.exec(`SELECT id, k, status, url FROM events WHERE run = 40 AND step = 12 AND (k = 'error' OR (k = 'net' AND status >= 400))`);
out.sqljsPlain = {
  ms: Math.round((Number(process.hrtime.bigint() - t0) / 1e6) * 1000) / 1000,
  rows: res[0] ? res[0].values.length : 0,
};
const opts = sdb.exec('PRAGMA compile_options');
const flags = opts[0].values.map((v) => v[0]);
out.sqljsFtsFlags = flags.filter((f) => String(f).includes('FTS'));
sdb.close();

fs.writeFileSync(path.join(ROOT, 'followup.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
