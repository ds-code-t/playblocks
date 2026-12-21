// Refs of a DOMSnapshot capture are made from the live element: the same element keeps its ref
// from one capture to the next while it lives, wherever it moved, and a removed one's ref is gone.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { Snapshot, type SNode } from '../snapshot/index.ts';
import { BrowserDriver } from './index.ts';

const launch = (args: string[] = []) => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined, args });
};

/** The one element of a tag whose text is this. */
const byText = (snap: Snapshot, tag: string, text: string): SNode => {
  const found = snap.nodes.filter((n) => n.tag === tag && n.text.trim() === text);
  assert.equal(found.length, 1, `one ${tag} "${text}"`);
  return found[0];
};

/** The ref of the first <iframe> in a capture's markup. */
const iframe0 = (html: string) => /<iframe data-pb-id="([^"]+)"/.exec(html)?.[1];

const ROWS = Array.from({ length: 40 }, (_, i) => `<li style="height:40px">Row ${i + 1}</li>`).join('');

test('a row added at the top and a scroll leave every untouched element its ref; a removed one has none', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<h1>Orders</h1>
    <ul id="list">${ROWS}<li id="doomed" style="height:40px">Doomed</li></ul>
    <iframe srcdoc="<button>In frame</button>" style="width:300px;height:80px;border:0"></iframe>`);
  await page.waitForFunction(() =>
    document.querySelector('iframe')?.contentDocument?.querySelector('button'),
  );
  const d = new BrowserDriver(page);
  const before = new Snapshot(await d.snapshot());
  const row = byText(before, 'li', 'Row 20');
  const doomed = byText(before, 'li', 'Doomed');
  const framed = byText(before, 'button', 'In frame');
  const heading = byText(before, 'h1', 'Orders');

  await page.evaluate(() => {
    const top = document.createElement('li');
    top.textContent = 'New row';
    document.getElementById('list')!.prepend(top);
    document.getElementById('doomed')!.remove();
    window.scrollBy(0, 300);
  });
  const after = new Snapshot(await d.snapshot());
  assert.equal(byText(after, 'li', 'Row 20').ref, row.ref, 'the same row, moved down and scrolled');
  assert.equal(byText(after, 'h1', 'Orders').ref, heading.ref);
  assert.equal(byText(after, 'button', 'In frame').ref, framed.ref, 'in a frame of the same process too');
  assert.ok(!after.byRef.has(doomed.ref), 'the removed row has no ref');
  assert.ok(!before.byRef.has(byText(after, 'li', 'New row').ref), 'the new row has a ref of its own');
  assert.notEqual(byText(after, 'li', 'Row 20').box!.y, row.box!.y, 'the row did move');

  // The ref from the first capture still acts on the same element, and reads back from it.
  const live = d.liveOf()!;
  assert.match(live(row.ref)!, new RegExp(`^${row.ref}@.`), 'the element, in the document the capture read');
  assert.equal(live(doomed.ref), undefined);
  const h = await d.handle(row.ref);
  assert.equal(await h.textContent(), 'Row 20');
  assert.equal(await d.refOf(h), row.ref);
  assert.equal(await d.refOf(await d.handle(framed.ref)), framed.ref);
  await assert.rejects(d.handle(doomed.ref), /unknown ref/);
});

test('a frame of another site keeps its refs, named by its <iframe>, and its ids stay apart from the top page', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    if (req.url === '/inner') res.end('<p>Other site</p><button>Inside</button>');
    else {
      const port = (server.address() as AddressInfo).port;
      res.end(
        `<h1>Outer</h1><button>Top</button><iframe src="http://localhost:${port}/inner" style="width:300px;height:120px;border:0"></iframe>`,
      );
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const browser = await launch(['--site-per-process']);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  const inner = page.frameLocator('iframe');
  await inner.locator('button').waitFor();
  const d = new BrowserDriver(page);
  const file = await d.snapshot();
  assert.ok(
    file.frames?.some((f) => f.ref === iframe0(file.html)),
    'the frame is laid in its <iframe>',
  );
  const before = new Snapshot(file);
  const iframe = before.nodes.find((n) => n.tag === 'iframe')!;
  const inside = byText(before, 'button', 'Inside');
  assert.ok(inside.ref.startsWith(`${iframe.ref.replace(/^n/, 'f')}n`), inside.ref);

  await page.evaluate(() =>
    document.body.prepend(Object.assign(document.createElement('p'), { textContent: 'Added' })),
  );
  await inner
    .locator('p')
    .evaluate((p) => p.before(Object.assign(document.createElement('p'), { textContent: 'Added inside' })));
  const after = new Snapshot(await d.snapshot());
  assert.equal(byText(after, 'button', 'Inside').ref, inside.ref);
  assert.equal(byText(after, 'button', 'Top').ref, byText(before, 'button', 'Top').ref);

  // Acting and reading back go to the frame's own process.
  const h = await d.handle(inside.ref);
  assert.equal(await h.textContent(), 'Inside');
  assert.equal(await d.refOf(h), inside.ref);
  assert.ok((await d.publishRefs()) > 0);
  const frame = page.frames().find((f) => f.url().endsWith('/inner'))!;
  assert.equal(
    await frame.evaluate(
      (ref) => (window as any)[Symbol.for('playblocks.refs')]?.byRef.get(ref)?.textContent,
      inside.ref,
    ),
    'Inside',
  );
});

test('a ref names nothing once the page shows another document; a change of address within it keeps them', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(
      req.url === '/b'
        ? '<h2>Other site</h2><p>One</p><p>Two</p><button>There</button>'
        : '<h1>First site</h1><p>Alpha</p><button>Here</button>',
    );
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const browser = await launch(['--site-per-process']);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://127.0.0.1:${port}/a`);
  const d = new BrowserDriver(page);
  const first = new Snapshot(await d.snapshot());
  const here = byText(first, 'button', 'Here');
  const was = d.liveOf()!(here.ref);

  // Within the document: the address changes, the refs hold.
  await page.evaluate(() => history.pushState({}, '', '/a#more'));
  assert.equal(await (await d.handle(here.ref)).textContent(), 'Here');

  // Another site: every ref of the first capture names nothing, whatever the new page numbers.
  await page.goto(`http://localhost:${port}/b`);
  await assert.rejects(d.handle(here.ref), /another document than/);
  for (const n of first.nodes) await assert.rejects(d.handle(n.ref), /another document than/);
  assert.equal(await d.publishRefs(), 0);
  const second = new Snapshot(await d.snapshot());
  const live = d.liveOf()!;
  for (const n of second.nodes) assert.notEqual(live(n.ref), was, `${n.ref} is not the first page's button`);
  assert.equal(await (await d.handle(byText(second, 'button', 'There').ref)).textContent(), 'There');
  assert.equal(await d.refOf((await page.$('button'))!), byText(second, 'button', 'There').ref);
});

