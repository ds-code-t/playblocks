import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counterDelta } from './counters.ts';

test('counter deltas flag growth and keep a timeline note', () => {
  const d = counterDelta(
    { nodes: 10, listeners: 2, heapBytes: 1000, scriptMs: 5, layouts: 1 },
    { nodes: 14, listeners: 2, heapBytes: 1800, scriptMs: 9, layouts: 4 },
    { layoutShift: 0.02, note: 'PerformanceTimeline is not in this Chrome' },
  );
  assert.equal(d.nodes, 4);
  assert.equal(d.listeners, undefined);
  assert.equal(d.heapBytes, 800);
  assert.equal(d.scriptMs, 4);
  assert.equal(d.layouts, 3);
  assert.equal(d.layoutShift, 0.02);
  assert.equal(d.flag, 'nodes');
  assert.match(d.note ?? '', /PerformanceTimeline/);
});

test('a page that did not grow has no flag', () => {
  const d = counterDelta({ nodes: 3, listeners: 1 }, { nodes: 3, listeners: 1 });
  assert.equal(d.flag, undefined);
  assert.equal(d.nodes, undefined);
});
