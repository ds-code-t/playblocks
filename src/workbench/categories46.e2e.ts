// Phase 46: categories as editable blocks. The Workbench lists every category; editing Loading
// writes the project's own copy (with where it looks) into categories.selectors.yaml, the step
// language uses it at once, and Reset brings back PlayBlocks' defaults.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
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

test('categories: listed, edited as a query with where to look, and reset', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // The element types are an Inspector tab.
  await page.click('#itab-types');
  await page.waitForSelector('#category-list li[data-category="loading"]');
  assert.match(
    (await page.getAttribute('li[data-category="loading"]', 'title')) ?? '',
    /aria-busy.*looks anywhere/,
  );
  assert.match((await page.getAttribute('li[data-category="button"]', 'title')) ?? '', /looks here only/);

  // Edit Loading: drop the .loading class marker, keep looking anywhere.
  // A type opens as its definition; its query is edited from there.
  await page.click('li[data-category="loading"] button.link');
  await page.waitForSelector('#type-dialog[open]');
  await page.click('#type-body button:has-text("Edit query")');
  await page.waitForSelector('#query-dialog[open]');
  assert.equal(await page.isHidden('#query-where-row'), false);
  assert.equal(await page.inputValue('#query-where'), 'anywhere');
  await page.waitForFunction(() =>
    /aria-busy/.test(document.querySelector('#query-text')!.textContent ?? ''),
  );
  await page.evaluate(() => (document.querySelector('#query-dialog') as HTMLDialogElement).close('ok'));
  await page.waitForFunction(() =>
    /^Saved the category loading/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  const file = join(dir, 'categories.selectors.yaml');
  assert.ok(existsSync(file));
  assert.match(readFileSync(file, 'utf8'), /loading:\n\s+query: .*aria-busy.*\n\s+where: anywhere/);
  await page.waitForSelector('li[data-category="loading"] button:not(.link)');
  // Reset: the project's copy goes, the defaults are back.
  await page.click('li[data-category="loading"] button:not(.link)');
  await page.waitForFunction(() =>
    /back to the defaults/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  assert.doesNotMatch(readFileSync(file, 'utf8'), /loading/);
});
