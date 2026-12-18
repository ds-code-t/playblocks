// A run locked to the most passive level never reads a page from inside it (Dan, 2026-12-17): where
// the capture would need the in-page reader, it is refused, saying why.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { RECIPES } from '../snapshot/index.ts';
import { BrowserDriver, passiveLock } from './index.ts';

test('locked to passive, the in-page reader is refused; otherwise it is used', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<button>Save</button>');
  const d = new BrowserDriver(page);
  const walker = { ...RECIPES.step, base: 'walker' as const };
  assert.ok((await d.snapshot(walker)).html.includes('Save'));
  passiveLock.on = () => true;
  t.after(() => {
    passiveLock.on = () => false;
  });
  await assert.rejects(d.snapshot(walker), /cannot be read passively: the recipe asks for the walker/);
  // From outside it still reads.
  assert.ok((await d.snapshot()).html.includes('Save'));
});
