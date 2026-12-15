// The value-style dictionary (Dan, 2026-12-03, voice): a pill shows where its value comes from and
// whether it can change. External references (into another file) are dashed with ↗; properties
// fixed when a browser opens are dotted with a lock, and setting one later is flagged on the block.
import assert from 'node:assert/strict';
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

const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('open a new Browser having "Device" set to "iPhone 13" and "Time zone" set to "Asia/Tokyo" as "Tokyo"');
  await pb('set the Browser "Time zone" setting to "Europe/Paris"');
  await pb('set the Browser "Screen size" setting to "375x812"');
  await pb('save "qa" kept constant as "env"');
  await pb('ensure "{{env}}" is "qa"');
  await pb('ensure "{{users.ada.email}}" is "{{$INITIATOR.user}}"');
  await pb('ensure "{{$BROWSER.tab.title}}" is "x"');
});
`;

test('pills are styled by where their value comes from', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'data/users.yaml': 'ada:\n  email: ada@example.com\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-pb-style="external"]').length > 0);
  const styles = (await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    return ws
      .getAllBlocks(false)
      .filter((b: any) => b.type === 'pb_pill' && b.style_ !== 'normal')
      .map((b: any) => `${b.style_}: ${b.getFieldValue('LABEL')}`);
  })) as string[];
  for (const want of [
    /^fixed: 🔒 "Device"$/,
    /^fixed: 🔒 "iPhone 13"$/,
    /^fixed: 🔒 "Time zone"$/,
    /^constant: ◇ env$/,
    /^external: ↗ users\.ada\.email$/,
    /^run-constant: ◆ SYSTEM › user$/,
    /^live: ∿ BROWSER › tab\.title$/,
  ])
    assert.ok(
      styles.some((s) => want.test(s)),
      `${want} in ${JSON.stringify(styles)}`,
    );
  // Screen size can change on an open browser: not fixed.
  assert.ok(!styles.some((s) => /Screen size/.test(s)));
  // Setting a fixed property later is flagged on its block.
  const warned = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .map((b: any) => {
        const B = (window as any).Blockly;
        const icon = b.getIcon?.(B.icons?.IconType?.WARNING) ?? b.warning;
        return String(icon?.getText?.() ?? b.fixedWarning_ ?? '');
      })
      .some((x: string) => /fixed when a browser opens/.test(x)),
  );
  assert.ok(warned);
  assert.equal(await page.locator('#value-styles-list li').count(), 7);
  await page.screenshot({ path: process.env.PB_SHOT ?? '/tmp/valuestyles.png' });
});
