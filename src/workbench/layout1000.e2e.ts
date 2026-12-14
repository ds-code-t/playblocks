// Grok GUI findings 4 and 8 (2026-12-14): at a 1000 px window nothing is wider than the window,
// and loading the Workbench logs no console error.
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

test('a 1000 px window has no horizontal overflow and a load logs no console error', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    over: [...document.querySelectorAll('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        return (
          r.width > 0 &&
          r.right > window.innerWidth + 0.5 &&
          s.position !== 'fixed' &&
          s.visibility !== 'hidden'
        );
      })
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()}#${e.id}.${String(e.className).slice(0, 30)}`),
  }));
  assert.ok(wide.scroll <= 1000, JSON.stringify(wide));
  assert.deepEqual(errors, []);
});
