import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineMeaning, resetDefinitions } from './definitions.ts';
import { compare } from './compare.ts';
import { seeText, textMatches } from './text.ts';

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

test('an adverb whose meaning is code matches texts by that code', (t) => {
  const compare = (h: string, w: string) => h.normalize('NFD').replace(/\p{M}/gu, '') === w;
  defineMeaning('modifier:accent-blindly', { compare }, { from: 'a test' });
  t.after(resetDefinitions);
  assert.ok(textMatches('Café', 'Cafe', 'accent-blindly'));
});

test('of an adverb, a pattern takes the spacing and whether case counts, never which signs count', () => {
  const holds = (have: string, want: RegExp, adverb?: string) => compare('is', have, want, { adverb });
  assert.equal(holds('Order  R-7', /Order R-\d/), true);
  assert.equal(holds('Order R-7', /order r-\d/), false);
  for (const adverb of ['loosely', 'alphanumerically']) {
    assert.equal(holds('Order R-7', /Order R-\d/, adverb), true, adverb);
    assert.equal(holds('Order R-7', /order r-\d/, adverb), true, adverb);
  }
  assert.equal(holds('Order  R-7', /Order R-\d/, 'precisely'), false);
  assert.equal(holds('Order  R-7', /Order {2}R-\d/, 'precisely'), true);
});
