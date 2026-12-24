import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { ALPHABETS } from '../template/index.ts';
import { changedFile, changedText } from './textfile.ts';

const change = (text: string) =>
  text.replaceAll('Zq7ü', '**').replaceAll(/7\u20ac\u2013x|7\u0416\u0443\u043a|7\u03b1\u03b2/g, '**');

test('a text is changed in the letters it is written in, and bytes that are none stay', (t) => {
  const key = Buffer.from('Zq7ü');
  /** Bytes as they are, one after the other. */
  const all = (...parts: (string | number[] | Buffer)[]) =>
    Buffer.concat(parts.map((p) => Buffer.from(p as string)));
  const pairs = (text: string, lowLast = false) => {
    const bytes = Buffer.from(text, 'utf16le');
    return lowLast ? bytes.swap16() : bytes;
  };
  const old = (text: string) => Buffer.from(text, 'latin1');
  const list = 'NAME=a value of some letters\0'.repeat(300);
  const page = 'a line of a log\n'.repeat(400);
  const russian = '\u0441\u0442\u0440\u043e\u043a\u0430\n'.repeat(500);
  const cases: [string, Buffer, string | undefined, Buffer | undefined][] = [
    ['a text', all('é Zq7ü.'), undefined, all('é **.')],
    ['one without it', all('é Zq7'), undefined, undefined],
    ['a long text', all('é '.repeat(5000), key), undefined, all('é '.repeat(5000), '**')],
    // Two bytes a letter, with a mark or in what says it is a text, and cut in the middle of one.
    ['two bytes a letter', pairs('\ufeffé Zq7ü'), '', pairs('\ufeffé **')],
    ['the low one last', pairs('\ufeffé Zq7ü', true), '', pairs('\ufeffé **', true)],
    ['cut in a pair', all(pairs('\ufeffé Zq7ü'), 'a'), '', all(pairs('\ufeffé **'), 'a')],
    ['with no mark', pairs('é Zq7ü'), 'text/plain', pairs('é **')],
    ['with no mark, the low one last', pairs('é Zq7ü', true), 'text/plain', pairs('é **', true)],
    // An alphabet of its own, whatever the file is called.
    ['an old alphabet', old('é Zq7ü'), 'text/csv', old('é **')],
    ['one with more signs', old('a 7\x80\x96x \x81'), 'text/csv', old('a ** \x81')],
    ['one of Russia', old('\xe4\xe0 7\xc6\xf3\xea \x98'), 'text/csv', old('\xe4\xe0 ** \x98')],
    ['another of Russia', old('\xc4\xc1 7\xf6\xd5\xcb'), undefined, old('\xc4\xc1 **')],
    [
      'one of Greece, with bytes it has no letter for',
      old('\xd2 7\xe1\xe2 \xaa\xff'),
      '',
      old('\xd2 ** \xaa\xff'),
    ],
    ['one of no kind', old('é Zq7ü'), 'application/octet-stream', old('é **')],
    ['with no mark, of no kind', pairs(`${page}é Zq7ü`), undefined, pairs(`${page}é **`)],
    ['that, the low one last', pairs(`${page}é Zq7ü`, true), undefined, pairs(`${page}é **`, true)],
    ['that, in Russian', pairs(`${russian}Zq7ü`), undefined, pairs(`${russian}**`)],
    // Bytes in it that are no letter, one that reads as a letter that stands for such a byte among them.
    ['one zero', all('a Zq7ü', [0], 'b\n'), undefined, all('a **', [0], 'b\n')],
    ['a list parted by zeros', all(list, key), undefined, all(list, '**')],
    ['zeros in front of a log', all(Buffer.alloc(9000), key), 'text/plain', all(Buffer.alloc(9000), '**')],
    ['cut in a letter', all('é \uf7a0 Zq7ü ', [0xe2, 0x82]), '', all('é \uf7a0 ** ', [0xe2, 0x82])],
    ['begun in one', all([0xac, 0xff], page, key), '', all([0xac, 0xff], page, '**')],
    ['both alphabets', all('Zq7ü ', old('Zq7ü')), undefined, all('** **')],
    // What is no text.
    ['a film', all([1, 0, 255], key), 'video/webm', undefined],
    [
      'a sound',
      Buffer.from(Int16Array.from({ length: 4000 }, (_, i) => 3000 * Math.sin(i / 9)).buffer),
      undefined,
      undefined,
    ],
    ['a long film', all(Buffer.alloc(5000), key), undefined, undefined],
    ['a film behind a text', all(page, Buffer.alloc(900, 1), [0], key), undefined, undefined],
    ['a picture of one colour', all('BM', [0], Buffer.alloc(5000, 200), key), 'image/bmp', undefined],
    ['a PDF', all('%PDF-1.7\n%', [0xe2, 0xe3], page, key), 'application/pdf', undefined],
    ['a packed sheet', all('PK', [3, 4, 20, 0, 6, 0], key), 'application/vnd.openxmlformats', undefined],
  ];
  const file = join(tempDir(t, 'pb-textfile-'), 'any');
  for (const [what, bytes, kind, want] of cases) {
    assert.deepEqual(changedText(bytes, change, kind), want, what);
    writeFileSync(file, bytes);
    assert.deepEqual(changedFile(file, change, kind), want, `${what}, in a file`);
  }
  // Nor is one that is no text looked through, which takes its time by its length.
  for (const [what, bytes, kind] of cases.filter(([name]) => /^a (?:sound|long film|film behind)/.test(name)))
    changedText(bytes, () => assert.fail(`${what} is read`), kind);
});

