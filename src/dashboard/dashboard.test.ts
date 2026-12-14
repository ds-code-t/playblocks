import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildIndex, recordsSignature, staticServer, updateIndex } from './index.ts';

test('index is built from records and can be rebuilt', async (t) => {
  const base = tempDir(t, 'pb-idx-');
  const results = join(base, 'results');
  writeLaunch(results, '20261201-100000-aaaa', Date.UTC(2026, 11, 1, 10), [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1'], tag: '@smoke' },
    {
      title: 'refund',
      status: 'failed',
      error: ['entity', 'case CASE-7 missing'],
      entity: ['case', 'CASE-7'],
    },
  ]);
  const file = join(base, 'index.db');
  const s = await buildIndex(results, file);
  assert.deepEqual([s.launches, s.runs, s.entities, s.errors], [1, 2, 2, 1]);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  const rows = db
    .prepare("SELECT r.title FROM runs r WHERE r.id IN (SELECT run FROM entities WHERE kind = 'case')")
    .all();
  assert.deepEqual(
    rows.map((r) => (r as { title: string }).title),
    ['refund'],
  );
  assert.equal((db.prepare('SELECT count(*) AS n FROM calls').get() as { n: number }).n, 2);
  assert.equal((db.prepare('SELECT tag FROM tags').get() as { tag: string }).tag, '@smoke');
  db.close();
  const before = recordsSignature(results);
  writeLaunch(results, '20261201-110000-bbbb', Date.UTC(2026, 11, 1, 11), [
    { title: 'login', status: 'passed' },
  ]);
  assert.notEqual(recordsSignature(results), before);
  assert.equal((await buildIndex(results, file)).runs, 3);
});

test('the index stores record paths with / even for older records written on Windows', async (t) => {
  const results = tempDir(t, 'pb-idx-');
  const launch = '20261201-090000-0bbb';
  writeLaunch(results, launch, Date.UTC(2026, 11, 1, 9), [
    { title: 'checkout', status: 'failed', error: ['universal', 'boom'] },
  ]);
  const [dir] = readdirSync(join(results, launch)).filter((n) => n !== 'launch.json');
  const file = join(results, launch, dir, 'record.json');
  const win = (s: string) => s.replaceAll('/', String.fromCharCode(92));
  const rec = JSON.parse(readFileSync(file, 'utf8'));
  rec.test.file = win('tests/e2e/shop.spec.ts');
  rec.errors[0].loc = win('tests/e2e/shop.spec.ts:7');
  rec.trace = win('../../trace.zip');
  writeFileSync(file, JSON.stringify(rec));
  const db = join(results, 'index.db');
  await buildIndex(results, db);
  const { DatabaseSync } = await import('node:sqlite');
  const q = new DatabaseSync(db);
  assert.deepEqual(
    { ...q.prepare('SELECT file, trace FROM runs').get() },
    {
      file: 'tests/e2e/shop.spec.ts',
      trace: '../../trace.zip',
    },
  );
  assert.equal(
    (q.prepare('SELECT loc FROM errors').get() as { loc: string }).loc,
    'tests/e2e/shop.spec.ts:7',
  );
  q.close();
});

