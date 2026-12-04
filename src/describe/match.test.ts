import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDescription } from './index.ts';
import { formatDescription } from './parse.ts';
import { namePattern, normalizeText, textMatches } from './match.ts';

test('one set of match modes: normal, any case, exact, letters (Dan, 2026-12-03)', () => {
  assert.ok(textMatches('  Pay\tnow  please ', 'Pay now please'));
  assert.ok(!textMatches('pay now', 'Pay now'));
  assert.ok(textMatches('PAY  NOW', 'pay now', 'ignore-case'));
  assert.ok(!textMatches('Pay  now', 'Pay now', 'exact'));
  assert.ok(textMatches('Pay now', 'Pay now', 'exact'));
  assert.ok(textMatches('Pay-now!', 'Paynow', 'letters'));
  assert.ok(textMatches('Total: 12 items', 'items', 'normal', 'ends'));
});

test('the line-break rule: line breaks count only when the expected text has one', () => {
  // No line break expected: wrapping on the page doesn't matter.
  assert.ok(textMatches('Order\nconfirmed', 'Order confirmed'));
  assert.ok(textMatches('Order \r\n\n  confirmed', 'order confirmed', 'ignore-case'));
  // A line break expected: it must line up; the spaces around it are tidied.
  assert.ok(textMatches('Line one  \n   Line two', 'Line one\nLine two'));
  assert.ok(!textMatches('Line one Line two', 'Line one\nLine two'));
  assert.equal(normalizeText('a \n\n b', 'normal', true), 'a\nb');
  // Exact keeps everything as written.
  assert.ok(!textMatches('a\nb', 'a b', 'exact'));
});

test('element names follow their quotes, and are written back with them', () => {
  assert.equal(parseDescription(`the 'save' Button`).mode, 'ignore-case');
  assert.equal(parseDescription('the `Save` Button').mode, 'exact');
  assert.equal(parseDescription('the ~Save~ Button').mode, 'letters');
  assert.equal(parseDescription('the "Save" Button').mode, undefined);
  assert.equal(formatDescription(parseDescription(`the 'save' Button`)), `the 'save' Button`);
  assert.equal(formatDescription(parseDescription('the `Save` Button')), 'the `Save` Button');
  assert.ok(namePattern('Save now', 'normal').test('Save   now'));
  assert.ok(!namePattern('Save', 'normal').test('save'));
  assert.ok(namePattern('Save', 'ignore-case').test('SAVE'));
  assert.ok(namePattern('Save', 'letters').test('Sa-ve!'));
});
