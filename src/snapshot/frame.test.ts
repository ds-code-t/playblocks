import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyBox, applyPoint, compose, IDENTITY, invert, pictureTransform } from './index.ts';

test('transforms compose, invert and map boxes (C2)', () => {
  const frame = { s: 1, dx: 40, dy: 100 }; // an iframe at (40, 100)
  const picture = { s: 2, dx: 0, dy: 60 }; // device pixels, scrolled 30 px
  const both = compose(picture, frame);
  assert.deepEqual(applyPoint(both, 5, 5), { x: 90, y: 270 });
  assert.deepEqual(applyBox(both, { x: 0, y: 0, w: 10, h: 4 }), { x: 80, y: 260, w: 20, h: 8 });
  const back = applyPoint(invert(both), 90, 270);
  assert.ok(Math.abs(back.x - 5) < 1e-9 && Math.abs(back.y - 5) < 1e-9);
  assert.deepEqual(compose(IDENTITY, frame), frame);
  assert.throws(() => invert({ s: 0, dx: 0, dy: 0 }));
});

test('picture transforms: full page moves by the tree scroll, a viewport shot by the difference', () => {
  assert.deepEqual(pictureTransform({ x: 0, y: 300 }, { fullPage: true }), { s: 1, dx: 0, dy: 300 });
  assert.deepEqual(pictureTransform({ x: 0, y: 300 }, { fullPage: true, imageScale: 2 }), {
    s: 2,
    dx: 0,
    dy: 600,
  });
  // The page scrolled 20 px further between the tree and a viewport picture.
  assert.deepEqual(pictureTransform({ x: 0, y: 300 }, { fullPage: false, scroll: { x: 0, y: 320 } }), {
    s: 1,
    dx: 0,
    dy: -20,
  });
});
