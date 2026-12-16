// The profile editor (Dan, voice, 2026-12-16): the right panel is one editor of profiles. A strip of
// the profile chain on top, the profile's parents and tools under it, the kinds, and the entries of a
// kind: own ones bright with a dot, inherited ones faded with their source, switched-off ones folded
// at the bottom. An entry drags onto the canvas as its example line; switching one off warns with the
// lines that use it first; run-wide settings are greyed below the root; a test can get a profile of
// its own; a YAML, JSON or XML file anywhere opens as a tree. Real mouse clicks and keys.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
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
  await pb('ensure the "Code" Textbox is disabled');
  await pb('click the "Save" Button');
});
`;
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n<app version="1">\n  <name>Shop</name>\n</app>\n';

const entry = (pointer: string) => `.pf-entry[data-path='${JSON.stringify(pointer.split('/'))}']`;
async function open(t: TestContext, files: Record<string, string>) {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', ...files });
  const registry = await loadRegistry();
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} }, registry);
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  await agent('profile.new', 'Pega');
  const wb = await startWorkbench({ cwd: dir, registry, host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  return { dir, page, agent };
}
const kind = (page: Page, k: string) => page.click(`.pf-kind[data-kind="${k}"]`);

test('the strip, a profile, and switching a word off: warned with the lines that use it, folded, brought back', async (t) => {
  const { dir, page } = await open(t, { 'tests/a.spec.ts': SPEC });
  // The Profile tab is the first; the project is shown, Pega is the profile inside it.
  assert.equal(await page.getAttribute('#itab-defs', 'aria-selected'), 'true');
  await page.waitForSelector('.pf-crumb.on[data-profile="project"]');
  assert.deepEqual(await page.locator('.pf-strip button').allTextContents(), [
    'PlayBlocks',
    'Project',
    'Pega',
    '＋',
  ]);
  await page.click('.pf-child[data-profile="project/Pega"]');
  await page.waitForSelector('.pf-crumb.on[data-profile="project/Pega"]');
  assert.match((await page.textContent('.pf-parents')) ?? '', /Inherits from\s*Project/);
  // Its states: built-in ones faded and tagged with their source.
  await kind(page, 'state');
  const disabled = entry('project/Pega/state/disabled');
  await page.waitForSelector(disabled);
  assert.equal(await page.getAttribute(disabled, 'data-mark'), 'locked');
  assert.equal((await page.textContent(`${disabled} .pf-from`))?.trim(), 'PlayBlocks');
  // Switch off here…: it says first which lines use it.
  await page.click(disabled, { button: 'right' });
  await page.click('.pf-menu button:has-text("Switch off here")');
  await page.waitForSelector('.pf-confirm');
  assert.match(
    (await page.textContent('.pf-uses')) ?? '',
    /tests\/a\.spec\.ts:4\s*ensure the "Code" Textbox is disabled/,
  );
  await page.click('.pf-confirm button:has-text("Switch it off")');
  // Folded at the bottom, crossed out; written to Pega's grammar only.
  await page.waitForSelector('.pf-removed summary:has-text("Switched off here (1)")');
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'profiles/Pega/grammar.json'), 'utf8')).remove, [
    'disabled',
  ]);
  await page.click('.pf-removed summary');
  await page.click(disabled, { button: 'right' });
  await page.click('.pf-menu button:has-text("Bring back")');
  await page.waitForSelector(`${disabled}[data-mark="locked"]`);
  assert.equal(await page.locator('.pf-removed').count(), 0);
});

test('an entry dragged onto the canvas is its example line, joined to the step it is dropped under', async (t) => {
  const { page } = await open(t, { 'tests/a.spec.ts': SPEC });
  await page.click('[data-file="tests/a.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await kind(page, 'verb');
  await page.fill('.pf-find', 'double-click');
  const row = entry('project/verb/double-click');
  await page.waitForSelector(`${row}[draggable="true"]`);
  // The last step's bottom: drop just under it.
  const under = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const lines = ws.getAllBlocks(true).filter((b: any) => b.type === 'pb_line');
    const r = lines.at(-1).getSvgRoot().getBoundingClientRect();
    return { x: r.x + 20, y: r.bottom + 6 };
  });
  const src = await page.locator(row).boundingBox();
  assert.ok(src);
  await page.mouse.move(src.x + 20, src.y + src.height / 2);
  await page.mouse.down();
  await page.mouse.move(under.x, under.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some((b: any) => b.type === 'pb_line' && /^double-click/.test(b.toString())),
  );
  const joined = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    return ws
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line' && /^double-click/.test(b.toString()))
      .map((b: any) => b.getRootBlock().type);
  });
  assert.ok(joined.includes('pb_test'), JSON.stringify(joined));
});

test('settings: their values and where they are set; run-wide ones greyed below the root; set and reset in a profile', async (t) => {
  const { dir, page } = await open(t, {});
  await page.click('.pf-child[data-profile="project/Pega"]');
  await kind(page, 'setting');
  const pub = entry('project/Pega/setting/publish');
  await page.waitForSelector(pub);
  assert.match((await page.getAttribute(pub, 'class')) ?? '', /greyed/);
  await page.click(pub);
  assert.match((await page.textContent('#defs-inspector')) ?? '', /set on the root profile \(Project\) only/);
  // Set dialogWait here: written on Pega's settings block, shown as its own.
  const wait = entry('project/Pega/setting/dialogWait');
  await page.click(wait);
  await page.fill('#pf-setting-value', '7000');
  await page.click('.pf-setting button[type=submit]');
  await page.waitForSelector(`${wait}[data-mark="overrides"]`);
  assert.equal((await page.textContent(`${wait} .pf-value`))?.trim(), '7000');
  assert.match(readFileSync(join(dir, 'profiles/Pega/profile.ts'), 'utf8'), /dialogWait: 7000/);
  // Reset here: the value from above again.
  await page.click(wait, { button: 'right' });
  await page.click('.pf-menu button:has-text("Reset here")');
  await page.waitForSelector(`${wait}[data-mark="locked"]`);
  assert.doesNotMatch(readFileSync(join(dir, 'profiles/Pega/profile.ts'), 'utf8'), /dialogWait/);
});

test('a profile of its own for the open test: made, and switched on at the top of the test', async (t) => {
  const { dir, page } = await open(t, { 'tests/a.spec.ts': SPEC });
  await page.click('[data-file="tests/a.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await page.click('.pf-tools button:has-text("Profile for this test")');
  assert.equal(await page.inputValue('#defs-inspector input[name=name]'), 'a');
  await page.click('#defs-inspector form button[type=submit]');
  await page.waitForSelector('.pf-crumb.on[data-profile="project/a"]');
  assert.ok(existsSync(join(dir, 'profiles/a')));
  await page.evaluate(() => (window as any).pbApp.save());
  const text = readFileSync(join(dir, 'tests/a.spec.ts'), 'utf8');
  assert.match(
    text,
    /import \{ pb, profile, test \} from 'playblocks';|import \{ pb, test, profile \} from 'playblocks';/,
  );
  assert.match(text, /test\('one', async \(\) => \{\n {2}profile\('a'\);\n {2}await pb\('ensure/);
});

test('an XML file anywhere in the project opens as a tree, edited and saved with its declaration kept', async (t) => {
  const { dir, page } = await open(t, { 'config/app.xml': XML });
  await page.click('#explorer-modes [data-mode="files"]');
  await page.click('#explorer-files [data-path=\'["config"]\'] .name');
  await page.click('#explorer-files [data-path=\'["config","app.xml"]\'] .name');
  await page.waitForSelector('#data-editor.on');
  const version = '#data-tree [title="config/app.xml › app › @version"]';
  await page.waitForSelector(version);
  const v = await page.locator(`${version} .dv-val`).boundingBox();
  assert.ok(v);
  await page.mouse.dblclick(v.x + 5, v.y + v.height / 2);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  await page.waitForFunction((sel) => document.querySelector(`${sel} .dv-val`)?.textContent === '2', version);
  await page.keyboard.press('Control+s');
  await page.waitForFunction(
    () => !document.querySelector('#tabs [data-tab="data"]')?.getAttribute('title')?.includes('unsaved'),
  );
  assert.equal(readFileSync(join(dir, 'config/app.xml'), 'utf8'), XML.replace('version="1"', 'version="2"'));
});