/** Texts as programs of Japan, China, Taiwan and Korea write them, `**` where the secret stood. */
const PAIRS: Record<string, [text: number[], secret: number[]]> = {
  // \u540d=\u9d5d7\u9ad9.
  shift_jis: [
    [0x96, 0xbc],
    [0x8c, 0xae, 0x37, 0xfb, 0xfc],
  ],
  // \u540d=\u9d5d7\u9ce5.
  'euc-jp': [
    [0xcc, 0xbe],
    [0xb8, 0xb0, 0x37, 0xc4, 0xbb],
  ],
  // \u540d=\u5bc67\u7801.
  gbk: [
    [0xc3, 0xfb],
    [0xc3, 0xdc, 0x37, 0xc2, 0xeb],
  ],
  // \u540d=\u5bc67\u78bc.
  big5: [
    [0xa6, 0x57],
    [0xb1, 0x4b, 0x37, 0xbd, 0x58],
  ],
  // \uba85=\ube447\ubc88.
  'euc-kr': [
    [0xb8, 0xed],
    [0xba, 0xf1, 0x37, 0xb9, 0xf8],
  ],
};

test('a text of two bytes a letter in an old alphabet is read in it, and what stays is written back byte for byte', () => {
  const secret = /\u9375(?:7\u9ad9|7\u9ce5)|\u5bc67(?:\u7801|\u78bc)|\ube447\ubc88/g;
  for (const [name, [word, key]] of Object.entries(PAIRS)) {
    const line = [...word, 0x3d, ...word, 0x20, 0x0a];
    const bytes = (...parts: number[][]) => Buffer.from([...Array(40).fill(line).flat(), ...parts.flat()]);
    // Bytes that are no letter come back too: a first one with no second, one that no alphabet has.
    for (const [ends, kind] of [
      [[], undefined],
      [[0x20, word[0]], 'text/csv'],
      [[0x20, 0xff, 0x0a], ''],
    ] as const)
      assert.deepEqual(
        changedText(bytes(word, key, [...ends]), (text) => text.replaceAll(secret, '**'), kind),
        bytes(word, [0x2a, 0x2a], [...ends]),
        `${name}, ${ends}`,
      );
  }
  // A letter that Shift JIS has twice is known whichever of the two a program writes, and comes back as it stood.
  const twice = (of: number[], n = [0x96, 0xbc]) => Buffer.from([...n, ...of, ...n]);
  for (const of of [
    [0xed, 0xe4],
    [0xfb, 0x43],
  ]) {
    assert.deepEqual(
      changedText(twice(of), (text) => text.replaceAll('\u540d', 'n')),
      twice(of, [0x6e]),
    );
    assert.deepEqual(
      changedText(twice(of), (text) => text.replaceAll('\u6df8', '*')),
      twice([0x2a]),
    );
  }
  const both = [0xed, 0xe4, 0xfb, 0x43, 0xed, 0xe4];
  assert.deepEqual(
    changedText(twice(both), (text) => text.replaceAll('\u540d', 'n')),
    twice(both, [0x6e]),
  );
  // So does one that an alphabet of China has once as a byte and once as two, in either order.
  const euro = [0x80, 0xa2, 0xe3, 0x41, 0xa2, 0xe3, 0x80];
  for (const these of [euro, euro.slice(1), euro.slice(4)])
    assert.deepEqual(
      changedText(Buffer.from([0xc3, 0xfb, ...these]), (text) => text.replaceAll('\u540d', 'n')),
      Buffer.from([0x6e, ...these]),
    );
  // A text of Europe is read in none of them.
  let read = 0;
  const german = Buffer.from(
    'Sch\xf6ne Gr\xfc\xdfe aus K\xf6ln, da\xdf es sp\xe4ter w\xe4rmer wird.\n'.repeat(20),
    'latin1',
  );
  changedText(german, (text) => (read++, text));
  assert.equal(read, 1 + ALPHABETS.length - Object.keys(PAIRS).length);
});

test('any bytes come back as they were in each way they are read', () => {
  let of = 7;
  const next = () => (of = (Math.imul(of, 1103515245) + 12345) >>> 0) >>> 16;
  for (let n = 0; n < 200; n++) {
    const bytes = Buffer.from(Array.from({ length: 300 }, next));
    const back = changedText(bytes, (text) => `${text}.`, 'text/plain')!;
    assert.deepEqual(back.subarray(0, 300), bytes);
  }
});
