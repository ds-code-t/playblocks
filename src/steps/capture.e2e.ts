// One capture per page per moment (C4): reused within a phrase while nothing changed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { newMoment, pageCapture } from './capture.ts';

test('a capture is reused until the page changes or a new phrase starts', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<input id="a"><button>Go</button>');
    const a = await pageCapture(page);
    assert.equal(a.reused, false);
    const b = await pageCapture(page);
    assert.equal(b.reused, true);
    assert.equal(b.file, a.file);
    await page.fill('#a', 'typed'); // input: no DOM mutation, but the counter hears it
    assert.equal((await pageCapture(page)).reused, false);
    assert.equal((await pageCapture(page)).reused, true);
    await page.evaluate(() => document.body.append('more'));
    assert.equal((await pageCapture(page)).reused, false);
    newMoment();
    assert.equal((await pageCapture(page)).reused, false, 'a new phrase captures again');
  } finally {
    await browser.close();
  }
});
