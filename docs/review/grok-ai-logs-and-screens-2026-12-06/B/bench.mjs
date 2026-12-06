// Dense-log query bench for PlayBlocks session B (2026-12-06).
// Synthetic logs only. Rerun: see README.md next to the committed copy.
//
//   node --expose-gc docs/review/grok-ai-logs-and-screens-2026-12-06/B/bench.mjs
//
// Writes results.json under C:\pb\gcc\ai\scratch-B (or PB_BENCH_DIR). Deletes corpus-x4.jsonl.

import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';

// Outputs and node_modules live in scratch, even when this file is copied under docs/review.
// The measured run used this same scratch path (the script lived there). PB_BENCH_DIR overrides it.
const ROOT = process.env.PB_BENCH_DIR || 'C:/pb/gcc/ai/scratch-B';
const require = createRequire(path.join(ROOT, 'package.json'));
fs.appendFileSync(path.join(ROOT, 'pids.txt'), `${process.pid}\tbench\t${new Date().toISOString()}\n`);

const ATTEMPTS = 100;
const PER = 600;
const SEED = 20261206;
const UNIQUE = 'CHK-408-UNIQUE-TOKEN';
const TYPE_HEAD = "TypeError: Cannot read properties of undefined (reading 'total')";
const STACK = [
  TYPE_HEAD,
  '    at checkout (https://shop.example/static/app.js:120:18)',
  '    at onClick (https://shop.example/static/app.js:88:5)',
  '    at HTMLButtonElement.call (https://shop.example/static/app.js:40:3)',
  '    at invoke (https://shop.example/node_modules/react-dom/cjs/react-dom.development.js:1234:12)',
  '    at executeDispatch (https://shop.example/node_modules/react-dom/cjs/react-dom.development.js:1400:5)',
  '    at processDispatchQueue (https://shop.example/node_modules/playwright-core/lib/server/frames.js:10:1)',
].join('\n');
const NOISE = [
  'Download the React DevTools for a better development experience',
  'Warning: Each child in a list should have a unique key',
  '[vite] connected.',
  'Navigated to https://shop.example/checkout',
];

