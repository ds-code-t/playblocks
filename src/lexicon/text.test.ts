import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineMeaning, resetDefinitions } from './definitions.ts';
import { namePattern, seeText, textMatches } from './text.ts';

test('each comparing adverb sees text its own way: tidied, any case, as written, letters only', () => {
  assert.ok(textMatches('  Pay\tnow  please ', 'Pay now please'));
  assert.ok(!textMatches('pay now', 'Pay now'));
  assert.ok(textMatches('PAY  NOW', 'pay now', 'loosely'));
  assert.ok(!textMatches('Pay  now', 'Pay now', 'literally'));
  assert.ok(textMatches('Pay now', 'Pay now', 'precisely'));
  assert.ok(textMatches('Pay-now!', 'Paynow', 'alphanumerically'));
  assert.ok(textMatches('Total: 12 items', 'items', undefined, 'ends with'));
});

test('the line-break rule: line breaks count only when the expected text has one', () => {
  assert.ok(textMatches('Order\nconfirmed', 'Order confirmed'));
  assert.ok(textMatches('Order \r\n\n  confirmed', 'order confirmed', 'loosely'));
  assert.ok(textMatches('Line one  \n   Line two', 'Line one\nLine two'));
  assert.ok(!textMatches('Line one Line two', 'Line one\nLine two'));
  assert.equal(seeText('a \n\n b', undefined, true), 'a\nb');
  assert.ok(!textMatches('a\nb', 'a b', 'literally'));
});

test('a name pattern compares by each adverb, and an adverb whose meaning is code names nothing', (t) => {
  assert.ok(namePattern('Save now').test('Save   now'));
  assert.ok(!namePattern('Save').test('save'));
  assert.ok(namePattern('Save', 'loosely').test('SAVE'));
  assert.ok(namePattern('Save', 'alphanumerically').test('Sa-ve!'));
  assert.ok(namePattern('Sa', 'loosely', 'starts with').test('save'));
  // One no engine makes a pattern of is refused, saying how long it is.
  assert.ok(namePattern('k'.repeat(10_000)).test('k'.repeat(10_000)));
  assert.throws(() => namePattern('k'.repeat(300_000)), /a name of 300000 letters: 10000 is the most/);
  const compare = (h: string, w: string) => h.normalize('NFD').replace(/\p{M}/gu, '') === w;
  defineMeaning('modifier:accent-blindly', { compare }, { from: 'a test' });
  t.after(resetDefinitions);
  assert.ok(textMatches('Café', 'Cafe', 'accent-blindly'));
  assert.throws(() => namePattern('Cafe', 'accent-blindly'), /no way of seeing text/);
});
