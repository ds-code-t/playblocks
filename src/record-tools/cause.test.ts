import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { OpContext } from '../registry/index.ts';
import { runsCause } from './logtools.ts';

function record(id: string, status: string, at: string) {
  return {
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
    steps: [
      {
        id: 'shop.spec.ts:4:open',
        file: 'shop.spec.ts',
        line: 4,
        hash: 'open',
        path: 'open',
        title: 'open',
        cat: 'test.step',
        start: 1,
        ms: 10,
        ok: true,
      },
      {
        id: 'shop.spec.ts:5:pay',
        file: 'shop.spec.ts',
        line: 5,
        hash: 'pay',
        path: 'pay',
        title: 'pay',
        cat: 'test.step',
        start: 2,
        ms: 10,
        ok: status === 'passed',
        ...(status === 'passed' ? {} : { err: 'card declined' }),
      },
    ],
    errors: status === 'passed' ? [] : [{ scope: 'step', msg: 'card declined' }],
    entities: [],
    logs: [],
    events: [],
    attachments: [],
    tags: [],
  };
}

test('runs.cause names the failing step, the divergence and the first signal', async (t) => {
  const prev = process.env.PLAYBLOCKS_RESULTS_DIR;
  delete process.env.PLAYBLOCKS_RESULTS_DIR;
  t.after(() => {
    if (prev === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = prev;
  });
  const cwd = tempDir(t, 'pb-cause-');
  const results = join(cwd, 'playblocks-results');
  const write = (launch: string, status: string, at: string) => {
    const id = `${launch}/pay-0-r0`;
    const dir = join(results, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(results, launch, 'launch.json'),
      JSON.stringify({ v: 1, id: launch, startedAt: at, status, counts: {} }),
    );
    writeFileSync(join(dir, 'record.json'), JSON.stringify(record(id, status, at)));
    return dir;
  };
  const passDir = write('Lpass', 'passed', '2026-12-14T01:00:00.000Z');
  const failDir = write('Lfail', 'failed', '2026-12-14T02:00:00.000Z');
  const step = (st: number, key: string, ok: boolean) =>
    JSON.stringify({ id: st + 1, t: st * 10, k: 'step', st, msg: key, key, ...(ok ? {} : { ok: false }) });
  writeFileSync(
    join(passDir, 'log.jsonl'),
    `${step(1, 'shop.spec.ts:4:open', true)}\n${step(2, 'shop.spec.ts:5:pay', true)}\n`,
  );
  writeFileSync(
    join(failDir, 'log.jsonl'),
    [
      JSON.stringify({ id: 1, t: 0, k: 'test', msg: 'pay', ok: false, d: { failed: 2 } }),
      // The test let this one fail: the run did not fail at it.
      step(1, 'shop.spec.ts:4:open', false),
      step(2, 'shop.spec.ts:5:pay', false),
      JSON.stringify({ id: 4, t: 30, k: 'log', p: 3, msg: 'declined', tpl: 'T9' }),
    ].join('\n') + '\n',
  );
  writeFileSync(
    join(failDir, 'signals.jsonl'),
    `${JSON.stringify({ id: 'g1', sig: 'declined', src: 'log', st: 2, m: 'card declined', scan: 'end', at: 'e4' })}\n`,
  );
  assert.equal(runsCause.name, 'runs.cause');
  const lines = (await runsCause.run({ run: 'Lfail/pay-0-r0', tok: 200 }, {
    cwd,
    mode: 'full',
    surface: 'agent',
    verbose: false,
    services: {},
  } as OpContext)) as string[];
  const text = lines.join('\n');
  assert.match(text, /failing: step 2 shop\.spec\.ts:5:pay/);
  assert.match(text, /diverged: step 2 shop\.spec\.ts:5:pay/);
  assert.match(text, /signal: declined at step 2: card declined/);
  assert.match(text, /next: log\.find --run rt0ab --step 2/);
});
