import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { SITE_DIR } from './site.ts';

type Run = { id: string; start_ms: number };
const ctx: { pbTimeline?: { newestRuns(runs: Run[], limit: number): Run[] } } = {};
runInNewContext(readFileSync(join(SITE_DIR, 'timeline.js'), 'utf8'), ctx);

test('the timeline keeps the newest runs, oldest first, when there are more than its limit', () => {
  // The index query returns runs newest first.
  const runs: Run[] = Array.from({ length: 250 }, (_, i) => ({ id: `r${i}`, start_ms: 1000 * (250 - i) }));
  const shown = ctx.pbTimeline!.newestRuns(runs, 200);
  assert.equal(shown.length, 200);
  assert.equal(shown.at(-1)!.id, 'r0', 'the newest run is shown last');
  assert.equal(shown[0].id, 'r199', 'the 50 oldest runs are dropped');
  assert.ok(shown.every((r, i) => i === 0 || r.start_ms > shown[i - 1].start_ms));
  assert.equal(runs[0].id, 'r0', 'the input is not reordered');
});
