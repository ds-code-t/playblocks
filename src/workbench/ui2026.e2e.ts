// The Workbench pieces of the 2026-12-04 roadmap: the master block (Playwright's config fixed in
// its top slot, written in place), hints with their fix, the quantity at the front of the element
// pill (a plural in its own colour), "since the last block" on past checks, and the run block's list.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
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

const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('for every Row in the "Orders" Table: ensure the "Paid" Text is visible');
  await pb('click Buttons');
  await pb('ensure the "Saved" Text was visible');
});
`;
const CONFIG = `import { defineConfig } from '@playwright/test';
export default defineConfig({
  workers: 2, // keep it small
  use: { headless: true },
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;

test('master block, hints, quantities, past checks and the run list', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'playwright.config.ts': CONFIG,
    'flows/shop.ts':
      "import { flow, pb } from 'playblocks';\nexport const buy = flow('Buy a shirt', async () => {});\n",
  });
  mkdirSync(join(dir, 'apps', 'Portal'), { recursive: true });
  writeFileSync(
    join(dir, 'apps', 'Portal', 'flows.ts'),
    "import { flow } from 'playblocks';\nflow('log in', async () => {});\n",
  );
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  // Hints: on the repeat (with its fix) and on the plain plural.
  await page.evaluate(() => (window as any).pbHints.refresh());
  const hinted = await run(
    page,
    `return ${all}.filter((b) => b.hints_?.length).map((b) => b.hints_.map((h) => h.id).join(','));`,
  );
  assert.deepEqual(hinted, ['repeat-without-count', 'plural-means-two']);
  await run(
    page,
    `const b = ${all}.find((b) => b.hints_?.some((h) => h.fix)); window.pbHints.apply(b, b.hints_.find((h) => h.fix));`,
  );
  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  assert.match(
    readFileSync(join(dir, 'p.spec.ts'), 'utf8'),
    /ensure the Rows count in the "Orders" Table is at least 1'\);\n\s+await pb\('for every Row/,
  );

  // The plural: "more than one" at the front of the pill, the declared plural word in its own colour.
  const plural = await run(
    page,
    `const b = ${all}.find((b) => b.type === 'pb_phrase' && b.actions_[0].verb === 'click');
     return [b.getFieldValue('R0_ORD'), b.getField('R0_CAT').getText(), !!b.getField('R0_CAT').getSvgRoot().classList.contains('pb-plural')];`,
  );
  assert.deepEqual(plural, ['plural', 'Buttons', true]);
  // "since the last block" on a past check.
  assert.equal(
    await run(page, `return ${all}.find((b) => b.getField?.('R0_SINCE'))?.getFieldValue('R0_SINCE');`),
    'since the last block',
  );

  // The run block's list comes from the folders: the app's flows, the project's flows.
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const b = ws.newBlock('pb_run');
    b.initSvg();
    b.render();
    (window as any).__run = b;
    (window as any).pbPickRunTarget(b);
  });
  await page.waitForSelector('#run-target[open]');
  assert.match(await page.innerText('#run-target'), /App Portal[\s\S]*log in[\s\S]*Flows[\s\S]*Buy a shirt/);
  await page.click('#run-target button[title="flows/shop.ts > Buy a shirt"]');
  await page.waitForFunction(() => (window as any).__run.getFieldValue('NAME') === 'Buy a shirt');

  // The master block: the outermost block of the main canvas, framing the open file (Dan, t223u:
  // no dialog, no separate workspace); Playwright's config in its top slot, a field rewrites the file.
  await clickMoved(page, '#master');
  assert.equal(await page.isVisible('#master-dialog'), false, 'no dialog opens');
  const master = `const w = pbWorkspace; if (Blockly.Workspace.getAll().filter((x) => x.getTopBlocks(false).some((b) => b.type === 'pb_master')).length !== 1) throw new Error('one master block, in the main canvas');`;
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getTopBlocks(false).some((b: any) => b.type === 'pb_master' && !b.slim_),
  );
  const shape = await run(
    page,
    `${master} const m = w.getTopBlocks(false).find((b) => b.type === 'pb_master'); const c = m.getInputTargetBlock('PW');
     return [c.type, c.isMovable(), c.isDeletable(), c.getFieldValue('PV_workers'), c.getFieldValue('PV_use.headless')];`,
  );
  assert.deepEqual(shape, ['pb_pwconfig', false, false, 2, 'TRUE']);
  // The file's own blocks are the master block's body, and saving the file never writes the frame.
  const framed = await run(
    page,
    `${master} const m = w.getTopBlocks(false).find((b) => b.type === 'pb_master'); return [!!m.getInputTargetBlock('BODY'), m.isMovable(), m.isDeletable(), pbApp.currentModel().blocks.some((b) => b.kind === 'master')];`,
  );
  assert.deepEqual(framed, [true, false, false, false]);
  await run(
    page,
    `${master} const c = w.getTopBlocks(false).find((b) => b.type === 'pb_master').getInputTargetBlock('PW'); c.getField('PV_workers').setValue(6);`,
  );
  await page.waitForFunction(() => /workers = 6/.test(document.querySelector('#status')!.textContent ?? ''));
  assert.equal(
    readFileSync(join(dir, 'playwright.config.ts'), 'utf8'),
    CONFIG.replace('workers: 2', 'workers: 6'),
  );
});
