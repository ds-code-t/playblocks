// A key pressed in the window has the names a command's key may be given in (`windowKey`), on every keyboard.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { windowKey } from './tables.ts';

interface Press {
  key: string;
  code: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  /** AltGr is held. */
  third?: boolean;
}
const SCRIPT = readFileSync(new URL('./site/keys.js', import.meta.url), 'utf8');
/** The reader of keys in a window of this system. */
function keysOn(platform: string) {
  const window = { navigator: { platform } } as unknown as {
    pbKeys: { names(e: object, typing?: boolean): string[]; is(e: object, name: string): boolean };
  };
  runInNewContext(SCRIPT, { window });
  return window.pbKeys;
}
const [pbKeys, onMac] = [keysOn('Win32'), keysOn('MacIntel')];
const eventOf = (p: Press) => ({ ...p, getModifierState: (k: string) => k === 'AltGraph' && !!p.third });
const names = (p: Press, typing = false, keys = pbKeys) => [...keys.names(eventOf(p), typing)];

const [ctrlKey, altKey, shiftKey, metaKey] = [true, true, true, true];
const PRESSES: [who: string, press: Press, names: string[]][] = [
  ['US', { key: 's', code: 'KeyS', ctrlKey }, ['Ctrl+S']],
  ['US, Caps Lock', { key: 'S', code: 'KeyS', ctrlKey }, ['Ctrl+S']],
  ['US', { key: 'Y', code: 'KeyY', ctrlKey, shiftKey }, ['Ctrl+Shift+Y']],
  ['US', { key: '!', code: 'Digit1', shiftKey }, ['Shift+1', '!']],
  ['US', { key: '!', code: 'Digit1', altKey, shiftKey }, ['Alt+Shift+1', 'Alt+!']],
  ['US', { key: '4', code: 'Digit4', altKey }, ['Alt+4']],
  ['US', { key: '?', code: 'Slash', shiftKey }, ['?']],
  ['US', { key: ' ', code: 'Space', shiftKey, altKey }, ['Alt+Shift+Space']],
  ['US', { key: 'F6', code: 'F6', shiftKey }, ['Shift+F6']],
  ['US', { key: 'Enter', code: 'Enter', ctrlKey }, ['Ctrl+Enter']],
  ['US', { key: '1', code: 'Numpad1', ctrlKey }, ['Ctrl+1']],
  ['Dvorak', { key: "'", code: 'KeyQ', ctrlKey }, ["Ctrl+'"]],
  ['French', { key: '&', code: 'Digit1' }, ['1', '&']],
  ['French', { key: '1', code: 'Digit1', shiftKey }, ['Shift+1']],
  ['French', { key: 'é', code: 'Digit2', altKey }, ['Alt+2']],
  ['French', { key: 'a', code: 'KeyQ', ctrlKey }, ['Ctrl+A']],
  ['German', { key: 'z', code: 'KeyY', ctrlKey }, ['Ctrl+Z']],
  ['German', { key: 'ö', code: 'Semicolon', ctrlKey }, ['Ctrl+Ö']],
  ['German, AltGr', { key: '@', code: 'KeyQ', third: true }, ['@']],
  ['German, AltGr', { key: '{', code: 'Digit7', third: true }, ['{']],
  ['Polish, AltGr', { key: 'ą', code: 'KeyA', third: true }, ['Ą']],
  ['Russian', { key: 'ы', code: 'KeyS', ctrlKey }, ['Ctrl+Ы', 'Ctrl+S']],
  ['Russian', { key: 'Н', code: 'KeyY', ctrlKey, shiftKey }, ['Ctrl+Shift+Н', 'Ctrl+Shift+Y']],
  ['Greek', { key: 'κ', code: 'KeyK', ctrlKey }, ['Ctrl+Κ', 'Ctrl+K']],
  ['a Mac', { key: 'k', code: 'KeyK', metaKey }, ['Ctrl+K']],
  ['a Mac', { key: '˙', code: 'KeyH', altKey }, ['Alt+˙', 'Alt+H']],
  ['a Mac', { key: 'å', code: 'KeyA', altKey }, ['Alt+Å', 'Alt+A']],
  ['a Mac', { key: 'Dead', code: 'KeyE', altKey }, ['Alt+Dead', 'Alt+E']],
  ['a Mac', { key: '¡', code: 'Digit1', altKey }, ['Alt+1', 'Alt+¡']],
];

test('a press has the names of the key on every keyboard, the nearest first', () => {
  for (const [who, press, want] of PRESSES) assert.deepEqual(names(press), want, `${who}: ${press.code}`);
  // Each is a name the program gives a key.
  for (const [who, press, want] of PRESSES)
    for (const name of want)
      if (!/Dead/.test(name)) assert.equal(windowKey(name), name, `${who}: ${press.code}`);
});

test('in a field, a sign Alt types is what the person types; a letter of another script is a key there too', () => {
  assert.deepEqual(names({ key: '@', code: 'KeyL', altKey }, true), ['Alt+@']);
  assert.deepEqual(names({ key: 'ы', code: 'KeyS', ctrlKey }, true), ['Ctrl+Ы', 'Ctrl+S']);
  assert.deepEqual(names({ key: 'ั', code: 'KeyY', ctrlKey }, true), ['Ctrl+ั', 'Ctrl+Y'], 'a Thai mark');
  assert.ok(pbKeys.is(eventOf({ key: 'я', code: 'KeyZ', ctrlKey, shiftKey }), 'Ctrl+Shift+Z'));
  assert.ok(!pbKeys.is(eventOf({ key: 'я', code: 'KeyZ', ctrlKey, shiftKey }), 'Ctrl+Z'));
});

test('on a Mac, what Alt types with a digit in a field is typed there, and is its command outside one', () => {
  for (const [who, press, sign] of [
    ['British', { key: '#', code: 'Digit3', altKey }, 'Alt+#'],
    ['British', { key: '€', code: 'Digit2', altKey }, 'Alt+€'],
    ['Spanish', { key: '@', code: 'Digit2', altKey }, 'Alt+@'],
    ['Russian', { key: '$', code: 'Digit4', altKey }, 'Alt+$'],
    ['US', { key: '⁄', code: 'Digit1', altKey, shiftKey }, 'Alt+⁄'],
  ] as const) {
    const digit = `Alt+${'shiftKey' in press ? 'Shift+' : ''}${press.code.slice(-1)}`;
    assert.deepEqual(names(press, true, onMac), [sign], `${who}: ${sign} in a field`);
    assert.deepEqual(names(press, false, onMac), [digit, sign], `${who}: ${sign} outside one`);
  }
  // With Ctrl or Cmd nothing is typed, and on Windows Alt with a digit types nothing.
  const press = { key: '3', code: 'Digit3', altKey };
  assert.deepEqual(names({ ...press, metaKey }, true, onMac), ['Ctrl+Alt+3']);
  assert.deepEqual(names(press, true), ['Alt+3']);
  assert.deepEqual(names({ key: 'é', code: 'Digit2', altKey }, true), ['Alt+2'], 'French');
});
