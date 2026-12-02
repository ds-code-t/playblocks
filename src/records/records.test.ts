import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import {
  classifyError,
  type LaunchRecord,
  newLaunchId,
  PlayBlocksReporter,
  posixLaunch,
  posixRecord,
  type RunRecord,
  recordEvent,
  slug,
  toPosix,
  zip,
} from './index.ts';

test('error scopes', () => {
  assert.equal(classifyError('page.goto: net::ERR_CONNECTION_REFUSED at http://x', []), 'environmental');
  assert.equal(classifyError('Request failed with 503', []), 'environmental');
  assert.equal(classifyError('case CASE-77 not found', ['CASE-77']), 'entity');
  assert.equal(classifyError('expected 1 to be 2', ['CASE-77']), 'universal');
});

test('ids and slugs', () => {
  assert.match(newLaunchId(new Date(2026, 11, 1, 9, 5, 7)), /^20261201-090507-[0-9a-f]{4}$/);
  assert.equal(slug('Check out: the "Pay" button!'), 'check-out-the-pay-button');
});

test('events outside a test are a no-op', () => {
  assert.equal(recordEvent({ type: 'log', msg: 'x' }), false);
});

test('zip round trip', () => {
  const files = [
    { name: 'a/record.json', data: Buffer.from('{"ok":true}') },
    { name: 'b.txt', data: Buffer.from('hello '.repeat(100)) },
  ];
  const buf = zip(files);
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  // Read local entries back.
  let off = 0;
  for (const f of files) {
    assert.equal(buf.readUInt32LE(off), 0x04034b50);
    const csize = buf.readUInt32LE(off + 18);
    const nlen = buf.readUInt16LE(off + 26);
    assert.equal(buf.subarray(off + 30, off + 30 + nlen).toString(), f.name);
    const data = inflateRawSync(buf.subarray(off + 30 + nlen, off + 30 + nlen + csize));
    assert.deepEqual(data, f.data);
    off += 30 + nlen + csize;
  }
});

test('relative record paths use / and absolute paths are kept', () => {
  // `win` writes a path the way older Windows records stored it.
  const win = (s: string) => s.replaceAll('/', String.fromCharCode(92));
  assert.equal(toPosix(win('tests/sub/a.spec.ts:3')), 'tests/sub/a.spec.ts:3');
  assert.equal(toPosix('tests/sub/a.spec.ts'), 'tests/sub/a.spec.ts');
  const old = {
    v: 1,
    id: 'L1/checkout-abc-r0',
    launch: 'L1',
    test: {
      id: 't',
      title: win('a/b'),
      titlePath: ['chromium', win('tests/sub/a.spec.ts'), win('group/x'), win('a/b')],
      file: win('tests/sub/a.spec.ts'),
      line: 3,
      project: 'chromium',
    },
    errors: [
      { msg: win('C:/x boom'), scope: 'universal', loc: win('tests/sub/a.spec.ts:7') },
      { msg: 'm', scope: 'entity' },
    ],
    trace: win('../../../test-results/a/trace.zip'),
    attachments: [
      { name: 'shot', file: win('attachments/0-a.png'), type: 'image/png' },
      { name: 'n', type: 'text/plain' },
    ],
  } as unknown as RunRecord;
  const r = posixRecord(old);
  assert.equal(r.test.file, 'tests/sub/a.spec.ts');
  // Only the spec file entry of the title path is a path; titles keep their backslashes.
  assert.deepEqual(r.test.titlePath, ['chromium', 'tests/sub/a.spec.ts', win('group/x'), win('a/b')]);
  assert.equal(r.test.title, win('a/b'));
  assert.equal(r.errors[0].loc, 'tests/sub/a.spec.ts:7');
  assert.equal(r.errors[0].msg, win('C:/x boom'), 'messages are not paths');
  assert.equal(r.errors[1].loc, undefined);
  assert.equal(r.trace, '../../../test-results/a/trace.zip');
  assert.deepEqual(
    r.attachments.map((a) => a.file),
    ['attachments/0-a.png', undefined],
  );
  assert.equal(old.test.file, win('tests/sub/a.spec.ts'), 'the input is not changed');
  assert.deepEqual(posixRecord(r), r, 'idempotent');
  // Without a project the spec file is the first title path entry.
  const noProject = posixRecord({
    ...old,
    test: { ...old.test, project: '', titlePath: [win('x/a.spec.ts'), win('a/b')] },
  });
  assert.deepEqual(noProject.test.titlePath, ['x/a.spec.ts', win('a/b')]);

  const launch = {
    v: 1,
    id: 'L1',
    rootDir: win('C:/work/shop'),
    cwd: win('C:/work/shop'),
    git: { commit: 'c', branch: 'main', dirty: false, root: 'C:/work/shop' },
    config: { workers: 1, projects: [{ name: 'chromium', testDir: win('tests/e2e'), use: {} }] },
  } as unknown as LaunchRecord;
  const l = posixLaunch(launch);
  assert.deepEqual((l.config.projects as { testDir: string }[])[0].testDir, 'tests/e2e');
  assert.equal(l.rootDir, win('C:/work/shop'), 'absolute paths are real paths and stay as stored');
  assert.equal(l.cwd, win('C:/work/shop'));
  assert.equal(l.git?.root, 'C:/work/shop');
});

