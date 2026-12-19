// Element types in the profile editor: every type is listed under "element type", the built-in ones
// faded and tagged PlayBlocks. Overriding Loading at the project writes the project's own copy (with
// where it looks) into categories.selectors.yaml; Reset here brings back PlayBlocks' defaults.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { openKind } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('element types: listed in the profile editor, overridden at the project, and reset', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // The profile on the right: the project's element types.
  await openKind(page, 'type');
  const loading = '.pf-entry[data-path=\'["project","type","Loading"]\']';
  await page.waitForSelector(loading);
  assert.equal(await page.getAttribute(loading, 'data-mark'), 'locked');
  // Where it comes from is on hover, with its forms.
  assert.match((await page.getAttribute(loading, 'title')) ?? '', /from PlayBlocks/);
  // Right-click ▸ Override here: the project's own copy, looking anywhere as the built-in does.
  await page.click(loading, { button: 'right' });
  await page.click('.pf-menu button:has-text("Override here")');
  await page.waitForSelector(`${loading}[data-mark="overrides"]`);
  const file = join(dir, 'categories.selectors.yaml');
  assert.ok(existsSync(file));
  assert.match(readFileSync(file, 'utf8'), /Loading:\n(\s+.*\n)*\s+where: anywhere/);
  // Reset here: the project's copy goes, the defaults are back.
  await page.click(loading, { button: 'right' });
  await page.click('.pf-menu button:has-text("Reset here")');
  await page.waitForSelector(`${loading}[data-mark="locked"]`);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /Loading/i);
});
