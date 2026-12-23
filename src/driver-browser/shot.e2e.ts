// The one pixel source: a picture of a page's window is taken from outside, so the page cannot
// notice it, whatever the screen's or the page's pixel ratio; a part is cut from it, what must not
// show is painted over it, and the live picture comes when the screen changes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { decodePng } from '../select/index.ts';
import { RECIPES, Snapshot, queryOne } from '../snapshot/index.ts';
import {
  BrowserDriver,
  boxesShowing,
  livePicture,
  type PictureBox,
  setPictureCover,
  shot,
  type Unshown,
} from './index.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import '../steps/index.ts';

const launch = (args: string[] = []): Promise<Browser> => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined, args });
};

/**
 * A page that watches its own world: every change made to it, every event a picture could set
 * off, its pixel ratio, and every read made through its own DOM calls.
 */
const WATCHING = `<body style="margin:0;height:2400px">
  <input id="name" value="Ada" style="position:absolute;left:20px;top:20px">
  <button style="position:absolute;left:20px;top:60px;width:120px;height:30px">Save</button>
  <div id="hero" style="position:absolute;left:20px;top:110px;width:200px;height:60px;background-image:url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22%3E%3Crect width=%22100%25%22 height=%22100%25%22 fill=%22%23c45b2d%22/%3E%3C/svg%3E')">Over a picture</div>
  <script>
    window.seen = [];
    new MutationObserver((list) => seen.push('mutation x' + list.length)).observe(document, {
      subtree: true, childList: true, attributes: true, characterData: true,
    });
    for (const t of ['resize', 'scroll', 'blur', 'focus']) addEventListener(t, () => seen.push(t));
    visualViewport.addEventListener('resize', () => seen.push('viewport resize'));
    const ratio = devicePixelRatio;
    setInterval(() => { if (devicePixelRatio !== ratio) seen.push('pixel ratio ' + devicePixelRatio); }, 5);
    for (const [proto, names] of [
      [Element.prototype, ['getAttribute', 'querySelectorAll', 'getBoundingClientRect', 'getClientRects']],
      [Document.prototype, ['querySelectorAll', 'elementFromPoint']],
      [window, ['getComputedStyle']],
    ])
      for (const name of names) {
        const own = proto[name];
        proto[name] = function (...a) { seen.push(name); return own.apply(this, a); };
      }
  </script></body>`;

const seenBy = (page: Page) =>
  page
    .waitForTimeout(60)
    .then(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0)));

for (const deviceScaleFactor of [1, 2])
  test(`at a page pixel ratio of ${deviceScaleFactor}, a picture, a part, a masked picture, a snapshot and the live picture leave the page unaware`, async (t) => {
    const browser = await launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 400, height: 300 }, deviceScaleFactor });
    await page.setContent(WATCHING);
    await page.locator('#name').focus();
    await seenBy(page);

    const whole = decodePng(await shot(page));
    assert.deepEqual([whole.width, whole.height], [400, 300], "the window in the screen's pixels");
    const part = decodePng(await shot(page, { clip: { x: 20, y: 60, width: 120, height: 30 } }));
    assert.deepEqual([part.width, part.height], [120, 30]);
    const jpeg = await shot(page, { type: 'jpeg', quality: 70, scale: 'css' });
    assert.deepEqual([jpeg[0], jpeg[1]], [0xff, 0xd8], 'a whole picture asked as JPEG is one');
    const covered = decodePng(
      await shot(page, {
        cover: async () => still((await boxesShowing(page, { holds: (text) => text === 'Ada' })).boxes),
      }),
    );
    assert.deepEqual([...covered.data.subarray((30 * 400 + 60) * 4, (30 * 400 + 60) * 4 + 3)], [38, 38, 38]);
    const file = await new BrowserDriver(page).snapshot(RECIPES.agent);
    assert.ok(file.screenshot, 'the snapshot carries its picture');
    // The colour behind a text over a picture comes from the window's picture (the text's own ink
    // darkens the average a little).
    const bg = /data-pb-bg="(\d+),(\d+),(\d+)" data-pb-bgimg="1"/.exec(file.html)?.slice(1).map(Number);
    assert.ok(
      bg && Math.abs(bg[0] - 196) < 40 && Math.abs(bg[1] - 91) < 30 && Math.abs(bg[2] - 45) < 30,
      String(bg),
    );
    const live = await livePicture(page);
    assert.deepEqual([live?.width, live?.height], [400, 300]);

    assert.deepEqual(await seenBy(page), [], 'the page saw nothing of any of them');
    assert.equal(await page.evaluate(() => devicePixelRatio), deviceScaleFactor);
  });

