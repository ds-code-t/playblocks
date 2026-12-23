import assert from 'node:assert/strict';
import { test } from 'node:test';
import { putDefinitions } from '../registry/index.ts';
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
  // One space is the space bar; an empty value is no key.
  assert.deepEqual(parseKeys(' '), [{ press: ' ' }]);
  assert.throws(() => parseKeys(''), /no key to press/);
});

// Keys by system.
test('Control is Control everywhere; shortcuts and the key block pick the keys for the system', async () => {
  const { resolveKeys, shortcutList, currentSystem } = await import('../driver/index.ts');
  const { keyGestures } = await import('./input.ts');
  const kit = { text: (v: string | undefined) => v ?? '' } as never;
  const keysToPress = (a: never) => keyGestures(a, kit).map((g) => ('keys' in g ? g.keys : ''))[0];
  assert.equal(resolveKeys('Control+A', undefined, 'mac'), 'Control+A');
  assert.equal(resolveKeys('Select all', undefined, 'mac'), 'Meta+A');
  assert.equal(resolveKeys('select ALL', undefined, 'windows'), 'Control+A');
  assert.equal(resolveKeys('Redo', undefined, 'windows'), 'Control+Y');
  assert.equal(resolveKeys('Redo', undefined, 'linux'), 'Control+Shift+Z');
  assert.ok(shortcutList().some((s) => s.name === 'Paste' && s.builtIn));
  // The profiles in force give shortcuts of their own, and switch one off.
  putDefinitions([
    { kind: 'shortcut', key: 'Submit form', parts: { mac: 'Meta+Enter', otherwise: 'Control+Enter' } },
    { kind: 'shortcut', key: 'Paste' },
  ]);
  assert.equal(resolveKeys('Submit form', undefined, 'linux'), 'Control+Enter');
  assert.deepEqual(
    ['Paste', 'Submit form'].map((n) => shortcutList().some((s) => s.name === n)),
    [false, true],
  );
  putDefinitions([]);
  // The key block: one slot per system, "otherwise" for the rest; a block with no slot for this
  // system presses nothing.
  const sys = currentSystem();
  const a = {
    word: 'press',
    keysBySystem: { mac: 'Meta+A', windows: 'Control+A', linux: 'Control+A' },
  } as never;
  assert.equal(keysToPress(a), sys === 'mac' ? 'Meta+A' : 'Control+A');
  const other = sys === 'mac' ? { windows: 'Copy' } : { mac: 'Copy' };
  assert.equal(keysToPress({ word: 'press', keysBySystem: other } as never), undefined);
  const named = { word: 'press', keysBySystem: { [sys === 'mac' ? 'mac' : sys]: 'Copy' } } as never;
  assert.equal(keysToPress(named), sys === 'mac' ? 'Meta+C' : 'Control+C');
});
