// One rule for whether words are in ink, asked by the reader of a page and by the keeper of how it stood.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inksOf, strengthOf, type WordsStyle } from './ink.ts';

test('a colour is as strong as it is written, in each way a browser writes one', () => {
  const strengths = {
    'rgb(0, 0, 0)': 1,
    'rgba(0, 0, 0, 0)': 0,
    'rgba(0, 0, 0, 0.03)': 0.03,
    'oklch(0.5 0.1 200)': 1,
    'oklch(0.5 0.1 200 / 0.4)': 0.4,
    'color(srgb 1 0 0 / 0)': 0,
    'color(srgb 1 0 0 / 40%)': 0.4,
  };
  for (const [colour, strength] of Object.entries(strengths))
    assert.equal(strengthOf(colour), strength, colour);
});

/** A style by short names of its properties. */
const NAMES = {
  fill: '-webkit-text-fill-color',
  line: '-webkit-text-stroke-width',
  lined: '-webkit-text-stroke-color',
  shadow: 'text-shadow',
  clip: 'background-clip',
  ground: 'background-color',
  picture: 'background-image',
  size: 'background-size',
  position: 'position',
  transform: 'transform',
  rotate: 'rotate',
  moves: 'will-change',
} as const;
type Short = Partial<Record<keyof typeof NAMES, string>>;
const NONE = 'rgba(0, 0, 0, 0)';
const RED = 'rgb(255, 0, 0)';
const styleOf = (s: Short): WordsStyle => {
  const plain: Required<Short> = {
    fill: NONE,
    line: '0px',
    lined: 'rgb(0, 0, 0)',
    shadow: 'none',
    clip: 'border-box',
    ground: NONE,
    picture: 'none',
    size: 'auto',
    position: 'static',
    transform: 'none',
    rotate: 'none',
    moves: 'auto',
  };
  const all = Object.entries({ ...plain, ...s });
  return Object.fromEntries(all.map(([k, v]) => [NAMES[k as keyof typeof NAMES], v])) as WordsStyle;
};
const inks = (...styles: Short[]) => inksOf(styles.map(styleOf), 0.05, strengthOf);

test('words are drawn in their colour, their line, their shadow and the ground in their shape', () => {
  assert.deepEqual(inks({ fill: RED }), [RED]);
  assert.deepEqual(inks({}), []);
  assert.deepEqual(inks({ fill: 'rgba(0, 0, 0, 0.03)' }), []);
  assert.deepEqual(inks({ line: '1px', lined: RED }), [RED]);
  assert.deepEqual(inks({ line: '1px', lined: NONE }), [], 'a line in no colour');
  assert.deepEqual(inks({ line: '0px', lined: RED }), []);
  assert.deepEqual(inks({ fill: 'rgb(255, 255, 255)', line: '1px', lined: RED }), [
    'rgb(255, 255, 255)',
    RED,
  ]);
  assert.deepEqual(inks({ shadow: 'rgba(0, 0, 0, 0.5) 0px 0px 5px' }), ['rgba(0, 0, 0, 0.5)']);
  assert.deepEqual(inks({ shadow: 'rgba(0, 0, 0, 0) 0px 0px 5px' }), []);
  assert.deepEqual(inks({ shadow: `${RED} -9999px 0px 0px` }), [], 'a shadow thrown off the page');
  assert.deepEqual(inks({ shadow: `rgb(0, 0, 0) 0px -9999px 0px, ${RED} 1px 1px 2px` }), [RED]);
  assert.deepEqual(inks({ clip: 'text', picture: `linear-gradient(${NONE}, ${RED})` }), [RED]);
  assert.deepEqual(inks({ clip: 'text', picture: `linear-gradient(${NONE}, ${NONE})` }), []);
  assert.deepEqual(inks({ clip: 'text', picture: 'url("wood.png")' }), ['anything']);
  assert.deepEqual(inks({ clip: 'border-box, text', ground: RED }), [RED]);
  assert.deepEqual(inks({ clip: 'text' }), []);
  assert.deepEqual(inks({ ground: RED }), [], 'a ground that is not cut is under them');
  assert.deepEqual(inksOf([], 0.05, strengthOf), ['anything'], 'nothing is known of them');
});

test('a ground that is not rolled out yet draws nothing', () => {
  const rolled = (size: string) => inks({ clip: 'text', picture: `linear-gradient(${RED}, ${RED})`, size });
  for (const size of ['0px', '0% 100%', '100% 0px']) assert.deepEqual(rolled(size), [], size);
  for (const size of ['auto', 'cover', '50% 100%', '100px 10%', '0px 100%, 100% 100%'])
    assert.deepEqual(rolled(size), [RED, RED], size);
});

test('a ground round them is cut to their shape too, but for a part that stands apart from it', () => {
  const round = { clip: 'text', ground: RED };
  assert.deepEqual(inks({}, round), [RED]);
  assert.deepEqual(inks({ position: 'relative' }, {}, round), [RED]);
  assert.deepEqual(inks({}, { fill: RED, line: '1px' }), [], 'its line and its colour are none of theirs');
  for (const apart of [
    { position: 'absolute' },
    { position: 'fixed' },
    { transform: 'matrix(1, 0, 0, 1, 0, 3)' },
    { rotate: '3deg' },
    { moves: 'transform, opacity' },
  ]) {
    assert.deepEqual(inks(apart, round), [], JSON.stringify(apart));
    assert.deepEqual(inks({}, apart, round), [], JSON.stringify(apart));
    assert.deepEqual(inks({ ...apart, ...round }), [RED], 'the whole of it stands apart');
  }
});
