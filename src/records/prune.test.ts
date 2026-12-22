import assert from 'node:assert/strict';
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pinLaunch, pruneOnce, pruneRecords } from './index.ts';

const DAY = 86_400_000;

function launch(dir: string, id: string, ageDays: number, bytes = 10): void {
  mkdirSync(join(dir, id), { recursive: true });
  writeFileSync(join(dir, id, 'data.bin'), Buffer.alloc(bytes));
  const f = join(dir, id, 'launch.json');
  writeFileSync(f, '{}');
  const t = (Date.now() - ageDays * DAY) / 1000;
  utimesSync(f, t, t);
}

test('retention: past the days, oldest first; past the size, oldest first; newest and pinned kept', (t) => {
  const dir = tempDir(t, 'pb-prune-');
  launch(dir, 'a', 10);
  launch(dir, 'b', 5);
  launch(dir, 'c', 4);
  launch(dir, 'd', 1);
  launch(dir, 'e', 0);
  pinLaunch(dir, 'b');
  assert.deepEqual(pruneRecords(dir, { days: 3, size: '1GB' }), ['a', 'c']);
  assert.ok(existsSync(join(dir, 'b')), 'pinned');
  // By size: f and g are 1 KB each; under 1.5 KB the oldest unpinned go first (d, then f), and
  // pruning stops once the total fits; g, the newest, is never removed.
  launch(dir, 'f', 0.5, 1024);
  launch(dir, 'g', 0, 1024);
  assert.deepEqual(pruneRecords(dir, { days: 30, size: 1500 }), ['d', 'f']);
  assert.ok(existsSync(join(dir, 'g')) && existsSync(join(dir, 'e')));
  // A size is read as a step reads one: a KB is 1000 bytes, a KiB 1024.
  launch(dir, 'h', 0.4, 1024);
  assert.deepEqual(pruneRecords(dir, { days: 30, size: '1.5 KB' }), ['h']);
  assert.throws(() => pruneRecords(dir, { size: 'lots' }), /"lots" cannot be read as size/);
});

test('retention runs once per launch and never removes the running one', (t) => {
  const dir = tempDir(t, 'pb-prune-');
  launch(dir, 'old', 10);
  launch(dir, 'running', 20); // its launch.json is old, but it is the one running now
  launch(dir, 'new', 0);
  assert.deepEqual(pruneOnce(dir, 'running', { days: 3 }), ['old']);
  assert.deepEqual(pruneOnce(dir, 'running', { days: 3 }), [], 'the second worker does nothing');
  assert.ok(existsSync(join(dir, 'running')));
});
