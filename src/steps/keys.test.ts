import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseKeys } from './keys.ts';

test('key expressions: sequences, chords, holds and nested holds', () => {
  assert.deepEqual(parseKeys('Control+A Backspace'), [{ press: 'Control+A' }, { press: 'Backspace' }]);
  assert.deepEqual(parseKeys('control[a b]'), [
    { down: 'Control' },
    { press: 'a' },
    { press: 'b' },
    { up: 'Control' },
  ]);
  assert.deepEqual(parseKeys('CONTROL+SHIFT[A ALT[B]]'), [
    { down: 'Control' },
    { down: 'Shift' },
    { press: 'A' },
    { down: 'Alt' },
    { press: 'B' },
    { up: 'Alt' },
    { up: 'Shift' },
    { up: 'Control' },
  ]);
  assert.deepEqual(parseKeys('arrow_down enter F5 space'), [
    { press: 'ArrowDown' },
    { press: 'Enter' },
    { press: 'F5' },
    { press: ' ' },
  ]);
  assert.deepEqual(parseKeys('Shift++'), [{ press: 'Shift++' }]);
  assert.throws(() => parseKeys('Control[A'), /not closed/);
  assert.throws(() => parseKeys('A]'), /no "\[" before it/);
  assert.throws(() => parseKeys('Ctlr+A'), /unknown key "Ctlr"/);
});
