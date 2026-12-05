// Phase 30: the demo consumer project (examples/consumer) runs green using PlayBlocks only through
// its public package: one self-explaining test for each piece of the language and the data model.
// Its suites run in consumer-suites.e2e.ts (round 9: on Windows the two files together came near
// the per-file time limit; each Playwright start there costs 6 to 13 s).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freePort, freshProject, logBookkeeping, logTimings, readTree } from '../../scripts/testkit.ts';
import { runTests } from './index.ts';

/**
 * A failed nested test, readable from a CI log (R12-6): its errors, the step that failed or was
 * running last with every phrase's time, the last events, and where the trace is.
 */
function failureReport(
  r: {
    test: { title: string; file: string; line: number };
    status: string;
    ms: number;
    errors: unknown[];
    steps: { path: string; ms: number; ok: boolean; err?: string; start: number }[];
    events: { type: string; at?: number; step?: string; [k: string]: unknown }[];
    trace?: string;
  },
  dir: string,
): string {
  const steps = [...(r.steps ?? [])].sort((a, b) => a.start - b.start);
  // A timeout lands in a step that never failed on its own: mark the longest one (R13-4).
  const timedOut = /timed ?out/i.test(r.status) || JSON.stringify(r.errors).includes('Test timeout');
  const longest = timedOut
    ? steps.reduce<(typeof steps)[number] | undefined>((m, x) => (!m || x.ms > m.ms ? x : m), undefined)
    : undefined;
  const lines = [
    `FAILED ${r.test.file}:${r.test.line} "${r.test.title}" (${r.status}, ${r.ms} ms)`,
    `  errors: ${JSON.stringify(r.errors).slice(0, 1500)}`,
    '  steps (ms, path):',
    ...steps
      .slice(-15)
      .map(
        (s) =>
          `    ${s.ok ? ' ' : 'x'} ${String(s.ms).padStart(6)}  ${s.path}${s.err ? `  <- ${s.err.split('\n')[0]}` : ''}`,
      ),
    '  last events:',
    ...(r.events ?? [])
      .slice(-10)
      .map(
        (e) =>
          `    ${e.type} ${e.step ?? ''} ${JSON.stringify({ ...e, type: undefined, step: undefined, at: undefined }).slice(0, 160)}`,
      ),
    `  record: ${dir}${r.trace ? `\n  trace: ${join(dir, r.trace)}` : ''}`,
  ];
  return lines.join('\n');
}

const DEMO = join(import.meta.dirname, '..', '..', 'examples', 'consumer');

test('the demo consumer project passes, through the public package only', async (t) => {
  const all = readTree(DEMO);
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
  const port = String(await freePort());
  const t0 = Date.now();
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_DEMO_PORT: port }).catch((e) => {
    // Show each failed test's errors from its run record.
    const res = join(dir, 'playblocks-results');
    // Tests skipped because a serial group failed are not failures of their own (R13-4).
    const skipped: string[] = [];
    for (const l of readdirSync(res).filter((x) => !x.startsWith('.')))
      for (const d of readdirSync(join(res, l))) {
        try {
          const r = JSON.parse(readFileSync(join(res, l, d, 'record.json'), 'utf8'));
          if (r.status === 'skipped') skipped.push(`${r.test.file}:${r.test.line} "${r.test.title}"`);
          else if (!r.ok) console.log(failureReport(r, join(res, l, d)));
        } catch {}
      }
    if (skipped.length)
      console.log(`skipped after the failure above (or skipped by the test): ${skipped.join(', ')}`);
    throw e;
  });
  logTimings('consumer: whole demo', t0, s.report, 90);
  logBookkeeping('consumer: whole demo', dir);
  assert.equal(s.failed, 0);
  // The soft-failure test is expected to fail, so its group order is checked here.
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'soft-order.json'), 'utf8')), [
    'carried on',
    'soft failure',
    'failure',
  ]);
  assert.ok(s.passed >= 7, `passed ${s.passed}`);
});
