// The kinds of what may fill a slot, on the canvas: small words in front of its reference, a menu of the
// kinds its line reads there, the words that may stand in a slot of words, and a value read as a type.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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

const LINES = [
  `enter "{{amount}}" into the "Price" Textbox`,
  `click 'Button/Link: {{target}}'`,
  `'~verb: {{how}}' the "Save" Button`,
  `ensure "12.50" is less than 20`,
];

async function open(t: TestContext): Promise<{ dir: string; page: Page }> {
  const spec = `import { pb, test } from 'playblocks';\n\ntest('slots', async () => {\n${LINES.map(
    (x) => `  await pb(${JSON.stringify(x)});\n`,
  ).join('')}});\n`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': spec });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=p.spec.ts`);
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  return { dir, page };
}

const has = (page: Page, value: string) =>
  page.waitForFunction(
    (v) =>
      (window as any).pbWorkspace
        .getAllBlocks(false)
        .some((b: any) => b.type === 'sb_value' && b.value_() === v),
    value,
  );
/** The value block written so, brought into view: its id. */
const show = async (page: Page, value: string) => {
  await has(page, value);
  const id = await page.evaluate((v) => {
    const ws = (window as any).pbWorkspace;
    const b = ws.getAllBlocks(false).find((x: any) => x.type === 'sb_value' && x.value_() === v);
    ws.centerOnBlock(b.id);
    return b.id as string;
  }, value);
  await page.waitForTimeout(300);
  return id;
};
const at = (page: Page, id: string) => page.locator(`g[data-id="${id.replace(/["\\]/g, '\\$&')}"]`);
/** The menu of kinds, from the value's own menu. */
async function kindsOf(page: Page, value: string, item: RegExp) {
  const id = await show(page, value);
  await at(page, id)
    .locator('> .blocklyPath')
    .click({ button: 'right', position: { x: 3, y: 8 } });
  await page.locator('.blocklyContextMenu .blocklyMenuItem').filter({ hasText: item }).click();
  await page.locator('.sb-kinds-menu').waitFor();
}
const row = (page: Page, kind: string) => page.locator(`.sb-kinds-menu button[data-kind="${kind}"]`);

test('a reference is read as a kind, its kinds stand before it, and another goes beside them', async (t) => {
  const { dir, page } = await open(t);
  await kindsOf(page, '"{{amount}}"', /Read as/);
  // A thing cannot be typed, so no kind of thing is offered.
  assert.equal(await row(page, 'Button').count(), 0);
  await page.locator('.sb-kinds-menu input').fill('numb');
  assert.equal(await row(page, 'date').isVisible(), false);
  await row(page, 'number').click();
  const id = await show(page, "'number: {{amount}}'");
  assert.equal((await at(page, id).locator('> g.sb-kinds').textContent())?.trim(), 'number');
  // The small words open the same menu; a kind that is ticked is taken off.
  await at(page, id).locator('> g.sb-kinds').click();
  await row(page, 'money').click();
  const both = await show(page, "'number/money: {{amount}}'");
  await at(page, both).locator('> g.sb-kinds').click();
  assert.match((await row(page, 'number').textContent()) ?? '', /^✓/);
  await row(page, 'number').click();
  await has(page, "'money: {{amount}}'");
  await page.click('#save');
  await page.waitForFunction(() => /Saved/i.test(document.querySelector('#status')?.textContent ?? ''));
  assert.match(readFileSync(join(dir, 'p.spec.ts'), 'utf8'), /enter 'money: \{\{amount\}\}' into the/);
});

test('a slot of words offers the words its line reads with, and a text is read as a type', async (t) => {
  const { page } = await open(t);
  await kindsOf(page, "'~verb: {{how}}'", /What may fill it/);
  assert.equal(await row(page, 'enter').count(), 0, 'a verb that takes no Button');
  await row(page, 'double-click').click();
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .some((b: any) => b.type === 'pb_line' && b.sentence_() === 'double-click the "Save" Button'),
  );
  await kindsOf(page, '"12.50"', /Read as/);
  // Only what the text is.
  assert.equal(await row(page, 'date').count(), 0);
  await row(page, 'money').waitFor();
  await row(page, 'number').click();
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .some((b: any) => b.type === 'pb_line' && b.sentence_() === 'ensure "12.50" number is less than 20'),
  );
});

test('words put beside a slot make it a text', async (t) => {
  const { page } = await open(t);
  const id = await show(page, "'Button/Link: {{target}}'");
  assert.equal(
    (await at(page, id).locator('> g.sb-kinds').textContent())?.replace(/\u00a0/g, ' '),
    'Button / Link',
  );
  await page.evaluate((i) => (window as any).pbWorkspace.getBlockById(i).addText_(), id);
  await has(page, '"{{target}} …"');
});
