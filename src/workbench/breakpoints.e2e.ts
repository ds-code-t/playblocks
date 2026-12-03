// Breakpoints (Dan, 2026-12-03, locked): "Pause here" on a step; a Workbench run stops before it,
// shows where, and goes on with Continue (Step and Stop work the same way). Nothing is saved in the
// test file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('stops', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label>');
  await pb('enter "a" into the "Name" Textbox');
  await pb('enter "b" into the "Name" Textbox');
});
`;

test('a Workbench run stops at a breakpoint and goes on', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'b.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="b.spec.ts"]');
  await page.waitForSelector('body[data-opened="b.spec.ts"]');
  await page.evaluate(() => {
    const w = window as unknown as {
      pbWorkspace: { getAllBlocks: (o: boolean) => { id: string; type: string }[] };
      pbBreakpoints: Set<string>;
    };
    const steps = w.pbWorkspace.getAllBlocks(true).filter((b) => b.type === 'pb_phrase');
    w.pbBreakpoints.add(steps[1].id);
  });
  await page.click('#run');
  await page.waitForSelector('#pause-bar:not([hidden])', { timeout: 60_000 });
  assert.match(
    (await page.textContent('#pause-where')) ?? '',
    /Paused before: enter "b" into the "Name" Textbox/,
  );
  await page.click('#pause-continue');
  await page.waitForFunction(
    () => /1 passed/.test(document.querySelector('#status')!.textContent ?? ''),
    null,
    {
      timeout: 60_000,
    },
  );
  assert.equal(readFileSync(join(dir, 'b.spec.ts'), 'utf8'), SPEC);
});
