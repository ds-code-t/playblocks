import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  betweenWords,
  keptBegun,
  keptShort,
  lettersIn,
  toldShort,
  useTextMask,
  valueSaid,
  valueShort,
} from './short.ts';

const KEY = 'Quokka-99-wombat-77';
afterEach(() => useTextMask((text) => text));

/** Every piece of the key, three letters or more. */
const pieces = Array.from({ length: KEY.length - 2 }, (_, i) => KEY.slice(i, i + 3));
/** A text cut at every place of the key: what is said holds all of it or no piece. */
function neverInside(say: (text: string) => string, around: (n: number) => string): void {
  for (let n = 0; n < 140; n++) {
    const said = say(around(n));
    if (!said.includes(KEY))
      assert.deepEqual(
        pieces.filter((p) => said.includes(p)),
        [],
        `${n}: ${said}`,
      );
  }
}
const words = (n: number) => 'word '.repeat(n).slice(0, n);

test('a text is cut between two words, wherever a word stands', () => {
  assert.equal(betweenWords('Your code is here', 40), 'Your code is here');
  assert.equal(betweenWords('Your code is here', 14), 'Your code is');
  assert.equal(betweenWords('Your code is here', 12), 'Your code is');
  neverInside(
    (t) => betweenWords(t, 80),
    (n) => `${words(n)} ${KEY} and more`,
  );
  neverInside(
    (t) => betweenWords(t, 80, 300),
    (n) => `${'y'.repeat(n)}${KEY}${'y'.repeat(60)}`,
  );
  // Data has no spaces: a word ends at its signs.
  neverInside(
    (t) => betweenWords(t, 80),
    (n) => `{"id":[${'1,'.repeat(n / 2)}2],"key":"${KEY}","name":"Ada"}`,
  );
  assert.equal(
    betweenWords(`a https://shop.test/?page=2&key=${KEY}`, 40),
    'a https://shop.test/?page=2&key=',
  );
});

test('a first word that is too long stands whole, or not at all', () => {
  assert.equal(betweenWords('k'.repeat(90), 80), '…');
  assert.equal(betweenWords(`${'k'.repeat(90)} next`, 80, 100), 'k'.repeat(90));
  assert.equal(betweenWords('k'.repeat(101), 80, 100), '…');
});

test('where a language writes no spaces it is cut anywhere but in a word of plain letters', () => {
  assert.equal(betweenWords('カ'.repeat(90), 80), 'カ'.repeat(80));
  neverInside(
    (t) => betweenWords(t, 80),
    (n) => `${'カ'.repeat(n + 1)}${KEY}です`,
  );
  // Never half of a sign that is written as two.
  assert.equal(betweenWords(`カ${'😀'.repeat(50)}`, 80), `カ${'😀'.repeat(39)}`);
});

test('what is told short has its secrets masked while they are whole', () => {
  useTextMask((text) => text.replaceAll(KEY, '******'));
  for (let n = 0; n < 140; n++) {
    const said = [
      toldShort(`${words(n)}${KEY} end`, 80),
      valueShort(`${'y'.repeat(n)}${KEY}`),
      valueShort({ note: [words(n), KEY], [KEY]: n }),
    ].join(' ');
    assert.deepEqual(
      pieces.filter((p) => said.includes(p)),
      [],
      said,
    );
  }
  assert.equal(toldShort(`${words(70)}${KEY} end`, 80), `${words(70)}****** end`);
});

test('what is kept to be looked for again stands whole where it holds a secret, else is cut between words', () => {
  const name = `${words(70)}correct horse battery`;
  assert.equal(keptShort(name, 80), `${words(70)}correct`);
  useTextMask((text) => text.replaceAll('correct horse', '******'));
  assert.equal(keptShort(name, 80), name);
  assert.equal(keptShort(words(70), 80), words(70));
});

test('what a page keeps of a long value says that it goes on', () => {
  useTextMask((text) => text);
  assert.equal(keptBegun(words(500)), words(500));
  const kept = keptBegun(`${words(495)}correct horse battery`);
  assert.equal(kept, `${words(495).trimEnd()}…`);
  assert.equal(keptBegun(`${KEY.repeat(200)} next`), '…');
  // Whole where it holds a secret, which is masked where the page is written.
  useTextMask((text) => text.replaceAll('correct horse', '******'));
  assert.match(keptBegun(`${words(495)}correct horse battery`), /battery$/);
});

test('a value is said as JSON says it, cut between its parts', () => {
  assert.equal(valueShort('Card "Visa"'), '"Card \\"Visa\\""');
  assert.equal(valueShort(words(100), 12), '"word word…"');
  assert.equal(valueShort({ a: 1, b: 'x' }), '{"a":1,"b":"x"}');
  assert.equal(valueShort([1000, 2000, 3000, 4000], 16), '[ 1000, 2000,…');
  assert.equal(valueShort(41), '41');
  assert.equal(valueShort(undefined), 'undefined');
  assert.equal(toldShort('short', 80), 'short');
});

test('a failed check says how long a value is that it cuts, and the end of one asked how it ends', () => {
  assert.equal(valueSaid(words(500)), JSON.stringify(words(500)));
  assert.equal(valueSaid(`${words(500)}more`), `"${words(499)}…" (504 letters)`);
  assert.equal(valueSaid([1, 'a']), '[1,"a"]');
  assert.match(valueSaid(Array(400).fill(7)), /^\[ 7, .*7,… \(400 items\)$/);
  assert.match(valueSaid({ note: words(600) }), /^\{ "note": "word .*… \(1 key\)$/);
  assert.match(valueSaid({ note: words(600), id: 4 }), /… \(2 keys\)$/);
  // One kept with its kind is the text it is written as.
  assert.equal(valueSaid({ toJSON: () => words(504) }), `"${words(499)}…" (504 letters)`);
  // A letter is one sign, as `is longer than` counts them.
  assert.equal(lettersIn('a😀é'), 3);
  assert.match(valueSaid('😀'.repeat(400)), / \(400 letters\)$/);
  assert.equal(valueSaid(`${words(600)}Ada gone`, true), `"…${words(490)}Ada gone" (608 letters)`);
  assert.equal(valueSaid('Ada gone', true), '"Ada gone"');
  useTextMask((text) => text.replaceAll(KEY, '******'));
  assert.equal(valueSaid(`${words(600)}${KEY}`), `"${words(499)}…" (606 letters)`);
  assert.match(valueSaid(`${words(600)}${KEY}`, true), / \*{6}" \(606 letters\)$/);
});

test('the end of a text is cut between two words too, wherever a word stands', () => {
  neverInside(
    (t) => toldShort(t, 80, true),
    (n) => `more and ${KEY} ${words(n)}`,
  );
  neverInside(
    (t) => toldShort(t, 80, true),
    (n) => `{"id":[2${',1'.repeat(n / 2)}],"key":"${KEY}","at":[2${',1'.repeat(n / 2)}]}`,
  );
  assert.equal(toldShort(`${'😀'.repeat(200)}`, 80, true), `…${'😀'.repeat(40)}`);
  assert.equal(toldShort(`Ada ${'k'.repeat(400)}`, 80, true), '…');
});
