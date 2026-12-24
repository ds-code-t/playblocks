// A frame's drawing, read from outside, and the Drawable copy written from it; its views.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';
import { drawFrame, frameOf, Snapshot } from '../snapshot/index.ts';
import { BrowserDriver } from './driver.ts';
import { frameDrawing } from './frame.ts';
import { oneComponent, otherSizes, sizesLine } from './views.ts';

/** The page now as a frame and its drawing, as a step keeps it. */
async function drawn(page: Page) {
  const d = new BrowserDriver(page);
  const read = await d.read();
  const file = read.file();
  const { drawing, assets } = await frameDrawing(page, read.drawn, read.sheets);
  const frame = frameOf(file, drawing);
  return { frame, assets, html: drawFrame(frame, (n) => assets.get(n)) };
}

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('a frame from outside: the page and its server notice nothing; its drawing keeps styles, pictures, values and no scripts', async (t) => {
  const hits: Record<string, number> = {};
  const app = createServer((q, r) => {
    hits[q.url ?? ''] = (hits[q.url ?? ''] ?? 0) + 1;
    if (q.url === '/app.css') {
      // A sheet the server lets the browser keep: DevTools' style agent reads a sheet the server
      // does not let it keep again from the server, once per document, the first time it is asked.
      r.writeHead(200, { 'content-type': 'text/css', 'cache-control': 'max-age=60' });
      r.end('h1 { color: rgb(0, 80, 0) } .card { background: url(/logo.png) }');
    } else if (q.url === '/logo.png') {
      r.writeHead(200, { 'content-type': 'image/png' });
      r.end(PNG);
    } else if (q.url === '/frame') {
      r.writeHead(200, { 'content-type': 'text/html' });
      r.end('<input id="fin" value="in the frame">');
    } else {
      r.writeHead(200, { 'content-type': 'text/html' });
      r.end(`<!doctype html><html><head><title>Desk</title><link rel="stylesheet" href="/app.css"><script>
        (() => { const calls = {}; const wrap = (o, n) => { const own = o[n]; o[n] = function (...a) { calls[n] = (calls[n] || 0) + 1; return own.apply(this, a); }; };
          for (const n of ['getAttribute', 'querySelectorAll', 'getBoundingClientRect', 'getClientRects']) wrap(Element.prototype, n);
          wrap(Document.prototype, 'querySelectorAll'); wrap(Document.prototype, 'elementFromPoint'); wrap(window, 'getComputedStyle');
          window.__calls = () => ({ ...calls }); })();
        </script><style>p.note { font-style: italic }</style></head><body>
        <h1>Orders</h1><img src="/logo.png" alt="Logo"><div class="card" style="width: 40px; height: 20px"></div>
        <p class="note">Three wait.</p>
        <input id="name"><input type="password" id="pw"><input type="checkbox" id="ok"><textarea id="t"></textarea>
        <select id="c"><option>Red</option><option>Blue</option></select>
        <canvas id="cv" width="40" height="20"></canvas><div id="host"></div>
        <iframe src="http://localhost:${(app.address() as { port: number }).port}/frame" width="200" height="60"></iframe>
        <script>
          const c = document.getElementById('cv').getContext('2d'); c.fillStyle = 'rgb(200, 0, 0)'; c.fillRect(0, 0, 40, 20);
          document.getElementById('host').attachShadow({ mode: 'closed' }).innerHTML = '<button>Inside closed</button>';
        </script></body></html>`);
    }
  });
  await new Promise<void>((ok) => app.listen(0, '127.0.0.1', ok));
  t.after(() => app.close());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://127.0.0.1:${(app.address() as { port: number }).port}/`);
  await page.fill('#name', 'Ada typed');
  await page.fill('#pw', 'hunter22');
  await page.check('#ok');
  await page.fill('#t', 'a note');
  await page.selectOption('#c', 'Blue');
  await page.frameLocator('iframe').locator('#fin').waitFor();
  const before = { ...hits };
  const calls = await page.evaluate(() => (window as unknown as { __calls: () => object }).__calls());
  const { frame, html } = await drawn(page);
  // From outside: the page's own world saw no call, and its server no request.
  assert.deepEqual(
    await page.evaluate(() => (window as unknown as { __calls: () => object }).__calls()),
    calls,
  );
  assert.deepEqual(hits, before);
  // The frame is the canonical tree: queries read it.
  assert.equal(new Snapshot(frame).nodes.find((n) => n.name === 'Inside closed')?.level, 'visible');
  assert.equal(frame.drawing?.sheets.length, 2);
  // Its drawing: the sheets in order, the picture from the cache, the state, no scripts, no secret.
  assert.ok(!/<script/i.test(html), 'no scripts');
  assert.ok(
    html.indexOf('rgb(0, 80, 0)') < html.indexOf('font-style: italic'),
    'the sheets in the order they apply',
  );
  assert.match(html, /<img[^>]*src="data:image\/png;base64,/);
  assert.match(html, /background: url\("data:image\/png;base64,/);
  assert.match(html, /value="Ada typed"/);
  assert.ok(!html.includes('hunter22'), 'a password never leaves');
  assert.match(html, /<img[^>]*data-pb-was="canvas"/);
  assert.match(html, /<img[^>]*data-pb-was="iframe"/);
  assert.ok(
    !html.includes(`127.0.0.1:${(app.address() as { port: number }).port}/logo`),
    'nothing points at the server',
  );
  // Opened offline, it draws as the page did, and asks the server for nothing.
  const copy = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await copy.setContent(html, { waitUntil: 'load' });
  assert.equal(await copy.locator('h1').evaluate((e) => getComputedStyle(e).color), 'rgb(0, 80, 0)');
  assert.equal(
    await copy.locator('img[alt="Logo"]').evaluate((e) => (e as HTMLImageElement).naturalWidth),
    1,
  );
  assert.equal(await copy.locator('#name').inputValue(), 'Ada typed');
  assert.equal(await copy.locator('#ok').isChecked(), true);
  assert.equal(await copy.locator('#t').inputValue(), 'a note');
  assert.equal(await copy.locator('#c').inputValue(), 'Blue');
  assert.deepEqual(hits, before);
});

test("taking a frame closes no DevTools session, so the page's virtual passkey device stays", async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const app = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(`<button id="reg">Create</button><p id="out">idle</p><script>
      document.getElementById('reg').onclick = async () => {
        try {
          await navigator.credentials.create({ publicKey: { challenge: new Uint8Array(32), rp: { name: 'D', id: location.hostname },
            user: { id: new Uint8Array(4), name: 'ada', displayName: 'Ada' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' } } });
          document.getElementById('out').textContent = 'created';
        } catch (e) { document.getElementById('out').textContent = 'failed ' + e.name; }
      };</script>`);
  });
  await new Promise<void>((ok) => app.listen(0, '127.0.0.1', ok));
  t.after(() => app.close());
  const page = await browser.newPage();
  await page.goto(`http://localhost:${(app.address() as { port: number }).port}/`);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await drawn(page);
  await drawn(page);
  await page.click('#reg');
  await page.locator('#out', { hasText: 'created' }).waitFor({ timeout: 5000 });
});

