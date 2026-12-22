// Picture queries on a high-density, scrolled page: before the frame of
// reference, the full-page picture was in device pixels and the crop landed on the wrong area.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { runSentence } from './run.ts';

test('paint~ finds the red button at device pixel ratio 2 while scrolled', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 500, height: 300 }, deviceScaleFactor: 2 });
    await page.setContent(`<body onclick="document.title = event.target.textContent">
      <div style="height:400px"></div>
      <button style="width:120px;height:40px;background:#1565c0;color:#fff;border:0">Keep</button>
      <button style="width:120px;height:40px;background:#d32f2f;color:#fff;border:0">Delete</button>
      <div style="height:1200px"></div>`);
    await page.evaluate(() => window.scrollTo(0, 250));
    registerCategory('Red Button', { query: 'role=button AND paint~#d32f2f>50%' });
    await runSentence(page, 'ensure exactly 1 Red Button is visible', { timeout: 1000 });
    await runSentence(page, 'click the Red Button', { timeout: 1000 });
    assert.equal(await page.evaluate(() => document.title), 'Delete');
    const file = await new BrowserDriver(page).snapshot();
    // The scale is the screen's: a picture from outside comes in the screen's pixels, whatever
    // pixel ratio the page is given.
    assert.equal(file.frame?.scale, 1);
    assert.equal(file.frame?.scroll.y, 250);
  } finally {
    unregisterCategory('Red Button');
    await browser.close();
  }
});
