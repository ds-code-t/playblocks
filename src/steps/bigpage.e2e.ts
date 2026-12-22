// A page of 3,000 rows, the cap for torture and stress pages: `click the 100th "Go" Button` finds its
// element once, in the frame, and holds it for the rest of the step; a capture over the step budget
// says so in the run log. What a click costs is read from the run's own log, where PlayBlocks' own
// work is counted: a click reads the page once and asks Chrome a few dozen questions.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import type { Cost } from '../own/index.ts';

const SPEC = `import { pb, profile, test } from 'playblocks';
import { expect } from '@playwright/test';

test('ten clicks on a page of 3,000 rows', async ({ page }) => {
  test.setTimeout(120_000);
  // A budget under what one find costs here, so the log line is certain on any machine.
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

test('a big page: each step finds its element once, and says when the capture is over budget', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'big.spec.ts': SPEC,
  });
  const t0 = Date.now();
  await runTests(dir, {});
  const ms = Date.now() - t0;
  assert.ok(ms < 60_000, `ten clicks took ${ms} ms`);
  // The first click of a page also learns what a person saw there before (the bell); the rest are alike.
  const clicks = walk(dir)
    .filter((f) => f.endsWith('log.jsonl'))
    .flatMap((f) => readFileSync(f, 'utf8').trim().split('\n'))
    .map((l) => JSON.parse(l) as { k: string; ms: number; d?: { own?: Cost } })
    .filter((e) => e.k === 'phrase')
    .slice(1);
  assert.equal(clicks.length, 9);
  for (const c of clicks) {
    const own = c.d?.own;
    assert.ok(own && own.calls > 0 && own.calls <= 100, `DevTools calls of a click: ${own?.calls}`);
    assert.ok(own.ms > 0 && own.ms <= c.ms * 1.5, `${own.ms} ms of its own in a click of ${c.ms} ms`);
  }
  const middle = clicks.map((c) => c.d!.own!.ms).sort((a, b) => a - b)[4];
  assert.ok(middle < 3000, `PlayBlocks' own work in a click: ${middle} ms`);
  const texts = walk(dir)
    .filter((f) => /\.(json|jsonl|md|txt)$/.test(f) && !f.includes('node_modules'))
    .map((f) => readFileSync(f, 'utf8'));
  assert.ok(
    texts.some((x) => /the page's capture took \d+ ms, over the step\+? budget of 10 ms/.test(x)),
    'the budget line is in the run log',
  );
  const lines = texts.join('\n').match(/the page's capture took/g) ?? [];
  assert.ok(lines.length >= 1);
});