test('updateIndex re-indexes only changed launches and drops removed ones', async (t) => {
  const base = tempDir(t, 'pb-idx-');
  const results = join(base, 'results');
  const t0 = Date.UTC(2026, 11, 1, 10);
  writeLaunch(results, '20261201-100000-aaaa', t0, [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1', 'write'] },
  ]);
  const file = join(base, 'index.db');
  assert.equal((await updateIndex(results, file)).changed, 1, 'no index yet: full build');
  assert.equal((await updateIndex(results, file)).changed, 0, 'nothing new');
  writeLaunch(results, '20261201-110000-bbbb', t0 + 3_600_000, [{ title: 'refund', status: 'failed' }]);
  const added = await updateIndex(results, file);
  assert.deepEqual([added.changed, added.launches, added.runs], [1, 2, 2]);
  rmSync(join(results, '20261201-100000-aaaa'), { recursive: true });
  const removed = await updateIndex(results, file);
  assert.deepEqual([removed.changed, removed.launches, removed.runs], [1, 1, 1]);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  assert.deepEqual(
    db
      .prepare('SELECT sid, line, hash FROM steps ORDER BY idx')
      .all()
      .map((r) => ({ ...r })),
    [
      { sid: 'shop.spec.ts:4:0pen0pen0pen', line: 4, hash: '0pen0pen0pen' },
      { sid: 'shop.spec.ts:5:pay0pay0pay0', line: 5, hash: 'pay0pay0pay0' },
    ],
  );
  assert.deepEqual(
    { ...db.prepare('SELECT name, file FROM attachments').get() },
    {
      name: 'screenshot',
      file: 'attachments/0-shot.png',
    },
  );
  assert.equal(
    (db.prepare('SELECT commit_sha FROM runs').get() as { commit_sha: string }).commit_sha,
    'abc1234def',
  );
  db.close();
  // An index from an older schema is rebuilt, not patched.
  const old = new DatabaseSync(file);
  old.exec("UPDATE meta SET v = '1' WHERE k = 'schema'");
  old.close();
  assert.equal((await updateIndex(results, file)).changed, 1);
});

test('the static server serves nested files and the index', async (t) => {
  const root = tempDir(t, 'pb-static-');
  mkdirSync(join(root, 'vendor'));
  writeFileSync(join(root, 'index.html'), 'home');
  writeFileSync(join(root, 'vendor', 'lit.js'), 'lit');
  const s = staticServer(root);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => s.close());
  const base = `http://127.0.0.1:${(s.address() as { port: number }).port}`;
  assert.equal(await (await fetch(`${base}/`)).text(), 'home');
  assert.equal(await (await fetch(`${base}/vendor/lit.js`)).text(), 'lit');
  assert.equal((await fetch(`${base}/..%2F..%2Fetc%2Fpasswd`)).status, 404);
});

test('dashboard build with no runs yet: one fixed folder in .playblocks, its page path given', async (t) => {
  const { buildOp, DASHBOARD_DIR } = await import('./ops.ts');
  const cwd = tempDir(t, 'pb-dash-');
  const err = process.stderr.write;
  let said = '';
  process.stderr.write = ((s: string) => {
    said += s;
    return true;
  }) as typeof process.stderr.write;
  let r: { out: string; page: string; runs: number };
  try {
    r = (await buildOp.run({ out: DASHBOARD_DIR }, { cwd } as never)) as typeof r;
  } finally {
    process.stderr.write = err;
  }
  assert.equal(r.out, join('.playblocks', 'dashboard'));
  assert.equal(r.runs, 0);
  assert.equal(r.page, join(cwd, '.playblocks', 'dashboard', 'index.html'));
  assert.ok(readdirSync(join(cwd, '.playblocks', 'dashboard')).includes('index.html'));
  assert.match(said, /PlayBlocks dashboard: .*index\.html \(no runs yet\)/);
  assert.match(readFileSync(join(import.meta.dirname, 'site', 'app.js'), 'utf8'), /No runs yet/);
});

