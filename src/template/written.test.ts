import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret, maskJson, maskText } from './index.ts';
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

/** What the browser's own `RegExp.escape` and `CSS.escape` make of a text of these letters. */
const patternOf = (s: string) =>
  s.replace(/^[a-z\d]|[^\w.]/gi, (c) => `\\x${c.charCodeAt(0).toString(16)}`).replaceAll('.', '\\.');
/** Any sign as a style may write it, by its number. */
const styleOf = (s: string) => s.replace(/[&\s]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);
const selectorOf = (s: string) =>
  s.replace(/^\d|[^\w\u0080-\uffff-]/g, (c) => (/\d/.test(c) ? `\\3${c} ` : `\\${c}`));

test('a value is known as few write it: made into a pattern or a selector, in the address of an old page, in colours told as a text', () => {
  const VALUE = '7jord&Vexq-ü€ 31';
  addSecret(VALUE);
  const old = encodeURIComponent(VALUE).replaceAll('%C3%BC', '%FC').replaceAll('%E2%82%AC', '%80');
  const plain = VALUE.replace('€', 'e');
  const ways = {
    'an old address': [
      old,
      old.replace(/%../g, (c) => c.toLowerCase()),
      old.replaceAll('%20', '+'),
      encodeURIComponent(old),
    ],
    'a pattern': [patternOf(plain), JSON.stringify(patternOf(plain)).slice(1, -1)],
    'a selector': [selectorOf(VALUE), JSON.stringify(selectorOf(VALUE)).slice(1, -1)],
    'a style': [styleOf(VALUE), JSON.stringify(styleOf(VALUE)).slice(1, -1)],
    colours: [VALUE.replace('Vex', '\\x1b[7mVex\\x1b[27m'), VALUE.replace('Vex', '\\u001b[7mVex\\u001b[27m')],
    'colours themselves': [VALUE.replace('Vex', '\u001b[7mVex\u001b[27m')],
  };
  addSecret(plain);
  for (const [way, all] of Object.entries(ways))
    for (const written of all) {
      assert.equal(maskText(`x: ${written}, y`), 'x: ******, y', `${way}: ${written}`);
      // Whoever knows the hash alone reads a text without its colours (`ToldSecrets.maskIn`).
      if (way === 'colours themselves') continue;
      const read = readIn(`x: ${written}, y`, VALUE) || readIn(`x: ${written}, y`, plain);
      assert.equal(read, written, `${way}, read back`);
    }
  // An alphabet nothing names: of Russia, Greece, Japan, China, Taiwan and Korea.
  const pages = [
    [
      'Ключ 7Ж',
      ['%CA%EB%FE%F7%207%C6', '%eb%cc%c0%de+7%f6', '%8A%AB%EE%E7+7%86', '%25CA%25EB%25FE%25F7%25207%25C6'],
    ],
    ['κλειδί-3', ['%EA%EB%E5%E9%E4%DF-3']],
    // The second byte of a letter may be one of ASCII, as `X` is here, and is written as that.
    ['パスワード7鍵', ['%83p%83X%83%8F%81%5B%83h7%8C%AE', '%A5%D1%A5%B9%A5%EF%A1%BC%A5%C97%B8%B0']],
    ['密码模式9', ['%C3%DC%C2%EB%C4%A3%CA%BD9', '%25C3%25DC%25C2%25EB%25C4%25A3%25CA%25BD9']],
    ['密碼9功', ['%B1K%BDX9%A5%5C', '%B1K%BDX9%A5\\']],
    ['비밀7번호', ['%BA%F1%B9%D07%B9%F8%C8%A3']],
  ] as const;
  for (const [value, all] of pages) {
    addSecret(value);
    for (const written of [encodeURIComponent(value), ...all]) {
      const text = `/a?q=${written}&n=%C6%D0`;
      assert.equal(maskText(text), '/a?q=******&n=%C6%D0', `${value}: ${written}`);
      assert.equal(readIn(text, value), written, `${value}, read back`);
    }
    // In a long text what stands far from any such address is read once alone.
    const far = `${'/a?n=1 '.repeat(9000)}`;
    const long = `${far}/a?q=${all[0]}&n=2 ${far}${all[0]} ${far}`;
    const read = [...readings(long)].map((said) => said.text.length);
    assert.equal(readIn(long, value), all[0]);
    assert.ok(read.length > 12 && read.slice(3).every((n) => n < 20_000), String(read));
  }
  const page = 'C:\\x41 y, \\37 up, \\41 and \\x1b[7m, of %FC';
  assert.equal(maskText(page), page, 'a text with none of it stays as it is written');
});

test('a text is read back only where something in it is written so, and a sign that stands for no letter stays', () => {
  for (const text of ['plain words, 50% & more; a+b', '%zz %8 &nothing; &#99999999; \\Users \\', ''])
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
