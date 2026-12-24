// The panels and the documents: each panel collapses from its own header and comes back from the rail
// it leaves on its own side; the Explorer holds what you work on (Tests, Flows, Data, Files) as trees
// with lines; the right holds what is shared, the profile editor first, and its blocks open beside the
// canvas's right edge while a test is open; the data editor is one tree of every data folder and file,
// edited in place, undone per file, restored to saved, written only on Save with its comments kept; a
// code file opens in its own tab. Real mouse clicks and keys.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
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

test('first', async () => {
  await pb('click the "Save" Button');
});

test('second', async () => {
  await pb('click the "Next" Button');
});
`;
const ALICE = '# A user\nname: Alice # her first name\nroles: [admin, buyer]\n';

const center = async (page: Page, sel: string) => {
  const box = await page.locator(sel).first().boundingBox();
  assert.ok(box, sel);
  return { x: box.x + Math.min(box.width / 2, 30), y: box.y + box.height / 2 };
};
const click = async (page: Page, sel: string) => {
  const c = await center(page, sel);
  await page.mouse.click(c.x, c.y);
};

test('panels with their own buttons, trees with lines, the data editor and a code file', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/a.spec.ts': SPEC,
    'data/users/alice.yaml': ALICE,
    'data/extra.ts': 'export default { a: 1 };\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');

  // The Explorer holds what you work on; the right panel is only the profile.
  const tabs = (sel: string) => page.locator(`${sel} [role=tab]`).allTextContents();
  assert.deepEqual(await tabs('#explorer-modes'), ['Tests', 'Flows', 'Data', 'Files']);
  assert.equal((await page.textContent('#side .panel-head h2'))?.trim(), 'Profile');
  // Its only tabs are the profile's own two, Blocks and Definitions.
  assert.deepEqual(await tabs('#side'), ['Blocks', 'Definitions']);
  // The canvas has no toolbox: the blocks to drag in are the profile's tree.
  assert.equal(await page.locator('#blockly .blocklyToolbox').count(), 0);

  // Each has a key that puts the focus in it, where the next key goes.
  const panels = { 1: '#explorer', 2: 'main', 3: '#side', 4: '#chat-panel' };
  for (const [key, panel] of [...Object.entries(panels), ...Object.entries(panels).reverse()]) {
    await page.keyboard.press(`Alt+${key}`);
    const at = await page.evaluate((sel) => {
      const on = document.activeElement;
      return on?.closest(sel) && on.checkVisibility() ? on.id || on.getAttribute('role') || on.tagName : '';
    }, panel);
    assert.ok(at, `Alt+${key}: ${panel}`);
    if (key === '4') assert.equal(at, 'chat-text');
  }

  // Each panel collapses from its own header and comes back from the rail on its own side.
  await click(page, '#explorer .panel-head .collapse');
  assert.equal(await page.getAttribute('#layout', 'data-explorer'), 'collapsed');
  assert.ok(await page.locator('#rail-explorer').isVisible());
  assert.equal(await page.locator('#rail-right').isVisible(), false);
  await click(page, '#rail-explorer');
  assert.equal(await page.getAttribute('#layout', 'data-explorer'), 'open');
  await click(page, '#side .panel-head .collapse');
  assert.ok(await page.locator('#rail-inspector').isVisible());
  await click(page, '#rail-inspector');
  assert.equal(await page.getAttribute('#layout', 'data-inspector'), 'open');

  // The Tests tree: a file with its tests, joined by lines; a test opens at itself.
  const file = '#file-list [data-file="tests/a.spec.ts"]';
  await page.waitForSelector(file);
  assert.ok(await page.locator(`${file} .tl-box`).isVisible());
  await click(page, `${file} .tl-box`);
  await page.waitForSelector('#file-list [data-name="second"]');
  assert.equal(await page.getAttribute('#file-list [data-name="second"]', 'aria-level'), '2');
  // The file's setup is the last row under it, a tab of its own too.
  assert.equal(await page.getAttribute('#file-list [data-name="setup"]', 'aria-level'), '2');
  // The lines are drawn just after the rows (a MutationObserver): wait for the last one's end.
  await page.waitForSelector('#file-list [data-name="setup"] .tl-end');
  assert.equal(await page.locator('#file-list [data-name="setup"] .tl-end').count(), 1);
  await click(page, '#file-list [data-name="second"] .name');
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  // The tab is that test, not its file.
  await page.waitForSelector('#tabs [data-tab="tests/a.spec.ts#second"][aria-selected="true"]');
  // The profile's tree holds the blocks, each drawn as a block in its colour; one goes into the test.
  const step = '#profile-editor [data-block="pb_line"]';
  await page.waitForSelector(step);
  assert.match((await page.getAttribute(step, 'style')) ?? '', /--leaf:/);
  const lines = () =>
    page.evaluate(
      () => (window as any).pbWorkspace.getAllBlocks(false).filter((b: any) => b.type === 'pb_line').length,
    );
  const before = await lines();
  await page.dblclick(step);
  await page.waitForFunction(
    (n) =>
      (window as any).pbWorkspace.getAllBlocks(false).filter((b: any) => b.type === 'pb_line').length > n,
    before,
  );

  // Data: a file opens in the data editor, one tree of folders, files and keys.
  await click(page, '#explorer-modes [data-mode="data"]');
  await page.waitForSelector('#explorer-data [data-dir="users"]');
  await click(page, '#explorer-data [data-dir="users"] .name');
  await click(page, '#explorer-data [data-datafile="users/alice.yaml"] .name');
  await page.waitForSelector('#data-editor.on');
  assert.equal(await page.getAttribute('main', 'data-doc'), 'data');
  const row = (key: string) => `#data-tree [title="{{users.alice.${key}}}"]`;
  await page.waitForSelector(row('name'));
  // Double-click a value, type, Enter: changed in the tree, nothing written yet.
  const v = await center(page, `${row('name')} .dv-val`);
  await page.mouse.dblclick(v.x, v.y);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Ada');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.querySelector('#data-tree [title="{{users.alice.name}}"] .dv-val')?.textContent === 'Ada',
  );
  assert.equal(readFileSync(join(dir, 'data/users/alice.yaml'), 'utf8'), ALICE);
  // The file is a branch of the data, in a tab of its own.
  const dataTab = '#tabs [data-tab="data:f:users/alice.yaml"]';
  assert.match((await page.locator(dataTab).getAttribute('title')) ?? '', /unsaved/);
  // Undo and redo, per file.
  await page.keyboard.press('Control+z');
  await page.waitForFunction(
    () =>
      document.querySelector('#data-tree [title="{{users.alice.name}}"] .dv-val')?.textContent === 'Alice',
  );
  await page.keyboard.press('Control+Shift+z');
  await page.waitForFunction(
    () => document.querySelector('#data-tree [title="{{users.alice.name}}"] .dv-val')?.textContent === 'Ada',
  );
  // An item added to a list from the right-click menu, then put back as saved from its branch.
  await page.click(`${row('roles')} .name`, { button: 'right' });
  await click(page, '.dv-menu button:has-text("Add an item")');
  await page.waitForSelector('#data-tree [title="{{users.alice.roles.2}}"] input');
  await page.keyboard.type('auditor');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () =>
      document.querySelector('#data-tree [title="{{users.alice.roles.2}}"] .dv-val')?.textContent ===
      'auditor',
  );
  await page.click(`${row('roles')} .name`, { button: 'right' });
  await click(page, '.dv-menu button:has-text("Restore to saved")');
  await page.waitForFunction(() => !document.querySelector('#data-tree [title="{{users.alice.roles.2}}"]'));
  // Save writes the file, its comments kept.
  await page.keyboard.press('Control+s');
  await page.waitForFunction(
    (sel) => !document.querySelector(sel)?.getAttribute('title')?.includes('unsaved'),
    dataTab,
  );
  assert.equal(
    readFileSync(join(dir, 'data/users/alice.yaml'), 'utf8'),
    '# A user\nname: Ada # her first name\nroles: [admin, buyer]\n',
  );

  // Another file there opens in a code editor tab; Save writes it.
  await click(page, '#explorer-data [data-datafile="extra.ts"] .name');
  await page.waitForSelector('.code-doc.on .cm-content');
  assert.equal(await page.getAttribute('main', 'data-doc'), 'code');
  await click(page, '.code-doc.on .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.type('// the end');
  await page.keyboard.press('Control+s');
  await page.waitForFunction(
    () =>
      !document
        .querySelector('#tabs [data-tab="code:data/extra.ts"]')
        ?.getAttribute('title')
        ?.includes('unsaved'),
  );
  assert.equal(readFileSync(join(dir, 'data/extra.ts'), 'utf8'), 'export default { a: 1 };\n// the end');
  // Back to the test: the canvas shows again, the documents stay in their tabs.
  await page.click('#tabs [data-tab="tests/a.spec.ts#second"] span:first-child');
  await page.waitForFunction(() => !document.querySelector('main')?.dataset.doc);
  assert.ok(await page.locator('#blockly').isVisible());
  assert.deepEqual(errors, []);
});
