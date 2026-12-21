// The Machines page: its own simple page from the toolbar, in a tab of the middle. Add a machine (plus), see its state and
// stats, pause, bench and put it back, remove it (minus). The machine here is not running, so it shows
// as not reachable; pausing and benching are still noted.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('the Machines page: add, state, pause and resume, bench and put back, remove', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // The Machines page opens in a tab of the middle.
  await clickMoved(page, '#machines');
  const tab = page.frameLocator('iframe[title="Machines"]');
  await tab.getByText('No machines yet').waitFor();
  await tab.locator('input[name=name]').fill('vdi-07');
  await tab.locator('input[name=address]').fill('127.0.0.1');
  await tab.locator('input[name=port]').fill('1');
  await tab.locator('input[name=tags]').fill('edge,finance');
  await tab.locator('#add-btn').click();
  const row = tab.locator('tr[data-name="vdi-07"]');
  await row.getByText(/not reachable/).waitFor();
  assert.match(
    readFileSync(join(dir, 'profiles', 'default', 'profile.ts'), 'utf8'),
    /'vdi-07'|"vdi-07"|vdi-07:/,
  );
  await row.getByRole('button', { name: 'Pause' }).click();
  await row.getByText(/paused centrally/).waitFor();
  await row.getByRole('button', { name: 'Resume' }).click();
  await row.getByText(/not reachable/).waitFor();
  await row.getByRole('button', { name: 'Bench' }).click();
  await row.getByText(/benched: benched on the Machines page/).waitFor();
  await row.getByRole('button', { name: 'Put back' }).click();
  await row.getByText(/not reachable/).waitFor();
  await row.getByRole('button', { name: '−' }).click();
  await tab.getByText('No machines yet').waitFor();
});
