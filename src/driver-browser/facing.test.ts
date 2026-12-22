// Which side of a card a person sees, from the styles alone: no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backsOf } from './facing.ts';

interface Shape {
  id: string;
  style: Record<string, string>;
  kids: Shape[];
  type: number;
}
const shape = (id: string, style: Record<string, string>, ...kids: Shape[]): Shape => ({
  id,
  type: 1,
  style: { transform: 'none', rotate: 'none', ...style },
  kids,
});
const flat = (s: Shape): Shape[] => [s, ...s.kids.flatMap(flat)];
/** The names of what is not drawn, and of what shows its back. */
const told = (s: Shape) => {
  const { gone, back } = backsOf(flat(s));
  const names = (set: ReadonlySet<Shape>) => [...set].map((x) => x.id).join(' ');
  return { gone: names(gone), back: names(back) };
};

/** `rotateY(180deg)` as Chrome gives it. */
const ROUND = 'matrix3d(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1)';
const side = { 'backface-visibility': 'hidden' };
const card = (style: Record<string, string>, ...more: Shape[]) =>
  shape(
    'page',
    {},
    shape(
      'card',
      { 'transform-style': 'preserve-3d', 'overflow-x': 'visible', 'overflow-y': 'visible', ...style },
      shape('front', side, shape('front words', {})),
      shape('back', { ...side, transform: ROUND }, shape('back words', {})),
      ...more,
    ),
  );

test('a card shows one side, and the other when it is turned round', () => {
  assert.deepEqual(told(card({})), { gone: 'back back words', back: 'back' });
  assert.equal(told(card({ transform: ROUND })).gone, 'front front words');
  assert.equal(told(card({ rotate: 'y 180deg' })).gone, 'front front words');
  assert.equal(told(card({ rotate: '1 0 0 180deg' })).gone, 'front front words');
  assert.equal(told(card({ rotate: '180deg' })).gone, 'back back words', 'turned in the plane of the screen');
  // Turned a quarter or less, it still shows its front.
  assert.equal(told(card({ rotate: 'y 80deg' })).gone, 'back back words');
  assert.equal(told(card({ rotate: 'y -100deg' })).gone, 'front front words');
  // Mirrored is not turned.
  assert.equal(told(card({ transform: 'matrix(-1, 0, 0, 1, 0, 0)' })).gone, 'back back words');
});

test('a card drawn flat turns as one: its own sides stay as they are', () => {
  const flatter: Record<string, string>[] = [
    { 'overflow-x': 'hidden' },
    { opacity: '0.9' },
    { 'transform-style': 'flat' },
  ];
  for (const style of flatter)
    assert.equal(told(card({ transform: ROUND, ...style })).gone, 'back back words');
  // Turned away as a whole, with all that is on it.
  assert.equal(
    told(card({ transform: ROUND, 'transform-style': 'flat', ...side })).gone,
    'card front front words back back words',
  );
  // What shares its space stands for itself.
  assert.equal(told(card({ transform: ROUND, ...side })).gone, 'card front front words');
});

test('a page that hides no back is not worked out', () => {
  assert.deepEqual(told(shape('page', {}, shape('x', { transform: ROUND }))), { gone: '', back: '' });
});
