import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Entry } from '../records/index.ts';
import type { OpContext } from '../registry/index.ts';
import { logFind, shotsAt, shotsGet } from './logtools.ts';
import { divergeAt, mergeWindow, runsWindow } from './window.ts';

function entry(partial: Partial<Entry> & Pick<Entry, 'id' | 't' | 'k' | 'msg'>): Entry {
  return partial as Entry;
}

test('a window keeps the span, in time order, and only the kinds asked for', () => {
  const entries = [
    entry({ id: 1, t: 0, k: 'step', msg: 'open' }),
    entry({ id: 2, t: 50, k: 'net', msg: 'GET /x' }),
    entry({ id: 3, t: 200, k: 'error', msg: 'boom' }),
    entry({ id: 4, t: 55, k: 'shot', msg: 'img:abc' }),
  ];
  const rows = mergeWindow(entries, [{ t: 60, ptr: 'r1/signal', text: 'sig: failed' }], {
    from: 10,
    to: 70,
    kinds: ['logs', 'calls', 'signals', 'pictures', 'steps'],
    run: 'r1',
  });
  assert.deepEqual(
    rows.map((r) => r.kind),
    ['calls', 'pictures', 'signals'],
  );
  assert.deepEqual(
    rows.map((r) => r.t),
    [50, 55, 60],
  );
  const calls = mergeWindow(entries, [], {
    from: -50,
    to: 250,
    kinds: ['calls'],
    run: 'r1',
  });
  assert.deepEqual(
    calls.map((r) => r.ptr),
    ['r1/e2'],
  );
});

test('a picture row points at img: when the entry recorded one', () => {
  const rows = mergeWindow(
    [entry({ id: 4, t: 10, k: 'shot', msg: 'saved', ref: ['img:abcdef123456'] })],
    [],
    { from: 5, to: 15, kinds: ['pictures'], run: 'r1' },
  );
  assert.equal(rows[0]?.ptr, 'img:abcdef123456');
  const plain = mergeWindow([entry({ id: 4, t: 10, k: 'shot', msg: 'img:abc' })], [], {
    from: 5,
    to: 15,
    kinds: ['pictures'],
    run: 'r1',
  });
  assert.equal(plain[0]?.ptr, 'r1/e4');
});

test('the walk back names the first step whose key differs', () => {
  const n = divergeAt(
    [
      { key: 'a', tpls: [] },
      { key: 'b', tpls: [] },
    ],
    [
      { key: 'a', tpls: [] },
      { key: 'c', tpls: [] },
    ],
  );
  assert.equal(n, 2);
  assert.equal(
    divergeAt(
      [
        { key: 'a', tpls: ['click'] },
        { key: 'b', tpls: ['fill'] },
      ],
      [
        { key: 'a', tpls: ['click'] },
        { key: 'b', tpls: ['check'] },
      ],
    ),
    2,
  );
  assert.equal(divergeAt([{ key: 'a', tpls: [] }], [{ key: 'a', tpls: [] }]), undefined);
});

/** A project with one failed run of one test, its log these entries. */
function oneRun(t: Parameters<typeof tempDir>[0], entries: object[]): { cwd: string; dir: string } {
  const cwd = tempDir(t, 'pb-window-');
  const dir = join(cwd, 'playblocks-results', 'L1', 'pay-0-r0');
  mkdirSync(dir, { recursive: true });
  const startedAt = '2026-12-14T01:00:00.000Z';
  writeFileSync(join(dir, '..', 'launch.json'), JSON.stringify({ v: 1, id: 'L1', startedAt, counts: {} }));
  writeFileSync(
    join(dir, 'record.json'),
    JSON.stringify({
      id: 'L1/pay-0-r0',
      launch: 'L1',
      test: { id: 't0abcd', title: 'pay' },
      retry: 0,
      startedAt,
    }),
  );
  writeFileSync(join(dir, 'log.jsonl'), `${entries.map((e) => JSON.stringify(e)).join('\n')}\n`);
  return { cwd, dir };
}

