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
  assert.equal(shown.at(-1)!.id, 'r0', 'the newest run is visible last');
  assert.equal(shown[0].id, 'r199', 'the 50 oldest runs are dropped');
  assert.ok(shown.every((r, i) => i === 0 || r.start_ms > shown[i - 1].start_ms));
  assert.equal(runs[0].id, 'r0', 'the input is not reordered');
});

type Win = { start: number; end: number };
// Objects from the vm context have another realm's prototypes: compare plain copies.
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
const tl = (
  ctx as unknown as {
    pbTimeline: {
      scale(w: Win, log: boolean): { x(t: number): number; t(x: number): number };
      zoom(w: Win, at: number, f: number): Win;
      pan(w: Win, f: number): Win;
      launchGroups(runs: { launch: string; start_ms: number; ms: number; status: string }[]): {
        launch: string;
        passed: number;
        failed: number;
        skipped: number;
        start: number;
        end: number;
      }[];
      visibleRows(
        top: number,
        h: number,
        rowH: number,
        total: number,
        over?: number,
      ): { from: number; to: number };
    };
  }
).pbTimeline;

test('the time axis: linear and log scales, zoom around a point, pan', () => {
  const w = { start: 0, end: 1000 };
  const lin = tl.scale(w, false);
  assert.equal(lin.x(250), 0.25);
  assert.equal(lin.t(0.5), 500);
  const log = tl.scale(w, true);
  assert.equal(log.x(1000), 1);
  assert.equal(log.x(0), 0);
  // Recent time gets more room: the last 10% of time takes more than half the track.
  assert.ok(log.x(1000) - log.x(900) > 0.5);
  assert.ok(Math.abs(log.t(log.x(640)) - 640) < 1e-6);
  assert.deepEqual(plain(tl.zoom(w, 0.5, 0.5)), { start: 250, end: 750 });
  assert.deepEqual(plain(tl.zoom(w, 0, 0.5)), { start: 0, end: 500 });
  assert.deepEqual(plain(tl.pan(w, 0.1)), { start: 100, end: 1100 });
});

test('runs are grouped under their launch with counts and span; lists draw only visible rows', () => {
  const g = tl.launchGroups([
    { launch: 'a', start_ms: 0, ms: 10, status: 'passed' },
    { launch: 'a', start_ms: 5, ms: 20, status: 'failed' },
    { launch: 'b', start_ms: 100, ms: 5, status: 'skipped' },
  ]);
  assert.deepEqual(plain(g.map((x) => [x.launch, x.passed, x.failed, x.skipped, x.start, x.end])), [
    ['b', 0, 0, 1, 100, 105],
    ['a', 1, 1, 0, 0, 25],
  ]);
  assert.deepEqual(plain(tl.visibleRows(0, 300, 30, 2000, 5)), { from: 0, to: 15 });
  assert.deepEqual(plain(tl.visibleRows(30_000, 300, 30, 2000, 5)), { from: 995, to: 1015 });
  assert.deepEqual(plain(tl.visibleRows(59_900, 300, 30, 2000, 5)), { from: 1991, to: 2000 });
});
