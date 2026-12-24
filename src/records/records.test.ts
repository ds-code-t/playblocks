import assert from 'node:assert/strict';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { classifyError, newLaunchId, PlayBlocksReporter, recordEvent, slug, zip } from './index.ts';
import { type BlobRow, maskBlob } from './blob.ts';
import { eventsFile } from './events.ts';
import { ToldSecrets, toldOf } from './told.ts';
import { openZip, unzipEntries } from './zip.ts';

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

test('files of a zip are changed, and the others stay as they are packed, whoever packed them', () => {
  const was = zip([
    { name: 'a.txt', data: Buffer.from('a '.repeat(500)) },
    { name: 'b/é.txt', data: Buffer.from('b') },
    { name: 'c.txt', data: Buffer.alloc(0) },
  ]);
  // As a zip written in one go has it: a file's sizes stand behind it, and in the list alone.
  const streamed = Buffer.from(was);
  streamed.writeUInt16LE(0x0808, 6);
  streamed.fill(0, 14, 26);
  const { files, withChanged } = openZip(streamed)!;
  assert.deepEqual(
    files.map((f) => [f.name, f.data().length]),
    [
      ['a.txt', 1000],
      ['b/é.txt', 1],
      ['c.txt', 0],
    ],
  );
  assert.equal(new Set(files.map((f) => f.is)).size, 3);
  const now = withChanged(new Map([['b/é.txt', Buffer.from('changed')]]));
  const read = unzipEntries(now, () => true);
  assert.deepEqual([...read.values()].map(String), ['a '.repeat(500), 'changed', '']);
  assert.deepEqual(now.subarray(0, 60), was.subarray(0, 60), 'the first file stands there as it did');
  assert.equal(openZip(Buffer.from('no zip')), undefined);
});

test('a blob report is masked in its place, whatever else its zip holds, or is said to be one nobody can read', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-blob-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'report.zip');
  const picture = { name: 'resources/a.png', data: Buffer.from([137, 80, 78, 71, 0, 10, 13]) };
  // What takes more room than what is left once it is masked: the zip ends sooner.
  const noise = Array.from({ length: 400 }, (_, i) => (i * 7919).toString(36)).join('');
  const rows = [
    { method: 'onConfigure', params: { config: { rootDir: '/pin' } } },
    { method: 'onStepBegin', params: { testId: 'pin', step: { title: `type pin ${noise} \u00e9` } } },
    { method: 'onEnd', params: { result: { status: 'passed' } } },
  ];
  const written = (all: object[]) => Buffer.from(all.map((r) => `${JSON.stringify(r)}\n`).join(''));
  const report = { name: 'report.jsonl', data: written(rows) };
  const mask = ({ params }: BlobRow) => {
    params!.step!.title = params!.step!.title.replace(`pin ${noise}`, '******');
  };
  writeFileSync(file, zip([picture, report]));
  assert.equal(maskBlob(file, mask), true);
  const now = unzipEntries(readFileSync(file), () => true);
  assert.deepEqual(now.get(picture.name), picture.data);
  assert.equal(
    now.get(report.name)!.toString(),
    report.data.toString().replace(`type pin ${noise}`, 'type ******'),
  );
  assert.ok(
    readFileSync(file).length < zip([picture, report]).length,
    'nothing of what it held stands behind it',
  );
  // One with nothing to mask is as it was, to the byte.
  const had = readFileSync(file);
  assert.equal(
    maskBlob(file, () => {}),
    true,
  );
  assert.deepEqual(readFileSync(file), had);
  for (const other of [zip([report, picture]), zip([]), Buffer.from('no zip'), Buffer.alloc(0)]) {
    writeFileSync(file, other);
    assert.equal(maskBlob(file, mask), false);
    assert.deepEqual(readFileSync(file), other);
  }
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
      reporter: [],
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

