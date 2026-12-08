// A page of 3,000 rows, the cap for torture and stress pages (batch 10, G130; first run at 20,000 rows in Grok's Casita retest, 2026-12-06, part G): `click the 100th "Go" Button`
// took 22 s per click because the step found its element seven times, each a pass over every row.
// Now a step finds it once and, where that was slow, holds it for the rest of the step; the first
// slow find says so in the run log, against the step budget.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { pb, settings, test } from 'playblocks';
import { expect } from '@playwright/test';

test('ten clicks on a page of 3,000 rows', async ({ page }) => {
  test.setTimeout(120_000);
  // A budget under what one find costs here, so the log line is certain on any machine.
  settings({ composite: { recipe: 'step', budgetMs: 10 } });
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

test('a big page: each step finds its element once, and says when finding is over budget', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'big.spec.ts': SPEC,
  });
  const t0 = Date.now();
  await runTests(dir, {});
  const ms = Date.now() - t0;
  // At 20,000 rows: 22 s per click on Windows before, about 1.5 s each after; at 3,000 rows less.
  assert.ok(ms < 60_000, `ten clicks took ${ms} ms`);
  const texts = walk(dir)
    .filter((f) => /\.(json|jsonl|md|txt)$/.test(f) && !f.includes('node_modules'))
    .map((f) => readFileSync(f, 'utf8'));
  assert.ok(
    texts.some((x) =>
      /finding the element took \d+ ms on this page, over the step\+? budget of 10 ms/.test(x),
    ),
    'the budget line is in the run log',
  );
  const lines = texts.join('\n').match(/finding the element took/g) ?? [];
  assert.ok(lines.length >= 1);
});
