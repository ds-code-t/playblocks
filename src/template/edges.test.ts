// What a text shows of a masked value at its ends, where no mask of the whole finds it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edgesOf } from './index.ts';

const KEY = 'Kv7-ab12Cd34ef56-9Zx';
const of = (...values: string[]) => edgesOf(values.map((value) => ({ value, anyCase: false })));
/** A text with each part of the key in it as `_`. */
const shown = (text: string, telling: 'seen' | 'said' = 'seen', ...values: string[]): string => {
  let out = '';
  let done = 0;
  for (const { from, to } of of(KEY, ...values)(text, telling)) {
    out += `${text.slice(done, from)}<>`;
    done = to;
  }
  return out + text.slice(done);
};

test('a picture shows a part of a value where a text ends with how it begins, whatever signs stand behind', () => {
  for (const [text, as] of [
    ['Your key: Kv7', 'Your key: <>'],
    ['Kv7-ab12|', '<>|'],
    ['Kv7-a\u2022\u2022\u2022\u2022\u2022', '<>\u2022\u2022\u2022\u2022\u2022'],
    ['KeyKv7-ab1', 'Key<>'],
    ['KV7-AB1', '<>'],
    // In groups, as a page writes a long one.
    ['Kv7a b12C d', '<>'],
    ['Kv7a b', '<>'],
    // How it ends, as a text that is written from there begins.
    ['56-9Zx', '<>'],
    // Round and round.
    ['x Kv7-ab12Cd34ef56-9Z', '<> <>'],
    ['ab12Cd34ef56-9Zx and Kv7', '<> and <>'],
  ])
    assert.equal(shown(text!), as);
  for (const text of [
    KEY,
    `Key ${KEY}`,
    'Kv',
    'MyKv7',
    'kv7',
    'Kv7 is the first of them',
    'x9Zx',
    '\u2022\u2022\u2022\u2022 6-9Zx',
    'Kv7, a, b',
    '',
  ])
    assert.equal(shown(text), text);
  // A word that a value begins with is taken for it in a picture.
  assert.equal(shown('Under the Sun', 'seen', 'Sunshine1'), 'Under the <>');
  assert.equal(shown('Sunday', 'seen', 'Sunshine1'), 'Sunday');
});

test('a text somebody reads loses a part only where it says itself that it is one', () => {
  for (const text of ['Your key: Kv7-ab12', 'item Kv7', '56-9Zx', 'Under the Sun', 'Kv7-ab **bold**'])
    assert.equal(shown(text, 'said', 'Sunshine1'), text);
  assert.equal(shown('Kv7-ab12\u25cf\u25cf\u25cf', 'said'), '<>\u25cf\u25cf\u25cf');
  assert.equal(shown('key Kv7a b1** ****', 'said'), 'key <>** ****');
  assert.equal(shown('Zx - Kv7-ab12Cd34ef56-9', 'said'), '<> - <>');
  assert.equal(shown('Zx - Kv7-ab12Cd34ef5', 'said'), 'Zx - Kv7-ab12Cd34ef5', 'some of it is not there');
});
