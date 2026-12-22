// The bell's comparison of small pictures: what newly changed rings, what keeps changing in one
// place is an animation, and a change over most of the window rings nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Image } from '../select/index.ts';
import { PictureBell } from './small.ts';

const W = 160;
const H = 100;
const blank = (): Image => ({ width: W, height: H, data: new Uint8Array(W * H * 4).fill(255) });
/** A copy of the image with a dark box painted on it. */
const paint = (img: Image, x: number, y: number, w: number, h: number, shade = 0): Image => {
  const data = new Uint8Array(img.data);
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) data.set([shade, shade, shade, 255], (yy * W + xx) * 4);
  return { width: W, height: H, data };
};
/** A spinner: a 6 by 6 box at the top left whose dark quarter turns. */
const spin = (base: Image, turn: number): Image =>
  paint(base, 10 + (turn % 2) * 3, 10 + (Math.floor(turn / 2) % 2) * 3, 3, 3);

test('a still page rings nothing', () => {
  const bell = new PictureBell();
  assert.deepEqual(bell.look(blank()), []);
  assert.deepEqual(bell.look(blank()), []);
});

test('one small grey word rings, and a caret that blinks does not', () => {
  const bell = new PictureBell();
  bell.look(blank());
  assert.equal(bell.look(paint(blank(), 40, 40, 2, 1, 200)).length, 1);
  assert.deepEqual(bell.look(paint(paint(blank(), 40, 40, 2, 1, 200), 80, 40, 1, 2, 220)), []);
});

test('a toast that newly shows rings with its box', () => {
  const bell = new PictureBell();
  bell.look(blank());
  const [box, more] = bell.look(paint(blank(), 100, 70, 40, 12));
  assert.ok(box && !more);
  assert.ok(
    box.x <= 100 && box.y <= 70 && box.x + box.width >= 140 && box.y + box.height >= 82,
    JSON.stringify(box),
  );
  // It stays: nothing new.
  assert.deepEqual(bell.look(paint(blank(), 100, 70, 40, 12)), []);
  // It goes (the frame read then says nothing is new), and a while later another shows in its place.
  assert.equal(bell.look(blank()).length, 1);
  for (let i = 0; i < 4; i++) bell.look(blank());
  assert.equal(bell.look(paint(blank(), 100, 70, 40, 12, 90)).length, 1);
});

test('after a gap the bell does not hold what moved before against a new change', () => {
  const bell = new PictureBell();
  bell.look(blank(), 0);
  bell.look(paint(blank(), 100, 70, 40, 12), 250);
  bell.look(blank(), 500);
  // Twice in one place: it moves, so a change there now is let be.
  assert.deepEqual(bell.look(paint(blank(), 100, 70, 40, 12, 90), 750), []);
  // Seconds later, after the bell stopped listening, the same place changing is new again.
  bell.look(blank(), 1000);
  assert.equal(bell.look(paint(blank(), 100, 70, 40, 12), 4000).length, 1);
});

test('two things that change apart are two boxes, the biggest first', () => {
  const bell = new PictureBell();
  bell.look(blank());
  const boxes = bell.look(paint(paint(blank(), 100, 10, 40, 12), 8, 8, 12, 8));
  assert.equal(boxes.length, 2, JSON.stringify(boxes));
  assert.ok(boxes[0].x >= 96 && boxes[1].x <= 8, JSON.stringify(boxes));
});

test('a spinner turning rings at its first two turns, then is let be, and a toast beside it still rings', () => {
  const bell = new PictureBell();
  bell.look(blank(), 750);
  const rings = [];
  for (let i = 0; i < 12; i++) rings.push(bell.look(spin(blank(), i), 1000 + i * 250));
  assert.equal(rings.filter((r) => r.length).length, 2, 'only the first two turns ring');
  const boxes = bell.look(paint(spin(blank(), 12), 100, 70, 40, 12), 4000);
  assert.ok(boxes.length === 1 && boxes[0].x >= 96, JSON.stringify(boxes));
});

test('what shows beside a field typed into and a button pressed still rings: the input is no animation', () => {
  const bell = new PictureBell();
  bell.look(blank(), 0);
  const typed = paint(blank(), 2, 17, 20, 3);
  bell.look(typed, 250, true);
  const pressed = paint(typed, 2, 21, 6, 2, 90);
  bell.look(pressed, 500, true);
  assert.equal(bell.look(paint(pressed, 2, 25, 14, 3), 750).length, 1);
  // A spinner that was turning before the input stays an animation through it.
  const spinning = new PictureBell();
  spinning.look(blank(), 0);
  for (let i = 0; i < 3; i++) spinning.look(spin(blank(), i), 250 + i * 250);
  assert.deepEqual(spinning.look(spin(blank(), 3), 1000, true), []);
  assert.deepEqual(spinning.look(spin(blank(), 4), 1250, true), []);
});

test('the page changing as a whole rings nothing, and starts the memory afresh', () => {
  const bell = new PictureBell();
  bell.look(blank());
  assert.deepEqual(bell.look(paint(blank(), 0, 0, W, 70, 40)), []);
  assert.deepEqual(bell.look(paint(blank(), 0, 0, W, 70, 40)), []);
  assert.equal(bell.look(paint(paint(blank(), 0, 0, W, 70, 40), 100, 80, 40, 12)).length, 1);
});
