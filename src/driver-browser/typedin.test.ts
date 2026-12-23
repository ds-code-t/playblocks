// Which key brings a field's caret on to where a text goes on, and whether a text went in as it does by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caretKey, type Held } from './caret.ts';
import { wentIn } from './typedin.ts';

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
  assert.equal(caretKey(holds('____.__|'), true, true), 'ArrowLeft');
  assert.equal(caretKey(holds('4539| XXXX'), true, true), undefined);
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
    ['', 'red,green', 'green', true],
    ['', 'ada bo cid', 'cid', true],
    // Lost, turned, or none of it taken.
    ['', '2015550123', '(201) 55', false],
    ['', '5551234567', '+1 (555) 512-3467', false],
    ['+1 (555) 1|', '234567', '+1 (555) 12', false],
    ['+1 (555) |___-____', '1234567', '+1 (555) 123-456_', false],
    ['', '1234567.89', '126', false],
    ['', '12345', '54321', false],
    ['+1 (___) ___-____|', '5', '+1 (___) ___-____', false],
    ['', 'red,green', 'red', false],
  ] as const)
    assert.equal(wentIn(holds(had), text, holds(has)), is, `${had} + ${text} = ${has}`);
  const cut = holds('abc', { full: true });
  assert.equal(wentIn(holds(''), 'abcde', cut), true, 'as long as it may be');
  assert.equal(wentIn(holds(''), 'abcde', { ...cut, text: 'abd' }), false);
});
