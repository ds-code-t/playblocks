// One rule for the letters a style draws, used by both readers of a page and by its change log.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { contentWords, styledLetters } from './letters.ts';

test('a text reads as its style draws it', () => {
  assert.equal(styledLetters('pay now', 'uppercase'), 'PAY NOW');
  assert.equal(styledLetters('straße', 'uppercase'), 'STRASSE');
  assert.equal(styledLetters('PAY Now', 'lowercase'), 'pay now');
  assert.equal(styledLetters("one two-three don't élan 3rd", 'capitalize'), "One Two-Three Don't Élan 3rd");
  assert.equal(styledLetters('Pay now', 'none'), 'Pay now');
  assert.equal(styledLetters('Pay now', ''), 'Pay now');
  // A dot for each letter a person counts, whatever case the style gives it.
  assert.equal(styledLetters('4e\u0301 9', 'uppercase disc'), '••••');
  assert.equal(styledLetters('ab', 'none circle') + styledLetters('ab', 'none square'), '◦◦■■');
});

test('the words a style draws are those its `content` says, where a script can tell', () => {
  const el = { getAttribute: (name: string) => (name === 'data-n' ? '3' : null) } as unknown as Element;
  assert.equal(contentWords(el, '"3 new"'), '3 new');
  assert.equal(contentWords(el, 'attr(data-n) " new"'), '3 new');
  assert.equal(contentWords(el, String.raw`"say \"hi\" \\ bye"`), String.raw`say "hi" \ bye`);
  // What a screen reader says in its place is not drawn, and neither is a picture's address.
  assert.equal(contentWords(el, '"x" / "Close"'), 'x');
  assert.equal(contentWords(el, 'url("dot.png")'), '');
  assert.equal(contentWords(el, '"Step " counter(n) ". "'), undefined);
  assert.equal(contentWords(el, 'open-quote'), undefined);
});

test('the change log and the reader in the page carry the same functions', () => {
  const body = (file: string, name: string, end: string) => {
    const text = readFileSync(join(import.meta.dirname, file), 'utf8');
    const at = text.indexOf(`${name} = `);
    assert.ok(at > 0, file);
    return text.slice(at, text.indexOf('\n', text.indexOf(end, at))).replace(/\s+/g, ' ');
  };
  for (const [file, name, end] of [
    ['../watch/observer.ts', 'styledLetters', 'b.toUpperCase()'],
    ['../driver-browser/inpage.ts', 'styledLetters', 'b.toUpperCase()'],
    ['../driver-browser/inpage.ts', 'contentWords', 'return out;'],
  ] as const)
    assert.equal(body(file, name, end), body('letters.ts', name, end), `${name} in ${file}`);
});
