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
    op: 'wb.layout',
    do: 'theme:dark',
    shortcut: 'Alt+N',
  });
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
  assert.equal(said.at(-1), 'Theme at night Alt+N');
  await page.keyboard.press('Escape');
  // Its key does it; the key it had does nothing, and the one of the project's own command does that.
  const layout = () => page.evaluate(() => (window as any).pbShell.state());
  const was = (await layout()).chat.collapsed;
  await page.keyboard.press('Alt+Shift+4');
  assert.equal((await layout()).chat.collapsed, was);
  await page.keyboard.press('Alt+j');
  assert.equal((await layout()).chat.collapsed, !was);
  await page.keyboard.press('Alt+n');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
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
