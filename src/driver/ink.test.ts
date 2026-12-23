// One rule for whether words are in ink, asked by the reader of a page and by the keeper of how it stood.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inInk, strengthOf, type WordsStyle } from './ink.ts';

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

test('words are in ink by their colour, their line, their shadow or the ground in their shape', () => {
  const plain: WordsStyle = {
    fill: 'rgb(0, 0, 0)',
    line: '0px',
    shadow: 'none',
    clip: 'border-box',
    ground: 'rgba(0, 0, 0, 0)',
    picture: 'none',
  };
  const none = { ...plain, fill: 'rgba(0, 0, 0, 0)' };
  const ink = (...styles: Partial<WordsStyle>[]) =>
    inInk(
      styles.map((s) => ({ ...none, ...s })),
      0.05,
      strengthOf,
    );
  assert.equal(ink(plain), true);
  assert.equal(ink({}), false);
  assert.equal(ink({ fill: 'rgba(0, 0, 0, 0.03)' }), false);
  assert.equal(ink({ line: '1px' }), true);
  assert.equal(ink({ shadow: 'rgba(0, 0, 0, 0.5) 0px 0px 5px' }), true);
  assert.equal(ink({ shadow: 'rgba(0, 0, 0, 0) 0px 0px 5px' }), false);
  assert.equal(ink({ clip: 'text', picture: 'linear-gradient(red, blue)' }), true);
  assert.equal(ink({ clip: 'text', ground: 'rgb(0, 0, 128)' }), true);
  assert.equal(ink({ clip: 'text' }), false);
  assert.equal(ink({ ground: 'rgb(0, 0, 128)' }), false, 'a ground that is not cut is under them');
  // A ground round them is cut to their shape too; its line and its colour are none of theirs.
  assert.equal(ink({}, { clip: 'text', ground: 'rgb(0, 0, 128)' }), true);
  assert.equal(ink({}, plain, { line: '1px' }), false);
  assert.equal(ink(), true, 'nothing is known of them');
});
