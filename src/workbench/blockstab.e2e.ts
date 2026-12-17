// The profile's Blocks tab puts each block where it is used in a step, with the step block on top
// and no Structure group; a file's own blocks (a test, a group of tests, a flow) come from the
// canvas's right-click. An element type opens as its whole definition, and one not this profile's
// own is edited as a copy made here. A heading of Definitions opens what it heads; only the option
// picked last is marked (Dan, voice, 2026-12-16).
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

const SPEC = `import { pb, test } from 'playblocks';

test('one', async () => {
  await pb('click the "Save" Button');
});
`;

async function open(t: TestContext, files: Record<string, string> = {}) {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/a.spec.ts': SPEC,
    ...files,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  return { dir, page, url: wb.url };
}
/** The block types under a heading of the Blocks tab, with every heading unfolded by a search. */
const blocksUnder = (page: Page, heading: string) =>
  page.evaluate(
    (h) =>
      [...document.querySelectorAll('#profile-editor .pf-branch')]
        .filter((b) => b.querySelector(':scope > .pf-twisty')?.textContent?.includes(h))
        .flatMap((b) => [...b.querySelectorAll('[data-block]')].map((x) => (x as HTMLElement).dataset.block)),
    heading,
  );

test('Blocks: the step block on top, each block where a step uses it; a test is added from the canvas', async (t) => {
  const { dir, page, url } = await open(t);
  await page.goto(`${url}&file=tests/a.spec.ts`);
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  // The step block heads the tab, outside every group; the groups start folded.
  const first = await page.evaluate(() => {
    const li = document.querySelector('#profile-editor .pf-tree > li') as HTMLElement;
    return li.dataset.block;
  });
  assert.equal(first, 'pb_line');
  const heads = await page.$$eval('#profile-editor .pf-tree > .pf-branch > .pf-twisty', (bs) =>
    bs.map((b) => b.textContent?.replace(/\d+/g, '').replace(/[▸▾]/g, '').trim()),
  );
  assert.deepEqual(heads, ['Things', 'Actions', 'Checks', 'Conditions, groups and flows', 'Context', 'More']);
  // Unfolded by a search that every block help matches, each block is where a step uses it.
  await page.fill('#pf-find', 'a');
  await page.waitForSelector('#profile-editor [data-block="pb_run"]');
  assert.ok((await blocksUnder(page, 'Actions')).includes('pb_call'));
  const flow = await blocksUnder(page, 'Conditions, groups and flows');
  assert.ok(flow.includes('pb_group') && flow.includes('pb_run'), JSON.stringify(flow));
  assert.ok((await blocksUnder(page, 'Context')).includes('pb_using'));
  for (const type of ['pb_test', 'pb_describe', 'pb_flow'])
    assert.equal(await page.locator(`#profile-editor [data-block="${type}"]`).count(), 0, type);

  // Right-click on the canvas ▸ Add a test: a new test at the end of the file, opened to fill in.
  const box = (await page.locator('#blockly').boundingBox())!;
  await page.mouse.click(box.x + box.width - 120, box.y + box.height - 120, { button: 'right' });
  await page.click('.blocklyContextMenu .blocklyMenuItem:has-text("Add a test")');
  await page.waitForFunction(() => (window as any).pbApp.state.test?.label === 'new test');
  await page.evaluate(() => (window as any).pbApp.save());
  const text = readFileSync(join(dir, 'tests', 'a.spec.ts'), 'utf8');
  assert.match(text, /test\('one'[\s\S]*test\('new test'/);
});

test('an element type opens as its definition; a built-in one is edited as a copy made here', async (t) => {
  const { page, url } = await open(t);
  await page.goto(url);
  await page.waitForSelector('body[data-ready]');
  await page.fill('#pf-find', 'checkbox');
  const leaf = page
    .locator('#profile-editor li.pf-leaf')
    .filter({ hasText: /^\s*●?\s*Checkbox/ })
    .first();
  await leaf.hover();
  await leaf.locator('.pf-edit').click();
  await page.waitForSelector('#def-editor.on');
  // Read only (built in): how it is found (its roles) and "variants: none" show; one button makes
  // it the project's own.
  const read = await page.evaluate(() => {
    const ws = (window as any).Blockly.Workspace.getAll().find((w: any) =>
      w.getTopBlocks(false).some((b: any) => b.type === 'pb_typedef'),
    );
    const r = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_typedef');
    return {
      roles: (window as any).pbDefEditor.definition().roles,
      none: r.getFieldValue('NOVAR'),
      ro: ws.options.readOnly,
    };
  });
  assert.deepEqual(read, { roles: ['checkbox'], none: 'none', ro: true });
  assert.match((await page.textContent('#def-own')) ?? '', /Edit: make it Project's own/);
  await page.click('#def-own');
  await page.waitForFunction(() =>
    /editing in/.test(document.querySelector('#def-where')?.textContent ?? ''),
  );
  assert.equal(await page.locator('#def-own').isHidden(), true);
  // Editable: right-click ▸ Add a variant adds one at the end of its variants.
  const added = await page.evaluate(() => {
    const ws = (window as any).Blockly.Workspace.getAll().find((w: any) =>
      w.getTopBlocks(false).some((b: any) => b.type === 'pb_typedef'),
    );
    const r = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_typedef');
    (window as any).pbDefEditor.addVariant(r);
    return { ro: ws.options.readOnly, name: r.getInputTargetBlock('VARIANTS')?.getFieldValue('NAME') };
  });
  assert.deepEqual(added, { ro: false, name: 'new variant' });
});

test('Definitions: a heading opens what it heads; only the option picked last is marked', async (t) => {
  const { page, url } = await open(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({\n  workers: 2,\n});\n",
  });
  await page.goto(url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-pftab=definitions]');
  await page.click('[data-branch="kind:playwright"] > .pf-twisty');
  await page.waitForSelector('#pf-details.on .pw-tabs [data-pwtab="General"][aria-selected="true"]');
  await page.click('[data-branch="pw:Run"] > .pf-twisty');
  await page.waitForSelector('#pf-details.on .pw-tabs [data-pwtab="Run"][aria-selected="true"]');
  const leaves = page.locator('[data-branch="pw:Run"] .pf-pw');
  await leaves.nth(0).click();
  await page.waitForSelector('#pw-all-list tr.pw-focus');
  await leaves.nth(1).click();
  const second = await leaves.nth(1).getAttribute('data-pw');
  await page.waitForSelector(`#pw-all-list tr.pw-focus[data-pw="${second}"]`);
  assert.equal(await page.locator('#pw-all-list tr.pw-focus').count(), 1);
  // A kind's heading opens its entries, inherited ones too, one line each.
  await page.click('[data-branch="kind:template"] > .pf-twisty');
  await page.waitForFunction(() =>
    /Templates: [1-9]\d* entries/.test(document.querySelector('#def-title')?.textContent ?? ''),
  );
});
