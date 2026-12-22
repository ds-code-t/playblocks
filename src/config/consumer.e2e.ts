// The demo consumer project (examples/consumer) runs green using PlayBlocks only through its public
// package: one self-explaining test for each piece of the language and the data model. Its suites
// run in consumer-suites.e2e.ts and its tests of every word in consumer-words.e2e.ts (on Windows the
// files together pass the per-file time limit; each Playwright start there costs 6 to 13 s).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import {
  appOpenTimes,
  failureReport,
  freePort,
  freshProject,
  logBookkeeping,
  logTimings,
  readTree,
} from '../../scripts/testkit.ts';
import { runTests } from './index.ts';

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
  // The tests of every word run in consumer-words.e2e.ts.
  const here = Object.fromEntries(Object.entries(all).filter(([name]) => !name.includes('/every-word/')));
  const dir = freshProject(t, here);
  const port = String(await freePort());
  const t0 = Date.now();
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_DEMO_PORT: port }).catch((e) => {
    // Show each failed test's errors from its run record.
    const res = join(dir, 'playblocks-results');
    // Tests skipped because a serial group failed are not failures of their own.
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
  // How each desktop app's window was found, and how long it took: a slow open shows here.
  for (const line of appOpenTimes(join(dir, 'playblocks-results'))) console.log(`# ${line}`);
  assert.equal(s.failed, 0);
  // The soft-failure test is expected to fail, so its group order is checked here.
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'soft-order.json'), 'utf8')), [
    'carried on',
    'soft failure',
    'failure',
  ]);
  assert.ok(s.passed >= 7, `passed ${s.passed}`);
  // Each element action kept the page it acted on in the run record, the page before the
  // click with what was typed, its own tree without scripts and with what a drawing needs.
  const kept = keptPages(join(dir, 'playblocks-results'), 'each element action keeps the page it acts on');
  const typed = kept.find((f) => f.includes('data-pb-value=\\"Ada\\"'));
  assert.ok(typed, `no kept page holds the typed Ada among ${kept.length}`);
  assert.doesNotMatch(typed, /<script|onclick=/i);
  assert.match(typed, /"drawing":/);
});

/** The kept pages of one test of a run, each as its stored text. */
function keptPages(res: string, title: string): string[] {
  for (const l of readdirSync(res).filter((x) => !x.startsWith('.')))
    for (const d of readdirSync(join(res, l))) {
      let r: { test?: { title?: string } };
      try {
        r = JSON.parse(readFileSync(join(res, l, d, 'record.json'), 'utf8'));
      } catch {
        continue;
      }
      if (!r.test?.title?.startsWith(title)) continue;
      return readFileSync(join(res, l, d, 'log.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((x) => JSON.parse(x) as { k: string; ref?: string[] })
        .filter((e) => e.k === 'frame' && e.ref?.[0])
        .map((e) =>
          gunzipSync(readFileSync(join(res, l, 'frames', `${e.ref![0].slice(6)}.json.gz`))).toString('utf8'),
        );
    }
  return [];
}