test('runs.window returns the cascade, and --back moves it to the diverging step', async (t) => {
  const prev = process.env.PLAYBLOCKS_RESULTS_DIR;
  delete process.env.PLAYBLOCKS_RESULTS_DIR;
  t.after(() => {
    if (prev === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = prev;
  });
  const cwd = tempDir(t, 'pb-window-');
  const results = join(cwd, 'playblocks-results');
  const record = (id: string, status: string, at: string) => ({
    v: 1,
    id,
    launch: id.split('/')[0],
    test: { id: 't0abcd', title: 'pay', titlePath: ['pay'], file: 'shop.spec.ts', line: 4, project: '' },
    retry: 0,
    status,
    expected: 'passed',
    ok: status === 'passed',
    startedAt: at,
    ms: 1000,
    steps: [],
    errors: [],
    entities: [],
    logs: [],
    events: [],
    attachments: [],
    tags: [],
  });
  const write = (launch: string, status: string, at: string, lines: string[]) => {
    const id = `${launch}/pay-0-r0`;
    const dir = join(results, id);
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(results, launch), { recursive: true });
    writeFileSync(
      join(results, launch, 'launch.json'),
      JSON.stringify({ v: 1, id: launch, startedAt: at, status, counts: {} }),
    );
    writeFileSync(join(dir, 'record.json'), JSON.stringify(record(id, status, at)));
    writeFileSync(join(dir, 'log.jsonl'), `${lines.join('\n')}\n`);
    return dir;
  };
  const step = (id: number, tMs: number, key: string, ok: boolean) =>
    JSON.stringify({ id, t: tMs, k: 'step', st: id, msg: key, key, ...(ok ? {} : { ok: false }) });
  write('Lpass', 'passed', '2026-12-14T01:00:00.000Z', [
    step(1, 10, 'shop.spec.ts:4:aaaa', true),
    step(2, 50, 'shop.spec.ts:5:bbbb', true),
  ]);
  const failDir = write('Lfail', 'failed', '2026-12-14T02:00:00.000Z', [
    step(1, 10, 'shop.spec.ts:4:aaaa', true),
    step(2, 50, 'shop.spec.ts:5:cccc', true),
    step(3, 200, 'shop.spec.ts:6:fail', false),
    JSON.stringify({ id: 4, t: 15, k: 'net', msg: 'GET /pay' }),
    JSON.stringify({ id: 5, t: 200, p: 3, k: 'error', msg: 'card declined' }),
  ]);
  writeFileSync(
    join(failDir, 'signals.jsonl'),
    `${JSON.stringify({ t: 55, sig: 'declined', m: 'card', at: 'e2' })}\n`,
  );
  // The failure's composite snapshot: structure and picture in one.
  mkdirSync(join(failDir, 'diagnosis'), { recursive: true });
  writeFileSync(
    join(failDir, 'diagnosis', 'snapshot.json'),
    JSON.stringify({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: '<title>Shop</title><button data-pb-box="10,10,80,30">Pay now</button>',
      screenshot: `data:image/jpeg;base64,${Buffer.from('a picture').toString('base64')}`,
    }),
  );
  const ctx = { cwd, mode: 'full', surface: 'agent', verbose: false, services: {} } as OpContext;
  const nearFail = (await runsWindow.run(
    { run: 'Lfail/pay-0-r0', at: 'failure', before: 40, after: 10, tok: 800 },
    ctx,
  )) as string[];
  const failText = nearFail.join('\n');
  assert.match(failText, /card declined/);
  // One row is the page kept at the failure, with the first line a person saw; its pointer opens its picture.
  const comp = nearFail.find((l) => l.includes('snap:'));
  assert.ok(comp, failText);
  assert.match(comp, /kind=snapshots snap:rt0ab\.failure .*Pay now/);
  assert.match(failText, /next: log\.get rt0ab\/e5 --around 3 \| shots\.get snap:rt0ab\.failure --as file/);
  const [picture] = (await shotsGet.run({ ref: 'snap:rt0ab.failure', as: 'file' }, ctx)) as string[];
  assert.equal(readFileSync(picture, 'utf8'), 'a picture');
  const found = (await logFind.run({ run: 'Lfail/pay-0-r0', text: 'Pay now', tok: 800 }, ctx)) as string[];
  const hit = found.filter((l) => l.includes('Pay now'));
  assert.equal(hit.length, 1, found.join('\n'));
  assert.match(hit[0], /snap:rt0ab\.failure .*Pay now/);
  assert.equal(failText.includes('GET /pay'), false);
  const walked = (await runsWindow.run(
    { run: 'Lfail/pay-0-r0', at: 'failure', before: 40, after: 10, back: true, tok: 800 },
    ctx,
  )) as string[];
  const backText = walked.join('\n');
  assert.match(backText, /cccc/);
  assert.match(backText, /declined/);
  assert.equal(backText.includes('card declined'), false);
  assert.match(backText, /GET \/pay/);
  // An older run of the test is named by its id: its short pointer leads to the newest.
  const older = (await runsWindow.run(
    { run: 'Lpass/pay-0-r0', at: 'e1', before: 0, after: 0, tok: 800 },
    ctx,
  )) as string[];
  assert.match(older[0], /kind=steps Lpass\/pay-0-r0\/e1 /);
});

