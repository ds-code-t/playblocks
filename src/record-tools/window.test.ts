import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Entry } from '../records/index.ts';
import type { OpContext } from '../registry/index.ts';
import { logFind } from './logtools.ts';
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
    at: 50,
    before: 40,
    after: 20,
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
    at: 50,
    before: 100,
    after: 200,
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
    { at: 10, before: 5, after: 5, kinds: ['pictures'], run: 'r1' },
  );
  assert.equal(rows[0]?.ptr, 'img:abcdef123456');
  const plain = mergeWindow([entry({ id: 4, t: 10, k: 'shot', msg: 'img:abc' })], [], {
    at: 10,
    before: 5,
    after: 5,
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
    JSON.stringify({ id: 5, t: 200, k: 'error', msg: 'card declined' }),
  ]);
  writeFileSync(
    join(failDir, 'signals.jsonl'),
    `${JSON.stringify({ t: 55, sig: 'declined', m: 'card', at: 'e2' })}\n`,
  );
  // The failure's composite snapshot: structure and picture.
  mkdirSync(join(failDir, 'diagnosis'), { recursive: true });
  writeFileSync(
    join(failDir, 'diagnosis', 'snapshot.json'),
    JSON.stringify({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: '<button data-pb-box="10,10,80,30">Pay now</button>',
    }),
  );
  writeFileSync(join(failDir, 'diagnosis', 'snapshot.png'), Buffer.from('not really a png'));
  const ctx = { cwd, mode: 'full', surface: 'agent', verbose: false, services: {} } as OpContext;
  const nearFail = (await runsWindow.run(
    { run: 'Lfail/pay-0-r0', at: 'failure', before: 40, after: 10, tok: 800 },
    ctx,
  )) as string[];
  const failText = nearFail.join('\n');
  assert.match(failText, /card declined/);
  // One row carries both the snapshot and its picture, with the outline's first line.
  const comp = nearFail.find((l) => l.includes('snap:') && l.includes('img:'));
  assert.ok(comp, failText);
  assert.match(comp, /kind=snapshots snap:\S+\.failure img:[0-9a-f]{12} .*Pay now/);
  const found = (await logFind.run({ run: 'Lfail/pay-0-r0', text: 'Pay now', tok: 800 }, ctx)) as string[];
  const hit = found.filter((l) => l.includes('Pay now'));
  assert.equal(hit.length, 1, found.join('\n'));
  assert.match(hit[0], /snap:\S+\.failure img:[0-9a-f]{12} .*Pay now/);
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
});
