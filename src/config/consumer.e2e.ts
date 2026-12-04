// Phase 30: the demo consumer project (examples/consumer) runs green using PlayBlocks only through
// its public package: one self-explaining test for each piece of the language and the data model.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runSuite, runTests } from './index.ts';

const DEMO = join(import.meta.dirname, '..', '..', 'examples', 'consumer');

/**
 * Where the time goes (round 9 test-change note: the Windows run grew past its limit): each
 * phase's time and the slowest tests from Playwright's report, written to the log.
 */
function timings(label: string, t0: number, report?: string) {
  const lines = [`consumer timing: ${label} ${Math.round((Date.now() - t0) / 100) / 10}s`];
  try {
    const rows: { t: string; ms: number }[] = [];
    const walk = (s: any) => {
      for (const sp of s.specs ?? [])
        for (const t of sp.tests ?? [])
          for (const r of t.results ?? []) rows.push({ t: `${sp.file} ${sp.title}`, ms: r.duration ?? 0 });
      for (const c of s.suites ?? []) walk(c);
    };
    if (report) for (const s of JSON.parse(readFileSync(report, 'utf8')).suites ?? []) walk(s);
    for (const r of rows.sort((a, b) => b.ms - a.ms).slice(0, 10))
      lines.push(`  ${Math.round(r.ms / 100) / 10}s ${r.t}`);
  } catch {}
  console.log(lines.join('\n'));
}

function files(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      if (n === 'node_modules' || n.startsWith('.') || n === 'playblocks-results' || n === 'test-results')
        continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(dir, p).replaceAll('\\', '/')] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}

test('the demo consumer project passes, through the public package only', async (t) => {
  const all = files(DEMO);
  // The demo imports only "playblocks" (and Playwright's own expect) and its own files, never PlayBlocks' sources.
  for (const [name, text] of Object.entries(all))
    if (/\.(ts|mjs)$/.test(name))
      for (const m of text.matchAll(/from '([^']+)'/g))
        assert.ok(
          ['playblocks', '@playwright/test'].includes(m[1]) ||
            m[1].startsWith('node:') ||
            m[1].startsWith('.'),
          `${name} imports ${m[1]}`,
        );
  const dir = freshProject(t, all);
  const port = String(47000 + Math.floor(Math.random() * 900));
  let t0 = Date.now();
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_DEMO_PORT: port }).catch((e) => {
    // Show each failed test's errors from its run record.
    const res = join(dir, 'playblocks-results');
    for (const l of readdirSync(res).filter((x) => !x.startsWith('.')))
      for (const d of readdirSync(join(res, l))) {
        try {
          const r = JSON.parse(readFileSync(join(res, l, d, 'record.json'), 'utf8'));
          if (!r.ok) console.log(r.test.title, JSON.stringify(r.errors).slice(0, 1500));
        } catch {}
      }
    throw e;
  });
  timings('whole demo', t0, s.report);
  assert.equal(s.failed, 0);
  // The soft-failure test is expected to fail, so its group order is checked here.
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'soft-order.json'), 'utf8')), [
    'carried on',
    'soft failure',
    'failure',
  ]);
  assert.ok(s.passed >= 7, `passed ${s.passed}`);
  // The suite: tests picked by title and tag, each its own test, under one launch named "smoke".
  const before = new Set(readdirSync(join(dir, 'playblocks-results')));
  t0 = Date.now();
  const suite = await runSuite(dir, 'smoke', {}, { ...process.env, PLAYBLOCKS_DEMO_PORT: port });
  timings('suite smoke', t0);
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
  timings('suite ordered', t0);
  assert.equal(ordered.ok, true, JSON.stringify(ordered));
  assert.deepEqual(Object.fromEntries(Object.entries(ordered.map.tests).map(([k, v]) => [k, v.status])), {
    'suite step one': 'passed',
    'suite step that fails': 'failed',
    'suite step two': 'passed',
    'suite step never': 'skipped',
  });
});
