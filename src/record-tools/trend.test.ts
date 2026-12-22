import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Entry, RunRecord } from '../records/index.ts';
import type { OpContext } from '../registry/index.ts';
import { runsDiff } from './logtools.ts';
import { exportHar, exportOtel, exportPerfetto, runsBaseline, runsTrend, stepsFrom } from './trend.ts';

function step(key: string, title: string, ok: boolean, ms: number, hash: string, def = 'def1') {
  const [file, line] = [key.split(':')[0], Number(key.split(':')[1])];
  return {
    id: key,
    file,
    line,
    hash,
    def,
    path: title,
    title,
    cat: title === 'act' ? 'agent' : 'test.step',
    start: 1,
    ms,
    ok,
    ...(ok ? {} : { err: 'declined' }),
  };
}

function record(
  id: string,
  status: string,
  at: string,
  steps: ReturnType<typeof step>[],
  tags: string[] = [],
) {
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
    steps,
    errors: [],
    entities: [],
    logs: [],
    events: [],
    attachments: [],
    tags,
  };
}

const open = step('shop.spec.ts:4:open', 'open', true, 10, 'open');
const fill = step('shop.spec.ts:6:fill', 'fill', true, 10, 'fill');
const pay = (ok: boolean, hash = 'pay') => step(`shop.spec.ts:5:${hash}`, 'pay', ok, ok ? 10 : 400, hash);