test('a test has its record, and the report of a shard no secret, where Playwright tells no notes of a result', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pb-less-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const key = 'Kv7-less-qZ9x';
  const outputDir = join(root, 'test-results');
  const spec = join(root, 'a.spec.ts');
  writeFileSync(spec, "test('a', () => {});\n");
  const tc = {
    id: 'abcdef123456',
    title: 'a',
    titlePath: () => ['', '', 'a.spec.ts', 'a'],
    location: { file: spec, line: 1, column: 1 },
    parent: { project: () => ({ name: '', outputDir }) },
    outcome: () => 'expected',
    expectedStatus: 'passed',
    annotations: ['about', 'skip'].map((type) => ({ type, description: `for ${key}` })),
    tags: [],
  };
  const text = (body: string) => ({ name: 'note', contentType: 'text/plain', body: Buffer.from(body) });
  // No annotations of its own.
  const result = {
    status: 'passed',
    retry: 0,
    steps: [],
    errors: [],
    stdout: [],
    stderr: [],
    attachments: [text(`it is ${key}`)],
    startTime: new Date(),
    duration: 5,
  };
  const blob = join(root, 'shard.zip');
  const config = {
    version: '1.50.0',
    workers: 1,
    configFile: join(root, 'playwright.config.ts'),
    reporter: [['blob', { outputFile: blob }]],
    projects: [{ name: '', testDir: root, timeout: 1000, retries: 0, use: {} }],
  };
  const rep = new PlayBlocksReporter({ rootDir: root, outputDir: join(root, 'out'), library: false });
  type R = Parameters<PlayBlocksReporter['onTestEnd']>;
  rep.onBegin(config as never, { allTests: () => [tc] } as never);
  rep.onTestBegin(tc as unknown as R[0], result as unknown as R[1]);
  const events = eventsFile(outputDir, tc.id, 0);
  mkdirSync(dirname(events), { recursive: true });
  writeFileSync(events, `${JSON.stringify({ type: 'secrets', ...toldOf([key, 'skip']) })}\n`);
  // What that report was told as the test ended, the notes with the test and the attached with its result.
  const row = {
    method: 'onTestEnd',
    params: {
      test: { testId: tc.id, annotations: structuredClone(tc.annotations) },
      result: {
        errors: [],
        attachments: [
          { name: 'note', contentType: 'text/plain', base64: result.attachments[0].body.toString('base64') },
        ],
      },
    },
  };
  rep.onTestEnd(tc as unknown as R[0], result as unknown as R[1]);
  await rep.onEnd({ status: 'passed' } as never);
  writeFileSync(blob, zip([{ name: 'report.jsonl', data: Buffer.from(`${JSON.stringify(row)}\n`) }]));
  await rep.onExit();

  const [launchId] = readdirSync(join(root, 'out'));
  const recDir = readdirSync(join(root, 'out', launchId)).find((n) => n.startsWith('a-'));
  assert.ok(recDir, 'the test has its folder');
  assert.equal(
    JSON.parse(readFileSync(join(root, 'out', launchId, recDir, 'record.json'), 'utf8')).status,
    'passed',
  );
  assert.equal(result.attachments[0].body.toString(), 'it is ******');
  const { params } = JSON.parse(
    unzipEntries(readFileSync(blob), () => true)
      .get('report.jsonl')!
      .toString(),
  ) as typeof row;
  // The runner's own word for a note is no secret, whatever one is.
  assert.deepEqual(
    params.test.annotations,
    ['about', 'skip'].map((type) => ({ type, description: 'for ******' })),
  );
  assert.equal(Buffer.from(params.result.attachments[0].base64, 'base64').toString(), 'it is ******');
});

test('a file nobody may write to, and one that cannot be looked through, cost no test its record', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pb-odd-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const key = 'Kv7-less-qZ9x';
  const outputDir = join(root, 'test-results');
  const spec = join(root, 'a.spec.ts');
  writeFileSync(spec, "test('a', () => {});\n");
  const said: string[] = [];
  t.mock.method(process, 'emitWarning', (w: string) => said.push(w));
  const look = ToldSecrets.prototype.maskIn;
  t.mock.method(ToldSecrets.prototype, 'maskIn', function (this: ToldSecrets, text: string) {
    if (text.startsWith('no end')) throw new RangeError('too long');
    return look.call(this, text);
  });
  const tc = {
    id: 'abcdef123456',
    title: 'a',
    titlePath: () => ['', '', 'a.spec.ts', 'a'],
    location: { file: spec, line: 1, column: 1 },
    parent: { project: () => ({ name: '', outputDir }) },
    outcome: () => 'expected',
    expectedStatus: 'passed',
    annotations: [],
    tags: [],
  };
  const contentType = 'text/plain';
  const [locked, odd] = ['locked.txt', 'odd.txt'].map((name) => {
    const path = join(outputDir, 'a', name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${name === 'odd.txt' ? 'no end' : 'it'} is ${key}`);
    return { name, path, contentType };
  });
  chmodSync(locked.path, 0o444);
  const body = { name: 'body', contentType, body: Buffer.from(`no end to ${key}`) };
  const result = {
    status: 'passed',
    retry: 0,
    steps: [],
    errors: [],
    stdout: [],
    stderr: [],
    attachments: [locked, odd, body],
    startTime: new Date(),
    duration: 5,
  };
  const config = { version: '1.50.0', workers: 1, reporter: [], projects: [] };
  const rep = new PlayBlocksReporter({ rootDir: root, outputDir: join(root, 'out'), library: false });
  type R = Parameters<PlayBlocksReporter['onTestEnd']>;
  rep.onBegin(config as never, { allTests: () => [tc] } as never);
  rep.onTestBegin(tc as unknown as R[0], result as unknown as R[1]);
  const events = eventsFile(outputDir, tc.id, 0);
  mkdirSync(dirname(events), { recursive: true });
  writeFileSync(events, `${JSON.stringify({ type: 'secrets', ...toldOf([key]) })}\n`);
  rep.onTestEnd(tc as unknown as R[0], result as unknown as R[1]);
  await rep.onEnd({ status: 'passed' } as never);

  const [launchId] = readdirSync(join(root, 'out'));
  const dir = join(
    root,
    'out',
    launchId,
    readdirSync(join(root, 'out', launchId)).find((n) => n.startsWith('a-'))!,
  );
  const record = JSON.parse(readFileSync(join(dir, 'record.json'), 'utf8')) as {
    attachments: { file: string }[];
  };
  const left = (what: string) =>
    `PlayBlocks could not look for the secrets of the run in ${what} and left it out: too long`;
  const want = ['it is ******', `${left('odd.txt')}\n`, `${left('body')}\n`];
  assert.deepEqual(
    record.attachments.map((a) => readFileSync(join(dir, a.file), 'utf8')),
    want,
  );
  // As the reports that Playwright writes from them show them.
  assert.deepEqual(
    [readFileSync(locked.path, 'utf8'), readFileSync(odd.path, 'utf8'), body.body.toString()],
    want,
  );
  assert.ok(statSync(locked.path).mode & 0o200, 'who runs as the first user of a machine may write anywhere');
  assert.deepEqual(said.sort(), [left('body'), left('odd.txt')]);
});
