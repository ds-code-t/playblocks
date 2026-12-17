// The profile editor (Dan, voice, 2026-12-16): the right panel is one editor of profiles. A strip of
// the profile chain on top, the profile's parents and tools under it, the kinds, and the entries of a
// kind: own ones bright with a dot, inherited ones faded with their source, switched-off ones folded
// at the bottom. An entry drags onto the canvas as its example line; switching one off warns with the
// lines that use it first; run-wide settings are greyed below the root; a test can get a profile of
// its own; a YAML, JSON or XML file anywhere opens as a tree. Real mouse clicks and keys.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';
import { openChild, openKind, profileAction } from './e2ereveal.ts';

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
const kind = (page: Page, k: string) => openKind(page, k);

test('the breadcrumb, a profile, and switching a word off: warned with the lines that use it, marked, brought back', async (t) => {
  const { dir, page } = await open(t, { 'tests/a.spec.ts': SPEC });
  // The right panel is the profile; the project is shown, Pega is the profile inside it.
  await page.waitForSelector('.pf-crumb.on[data-profile="project"]');
  assert.deepEqual(await page.locator('.pf-crumbs .pf-crumb').allTextContents(), ['PlayBlocks', 'Project']);
  await openChild(page, 'project/Pega');
  // The breadcrumb is its parents, the current one bold.
  assert.deepEqual(await page.locator('.pf-crumbs .pf-crumb').allTextContents(), [
    'PlayBlocks',
    'Project',
    'Pega',
  ]);
  // Its states: built-in ones faded, where they come from on hover.
  await kind(page, 'state');
  const disabled = entry('project/Pega/state/disabled');
  await page.waitForSelector(disabled);
  assert.equal(await page.getAttribute(disabled, 'data-mark'), 'locked');
  assert.match((await page.getAttribute(disabled, 'title')) ?? '', /from PlayBlocks/);
  // Switch off here…: it says first which lines use it.
  await page.click(disabled, { button: 'right' });
  await page.click('.pf-menu button:has-text("Switch off here")');
  await page.waitForSelector('.pf-confirm');
  assert.match(
    (await page.textContent('.pf-uses')) ?? '',
    /tests\/a\.spec\.ts:4\s*ensure the "Code" Textbox is disabled/,
  );
  await page.click('.pf-confirm button:has-text("Switch it off")');
  // Marked switched off in its place (crossed out); written to Pega's grammar only.
  await page.waitForSelector(`${disabled}[data-mark="removed"]`);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'profiles/Pega/grammar.json'), 'utf8')).remove, [
    'disabled',
  ]);
  await page.click(disabled, { button: 'right' });
  await page.click('.pf-menu button:has-text("Bring back")');
  await page.waitForSelector(`${disabled}[data-mark="locked"]`);
});

