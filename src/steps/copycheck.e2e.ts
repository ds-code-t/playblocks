// The Drawable copy's self-check against the live window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver, frameDrawing } from '../driver-browser/index.ts';
import { drawFrame, frameOf } from '../snapshot/index.ts';
import { checkCopy } from './copycheck.ts';

async function drawn(page: Page): Promise<string> {
  const d = new BrowserDriver(page);
  const read = await d.read();
  const file = read.file();
  const { drawing, assets } = await frameDrawing(page, read.drawn, read.sheets);
  return drawFrame(frameOf(file, drawing), (n) => assets.get(n));
}

test('the drawing is checked against the live window, and unreliable when it is not what was on screen', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent('<h1>Orders</h1><p>Three orders wait.</p><button>Pay</button>');
  const same = await checkCopy(page, await drawn(page));
  assert.equal(same?.reliable, true, JSON.stringify(same));
  // An animation lives only in the running page: the drawing cannot show it.
  await page.evaluate(() =>
    document.body.animate([{ background: 'rgb(200, 0, 0)' }, { background: 'rgb(200, 0, 0)' }], {
      duration: 1e7,
      fill: 'forwards',
    }),
  );
  const off = await checkCopy(page, await drawn(page));
  assert.equal(off?.reliable, false, JSON.stringify(off));
});
