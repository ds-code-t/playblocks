// A page of 3,000 rows, the cap for torture and stress pages: `click the 100th "Go" Button` finds its
// element once, in the frame, and holds it for the rest of the step; past the step's budget the page
// is flagged, once. What a click costs is read from the run's own log, where PlayBlocks' own work is
// counted: a click reads the page once and asks Chrome a few dozen questions.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import type { Entry, Hit } from '../records/index.ts';
import { runCost } from '../own/index.ts';

const SPEC = `import { pb, profile, test } from 'playblocks';
import { expect } from '@playwright/test';

test('ten clicks on a page of 3,000 rows', async ({ page }) => {
  test.setTimeout(120_000);
  // A budget under what one find costs here, so the signal is certain on any machine.
  profile({ composite: { recipe: 'step', budgetMs: 10 } });
  const rows = Array.from({ length: 3000 }, (_, i) =>
    '<tr><td>Row ' + (i + 1) + '</td><td><button onclick="document.title=\\'clicked ' + (i + 1) + '\\'">Go</button></td></tr>',
  ).join('');
  await page.setContent('<!doctype html><title>none</title><table>' + rows + '</table>');
  const times: number[] = [];
  for (const n of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
    const t0 = Date.now();
    await pb('click the ' + n + 'th "Go" Button');
    times.push(Date.now() - t0);
    await expect(page).toHaveTitle('clicked ' + n);
  }
  console.log('CLICK TIMES ' + JSON.stringify(times));
});
`;

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, n.name);
    if (n.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test('a big page: each step finds its element once, and past the budget it is flagged, once', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'big.spec.ts': SPEC,
  });
  const t0 = Date.now();
  await runTests(dir, {});
  const ms = Date.now() - t0;
  assert.ok(ms < 60_000, `ten clicks took ${ms} ms`);
  const read = <T>(name: string): T[] =>
    walk(dir)
      .filter((f) => f.endsWith(name))
      .flatMap((f) => readFileSync(f, 'utf8').trim().split('\n'))
      .map((l) => JSON.parse(l));
  const cost = runCost(read<Entry>('log.jsonl'));
  assert.ok(cost.own! <= cost.took, `${cost.own} ms of its own in a test of ${cost.took} ms`);
  // The first click of a page also learns what a person saw there before (the bell); the rest are alike.
  const clicks = cost.phrases.slice(1).map((p) => p.own);
  assert.equal(clicks.length, 9);
  // The one in the middle: while a slow machine keeps a click waiting, the bell goes on asking.
  const middle = (of: 'calls' | 'ms') => clicks.map((c) => c[of]).sort((x, y) => x - y)[4]!;
  const calls = middle('calls');
  assert.ok(calls > 0 && calls <= 100, `DevTools calls of a click: ${clicks.map((c) => c.calls)}`);
  assert.ok(middle('ms') < 3000, `PlayBlocks' own work in a click: ${middle('ms')} ms`);
  const flagged = read<Hit>('signals.jsonl');
  assert.deepEqual(
    flagged.map((h) => [h.sig, h.st]),
    [['playblocks-slow', 1]],
  );
});
