import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { completeCopy, copyBrowser } from './copy.ts';
import { oneComponent, otherSizes, sizesLine } from './views.ts';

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

test('recipes: light skips the accessibility names; agent keeps a picture (K5)', async () => {
  const { BrowserDriver } = await import('./driver.ts');
  const { RECIPES, Snapshot, evidence } = await import('../snapshot/index.ts');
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

test('views of the copy: the browser it was drawn in, other sizes, one component (call 13, 14)', async () => {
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
    const c = await completeCopy(page);
    assert.ok(c.html, c.note);
    assert.equal(c.browser?.engine, 'chromium');
    assert.deepEqual(copyBrowser(c.html!).viewport, { width: 1280, height: 800 });
    assert.equal(copyBrowser(c.html!).version, browser.version());
    // Other sizes: the wide-only button is there at desktop sizes and gone on a phone.
    const { views, engine } = await otherSizes(c.html!, 'the "Reports" Button', { launch });
    assert.equal(engine, 'chromium');
    assert.equal(views.find((v) => v.size === '1280x800')?.level, 'visible');
    assert.notEqual(views.find((v) => v.size === '390x844')?.level, 'visible');
    assert.match(sizesLine(views), /at 390x844.*visible at 1280x800/);
    // One component: the card alone, with the page's styles.
    const one = await oneComponent(c.html!, 'the "Orders" Heading', { launch });
    assert.match(one.html, /<h2>Orders<\/h2>/);
    assert.doesNotMatch(one.html, /Reports/);
    assert.match(one.html, /\.card \{ border/);
  } finally {
    await browser.close();
  }
});
