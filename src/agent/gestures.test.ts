import assert from 'node:assert/strict';
import { test } from 'node:test';
import { humanGesture } from '../driver/index.ts';
import { ACT_NAMES, gestureOf } from './gestures.ts';

test("each of act's names gives a gesture; only fill is control tier", () => {
  for (const name of ACT_NAMES) {
    const g = gestureOf(name, { text: 'x' });
    assert.ok(g, name);
    assert.equal(humanGesture(g), name !== 'fill', name);
  }
});

test('check and uncheck press only where the box is not so already', () => {
  const press = { pointer: 'press' };
  assert.deepEqual(gestureOf('check', {}, false), press);
  assert.equal(gestureOf('check', {}, true), undefined);
  assert.equal(gestureOf('uncheck', {}, false), undefined);
  assert.deepEqual(gestureOf('uncheck', {}, true), press);
  // One ticked in part is neither.
  assert.deepEqual(gestureOf('check', {}), press);
  assert.deepEqual(gestureOf('uncheck', {}), press);
});

test('a point on the page goes with a press or a move', () => {
  assert.deepEqual(gestureOf('dblclick', { at: [3, 4] }), { pointer: 'press', count: 2, at: [3, 4] });
  assert.throws(() => gestureOf('type', {}), /needs the text/);
});
