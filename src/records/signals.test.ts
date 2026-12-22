// What PlayBlocks' own signals ring on, and what they leave alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SIGNALS, scanPictures } from './signals.ts';
import type { Pic, ShotRow } from './shots.ts';

/** A white window, with these boxes black. */
function white(...black: [x: number, y: number, w: number, h: number][]): Pic {
  const [width, height] = [640, 360];
  const data = new Uint8Array(width * height * 4).fill(255);
  for (const [x, y, w, h] of black)
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) data.fill(0, (j * width + i) * 4, (j * width + i) * 4 + 3);
  return { width, height, data };
}

test('a blank screen has nothing on it: a page of a few words is not one', () => {
  const pics: Record<string, Pic> = {
    first: white([10, 10, 200, 100]),
    blank: white(),
    words: white([20, 20, 60, 2], [20, 60, 90, 1]),
  };
  const rings = (...imgs: string[]) =>
    scanPictures(
      { 'blank-screen': DEFAULT_SIGNALS['blank-screen'] },
      imgs.map((img, i) => ({ img, st: i + 1, chg: 0.1 }) as ShotRow),
      (img) => pics[img],
      'end',
    ).hits.map((h) => h.st);
  assert.deepEqual(rings('first', 'words'), []);
  assert.deepEqual(rings('first', 'words', 'blank'), [3]);
  // Before the first step's picture there was nothing to lose.
  assert.deepEqual(rings('blank', 'words'), []);
});