test('input given by ref enters nothing into the page: no name on its window, no call or listener in its world, in a closed shadow root and a frame inside it too', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<script>
    // The page watches the calls a script in its own world would make.
    window.__calls = [];
    for (const [o, names] of [[EventTarget.prototype, ['addEventListener', 'dispatchEvent']], [Node.prototype, ['getRootNode']],
      [Element.prototype, ['closest', 'matches', 'getBoundingClientRect', 'querySelectorAll']]])
      for (const name of names) {
        const own = o[name];
        o[name] = function (...a) { window.__calls.push(name); return own.apply(this, a); };
      }
    window.__said = [];
  </script>
  <label>Colour <select id="colour"><option>Red</option><option>Blue</option></select></label>
  <button onclick="__said.push('open')">Open</button><div id="host"></div>
  <script>
    const root = document.getElementById('host').attachShadow({ mode: 'closed' });
    root.innerHTML = '<button>Closed</button><input aria-label="Note"><iframe srcdoc="&lt;button onclick=&quot;parent.__said.push(1)&quot;>Framed&lt;/button>"></iframe>';
    root.querySelector('button').onclick = () => __said.push('closed');
    window.__note = () => root.querySelector('input').value;
    window.__names = 0;
    window.__names = Object.getOwnPropertyNames(window).length;
  </script>`);
  // A frame in a closed root is in no list the page has: Playwright's own says it is there.
  while (page.frames().length < 2) await page.waitForTimeout(50);
  await page.frames()[1].waitForLoadState();
  const d = new BrowserDriver(page);
  const snap = new Snapshot(await d.snapshot());
  const ref = (tag: string, text: string) => byText(snap, tag, text).ref;
  await page.evaluate('__calls.length = 0');
  await d.act(ref('button', 'Open'), { pointer: 'press' });
  await d.act(ref('button', 'Closed'), { pointer: 'press' });
  await d.act(snap.nodes.find((n) => n.name === 'Note')!.ref, { text: 'hi', how: 'type' });
  await d.act(snap.nodes.find((n) => n.tag === 'select')!.ref, { choose: ['Blue'] });
  const calls = await page.evaluate('__calls');
  assert.deepEqual(calls, [], 'not one call in the page while the input was given');
  // A click in a frame: Playwright itself asks the page around it whether the point is the frame's.
  await d.act(ref('button', 'Framed'), { pointer: 'press' });
  assert.deepEqual(await page.evaluate('__said'), ['open', 'closed', 1]);
  assert.equal(await page.evaluate('__note()'), 'hi');
  assert.equal(await page.evaluate("document.getElementById('colour').value"), 'Blue');
  assert.deepEqual(
    await page.evaluate(
      '[Object.getOwnPropertySymbols(window).length, Object.getOwnPropertyNames(window).length - __names]',
    ),
    [0, 0],
  );
});
