// What stands in a text, and what is put in its place: by kind, by pattern and as plain words, in a text
// and in each text of a list or of keys and values.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findIn, putIn, type Sought } from './finding.ts';
import { compare, convert, neverFound, notAdded, plus, textOf, typeOf } from './index.ts';
import { memberOf } from './reading.ts';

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

test('a sign that says where a word may break is no letter of what is looked for', () => {
  const text = 'Super\u00adcali to ada@exam\u00adple.com, 1\u00ad2 \u00adof them';
  assert.deepEqual(words(text, 'Supercali'), ['Supercali']);
  assert.deepEqual(words(text, 'Super\u00adcali'), ['Supercali'], 'nor of the words that say what');
  assert.deepEqual(words(text, /Super\w+/), ['Supercali']);
  assert.deepEqual(words(text, { type: 'email' }), ['ada@example.com']);
  // What is put in its place takes the signs in it with it, and those beside it stay.
  assert.equal(marked(text, 'Supercali'), '<Supercali> to ada@exam\u00adple.com, 1\u00ad2 \u00adof them');
  assert.equal(marked(text, { type: 'integer' }), text.replace('1\u00ad2', '<12>'));
  // One that is looked for itself is found, and keys and lists hold their texts as they are.
  assert.equal(String(marked(text, /\u00ad/)).split('<').length, 5);
  assert.deepEqual(words('x {"a":"Su\u00adper"} x', { type: 'json' }), ['{"a":"Su\u00adper"}']);
  assert.equal(convert('1\u00ad2', 'number'), 12);
  assert.deepEqual(convert('{"a":"Su\u00adper"}', 'json'), { a: 'Su\u00adper' });
  assert.equal(convert('Super\u00adcali', 'text'), 'Super\u00adcali', 'text is as it is written');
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

test('an amount with no unit is a number: of what is counted and of money, of nothing else', () => {
  const sum = (v: unknown, by: unknown, sign: 1 | -1 = 1) => textOf(plus(v, by, sign));
  assert.equal(sum(5, 3, -1), '2');
  assert.equal(sum(convert('$40', 'money'), 2.5), '$42.50');
  // No noise of arithmetic is left in it.
  assert.equal(compare('is', plus(convert('$0.1', 'money'), 0.2, 1), convert('$0.3', 'money')), true);
  for (const [v, kind] of [
    ['3 days', 'duration'],
    ['2 MB', 'size'],
    ['5 cm', 'length'],
    ['10%', 'percentage'],
  ])
    assert.throws(() => sum(convert(v, kind), 2), /"2" is not added to/, kind);
  assert.equal(sum(convert('10%', 'percentage'), '5%'), '15%');
  assert.match(
    notAdded('{{d}}', 'duration', -1, { value: 1 })?.message ?? '',
    /"1" is not taken from a duration, which takes a duration/,
  );
});

test('numbers are added as they are written, and a whole sum that a number cannot hold is refused', () => {
  assert.equal(plus(0.1, 0.2, 1), 0.3);
  assert.equal(plus(1.1, 2.2, -1), -1.1);
  assert.equal(plus(9007199254740000, 991, 1), 9007199254740991);
  assert.throws(() => plus(9007199254740991, 2, 1), /has more digits than a number holds/);
  assert.throws(() => plus(1e21, 1, 1), /has more digits than a number holds/);
});

test('a date with an offset keeps it, and its parts are as it is written', () => {
  const late = convert('2026-12-31T23:30:00-08:00', 'date');
  const next = plus(late, '1 day', 1);
  assert.equal(textOf(next), '2027-01-01T23:30:00-08:00');
  assert.equal(textOf(plus(late, '2 months', 1)), '2027-02-28T23:30:00-08:00');
  assert.deepEqual(
    ['year', 'month', 'day'].map((m) => memberOf(late, m)),
    [2026, 12, 31],
  );
  assert.equal(compare('is', next, '2027-01-02T07:30:00Z'), true);
  // Months are counted on the day it is written on, not on that of UTC.
  const eve = convert('2026-01-30T23:30:00-08:00', 'date');
  assert.equal(textOf(plus(eve, '1 month', 1)), '2026-02-28T23:30:00-08:00');
  // A day no calendar has is refused, and so is one of a year past four digits.
  assert.throws(() => plus(convert('2026-12-10', 'date'), '100000000 days', 1), /year/);
  assert.throws(() => plus(convert('9999-12-31', 'date'), '1 day', 1), /year/);
});

test('what comes of a date is written as the date is: its time, midnight too, and no offset it does not say', () => {
  const sum = (v: string, by: string, sign: 1 | -1 = 1) => textOf(plus(convert(v, 'date'), by, sign));
  assert.equal(sum('2026-12-23T08:24', '1 day'), '2026-12-24T08:24:00');
  assert.equal(sum('2026-12-23 08:24:10', '1 hour'), '2026-12-23T09:24:10');
  assert.equal(sum('2026-12-23', '3 hours'), '2026-12-23T03:00:00');
  assert.equal(sum('2026-12-23', '1 day'), '2026-12-24');
  assert.equal(sum('2026-12-23T20:00Z', '4 hours'), '2026-12-24T00:00:00Z');
  assert.equal(sum('2026-12-23T20:00', '4 hours'), '2026-12-24T00:00:00');
  assert.equal(sum('2026-12-24T04:00:00+00:00', '4 hours', -1), '2026-12-24T00:00:00Z');
  assert.equal(sum('2026-12-23T20:00:00-08:00', '4 hours'), '2026-12-24T00:00:00-08:00');
  for (const by of ['1 day', '4 hours', '2 months'])
    for (const v of ['2026-12-23', '2026-12-23T20:00', '2026-12-23T20:00Z', '2026-12-23T20:00:00+05:30']) {
      const there = plus(convert(v, 'date'), by, 1);
      assert.equal(compare('is', convert(textOf(there), 'date'), there), true, `${v} plus ${by} reads back`);
      assert.equal(compare('is', plus(there, by, -1), convert(v, 'date')), true, `${v} plus and minus ${by}`);
    }
});

test('a length that is made of others is the same once it is written and read back', () => {
  for (const [v, by] of [
    ['2.5 cm', '3 px'],
    ['1 mm', '1 pt'],
    ['7 inches', '3 mm'],
  ] as const) {
    const sum = plus(convert(v, 'length'), by, 1);
    assert.equal(compare('is', convert(textOf(sum), 'length'), sum), true, `${v} plus ${by}: ${textOf(sum)}`);
  }
  assert.equal(compare('is', convert('96.0010px', 'length'), convert('96px', 'length')), false);
});
