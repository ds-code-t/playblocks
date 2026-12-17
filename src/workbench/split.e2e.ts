// Split (locked 2026-12-16): two halves, each with its own tabs and its own canvas. A file is open
// in one half at a time; a block goes across by copy and paste; each half saves its own file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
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

const spec = (name: string, step: string) =>
  `import { test, pb } from 'playblocks';\n\ntest('${name}', async () => {\n  await pb('${step}');\n});\n`;

test('the right half: its own tabs and canvas, one file in one half, copy and paste across', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'a.spec.ts': spec('a', 'click the "Left" Button'),
    'b.spec.ts': spec('b', 'click the "Right" Button'),
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(`${wb.url}&file=a.spec.ts`);
  await page.waitForSelector('body[data-opened="a.spec.ts"]');
  await page.evaluate(() => (window as any).pbSplit.open('b.spec.ts'));
  await page.waitForSelector('#split-half:not([hidden])');
  const pane = page.frameLocator('#split-frame');
  await pane.locator('body[data-opened="b.spec.ts"]').waitFor();
  // Each half has its own tabs; the right half shows the middle only.
  const tabsOf = (where: string) =>
    page.evaluate((w) => {
      const tabs = w === 'left' ? (window as any).pbTabs : (window as any).pbSplit.pane().pbTabs;
      return tabs.state().tabs.map((x: any) => x.file);
    }, where);
  assert.deepEqual(await tabsOf('left'), ['a.spec.ts']);
  assert.deepEqual(await tabsOf('right'), ['b.spec.ts']);
  assert.equal(await pane.locator('#explorer').isVisible(), false);
  assert.equal(await pane.locator('#blockly').isVisible(), true);
  // The Explorer asks for b: it is shown where it is open, in the right half.
  await page.evaluate(() => (window as any).pbApp.open('b.spec.ts'));
  assert.deepEqual(await tabsOf('left'), ['a.spec.ts']);

  // Copy in the right half, paste in the left.
  const rightLine = pane.locator('g.sb-line').first();
  await page.evaluate(() => {
    const w = (window as any).pbSplit.pane();
    const b = w.pbWorkspace.getAllBlocks(false).find((x: any) => x.type === 'pb_line');
    w.Blockly.common.setSelected(b);
  });
  await rightLine.waitFor();
  await pane
    .locator('#blockly')
    .focus()
    .catch(() => {});
  await page.evaluate(() => {
    const w = (window as any).pbSplit.pane();
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
  });
  const before = await page.evaluate(() => (window as any).pbWorkspace.getAllBlocks(false).length);
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true })),
  );
  const pasted = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .filter((x: any) => x.type === 'pb_line')
      .map((x: any) => x.sentence_()),
  );
  assert.ok(
    (await page.evaluate(() => (window as any).pbWorkspace.getAllBlocks(false).length)) > before,
    JSON.stringify(pasted),
  );
  assert.ok(
    pasted.some((x: string) => /Right/.test(x)),
    JSON.stringify(pasted),
  );

  // Each half saves its own file.
  await page.evaluate(() => {
    const w = (window as any).pbSplit.pane();
    const b = w.pbWorkspace.getAllBlocks(false).find((x: any) => x.type === 'pb_line');
    b.dispose(true);
  });
  await pane.locator('#save').click();
  await pane.locator('#status', { hasText: 'Saved b.spec.ts' }).waitFor();
  assert.doesNotMatch(readFileSync(join(dir, 'b.spec.ts'), 'utf8'), /Right/);
  assert.match(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), /Left/);
  assert.doesNotMatch(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), /Right/);

  // Move to the left half: the right half closes with its last tab.
  await page.evaluate(() => (window as any).pbSplit.moveLeft('b.spec.ts'));
  await page.waitForSelector('#split-half[hidden]', { state: 'attached' });
  assert.deepEqual((await tabsOf('left')).sort(), ['a.spec.ts', 'b.spec.ts']);
});
