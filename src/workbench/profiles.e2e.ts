// Profiles (Dan, 2026-12-03, locked): the config's Playwright projects shown in a panel, the ones
// Workbench runs use picked there, with one's own preferences kept in .playblocks/ (not committed).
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

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({
  projects: [
    { name: 'qa', use: { baseURL: 'https://qa.example.com', viewport: { width: 1280, height: 720 } } },
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
});
`;
const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await page.setContent('<button>OK</button>');
  await pb('ensure the "OK" Button is visible');
});
`;

test('the profiles panel lists the projects; Workbench runs use the ones picked', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': CONFIG,
    'p.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  await page.click('#profiles');
  await page.waitForSelector('#profiles-dialog[open] table.profiles');
  const rows = await page.locator('table.profiles tbody tr').allTextContents();
  assert.equal(rows.length, 2);
  assert.match(rows[0], /qa[\s\S]*https:\/\/qa\.example\.com[\s\S]*1280x720/);
  assert.match(rows[1], /phone[\s\S]*375x812[\s\S]*mobile, touch/);
  await page.check('.profile-pick[data-name="phone"]');
  await page.fill('#pref-pace', '10');
  await page.click('#profiles-ok');
  await page.waitForFunction(() =>
    /preferences are saved/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  const prefs = JSON.parse(readFileSync(join(dir, '.playblocks', 'prefs.json'), 'utf8'));
  assert.deepEqual(prefs, { projects: ['phone'], pace: 10 });
  assert.ok(existsSync(join(dir, '.playblocks', '.gitignore')));

  // One project picked: the test runs once (both would run it twice).
  await page.click('#run');
  await page.waitForFunction(
    () => /1 passed, 0 failed/.test(document.querySelector('#status')!.textContent ?? ''),
    null,
    {
      timeout: 90_000,
    },
  );
});
