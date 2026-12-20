import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { queryOne, Snapshot } from '../snapshot/index.ts';
import { BrowserDriver } from './index.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import '../steps/index.ts';

test('capture flattens shadow roots, stitches frames, masks passwords, and acts by ref', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(`<h1>Frames</h1>
      <div id="host"></div>
      <label>Password <input type="password" value="hunter22"></label>
      <iframe srcdoc="<button onclick=&quot;this.textContent='framed done'&quot;>Framed</button>" style="width:300px;height:80px;border:0"></iframe>
      <div style="position:fixed;left:0;top:300px;width:800px;height:100px;background:#fff;z-index:10">cover</div>
      <button style="position:absolute;top:320px;left:10px">Under</button>
      <script>
        const r = document.getElementById('host').attachShadow({ mode: 'open' });
        r.innerHTML = '<button onclick="this.textContent=\\'shadow done\\'">Shadow</button>';
      </script>`);
    await page.waitForFunction(() =>
      document.querySelector('iframe')?.contentDocument?.querySelector('button'),
    );
    const d = new BrowserDriver(page);
    const file = await d.snapshot();
    assert.ok(!file.html.includes('hunter22'));
    const snap = new Snapshot(file);
    const shadow = queryOne(snap, 'the "Shadow" Button');
    assert.equal(shadow.level, 'visible');
    const framed = queryOne(snap, 'the "Framed" Button');
    // A frame's refs start with its <iframe>'s own number.
    const iframe = snap.nodes.find((n) => n.tag === 'iframe')!;
    assert.ok(framed.ref.startsWith(`${iframe.ref.replace(/^n/, 'f')}n`), framed.ref);
    assert.ok(iframe.box!.y > 20 && framed.box!.y >= iframe.box!.y, 'frame offset applied');
    const under = queryOne(snap, 'the "Under" Button');
    assert.equal(under.level, 'reachable');
    assert.equal(under.reveal?.[0].action, 'dismiss');
    await d.act(shadow.ref, { pointer: 'press' });
    await d.act(framed.ref, { pointer: 'press' });
    const after = new Snapshot(await d.snapshot());
    assert.equal(queryOne(after, 'the "shadow done" Button').level, 'visible');
    assert.equal(queryOne(after, 'the "framed done" Button').level, 'visible');
    await assert.rejects(
      d.act(shadow.ref.replace(/\d+$/, '999999999'), { pointer: 'press' }),
      /gone|unknown ref/,
    );
    assert.equal(await d.find('css=h1'), 1);
  } finally {
    await browser.close();
  }
});

test('a page with classic scrollbars reveals a far element by scrolling, not by growing the window', async () => {
  const ch = detectBrowsers()[0];
  // Headless Chrome hides scrollbars; showing them gives the classic ones a headed window has.
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // Styled scrollbars take room in the layout, as a headed window's classic ones do.
    await page.setContent(`<!doctype html><style>::-webkit-scrollbar { width: 15px; height: 15px; background: #ddd }</style>
      <h1>Top</h1><div style="height:2200px"></div><button>Deep</button>`);
    const file = await new BrowserDriver(page).snapshot();
    assert.match(file.html, /data-pb-page-scroll="0,0,1265,\d+,1265,800"/);
    const deep = queryOne(new Snapshot(file), 'the "Deep" Button', { mode: 'full' });
    assert.equal(deep.reveal?.[0].action, 'scroll');
    assert.equal(deep.reveal?.[0].target, 'page');
  } finally {
    await browser.close();
  }
});

