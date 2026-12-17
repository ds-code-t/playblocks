// Marks on the dashboard and ledger pages (the open gaps, 2026-12-17): wb.mark reaches an element of
// the Dashboard panel's page by its words (wb:dashboard:<words>), drawn there with the marks' look.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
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

test('a mark on the dashboard page, by its words', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  assert.ok((await agent('wb.dashboard')).ok);
  const frame = page.frameLocator('#dash-frame');
  await frame.locator('h1, h2, button, a').first().waitFor();
  const words = (await frame.locator('button, a, h1, h2').first().innerText()).trim();
  const m = await agent('wb.mark', `wb:dashboard:${words}`, '--style', 'point', '--note', 'Look here');
  assert.ok(m.ok, JSON.stringify(m.err));
  await frame.locator('[data-pb-mark="point"]').waitFor();
  assert.match(await frame.locator('[data-pb-mark="point"] .pb-mark-word').innerText(), /Look here/);
});
