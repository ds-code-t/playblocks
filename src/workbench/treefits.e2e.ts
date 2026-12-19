// What fits the selected block: with a thing selected, the tree's states it does not take are greyed
// with the grammar's reason; while a leaf is dragged over the canvas, the place it would join lights
// up.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { openKind } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { pb, test } from 'playblocks';

test('f', async () => {
  await pb('click the "New" Badge');
});
`;

test('the tree greys what the selected thing does not take; a dragged leaf lights its slot', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'f.spec.ts': SPEC,
    // A type of the project's default profile folder: the editor's checks see it as the run does.
    'profiles/default/types.selectors.yaml': 'categories:\n  Badge:\n    css: .badge\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=f.spec.ts`);
  await page.waitForSelector('body[data-opened="f.spec.ts"]');
  await openKind(page, 'state');
  await page.evaluate(() => {
    const q = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'sb_query');
    q.select();
  });
  const leaf = (name: string) => page.locator(`.pf-entry:has(> .pf-row .name:text-is("${name}"))`).first();
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.pf-entry.greyed')].some((e) => /checked/.test(e.textContent ?? '')),
  );
  assert.match(
    (await leaf('checked').getAttribute('title')) ?? '',
    /Not with the selected block: the Badge type does not carry the tag checkable, which checked needs/,
  );
  assert.equal(await leaf('visible').evaluate((e) => e.classList.contains('greyed')), false);
  // Selecting another block clears it.
  await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((b: any) => b.type === 'pb_line')
      .select(),
  );
  await page.waitForFunction(() => !document.querySelector('.pf-entry.greyed'));
  // A leaf dragged over the canvas lights the place it would join.
  const lit = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const line = ws.getAllBlocks(true).find((b: any) => b.type === 'pb_line');
    const r = line.getSvgRoot().getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-playblocks-line', 'ensure the "New" Badge is visible');
    const target = document.querySelector('#blockly')!;
    target.dispatchEvent(
      new DragEvent('dragover', {
        dataTransfer: dt,
        clientX: r.left + 10,
        clientY: r.bottom + 4,
        bubbles: true,
      }),
    );
    return (target as HTMLElement).dataset.slotLit;
  });
  assert.equal(lit, '1');
});

test('tags filter both ways: a thing greys the verbs it does not take, an action the types', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'f.spec.ts': `import { pb, test } from 'playblocks';

test('f', async () => {
  await pb('enter "Ada" into the "Name" Textbox');
});
`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=f.spec.ts`);
  await page.waitForSelector('body[data-opened="f.spec.ts"]');
  const leaf = (name: string) => page.locator(`.pf-entry:has(> .pf-row .name:text-is("${name}"))`).first();
  // The Textbox selected: drag needs draggable, which a Textbox does not carry; enter fits.
  await openKind(page, 'verb');
  await page.evaluate(() => {
    const q = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'sb_query');
    q.select();
  });
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.pf-entry.greyed')].some((e) => /\bdrag\b/.test(e.textContent ?? '')),
  );
  assert.match((await leaf('drag').getAttribute('title')) ?? '', /does not carry the tag draggable/);
  assert.equal(await leaf('enter').evaluate((e) => e.classList.contains('greyed')), false);
  // The enter phrase selected: a Checkbox does not carry typeable; the Textbox does.
  await openKind(page, 'type');
  await page.evaluate(() => {
    const p = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'sb_do');
    p.select();
  });
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.pf-entry.greyed')].some((e) => /Checkbox/.test(e.textContent ?? '')),
  );
  assert.match(
    (await leaf('Checkbox').getAttribute('title')) ?? '',
    /"enter" needs the tag typeable, which the Checkbox type does not carry/,
  );
  assert.equal(await leaf('Textbox').evaluate((e) => e.classList.contains('greyed')), false);
});