test('the window at a failure covers its step from start to error, and a signal stands where it was seen', async (t) => {
  const { cwd, dir } = oneRun(t, [
    { id: 1, t: 0, k: 'test', msg: 'pay' },
    { id: 2, t: 9000, k: 'step', st: 1, msg: 'click', ms: 200 },
    { id: 3, t: 9200, p: 2, st: 1, k: 'shot', msg: 'after: click', ref: ['img:0123456789ab'] },
    { id: 4, t: 9300, k: 'step', st: 2, msg: 'ensure', ms: 5000, ok: false },
    { id: 5, t: 9600, p: 4, st: 2, k: 'shot', msg: 'appeared: "Card declined"', ref: ['img:ba9876543210'] },
    { id: 6, t: 15000, p: 4, k: 'error', lvl: 'error', msg: 'not visible' },
    { id: 7, t: 100, k: 'console', lvl: 'error', msg: 'an old complaint' },
  ]);
  writeFileSync(
    join(dir, 'signals.jsonl'),
    `${JSON.stringify({ sig: 'blank', src: 'blank', st: 1, img: 'img:0123456789ab', m: 'x', scan: 'end' })}\n`,
  );
  const ctx = { cwd, mode: 'full', surface: 'agent', verbose: false, services: {} } as OpContext;
  const lines = (await runsWindow.run(
    { run: 'rt0ab', at: 'failure', before: 500, after: 0, tok: 800 },
    ctx,
  )) as string[];
  const text = lines.join('\n');
  assert.match(text, /t=9200 kind=signals img:0123456789ab blank/);
  assert.match(text, /t=9600 kind=pictures img:ba9876543210 appeared: "Card declined"/);
  assert.match(text, /t=15000 kind=logs rt0ab\/e6 not visible/);
  assert.doesNotMatch(text, /an old complaint/);
});

test('the words shots.at gives are those of a page kept by then, never of a later one', async (t) => {
  const { cwd, dir } = oneRun(t, [
    { id: 1, t: 0, k: 'test', msg: 'pay' },
    { id: 2, t: 100, k: 'step', st: 1, msg: 'click', ms: 200 },
  ]);
  writeFileSync(
    join(dir, 'flip.json'),
    JSON.stringify({ frames: [{ img: '0123456789ab', st: 1, t: 290, dur: 5000, chg: 0 }] }),
  );
  writeFileSync(
    join(dir, 'screen.jsonl'),
    `${JSON.stringify({ st: 1, t: 110, text: 'Pay' })}\n${JSON.stringify({ t: 6000, text: 'Pay Card declined' })}\n`,
  );
  const ctx = { cwd, mode: 'full', surface: 'agent', verbose: false, services: {} } as OpContext;
  const at = async (i: object) => ((await shotsAt.run({ run: 'rt0ab', tok: 500, ...i }, ctx)) as string[])[1];
  assert.equal(await at({ step: 1 }), 'text on the page kept at 110 ms: Pay');
  assert.equal(await at({ t: 6100 }), 'text on the page kept at 6000 ms: Pay Card declined');
});