const errors = [];
function check(name, ok, detail) {
  if (!ok) errors.push({ name, detail });
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function median(samples) {
  const s = [...samples].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function time(fn, n = 5) {
  let result;
  try {
    result = fn();
  } catch (e) {
    return { error: String(e && e.message ? e.message : e) };
  }
  const samples = [];
  for (let i = 0; i < n; i++) {
    const t0 = process.hrtime.bigint();
    result = fn();
    samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  return {
    medianMs: round(median(samples)),
    minMs: round(Math.min(...samples)),
    maxMs: round(Math.max(...samples)),
    n,
    result,
  };
}

function round(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return n;
  if (n >= 100) return Math.round(n);
  if (n >= 10) return Math.round(n * 10) / 10;
  return Math.round(n * 1000) / 1000;
}

function rss() {
  if (global.gc) global.gc();
  return process.memoryUsage().rss;
}

function once(label, fn) {
  const before = rss();
  const t0 = process.hrtime.bigint();
  let value;
  let error;
  try {
    value = fn();
  } catch (e) {
    error = String(e && e.stack ? e.stack : e);
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const after = rss();
  return { label, ms: round(ms), rssBefore: before, rssAfter: after, rssDelta: after - before, value, error };
}

function lineOf(obj) {
  const o = { id: obj.id, run: obj.run, step: obj.step, t: obj.t, k: obj.k };
  if (obj.lvl) o.lvl = obj.lvl;
  if (obj.status != null) o.status = obj.status;
  if (obj.url) o.url = obj.url;
  if (obj.n1 != null) o.n1 = obj.n1;
  if (obj.n2 != null) o.n2 = obj.n2;
  o.msg = obj.msg;
  return JSON.stringify(o);
}

function generate() {
  const rnd = mulberry32(SEED);
  const rows = [];
  let id = 1;
  let uniqueId = 0;
  let typeCount = 0;
  const errCodes = { ERR_CONNECTION_RESET: 0, ERR_CERT_AUTHORITY_INVALID: 0, ERR_NETWORK_CHANGED: 0 };
  for (let run = 0; run < ATTEMPTS; run++) {
    const failed = run % 5 === 0;
    for (let i = 0; i < PER; i++) {
      const step = i < 16 ? i + 1 : 1 + (i % 16);
      const t = run * 100000 + i * 40;
      let row;
      if (i < 16) {
        row = { id, run, step, t, k: 'step', msg: `step ${step} click the "Pay" Button` };
      } else if (failed && i >= 100 && i < 104) {
        row = { id, run, step: 12, t, k: 'error', lvl: 'error', msg: STACK };
        typeCount++;
      } else if (failed && i === 110) {
        row = { id, run, step: 12, t, k: 'net', status: 500, url: '/api/checkout', msg: 'POST /api/checkout 500 812ms' };
      } else if (failed && i === 80) {
        row = { id, run, step: 11, t, k: 'net', status: 200, url: '/api/checkout', msg: 'POST /api/checkout 200 90ms' };
      } else if (run === 40 && i === 450) {
        row = { id, run, step: 9, t, k: 'log', lvl: 'error', msg: `checkout service ${UNIQUE} after 3 retries` };
        uniqueId = id;
      } else if (run % 7 === 0 && i === 200) {
        row = { id, run, step, t, k: 'console', lvl: 'error', msg: 'Failed to load resource net::ERR_CONNECTION_RESET' };
        errCodes.ERR_CONNECTION_RESET++;
      } else if (run % 11 === 0 && i === 210) {
        row = { id, run, step, t, k: 'console', lvl: 'error', msg: 'Failed to load resource net::ERR_CERT_AUTHORITY_INVALID' };
        errCodes.ERR_CERT_AUTHORITY_INVALID++;
      } else if (run % 13 === 0 && i === 220) {
        row = { id, run, step, t, k: 'console', lvl: 'error', msg: 'WebSocket disconnected net::ERR_NETWORK_CHANGED' };
        errCodes.ERR_NETWORK_CHANGED++;
      } else if (i >= 300 && i < 360) {
        row = { id, run, step, t, k: 'console', lvl: 'info', msg: 'webpack-hmr heartbeat 200' };
      } else if (i >= 360 && i < 380) {
        row = { id, run, step, t, k: 'dom', n1: 3, n2: 1, msg: 'added=3 removed=1 attr=2' };
      } else if (i === 590) {
        row = {
          id, run, step: 16, t, k: 'audit',
          msg: 'lighthouse perf 62 a11y 91 best-practices 83 seo 90 lcp 2400ms cls 0.08 failed: uses-rel-preload, color-contrast',
        };
      } else if (i === 591) {
        row = { id, run, step: 16, t, k: 'vitals', msg: 'ttfb 180ms lcp 2400ms cls 0.08 inp 96ms longTasks 4 domNodes 1820 jsHeapKb 40120' };
      } else if (i % 17 === 0) {
        row = { id, run, step, t, k: 'net', status: 200, url: '/api/cart', msg: 'GET /api/cart 200 40ms' };
      } else {
        const msg = NOISE[Math.floor(rnd() * NOISE.length)];
        row = { id, run, step, t, k: 'console', lvl: i % 29 === 0 ? 'warn' : 'info', msg };
      }
      rows.push(row);
      id++;
    }
  }
  return { rows, uniqueId, typeCount, errCodes };
}

function countNeedle(buf, needle) {
  const n = Buffer.from(needle);
  let count = 0;
  let from = 0;
  while (true) {
    const i = buf.indexOf(n, from);
    if (i < 0) break;
    count++;
    from = i + n.length;
  }
  return count;
}

function extractLines(buf, needle, limit) {
  const n = Buffer.from(needle);
  const starts = [];
  let from = 0;
  while (starts.length < limit) {
    const i = buf.indexOf(n, from);
    if (i < 0) break;
    let s = i;
    while (s > 0 && buf[s - 1] !== 10) s--;
    if (starts.length === 0 || starts[starts.length - 1] !== s) starts.push(s);
    from = i + n.length;
  }
  const lines = [];
  for (const s of starts) {
    let e = buf.indexOf(10, s);
    if (e < 0) e = buf.length;
    lines.push(buf.toString('utf8', s, e));
  }
  return lines;
}

function buildOffsets(buf) {
  const offs = new Uint32Array(ATTEMPTS * PER);
  let n = 0;
  offs[n++] = 0;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 10 && i + 1 < buf.length) offs[n++] = i + 1;
  }
  return offs.subarray(0, n);
}

function readAt(buf, offs, id) {
  const start = offs[id - 1];
  const end = id < offs.length ? offs[id] - 1 : buf.length;
  return JSON.parse(buf.toString('utf8', start, end));
}

function parseAll(buf) {
  let n = 0;
  let start = 0;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 10) {
      JSON.parse(buf.toString('utf8', start, i));
      n++;
      start = i + 1;
    }
  }
  if (start < buf.length) {
    JSON.parse(buf.toString('utf8', start));
    n++;
  }
  return n;
}

