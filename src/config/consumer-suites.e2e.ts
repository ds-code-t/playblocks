// The demo consumer project's suites (Phase 30; split from consumer.e2e.ts in round 9, when the
// two together came near the per-file time limit on Windows, where each Playwright start costs 6 to
// 13 s): tests picked by title and tag under one launch, and the ordered suite with its map.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freePort, freshProject, logTimings, readTree } from '../../scripts/testkit.ts';
import { runSuite } from './index.ts';

const DEMO = join(import.meta.dirname, '..', '..', 'examples', 'consumer');

test("the demo consumer project's suites: by title and tag, and in order", async (t) => {
  const dir = freshProject(t, readTree(DEMO));
  const port = String(await freePort());
  // The suite: tests picked by title and tag, each its own test, under one launch named "smoke".
  const results = join(dir, 'playblocks-results');
  const before = new Set(existsSync(results) ? readdirSync(results) : []);
  let t0 = Date.now();
  const suite = await runSuite(dir, 'smoke', {}, { ...process.env, PLAYBLOCKS_DEMO_PORT: port });
  logTimings('consumer: suite smoke', t0, suite.report, 15);
  assert.equal(suite.passed, 2, JSON.stringify(suite));
  const launch = readdirSync(join(dir, 'playblocks-results')).find(
    (x) => !before.has(x) && !x.startsWith('.'),
  )!;
  assert.equal(
    JSON.parse(readFileSync(join(dir, 'playblocks-results', launch, 'launch.json'), 'utf8')).suite,
    'smoke',
  );
  // The ordered suite: run steps in order, the suite map read by later tests, an ignored failure,
  // and a run step skipped by its condition (Dan, 2026-12-03, locked).
  t0 = Date.now();
  const ordered = (await runSuite(
    dir,
    'ordered',
    {},
    { ...process.env, PLAYBLOCKS_DEMO_PORT: port },
  )) as Awaited<ReturnType<typeof runSuite>> & {
    ok: boolean;
    map: { tests: Record<string, { status: string }>; ran: number; skipped: number };
  };
  logTimings('consumer: suite ordered', t0, undefined, 30);
  assert.equal(ordered.ok, true, JSON.stringify(ordered));
  assert.deepEqual(Object.fromEntries(Object.entries(ordered.map.tests).map(([k, v]) => [k, v.status])), {
    'suite step one': 'passed',
    'suite step that fails': 'failed',
    'suite step two': 'passed',
    'suite step never': 'skipped',
  });
});
