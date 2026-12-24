// What a page made known of a secret in part is masked in its own test alone, and Chrome's trace of a failure
// loses what is told after it was written, a line at a time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { addSecret } from '../template/index.ts';
import type { StampedEvent } from './events.ts';
import { maskedPerfTrace, perfTraceHolds } from './perftrace.ts';
import { cutInPage, cutInRow, ShownParts } from './shownparts.ts';
import { hashSecret, toldOf } from './told.ts';

const event = (e: object): StampedEvent => ({ type: 'secrets', at: 0, step: '', part: true, ...e });

test('how a secret begins is masked from the letter on that a test told, and what a page made of one', () => {
  const parts = new ShownParts();
  assert.equal(parts.maskIn('You typed sec_live_Kx'), 'You typed sec_live_Kx');
  parts.learn(event({ ...toldOf(['sec_l', 'sec_li']), begun: { of: hashSecret('sec_live'), least: 5 } }));
  assert.equal(parts.maskIn('sec_li, sec_l, sec_ and section'), '******, ******, sec_ and section');
  assert.equal(parts.told.learned, 1);
  parts.learn(event(toldOf(['4539'])));
  assert.equal(parts.maskIn('ends in 4539'), 'ends in ******');
  assert.equal(parts.told.learned, 2);
});

test('of a value this process knows itself how it begins is found between tags and in groups too', () => {
  addSecret('4539148803436467');
  const parts = new ShownParts();
  const said = 'Card <b>4539</b>148, 4539 14, 45 39 1';
  assert.equal(parts.maskIn(said), said);
  const begun = (least: number) =>
    parts.learn(event({ ...toldOf([]), begun: { of: hashSecret('4539148803436467'), least } }));
  begun(6);
  assert.equal(parts.maskIn(said), 'Card <b>******</b>, ******, 45 39 1');
  // One that is told again from fewer letters on is masked from there.
  begun(4);
  assert.equal(parts.maskIn(said), 'Card <b>******</b>, ******, ******');
  begun(5);
  assert.equal(parts.maskIn('ends in 4539'), 'ends in ******', 'it stays the fewest');
});

test('a word a page cut a value into goes whole, whatever part of it is known by itself', () => {
  const parts = new ShownParts();
  parts.learn(event(toldOf(['ault-W9'])));
  assert.equal(parts.maskIn('retvault-W9xQz, ret'), 'retv******xQz, ret');
  parts.learn(event({ hashes: ['retvault-W9xQz', 'ret'].map(hashSecret), sums: [] }));
  assert.equal(parts.maskIn('"retvault-W9xQz", ault-W9, ret, secret'), '"******", ******, ******, secret');
});

test('the words a value is cut into are known by its page, and by the texts it stands in one after the other', () => {
  const places = (text: string): [number, number][] =>
    [...text.matchAll(/Sekret-W9x|two ?words/g)].map((m) => [m.index, m.index + m[0].length]);
  const sorted = (words: string[]) => [...new Set(words)].sort();
  const page = (html: string) => sorted(cutInPage(html, places));
  assert.deepEqual(page('<p>for Sek<b class="hit">ret</b>-W9x now, <i>Sekret-W9x</i></p>'), [
    '-W9x',
    'Sek',
    'ret',
  ]);
  // What an element says with those in it, and the text beside a tag nobody closes.
  assert.deepEqual(page('<a>Se<u>kr<s>et-</s></u></a><br>W9x'), ['Sekret-', 'W9x', 'et-', 'kret-']);
  assert.deepEqual(page('<div>two</div><img><div>words</div></p>'), ['two', 'words']);
  assert.deepEqual(page('<p>Sek <b>ret</b>-W9x</p>'), []);
  const row = (...texts: string[]) => sorted(cutInRow({ t: 0, texts }, places));
  assert.deepEqual(row('it is a-Sek', 'ret', '-W9x now'), ['-W9x', 'a-Sek', 'ret']);
  assert.deepEqual(row('a ', 'Sekret-W9x', ' ret'), [], 'whole in one of them');
  assert.deepEqual(row('Sek ', 'ret', '-W9x'), []);
  // The middle one in the letters a style draws, which are what a row of the log says.
  const drawn = (as: string) =>
    sorted(cutInRow({ t: 0, texts: ['a Se', 'kret', '-W9x'], drawn: { at: 1, as } }, places));
  assert.deepEqual(drawn('KRET'), ['-W9x', 'KRET', 'kret']);
  assert.deepEqual(
    drawn('KR\u00c9ET'),
    ['-W9x', 'kret'],
    'with another letter in it nothing says which is which',
  );
});

test("Chrome's trace of a failure is masked in the lines that hold a secret, and no other file is one", () => {
  const events = [
    { name: 'a', args: { url: 'https://shop.test/?q=Kv7-abc' } },
    { name: 'b', args: { size: 48151623 } },
    { name: 'c', args: { said: '"Kv7-abc"' } },
  ];
  const trace = `{"traceEvents":[\n${events.map((e) => JSON.stringify(e)).join(',\n')}],\n"metadata":{"of":"Kv7-abc"}}`;
  const asked: string[] = [];
  const places = (text: string): [number, number][] =>
    [...text.matchAll(/Kv7-abc/g)].map((m) => [m.index, m.index + m[0].length]);
  const now = maskedPerfTrace(gzipSync(trace), places, (json) => {
    asked.push(json);
    return json.replaceAll('Kv7-abc', '******');
  })!;
  assert.equal(gunzipSync(now).toString(), trace.replaceAll('Kv7-abc', '******'));
  assert.deepEqual(asked.slice(0, 1), [JSON.stringify(events[0])], 'an event by itself');
  assert.equal(asked.length, 3);
  assert.equal(
    maskedPerfTrace(gzipSync(trace), () => [], String),
    undefined,
    'it holds none',
  );
  assert.equal(
    maskedPerfTrace(gzipSync('{"k":"Kv7-abc"}'), places, String),
    undefined,
    'another packed file',
  );
  const cut = gzipSync(trace).subarray(0, 60);
  for (const none of [Buffer.from(trace), cut])
    assert.equal(maskedPerfTrace(none, places, String), undefined);
  const holds = (text: string) => text.includes('Kv7-abc');
  assert.deepEqual(
    [gzipSync(trace), gzipSync('{"k":"Kv7-abc"}'), Buffer.from(trace), cut].map((f) =>
      perfTraceHolds(f, holds),
    ),
    [true, false, false, false],
  );
});
