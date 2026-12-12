// Large saved values as plain files (held by Dan on 2026-12-11 17:45 to 17:58, not locked): a file
// named by a fingerprint of its content, with a small reference kept in its place.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  isLargeRef,
  keepLarge,
  largeDir,
  openAll,
  openLarge,
  resetLargeOpened,
  useLargeLimit,
} from './large.ts';
import { readRunStore, runStoreFile, saveToRun } from './runstore.ts';
import { Scope } from './scope.ts';

const results = tempDir({ after }, 'pb-large-');
const before = process.env.PLAYBLOCKS_RESULTS_DIR;
process.env.PLAYBLOCKS_RESULTS_DIR = results;
useLargeLimit(() => 1000);
after(() => {
  useLargeLimit(() => undefined);
  if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
  else process.env.PLAYBLOCKS_RESULTS_DIR = before;
});

const big = (c: string) => c.repeat(3000);

test('text and parsed data over the limit, and binary of any size, become a reference to a file', () => {
  assert.equal(keepLarge('short'), 'short');
  assert.deepEqual(keepLarge({ a: 1 }), { a: 1 });
  assert.equal(keepLarge(42), 42);
  const ref = keepLarge(big('x'));
  assert.ok(isLargeRef(ref));
  assert.equal(ref.kind, 'text');
  assert.equal(ref.bytes, 3000);
  assert.ok(existsSync(join(largeDir(), `${ref.$large}.txt`)), 'the file is named by its fingerprint');
  assert.equal(openLarge(ref), big('x'));
  // Parsed data keeps its shape.
  const rows = Array.from({ length: 200 }, (_, i) => ({ id: i, name: `row ${i}` }));
  const data = keepLarge(rows);
  assert.ok(isLargeRef(data) && data.kind === 'json');
  assert.deepEqual(openLarge(data), rows);
  // Binary always goes to a file, however small.
  const bin = keepLarge(Buffer.from([1, 2, 3]));
  assert.ok(isLargeRef(bin) && bin.kind === 'binary');
  assert.deepEqual([...(openLarge(bin) as Buffer)], [1, 2, 3]);
  // Anything that is not a reference is given back as it is.
  assert.equal(openLarge('plain'), 'plain');
});

test('the same content is one file, whoever saves it', () => {
  const a = keepLarge(big('y'));
  const b = keepLarge(big('y'));
  assert.deepEqual(a, b);
  assert.ok(isLargeRef(a));
  assert.equal(readdirSync(largeDir()).filter((f) => f.startsWith(a.$large)).length, 1);
});

test('a name saved many times holds its earlier large values as references, and loses none', () => {
  const s = new Scope('test', 'a test');
  for (const c of ['a', 'b', 'c', 'd', 'e']) s.set('report', big(c));
  const h = s.history.get('report')!;
  assert.equal(h.length, 5);
  assert.equal(h.filter(isLargeRef).length, 4, 'every earlier entry is a reference');
  assert.equal(h[4], big('e'), 'the latest is held as it is');
  assert.equal(s.get('report'), big('e'));
  resetLargeOpened();
  assert.deepEqual(s.entries('report'), ['a', 'b', 'c', 'd', 'e'].map(big));
  // Small values are never touched.
  for (const v of ['one', 'two', 'three']) s.set('note', v);
  assert.deepEqual(s.history.get('note'), ['one', 'two', 'three']);
  assert.equal(openAll(s.history.get('note')), s.history.get('note'));
});

test('the run store holds the reference: its file stays small, and reading gives the value', () => {
  saveToRun('export', big('z'));
  saveToRun('small', 'ok');
  assert.ok(statSync(runStoreFile()).size < 1000, 'the shared file does not carry the large value');
  const raw = JSON.parse(readFileSync(runStoreFile(), 'utf8'));
  assert.ok(isLargeRef(raw.values.export));
  assert.equal(raw.values.small, 'ok');
  const d = readRunStore();
  assert.equal(d.values.export, big('z'));
  assert.equal(d.values.small, 'ok');
  // Saved again: still one value, still readable.
  saveToRun('export', big('w'));
  assert.equal(readRunStore().values.export, big('w'));
  assert.deepEqual(openAll(readRunStore().history.export), [big('z'), big('w')]);
});

test('a reference whose file is gone says so', () => {
  assert.throws(
    () => openLarge({ $large: 'f'.repeat(64), bytes: 10, kind: 'text' }),
    /a large saved value is no longer on disk/,
  );
});
