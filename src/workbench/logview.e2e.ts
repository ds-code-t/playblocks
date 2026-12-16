// The log view: the last run shown on the spec's own blocks, with resolved values.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const FLOWS = `import { flow, pb } from 'playblocks';
export const fill = flow('Fill name', async () => {
  await pb('enter "x" into the "Name" Textbox');
});
`;

const SPEC = `import { test, pb } from 'playblocks';
import { fill } from './flows.ts';

test('order', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label>');
  await pb('save "A1" as "orderId"');
  await pb('enter "{{orderId}}" into the "Name" Textbox');
  await pb('ensure the "Name" Textbox is "A1"');
  await pb('run "Fill name"');
  void fill;
});
`;

test('the log view shows the last run on the blocks, with resolved values and where they were set', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'order.spec.ts': SPEC,
    'flows.ts': FLOWS,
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
  await page.selectOption('#last-run', 'template'); // Last run: templates
  await page.waitForFunction(() => document.querySelectorAll('.pb-log-ok').length === 4);
  await page.selectOption('#last-run', 'resolved'); // Last run: values
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some(
        (b: any) => b.type === 'sb_value' && b.getFieldValue('LABEL') === '"A1"' && b.text_ === '{{orderId}}',
      ),
  );
  // Clicking a resolved pill tells where the value came from and jumps to the step that set it.
  await page.evaluate(() => {
    const w = window as any;
    const pill = w.pbWorkspace
      .getAllBlocks(true)
      .find((b: any) => b.type === 'sb_value' && b.text_ === '{{orderId}}');
    w.Blockly.Events.fire(new (w.Blockly.Events.get(w.Blockly.Events.CLICK))(pill, w.pbWorkspace, 'block'));
  });
  await page.waitForFunction(() =>
    /set in "save "A1" as "orderId""/.test(document.querySelector('#status')!.textContent!),
  );
  assert.equal(await page.evaluate(() => (window as any).pbLogView.lastJump), 'save "A1" as "orderId"');
  await page.selectOption('#last-run', 'off'); // Last run: off
  await page.waitForFunction(() => document.querySelectorAll('.pb-log-ok').length === 0);
  // The map of tests and flows: an indented tree in its own tab, the test with the flow it runs
  // under it, both green from the last run; Copy as Mermaid on the tab's right-click menu.
  await clickMoved(page, '#map');
  await page.waitForSelector('#flow-map-view.on .fm-tree');
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#flow-map-view .fm-tree li')].map(
      (li) => `${li.className}:${li.querySelector(':scope > button')!.textContent}`,
    ),
  );
  assert.deepEqual(rows, ['fm-test ran:order', 'fm-flow ran:Fill name']);
  assert.equal(await page.locator('#flow-map-view .fm-tree li.fm-test li.fm-flow').count(), 1);
  const mm = await page.evaluate(
    async () => (await (window as any).pbApi.call('flows.map', { mermaid: true }))[0],
  );
  assert.match(mm, /^flowchart LR/);
  assert.match(mm, /n\d+\["order"\]/);
  assert.match(mm, /n\d+\(\["Fill name"\]\)/);
  assert.match(mm, /n\d+ --> n\d+/);
  await page.click('#tabs [data-tab="flowmap"]', { button: 'right' });
  await page.waitForSelector('button:has-text("Copy as Mermaid")');
});
