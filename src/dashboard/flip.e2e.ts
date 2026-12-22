// The dashboard's flip book, on a real run: the pictures, the marks over them, the log around the
// moment and the playhead that moves them all; a failure opens with every element's box, and a click
// tells what one is; the run page links it, and each entity the run worked with opens it where it was
// used. Built for a site with no hub, the pictures and the log are there and a page says where it can
// be drawn. The step that failed shows the page it left, an element below the window is numbered where
// it stands, also in a box that was scrolled, and what was pressed after a scroll is on no picture from
// before it.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { startWorkbench } from '../workbench/index.ts';
import { buildSite, staticServer } from './site.ts';

const SPEC = `import { entity, pb, step, test } from 'playblocks';
test('order', async ({ page }) => {
  await page.setContent('<h1>Order</h1><label>Name <input id="n"></label><button onclick="document.getElementById(\\'out\\').textContent = \\'Card declined\\'">Pay</button><p id="out"></p>');
  await step('look up the account', async () => {
    entity('account', 'ACC-1', { role: 'buyer' }, 'read');
    entity('account', 'ACC-2', undefined, 'write');
  });
  await pb('enter "Ada" into the "Name" Textbox');
  await pb('click the "Pay" Button');
  await pb('track "ORD-7" under "order" that was created');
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
  await page.check('.en-whole');
  await page.fill('.fb-entries input[type="search"]', 'enter "Ada"');
  await page.locator('.en-rows [data-kind="steps"] button').click();
  assert.match((await where()) ?? '', /enter "Ada" into the "Name" Textbox/);
  // The entities of the run alone, each with the step that recorded it; none was in the step shown.
  await page.fill('.fb-entries input[type="search"]', '');
  await page.click('.fb-entries [data-kind="entities"]');
  const told = (p: Page) => p.locator('.fb-entries .en-rows li').allInnerTexts();
  const entities = [
    /account=ACC-1 read look up the account$/,
    /account=ACC-2 write look up the account$/,
    /order=ORD-7 created track "ORD-7" under "order" that was created$/,
  ];
  const areEntities = (rows: string[]) => {
    assert.equal(rows.length, entities.length, rows.join('\n'));
    for (const [i, re] of entities.entries()) assert.match(rows[i], re);
  };
  areEntities(await told(page));
  await page.uncheck('.en-whole');
  assert.match((await page.textContent('.en-none')) ?? '', /None in this step, 3 in the whole run/);
  await page.check('.en-whole');
  await page.locator('.en-rows button', { hasText: 'ORD-7' }).click();
  assert.match((await where()) ?? '', /track "ORD-7" under "order"/);

  // The run page lists the same, and links the flip book: at an entity, and at the failure.
  const list = await open(`${new URL(hub.url).origin}/dashboard/?t=${hub.token}`);
  await list.locator('#runs tbody tr[data-run]').click();
  areEntities(await list.locator('#d-entities .en-rows li > a:first-child').allInnerTexts());
  await list.locator('#d-entities [data-entity="account=ACC-2"]').click();
  assert.equal(await list.inputValue('#f-entity'), 'account=ACC-2');
  await list.locator('#d-entities .en-rows a', { hasText: 'ORD-7' }).click();
  await list.waitForSelector('.fb-entries .en-rows li');
  areEntities(await told(list));
  assert.match((await list.textContent('.fb-where')) ?? '', /track "ORD-7" under "order"/);
  await list.goBack();
  await list.waitForSelector('body[data-ready]');
  await list.locator('#runs tbody tr[data-run]').click();
  await list.locator('#detail a', { hasText: 'at the failure' }).click();
  await list.waitForSelector('.fb-act');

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
  await hosted.click('.fb-entries [data-kind="entities"]');
  await hosted.check('.en-whole');
  areEntities(await told(hosted));
  await hosted.click('[data-view="page"]');
  await hosted.waitForFunction(() =>
    /where a hub answers/.test(document.querySelector('.fb-sides')!.textContent ?? ''),
  );
});

const LONG = `import { pb, test } from 'playblocks';
test('a long page', async ({ page }) => {
  await page.setContent('<!doctype html><h1>Orders</h1><button>Refresh</button><dialog id="d"><p>Remove all orders?</p><button>Keep</button></dialog><p style="margin-top: 900px">The end</p><button onclick="document.getElementById(\\'d\\').showModal()">Remove all</button>');
  await pb('click the "Refresh" Button');
  await pb('click the "Remove all" Button');
  await pb('ensure the "Shipped" Text is visible');
});
`;

test('the page a failed step left, and an element below the window', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, expect: { timeout: 1000 } });\n",
    'long.spec.ts': LONG,
  });
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const cli = async (...argv: string[]) =>
    ((await main(argv, { out: () => {}, cwd: dir, env: {} })).items ?? []) as { id: string }[];
  const [{ id }] = await cli('records', 'list');
  const hub = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => hub.stop());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.goto(
    `${new URL(hub.url).origin}/dashboard/flip.html?t=${hub.token}&run=${encodeURIComponent(id)}`,
  );
  await page.waitForSelector('body[data-ready]');
  const step = (text: string) => page.locator('.fb-steps button', { hasText: text }).click();
  const caption = () => page.textContent('[data-side="this"] .fb-caption');
  const copy = page.frameLocator('.fb-copy iframe');

  // The picture Refresh left: the press on Remove all came after a scroll, so it is not on it.
  await step('click the "Refresh" Button');
  await page.waitForFunction(
    () => (document.querySelector('.fb-picture img') as HTMLImageElement)?.naturalWidth > 0,
  );
  const presses = await page
    .locator('.fb-press')
    .evaluateAll((all) => all.map((m) => m.getAttribute('title')));
  assert.ok(
    presses.some((m) => /^wheel /.test(m ?? '')) && !presses.some((m) => /Remove all/.test(m ?? '')),
    presses.join(),
  );

  // The button below the window has its number, which comes with it when the page is scrolled to it.
  await page.click('[data-view="page"]');
  await step('click the "Remove all" Button');
  const number = page.locator('.fb-step[title=\'click the "Remove all" Button\']');
  const button = copy.getByRole('button', { name: 'Remove all' });
  await button.scrollIntoViewIfNeeded();
  assert.equal(await number.textContent(), '2');
  const off = async () => {
    const [mark, drawn] = [(await number.boundingBox())!, (await button.boundingBox())!];
    return Math.max(Math.abs(mark.x - drawn.x), Math.abs(mark.y - drawn.y));
  };
  for (let i = 0; i < 40 && (await off()) >= 4; i++) await page.waitForTimeout(50);
  assert.ok((await off()) < 4, `the number stands ${await off()} pixels off its button`);

  // The step that failed shows the page kept at its failure, with the dialog that was open.
  await step('ensure the "Shipped" Text is visible');
  assert.match(
    (await caption()) ?? '',
    /^The page at the failure, step 3, kept at .* steps 1 to 2 already done here$/,
  );
  await copy.getByText('Remove all orders?').waitFor();
  // So do the words an agent is given for that step, and those of the page in its picture.
  const [picture, words] = (await cli('shots', 'at', id, '--step', '3')) as unknown as string[];
  assert.match(picture!, /^img:\w+ from step 3 /);
  assert.match(words!, /^text on the page kept at \d+ ms: Remove all orders\? Keep$/);
});

const row = (name: string, i: number) => `<p style="margin:0;height:30px"><button>${name} ${i}</button></p>`;
const rows = (name: string) => Array.from({ length: 30 }, (_, i) => row(name, i)).join('');
const LISTS = `import { pb, test } from 'playblocks';
test('lists', async ({ page }) => {
  await page.setContent(${JSON.stringify(
    `<!doctype html><h1>Orders</h1><div style="height:120px;width:300px;overflow:auto">${rows('Open')}</div>
     <div style="height:120px;width:300px;overflow:auto;display:flex;flex-direction:column-reverse">${rows('Line').replaceAll('<p ', '<p class="l" ').replaceAll('height:30px', 'height:30px;flex:none')}</div>`,
  )});
  await pb('click the "Open 20" Button');
  await pb('click the "Open 22" Button');
  await pb('click the "Line 14" Button');
  await pb('click the "Line 15" Button');
  await pb('ensure the "Orders" Heading is visible');
});
`;

test('a number stands on its row in a list that was scrolled, and goes with it', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'lists.spec.ts': LISTS,
  });
  await runTests(dir, {});
  const listed = await main(['records', 'list'], { out: () => {}, cwd: dir, env: {} });
  const [{ id }] = (listed.items ?? []) as { id: string }[];
  const hub = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => hub.stop());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.goto(
    `${new URL(hub.url).origin}/dashboard/flip.html?t=${hub.token}&run=${encodeURIComponent(id)}`,
  );
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-view="page"]');
  const copy = page.frameLocator('.fb-copy iframe');
  /** Waits until a step's number stands on its button, inside the list as it is scrolled now. */
  const stands = async (title: string, name: string) => {
    const number = page.locator(`.fb-mark[title='${title}']`);
    const button = copy.getByRole('button', { name, exact: true });
    const off = async () => {
      const [mark, drawn] = [await number.boundingBox(), await button.boundingBox()];
      return mark && drawn ? Math.max(Math.abs(mark.x - drawn.x), Math.abs(mark.y - drawn.y)) : Infinity;
    };
    for (let i = 0; i < 40 && (await off()) >= 4; i++) await page.waitForTimeout(50);
    assert.ok((await off()) < 4, `${title}: its number stands ${await off()} pixels off`);
  };
  for (const [name, before] of [
    ['Open 22', 'Open 20'],
    ['Line 15', 'Line 14'],
  ]) {
    const title = `click the "${name}" Button`;
    await page.locator('.fb-steps button', { hasText: title }).click();
    await stands(title, name!);
    // The list is drawn as it was scrolled, so the row the step before pressed shows in it.
    const [list, was] = [
      copy.locator('div', { has: copy.getByRole('button', { name: name!, exact: true }) }).last(),
      copy.getByRole('button', { name: before!, exact: true }),
    ];
    const [b, r] = [(await list.boundingBox())!, (await was.boundingBox())!];
    assert.ok(r.y >= b.y - 1 && r.y + r.height <= b.y + b.height + 1, `${before} shows in its list`);
    // Scrolled by a person, the numbers go with their rows.
    await list.evaluate((el) => {
      el.scrollTop -= 45;
    });
    await stands(title, name!);
    await stands(`click the "${before}" Button`, before!);
  }
});
