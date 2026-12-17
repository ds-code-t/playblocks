// The canvas cleanup of 2026-12-14: no import or header block on the
// canvas and an untouched file saves byte for byte; no info icon on blocks; hovering a block shows
// its short name and type, clicking it fills the Inspector's Block info.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

const SPEC = `// The header comment
import { pb, test } from 'playblocks';

test('clean canvas', async () => {
  await pb('click the "Save" Button');
});
`;

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('the canvas holds only steps, saves the header unchanged, and shows Block info', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'clean.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="clean.spec.ts"]');
  await page.waitForSelector('body[data-opened="clean.spec.ts"]');
  const blocks = await page.evaluate(() =>
    (window as any).pbWorkspace.getAllBlocks(true).map((b: any) => ({ type: b.type, text: b.toString() })),
  );
  assert.ok(!blocks.some((b: { type: string }) => b.type === 'pb_code'), JSON.stringify(blocks));
  // Saving without edits keeps the file byte for byte, header included.
  await page.click('#save');
  await page.waitForFunction(() => /No changes|Saved/.test(document.querySelector('#status')!.textContent!));
  assert.equal(readFileSync(join(dir, 'clean.spec.ts'), 'utf8'), SPEC);
  // The Code view still shows the imports.
  await page.evaluate(() => (window as any).pbShell.reveal('#code'));
  await page.click('#code');
  await page.waitForFunction(() => /import \{ pb, test \}/.test(document.body.innerText));
  // No info icon; hover and click give Block info.
  const info = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const phrase = ws.getAllBlocks(true).find((b: any) => b.type === 'pb_line');
    const fields = phrase.inputList.flatMap((i: any) => i.fieldRow.map((f: any) => f.name ?? ''));
    const tip = typeof phrase.tooltip === 'function' ? phrase.tooltip() : phrase.tooltip;
    return { fields, tip, id: phrase.id };
  });
  assert.ok(!info.fields.some((n: string) => /_INFO$/.test(n)), JSON.stringify(info.fields));
  // The short line, then what its first word is, from the registry of definitions.
  assert.match(info.tip, /^step: click \(pb_line\)\nClicks it with the mouse/);
  await page.evaluate(() => (window as any).pbShell.set({ inspector: { collapsed: false } }));
  // "About this block" (its right-click menu): the details in a tab of the middle.
  await page.evaluate((id) => {
    const ws = (window as any).pbWorkspace;
    (window as any).pbProfiles.aboutBlock(ws.getBlockById(id));
  }, info.id);
  await page.waitForFunction(() => /click/.test(document.querySelector('#block-info')!.textContent!));
  // Each word of its sentence, explained by the registry.
  await page.waitForFunction(() =>
    /Clicks it with the mouse, as a person does\. e\.g\./.test(
      document.querySelector('#block-info')!.textContent!,
    ),
  );
  assert.equal(await page.getAttribute('#pf-details', 'data-showing'), 'block');
  assert.ok(await page.locator('#pf-details.on #block-info').isVisible());
});

test('closing a tab with unsaved edits asks in place under the tabs, never in a modal (Q27)', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'clean.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="clean.spec.ts"]');
  await page.waitForSelector('body[data-opened="clean.spec.ts"]');
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const test = ws.getAllBlocks(true).find((b: any) => b.type === 'pb_test');
    test.setFieldValue('clean canvas, edited', 'TITLE');
  });
  await page.waitForSelector('#tabs .dot:not(:empty)');
  // The tab is the test (clean.spec.ts#its title); it is the file's only one, so closing it asks.
  await page.click('#tabs [data-close^="clean.spec.ts#"]');
  const bar = page.locator('#tab-guard .inline-bar');
  await bar.waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0, 'no modal dialog');
  assert.deepEqual(await bar.locator('button').allTextContents(), ['Cancel', 'Discard', 'Save']);
  await bar.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForSelector('#tabs [data-tab^="clean.spec.ts#"]');
  assert.equal(readFileSync(join(dir, 'clean.spec.ts'), 'utf8'), SPEC, 'nothing saved on Cancel');
});

test('a part inside a query is selectable but not dragged out of it', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'clean.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.evaluate(() => (window as any).pbEditQuery('role=button AND NOT text=Buy'));
  await page.waitForFunction(
    () => document.querySelector('#query-text')!.textContent === 'role=button AND NOT text=Buy',
  );
  const parts = await page.evaluate(() => {
    const B = (window as any).Blockly;
    const all = B.Workspace.getAll?.() ?? B.common?.getAllWorkspaces?.() ?? [];
    const ws = all.find((w: any) => w.getAllBlocks(false).some((b: any) => b.type === 'q_and'));
    return ws
      .getAllBlocks(false)
      .map((b: any) => ({ type: b.type, inside: !!b.getParent(), movable: b.isMovable() }));
  });
  assert.ok(parts.length >= 4, JSON.stringify(parts));
  for (const p of parts) assert.equal(p.movable, !p.inside, JSON.stringify(p));
  // The text is unchanged: nothing was moved.
  assert.equal(await page.textContent('#query-text'), 'role=button AND NOT text=Buy');
});
