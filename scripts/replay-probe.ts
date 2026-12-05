// Research probe (not product code): can a page be copied out and rendered on our side,
// in any browser, without touching the live page?
//
// 1. Live: a small app served locally fetches /api/items and renders it with script.
//    The context records a HAR (network level, nothing in the page).
//    The test clicks a tab and types into a box, as a test would.
// 2. Replay: the server is stopped. A fresh context serves everything from the HAR
//    and loads the page again, scripts and all ("mini server").
// 3. Static copy: the live page's DOM, serialized, served from the HAR with scripts
//    turned off, then unfolded on our side (scroll boxes opened, hidden panels shown)
//    and shot as one tall picture.
// 4. Tall picture of the live page (fullPage screenshot) for comparison.
//
// Run: node scripts/replay-probe.ts [chromium] [firefox] [webkit]
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium, firefox, type Page, webkit } from 'playwright';

const ROWS = 60;
const APP = `<!doctype html><html><head><title>Replay probe</title>
<link rel="stylesheet" href="/app.css"></head><body>
<header class="bar">Fixed header</header>
<main>
  <div role="tablist"><button id="t1" role="tab">Items</button><button id="t2" role="tab">Notes</button></div>
  <section id="p1" role="tabpanel"><ul id="items"></ul></section>
  <section id="p2" role="tabpanel" hidden><p>Notes panel text</p></section>
  <label>Search <input id="q"></label>
  <div class="box" id="box"></div>
  <p id="stamp"></p>
  <p style="margin-top:1500px">Far below the fold</p>
</main>
<script src="/app.js"></script></body></html>`;
const CSS = `.bar{position:fixed;top:0;left:0;right:0;height:40px;background:#235;color:#fff}
main{margin-top:50px}.box{height:120px;overflow:auto;border:1px solid #999}`;
const JS = `fetch('/api/items').then(r=>r.json()).then(items=>{
  document.getElementById('items').innerHTML=items.map(i=>'<li>'+i+'</li>').join('');
  document.getElementById('box').innerHTML=items.map(i=>'<div>box '+i+'</div>').join('');
});
document.getElementById('stamp').textContent='Loaded '+Date.now()+' '+Math.random().toFixed(6);
for (const [t,p,o] of [['t1','p1','p2'],['t2','p2','p1']]) document.getElementById(t).onclick=()=>{
  document.getElementById(p).hidden=false;document.getElementById(o).hidden=true;};`;

function serve(): Promise<{ url: string; close: () => Promise<void> }> {
  const items = Array.from({ length: ROWS }, (_, i) => `Item ${i + 1}`);
  const s = createServer((req, res) => {
    const send = (type: string, body: string) => {
      res.writeHead(200, { 'content-type': type });
      res.end(body);
    };
    if (req.url === '/app.css') return send('text/css', CSS);
    if (req.url === '/app.js') return send('text/javascript', JS);
    if (req.url === '/api/items') return send('application/json', JSON.stringify(items));
    send('text/html', APP);
  });
  return new Promise((ok) =>
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port;
      ok({
        url: `http://127.0.0.1:${port}/`,
        close: () =>
          new Promise((c) => {
            s.close(() => c());
            s.closeAllConnections();
          }),
      });
    }),
  );
}

async function state(page: Page) {
  return page.evaluate(() => ({
    items: document.querySelectorAll('#items li').length,
    notesShown: !(document.getElementById('p2') as HTMLElement).hidden,
    typed: (document.getElementById('q') as HTMLInputElement).value,
    stamp: document.getElementById('stamp')?.textContent ?? '',
    height: document.documentElement.scrollHeight,
  }));
}

async function run(name: string, browser: Browser, dir: string) {
  const har = join(dir, `${name}.har`);
  const server = await serve();
  // 1. Live run, recorded at the network level.
  const live = await browser.newContext({ recordHar: { path: har, content: 'embed' } });
  const page = await live.newPage();
  await page.goto(server.url);
  await page.waitForSelector('#items li');
  await page.click('#t2');
  await page.fill('#q', 'typed by the test');
  const before = await state(page);
  const html = await page.content(); // serialized DOM as it is now
  const tall = await page.screenshot({ fullPage: true, path: join(dir, `${name}-live-tall.png`) });
  await live.close(); // writes the HAR
  await server.close();

  // 2. Replay from the HAR, scripts on, server gone.
  const rc = await browser.newContext();
  await rc.routeFromHAR(har, { notFound: 'abort' });
  const rp = await rc.newPage();
  const t0 = Date.now();
  await rp.goto(server.url);
  await rp.waitForSelector('#items li', { timeout: 5000 }).catch(() => {});
  const replay = await state(rp);
  const replayMs = Date.now() - t0;
  await rc.close();

  // 3. Static copy: the serialized DOM, scripts off, assets from the HAR, unfolded.
  const sc = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 700 } });
  // Later routes win in Playwright, so the HAR goes first and our copy of the page second.
  await sc.routeFromHAR(har, { notFound: 'abort' });
  await sc.route(server.url, (r) => r.fulfill({ contentType: 'text/html', body: html }));
  const sp = await sc.newPage();
  await sp.goto(server.url);
  const copy = await state(sp);
  await sc.close();
  // The copy is ours, so unfolding is just a style sheet in the markup we serve.
  const UNFOLD = `<style>*{overflow:visible!important;max-height:none!important}.box{height:auto!important}
    [hidden]{display:block!important;outline:2px dashed #c00}.bar{position:static!important}</style>`;
  const uc = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 700 } });
  // Later routes win in Playwright, so the HAR goes first and our copy of the page second.
  await uc.routeFromHAR(har, { notFound: 'abort' });
  await uc.route(server.url, (r) =>
    r.fulfill({ contentType: 'text/html', body: html.replace('</head>', `${UNFOLD}</head>`) }),
  );
  const up = await uc.newPage();
  await up.goto(server.url);
  const unfolded = await up.screenshot({ fullPage: true, path: join(dir, `${name}-unfolded.png`) });
  const unfoldedText = await up.evaluate(() => ({
    boxEnd: document.body.innerText.includes('box Item 60'),
    notes: document.body.innerText.includes('Notes panel text'),
    items: document.body.innerText.includes('Item 60'),
  }));
  const unfoldedHeight = await up.evaluate(() => document.documentElement.scrollHeight);
  await uc.close();

  return {
    browser: name,
    live: before,
    replay: { ...replay, ms: replayMs },
    staticCopy: { ...copy, unfolded: { ...unfoldedText, height: unfoldedHeight } },
    pictures: { liveTallBytes: tall.length, unfoldedBytes: unfolded.length },
  };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox', 'webkit'];
const types = { chromium, firefox, webkit } as const;
const dir = join(tmpdir(), 'pb-replay-probe');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
for (const n of names) {
  const b = await types[n as keyof typeof types].launch(n === 'chromium' ? { channel: 'chrome' } : {});
  try {
    console.log(JSON.stringify(await run(n, b, dir), null, 1));
  } catch (e) {
    console.log(n, 'FAILED', (e as Error).message.split('\n')[0]);
  } finally {
    await b.close();
  }
}
process.exit(0);
