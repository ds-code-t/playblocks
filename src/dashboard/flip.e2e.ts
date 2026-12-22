// The dashboard's flip book, on a real run: the pictures, the marks over them, the log around the
// moment and the playhead that moves them all; a failure opens with every element's box, and a click
// tells what one is. Built for a site with no hub, the pictures and the log are there and a page says
// where it can be drawn.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { startWorkbench } from '../workbench/index.ts';
import { buildSite, staticServer } from './site.ts';

const SPEC = `import { pb, test } from 'playblocks';
test('order', async ({ page }) => {
  await page.setContent('<h1>Order</h1><label>Name <input id="n"></label><button onclick="document.getElementById(\\'out\\').textContent = \\'Card declined\\'">Pay</button><p id="out"></p>');
  await pb('enter "Ada" into the "Name" Textbox');
  await pb('click the "Pay" Button');
  await pb('ensure the "Order placed" Text is visible');
});
`;

test("a run's flip book, with a hub and without one", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, expect: { timeout: 1000 } });\n",
    'order.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const results = join(dir, 'playblocks-results');
  const launch = readdirSync(results).find((l) => existsSync(join(results, l, 'launch.json')))!;
  const folder = readdirSync(join(results, launch)).find((d) =>
    existsSync(join(results, launch, d, 'record.json')),
  )!;
  // Nothing of the view is stored: the log is the record.
  assert.ok(!existsSync(join(results, launch, folder, 'flip.json')));
  const run = encodeURIComponent(`${launch}/${folder}`);

  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const open = async (url: string): Promise<Page> => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    await page.goto(url);
    await page.waitForSelector('body[data-ready]');
    return page;
  };

  const hub = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => hub.stop());
  const at = (q: string) => `${new URL(hub.url).origin}/dashboard/flip.html?t=${hub.token}&run=${run}${q}`;
  const page = await open(at(''));
  const where = () => page.textContent('.fb-where');
  // The pictures: the first one, then the next moment, each with what the step changed.
  await page.waitForFunction(
    () => (document.querySelector('.fb-picture img') as HTMLImageElement)?.naturalWidth > 0,
  );
  const first = await where();
  await page.click('.fb-next');
  assert.notEqual(await where(), first);
  // A step moves every view. What was given next is over the picture it was given on (the press on Pay
  // over the picture the step before left), and Raw takes every mark away.
  await page.locator('.fb-steps button', { hasText: 'click the "Pay" Button' }).first().click();
  assert.match((await where()) ?? '', /step \d+ of \d+: click the "Pay" Button/);
  await page.click('.fb-prev');
  assert.ok(await page.locator('.fb-press').count());
  await page.check('.fb-raw');
  assert.equal(await page.locator('.fb-layer:not([hidden])').count(), 0);
  await page.uncheck('.fb-raw');
  // The page as the step met it: what was typed is in it, and the element it acted on is numbered.
  await page.click('[data-view="page"]');
  await page.locator('.fb-steps button', { hasText: 'click the "Pay" Button' }).first().click();
  await page.frameLocator('.fb-copy iframe').locator('#n[value="Ada"]').waitFor();
  assert.equal(await page.locator('.fb-step').getAttribute('title'), 'click the "Pay" Button');
  assert.ok((await page.locator('.fb-other').count()) >= 1, 'the step before is numbered too');
  // The log around the moment, narrowed to words; a row moves the playhead.
  await page.check('.fb-whole');
  await page.fill('.fb-entries input[type="search"]', 'enter "Ada"');
  assert.ok(await page.locator('.fb-rows li').count());
  await page.locator('.fb-rows button').first().click();
  assert.match((await where()) ?? '', /enter "Ada" into the "Name" Textbox/);

  // Opened at the failure: every element over its picture, and what one is.
  const failed = await open(at('&at=failure'));
  await failed.waitForSelector('.fb-act');
  const pay = failed.locator('.fb-act[title=\'button "Pay"\']');
  const b = (await pay.boundingBox())!;
  await failed.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  assert.match((await failed.textContent('.fb-about')) ?? '', /button "Pay"\nlevel: visible/);

  // A site with no hub: the same component over the same record, but a page.
  const out = tempDir(t, 'pb-flip-site-');
  await buildSite(results, out, { mode: 'published' });
  const server = staticServer(out);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const hosted = await open(
    `http://127.0.0.1:${(server.address() as { port: number }).port}/flip.html?run=${run}`,
  );
  await hosted.waitForFunction(
    () => (document.querySelector('.fb-picture img') as HTMLImageElement)?.naturalWidth > 0,
  );
  await hosted.click('[data-view="page"]');
  await hosted.waitForFunction(() =>
    /where a hub answers/.test(document.querySelector('.fb-sides')!.textContent ?? ''),
  );
});
