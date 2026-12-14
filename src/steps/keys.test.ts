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

// Keys by system (Dan, voice, 2026-12-04 17:15 to 17:20, locked).
test('Control is Control everywhere; shortcuts and the key block pick the keys for the system', async () => {
  const { resolveKeys, shortcutList, defineShortcut, currentSystem } = await import('../driver/index.ts');
  const { keysToPress } = await import('./run.ts');
  const { parseLegacy, writeLegacySentence } = await import('./grammar.ts');
  assert.equal(resolveKeys('Control+A', undefined, 'mac'), 'Control+A');
  assert.equal(resolveKeys('Select all', undefined, 'mac'), 'Meta+A');
  assert.equal(resolveKeys('select ALL', undefined, 'windows'), 'Control+A');
  assert.equal(resolveKeys('Redo', undefined, 'windows'), 'Control+Y');
  assert.equal(resolveKeys('Redo', undefined, 'linux'), 'Control+Shift+Z');
  assert.ok(shortcutList().some((s) => s.name === 'Paste' && s.builtIn));
  defineShortcut('Submit form', { mac: 'Meta+Enter', otherwise: 'Control+Enter' });
  assert.equal(resolveKeys('Submit form', undefined, 'linux'), 'Control+Enter');
  // The key block in a sentence: one slot per system, "others" for the rest.
  const [a] = parseLegacy('press "Meta+A" for Mac, "Control+A" for Windows and Linux').actions;
  assert.deepEqual(a.keysBySystem, { mac: 'Meta+A', windows: 'Control+A', linux: 'Control+A' });
  assert.equal(
    writeLegacySentence(
      parseLegacy('press "Meta+W" for Mac, "Control+W" for others on the "Notes" Textbox').actions,
    ),
    'press "Meta+W" for Mac, "Control+W" for others on the "Notes" Textbox',
  );
  // A slot can name a shortcut too; a block with no slot for this system presses nothing.
  const sys = currentSystem();
  assert.equal(keysToPress(a), sys === 'mac' ? 'Meta+A' : 'Control+A');
  const [only] = parseLegacy(`press "Copy" for ${sys === 'mac' ? 'Windows' : 'Mac'}`).actions;
  assert.equal(keysToPress(only), undefined);
  const [named] = parseLegacy(
    `press "Copy" for ${sys === 'mac' ? 'Mac' : sys === 'windows' ? 'Windows' : 'Linux'}`,
  ).actions;
  assert.equal(keysToPress(named), sys === 'mac' ? 'Meta+C' : 'Control+C');
});
