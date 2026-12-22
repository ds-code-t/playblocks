// What stands in a text, and what is put in its place: by kind, by pattern and as plain words, in a text
// and in each text of a list or of keys and values.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findIn, putIn, type Sought } from './finding.ts';
import { convert, neverFound, notAdded, plus, textOf, typeOf } from './index.ts';

const words = (value: unknown, what: Sought) => findIn(value, what).map((x) => x.text);
/** Every one found, put in brackets. */
const marked = (value: unknown, what: Sought) =>
  putIn(
    value,
    findIn(value, what).map((at) => ({ at, text: `<${at.text}>` })),
  );

test('a kind of value, a pattern with a group and without, and plain words', () => {
  const text = 'R-17 to 85003, R-9 to 10001.';
  assert.deepEqual(words(text, { type: 'zip-code' }), ['85003', '10001']);
  assert.deepEqual(words(text, /R-\d+/), ['R-17', 'R-9']);
  assert.deepEqual(words(text, /R-(\d+)/), ['17', '9'], 'the one group is what is looked for');
  assert.deepEqual(words(text, /r-\d/i), ['R-1', 'R-9']);
  assert.deepEqual(words('a.b a.b axb', 'a.b'), ['a.b', 'a.b'], 'words are no pattern');
  assert.deepEqual(words('aaa', /x*/), [], 'nothing at all is never found');
});

test('what is found is put anew where it stands, and nothing else of the text moves', () => {
  assert.equal(marked('to 85003, or  10001 ', { type: 'zip-code' }), 'to <85003>, or  <10001> ');
  assert.equal(marked('R-17, R-9', /R-(\d+)/), 'R-<17>, R-<9>');
  // Each stands where it stood, whatever is longer or shorter before it.
  const text = 'a-a-a';
  const at = findIn(text, 'a');
  assert.equal(
    putIn(text, [
      { at: at[0], text: '' },
      { at: at[2], text: 'long' },
    ]),
    '-a-long',
  );
});

test('keys, values and lists are looked through text by text, and keep their shape', () => {
  const order = { to: 'AZ 85003', lines: ['10001', { zip: '85701' }], count: 2, open: true, note: null };
  assert.deepEqual(words(order, { type: 'zip-code' }), ['85003', '10001', '85701']);
  assert.deepEqual(marked(order, { type: 'zip-code' }), {
    to: 'AZ <85003>',
    lines: ['<10001>', { zip: '<85701>' }],
    count: 2,
    open: true,
    note: null,
  });
  assert.equal(order.to, 'AZ 85003', 'the value looked in is not changed');
  const due = convert('2026-12-12', 'date');
  assert.deepEqual(words({ due }, /\d{4}/), ['2026'], 'a date is looked through as it is written');
});

test('a kind nothing says how to write, and one any text is, are never found', () => {
  assert.equal(neverFound('zip-code'), undefined);
  assert.equal(neverFound('integer'), undefined, 'a variant is written as its parent is');
  assert.match(neverFound('text') ?? '', /any text is text/);
  assert.match(neverFound('mask') ?? '', /nothing says how a mask is written/);
});

test('an amount is added by the kind of its left side, or it is said why not', () => {
  const sum = (v: unknown, by: unknown, sign: 1 | -1 = 1) => plus(v, by, sign);
  assert.equal(textOf(sum(convert('2026-01-31', 'date'), '1 month')), '2026-02-28');
  assert.equal(typeOf(sum(convert('$40', 'money'), 5)), 'money');
  assert.equal(sum(5, '3'), 8);
  assert.throws(() => sum('2026-01-31', '3 days'), /nothing is added to "2026-01-31": it is text/);
  assert.throws(() => sum(convert('2026-01-31', 'date'), 3), /"3" is not added to a date, which takes/);
  // What the line alone says is told before any value is there.
  assert.equal(notAdded('{{d}}', 'date', 1), undefined);
  assert.equal(notAdded('{{d}}', 'date', 1, { value: '3 days' }), undefined);
  assert.match(
    notAdded('{{e}}', 'email', -1)?.message ?? '',
    /nothing is taken from \{\{e\}\}: an email takes nothing/,
  );
});
