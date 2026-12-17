import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawMarks, MARK_TINTS } from './marks.ts';
import { decodePng, encodePng, type Image } from './pixels.ts';

test('marks number the boxes and the count matches', () => {
  const img: Image = { width: 80, height: 40, data: new Uint8Array(80 * 40 * 4).fill(255) };
  const n = drawMarks(img, [
    { x: 4, y: 4, w: 30, h: 20 },
    { x: 40, y: 4, w: 30, h: 20 },
    { x: 200, y: 0, w: 10, h: 10 },
  ]);
  assert.equal(n, 2);
  const back = decodePng(encodePng(img));
  const red = (x: number, y: number) =>
    back.data[(y * 80 + x) * 4] > 180 && back.data[(y * 80 + x) * 4 + 2] < 80;
  assert.equal(red(4, 4), true);
  assert.equal(red(40, 4), true);
  assert.equal(red(0, 0), false);
});

test('a mark takes the colour of where its node came from', () => {
  const img: Image = { width: 20, height: 20, data: new Uint8Array(20 * 20 * 4) };
  drawMarks(img, [{ x: 2, y: 2, w: 10, h: 10, tint: MARK_TINTS.suspect }]);
  const o = (2 * 20 + 6) * 4;
  assert.deepEqual([...img.data.slice(o, o + 3)], MARK_TINTS.suspect);
});