function foldStack(stack) {
  const lines = stack.split('\n');
  const app = lines.slice(1).filter((l) => !/node_modules|playwright-core/.test(l));
  return [lines[0], app[0]].filter(Boolean).join('\n');
}

function chars(s) {
  return Buffer.byteLength(s, 'utf8');
}

const out = {
  engine: 'Grok CLI (Build), model Grok 4.7',
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  cpus: os.cpus().length,
  hostMemGb: Math.round(os.totalmem() / 1024 / 1024 / 1024),
  seed: SEED,
  attempts: ATTEMPTS,
  eventsPerAttempt: PER,
  note: 'Synthetic corpus. Times are one process, median of 5 after one warmup, except builds (one run). chars/4 is a rough token estimate, labelled as such.',
};

const gen = once('generate', () => generate());
const { rows, uniqueId, typeCount, errCodes } = gen.value;
out.generateMs = gen.ms;
out.events = rows.length;
out.planted = { uniqueId, typeCount, errCodes };

const jsonlPath = path.join(ROOT, 'corpus.jsonl');
const write = once('write-jsonl', () => {
  const fd = fs.openSync(jsonlPath, 'w');
  const parts = [];
  let bytes = 0;
  for (const r of rows) {
    const line = lineOf(r) + '\n';
    parts.push(line);
    bytes += Buffer.byteLength(line);
    if (parts.length === 2000) {
      fs.writeSync(fd, parts.join(''));
      parts.length = 0;
    }
  }
  if (parts.length) fs.writeSync(fd, parts.join(''));
  fs.closeSync(fd);
  return bytes;
});
out.jsonlBytes = write.value;
out.writeMs = write.ms;

const buf = fs.readFileSync(jsonlPath);
check('file-size', buf.length === out.jsonlBytes, `${buf.length} vs ${out.jsonlBytes}`);

const oneEnd = PER;
let oneCut = 0;
let newlines = 0;
for (let i = 0; i < buf.length && newlines < oneEnd; i++) {
  if (buf[i] === 10) {
    newlines++;
    oneCut = i + 1;
  }
}
const oneBuf = buf.subarray(0, oneCut);

out.queries = {};

out.queries.grepUnique = time(() => countNeedle(buf, UNIQUE));
check('grep-unique', out.queries.grepUnique.result === 1, out.queries.grepUnique.result);

out.queries.grepType = time(() => countNeedle(buf, TYPE_HEAD));
check('grep-type', out.queries.grepType.result === typeCount, out.queries.grepType.result);

out.queries.grepOneTestUnique = time(() => countNeedle(oneBuf, UNIQUE));
out.queries.extractTypeLines = time(() => extractLines(buf, TYPE_HEAD, 1000).length);
check('extract-type', out.queries.extractTypeLines.result === typeCount, out.queries.extractTypeLines.result);

out.queries.regexErr = time(() => {
  const re = /ERR_[A-Z0-9_]{3,}/g;
  const text = buf.toString('utf8');
  let c = 0;
  while (re.exec(text)) c++;
  return c;
});
const expectErr = Object.values(errCodes).reduce((a, b) => a + b, 0);
check('regex-err', out.queries.regexErr.result === expectErr, `${out.queries.regexErr.result} vs ${expectErr}`);

out.queries.parseAll = time(() => parseAll(buf), 3);
check('parse-all', out.queries.parseAll.result === rows.length, out.queries.parseAll.result);

