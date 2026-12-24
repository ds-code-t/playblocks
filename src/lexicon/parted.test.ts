// Where two long values part, told as the comparison sees the two and counted in them as they are, and where
// words stand that a text was not to hold.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { useTextMask } from '../registry/index.ts';
import { compare } from './compare.ts';
import { convert } from './index.ts';
import { partSaid, thereSaid } from './parted.ts';

const words = (n: number) => 'word '.repeat(n).slice(0, n);
const KEY = 'Quokka-99-wombat-77';
afterEach(() => useTextMask((text) => text));

test('two texts part where the comparison finds them to', () => {
  for (const [have, want, adverb, said] of [
    [`${words(700)}Ada`, `${words(700)}Bo`, undefined, 'from letter 701 on'],
    [`${words(700)}Ada`, words(699), undefined, 'from letter 700 on'],
    // What it passes over is no difference: a space more, a line break in front, a capital.
    [
      `${words(600)} ${words(100)}Ada`,
      `${words(700)}Bo`,
      undefined,
      'from letter 702 of the first and 701 of the second on',
    ],
    [
      `\n${words(700)}Ada`,
      `${words(700)}Bo`,
      undefined,
      'from letter 702 of the first and 701 of the second on',
    ],
    [`${words(600)}Word Ada`, `${words(605)}Bo`, 'loosely', 'from letter 606 on'],
    [`${words(600)}Word Ada`, `${words(605)}Bo`, undefined, 'from letter 601 on'],
    // Two spaces within what is said of them are not where they part.
    [
      `${words(100)} ${words(600)}Ada`,
      `${words(700)}Bo`,
      undefined,
      'from letter 702 of the first and 701 of the second on',
    ],
    [`${'😀'.repeat(400)}a`, `${'😀'.repeat(400)}b`, undefined, 'from letter 401 on'],
    // What is said of them tells them apart, or they are the same.
    [`Ada ${words(700)}`, `Bo ${words(700)}`, undefined, ''],
    ['Ada', words(700), undefined, ''],
    [`${words(700)} `, words(700), undefined, ''],
  ] as const) {
    assert.equal(partSaid(have, want, { adverb }), said && ` (they differ ${said})`, `${said}`);
    if (said) assert.equal(compare('is', have, want, { adverb }), false);
  }
  // Written with a line break, the breaks of the other count.
  const [have, want] = [`${words(700)}\nAda`, `${words(700)}\n\nBo`];
  assert.equal(partSaid(have, want), ' (they differ from letter 702 of the first and 703 of the second on)');
});

test('two lists part at an item, and keys and values at a key', () => {
  const rows = Array.from({ length: 900 }, (_, id) => ({ id, name: 'Ada' }));
  const other = rows.map((r) => (r.id === 700 ? { ...r, name: 'Bo' } : r));
  assert.equal(partSaid(rows, other), ' (they differ from item 701 on)');
  assert.equal(partSaid(rows, rows.slice(0, 800)), ' (they differ from item 801 on)');
  assert.equal(
    partSaid({ ok: true, rows }, { rows: other, ok: true }),
    ' (they differ in "rows", from item 701 on)',
  );
  assert.equal(
    partSaid({ note: `${words(700)}Ada`, id: 1 }, { note: `${words(700)}Bo`, id: 1 }),
    ' (they differ in "note", from letter 701 on)',
  );
  assert.equal(partSaid({ rows, id: 1 }, { rows, id: 2 }), ' (they differ in "id")');
  // Keys in another order, and the text one is written as, are no difference.
  assert.equal(
    partSaid(
      rows.map(({ id, name }) => ({ name, id })),
      JSON.stringify(other, null, 2),
    ),
    ' (they differ from item 701 on)',
  );
  assert.equal(partSaid(convert(JSON.stringify(rows), 'json'), other), ' (they differ from item 701 on)');
  // Two that are said whole show it.
  assert.equal(partSaid([1, 2], [1, 3]), '');
  assert.equal(partSaid(rows, rows), '');
});

test('the words a text was not to hold stand at a letter of it', () => {
  const text = `${words(300)}  ${words(400)}Ada Lane, ${words(300)}`;
  assert.equal(thereSaid(text, 'Ada  Lane'), ' (it is there from letter 703 on)');
  assert.equal(thereSaid(text, 'ada lane', { adverb: 'loosely' }), ' (it is there from letter 703 on)');
  assert.equal(thereSaid(text, /L[a-z]+e/), ' (it is there from letter 707 on)');
  // What is said of it shows them, or they are not there.
  assert.equal(thereSaid(text, 'word'), '');
  assert.equal(thereSaid('Ada Lane', 'Lane'), '');
  assert.equal(thereSaid(text, 'Bo'), '');
  assert.equal(thereSaid(text, ''), '');
  // Of a list the item, of keys and values the key: nobody is shown the letters of either.
  const names = Array.from({ length: 5000 }, (_, i) => (i === 3210 ? 'zed' : `n${i}`));
  assert.equal(thereSaid(names, 'zed'), ' (it is there in item 3211)');
  assert.equal(thereSaid(names, 'n2'), '');
  assert.equal(thereSaid({ first: text, note: 'zed' }, 'zed'), ' (it is there in "note")');
});

test('where two texts part, laid out in two ways, is where the first of them that differ begins', () => {
  const lines = Array.from({ length: 4000 }, (_, i) => `  row  ${i} is here`);
  for (const at of [900, 2500, 3999]) {
    const [a, b] = [[...lines], lines.map((l) => l.trim().replace('  ', ' '))];
    a[at] = `  row  ${at} is there`;
    const [upTo, other] = [a.slice(0, at), b.slice(0, at)].map((x) => x.join('\n').length + 1);
    const n = `  row  ${at} is `.length;
    const said = `from letter ${upTo! + n + 1} of the first and ${other! + n - 3 + 1} of the second on`;
    for (const adverb of [undefined, 'loosely'])
      assert.equal(partSaid(a.join('\n'), b.join('\n'), { adverb }), ` (they differ ${said})`, `${at}`);
  }
});

test('a secret tells nothing of itself where two part', () => {
  useTextMask((text) => text.replaceAll(KEY, '******'));
  assert.equal(partSaid(`${words(700)}${KEY}`, `${words(700)}******`), '');
  assert.equal(partSaid({ a: words(600), k: KEY }, { a: words(600), k: '******' }), '');
  // The letters are counted with the secret masked, as how long the text is said to be.
  assert.equal(
    partSaid(`${KEY} ${words(700)}Ada`, `${KEY} ${words(700)}Bo`),
    ' (they differ from letter 708 on)',
  );
  assert.equal(thereSaid(`${KEY} ${words(700)}Ada`, 'Ada'), ' (it is there from letter 708 on)');
  assert.equal(thereSaid(`${words(700)}${KEY}`, KEY), ' (it is there from letter 701 on)');
});
