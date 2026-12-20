import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserKey } from './gesture.ts';

test('browser key names in any letter case become the names the browser knows', () => {
  for (const [given, want] of [
    ['capslock', 'CapsLock'],
    ['CAPSLOCK', 'CapsLock'],
    ['cApSlOcK', 'CapsLock'],
    ['numlock', 'NumLock'],
    ['scrolllock', 'ScrollLock'],
    ['escape', 'Escape'],
    ['ENTER', 'Enter'],
    ['f13', 'F13'],
    ['F24', 'F24'],
    ['control+f15', 'Control+F15'],
    ['Shift+tab', 'Shift+Tab'],
  ])
    assert.equal(browserKey(given), want, given);
  // A name it does not know stays as given (the driver then reports E_INPUT).
  assert.equal(browserKey('Frobnicate'), 'Frobnicate');
});
