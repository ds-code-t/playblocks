// Switch pills (Dan, 2026-12-05 02:01, locked): a true-or-false value drawn as a toggle and flipped
// by clicking; the sentence keeps the ordinary value {{true}} or {{false}}.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const SPEC = `import { test, pb } from 'playblocks';

test('p', async () => {
  await pb('save "{{true}}" as "publish"');
});
`;

test('a true-or-false pill is a switch: clicking flips it and the file follows', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForSelector('.pb-switch');
  // Bring the pill into view first: the workspace may open with it outside the window.
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const pill = ws.getAllBlocks(false).find((b: any) => b.type === 'pb_pill' && b.switch_);
    ws.centerOnBlock(pill.id);
  });
  await page.waitForTimeout(300);
  const box = await page.locator('.pb-switch').first().boundingBox();
  assert.ok(box, 'the switch is drawn');
  const vp = page.viewportSize()!;
  assert.ok(
    box!.x >= 0 && box!.y >= 0 && box!.x < vp.width && box!.y < vp.height,
    `on screen: ${JSON.stringify(box)}`,
  );
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .some((b: any) => b.type === 'pb_pill' && b.switch_ === 'false'),
  );
  await page.click('#save');
  for (let i = 0; i < 40 && !readFileSync(join(dir, 'p.spec.ts'), 'utf8').includes('{{false}}'); i++)
    await page.waitForTimeout(150);
  assert.match(readFileSync(join(dir, 'p.spec.ts'), 'utf8'), /save "\{\{false\}\}" as "publish"/);
});
