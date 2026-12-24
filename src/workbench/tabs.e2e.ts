// The Workbench as tabs: the most tabs open is a preference and the tab untouched longest closes; Page
// and Record is one tool in a tab; a code block edits in place over its step; a data folder renamed on
// disk lists its references first and changes them with it.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { clickMoved } from './e2ereveal.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('one', async () => {
  await pb('click the "A" Button');
  expect(resolve('{{users.ada.name}}')).toBe('Ada');
});

test('two', async () => {
  await pb('click the "B" Button');
});

test('three', async () => {
  await pb('click the "C" Button');
});
`;

async function open(t: { after(f: () => unknown): void }, more: Record<string, string> = {}) {
  const dir = freshProject(t as never, {
    'package.json': '{ "type": "module" }\n',
    'tests/m.spec.ts': SPEC,
    'data/users/ada.yaml': 'name: Ada\n',
    'go.cmd': '@echo off\r\ncall npm run go\r\n',
    ...more,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  return { dir, page };
}
const tabKeys = (page: import('@playwright/test').Page) =>
  page.$$eval('#tabs [data-tab]', (bs) => bs.map((b) => b.getAttribute('data-tab')));

test('the most tabs open is a preference: past it, the tab untouched longest closes', async (t) => {
  const { page } = await open(t);
  // Settings ▸ Workbench preferences: a tab of its own, kept in this browser.
  await clickMoved(page, '#menu-settings + .menu-list [data-command="settings.preferences"]');
  await page.waitForSelector('#prefs-view.on');
  await page.fill('#prefs-view input[type=number]', '3');
  await page.locator('#prefs-view input[type=number]').dispatchEvent('change');
  for (const name of ['one', 'two', 'three'])
    await page.evaluate((n) => (window as any).pbApp.open('tests/m.spec.ts', true, n), name);
  // Four would be open (the preferences and three tests): the preferences, untouched longest, closed.
  assert.deepEqual(await tabKeys(page), [
    'tests/m.spec.ts#one',
    'tests/m.spec.ts#two',
    'tests/m.spec.ts#three',
  ]);
});

test('a tab is unsaved only while its text differs from the file; the close question names that tab', async (t) => {
  const { dir, page } = await open(t);
  // A Windows file (\r\n line breaks) opened and not edited: no dot.
  await page.evaluate(() => (window as any).pbDocs.code('go.cmd'));
  await page.waitForSelector('#tabs [data-tab="code:go.cmd"]');
  assert.equal(await page.textContent('#tabs [data-tab="code:go.cmd"] .dot'), '');
  // A test edited (a step removed) shows the dot, however long its name.
  await page.evaluate(() => (window as any).pbApp.open('tests/m.spec.ts', true, 'one'));
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const test = ws.getTopBlocks().find((b: any) => b.type === 'pb_test');
    test.getInputTargetBlock('BODY').dispose(true);
  });
  await page.waitForFunction(
    () => document.querySelector('#tabs [data-tab="tests/m.spec.ts#one"] .dot')?.textContent === '●',
  );
  // Closing it from another tab: the question shows on its tab and names it.
  await page.click('#tabs [data-tab="code:go.cmd"]');
  await page.click('#tabs [data-close="tests/m.spec.ts#one"]');
  await page.waitForSelector('#tab-guard .inline-bar');
  assert.match(
    (await page.textContent('#tab-guard .inline-bar')) ?? '',
    /tests\/m\.spec\.ts › one has unsaved edits/,
  );
  assert.equal(await page.getAttribute('#tabs [data-tab="tests/m.spec.ts#one"]', 'aria-selected'), 'true');
  // Going to another tab answers Cancel: the question never stays up for a tab not shown.
  await page.click('#tabs [data-tab="code:go.cmd"]');
  assert.equal(await page.locator('#tab-guard .inline-bar').count(), 0);
  // The code file edited and saved keeps its own line breaks.
  await page.click('.code-doc.on .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.type('pause');
  await page.waitForFunction(
    () => document.querySelector('#tabs [data-tab="code:go.cmd"] .dot')?.textContent === '●',
  );
  await page.click('.code-doc.on [data-act=save]');
  await page.waitForFunction(
    () => document.querySelector('#tabs [data-tab="code:go.cmd"] .dot')?.textContent === '',
  );
  assert.equal(readFileSync(join(dir, 'go.cmd'), 'utf8'), '@echo off\r\ncall npm run go\r\npause');
});

/** Lines of which the blocks give back less than the reader says of them. */
const READ = `import { flow, pb, test } from 'playblocks';

