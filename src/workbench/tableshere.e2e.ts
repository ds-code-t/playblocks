// The window as the project's profile has it: a command it renames, gives another key or switches off,
// in the menus, the palette and on the keyboard, one of its own at the end of its menu, and a block it
// renames or switches off, in the Blocks tab and for an agent.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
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

test("the menus, the keys and the Blocks tab follow the project's commands and blocks", async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  defineIn(dir, 'command', 'view.map', 'off');
  defineIn(dir, 'command', 'view.theme.light', 'off');
  defineIn(dir, 'command', 'view.chat', { above: true, title: 'Ask the agent', shortcut: 'Alt+J' });
  defineIn(dir, 'command', 'mine.night', {
    title: 'Theme at night',
    menu: 'View',
    do: 'theme:dark',
    shortcut: 'Alt+N',
  });
  defineIn(dir, 'command', 'mine.day', { title: 'By day', menu: 'View', do: 'theme:light', shortcut: '!' });
  defineIn(dir, 'block', 'pb_table', 'off');
  defineIn(dir, 'block', 'pb_log', { above: true, name: 'message' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('#menu-view');
  const items = await page.locator('.menu[data-menu="view"] [role=menuitem]:visible').allInnerTexts();
  const said = items.map((x) => x.replace(/\s+/g, ' ').trim());
  assert.equal(
    said.some((x) => /^(Map of tests and flows|Theme: light|Chat)/.test(x)),
    false,
    said.join(' | '),
  );
  assert.ok(said.includes('Ask the agent Alt+J'), said.join(' | '));
  assert.deepEqual(said.slice(-2), ['By day !', 'Theme at night Alt+N']);
  await page.keyboard.press('Escape');
  // Its key does it; the key it had does nothing, and the one of the project's own command does that.
  const layout = () => page.evaluate(() => (window as any).pbShell.state());
  const was = (await layout()).chat.collapsed;
  await page.keyboard.press('Alt+Shift+4');
  assert.equal((await layout()).chat.collapsed, was);
  await page.keyboard.press('Alt+j');
  assert.equal((await layout()).chat.collapsed, !was);
  await page.keyboard.press('Alt+n');
  const theme = () => page.getAttribute('html', 'data-theme');
  assert.equal(await theme(), 'dark');
  // As other keyboards send them: a sign on a digit's key, and Alt with a letter on a Mac and in Russian.
  const press = (keys: { key: string; code: string; altKey?: true; shiftKey?: true }, at = 'body') =>
    page.locator(at).dispatchEvent('keydown', { ...keys, bubbles: true, cancelable: true });
  await press({ key: '!', code: 'Digit1', shiftKey: true });
  assert.equal(await theme(), 'light');
  await press({ key: '˜', code: 'KeyN', altKey: true });
  assert.equal(await theme(), 'dark');
  await press({ key: '!', code: 'Digit1', shiftKey: true }, '#search');
  assert.equal(await theme(), 'dark', 'typed into a field, it is a letter of the text');
  await press({ key: '!', code: 'Digit1', shiftKey: true });
  await press({ key: 'т', code: 'KeyN', altKey: true }, '#search');
  assert.equal(await theme(), 'dark');
  // The palette lists the same, and an agent runs none that is off.
  await page.fill('#search', '>theme');
  assert.deepEqual(
    (await page.locator('#search-results [data-run]').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')),
    ['View ▸ Theme: dark', 'View ▸ Theme: system', 'View ▸ Theme at night Alt+N'],
  );
  assert.match(
    await page.evaluate(() => {
      try {
        return (window as any).pbShell.run('view.map') && 'it ran';
      } catch (e) {
        return (e as Error).message;
      }
    }),
    /no command "view\.map"/,
  );
  await page.fill('#search', '');
  // The Blocks tab offers the one under its name, and not the other; an agent is told so.
  const tab = page.getByRole('tree', { name: 'Blocks' });
  await tab.waitFor();
  await page.evaluate(() => (window as any).pbProfiles.revealBlock('pb_log'));
  assert.match(await tab.locator('[data-block="pb_log"]').innerText(), /message/);
  assert.equal(await page.evaluate(() => (window as any).pbProfiles.revealBlock('pb_table')), null);
  const blocks = (await page.evaluate(() => (window as any).pbApi.call('wb.blocks', {}))) as {
    blocks: { type: string }[];
  }[];
  const types = blocks.flatMap((g) => g.blocks.map((b) => b.type));
  assert.deepEqual([types.includes('pb_log'), types.includes('pb_table')], [true, false]);
  assert.deepEqual(errors, []);
});

test('a command stands in the menu its definition says, a new one too, and does what it says by the key it gives', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  defineIn(dir, 'command', 'help.styles', { above: true, menu: 'view', title: 'What the styles say' });
  defineIn(dir, 'command', 'view.reset', { above: true, menu: 'Focus' });
  defineIn(dir, 'command', 'file.new-function', {
    title: 'Dark',
    menu: 'File',
    do: 'theme:dark',
    shortcut: 'Shift+Ctrl+Y',
  });
  defineIn(dir, 'command', 'mine.light', {
    title: 'Light',
    menu: 'Our own',
    do: 'theme:light',
    shortcut: 'alt+y',
  });
  defineIn(dir, 'command', 'mine.styles', { title: 'The styles', menu: 'our own', click: '#help-styles' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const theme = () => page.getAttribute('html', 'data-theme');
  const itemsOf = async (menu: string) => {
    await page.locator('#menubar .menu-btn', { hasText: new RegExp(`^${menu}$`) }).click();
    const said = await page
      .locator('#menubar .menu-list:not([hidden]) [role=menuitem]:visible')
      .allInnerTexts();
    await page.keyboard.press('Escape');
    return said.map((x) => x.replace(/\s+/g, ' ').trim());
  };
  const [view, help, file, own] = [
    await itemsOf('View'),
    await itemsOf('Help'),
    await itemsOf('File'),
    await itemsOf('Our own'),
  ];
  assert.equal(view.at(-1), 'What the styles say', view.join(' | '));
  assert.equal(view.includes('Reset layout'), false, 'under Focus it is in the palette alone');
  assert.equal(
    help.some((x) => /styles/i.test(x)),
    false,
    help.join(' | '),
  );
  // One that does something else now stands where it was, and is no longer the control it clicked.
  assert.ok(file.includes('Dark Ctrl+Shift+Y') && !file.includes('New function'), file.join(' | '));
  assert.deepEqual(own, ['Light Alt+Y', 'The styles']);
  await page.keyboard.press('Control+Shift+Y');
  assert.equal(await theme(), 'dark');
  await page.keyboard.press('Alt+y');
  assert.equal(await theme(), 'light');
  // With no Shift it is another key, which nothing has.
  await page.keyboard.press('Control+y');
  assert.equal(await theme(), 'light');
  await page.click('#menu-file');
  await page.getByRole('menuitem', { name: 'Dark' }).click();
  assert.equal(await theme(), 'dark');
  // An agent opens it by its name, and is told the menus there are.
  assert.deepEqual(await page.evaluate(() => (window as any).pbShell.openMenu('Our own')), {
    menu: 'our own',
  });
  assert.equal(await page.locator('.menu-list[aria-label="Our own"]').isVisible(), true);
  await page.getByRole('menuitem', { name: 'The styles' }).click();
  await page.locator('#styles-dialog, .doc-view.on, dialog[open]').first().waitFor();
  assert.match(
    await page.evaluate(() => {
      try {
        return (window as any).pbShell.openMenu('Nope') && 'it opened';
      } catch (e) {
        return (e as Error).message;
      }
    }),
    /no menu Nope \(file, view, run, settings, help, our own\)/,
  );
  assert.deepEqual(errors, []);
});