/** A cover that stands where it is. */
const still = (boxes: PictureBox[]) => ({ boxes, passed: false });

test('a part outside the window is refused; the whole page is the one picture a page can notice', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent(WATCHING);
  await seenBy(page);
  await assert.rejects(shot(page, { clip: { x: 0, y: 900, width: 50, height: 50 } }), /not in the window/);
  const full = decodePng(
    await shot(page, {
      fullPage: true,
      scale: 'css',
      cover: async () => still([{ x: 0, y: 2000, width: 400, height: 10 }]),
    }),
  );
  assert.deepEqual([full.width, full.height], [400, 2400]);
  assert.deepEqual([...full.data.subarray((2005 * 400 + 200) * 4, (2005 * 400 + 200) * 4 + 3)], [38, 38, 38]);
  assert.deepEqual(
    [...full.data.subarray((1990 * 400 + 200) * 4, (1990 * 400 + 200) * 4 + 3)],
    [255, 255, 255],
  );
  const seen = await seenBy(page);
  assert.ok(seen.includes('resize'), 'Chrome lays the page out at its whole size for that instant');
  assert.ok(!seen.some((s) => s.startsWith('mutation')), 'and still nothing is written into the page');
});

test('a picture asked for as JPEG, or of the whole page, is covered by all that its cover tells', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 300, height: 200 } });
  await page.setContent('<body style="margin:0;height:900px"><p style="margin:0">Ada</p></body>');
  await page.evaluate(() => scrollTo(0, 100));
  t.after(() => setPictureCover(() => undefined));
  const dark = (png: Buffer) => {
    const { data, width } = decodePng(png);
    return (x: number, y: number) => data[(y * width + x) * 4] === 38 && data[(y * width + x) * 4 + 1] === 38;
  };
  const told = async (how: Partial<Unshown>, options: Parameters<typeof shot>[1]) => {
    setPictureCover(() => async () => ({ boxes: [], passed: false, ...how }));
    return dark(await shot(page, options));
  };
  for (const options of [{ type: 'jpeg' }, { fullPage: true }] as const) {
    const turned = await told({ turned: true }, options);
    assert.ok(turned(5, 5) && turned(295, 195), JSON.stringify(options));
    const been = await told({ been: [{ x: 50, y: 60, width: 40, height: 20 }] }, options);
    // In the whole page the window begins 100 further down.
    const y = 'fullPage' in options ? 170 : 70;
    assert.ok(been(70, y) && !been(30, y) && !been(70, y - 20) && !been(70, y + 20), JSON.stringify(options));
  }
});

test('on a screen scaled to 150%, pictures, parts, covers and boxes keep their places', async (t) => {
  const browser = await launch(['--force-device-scale-factor=1.5']);
  t.after(() => browser.close());
  const plain = await launch();
  t.after(() => plain.close());
  const html = `<body style="margin:0;height:2400px"><p id="a" style="margin:0;position:absolute;left:100px;top:300px;width:200px">hello</p>
    <iframe style="position:absolute;left:40px;top:340px;border:10px solid #999;width:300px;height:100px" srcdoc="<body style='margin:0'><button style='position:absolute;left:50px;top:20px'>inner</button></body>"></iframe></body>`;
  const read = async (b: Browser) => {
    const page = await b.newPage({ viewport: { width: 400, height: 300 } });
    await page.setContent(html);
    await page.frameLocator('iframe').locator('button').waitFor();
    await page.mouse.wheel(0, 200);
    await page.waitForFunction(() => window.scrollY === 200);
    return page;
  };
  const page = await read(browser);
  const before = await page.evaluate(() => devicePixelRatio);
  const whole = decodePng(await shot(page));
  assert.deepEqual(
    [whole.width, whole.height],
    [600, 450],
    "the screen's pixels: one and a half for each CSS pixel",
  );
  const css = decodePng(await shot(page, { scale: 'css' }));
  assert.deepEqual([css.width, css.height], [400, 300]);
  const part = decodePng(await shot(page, { clip: { x: 100, y: 100, width: 200, height: 18 } }));
  assert.deepEqual([part.width, part.height], [300, 27]);
  // The cover lands on the text, in the window's CSS pixels, in the page and in its frame.
  const { boxes } = await boxesShowing(page, { holds: (text) => text === 'hello' || text === 'inner' });
  assert.equal(boxes.length, 2);
  const [hello, inner] = boxes.sort((a, b) => a.y - b.y);
  assert.deepEqual([Math.round(hello.x), Math.round(hello.y)], [100, 100]);
  const button = (await page.frameLocator('iframe').locator('button').boundingBox())!;
  assert.ok(
    inner.x >= button.x && inner.x + inner.width <= button.x + button.width,
    'inside the frame, past its border',
  );
  assert.ok(inner.y >= button.y && inner.y + inner.height <= button.y + button.height);
  const covered = decodePng(await shot(page, { scale: 'css', cover: async () => still(boxes) }));
  const at = (x: number, y: number) => [...covered.data.subarray((y * 400 + x) * 4, (y * 400 + x) * 4 + 3)];
  assert.deepEqual(at(Math.round(hello.x + 5), Math.round(hello.y + 5)), [38, 38, 38]);
  assert.deepEqual(at(Math.round(inner.x + 5), Math.round(inner.y + 5)), [38, 38, 38]);
  assert.equal(
    await page.evaluate(() => devicePixelRatio),
    before,
    'the page keeps the pixel ratio it was given',
  );
  // The snapshot's boxes and scroll are the same as on a screen that is not scaled.
  const boxesOf = async (p: Page) => {
    const file = await new BrowserDriver(p).snapshot();
    const snap = new Snapshot(file);
    const round = (b?: { x: number; y: number; w: number; h: number }) =>
      b && [b.x, b.y, b.w, b.h].map((v) => Math.round(v));
    return {
      scroll: file.frame?.scroll,
      viewport: file.viewport,
      inner: round(queryOne(snap, 'the "inner" Button').box),
      hello: round(snap.nodes.find((n) => n.text === 'hello' && n.tag === 'p')?.box),
    };
  };
  const scaled = await boxesOf(page);
  assert.deepEqual(scaled, await boxesOf(await read(plain)));
  assert.deepEqual(scaled.scroll, { x: 0, y: 200 });
});

