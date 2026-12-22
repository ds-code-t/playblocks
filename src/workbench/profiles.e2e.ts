// Profiles: the config's Playwright projects shown in a panel, the ones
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
import { clickMoved, openChild, profileAction } from './e2ereveal.ts';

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

  await clickMoved(page, '#profiles');
  await page.waitForSelector('#profiles-dialog[open] table.profiles');
  const rows = await page.locator('table.profiles tbody tr').allTextContents();
  assert.equal(rows.length, 2);
  assert.match(rows[0], /qa[\s\S]*https:\/\/qa\.example\.com[\s\S]*1280x720/);
  assert.match(rows[1], /phone[\s\S]*375x812[\s\S]*mobile, touch/);
  await page.check('.profile-pick[data-name="phone"]');
  await page.fill('#pref-pace', '10');
  await page.click('#profiles-ok');
  await page.waitForFunction(() =>
    /choices are in the launch block/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  // The launch block's Workbench layer: kept while the Workbench runs, never in a file.
  const [launch] = await page.evaluate(() => (window as any).pbApi.call('launch.show'));
  // Workbench runs update the local dashboard by default.
  assert.deepEqual(launch.own, { projects: ['phone'], settings: { stepPause: 10 } });
  const local = launch.rows.find((r: { key: string }) => r.key === 'localDashboard');
  assert.equal(local.from, 'Workbench');
  assert.equal(local.value, true);
  const pace = launch.rows.find((r: { key: string }) => r.key === 'stepPause');
  assert.equal(pace.from, 'Workbench');
  assert.equal(pace.value, 10);
  assert.ok(!existsSync(join(dir, '.playblocks', 'prefs.json')));
  // The dialog shows the row with its source tag.
  await clickMoved(page, '#profiles');
  await page.waitForSelector('#profiles-dialog[open] [data-launch="stepPause"]');
  assert.match(
    (await page.textContent('[data-launch="stepPause"]')) ?? '',
    /10[\s\S]*Workbench[\s\S]*default: 0/,
  );
  await page.click('#profiles-dialog button[value="cancel"]');

  // One project picked: the test runs once (both would run it twice).
  await page.click('#run');
  // Its browser has no window: the play bar says so while it runs, and not after.
  await page.waitForSelector('#run-headless:not([hidden])');
  assert.equal(await page.textContent('#run-headless'), 'headless');
  await page.waitForFunction(
    () => /1 passed, 0 failed/.test(document.querySelector('#status')!.textContent ?? ''),
    null,
    {
      timeout: 90_000,
    },
  );
  assert.equal(await page.isHidden('#run-headless'), true);
});

test('a clash between two parents is flagged in the profile editor, and settled there', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'profiles/Pega/profile.ts': 'export default profile({});\n',
    'profiles/Pega/types.selectors.yaml': 'categories:\n  Field: css=.pega\n',
    'profiles/Common/profile.ts': 'export default profile({});\n',
    'profiles/Common/types.selectors.yaml': 'categories:\n  Field: css=.common\n',
    'profiles/Claims/profile.ts': "export default profile({ includes: ['Pega', 'Common'] });\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await openChild(page, 'project/Claims');
  // Its parents: the project it sits in (the breadcrumb), and the two it includes (the fork).
  await page.waitForSelector('.pf-parent.inc');
  assert.deepEqual(await page.locator('.pf-parent.inc').allTextContents(), ['Pega×', 'Common×']);
  const clash = page.locator('.pf-clash');
  assert.equal(await clash.count(), 1);
  assert.match((await clash.textContent()) ?? '', /"field" comes from Pega and Common/);
  // The map flags it too.
  await profileAction(page, 'Inheritance map');
  await page.waitForSelector('#profile-map .node.clash[data-profile="project/Claims"]');
  // Use Common's: the winner is written on the profile block, profile.ts.
  await clash.locator('button:has-text("Use Common\'s")').click();
  await page.waitForFunction(() => !document.querySelector('.pf-clash'));
  assert.match(
    readFileSync(join(dir, 'profiles/Claims/profile.ts'), 'utf8'),
    /winners: \{\n\s+field: 'Common'/,
  );
});
