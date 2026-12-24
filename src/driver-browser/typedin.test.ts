// Which key brings a field's caret on to where a text goes on, whether a text went in as it does by hand, and what a
// field holds that writes it its own way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caretKey, type Held } from './caret.ts';
import { isEmpty, isItsOwn, unitOf, wentIn } from './ownway.ts';

/** A field that holds a text, its caret where the `|` stands (two of them: what is chosen), or at its end. */
function holds(text: string, more: Partial<Held> = {}): Held {
  const [a = '', b, c] = text.split('|');
  const to = c === undefined ? a.length : a.length + b!.length;
  return { text: a + (b ?? '') + (c ?? ''), at: [a.length, to], full: false, line: true, ...more };
}
const last = process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End';

test('the caret goes to the end, or to the blank of a mask that did not put it there itself', () => {
  for (const [field, placed, key] of [
    [holds(''), false, undefined],
    [holds('na|me'), false, 'End'],
    [holds('na|me', { line: false }), false, last],
    // No kind but a text tells where it stands.
    [{ ...holds('long.name__of@example.com'), at: undefined }, false, 'End'],
    [holds('+1 (___) ___-____|'), false, 'ArrowLeft'],
    [holds('+|1 (___) ___-____'), false, 'ArrowRight'],
    [holds('+1 (|___) ___-____'), false, undefined],
    [holds('|+1 (___) ___-____|'), false, 'ArrowLeft'],
    // Its script hears the click: a mask that fills from the right.
    [holds('____.12|'), true, undefined],
    [holds('____.__|'), true, undefined],
    // A person's, but where a mask put the caret there.
    [holds('user_|_first'), false, 'End'],
    [holds('123|___'), true, undefined],
    [holds('Name: ______|', { line: false }), false, last],
    [holds('  /  /  |'), false, undefined],
  ] as const)
    assert.equal(caretKey(field, placed), key, JSON.stringify([field.text, field.at, placed]));
  // Once a mask took nothing, its blank is gone to all the same, and no other place.
  const masked = { unit: '', masked: true };
  assert.equal(caretKey(holds('____.__|'), true, masked), 'ArrowLeft');
  assert.equal(caretKey(holds('4539| XXXX'), true, masked), undefined);
  // The same where a person wrote them only with nothing of a person's there; and in front of a unit.
  assert.equal(caretKey(holds('a__b|'), false, masked), 'ArrowLeft');
  assert.equal(caretKey(holds('a__b|'), false, { unit: '', masked: false }), undefined);
  for (const [text, key] of [
    ['12 kg|', 'ArrowLeft'],
    ['1|2 kg', 'ArrowRight'],
    ['12| kg', undefined],
    ['12 lb|', undefined],
  ] as const)
    assert.equal(caretKey(holds(text), false, { unit: ' kg', masked: false }), key, text);
  // Written from right to left, the arrows go the other way.
  assert.equal(caretKey(holds('(___) ___|', { rtl: true }), false), 'ArrowRight');
  assert.equal(caretKey(holds('+|1 (___) ___', { rtl: true }), false), 'ArrowLeft');
});