out.queries.parseOneTest = time(() => parseAll(oneBuf), 3);

const offsBuild = once('offsets', () => buildOffsets(buf));
const offs = offsBuild.value;
out.offsetBuildMs = offsBuild.ms;
out.offsetEntries = offs.length;
out.offsetBytes = offs.byteLength;
check('offsets', offs.length === rows.length, offs.length);

out.queries.getByOffset = time(() => readAt(buf, offs, uniqueId).msg.includes(UNIQUE));
check('offset-get', out.queries.getByOffset.result === true, out.queries.getByOffset.result);

out.queries.memFilterStep = time(() => {
  let n = 0;
  for (const r of rows) if (r.run === 40 && r.step === 12 && (r.k === 'error' || (r.k === 'net' && r.status >= 400))) n++;
  return n;
});

const bigPath = path.join(ROOT, 'corpus-x4.jsonl');
const bigBytes = once('write-x4', () => {
  const fd = fs.openSync(bigPath, 'w');
  for (let i = 0; i < 4; i++) fs.writeSync(fd, buf);
  fs.closeSync(fd);
  return buf.length * 4;
});
out.bigBytes = bigBytes.value;
out.bigWriteMs = bigBytes.ms;
const big = fs.readFileSync(bigPath);
out.queries.grepUniqueX4 = time(() => countNeedle(big, UNIQUE));
check('grep-x4', out.queries.grepUniqueX4.result === 4, out.queries.grepUniqueX4.result);
out.queries.parseAllX4 = time(() => parseAll(big), 2);
check('parse-x4', out.queries.parseAllX4.result === rows.length * 4, out.queries.parseAllX4.result);
fs.unlinkSync(bigPath);

function compress(name, fn) {
  const built = once(name, () => fn(buf));
  let backMs = null;
  let backLen = null;
  if (!built.error) {
    const t0 = process.hrtime.bigint();
    const back = name.startsWith('gzip')
      ? zlib.gunzipSync(built.value)
      : name.startsWith('brotli')
        ? zlib.brotliDecompressSync(built.value)
        : zlib.zstdDecompressSync(built.value);
    backMs = round(Number(process.hrtime.bigint() - t0) / 1e6);
    backLen = back.length;
    check(name + '-roundtrip', backLen === buf.length, backLen);
  }
  return {
    ms: built.ms,
    bytes: built.value ? built.value.length : null,
    ratio: built.value ? round(buf.length / built.value.length) : null,
    decompressMs: backMs,
    error: built.error ? built.error.split('\n')[0] : undefined,
  };
}

out.compression = {
  gzip: compress('gzip', (b) => zlib.gzipSync(b)),
  brotliQ4: compress('brotli', (b) =>
    zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }),
  ),
  zstd: compress('zstd', (b) => {
    if (typeof zlib.zstdCompressSync !== 'function') throw new Error('no zstdCompressSync');
    return zlib.zstdCompressSync(b);
  }),
};

