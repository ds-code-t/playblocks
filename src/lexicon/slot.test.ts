// What fills a slot, by its kinds: a value of a type, the name of a thing, neither, or more than one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asKind, fillsSlot, type Slot } from './index.ts';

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
