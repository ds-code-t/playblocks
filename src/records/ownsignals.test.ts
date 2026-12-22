// The signals on PlayBlocks' own cost, over made-up numbers and over a run that was measured healthy.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Cost } from '../own/index.ts';
import { DEFAULT_SIGNALS, effectiveSignals, ownMatchProblem, scanOwn, type SignalDef } from './signals.ts';

const MB = 1_000_000;
const own = (ms: number, more: Partial<Cost> = {}): Cost => ({
  ms,
  parts: { tree: Math.round(ms * 0.42), read: Math.round(ms * 0.31) },
  calls: 64,
  ...more,
});
const hits = (cost: Parameters<typeof scanOwn>[1], signals = effectiveSignals()) =>
  scanOwn(signals, cost, 'end').map((h) => [h.sig, h.st, h.m]);
const none = { heap: [], before: [] };

test('a phrase past the budget is flagged once a page, with its largest parts', () => {
  const on = (st: number, page: string, ms: number) => ({
    own: own(ms, ms > 800 ? { over: 800 } : {}),
    page,
    st,
  });
  const cost = {
    phrases: [on(1, '/orders', 300), on(2, '/orders', 1009), on(3, '/orders', 1200), on(4, '/pay', 900)],
    ...none,
  };
  assert.deepEqual(hits(cost), [
    ['playblocks-slow', 2, '1,009 ms of its own work: the tree 424, reading 313; 64 calls'],
    ['playblocks-slow', 4, '900 ms of its own work: the tree 378, reading 279; 64 calls'],
  ]);
  // A project raises the number, or switches it off.
  const raised = effectiveSignals({
    'playblocks-slow': { about: 'x', on: { own: { ms: 1100 } } },
  });
  assert.deepEqual(
    hits(cost, raised).map(([, st]) => st),
    [3],
  );
  assert.deepEqual(hits(cost, effectiveSignals({ 'playblocks-slow': 'off' })), []);
});

test('memory is flagged when it climbs three stretches in a row by more than 50 MB in all', () => {
  const heap = (before: number[], now: number[]) => ({
    phrases: [],
    before: before.map((n) => n * MB),
    heap: now.map((n) => n * MB),
  });
  assert.deepEqual(hits(heap([66, 88, 110], [131])), [
    [
      'playblocks-memory',
      undefined,
      'a full collection leaves 65 MB more after 3 stretches: 66, 88, 110, 131 MB',
    ],
  ]);
  // Two stretches, or less than 50 MB, or a rise that ended before this test: nothing.
  assert.deepEqual(hits(heap([66, 110], [131])), []);
  assert.deepEqual(hits(heap([66, 70, 74], [80])), []);
  assert.deepEqual(hits(heap([66, 88, 110], [100])), []);
  // A long test climbs by itself.
  assert.equal(hits(heap([], [60, 90, 120, 150])).length, 1);
});

test('the measured run flags its slow page once and its memory never', () => {
  // 210 phrases in three tests on a page of 300 rows, 6 of them past the budget; what a full collection
  // left was 66, 77 and 77 MB, while the heap as read went from 162 to 1,431 MB.
  const lows = [66, 77, 77];
  const flagged = lows.map((low, i) =>
    hits({
      phrases: Array.from({ length: 70 }, (_, p) => ({
        own: own(p % 35 === 3 ? 900 : 480, p % 35 === 3 ? { over: 800 } : {}),
        page: '/rows',
        st: p + 1,
      })),
      heap: [low * MB],
      before: i === 1 ? [66 * MB] : [],
    }),
  );
  assert.deepEqual(
    flagged.map((f) => f.map(([sig]) => sig)),
    [['playblocks-slow'], ['playblocks-slow'], ['playblocks-slow']],
  );
});

test("the form of a signal on PlayBlocks' own cost is checked by one function", () => {
  for (const s of Object.values(DEFAULT_SIGNALS) as SignalDef[])
    if (s.on.own) assert.equal(ownMatchProblem(s.on.own), undefined);
  assert.equal(ownMatchProblem({ ms: 2500 }), undefined);
  assert.equal(ownMatchProblem({ climbs: 100 }), undefined);
  for (const wrong of [
    undefined,
    'budget',
    {},
    { ms: '800' },
    { ms: 800, climbs: 5 },
    { stretches: 3 },
    { climbs: 0 },
  ])
    assert.match(ownMatchProblem(wrong) ?? '', /own is \{ ms: a number/, JSON.stringify(wrong));
});
