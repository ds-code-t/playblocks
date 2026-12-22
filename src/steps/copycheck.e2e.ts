// The Drawable copy's self-check against the picture of the window its read took.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver, frameDrawing } from '../driver-browser/index.ts';
import { drawFrame, frameOf, RECIPES } from '../snapshot/index.ts';
import { checkCopy } from './copycheck.ts';

/** The page as a failure reads it, its drawing checked against the picture the read took. */
async function checked(page: Page) {
  const read = await new BrowserDriver(page).read(RECIPES.failure);
  const file = read.file();
  const { drawing, assets } = await frameDrawing(page, read.drawn, read.sheets);
  const html = drawFrame(frameOf(file, drawing), (n) => assets.get(n));
  const png = Buffer.from(file.screenshot!.split(',')[1], 'base64');
  return checkCopy(page.context().browser(), html, {
    png,
    viewport: file.viewport,
    scroll: file.frame?.scroll,
  });
}

test('the drawing is checked against the picture of the window, and unreliable when it is not what was on screen', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent('<h1>Orders</h1><p>Three orders wait.</p><button>Pay</button>');
  const same = await checked(page);
  assert.equal(same?.reliable, true, JSON.stringify(same));
  // An animation lives only in the running page: the drawing cannot show it.
  await page.evaluate(() =>
    document.body.animate([{ background: 'rgb(200, 0, 0)' }, { background: 'rgb(200, 0, 0)' }], {
      duration: 1e7,
      fill: 'forwards',
    }),
  );
  const off = await checked(page);
  assert.equal(off?.reliable, false, JSON.stringify(off));
});
