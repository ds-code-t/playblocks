// The page in the Workbench: Page and Record shows the session's page as a live picture, and a click,
// typing and a pick on the picture happen on the page itself.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { clickMoved } from './e2ereveal.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const PAGE = `<!doctype html><html><body style="margin:0;font:16px sans-serif">
<button id="buy" style="position:absolute;left:20px;top:20px;width:120px;height:40px" onclick="document.getElementById('out').textContent='bought'">Buy</button>
<input id="name" aria-label="Name" style="position:absolute;left:20px;top:100px;width:200px;height:30px">
<p id="out" style="position:absolute;left:20px;top:160px">idle</p>
</body></html>`;

test('the page mirrored in Page and Record: its picture live, a click and typing on it happen on the page, Pick puts an element on the palette', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };
  await agent('session', 'start', url);
  const target = wb.sessions.get().page as Page;
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await clickMoved(page, '#menu-view + .menu-list [data-command="view.page"]');
  // The picture comes, the page's own size.
  await page.waitForFunction(
    () => (document.querySelector('#mirror-img') as HTMLImageElement)?.naturalWidth > 0,
  );
  const at = async (x: number, y: number) => {
    const r = await page.evaluate(() => {
      const img = document.querySelector('#mirror-img') as HTMLImageElement;
      const b = img.getBoundingClientRect();
      return { left: b.left, top: b.top, sx: b.width / img.naturalWidth, sy: b.height / img.naturalHeight };
    });
    return { x: r.left + x * r.sx, y: r.top + y * r.sy };
  };
  // While the page's screen stays as it is, no picture is asked for again and again: one call waits.
  let asked = 0;
  page.on('request', (r) => {
    if (
      r.method() === 'POST' &&
      /"wb\.mirror"/.test(r.postData() ?? '') &&
      /"frame"/.test(r.postData() ?? '')
    )
      asked++;
  });
  await page.waitForTimeout(1500);
  assert.ok(asked <= 1, `a still page is not polled for pictures (${asked} calls in a second and a half)`);
  // A click on the picture of the button clicks the button on the page, and the new picture comes.
  const picture = () => page.evaluate(() => (document.querySelector('#mirror-img') as HTMLImageElement).src);
  const before = await picture();
  const buy = await at(80, 40);
  await page.mouse.click(buy.x, buy.y);
  await target.waitForFunction(() => document.querySelector('#out')?.textContent === 'bought');
  await page.waitForFunction(
    (was) => (document.querySelector('#mirror-img') as HTMLImageElement).src !== was,
    before,
  );
  // A click on the field, then typing on the mirror, types into the page.
  const field = await at(100, 115);
  await page.mouse.click(field.x, field.y);
  await page.keyboard.type('Ada');
  await target.waitForFunction(() => (document.querySelector('#name') as HTMLInputElement).value === 'Ada');
  // A sign that a Mac types by Alt is typed there too, and is no command of the window (Alt+3 is a panel).
  const layout = () => page.evaluate(() => JSON.stringify((window as any).pbShell.state()));
  const was = await layout();
  for (const [key, code] of [
    ['@', 'KeyL'],
    ['#', 'Digit3'],
    ['€', 'Digit2'],
  ])
    await page.dispatchEvent('#mirror', 'keydown', {
      key,
      code,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
  await target.waitForFunction(
    () => (document.querySelector('#name') as HTMLInputElement).value === 'Ada@#€',
  );
  assert.equal(await layout(), was);
  // Pick, then a click on the button: it is on Picked on the page.
  await page.click('#mirror-pick');
  await page.mouse.click(buy.x, buy.y);
  await page.waitForFunction(() => /Buy/.test(document.querySelector('#palette')?.textContent ?? ''));
});