test('a text is in as by hand, or it was lost or turned by a mask', () => {
  for (const [had, text, has, is] of [
    ['', 'Ada', 'Ada', true],
    ['Invoice__c|', '2', 'Invoice__c2', true],
    ['4539 |____', '1488', '4539 1488', true],
    ['', '1234.5', '$1,234.50', true],
    ['0.00|', '5', '0.05', true],
    ['', 'café olé', 'cafe ole', true],
    // A field of digits, one that hands tags on, one that is full.
    ['', '1a23', '123', true],
    ['12|', 'abc', '12', true],
    ['', 'red,green', 'green', true],
    ['', 'ada bo cid', 'cid', true],
    ['', 'Red/Green', 'green', true],
    // A box for one letter keeps the last.
    ['3|', '6', '6', true],
    ['6|', '6', '6', true],
    // Zeros a person wrote, as far as there is room.
    ['0.00|', '0.05', '0.05', true],
    // A unit stands behind the number, whether it stood there before or behind the caret.
    [' kg|', '1234', '1 234 kg', true],
    ['12 kg|', '34', '1,234 kg', true],
    ['$12|', '34', '$1,234', true],
    // Dots, as many as there are letters.
    ['', 'ab!', '•••', true],
    ['****|', 'ef', '******', true],
    ['***-**-6|', '789', '***-**-6789', true],
    // Lost, turned, or none of it taken.
    ['', '2015550123', '(201) 55', false],
    ['', '5551234567', '+1 (555) 512-3467', false],
    ['+1 (555) 1|', '234567', '+1 (555) 12', false],
    ['+1 (555) |___-____', '1234567', '+1 (555) 123-456_', false],
    ['', '1234567.89', '126', false],
    ['', '12345', '54321', false],
    ['+1 (___) ___-____|', '5', '+1 (___) ___-____', false],
    ['', 'red,green', 'red', false],
    ['Bo|', ' Bo', 'Bo', false],
    ['', 'ada.lovelace', 'lovelace', false],
    ['Ada|', 'x', 'x', false],
    ['12 kg|', '34', '1.20 kg', false],
    ['12 kg|', '34', '342 kg', false],
    ['12 kg|', 'ab', 'ab12 kg', false],
    ['Ada|', '12', '12Ada', false],
    ['', 'abcd', '•••', false],
    ['', 'abcd', '••x•', false],
    ['****|', 'ef', '**', false],
    // The dots of a mask are its blanks.
    ['(|•••) •••', '555123', '(555) 1••', false],
  ] as const)
    assert.equal(wentIn(holds(had), text, holds(has)), is, `${had} + ${text} = ${has}`);
  const cut = holds('abc', { full: true });
  assert.equal(wentIn(holds(''), 'abcde', cut), true, 'as long as it may be');
  assert.equal(wentIn(holds(''), 'abcde', { ...cut, text: 'abd' }), false);
  assert.equal(wentIn(holds('0012|'), '3456', holds('001234', { full: true })), true, 'its zeros count');
  assert.equal(wentIn(holds(''), '12345', holds('••••', { full: true })), true);
});

test('a number goes on in front of the unit that stands behind it', () => {
  for (const [held, text, unit] of [
    ['12 kg', '34', ' kg'],
    [' kg', '1,234.5', ' kg'],
    ['10%', '5', '%'],
    ['12 €', '5', ' €'],
    ['+1 (', '555', ''],
    ['$', '5', ''],
    ['12', '34', ''],
    ['12 kg', 'ab', ''],
    ['Ada', '12', ''],
  ] as const)
    assert.equal(unitOf(held, text), unit, held);
});

test('a field holds a text its own way, or another', () => {
  for (const [text, value, is] of [
    ['Ada', 'ADA', true],
    ['05', '5', true],
    ['5.50', '5.5', true],
    ['05', '5 kg', true],
    ['+15551234567', '(555) 123-4567', true],
    ['a12', '12', true],
    ['Bob3', 'Bob', true],
    ['1234', '••••', true],
    ['12345', '12', false],
    ['Small', 'S', false],
    ['0.05', '5', false],
    ['15551234567', '(555) 123-4567', false],
    ['abc', '0', false],
    ['1234', '•••', false],
    ['abc', '', false],
  ] as const)
    assert.equal(isItsOwn(text, holds(value)), is, `${text} in ${value}`);
  assert.equal(isItsOwn('12345', holds('123', { full: true })), true, 'as long as it may be');
  assert.equal(isItsOwn('555123', holds('(•••) •••'), '(•••) •••'), false, 'the blanks of a mask');
});

test('a field is empty with the signs of its mask, not with a text', () => {
  for (const [left, before, is] of [
    ['', 'Ada', true],
    ['+1 (', '+1 (555) 1', true],
    ['+1 (', '+1 (', true],
    ['+1', '+1', true],
    ['ID-', 'ID-', true],
    [' kg', ' kg', true],
    ['0', '0', true],
    ['0.00', '0.00', true],
    ['0 kg', '0 kg', true],
    ['+1 (___) ___-____', '+1 (___) ___-____', true],
    ['NR 2026-____/A', 'NR 2026-____/A', true],
    ['12', '12', false],
    ['1', '3', false],
    ['12 Oak St', '12 Oak St', false],
    ['(555) 123-4567', '(555) 123-4567', false],
    ['(•••) •••', '(•••) •••', true],
  ] as const)
    assert.equal(isEmpty(left, before), is, `${left}, of ${before}`);
});
