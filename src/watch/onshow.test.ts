// What a frame's document noted counts as seen while the frame was on show: every order of the two.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KeptEntry } from './observer.ts';
import { ALWAYS, seenIn, spansOf } from './onshow.ts';

const entry = (t: number, el: number, text: string, more: Partial<KeptEntry> = {}): KeptEntry => ({
  t,
  el,
  kind: 'appear',
  text,
  name: '',
  role: 'generic',
  ...more,
});
const said = (entries: KeptEntry[]) => entries.map((e) => `${e.t} ${e.kind} ${e.text}`);

test('a frame is on show between its turns, and only while the frame around it is', () => {
  assert.deepEqual(spansOf([]), ALWAYS, 'nothing known of it: never taken for out of sight');
  // The first turn says how it was when it was first looked at, and before.
  assert.deepEqual(spansOf([{ t: 5, on: true }]), [[-Infinity, Infinity]]);
  assert.deepEqual(spansOf([{ t: 5, on: false }]), []);
  const popup = [
    { t: 5, on: false },
    { t: 10, on: true },
    { t: 20, on: false },
    { t: 30, on: true },
  ];
  assert.deepEqual(spansOf(popup), [
    [10, 20],
    [30, Infinity],
  ]);
  assert.deepEqual(spansOf(popup, [[15, 35]]), [
    [15, 20],
    [30, 35],
  ]);
  assert.deepEqual(spansOf([{ t: 1, on: true }], []), []);
});

test('what stood while the frame was out of sight is not seen, and what it brings appears with it', () => {
  const log = [
    entry(1, 1, 'Waiting'),
    entry(2, 2, 'Flash before', { gone: 4 }),
    entry(3, 3, 'Old words'),
    entry(6, 3, 'New words', { kind: 'change' }),
    entry(12, 4, 'Declined', { gone: 14 }),
    entry(16, 1, 'Waiting', { kind: 'hide' }),
    entry(22, 5, 'Flash after', { gone: 24 }),
  ];
  assert.equal(seenIn(log, ALWAYS), log);
  assert.deepEqual(said(seenIn(log, [[10, 20]])), [
    '10 appear Waiting',
    '10 appear New words',
    '12 appear Declined',
    '16 hide Waiting',
  ]);
  assert.deepEqual(said(seenIn(log, [])), []);
  // Shown twice, it appears twice.
  assert.deepEqual(
    said(
      seenIn(
        [entry(1, 1, 'Waiting')],
        spansOf([
          { t: 2, on: true },
          { t: 3, on: false },
          { t: 8, on: true },
        ]),
      ),
    ),
    ['1 appear Waiting', '8 appear Waiting'],
  );
});