flow('Greet', { inputs: { who: { kind: 'text', default: 'Ada' } } }, async () => {
  await pb('log "{{who}}"');
});

test('runs one', async () => {
  await pb('run "Greet" passing "who" set to "Bo"');
  await pb('clik the "A" Button now');
  await pb('whenever every 5 seconds, log "loaded"');
});

test('plain', async () => {
  await pb('click the "B" Button');
});
`;

test('a file is not unsaved for another of its tests being opened, and is for an edit of a line that says more', async (t) => {
  const { dir, page } = await open(t, { 'tests/r.spec.ts': READ });
  const dirty = () => page.textContent('#status-dirty');
  const show = (test: string) =>
    page.evaluate((n) => (window as any).pbApp.open('tests/r.spec.ts', true, n), test);
  const settled = () => page.waitForTimeout(400);
  for (const name of ['plain', 'runs one', 'setup', 'plain', 'runs one']) {
    await show(name);
    await settled();
    assert.equal(await dirty(), '', name);
  }
  assert.deepEqual(await page.$$eval('#tabs .dot', (ds) => ds.map((d) => d.textContent)), ['', '', '']);
  // An agent may close its tabs, the last one too: nothing in them is the person's to decide.
  await page.evaluate(async () => {
    const w = window as any;
    for (const t of w.pbTabs.state().tabs) await w.pbTabs.close(t.key ?? t.file, true);
  });
  assert.deepEqual(await tabKeys(page), []);
  // A whenever row and the key of a run line are edited in their blocks: an edit, till it is taken back.
  await show('plain');
  await show('runs one');
  const edited = (type: string, field: string, value: string) =>
    page.evaluate(
      ([type, field, value]) => {
        const all = (window as any).pbWorkspace.getAllBlocks(true);
        const b = all.find((x: any) => x.type === type && x.getField(field));
        const was = String(b.getFieldValue(field));
        b.setFieldValue(value, field);
        return was;
      },
      [type, field, value],
    );
  for (const [type, field, value] of [
    ['pb_whenever', 'N_0', '7'],
    ['pb_run', 'AS', 'greeted'],
  ] as const) {
    const was = await edited(type, field, value);
    await settled();
    assert.equal(await dirty(), 'unsaved: tests/r.spec.ts', type);
    await edited(type, field, was);
    await settled();
    assert.equal(await dirty(), '', type);
  }
  assert.equal(readFileSync(join(dir, 'tests/r.spec.ts'), 'utf8'), READ);
});

test('Page and Record is one tool in a tab: no page open says so, with Open', async (t) => {
  const { page } = await open(t);
  await clickMoved(page, '#menu-view + .menu-list [data-command="view.page"]');
  await page.waitForSelector('#page-tool.on[data-empty]');
  assert.ok(await page.isVisible('#page-empty'));
  assert.ok(await page.isVisible('#start'));
  assert.equal(await page.isVisible('#rec'), false);
  assert.deepEqual(await tabKeys(page), ['page']);
  // Closed and opened again like any tab.
  await page.click('#tabs [data-close="page"]');
  assert.deepEqual(await tabKeys(page), []);
});

test('a code block edits in place: double-click, type, click away; Open in file goes to the Code view', async (t) => {
  const { page } = await open(t);
  await page.evaluate(() => (window as any).pbApp.open('tests/m.spec.ts', false, 'one'));
  await page.waitForTimeout(300);
  const where = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_code');
    const r = b.getField('PREVIEW').getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.dblclick(where.x, where.y);
  await page.waitForSelector('.code-inline .cm-content');
  await page.click('.code-inline .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' // checked');
  // Click away: folded back to its one line, the text kept in the block, the tab unsaved.
  await page.mouse.click(where.x + 600, where.y + 300);
  await page.waitForSelector('.code-inline', { state: 'detached' });
  const text = await page.evaluate(
    () =>
      JSON.parse((window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_code').data)
        .code,
  );
  assert.match(text, /toBe\('Ada'\); \/\/ checked$/);
  await page.waitForSelector('#tabs .dot:not(:empty)');
  // Open in file: the Code view, at that line.
  const again = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_code');
    const r = b.getField('PREVIEW').getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.dblclick(again.x, again.y);
  await page.click('.code-inline button:has-text("Open in file")');
  await page.waitForSelector('#code[aria-selected="true"]');
  assert.ok(await page.isVisible('#code-view'));
});

test('a data folder renamed on disk: its references listed first and changed with it', async (t) => {
  const { dir, page } = await open(t);
  await page.click('#explorer-modes [data-mode="data"]');
  await page.click('#explorer-data [data-dir="users"] .name');
  // The folder is a branch of the data in a tab of its own; its file is a key, no suffix.
  await page.waitForSelector('#tabs [data-tab="data:d:users"][aria-selected="true"]');
  await page.waitForSelector('#data-tree [data-id="d:users"]');
  assert.equal(await page.textContent('#data-tree [data-id="f:users/ada.yaml"] .name'), 'ada');
  await page.click('#data-tree [data-id="d:users"] .name', { button: 'right' });
  await page.click('.dv-menu button:has-text("Rename…")');
  await page.fill('#data-tree .dv-input', 'people');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.dv-rename');
  assert.match((await page.textContent('.dv-places')) ?? '', /tests\/m\.spec\.ts/);
  assert.match((await page.textContent('.dv-rename')) ?? '', /built at run time/);
  await page.click('.dv-rename button:has-text("Rename and change 1")');
  await page.waitForSelector('#tabs [data-tab="data:d:people"]');
  assert.ok(existsSync(join(dir, 'data/people/ada.yaml')));
  assert.match(readFileSync(join(dir, 'tests/m.spec.ts'), 'utf8'), /\{\{people\.ada\.name\}\}/);
});

test("New is the same everywhere: the ＋ for the tab shown, File ▸ New, and a folder's right-click", async (t) => {
  const { dir, page } = await open(t);
  const answer = async (name: string) => {
    await page.fill('#explorer .inline-bar input', name);
    await page.press('#explorer .inline-bar input', 'Enter');
  };
  // Flows ▸ ＋: a flow file with one flow, opened.
  await page.click('#explorer-modes [data-mode="flows"]');
  await page.click('#explorer-new');
  await answer('Log in');
  await page.waitForSelector('body[data-opened="flows/log-in.ts"]');
  assert.match(readFileSync(join(dir, 'flows/log-in.ts'), 'utf8'), /export const logIn = flow\('Log in'/);
  // File ▸ New data file: a YAML file of its own in the data folder, opened.
  await clickMoved(page, '#menu-file + .menu-list [data-new="data"]');
  await answer('carol');
  await page.waitForSelector('#tabs [data-tab="data:f:carol.yaml"]');
  assert.equal(readFileSync(join(dir, 'data/carol.yaml'), 'utf8'), '{}\n');
  // The data folder is the tree's root; its right-click makes a data file inside a folder too.
  await page.click('#explorer-data [data-dir="users"]', { button: 'right' });
  await page.click('.dv-menu button:has-text("New data file here")');
  await answer('bob');
  await page.waitForSelector('#tabs [data-tab="data:f:users/bob.yaml"]');
  assert.ok(existsSync(join(dir, 'data/users/bob.yaml')));
  assert.ok(await page.isVisible('#explorer-data [data-root]'));
  // Files: a folder's right-click makes a folder or a file in it.
  await page.click('#explorer-modes [data-mode="files"]');
  await page.click('#explorer-files [data-kind="folder"][title="data"]', { button: 'right' });
  await page.click('.dv-menu button:has-text("New folder here")');
  await answer('more');
  await page.waitForFunction(() =>
    document.querySelector('#status')?.textContent?.includes('Made data/more/'),
  );
  assert.ok(existsSync(join(dir, 'data/more')));
});
