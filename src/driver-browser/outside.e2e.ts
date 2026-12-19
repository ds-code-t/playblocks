// What the outside reader takes from DevTools alone: a text area's typed value (in DOMSnapshot's
// reply). No script runs in the page for it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from './index.ts';

const launch = () => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
};

test("a text area's typed value comes from the reply: in a frame and a closed shadow root too, and the page sees no read", async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<textarea id="a">start</textarea>
    <textarea id="same">as written</textarea>
    <div id="host"></div>
    <iframe srcdoc="<textarea>frame start</textarea>"></iframe>
    <script>
      // The page counts every read of a text area's value in its own world.
      window.reads = 0;
      const own = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
      Object.defineProperty(HTMLTextAreaElement.prototype, 'value', {
        get() { window.reads++; return own.get.call(this); },
        set(v) { own.set.call(this, v); },
      });
      const root = document.getElementById('host').attachShadow({ mode: 'closed' });
      root.innerHTML = '<textarea>closed start</textarea>';
      root.querySelector('textarea').value = 'typed in closed';
    </script>`);
  await page.locator('#a').fill('typed by hand');
  await page.frameLocator('iframe').locator('textarea').fill('typed in the frame');
  await page.evaluate(() => {
    (window as unknown as { reads: number }).reads = 0;
  });
  const file = await new BrowserDriver(page).snapshot();
  assert.match(file.html, /<textarea [^>]*id="a"[^>]*data-pb-value="typed by hand">start</);
  assert.match(file.html, /<textarea [^>]*id="same"[^>]*data-pb-value="as written">as written</);
  assert.match(
    file.html,
    /<textarea [^>]*data-pb-closed="1"[^>]*data-pb-value="typed in closed">closed start</,
  );
  assert.match(
    file.html,
    /<textarea data-pb-id="f1n\d+"[^>]*data-pb-value="typed in the frame"[^>]*>frame start</,
  );
  assert.equal(await page.evaluate(() => (window as unknown as { reads: number }).reads), 0);
});
