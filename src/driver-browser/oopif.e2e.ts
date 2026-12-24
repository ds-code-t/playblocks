// Cross-origin frames: Chromium puts a frame from another site in its own
// process. The capture must still see inside it, through Playwright's frame list.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { queryOne, Snapshot } from '../snapshot/index.ts';
import { decodePng } from '../select/index.ts';
import { boxesShowing, BrowserDriver, shot } from './index.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import '../steps/index.ts';

test('a cross-origin (out-of-process) frame is captured, with its own refs and offset', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    if (req.url === '/inner')
      res.end(
        '<button>Inside the other site</button><p id="paid">Paid <i style="position: absolute; clip: rect(0 0 0 0)">for a reader</i></p>',
      );
    else {
      const port = (server.address() as AddressInfo).port;
      res.end(
        `<h1>Outer</h1><iframe src="http://localhost:${port}/inner" style="width:300px;height:80px;margin-top:40px;border:12px solid #999;padding:9px 0 0 14px"></iframe><p>After it</p>`,
      );
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: ['--site-per-process'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.frameLocator('iframe').locator('button').waitFor();
  const file = await new BrowserDriver(page).snapshot();
  const snap = new Snapshot(file);
  const b = queryOne(snap, 'the "Inside the other site" Button');
  assert.match(b.ref, /^f\d+n\d+$/);
  assert.ok(b.box!.y >= 40, 'offset by the frame');
  assert.equal(file.frames?.length, 1);
  // The page says what the frame does, where the frame stands, and neither says what nobody sees.
  const said = (id: string) => snap.nodes.find((n) => n.el.id === id || n.tag === id)?.text;
  assert.equal(said('paid'), 'Paid');
  assert.equal(said('body'), 'Outer Inside the other site Paid After it');
  // The frame's document starts inside the frame's border and padding: the button's box is where its ink is.
  const frameAt = (await page.locator('iframe').boundingBox())!;
  assert.ok(b.box!.x >= frameAt.x + 26 && b.box!.y >= frameAt.y + 21, 'past the border and the padding');
  const picture = decodePng(await shot(page));
  const dark = (x: number, y: number) =>
    picture.data[(Math.round(y) * picture.width + Math.round(x)) * 4] < 120;
  let ink = 0;
  for (let x = b.box!.x; x < b.box!.x + b.box!.w; x++) if (dark(x, b.box!.y + b.box!.h / 2)) ink++;
  assert.ok(ink > 5, "the button's words are drawn inside its box");
});

test('a frame is read and acted on wherever it goes: empty, to another site and back, whatever it was when first read', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    const name = req.url?.slice(1);
    res.end(
      name
        ? `<button onclick="this.textContent = 'Done ${name}'">${name}</button><p style="color:#f00">red words</p>`
        : '<h1>Shop</h1><iframe width="300" height="120"></iframe>',
    );
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: ['--site-per-process'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  const driver = new BrowserDriver(page);
  // Read while the frame is empty: it has no process of its own.
  assert.equal(new Snapshot(await driver.snapshot()).nodes.filter((n) => n.role === 'button').length, 0);
  for (const [host, name] of [
    ['localhost', 'Pay'],
    ['other.localhost', 'Sign-in'],
    ['127.0.0.1', 'Back'],
    ['localhost', 'Again'],
  ]) {
    await page.locator('iframe').evaluate((f, src) => {
      (f as HTMLIFrameElement).src = src;
    }, `http://${host}:${port}/${name}`);
    await page.frameLocator('iframe').getByRole('button', { name }).waitFor();
    const { ref } = queryOne(new Snapshot(await driver.snapshot()), `the "${name}" Button`);
    await driver.act(ref, { pointer: 'press' });
    assert.equal(await page.frameLocator('iframe').locator('button').textContent(), `Done ${name}`, host);
    // What must not show in a picture is found in the frame too.
    const { boxes } = await boxesShowing(page, { holds: (text) => text === 'red words' });
    assert.equal(boxes.length, 1, `the words are found on ${host}`);
  }
});

test('frames in frames are read and pressed whichever sites they are of', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    // `/a/b/c` is the page `a` with `/b/c` in a frame of the site `b` names.
    const [name, ...rest] = req.url!.slice(1).split('/');
    const inner = rest.length
      ? `<iframe src="http://${SITES[rest[0]]}:${port}/${rest.join('/')}" style="margin:7px 0 0 11px;border:1px solid;width:${rest.length * 90 + 160}px;height:${rest.length * 60 + 60}px"></iframe>`
      : '';
    res.end(
      `<body style="margin:5px"><button onclick="this.textContent = 'Done'">In ${name} ${rest.length}</button><br>${inner}`,
    );
  });
  const SITES: Record<string, string> = { shop: '127.0.0.1', pay: 'localhost', bank: 'bank.localhost' };
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: ['--site-per-process'],
  });
  t.after(() => browser.close());
  for (const path of ['shop/pay/bank', 'shop/pay/shop', 'shop/pay/pay/bank', 'shop/shop/pay/bank/shop/pay']) {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/${path}`);
    const names = path.split('/').map((site, i, all) => `In ${site} ${all.length - 1 - i}`);
    let at = page.frameLocator('iframe');
    const buttons = names.slice(1).map(() => {
      const button = at.locator('button');
      at = at.frameLocator('iframe');
      return button;
    });
    await buttons.at(-1)!.waitFor();
    const driver = new BrowserDriver(page);
    const snap = new Snapshot(await driver.snapshot());
    assert.deepEqual(
      snap.nodes.filter((n) => n.role === 'button').map((n) => n.name),
      names,
      path,
    );
    const [first, second] = names.map((name) => queryOne(snap, `the "${name}" Button`).box!);
    const down = second!.y - first!.y;
    for (const [i, button] of buttons.entries()) {
      const n = queryOne(snap, `the "${names[i + 1]}" Button`);
      // Each frame starts 12 pixels in, its body 5 more, and as far down as the one around it.
      const [x, y] = [first!.x + 17 * (i + 1), first!.y + down * (i + 1)];
      assert.deepEqual(
        [n.box!.x, n.box!.y].map(Math.round),
        [x, y].map(Math.round),
        `${path}: where ${names[i + 1]} stands`,
      );
      await driver.act(n.ref, { pointer: 'press' });
      assert.equal(await button.textContent(), 'Done', `${path}: ${names[i + 1]} is pressed`);
    }
    await page.close();
  }
});

test('a frame of another site is asked what the tab is: its rules by the mouse, and the words of its fields', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const inner = `<style>
      .row button { display: none } .row:hover button { display: inline }
      .faded::placeholder { opacity: 0 } .loud::placeholder { text-transform: uppercase }
    </style><p class="row" id="row">Ada <button>Edit</button></p>
    <input class="faded" placeholder="Not seen"><input class="loud" placeholder="Find a town">`;
  await page.route('**/*', (r) => {
    const { hostname, pathname } = new URL(r.request().url());
    const own = pathname === '/' && hostname === 'shop.test';
    const [, site] = /site=(\w+)/.exec(r.request().url()) ?? [];
    const body = own ? `<iframe src="http://${site}.test/in" width="600" height="200"></iframe>` : inner;
    return r.fulfill({ contentType: 'text/html', body });
  });
  const told = async (site: string) => {
    await page.goto(`http://shop.test/?site=${site}`, { waitUntil: 'networkidle' });
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const edit = snap.nodes.find((n) => n.el.textContent === 'Edit')!;
    return {
      frames: snap.nodes.filter((n) => n.tag === 'pb-frame').length,
      by: snap.byRef.get(edit.el.getAttribute('data-pb-hover-by') ?? '')?.el.id,
      fields: snap.nodes.filter((n) => n.tag === 'input').map((n) => n.el.getAttribute('data-pb-words')),
    };
  };
  const own = await told('shop');
  assert.deepEqual(own, { frames: 1, by: 'row', fields: ['', 'FIND A TOWN'] });
  assert.deepEqual(await told('bank'), own);
});
