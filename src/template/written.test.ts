import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret, maskJson } from './index.ts';
import { maskWhole } from './masking.ts';
import { type ReadBack, readings, readThrough, spacesAsOne, textsIn } from './written.ts';

const numbered = (as: (c: string) => string) => (s: string) => s.replace(/[&<>"'\u0080-\uffff]/g, as);
/** How a file writes a text. */
const WAYS: Record<string, (s: string) => string> = {
  JSON: (s) => JSON.stringify(s).slice(1, -1),
  'a locator in quotes': (s) => s.replace(/['\\]/g, '\\$&').replaceAll('\n', '\\n'),
  markup: (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  'an attribute': (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll("'", '&#39;'),
  'markup by numbers': numbered((c) => `&#${c.codePointAt(0)};`),
  'markup by numbers in hex': numbered((c) => `&#x${c.codePointAt(0)!.toString(16).toUpperCase()};`),
  'an address': encodeURIComponent,
  "a form's address": (s) => new URLSearchParams({ q: s }).toString().slice(2),
};
const VALUES = [
  'two words',
  'Fjord&Vex',
  "Mjol'rit",
  'Grz"olfin',
  'dom\\user',
  '\\"both',
  'a&lt;b"c',
  'at 50%41\\x',
  'über/é€ 9',
  'one\ntwo "3" lines',
  'a+b c\\/d"',
  "ends ' in one\\",
  `P&s"7<w 0>r'd\\é/€`,
];

/** The longest stretch of a text that is the value where it is read back, as it is written. */
function readIn(text: string, value: string): string {
  const sought = [value, readThrough(value)].map((v) => spacesAsOne({ text: v }).text);
  return [{ text }, ...readings(text)]
    .map(spacesAsOne)
    .flatMap(({ text: said, at }: ReadBack) =>
      sought.map((one) => {
        const i = said.indexOf(one);
        return i < 0 ? '' : text.slice(at ? at[i] : i, at ? at[i + one.length] : i + one.length);
      }),
    )
    .reduce((a, b) => (b.length > a.length ? b : a), '');
}

test('a value is known in each way a file writes it, one in another too: letter by letter, and read back', () => {
  for (const value of VALUES)
    for (const [first, write] of Object.entries({ 'as it is': (s: string) => s, ...WAYS }))
      for (const [then, over] of Object.entries({ 'as it is': (s: string) => s, ...WAYS })) {
        const way = `${JSON.stringify(value)}: ${first}, then ${then}`;
        const written = over(write(value));
        const text = `x: ${written}, y`;
        assert.equal(maskWhole(text, { value, anyCase: false }), 'x: ******, y', way);
        // A backslash at its end may be read with what stands after it: it alone would stay, and tells nothing.
        const read = readIn(text, value);
        const but = value.endsWith('\\') ? written.replace(/(?:\\|%5C)+$/, '') : written;
        assert.ok(read && written.startsWith(read) && but.length <= read.length, `${way}: ${read}`);
      }
  // JSON in JSON in an attribute, as a page's own data stands in one.
  const deep = WAYS['an attribute'](WAYS.JSON(WAYS.JSON('Grz"olfin')));
  assert.equal(maskWhole(`x="${deep}"`, { value: 'Grz"olfin', anyCase: false }), 'x="******"');
  assert.equal(readIn(`x="${deep}"`, 'Grz"olfin'), deep);
});

test('a text is read back only where something in it is written so, and a sign that stands for no letter stays', () => {
  for (const text of ['plain words, 50% & more; a+b', '%zz %C3 %FF &nothing; &#99999999; \\Users \\', ''])
    assert.deepEqual([...readings(text)], [], text);
  // Of what is written over and over, some levels: a text cannot make it go on for as long as it is.
  const t0 = performance.now();
  assert.equal([...readings(`%${'25'.repeat(100_000)}41`)].length, 5);
  assert.ok(performance.now() - t0 < 1000);
});

test('where two texts are compared, the sign a line begins with parts the words of a value as white space does', () => {
  const m = { value: 'Vqltz\nxumbr 31', anyCase: false };
  for (const sign of ['+', '-']) {
    const text = `${sign} preVqltz\n${sign} xumbr 31end`;
    assert.equal(maskWhole(text, m), `${sign} pre******end`);
    assert.equal(readIn(text, m.value), `Vqltz\n${sign} xumbr 31`);
  }
  assert.equal(readIn('well\n-known', 'well known'), '', 'a sign of a word is none');
  // Empty lines of a comparison, as many as there are, are read once.
  for (const line of ['\n+ ', '\n- ', '\n+', '\n-', '&amp;', '%2520', '\\\\n', '%5Cn', '&nbsp;', '\n\t'])
    for (const { value } of [m, { value: 'Vqltz "\' xumbr' }]) {
      const page = `Vqltz${line.repeat(3000)}.`;
      const t0 = performance.now();
      assert.equal(maskWhole(page, { value, anyCase: false }), page);
      assert.equal(readIn(page, value), '');
      assert.ok(performance.now() - t0 < 1000, `${JSON.stringify(line)}: ${performance.now() - t0} ms`);
    }
});

test('each text in quotes of a JSON text is found by its quotes, however long it is', () => {
  const texts = ['', 'a', '\\', 'a"', '"', '\\"', '\\\\', 'x\\\\"y', '\n"\\'];
  for (const space of [0, 2]) {
    const json = JSON.stringify({ texts, 'n"': [1, { '\\': null }] }, null, space);
    const found = [...textsIn(json)].map(([from, to]) => JSON.parse(json.slice(from, to)));
    assert.deepEqual(found, ['texts', ...texts, 'n"', '\\']);
  }
  assert.deepEqual([...textsIn('["a", "cut \\"')], [[1, 4]]);
  addSecret('Zq7"vault-9');
  // The engine has room for some ten million places it may go back to.
  const film = 'A\\"'.repeat(8_000_000);
  const json = (key: string) => JSON.stringify([film, key, 'end']);
  assert.ok(maskJson(json('of Zq7"vault-9')) === json('of ******'));
});