const dbPath = path.join(ROOT, 'corpus.db');
try { fs.unlinkSync(dbPath); } catch {}
const dbBuild = once('sqlite', () => {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode=OFF');
  db.exec('PRAGMA synchronous=OFF');
  db.exec(`CREATE TABLE events (
    id INTEGER PRIMARY KEY,
    run INTEGER NOT NULL,
    step INTEGER NOT NULL,
    t INTEGER NOT NULL,
    k TEXT NOT NULL,
    lvl TEXT,
    status INTEGER,
    url TEXT,
    n1 INTEGER,
    n2 INTEGER,
    msg TEXT NOT NULL
  )`);
  db.exec('CREATE INDEX ix_run_step ON events(run, step)');
  db.exec('CREATE INDEX ix_k ON events(k)');
  db.exec(`CREATE TABLE codes (code TEXT NOT NULL, id INTEGER NOT NULL, PRIMARY KEY (code, id))`);
  const ins = db.prepare(
    'INSERT INTO events (id, run, step, t, k, lvl, status, url, n1, n2, msg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insCode = db.prepare('INSERT INTO codes (code, id) VALUES (?, ?)');
  db.exec('BEGIN');
  const codeRe = /ERR_[A-Z0-9_]+|CHK-\d{3}-[A-Z0-9-]+/g;
  for (const r of rows) {
    ins.run(r.id, r.run, r.step, r.t, r.k, r.lvl ?? null, r.status ?? null, r.url ?? null, r.n1 ?? null, r.n2 ?? null, r.msg);
    codeRe.lastIndex = 0;
    const seen = new Set();
    let m;
    while ((m = codeRe.exec(r.msg))) {
      if (!seen.has(m[0])) {
        seen.add(m[0]);
        insCode.run(m[0], r.id);
      }
    }
  }
  db.exec('COMMIT');
  db.exec(`CREATE VIRTUAL TABLE events_fts USING fts5(msg, content='events', content_rowid='id')`);
  db.exec(`INSERT INTO events_fts(events_fts) VALUES('rebuild')`);
  db.exec(`CREATE VIRTUAL TABLE events_tri USING fts5(msg, content='events', content_rowid='id', tokenize='trigram')`);
  db.exec(`INSERT INTO events_tri(events_tri) VALUES('rebuild')`);
  db.close();
  return fs.statSync(dbPath).size;
});
out.sqlite = { buildMs: dbBuild.ms, bytes: dbBuild.value, error: dbBuild.error ? dbBuild.error.split('\n')[0] : undefined, rssDelta: dbBuild.rssDelta };

if (!dbBuild.error) {
  const db = new DatabaseSync(dbPath);
  const qUnique = db.prepare(`SELECT id, run, step FROM events WHERE msg LIKE '%${UNIQUE}%' ORDER BY id LIMIT 1`);
  const qFts = db.prepare(`SELECT count(*) AS c FROM events_fts WHERE events_fts MATCH 'TypeError'`);
  const qTri = db.prepare(`SELECT rowid AS id FROM events_tri WHERE events_tri MATCH ? ORDER BY rowid LIMIT 5`);
  const qCode = db.prepare(`SELECT min(id) AS id FROM codes WHERE code = ?`);
  const qStep = db.prepare(
    `SELECT id, k, status, url FROM events WHERE run = ? AND step = ? AND (k = 'error' OR (k = 'net' AND status >= 400))`,
  );
  const qTop = db.prepare(
    `SELECT substr(msg, 1, 60) AS m, count(*) AS c FROM events WHERE k = 'error' GROUP BY m ORDER BY c DESC LIMIT 5`,
  );
  let regexpOk = true;
  try {
    db.function('regexp', (re, s) => (s != null && new RegExp(re).test(String(s)) ? 1 : 0));
  } catch (e) {
    regexpOk = false;
    out.sqlite.regexpRegister = String(e.message || e);
  }
  out.queries.sqlLikeUnique = time(() => qUnique.get());
  check('sql-like', out.queries.sqlLikeUnique.result && out.queries.sqlLikeUnique.result.id === uniqueId, JSON.stringify(out.queries.sqlLikeUnique.result));
  out.queries.sqlFtsType = time(() => qFts.get());
  check('sql-fts', out.queries.sqlFtsType.result && out.queries.sqlFtsType.result.c === typeCount, JSON.stringify(out.queries.sqlFtsType.result));
  out.queries.sqlTrigram = time(() => qTri.all(UNIQUE));
  const triIds = (out.queries.sqlTrigram.result || []).map((r) => r.id);
  check('sql-tri', triIds.includes(uniqueId), JSON.stringify(triIds));
  out.queries.sqlCode = time(() => qCode.get(UNIQUE));
  check('sql-code', out.queries.sqlCode.result && out.queries.sqlCode.result.id === uniqueId, JSON.stringify(out.queries.sqlCode.result));
  out.queries.sqlStep = time(() => qStep.all(40, 12).length);
  check('sql-step', out.queries.sqlStep.result === 5, out.queries.sqlStep.result);
  out.queries.sqlTop = time(() => qTop.all());
  if (regexpOk) {
    const qRe = db.prepare(`SELECT count(*) AS c FROM events WHERE regexp('ERR_[A-Z0-9_]{3,}', msg)`);
    out.queries.sqlRegexp = time(() => qRe.get());
    check('sql-re', out.queries.sqlRegexp.result && out.queries.sqlRegexp.result.c === expectErr, JSON.stringify(out.queries.sqlRegexp.result));
  }
  const page = db.prepare('PRAGMA page_count').get();
  const pageSize = db.prepare('PRAGMA page_size').get();
  out.sqlite.pageCount = page.page_count;
  out.sqlite.pageSize = pageSize.page_size;
  db.close();

  const ftsOnly = path.join(ROOT, 'corpus-fts.db');
  try { fs.unlinkSync(ftsOnly); } catch {}
  const slim = once('sqlite-slim', () => {
    const src = new DatabaseSync(dbPath);
    const dst = new DatabaseSync(ftsOnly);
    dst.exec('PRAGMA journal_mode=OFF');
    const rows2 = src.prepare('SELECT id, run, step, k, lvl, status, url, msg FROM events').all();
    dst.exec(`CREATE TABLE events (
      id INTEGER PRIMARY KEY, run INTEGER, step INTEGER, k TEXT, lvl TEXT, status INTEGER, url TEXT, msg TEXT
    )`);
    dst.exec('CREATE INDEX ix_run_step ON events(run, step)');
    const ins = dst.prepare('INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    dst.exec('BEGIN');
    for (const r of rows2) ins.run(r.id, r.run, r.step, r.k, r.lvl, r.status, r.url, r.msg);
    dst.exec('COMMIT');
    dst.exec(`CREATE VIRTUAL TABLE events_fts USING fts5(msg, content='events', content_rowid='id', detail='none')`);
    dst.exec(`INSERT INTO events_fts(events_fts) VALUES('rebuild')`);
    dst.close();
    src.close();
    return fs.statSync(ftsOnly).size;
  });
  out.sqlite.slimBytes = slim.value;
  out.sqlite.slimBuildMs = slim.ms;
  out.sqlite.slimError = slim.error ? slim.error.split('\n')[0] : undefined;
}

const answers = {};
const typeRows = rows.filter((r) => r.k === 'error' && r.msg.startsWith(TYPE_HEAD));
const rawType = typeRows.map((r) => lineOf(r)).join('\n');
const folded = `${TYPE_HEAD}\n${foldStack(STACK).split('\n')[1]}\n× ${typeRows.length}, first id ${typeRows[0].id} run ${typeRows[0].run} step ${typeRows[0].step}, last id ${typeRows[typeRows.length - 1].id}`;
const page20 = typeRows.slice(0, 20).map((r) => {
  const head = r.msg.split('\n')[0].slice(0, 160);
  return `e${r.id} run ${r.run} step ${r.step} ${head}`;
}).join('\n');
const summary = [
  `FAIL shop > pays by card  run 40`,
  `step 12  e${typeRows.find((r) => r.run === 40).id}  click the "Pay" Button: ${TYPE_HEAD}`,
  `first sign: ${UNIQUE} at step 9 (e${uniqueId}), before the failure`,
  `same error × ${typeRows.length} across ${new Set(typeRows.map((r) => r.run)).size} runs`,
  `more: log.get e${uniqueId} | log.find text TypeError`,
].join('\n');
const beatRows = rows.filter((r) => r.run === 0 && r.msg === 'webpack-hmr heartbeat 200');
const beatRaw = beatRows.map((r) => lineOf(r)).join('\n');
const beatFold = `e${beatRows[0].id} to e${beatRows[beatRows.length - 1].id}: ${beatRows.length} × webpack-hmr heartbeat 200`;
const stepRows = rows.filter((r) => r.run === 40 && (r.step === 11 || r.step === 12));
const stepRaw = stepRows.map((r) => lineOf(r)).join('\n');
const stepDiff = [
  'run 40 step 12 vs step 11',
  '+ net POST /api/checkout 500 (was 200 at step 11)',
  `+ error ${TYPE_HEAD}`,
  '    at checkout (https://shop.example/static/app.js:120:18)',
  `console folded: ${rows.filter((r) => r.run === 40 && r.step === 12 && r.msg === 'webpack-hmr heartbeat 200').length} × heartbeat`,
].join('\n');
function pack(label, text) {
  const c = chars(text);
  return { label, chars: c, lines: text.split('\n').length, tokensEstCharsDiv4: Math.ceil(c / 4) };
}
answers.rawTypeErrors = pack('raw TypeError lines', rawType);
answers.foldedType = pack('folded TypeError', folded);
answers.page20clipped = pack('page of 20 clipped to 160', page20);
answers.summary = pack('six-line summary', summary);
answers.heartbeatRawOneRun = pack('heartbeat raw, one run', beatRaw);
answers.heartbeatFolded = pack('heartbeat folded', beatFold);
answers.stepDump = pack('all events of steps 11 and 12', stepRaw);
answers.stepDiff = pack('diff of steps 11 and 12', stepDiff);
out.answers = answers;

async function searchLibs() {
  const libs = {};
  const window = rows.filter((r) => r.id >= 20001 && r.id <= 40000);
  try {
    const href = pathToFileURL(path.join(ROOT, 'node_modules/minisearch/dist/es/index.js')).href;
    const MiniSearch = (await import(href)).default;
    const built = once('minisearch', () => {
      const ms = new MiniSearch({ fields: ['msg'], storeFields: [], idField: 'id' });
      ms.addAll(rows);
      return ms;
    });
    libs.minisearch = { version: '7.1.2', license: 'MIT', buildMs: built.ms, rssDelta: built.rssDelta, error: built.error };
    if (built.value) {
      const ms = built.value;
      const a = time(() => ms.search('TypeError', { fuzzy: false, prefix: false }).length);
      const b = time(() => ms.search(UNIQUE, { fuzzy: false, prefix: false, combineWith: 'AND' }));
      libs.minisearch.typeHits = a.result;
      libs.minisearch.typeMs = a.medianMs;
      const ids = (b.result || []).map((h) => h.id);
      libs.minisearch.uniqueHits = ids.slice(0, 8);
      libs.minisearch.uniqueFound = ids.includes(uniqueId);
      libs.minisearch.uniqueMs = b.medianMs;
      const exported = JSON.stringify(ms.toJSON());
      libs.minisearch.exportBytes = Buffer.byteLength(exported);
      check('minisearch-type', a.result > 0, a.result);
    }
  } catch (e) {
    libs.minisearch = { error: String(e.stack || e) };
  }

  try {
    const FlexSearch = require('flexsearch');
    const Index = FlexSearch.Index || FlexSearch;
    const built = once('flexsearch', () => {
      const index = new Index({ tokenize: 'forward' });
      for (const r of rows) index.add(r.id, r.msg);
      return index;
    });
    libs.flexsearch = { version: '0.7.43', license: 'Apache-2.0', buildMs: built.ms, rssDelta: built.rssDelta, error: built.error ? String(built.error).split('\n')[0] : undefined };
    if (built.value) {
      const index = built.value;
      const a = time(() => index.search('TypeError', { limit: 10000 }));
      const hits = Array.isArray(a.result) ? a.result : [];
      libs.flexsearch.typeHits = hits.length;
      libs.flexsearch.typeMs = a.medianMs;
      libs.flexsearch.typeFoundUniqueRow = hits.includes(typeRows[0].id);
      const b = time(() => index.search(UNIQUE, { limit: 20 }));
      const ids = Array.isArray(b.result) ? b.result : [];
      libs.flexsearch.uniqueHits = ids.slice(0, 8);
      libs.flexsearch.uniqueFound = ids.includes(uniqueId);
      libs.flexsearch.uniqueMs = b.medianMs;
    }
  } catch (e) {
    libs.flexsearch = { error: String(e.stack || e).split('\n')[0] };
  }

  try {
    const lunr = require('lunr');
    const built = once('lunr-20k', () =>
      lunr(function () {
        this.ref('id');
        this.field('msg');
        for (const r of window) this.add({ id: String(r.id), msg: r.msg });
      }),
    );
    libs.lunr = {
      version: '2.3.9',
      license: 'MIT',
      scope: 'ids 20001-40000 only (20,000 docs). Full 60,000 not indexed, to stay inside the memory budget.',
      buildMs: built.ms,
      rssDelta: built.rssDelta,
      error: built.error ? String(built.error).split('\n')[0] : undefined,
    };
    if (built.value) {
      const idx = built.value;
      const a = time(() => idx.search('TypeError').length);
      libs.lunr.typeHits = a.result;
      libs.lunr.typeMs = a.medianMs;
      const b = time(() => idx.search('CHK').map((h) => Number(h.ref)));
      libs.lunr.chkHits = (b.result || []).slice(0, 8);
      libs.lunr.uniqueFound = (b.result || []).includes(uniqueId);
      libs.lunr.chkMs = b.medianMs;
    }
  } catch (e) {
    libs.lunr = { error: String(e.stack || e).split('\n')[0] };
  }

  try {
    const href = pathToFileURL(path.join(ROOT, 'node_modules/fuse.js/dist/fuse.mjs')).href;
    const Fuse = (await import(href)).default;
    const docs = window.map((r) => ({ id: r.id, msg: r.msg }));
    const built = once('fuse-20k', () => new Fuse(docs, { keys: ['msg'], threshold: 0.3, ignoreLocation: true, includeScore: true }));
    libs.fuse = {
      version: '7.1.0',
      license: 'Apache-2.0',
      scope: 'ids 20001-40000 (20,000 docs), threshold 0.3, ignoreLocation true',
      buildMs: built.ms,
      rssDelta: built.rssDelta,
      error: built.error ? String(built.error).split('\n')[0] : undefined,
    };
    if (built.value) {
      const fuse = built.value;
      const a = time(() => fuse.search('TypeError').slice(0, 50), 3);
      libs.fuse.typeReturned = a.result.length;
      libs.fuse.typeMs = a.medianMs;
      libs.fuse.typeTopId = a.result[0] && a.result[0].item.id;
      const b = time(() => fuse.search(UNIQUE).slice(0, 5), 3);
      libs.fuse.uniqueMs = b.medianMs;
      libs.fuse.uniqueTop = (b.result || []).map((h) => ({ id: h.item.id, score: h.score }));
      libs.fuse.uniqueFound = (b.result || []).some((h) => h.item.id === uniqueId);
    }
  } catch (e) {
    libs.fuse = { error: String(e.stack || e).split('\n')[0] };
  }

  try {
    const initSqlJs = require('sql.js');
    const wasmDir = path.dirname(require.resolve('sql.js'));
    const SQL = await initSqlJs({ locateFile: (f) => path.join(wasmDir, f) });
    const slimPath = path.join(ROOT, 'corpus-fts.db');
    const file = fs.readFileSync(slimPath);
    const built = once('sqljs-open', () => new SQL.Database(file));
    libs.sqljs = { version: '1.13.0', license: 'MIT', openMs: built.ms, rssDelta: built.rssDelta, fileBytes: file.length };
    if (built.error) libs.sqljs.error = String(built.error).split('\n')[0];
    if (built.value) {
      const sdb = built.value;
      const run = (sql) => {
        const t0 = process.hrtime.bigint();
        const res = sdb.exec(sql);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        return { ms: round(ms), res };
      };
      const a = run(`SELECT count(*) FROM events_fts WHERE events_fts MATCH 'TypeError'`);
      libs.sqljs.ftsType = a;
      const b = run(`SELECT id, k, status, url FROM events WHERE run = 40 AND step = 12 AND (k = 'error' OR (k = 'net' AND status >= 400))`);
      libs.sqljs.stepRows = b.res[0] ? b.res[0].values.length : 0;
      libs.sqljs.stepMs = b.ms;
      sdb.close();
    }
  } catch (e) {
    libs.sqljs = { error: String(e.stack || e).split('\n')[0] };
  }

  return libs;
}

const libs = await searchLibs();
out.libs = libs;
out.errors = errors;
out.finishedAt = new Date().toISOString();

const resultPath = path.join(ROOT, 'results.json');
fs.writeFileSync(resultPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ events: out.events, jsonlBytes: out.jsonlBytes, errors: errors.length, queries: Object.fromEntries(Object.entries(out.queries).map(([k, v]) => [k, v.medianMs ?? v.error])), sqlite: out.sqlite, compression: out.compression, answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, v.chars])) }, null, 2));
console.log('wrote', resultPath);
