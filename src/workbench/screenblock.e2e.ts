// The screen block opens with its picture, its look setting, and the steps inside, and saves back.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { shot } from '../driver-browser/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb, screen } from 'playblocks';

test('s', async () => {
  await screen('Open account', async () => {
    await pb('click the "Open" Button');
  }, { look: 'layout' });
});
`;

test('the screen block shows its picture and saves back', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  // A recorded picture: take one of a tiny page.
  const tiny = await browser.newPage({ viewport: { width: 300, height: 200 } });
  await tiny.setContent('<button>Open</button>');
  mkdirSync(join(dir, 'screens', 'Open-account'), { recursive: true });
  writeFileSync(join(dir, 'screens', 'Open-account', 'screen.png'), await shot(tiny));
  await tiny.close();
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForFunction(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_screen');
    return b && String(b.getField('PICTURE').getValue()).startsWith('data:image/png');
  });
  const look = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((x: any) => x.type === 'pb_screen')
      .getFieldValue('LOOK'),
  );
  assert.equal(look, 'layout');
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_screen');
    b.setFieldValue('looks', 'LOOK');
  });
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  assert.match(readFileSync(join(dir, 'p.spec.ts'), 'utf8'), /\}, \{ look: 'looks' \}\);/);
});