test('the live picture comes when the screen changes, and not while it does not', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
  await page.setContent('<h1 id="t">One</h1>');
  let first = await livePicture(page);
  assert.ok(first && first.seq > 0 && first.data.length > 100);
  // Chrome may send the first screen twice; once it has settled, a still screen sends nothing.
  for (
    let more = await livePicture(page, first.seq, 400);
    more;
    more = await livePicture(page, more.seq, 400)
  )
    first = more;
  assert.equal(await livePicture(page, first.seq, 400), undefined, 'nothing changed: no picture');
  const waiting = livePicture(page, first.seq, 4000);
  await page.evaluate(() => {
    document.getElementById('t')!.textContent = 'Two';
  });
  const next = await waiting;
  assert.ok(next && next.seq > first.seq, 'a change on the screen sends the next picture');
  assert.notEqual(next.data, first.data);
});

test('where a text shows is found in a frame inside a frame and in a frame of another site', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    const port = (server.address() as AddressInfo).port;
    if (req.url === '/other')
      res.end(
        '<body style="margin:0"><p style="margin:0;position:absolute;left:30px;top:10px">far word</p></body>',
      );
    else
      res.end(`<body style="margin:0">
        <iframe style="position:absolute;left:20px;top:20px;width:400px;height:150px;border:6px solid #999;padding:4px"
          srcdoc="<body style='margin:0'><iframe style='position:absolute;left:15px;top:25px;width:300px;height:80px;border:3px solid #999' srcdoc=&quot;<body style='margin:0'><p style='margin:0;position:absolute;left:40px;top:30px'>deep word</p></body>&quot;></iframe></body>"></iframe>
        <iframe id="other" src="http://localhost:${port}/other" style="position:absolute;left:20px;top:220px;width:300px;height:60px;border:8px solid #999"></iframe>
      </body>`);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const browser = await launch(['--site-per-process']);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 600, height: 400 } });
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  await page.frameLocator('iframe').first().frameLocator('iframe').locator('p').waitFor();
  await page.frameLocator('#other').locator('p').waitFor();
  // Each box holds the word's ink, and no ink of it lies outside the box: read off the picture.
  const picture = decodePng(await shot(page));
  const ink = (x0: number, y0: number, x1: number, y1: number) => {
    let n = 0;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(picture.height, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(picture.width, Math.ceil(x1)); x++)
        if (picture.data[(y * picture.width + x) * 4] < 90) n++;
    return n;
  };
  for (const text of ['deep word', 'far word']) {
    const [box] = (await boxesShowing(page, { holds: (s) => s === text })).boxes;
    assert.ok(box, `${text} is found`);
    const within = ink(box.x, box.y, box.x + box.width, box.y + box.height);
    const around = ink(box.x - 25, box.y - 12, box.x + box.width + 25, box.y + box.height + 12);
    assert.ok(within > 20, `${text}: its ink is in its box (${within} dark pixels)`);
    assert.equal(around, within, `${text}: none of its ink is outside its box`);
  }
});
