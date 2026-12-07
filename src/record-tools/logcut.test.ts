// log cut (batch 3, G89): a window round each anchor; what went as in the last pass and the noise
// cut away; each cut counted with its reason.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Entry } from '../records/index.ts';
import { cutLog } from './logtools.ts';

const log: Entry[] = Array.from({ length: 30 }, (_, k) => ({
  id: k + 1,
  t: k * 100,
  k: k === 19 ? 'error' : 'log',
  st: Math.floor(k / 10) + 1,
  msg: `line ${k + 1}`,
  ...(k === 21 ? { n: 7 } : {}),
})) as Entry[];

test('a window round the anchor, overlaps merged, the rest counted as cut', () => {
  const c = cutLog(log, new Set([20]), { entries: 2 });
  assert.deepEqual(c.kept, [[18, 22]]);
  assert.equal(c.cut['outside the window'], 25);
  // Seconds instead of entries: 250 ms each side of 1,900 ms.
  assert.deepEqual(cutLog(log, new Set([20]), { entries: 0, ms: 250 }).kept, [[18, 22]]);
});

test('steps that went as in the last pass and repeated noise are cut, never the anchor', () => {
  const c = cutLog(log, new Set([20]), { entries: 5, dropSteps: new Set([2]), dropNoise: true });
  assert.deepEqual(c.kept, [
    [20, 21],
    [23, 25],
  ]);
  assert.equal(c.cut['went as in the last pass'], 5);
  assert.equal(c.cut['repeated noise'], 1);
});

test('no anchor: nothing is cut', () => {
  const c = cutLog(log, new Set(), {});
  assert.deepEqual(c.kept, [[1, 30]]);
  assert.equal(c.anchors, 0);
});