test('recipes: light skips the accessibility names; agent keeps a picture', async () => {
  const { RECIPES, evidence } = await import('../snapshot/index.ts');
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<button id="g"><i aria-label="Settings"></i></button><button>Plain</button>');
    const d = new BrowserDriver(page);
    const light = await d.snapshot(RECIPES.light);
    assert.ok(!light.sources?.some((s) => s.name === 'ax-browser'));
    const agent = await d.snapshot(RECIPES.agent);
    assert.match(agent.screenshot ?? '', /^data:image\/jpeg;base64,/);
    assert.ok(agent.sources?.some((s) => s.name === 'pixels'));
    const snap = new Snapshot(agent);
    const plain = snap.nodes.find((n) => n.name === 'Plain')!;
    assert.ok(!evidence(snap, plain.ref).unknown.some((u) => u.startsWith('whether it is drawn')));
  } finally {
    await browser.close();
  }
});

test('views of the Drawable copy: other sizes, one component', async () => {
  const ch = detectBrowsers()[0];
  const launch = () => chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(`<style>
        @media (max-width: 800px) { .wide-only { display: none } }
        .card { border: 1px solid #999; padding: 8px }
      </style>
      <nav><button class="wide-only">Reports</button></nav>
      <div class="card"><h2>Orders</h2><button>Open</button></div>`);
    const c = await drawn(page);
    // Other sizes: the wide-only button is there at desktop sizes and gone on a phone.
    const { views } = await otherSizes(c.html, 'the "Reports" Button', { launch });
    assert.equal(views.find((v) => v.size === '1280x800')?.level, 'visible');
    assert.notEqual(views.find((v) => v.size === '390x844')?.level, 'visible');
    assert.match(sizesLine(views), /at 390x844.*visible at 1280x800/);
    // One component: the card alone, with the page's styles.
    const one = await oneComponent(c.html, 'the "Orders" Heading', { launch });
    assert.match(one.html, /<h2[^>]*>Orders<\/h2>/);
    assert.doesNotMatch(one.html, /Reports/);
    assert.match(one.html, /\.card \{ border/);
  } finally {
    await browser.close();
  }
});