test('an index of an older schema is rebuilt whole, with the new tables (SCHEMA_VERSION)', async (t) => {
  const { SCHEMA_VERSION } = await import('./indexer.ts');
  const dir = tempDir(t, 'pb-schema-');
  const results = join(dir, 'results');
  writeLaunch(
    results,
    'L1',
    Date.now(),
    [{ title: 'a', status: 'passed', appVersion: ['Portal', '1.2'] }],
    'abc',
    {
      node: '24.1.0',
      playwright: '1.56.1',
    },
  );
  const file = join(dir, 'index.db');
  await buildIndex(results, file);
  const { DatabaseSync } = await import('node:sqlite');
  // Make it look like an index from before the versions (schema 3, no appversions table).
  const old = new DatabaseSync(file);
  old.exec("UPDATE meta SET v = '3' WHERE k = 'schema'; DROP TABLE appversions;");
  old.close();
  await updateIndex(results, file);
  const db = new DatabaseSync(file, { readOnly: true });
  t.after(() => db.close());
  assert.equal(
    (db.prepare("SELECT v FROM meta WHERE k = 'schema'").get() as { v: string }).v,
    SCHEMA_VERSION,
  );
  assert.deepEqual(
    db
      .prepare('SELECT app, version FROM appversions')
      .all()
      .map((r) => ({ ...r })),
    [{ app: 'Portal', version: '1.2' }],
  );
  assert.equal(
    (db.prepare('SELECT playwright_v FROM launches').get() as { playwright_v: string }).playwright_v,
    '1.56.1',
  );
  const names = (which: { prepare(sql: string): { all(): unknown[] } }) =>
    which
      .prepare('PRAGMA table_info(runs)')
      .all()
      .map((c) => (c as { name: string }).name);
  const fresh = join(dir, 'fresh.db');
  await buildIndex(results, fresh);
  const db2 = new DatabaseSync(fresh, { readOnly: true });
  t.after(() => db2.close());
  assert.deepEqual(names(db), names(db2));
  assert.ok(names(db).includes('script'));
  const script = (db.prepare('SELECT script FROM runs LIMIT 1').get() as { script: string }).script;
  assert.match(script, /^[0-9a-f]{12}$/);
  assert.equal(script, (db2.prepare('SELECT script FROM runs LIMIT 1').get() as { script: string }).script);
});

test('counter, score and state columns are derived from the record and survive a rebuild (schema 7)', async (t) => {
  const dir = tempDir(t, 'pb-cols-');
  const results = join(dir, 'results');
  writeLaunch(results, 'L1', Date.now(), [
    {
      title: 'a',
      status: 'passed',
      events: [
        { type: 'state', phase: 'start', clean: true },
        {
          type: 'phrase',
          phrase: 'click the "Add" Button',
          status: 'passed',
          ms: 5,
          counters: { nodes: 4, listeners: 1, heapBytes: 2048, flag: 'nodes+listeners' },
        },
        { type: 'phrase', phrase: 'ensure the "Cart" Text is visible', status: 'passed', ms: 3 },
        { type: 'audit', status: 'done', part: 'checkout', scores: { performance: 91, accessibility: 100 } },
        { type: 'state', phase: 'end', added: ['local:http://127.0.0.1 cart'], removed: [], changed: [] },
      ],
    },
  ]);
  const file = join(dir, 'index.db');
  await buildIndex(results, file);
  const { DatabaseSync } = await import('node:sqlite');
  const read = (f: string) => {
    const db = new DatabaseSync(f, { readOnly: true });
    t.after(() => db.close());
    const rows = (sql: string) =>
      db
        .prepare(sql)
        .all()
        .map((r) => ({ ...r }));
    return {
      counters: rows('SELECT idx, nodes, listeners, heap, flag FROM counters'),
      scores: rows('SELECT part, category, score FROM scores ORDER BY category'),
      states: rows('SELECT phase, item FROM states'),
    };
  };
  const first = read(file);
  assert.deepEqual(first.counters, [{ idx: 0, nodes: 4, listeners: 1, heap: 2048, flag: 'nodes+listeners' }]);
  assert.deepEqual(first.scores, [
    { part: 'checkout', category: 'accessibility', score: 100 },
    { part: 'checkout', category: 'performance', score: 91 },
  ]);
  assert.deepEqual(first.states, [{ phase: 'end', item: '+local:http://127.0.0.1 cart' }]);
  const again = join(dir, 'again.db');
  await buildIndex(results, again);
  assert.deepEqual(read(again), first);
});
