import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longText, rowsToRun, table } from './values.ts';

test('a table: blank cells leave the field out; null and empty text stay', () => {
  // A hole is a blank cell, as in ['Bo', , ''].
  const holey: unknown[] = Object.assign([], { 1: '' });
  assert.deepEqual(table([['a', 'b'], [1, null], holey]), [{ a: 1, b: null }, { b: '' }]);
  assert.deepEqual(
    table(
      [
        ['a', 1, 2],
        ['b', 'x'],
      ],
      { header: 'side' },
    ),
    [{ a: 1, b: 'x' }, { a: 2 }],
  );
  assert.throws(() => table([['a', '']]), /column 2 has no name/);
  assert.throws(() => table([['a', 'a']]), /names a column twice/);
});

test('long text is literal; escapes, line endings, normalization and encodings are settings', () => {
  assert.equal(longText('a\\nb {{x}}'), 'a\\nb {{x}}');
  assert.equal(longText('a\\nb\\u00e9', { escapes: true }), 'a\nbé');
  assert.equal(longText('a\nb\r\nc', { lineEndings: 'crlf' }), 'a\r\nb\r\nc');
  assert.equal(longText('é', { normalize: 'NFC' }), 'é');
  assert.deepEqual([...longText('é', { encoding: 'utf-16be' })], [0x00, 0xe9]);
  assert.deepEqual([...longText('é', { encoding: 'latin1' })], [0xe9]);
  assert.throws(() => longText('€', { encoding: 'latin1' }), /no latin1 byte/);
  assert.equal(longText('Hi {{x}}', { references: (t) => t.replace('{{x}}', 'Ada') }), 'Hi Ada');
});

test('rows to run: numbers and ranges, counted from 1; a table row switched off is marked', () => {
  assert.equal(rowsToRun(''), undefined);
  assert.deepEqual([...rowsToRun('1 2 5 7-9')!], [1, 2, 5, 7, 8, 9]);
  assert.deepEqual([...rowsToRun('3,1')!], [3, 1]);
  assert.throws(() => rowsToRun('two'), /not a row number/);
  const t = table([['name'], ['Ada'], ['Bo']], { off: [2] });
  assert.deepEqual(t, [{ name: 'Ada' }, { name: 'Bo', $skip: true }]);
});