test("the page's own style rules count its elements in a copy, and by the mouse, as the page wrote them", async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<!doctype html><html><head><style>
      tr:nth-child(even) td { background: rgb(200, 220, 255) }
      style + tr td, .tpl + tr td { color: rgb(150, 0, 0) }
      li b { display: none } li:nth-child(3):hover b { display: inline }
      p s { display: none } body > p:hover u { display: inline }
    </style></head><body><script></script>
    <table><tbody><tr id="ada"><td>Ada</td></tr><style class="theme"></style><tr id="bo"><td>Bo</td></tr>
      <template class="tpl"><i></i></template><tr id="cy"><td>Cy</td></tr><tr id="di"><td>Di</td></tr></tbody></table>
    <ul><li id="l1">One <b>first</b></li><script></script><li id="l2">Two <b>second</b></li><li id="l3">Three <b>third</b></li></ul>
    <iframe srcdoc="<style>body > p i, u { display: none } body > p:hover i, p:hover s { display: inline }</style><p id='in'>In <i>a frame</i><u>the tab's rule</u></p>"></iframe>
    <p>Out <s>the frame's rule</s></p>
  </body></html>`);
  await page.frameLocator('iframe').locator('#in').waitFor();
  const { frame, html } = await drawn(page);
  const looks = (on: Page) =>
    on.locator('td').evaluateAll((all) =>
      all.map((e) => {
        const { backgroundColor, color } = getComputedStyle(e);
        return `${e.textContent} ${backgroundColor} ${color}`;
      }),
    );
  const copy = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await copy.setContent(html);
  assert.deepEqual(await looks(copy), await looks(page));
  assert.equal(
    new Set((await looks(page)).map((l) => l.replace(/^\w+/, ''))).size,
    3,
    'the rules tell them apart',
  );
  assert.ok(!/<script/i.test(html), 'no scripts');

  // What the mouse shows is told of the row whose place the rule says, and in a frame of what its page says.
  const snap = new Snapshot(frame);
  const by = (words: string) => {
    const el = snap.nodes.find((n) => n.el.textContent === words)!.el;
    return snap.byRef.get(el.getAttribute('data-pb-hover-by') ?? '')?.el.id;
  };
  assert.deepEqual(['first', 'second', 'third', 'a frame'].map(by), [undefined, 'l2', undefined, 'in']);
  // A rule is of its own page alone: a frame's says nothing of the tab's page, nor the other way round.
  assert.deepEqual(["the tab's rule", "the frame's rule"].map(by), [undefined, undefined]);
});
