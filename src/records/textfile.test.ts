import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { changedFile, changedText } from './textfile.ts';

const change = (text: string) => text.replaceAll('Zq7ü', '**');

test('a text is changed in the letters it is written in, and bytes that are none stay', (t) => {
  const cases: [string, Buffer, string | undefined, Buffer | undefined][] = [
    ['a text', Buffer.from('é Zq7ü.'), undefined, Buffer.from('é **.')],
    ['one without it', Buffer.from('é Zq7'), undefined, undefined],
    ['two bytes a letter', Buffer.from('\ufeffé Zq7ü', 'utf16le'), '', Buffer.from('\ufeffé **', 'utf16le')],
    ['an alphabet of its own', Buffer.from('é Zq7ü', 'latin1'), 'text/csv', Buffer.from('é **', 'latin1')],
    ['bytes of no kind', Buffer.from('é Zq7ü', 'latin1'), 'application/octet-stream', undefined],
    ['bytes', Buffer.concat([Buffer.from([0]), Buffer.from('Zq7ü')]), 'text/plain', undefined],
    ['a long film', Buffer.concat([Buffer.alloc(5000), Buffer.from('Zq7ü')]), undefined, undefined],
    [
      'a long text',
      Buffer.from(`${'é '.repeat(5000)}Zq7ü`),
      undefined,
      Buffer.from(`${'é '.repeat(5000)}**`),
    ],
  ];
  const file = join(tempDir(t, 'pb-textfile-'), 'any');
  for (const [what, bytes, kind, want] of cases) {
    assert.deepEqual(changedText(bytes, change, kind), want, what);
    writeFileSync(file, bytes);
    assert.deepEqual(changedFile(file, change, kind), want, `${what}, in a file`);
  }
});
