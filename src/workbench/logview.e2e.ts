// The log view: the last run shown on the spec's own blocks, with resolved values.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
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

test('order', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label>');
  await pb('save "A1" as "orderId"');
  await pb('enter "{{orderId}}" into the "Name" Textbox');
  await pb('ensure the "Name" Textbox has value "A1"');
});
`;

test('the log view shows the last run on the blocks, with resolved values and where they were set', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'order.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0);
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="order.spec.ts"]');
  await page.waitForSelector('body[data-opened="order.spec.ts"]');
  await page.click('#log'); // templates
  await page.waitForFunction(() => document.querySelectorAll('.pb-log-ok').length === 3);
  await page.click('#log'); // resolved values
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some(
        (b: any) => b.type === 'pb_pill' && b.getFieldValue('LABEL') === '"A1"' && b.text_ === '{{orderId}}',
      ),
  );
  // Clicking a resolved pill tells where the value came from and jumps to the step that set it.
  await page.evaluate(() => {
    const w = window as any;
    const pill = w.pbWorkspace
      .getAllBlocks(true)
      .find((b: any) => b.type === 'pb_pill' && b.text_ === '{{orderId}}');
    w.Blockly.Events.fire(new (w.Blockly.Events.get(w.Blockly.Events.CLICK))(pill, w.pbWorkspace, 'block'));
  });
  await page.waitForFunction(() =>
    /set in "save "A1" as "orderId""/.test(document.querySelector('#status')!.textContent!),
  );
  assert.equal(await page.evaluate(() => (window as any).pbLogView.lastJump), 'save "A1" as "orderId"');
  await page.click('#log'); // off
  await page.waitForFunction(() => document.querySelectorAll('.pb-log-ok').length === 0);
});
