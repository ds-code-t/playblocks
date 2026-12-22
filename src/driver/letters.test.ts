// One rule for the letters a style draws, used by both readers of a page and by its change log.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { styledLetters } from './letters.ts';

test('a text reads as its style draws it', () => {
  assert.equal(styledLetters('pay now', 'uppercase'), 'PAY NOW');
  assert.equal(styledLetters('straße', 'uppercase'), 'STRASSE');
  assert.equal(styledLetters('PAY Now', 'lowercase'), 'pay now');
  assert.equal(styledLetters("one two-three don't élan 3rd", 'capitalize'), "One Two-Three Don't Élan 3rd");
  assert.equal(styledLetters('Pay now', 'none'), 'Pay now');
  assert.equal(styledLetters('Pay now', ''), 'Pay now');
});

test('the change log and the reader in the page carry the same function', () => {
  const body = (file: string) => {
    const text = readFileSync(join(import.meta.dirname, file), 'utf8');
    const at = text.indexOf('styledLetters = ');
    assert.ok(at > 0, file);
    return text.slice(at, text.indexOf('\n', text.indexOf('b.toUpperCase()', at))).replace(/\s+/g, ' ');
  };
  for (const file of ['../watch/observer.ts', '../driver-browser/inpage.ts'])
    assert.equal(body(file), body('letters.ts'), file);
});