test('runs.baseline, runs.trend, runs.diff, export.har and export.otel read the records', async (t) => {
  const prev = process.env.PLAYBLOCKS_RESULTS_DIR;
  delete process.env.PLAYBLOCKS_RESULTS_DIR;
  t.after(() => {
    if (prev === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = prev;
  });
  const cwd = tempDir(t, 'pb-trend-');
  const results = join(cwd, 'playblocks-results');
  const ctx = { cwd, mode: 'full', surface: 'agent', verbose: false, services: {} } as OpContext;
  const write = (
    launch: string,
    status: string,
    at: string,
    steps: ReturnType<typeof step>[],
    commit: string,
  ) => {
    const id = `${launch}/pay-0-r0`;
    const dir = join(results, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(results, launch, 'launch.json'),
      JSON.stringify({
        v: 1,
        id: launch,
        startedAt: at,
        status,
        counts: {},
        git: { commit, branch: 'main', dirty: false, diffFile: 'changes.diff', root: 'r' },
      }),
    );
    writeFileSync(join(dir, 'record.json'), JSON.stringify(record(id, status, at, steps)));
    return dir;
  };
  const log = (dir: string, lines: unknown[]) =>
    writeFileSync(join(dir, 'log.jsonl'), `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);

  const g = write(
    'Lgold',
    'passed',
    '2026-12-14T01:00:00.000Z',
    [open, pay(true, 'oldpay')],
    'aaaaaaaa1111111',
  );
  const mid = write('Lmid', 'passed', '2026-12-14T02:00:00.000Z', [open, fill, pay(true)], 'bbbbbbbb2222222');
  const last = write('Llast', 'passed', '2026-12-14T03:00:00.000Z', [open, pay(true)], 'cccccccc3333333');
  const fail = write('Lfail', 'failed', '2026-12-14T04:00:00.000Z', [open, pay(false)], 'dddddddd4444444');
  log(g, [
    { id: 1, t: 10, k: 'step', st: 1, msg: 'open the shop', key: 'shop.spec.ts:4:open', ms: 10 },
    { id: 2, t: 20, k: 'step', st: 2, msg: 'pay', key: 'shop.spec.ts:5:oldpay', ms: 10 },
  ]);
  log(fail, [
    { id: 1, t: 10, k: 'step', st: 1, msg: 'open the shop', key: 'shop.spec.ts:4:open', ms: 10 },
    { id: 2, t: 20, k: 'step', st: 2, msg: 'pay', key: 'shop.spec.ts:5:pay', ok: false, ms: 400 },
    {
      id: 3,
      t: 30,
      k: 'net',
      src: 'net',
      msg: 'POST https://shop.example/pay',
      d: {
        url: 'https://shop.example/pay',
        method: 'POST',
        status: 402,
        headers: { Authorization: 'secret', Accept: 'application/json' },
      },
    },
  ]);
  log(mid, []);
  log(last, []);

  assert.equal(runsBaseline.name, 'runs.baseline');
  assert.equal(runsTrend.name, 'runs.trend');
  assert.equal(runsDiff.name, 'runs.diff');
  assert.equal(exportHar.name, 'export.har');
  assert.equal(exportOtel.name, 'export.otel');
  assert.equal(exportPerfetto.name, 'export.perfetto');

  const marked = (await runsBaseline.run({ run: 'Lgold/pay-0-r0', action: 'set', tag: 'golden' }, ctx)) as {
    tags: string[];
  };
  assert.deepEqual(marked.tags, ['golden']);

  const golden = (await runsDiff.run({ a: 'Lfail/pay-0-r0', baseline: 'golden', tok: 800 }, ctx)) as string[];
  const goldenText = golden.join('\n');
  assert.match(goldenText, /Lfail\/pay-0-r0 vs Lgold\/pay-0-r0/);
  assert.match(goldenText, /baseline is of another definition/);
  assert.match(goldenText, /changed: pay/);
  assert.doesNotMatch(goldenText, /diverges at step/);

  const roll = (await runsDiff.run(
    { a: 'Lfail/pay-0-r0', baseline: 'rolling:2', tok: 800 },
    ctx,
  )) as string[];
  const rollText = roll.join('\n');
  assert.match(rollText, /vs Lmid\/pay-0-r0/);
  assert.match(rollText, /removed: fill/);
  assert.match(rollText, /diverges at step 2 pay \(status\)/);

  const none = (await runsDiff.run(
    { a: 'Lfail/pay-0-r0', baseline: 'rolling:9', tok: 400 },
    ctx,
  )) as string[];
  assert.match(none.join('\n'), /no baseline rolling:9/);

  await assert.rejects(
    async () => runsDiff.run({ a: 'Lfail/pay-0-r0', baseline: 'weekly', tok: 200 }, ctx),
    /last-pass, golden, or rolling:N/,
  );

  const trend = (await runsTrend.run({ test: 't0abcd', last: 8, tok: 800 }, ctx)) as string[];
  const trendText = trend.join('\n');
  assert.match(trendText, /Lfail\/pay-0-r0 failed 1000ms script:[0-9a-f]{12} commit:ddddddd/);
  assert.match(
    trendText,
    /between Llast\/pay-0-r0 and Lfail\/pay-0-r0: commit ccccccc\.\.ddddddd; diff changes\.diff/,
  );
  assert.match(trendText, /diverges at step 2 \(status\)/);

  const har = (await exportHar.run({ run: 'Lfail/pay-0-r0' }, ctx)) as { file: string; entries: number };
  assert.equal(har.entries, 1);
  const file = JSON.parse(readFileSync(har.file, 'utf8')) as {
    log: { entries: { request: { headers: { name: string; value: string }[] } }[] };
  };
  const headers = Object.fromEntries(file.log.entries[0].request.headers.map((h) => [h.name, h.value]));
  assert.equal(headers.Authorization, '[redacted]');
  assert.equal(headers.Accept, 'application/json');

  const otel = (await exportOtel.run({ run: 'Lfail/pay-0-r0' }, ctx)) as {
    traces: string;
    logs: string;
    runs: number;
  };
  assert.equal(otel.runs, 1);
  const traces = JSON.parse(readFileSync(otel.traces, 'utf8')) as {
    resourceSpans: {
      scopeSpans: {
        spans: { parentSpanId?: string; attributes: { key: string; value: { stringValue?: string } }[] }[];
      }[];
    }[];
  };
  const spans = traces.resourceSpans[0].scopeSpans[0].spans;
  assert.equal(spans.length, 3);
  assert.equal(spans.filter((s) => !s.parentSpanId).length, 1);
  assert.ok(spans[0].attributes.some((a) => a.value.stringValue === 'invoke_agent'));
  const launch = (await exportOtel.run({ run: 'Lfail' }, ctx)) as { runs: number; traces: string };
  const many = JSON.parse(readFileSync(launch.traces, 'utf8')) as unknown[];
  assert.ok(Array.isArray(many));
  assert.equal(launch.runs, 1);

  // A Perfetto trace: a lane per run, what lasts as a slice, the rest as instants.
  const pf = (await exportPerfetto.run({ run: 'Lfail' }, ctx)) as { file: string; runs: number };
  const trace = JSON.parse(readFileSync(pf.file, 'utf8')) as {
    traceEvents: { ph: string; name: string; ts?: number; dur?: number; tid?: number }[];
  };
  assert.equal(pf.runs, 1);
  assert.ok(trace.traceEvents.some((e) => e.ph === 'M' && e.name === 'thread_name'));
  const slices = trace.traceEvents.filter((e) => e.ph === 'X');
  assert.ok(slices.length >= 1);
  assert.ok(slices.every((e) => typeof e.ts === 'number' && (e.dur ?? 0) >= 1 && e.tid === 1));

  const cleared = (await runsBaseline.run(
    { run: 'Lgold/pay-0-r0', action: 'clear', tag: 'golden' },
    ctx,
  )) as {
    tags: string[];
  };
  assert.deepEqual(cleared.tags, []);
});

test('each round of a line that ran several times is held against its own', () => {
  const key = 'shop.spec.ts:5:pay';
  const steps = [100, 200, 300].map((ms) => ({ id: key, title: 'pay', ok: true, ms }));
  const entries = [10, 20, 30].map((ms, i) => ({
    ...{ id: i + 2, t: i, k: 'step', st: i + 1, msg: 'pay', key, ms },
    ...(i === 1 ? { ok: false } : {}),
  }));
  const rounds = stepsFrom({ steps } as unknown as RunRecord, entries as Entry[]);
  assert.deepEqual(
    rounds.map((s) => [s.ms, s.ok]),
    [
      [10, true],
      [20, false],
      [30, true],
    ],
  );
});