test('the reporter writes relative paths with / on every OS', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pb-rep-'));
  const prev = process.env.PLAYBLOCKS_RESULTS_DIR;
  delete process.env.PLAYBLOCKS_RESULTS_DIR;
  try {
    const specRel = join('tests', 'sub', 'shop.spec.ts'); // OS separators, as Playwright gives them
    const spec = join(root, specRel);
    mkdirSync(dirname(spec), { recursive: true });
    writeFileSync(spec, "test('checkout', () => {});\n");
    const tc = {
      id: 'abcdef123456',
      title: 'checkout',
      titlePath: () => ['', 'chromium', specRel, 'checkout'],
      location: { file: spec, line: 1, column: 1 },
      parent: { project: () => ({ name: 'chromium', outputDir: join(root, 'test-results') }) },
      outcome: () => 'unexpected',
      expectedStatus: 'passed',
      tags: [],
    };
    const result = {
      status: 'failed',
      retry: 0,
      errors: [{ message: 'boom', location: { file: spec, line: 7, column: 3 } }],
      attachments: [
        {
          name: 'trace',
          path: join(root, 'test-results', 'shop-checkout', 'trace.zip'),
          contentType: 'application/zip',
        },
      ],
      startTime: new Date(),
      duration: 5,
    };
    const config = {
      version: '1.0.0',
      workers: 1,
      projects: [{ name: 'chromium', testDir: join(root, 'tests'), timeout: 1000, retries: 0, use: {} }],
    };
    const rep = new PlayBlocksReporter({ rootDir: root, outputDir: join(root, 'out') });
    type R = Parameters<PlayBlocksReporter['onTestEnd']>;
    rep.onBegin(config as never, { allTests: () => [tc] } as never);
    rep.onTestBegin(tc as unknown as R[0], result as unknown as R[1]);
    rep.onTestEnd(tc as unknown as R[0], result as unknown as R[1]);
    await rep.onEnd({ status: 'failed' } as never);

    const [launchId] = readdirSync(join(root, 'out'));
    const launch = JSON.parse(readFileSync(join(root, 'out', launchId, 'launch.json'), 'utf8'));
    assert.equal(launch.config.projects[0].testDir, 'tests');
    assert.equal(launch.rootDir, root, 'absolute paths stay native');
    const recDir = readdirSync(join(root, 'out', launchId)).find((n) => n.startsWith('checkout-'))!;
    const raw = readFileSync(join(root, 'out', launchId, recDir, 'record.json'), 'utf8');
    const rec = JSON.parse(raw);
    assert.equal(rec.test.file, 'tests/sub/shop.spec.ts');
    assert.deepEqual(rec.test.titlePath, ['chromium', 'tests/sub/shop.spec.ts', 'checkout']);
    assert.equal(rec.errors[0].loc, 'tests/sub/shop.spec.ts:7');
    assert.equal(rec.trace, '../../../test-results/shop-checkout/trace.zip');
    assert.ok(!raw.includes('\\'), 'no backslash anywhere in the record');
  } finally {
    if (prev === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = prev;
    rmSync(root, { recursive: true, force: true });
  }
});