test('closed shadow roots through DevTools, and text drawn on a canvas, in the snapshot', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    const { canvasTextRecorder } = await import('../steps/index.ts');
    await page.addInitScript(canvasTextRecorder);
    await page.route('http://pb.test/**', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: `<div id="h"></div><canvas id="c" width="200" height="50"></canvas><script>
          const r = document.getElementById('h').attachShadow({ mode: 'closed' });
          r.innerHTML = '<button>Inside</button><div id="d"></div><iframe srcdoc="<button>In frame</button>"></iframe>';
          r.getElementById('d').attachShadow({ mode: 'closed' }).innerHTML = '<a href="#x">Deeper</a>';
          const g = document.getElementById('c').getContext('2d');
          g.font = '20px sans-serif';
          g.fillText('Total 42', 10, 30);
          g.fillText('Gone soon', 110, 30);
          g.clearRect(100, 0, 100, 50);
        </script>`,
      }),
    );
    await page.goto('http://pb.test/');
    const d = new BrowserDriver(page);
    // Without canvas text asked for, nothing of it is read.
    assert.doesNotMatch((await d.snapshot()).html, /pb-canvas-text/);
    const file = await d.snapshot(undefined, { canvasText: true });
    const snap = new Snapshot(file);
    // Inside closed roots (one inside another), marked; a frame in a closed root is stitched.
    assert.match(file.html, /<button data-pb-id="n\d+" data-pb-closed="1"[^>]*>Inside<\/button>/);
    assert.match(file.html, /<a data-pb-id="n\d+" data-pb-closed="1" href="#x"[^>]*>Deeper<\/a>/);
    assert.match(file.html, /<button data-pb-id="f\d+n\d+"[^>]*>In frame<\/button>/);
    const b = queryOne(snap, 'the "Inside" Button');
    await d.act(b.ref, { pointer: 'press' });
    // Canvas text with a box in the canvas; cleared text is gone.
    const t =
      /<pb-canvas-text data-pb-id="([^"]+)" data-pb-canvas="[^"]+" data-pb-box="([^"]+)">Total 42</.exec(
        file.html,
      );
    assert.ok(t, file.html.slice(0, 600));
    const [x, y, w, h] = t[2]!.split(',').map(Number);
    assert.ok(x! >= 8 && y! > 0 && w! > 40 && h! > 5, t[2]);
    assert.doesNotMatch(file.html, /Gone soon/);
  } finally {
    await browser.close();
  }
});

test('frame content is only as visible as its frame: a modal dialog covers what is in a frame too', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(`<iframe srcdoc="<button>Framed</button>" style="width:300px;height:80px"></iframe>
      <dialog id="d"><button>Close</button></dialog>
      <script>document.getElementById('d').showModal()</script>`);
    await page.frameLocator('iframe').locator('button').waitFor();
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const framed = queryOne(snap, 'the "Framed" Button');
    assert.equal(framed.level, 'reachable');
    assert.equal(framed.reveal?.[0]?.action, 'dismiss');
    assert.equal(queryOne(snap, 'the "Close" Button').level, 'visible');
  } finally {
    await browser.close();
  }
});

test('content of a closed details has no box, so it does not sit on the next element (deep test)', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(
      '<details><summary>More</summary><button>Inside</button></details><button>Next</button>',
    );
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const inside = queryOne(snap, 'the "Inside" Button');
    assert.equal(inside.level, 'reachable');
    assert.equal(inside.reveal?.[0]?.action, 'expand');
    assert.equal(inside.box, undefined);
    const next = queryOne(snap, 'the "Next" Button');
    assert.deepEqual(
      snap.at(next.box!.x + 5, next.box!.y + 5, { all: true }).map((n) => n.name),
      ['Next'],
    );
  } finally {
    await browser.close();
  }
});

test('C8: an unnamed control is named by the accessibility tree; the top layer paints first', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(`<button id="g"><i class="icon" aria-label="Settings"></i></button>
      <div style="position:relative;z-index:1"><button>Under</button></div>
      <div popover id="p" style="position:fixed;inset:0 auto auto 0;margin:0;width:200px;height:80px">Menu</div>`);
    await page.evaluate(() => (document.getElementById('p') as any).showPopover());
    const file = await new BrowserDriver(page).snapshot();
    const snap = new Snapshot(file);
    // A name only a screen reader hears: full mode (human mode names what a person sees).
    const g = queryOne(snap, 'the "Settings" Button', { mode: 'full' });
    assert.equal(g.ref, snap.nodes.find((n) => n.el.getAttribute('id') === 'g')?.ref);
    assert.ok(file.sources?.some((s) => s.name === 'ax-browser'));
    assert.equal(snap.node(g.ref).from?.name, 'ax-browser');
    const pop = snap.nodes.find((n) => n.el.getAttribute('id') === 'p')!;
    assert.equal(snap.at(pop.box!.x + 5, pop.box!.y + 5, { all: true })[0].ref, pop.ref);
  } finally {
    await browser.close();
  }
});
