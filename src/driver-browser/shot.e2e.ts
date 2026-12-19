// A picture writes nothing into the page: Playwright's default hides the text caret by writing a
// style onto every field for the instant of the shot, and `shot` (every picture's one way) leaves
// the caret be.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { RECIPES } from '../snapshot/index.ts';
import { BrowserDriver, shot } from './index.ts';

test('pictures of a page, an element and a snapshot change nothing in the page', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent(`<input id="name" value="Ada"><button>Save</button>
    <script>
      // The page counts every change made to it: nodes, attributes (a style too) and text.
      window.changes = 0;
      new MutationObserver((list) => {
        window.changes += list.length;
      }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    </script>`);
  await page.locator('#name').focus();
  const changes = () => page.evaluate(() => (window as unknown as { changes: number }).changes);
  const driver = new BrowserDriver(page);
  assert.ok((await shot(page)).length > 100);
  assert.ok((await shot(page.locator('button'))).length > 100);
  assert.ok((await shot((await page.$('#name'))!, { timeout: 2000 })).length > 100);
  assert.ok((await driver.screenshot({ fullPage: true })).length > 100);
  assert.ok((await driver.picture()).png.length > 100);
  assert.ok((await driver.snapshot(RECIPES.agent)).screenshot);
  assert.equal(await changes(), 0);
  // Playwright's own default does write one (called here without `shot`, to see it).
  await Reflect.apply(page.screenshot, page, []);
  assert.ok((await changes()) > 0, 'the default hides the caret with a style on the field');
});
