import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { completeCopy } from './copy.ts';

test('the complete copy: closed shadow roots, a cross-origin frame, typed values, no scripts, secrets masked (G37)', async () => {
  const frame = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end('<input id="fin"><script>window.x=1</script>');
  });
  await new Promise<void>((ok) => frame.listen(0, '127.0.0.1', ok));
  const port = (frame.address() as { port: number }).port;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    // localhost and 127.0.0.1 are different origins: the frame lives in its own process.
    await page.setContent(`<input id="name"><input type="password" id="pw">
      <div id="host"></div><iframe src="http://localhost:${port}/"></iframe>
      <script>document.getElementById('host').attachShadow({ mode: 'closed' }).innerHTML = '<button>Inside closed</button>';</script>`);
    await page.waitForLoadState('load');
    await page.fill('#name', 'Ada typed');
    await page.fill('#pw', 'hunter22');
    await page.frameLocator('iframe').locator('#fin').fill('typed in the frame');
    const c = await completeCopy(page);
    assert.ok(c.html, c.note);
    assert.match(
      c.html!,
      /<template shadowrootmode="open" data-pb-was="closed"><button>Inside closed<\/button>/,
    );
    assert.match(c.html!, /value="Ada typed"/);
    assert.ok(!c.html!.includes('hunter22'), 'a password never leaves');
    assert.match(c.html!, /srcdoc="[^"]*typed in the frame/);
    assert.ok(!/<script/i.test(c.html!), 'no scripts');
    assert.equal(c.frames, 1);
    assert.equal(c.shadows, 1);
  } finally {
    await browser.close();
    frame.close();
  }
});
