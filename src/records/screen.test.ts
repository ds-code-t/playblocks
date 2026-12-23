// The words of the pages a run kept: a row for each, in the log's order; what a text search and the
// signals read of them, those in the window first.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Entry } from './entries.ts';
import { readScreen, saidOn, screenWords, writeScreen } from './screen.ts';
import { DEFAULT_SIGNALS, scanText, textMatcher } from './signals.ts';

const frame = (id: number, t: number, page: string, st?: number) =>
  ({ id, t, k: 'frame', msg: 'click', ref: [`frame:${page}`], ...(st ? { st } : {}) }) as Entry;

test('each kept page has a row with its words, and a run that kept none has no file', (t) => {
  const dir = tempDir(t, 'pb-screen-');
  const entries = [frame(4, 10, 'aa', 1), frame(9, 50, 'bb'), frame(12, 90, 'aa', 3)];
  const rows = screenWords(entries, [
    { type: 'frame', frame: 'aa', words: { text: 'Orders', beyond: 'The end' } },
    { type: 'frame', frame: 'bb', words: { text: 'Sure?' } },
  ]);
  assert.deepEqual(rows, [
    { st: 1, at: 'e4', t: 10, text: 'Orders', beyond: 'The end' },
    { at: 'e9', t: 50, text: 'Sure?' },
    { st: 3, at: 'e12', t: 90, text: 'Orders', beyond: 'The end' },
  ]);
  writeScreen(dir, []);
  assert.equal(existsSync(join(dir, 'screen.jsonl')), false);
  assert.deepEqual(readScreen(dir), []);
  writeScreen(dir, rows);
  assert.deepEqual(readScreen(dir), rows);
});

test('words out of the window are told as such, and a signal rings on them too', () => {
  const page = { text: 'Orders', beyond: 'Something went wrong' };
  assert.deepEqual(saidOn(page, textMatcher('orders')), { m: 'Orders', text: 'Orders' });
  assert.equal(saidOn(page, textMatcher('went wrong'))?.beyond, true);
  assert.equal(saidOn(page, textMatcher('Shipped')), undefined);
  const hits = scanText(
    DEFAULT_SIGNALS,
    [
      { st: 1, at: 'e4', t: 10, text: 'Orders' },
      { st: 2, at: 'e9', t: 50, ...page },
    ],
    'end',
  );
  assert.deepEqual(hits, [
    {
      sig: 'something-went-wrong',
      src: 'text',
      st: 2,
      at: 'e9',
      m: 'Something went wrong',
      beyond: true,
      t: 50,
      scan: 'end',
    },
  ]);
});

test('a signal is asked of all the words of a page, and the file keeps how a long one begins', (t) => {
  const long = 'a word of the page '.repeat(4000);
  const [row, ...rest] = screenWords(
    [frame(4, 10, 'aa', 1)],
    [{ type: 'frame', frame: 'aa', words: { text: `${long}Something went wrong`, beyond: `${long}404` } }],
  );
  assert.deepEqual(rest, []);
  assert.deepEqual(
    scanText(DEFAULT_SIGNALS, [row!], 'end').map((h) => h.sig),
    ['something-went-wrong'],
  );
  const dir = tempDir(t, 'pb-screen-');
  writeScreen(dir, [row!]);
  const [kept] = readScreen(dir);
  for (const words of [kept!.text, kept!.beyond!])
    assert.ok(words.length <= 50_000 && words.length > 49_900 && /(?:page|word|the|of|a)$/.test(words));
});
