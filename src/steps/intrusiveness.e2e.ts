// Diagnosis intrusiveness: after a soft failure the test
// carries on and the page is copied as it was then (digging happens on the copy, never live); with
// "never intrusive" only what is read from outside is kept (the copy, and the composite, which
// DevTools reads from outside), and nothing is marked in the page.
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

test('soft failures are copied at that moment; never intrusive keeps what is read from outside, the composite too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'i.spec.ts': `import { pb, profile, test } from 'playblocks';
test.beforeEach(async ({ page }) => { await page.setContent(${JSON.stringify(PAGE)}); });
test('soft copy', async ({ page }) => {
  profile({ viewer: 'steps' });
  await page.evaluate(() => document.querySelector('div')?.remove());
  await pb('click the "Go" Button');
  await pb('verify the "3 orders" Text is "4 orders"');
  await pb('ensure the "Orders" Heading is visible');
});
test('never', async ({ page }) => {
  profile({ intrusiveness: { never: true } });
  await pb('verify the "3 orders" Text is "4 orders"');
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
  // The viewer after each page interaction (setting viewer: steps).
  const atts = readdirSync(join(recs.get('soft copy')!, 'attachments'));
  assert.ok(
    atts.some((f) => /viewer-click/.test(f)),
    atts.join(', '),
  );
  const never = recs.get('never')!;
  assert.ok(existsSync(join(never, 'diagnosis', 'soft-1', 'copy.html')));
  // Quiet keeps the composite: it is read from outside, never by the reader in the page.
  const readBy = (file: string) =>
    (JSON.parse(readFileSync(file, 'utf8')) as { sources: { name: string }[] }).sources.map((s) => s.name);
  const softSources = readBy(join(never, 'diagnosis', 'soft-1', 'snapshot.json'));
  assert.ok(softSources.includes('domsnapshot') && !softSources.includes('dom'), softSources.join(', '));
  assert.ok(!existsSync(join(never, 'diagnosis', 'listeners.json')), 'no listener probing');
  // The same at the end of the failed test: the composite is in its diagnosis, and the note says so.
  const results = readdirSync(join(dir, 'test-results'), { recursive: true }).map(String);
  const md = results.find((f) => /never/.test(f) && f.endsWith('diagnosis.md'))!;
  const text = readFileSync(join(dir, 'test-results', md), 'utf8');
  assert.match(text, /The composite at the failure, every element with its level and why/);
  assert.doesNotMatch(text, /No composite/);
  const atFailure = readBy(
    join(dir, 'test-results', md.replace(/diagnosis\.md$/, ''), 'diagnosis', 'snapshot.json'),
  );
  assert.ok(atFailure.includes('domsnapshot') && !atFailure.includes('dom'), atFailure.join(', '));
});

test('a failure on an element hidden at this size says where it is seen, from the copy (call 14)', async (t) => {
  const page = `<style>.narrow { display: none } @media (max-width: 800px) { .narrow { display: inline } }</style>
<h1>Orders</h1><button class="narrow">Menu</button>`;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, use: { viewport: { width: 1280, height: 800 } } });\n",
    's.spec.ts': `import { pb, test } from 'playblocks';
test('hidden here', async ({ page }) => {
  await page.setContent(${JSON.stringify(page)});
  await pb('click the "Menu" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const md = readdirSync(join(dir, 'test-results'), { recursive: true })
    .map(String)
    .find((f) => f.endsWith('diagnosis.md'))!;
  const text = readFileSync(join(dir, 'test-results', md), 'utf8');
  assert.match(text, /at other sizes, on the copy: .*visible at 768x1024, 390x844/);
  // The viewer: the picture with the boxes, a still page.
  const viewer = readFileSync(
    join(dir, 'test-results', md.replace(/diagnosis\.md$/, ''), 'diagnosis', 'viewer.html'),
    'utf8',
  );
  assert.match(viewer, /<img alt="screenshot" src="data:image\/jpeg;base64,/);
  assert.match(viewer, /class="b/);
});
