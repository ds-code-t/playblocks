// The locale list at the top of the project profile: none to start, a choice written into the
// project's default profile.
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

test('the project profile shows its locale, none to start; choosing one writes it', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.explorer', '--reveal', 'defs:project/type');
  const list = page.locator('.pf-locale select[data-locale]');
  await list.waitFor();
  assert.equal(await list.inputValue(), 'none');
  await list.selectOption('uk');
  await page.waitForFunction(() => /Locale: United Kingdom/.test(document.body.innerText));
  assert.equal((await agent('profile.locale')).locale, 'uk');
  await list.selectOption('none');
  await page.waitForFunction(() => /Locale: None/.test(document.body.innerText));
  assert.equal((await agent('profile.locale')).locale, 'none');
});
