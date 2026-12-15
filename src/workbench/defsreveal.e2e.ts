// Grok GUI finding 5 (2026-12-14): the first reveal into the Definitions mode must wait for its rows,
// not fail because they have not loaded yet.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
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

test('the first wb.explorer --reveal into Definitions finds its row', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  await agent('profile.new', 'Pega');
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // The very first call into the mode: no earlier reveal or click has drawn it.
  const r = await agent('wb.explorer', '--reveal', 'defs:profiles/Pega/types');
  assert.equal(r.mode, 'definitions');
  await page.locator('#explorer-defs [role=treeitem][title^="defs:profiles/Pega/types"]').waitFor();
});

// Grok r2 (Fix 6 not done): the project's own node expands on a click and on a reveal, and
// wb.open defs:project/types/picker opens that type as blocks.
test("the project's own definitions expand, reveal and open as blocks", async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  await agent('categories.set', 'Picker', 'css=.pick');
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.explorer', '--mode', 'definitions');
  const node = page.locator('#explorer-defs [role=treeitem][title^="defs:project"]').first();
  await node.click();
  await page.locator('#explorer-defs [role=treeitem][title^="defs:project/types"]').first().waitFor();
  assert.equal(await node.getAttribute('aria-expanded'), 'true', 'a click expands it');
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await agent('wb.explorer', '--reveal', 'defs:project/types/picker');
  await page.locator('#explorer-defs [role=treeitem][title^="defs:project/types/picker"]').waitFor();
  await agent('wb.open', 'defs:project/types/picker');
  await page.waitForSelector('#def-editor:not([hidden])');
});
