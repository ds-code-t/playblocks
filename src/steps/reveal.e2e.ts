// Each reveal kind an inherited setting (batch 8, CS 54 and 55, G125): scrolling on, opening off by
// default; a step that opens something by itself says so in the run log every time, and a failure
// after it says it tried.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { pb, settings, test } from 'playblocks';

const PAGE = '<details><summary>More</summary><button onclick="document.title=\\'done\\'">Inside</button></details>';

test('off by default: the step fails and says what a person would do', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('click the "Inside" Button', { timeout: 1500 });
});

test('on: it opens by itself and the run log says so', async ({ page }) => {
  settings({ reveal: { expand: true } });
  await page.setContent(PAGE);
  await pb('click the "Inside" Button', { timeout: 3000 });
});

test('on, and still failing: the failure says it tried', async ({ page }) => {
  settings({ reveal: { expand: true } });
  await page.setContent(PAGE.replace('<button', '<div style="position:fixed;inset:0;z-index:9;background:#fff"></div><button'));
  await pb('click the "Inside" Button', { timeout: 1500 });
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

test('reveal kinds: off by default, logged each time when on, a failure says it tried (G125)', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'reveal.spec.ts': SPEC,
  });
  const r = await runTests(dir, {}).catch((e: Error) => e);
  const text = walk(dir)
    .filter((f) => /\.(json|jsonl|md)$/.test(f) && !f.includes('node_modules'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
  assert.ok(r instanceof Error || (r as { failed: number }).failed === 2, String(r));
  assert.match(text, /a person would first click the \\"More\\"/);
  assert.match(text, /opened by itself \(reveal: expand on\): click the \\"More\\"/);
  assert.match(
    text,
    /PlayBlocks opened it by itself first \(click the \\"More\\"\), and the step still failed/,
  );
});
