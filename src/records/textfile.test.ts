import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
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