test('an entry dragged onto the canvas is its example line, joined to the step it is dropped under', async (t) => {
  const { page } = await open(t, { 'tests/a.spec.ts': SPEC });
  await page.click('[data-file="tests/a.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await kind(page, 'verb');
  await page.fill('#pf-find', 'double-click');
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
  await openChild(page, 'project/Pega');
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
  await page.press('#pf-setting-value', 'Enter');
  await page.waitForSelector(`${wait}[data-mark="overrides"]`);
  assert.equal((await page.textContent(`${wait} .pf-value`))?.trim(), '7000');
  assert.match(readFileSync(join(dir, 'profiles/Pega/profile.ts'), 'utf8'), /dialogWait: 7000/);
  // Reset here: the value from above again.
  await page.click(wait, { button: 'right' });
  await page.click('.pf-menu button:has-text("Reset here")');
  await page.waitForSelector(`${wait}[data-mark="locked"]`);
  assert.doesNotMatch(readFileSync(join(dir, 'profiles/Pega/profile.ts'), 'utf8'), /dialogWait/);
});

test('inherited values say where they come from and stay real text; reset here, to a profile above, or to default', async (t) => {
  const { dir, page, agent } = await open(t, {});
  await agent('profile.new', 'Pega/Claims');
  // The project sets dialogWait, Pega sets it again; Claims inherits Pega's.
  await agent('settings.set', '--key', 'dialogWait', '--value', '4000');
  await agent('settings.set', '--key', 'dialogWait', '--value', '6000', '--profile', 'Pega');
  await page.evaluate(() => (window as any).pbProfiles.show('project/Pega/Claims', 'setting'));
  await kind(page, 'setting');
  const wait = entry('project/Pega/Claims/setting/dialogWait');
  await page.waitForSelector(wait);
  assert.equal((await page.textContent(`${wait} .pf-tag`))?.trim(), 'from Pega');
  // A setting nobody sets says default.
  assert.equal(
    (await page.textContent(`${entry('project/Pega/Claims/setting/stepPause')} .pf-tag`))?.trim(),
    'default',
  );
  // Its value is real text in its box; changing it makes it Claims' own.
  await page.click(wait);
  assert.equal(await page.inputValue('#pf-setting-value'), '6000');
  await page.fill('#pf-setting-value', '6500');
  await page.press('#pf-setting-value', 'Enter');
  await page.waitForSelector(`${wait}[data-mark="overrides"]`);
  assert.match(readFileSync(join(dir, 'profiles/Pega/Claims/profile.ts'), 'utf8'), /dialogWait: 6500/);
  // Reset to the project: Claims' and Pega's values go (Pega's after a question naming it).
  await page.click(wait);
  await page.click('.pf-resets button:has-text("Reset to Project")');
  await page.click('.inline-bar button:has-text("Reset")');
  await page.waitForFunction(
    (sel) => document.querySelector(`${sel} .pf-value`)?.textContent?.trim() === '4000',
    wait,
  );
  assert.doesNotMatch(readFileSync(join(dir, 'profiles/Pega/profile.ts'), 'utf8'), /^\s*dialogWait:/m);
  assert.equal((await page.textContent(`${wait} .pf-tag`))?.trim(), 'from Project');
  // Reset to default, from the group's right-click: PlayBlocks' own value, set nowhere.
  await page.click('[data-branch="kind:setting"] > .pf-twisty', { button: 'right' });
  await page.click('.pf-menu button:has-text("Reset every setting to default")');
  await page.click('.inline-bar button:has-text("Reset")');
  await page.waitForFunction(
    (sel) => document.querySelector(`${sel} .pf-tag`)?.textContent?.trim() === 'default',
    wait,
  );
  for (const f of [
    'profiles/default/profile.ts',
    'profiles/Pega/profile.ts',
    'profiles/Pega/Claims/profile.ts',
  ])
    assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /^\s*dialogWait:/m, f);
});

test('a profile of its own for the open test: made, and switched on at the top of the test', async (t) => {
  const { dir, page } = await open(t, { 'tests/a.spec.ts': SPEC });
  await page.click('[data-file="tests/a.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await profileAction(page, 'Profile for this test');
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

test('after an upgrade, the defaults that changed: keep the new value or pin the old one', async (t) => {
  const { dir, page } = await open(t, {});
  // The first look took PlayBlocks' values as seen; as if the version before had another one.
  const file = join(dir, '.playblocks', 'defaults-seen.json');
  for (let i = 0; i < 50 && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 100));
  const seen = JSON.parse(readFileSync(file, 'utf8'));
  seen['setting:dialogWait'] = 1234;
  seen['setting:stepPause'] = 7;
  writeFileSync(file, JSON.stringify(seen));
  await page.reload();
  await page.waitForSelector('.defaults-changed.on tr[data-key="dialogWait"]');
  // Pin the old one: the project's own now. Keep the other: the list is answered and closes.
  await page.click('.defaults-changed tr[data-key="dialogWait"] button:has-text("Pin the old value")');
  await page.waitForFunction(() => !document.querySelector('.defaults-changed tr[data-key="dialogWait"]'));
  assert.match(readFileSync(join(dir, 'profiles/default/profile.ts'), 'utf8'), /^\s*dialogWait: 1234,/m);
  await page.click('.defaults-changed tr[data-key="stepPause"] button:has-text("Keep the new value")');
  await page.waitForFunction(() => !document.querySelector('#tabs [data-tab="defaults-changed"]'));
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(await page.locator('.defaults-changed').count(), 0);
});
