// What fills a slot, by its kinds: a value of a type, the name of a thing, neither, or more than one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asKind, convert, fillsSlot, type Slot, typeOf, valueTypeNames, valueTypeTags } from './index.ts';

const slot = (kinds: Omit<Slot, 'written'>): Slot => ({ written: `'… {{x}}'`, ...kinds });
const fills = (v: unknown, kinds: Omit<Slot, 'written'>, asThing?: boolean) =>
  fillsSlot(v, slot(kinds), 'x', asThing);

test('a text is read as the kind a slot takes; what is no text is of it already', () => {
  assert.deepEqual(fills('5', { values: ['number'] }), { is: 'value', type: 'number' });
  assert.deepEqual(fills(5, { values: ['number'] }), { is: 'value', type: 'number' });
  assert.deepEqual(fills('Save', { things: ['Button'] }), { is: 'name', text: 'Save' });
  // No kind: any value.
  assert.deepEqual(fills([1], {}), { is: 'value' });
  for (const v of ['Save', '5', 5, [1]])
    assert.deepEqual(fills(v, { values: ['data'] }), { is: 'value', type: 'data' });
  assert.throws(() => fills('ten', { values: ['number'] }), /takes a number, and \{\{x\}\} holds "ten"/);
  assert.throws(() => fills(5, { values: ['text'] }), /takes a text, and \{\{x\}\} holds the number 5/);
  assert.throws(() => fills(5, { things: ['Button'] }), /takes a Button, and \{\{x\}\} holds the number 5/);
});

test('several kinds: the one that fits, the narrower of two where one is a variant of the other', () => {
  assert.deepEqual(fills('2026-12-24', { values: ['number', 'date'] }), { is: 'value', type: 'date' });
  assert.deepEqual(fills('5', { values: ['number', 'integer'] }), { is: 'value', type: 'integer' });
  assert.throws(() => fills('5', { values: ['number', 'text'] }), /a number and a text/);
  assert.throws(() => fills('5', { things: ['Row'], values: ['number'] }), /a number and the name of a Row/);
  // Where only a thing can stand, a text is its name.
  assert.deepEqual(fills('5', { things: ['Row'], values: ['number'] }, true), { is: 'name', text: '5' });
});

/** The kinds a slot takes, tags among them, as the grammar gives them. */
const by = (...kinds: string[]): Omit<Slot, 'written'> => {
  const each = kinds.map((kind) => ({
    kind,
    types: kind.startsWith('@')
      ? valueTypeNames().filter((n) => n !== 'data' && valueTypeTags(n).includes(kind.slice(1)))
      : [kind],
  }));
  return { values: [...new Set(each.flatMap((k) => k.types))], by: each };
};

test('a tag asks whether the value fits it, not which of its types it is', () => {
  const given = (v: unknown, ...kinds: string[]) => {
    const got = asKind(v, by(...kinds), 'x is');
    return [got, typeOf(got)];
  };
  // Several of them could be it: it stays what it is.
  assert.deepEqual(given('42', '@orderable'), ['42', undefined]);
  assert.deepEqual(given(42, '@orderable'), [42, 'number']);
  assert.deepEqual(given('Ada', '@sized'), ['Ada', undefined]);
  assert.deepEqual(given('{"a":1}', '@sized'), ['{"a":1}', undefined]);
  assert.deepEqual(given([1, 2], '@sized'), [[1, 2], 'structure']);
  assert.deepEqual(fills('42', by('@orderable')), { is: 'value' });
  // One of them and its variants could: it is read as that one.
  assert.equal(given('$5', '@orderable')[1], 'money');
  assert.equal(given('5 MB', '@orderable')[1], 'size');
  assert.equal(given('2026-12-24', '@dated')[1], 'date');
  assert.deepEqual(fills('2026-12-24', by('@dated')), { is: 'value', type: 'date' });
  // What has a type of its own keeps it.
  const dollars = convert('$5', 'dollar-sign');
  assert.equal(asKind(dollars, by('@orderable'), 'x is'), dollars);
  assert.deepEqual(fills(dollars, by('@orderable')), { is: 'value' });
  // What carries the tag in none of its types is refused, a number that a list could hold too.
  assert.throws(
    () => given('Ada', '@orderable'),
    /x is what carries @orderable \(a number, an integer, a duration and more\), and this is "Ada"/,
  );
  assert.throws(() => given(42, '@sized'), /what carries @sized \(a text, .*and this is the number 42/);
  assert.throws(() => given(42, '@dated'), /and this is the number 42$/);
  assert.throws(() => fills('Ada', by('@orderable')), /takes what carries @orderable .*holds "Ada"/);
});

test('a tag beside another kind: the narrower of the two, and refused where both fit', () => {
  const type = (v: unknown, ...kinds: string[]) => (fills(v, by(...kinds)) as { type?: string }).type;
  // A type that carries the tag is narrower than the tag.
  assert.equal(type('42', '@orderable', 'number'), 'number');
  assert.equal(type('$5', '@orderable', 'number'), 'money');
  assert.equal(type('Ada', '@orderable', 'text'), 'text');
  // `data` is wider than any.
  assert.equal(type('$5', 'data', '@orderable'), 'money');
  assert.equal(type(true, 'data', '@orderable'), 'data');
  assert.throws(
    () => type('42', '@orderable', 'text'),
    /takes one of its kinds, and \{\{x\}\} holds "42", which is a text and what carries @orderable/,
  );
  assert.throws(() => type('42', '@sized', 'number'), /which is a number and what carries @sized/);
  // Saved as what it is, it is no text besides.
  assert.equal(type(42, '@sized', 'number'), 'number');
  assert.equal(type(convert('5 MB', 'size'), 'size', 'text'), 'size');
  assert.equal(type(convert('5 MB', 'size'), '@orderable', 'text'), undefined);
});

test('filled with nothing: missing, an empty text, an empty list', () => {
  for (const v of [undefined, null, '', []])
    assert.throws(() => fills(v, { values: ['data'] }), /is not filled/, JSON.stringify(v) ?? 'undefined');
});

test('what a definition takes or gives is of the kind it says, or is refused by its name', () => {
  assert.equal(asKind('5', { values: ['number'] }, '$fee gives'), 5);
  assert.equal(asKind('red', { listed: ['red', 'blue'] }, '$fee gives'), 'red');
  assert.equal(asKind('', { values: ['number'], none: true }, '$fee gives'), '');
  assert.equal(asKind('Ada', { things: ['Row'], named: true }, '$fee gives'), 'Ada');
  assert.equal(asKind('Ada', { values: ['data'] }, '$fee gives'), 'Ada');
  // A bare number is a value of the kind too, with its members.
  assert.equal((asKind(5, { values: ['money'] }, '$fee gives') as { amount: number }).amount, 5);
  assert.equal(asKind(5, { values: ['number'] }, '$fee gives'), 5);
  // Where the thing itself is asked for, a text is none.
  assert.throws(() => asKind('Ada', { things: ['Row'] }, 'the buyer is'), {
    message: 'the buyer is a Row, and this is the text "Ada"',
    possibleCause: /its type says which it is \(the "Ada" Row\)/,
  });
  assert.equal(asKind('5', { things: ['Row'], values: ['number'] }, 'the buyer is'), 5);
  assert.throws(
    () => asKind('green', { listed: ['red', 'blue'] }, '$fee gives'),
    /^PbError: \$fee gives "red" or "blue", and this is "green"/,
  );
  assert.throws(
    () => asKind(undefined, { values: ['number'] }, '$fee gives'),
    /\$fee gives a number, and this is nothing/,
  );
});
