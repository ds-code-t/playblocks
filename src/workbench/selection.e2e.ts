// The shared block selection and the agent's hold on the window (W10 and gaps G1, G2, G4 to G9,
// 2026-12-14): the selection stays drawn when focus moves away, Shift+click takes a range and
// Ctrl+click toggles, the agent reads and sets it and highlights without changing it; the agent
// opens and closes a menu, closes a dialog, sets "Follow the agent", adds a block, opens a definition
// by pointer, and sees what the person changed. Windows and Chrome (Grok's run).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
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
test('steps', async () => {
  await pb('click the "One" Button');
  await pb('click the "Two" Button');
  await pb('click the "Three" Button');
  await pb('click the "Four" Button');
});
`;

async function setup(t: TestContext) {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  mkdirSync(join(dir, 'tests'), { recursive: true });
  writeFileSync(join(dir, 'tests', 's.spec.ts'), SPEC);
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  writeFileSync(join(dir, 'data', 'users', 'ada.yaml'), 'name: Ada\nrole: admin\n');
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, any>;
  };
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.open', 'tests/s.spec.ts');
  await page.waitForSelector('body[data-opened="tests/s.spec.ts"]');
  return { agent, page };
}
const stepBox = (page: Page, n: number) =>
  page.evaluate((k) => {
    const ws = (window as any).pbWorkspace;
    const steps = ws.getAllBlocks(true).filter((b: any) => b.type === 'pb_line');
    const r = steps[k].getSvgRoot().getBoundingClientRect();
    return { x: r.left + 12, y: r.top + 8 };
  }, n);
const selectedCount = (page: Page) => page.locator('g.pb-selected').count();

test('the selection persists, takes ranges and toggles, and is the one the agent reads and sets', async (t) => {
  const { agent, page } = await setup(t);
  const one = await stepBox(page, 0);
  await page.mouse.click(one.x, one.y);
  const three = await stepBox(page, 2);
  await page.keyboard.down('Shift');
  await page.mouse.click(three.x, three.y);
  await page.keyboard.up('Shift');
  assert.equal(await selectedCount(page), 3, 'Shift+click: the range from the anchor');
  const two = await stepBox(page, 1);
  await page.keyboard.down('Control');
  await page.mouse.click(two.x, two.y);
  await page.keyboard.up('Control');
  assert.equal(await selectedCount(page), 2, 'Ctrl+click takes one out');
  // Focus elsewhere: the explorer, the chat, then out of the window. The selection stays drawn.
  await page.click('#explorer');
  await page.focus('#chat-text');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await selectedCount(page), 2);
  // Coming back to the canvas on its empty space only brings the canvas back; a second click on
  // empty space, the canvas in use, clears it (checked below, after the agent's part).
  const blank = await page.evaluate(() => {
    const r = document.querySelector('#blockly')!.getBoundingClientRect();
    return { x: r.right - 120, y: r.bottom - 60 };
  });
  await page.mouse.click(blank.x, blank.y);
  assert.equal(await selectedCount(page), 2, 'the click that comes back keeps the selection');
  // Every selected block the same strength, the anchor labelled.
  const widths = await page.$$eval('g.pb-selected > .blocklyPath', (ps) =>
    ps.map((p) => getComputedStyle(p).strokeWidth),
  );
  assert.ok(
    widths.every((w) => Number.parseFloat(w) >= 3),
    JSON.stringify(widths),
  );
  assert.equal(await page.locator('g.pb-selected[data-pb-sel*="anchor"]').count(), 1);
  // The agent reads the same selection...
  const st = await agent('wb.state');
  assert.equal(st.selection.canvas.selected.length, 2);
  assert.ok(st.selection.canvas.selected.every((s: any) => s.by === 'person'));
  // ...sets it (labelled by agent), and highlights without changing it.
  await agent('wb.select', '#4', '--add');
  await page.waitForSelector('g.pb-selected[data-pb-sel*="selected by agent"]', { state: 'attached' });
  await agent('wb.highlight', '--blocks', '#2');
  await page.waitForSelector('g.pb-highlight[data-pb-sel*="highlighted by agent"]', { state: 'attached' });
  assert.equal(await selectedCount(page), 3);
  assert.match((await page.textContent('#status-selection')) ?? '', /3 blocks selected/);
  await page.mouse.click(blank.x, blank.y);
  assert.equal(await selectedCount(page), 0, 'a click on empty space, the canvas in use, clears it');
  // A change the person makes reaches the agent as an event.
  await page.mouse.click(one.x, one.y);
  const ev = await agent('events.wait', '--after', '0', '--types', 'selection', '--timeout', '5000');
  assert.ok(
    (ev.events ?? []).some((e: any) => e.type === 'selection'),
    JSON.stringify(ev),
  );
});

test('the agent opens and closes a menu, closes a dialog, sets Follow the agent, adds a block, opens a definition and lists commands (G1, G2, G4, G5, G6, G9)', async (t) => {
  const { agent, page } = await setup(t);
  await agent('wb.menu', 'view');
  await page.waitForSelector('#menubar .menu[data-menu="view"] .menu-list:not([hidden])');
  assert.equal((await agent('wb.state')).menu, 'view');
  await agent('wb.menu', '--close');
  assert.equal((await agent('wb.state')).menu, null);
  await page.evaluate(() => (document.querySelector('#shortcuts-dialog') as HTMLDialogElement).showModal());
  assert.deepEqual((await agent('wb.state')).dialogs, ['shortcuts-dialog']);
  await agent('wb.dialog', 'shortcuts-dialog');
  assert.deepEqual((await agent('wb.state')).dialogs, []);
  await agent('wb.layout', '--follow', 'true');
  assert.equal(await page.isChecked('#follow-agent'), true);
  assert.equal((await agent('wb.state')).follow, true);
  const before = await page.locator('g.blocklyDraggable').count();
  await agent('wb.add', 'pb_if');
  assert.ok((await page.locator('g.blocklyDraggable').count()) > before);
  const cmds = await agent('wb.search', '>');
  assert.ok((cmds.commands ?? []).length > 5, JSON.stringify(cmds));
  await agent('wb.search', '--clear');
  assert.equal(await page.inputValue('#search'), '');
  await agent('categories.set', 'Picker', 'css=.pick');
  await agent('wb.open', 'defs:project/type/picker');
  await page.waitForSelector('#def-editor.on');
  // G9: the Data mode lists the data files' rows on the first call.
  const data = await agent('wb.explorer', '--mode', 'data');
  assert.equal(data.mode, 'data');
  assert.ok(
    data.rows.some((r: any) => r.text === 'users'),
    JSON.stringify(data),
  );
});
