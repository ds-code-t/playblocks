// Diagnosis intrusiveness (Dan, voice, 2026-12-06 00:22, locked): after a soft failure the test
// carries on and the page is copied as it was then (digging happens on the copy, never live); with
// "never intrusive" only what is read from outside is kept, and nothing is marked in the page.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE =
  '<h1>Orders</h1><p>3 orders</p><button id="go">Go</button><div style="position:fixed;inset:0"></div>';

function recordDirs(dir: string): Map<string, string> {
  const res = join(dir, 'playblocks-results');
  const out = new Map<string, string>();
  for (const l of readdirSync(res).filter((x) => !x.startsWith('.') && x !== 'exports'))
    for (const d of readdirSync(join(res, l))) {
      const f = join(res, l, d, 'record.json');
      if (existsSync(f)) out.set(JSON.parse(readFileSync(f, 'utf8')).test.title, join(res, l, d));
    }
  return out;
}

test('soft failures are copied at that moment; never intrusive keeps only the outside view', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'i.spec.ts': `import { pb, settings, test } from 'playblocks';
test.beforeEach(async ({ page }) => { await page.setContent(${JSON.stringify(PAGE)}); });
test('soft copy', async () => {
  await pb('verify the "3 orders" Text has text "4 orders"');
  await pb('ensure the "Orders" Heading is visible');
});
test('never', async ({ page }) => {
  settings({ intrusiveness: { never: true } });
  await pb('verify the "3 orders" Text has text "4 orders"');
  await pb('click the "Go" Button', { timeout: 800 }).catch(() => {});
  // Nothing was marked in the page while diagnosing the click.
  const marked = await page.evaluate(() => document.querySelectorAll('[data-pb-failing]').length);
  if (marked) throw new Error('the page was marked');
});
`,
  });
  await assert.rejects(runTests(dir, {}), /2 failed/);
  const recs = recordDirs(dir);
  const soft = join(recs.get('soft copy')!, 'diagnosis', 'soft-1');
  assert.ok(existsSync(join(soft, 'copy.html')), 'the copy at the soft failure');
  assert.ok(existsSync(join(soft, 'snapshot.json')), 'the composite at the soft failure');
  const never = recs.get('never')!;
  assert.ok(existsSync(join(never, 'diagnosis', 'soft-1', 'copy.html')));
  assert.ok(!existsSync(join(never, 'diagnosis', 'soft-1', 'snapshot.json')), 'no in-page capture');
  assert.ok(!existsSync(join(never, 'diagnosis', 'listeners.json')), 'no listener probing');
  const failed = JSON.parse(readFileSync(join(never, 'record.json'), 'utf8'));
  void failed;
});
