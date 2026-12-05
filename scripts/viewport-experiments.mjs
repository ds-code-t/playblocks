// Research probe (not product code), 2026-12-05.
// Part G closes gaps that only Grok Build had run: a virtual list unfolded in a copy, lazy images in
// a HAR, and service workers under HAR replay, in Chrome, Firefox and WebKit.
// Part V tries Dan's idea: render a copy of the page at very different viewport shapes, compare zoom
// kinds, and lift each iframe and shadow root out as its own full-size page.
// Run: node scripts/viewport-experiments.mjs
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const OUT = join(tmpdir(), 'pb-viewport-exp');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const PNG1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const GAP_PAGE = `<!doctype html><html><head><title>gaps</title><style>#v{height:120px;overflow:auto}.sp{height:4800px;position:relative}.r{position:absolute;height:24px}</style></head><body>
<div id="v"><div class="sp"></div></div>
<p id="sw">waiting</p>
<div style="height:3000px"></div><img id="lazy" loading="lazy" src="/lazy.png" width="10" height="10">
<script>
const v=document.getElementById('v'),sp=v.firstChild;
const draw=()=>{sp.querySelectorAll('.r').forEach(r=>r.remove());const f=Math.floor(v.scrollTop/24);
 for(let i=f;i<f+6;i++){const d=document.createElement('div');d.className='r';d.style.top=(i*24)+'px';d.textContent='virt '+i;sp.appendChild(d);}};
v.onscroll=draw;draw();
if(navigator.serviceWorker){navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>fetch('/api/data')).then(r=>r.text()).then(t=>{document.getElementById('sw').textContent=t;window.__sw=t;}).catch(e=>{window.__sw='error '+e.message;});}
else window.__sw='no service worker';
</script></body></html>`;
const SW = `self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.url.endsWith('/api/data'))e.respondWith(fetch(e.request).then(r=>r.text()).then(t=>new Response('via worker: '+t)));});`;

const RESPONSIVE = `<!doctype html><html><head><title>responsive</title><style>
body{margin:0;font:14px sans-serif} nav{display:flex;gap:12px;background:#234;color:#fff;padding:8px}
.burger{display:none} @media (max-width:600px){nav a{display:none}.burger{display:block}}
.side{float:left;width:200px;background:#eee} @media (max-width:900px){.side{display:none}}
.cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}
.cut{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:40vw}
.tallonly{display:none} @media (min-height:1500px){.tallonly{display:block}}
.wideonly{display:none} @media (min-width:2500px){.wideonly{display:block}}
</style></head><body>
<nav><a>Home</a><a>Orders</a><a>Reports</a><a>Settings</a><span class="burger">Menu</span></nav>
<div class="side">Side panel with filters</div>
<div class="cols"><div>Card A</div><div>Card B</div><div>Card C</div><div>Card D</div><div>Card E</div></div>
<p class="cut">A very long status line that the page cuts off with an ellipsis when it is narrow, ending in SECRET-TAIL</p>
<p class="tallonly">Shown only on very tall screens</p><p class="wideonly">Shown only on very wide screens</p>
<iframe id="same" srcdoc="<body style='margin:0'><div style='height:900px;background:linear-gradient(#fee,#eef)'>Frame top</div><p>Frame bottom text</p></body>" style="width:300px;height:120px"></iframe>
<iframe id="cross" style="width:300px;height:120px"></iframe>
<div id="host"></div>
<p style="margin-top:1200px">Page bottom</p>
<script>
const r=document.getElementById('host').attachShadow({mode:'closed'});
r.innerHTML='<style>:host{display:block}.box{height:80px;overflow:auto;border:1px solid #999}</style><div class="box"><p>Shadow line 1</p><p>Shadow line 2</p><p>Shadow line 3</p><p>Shadow line 4 hidden by scroll</p></div>';
</script></body></html>`;
const CROSS = `<!doctype html><body style="margin:0"><div style="height:700px">Cross frame top</div><button>Cross frame button at the bottom</button></body>`;

async function serve(port0, handler) {
  const s = createServer(handler);
  await new Promise((ok) => s.listen(port0, '127.0.0.1', ok));
  return {
    port: s.address().port,
    close: () => {
      s.closeAllConnections();
      s.close();
    },
  };
}
const results = {};
const send = (res, type, body) => {
  res.writeHead(200, { 'content-type': type });
  res.end(body);
};

// ---------------- G: gaps from Grok Build ----------------
const gapSrv = await serve(0, (q, r) => {
  if (q.url === '/sw.js') return send(r, 'text/javascript', SW);
  if (q.url === '/api/data') return send(r, 'text/plain', 'live data');
  if (q.url === '/lazy.png') return send(r, 'image/png', PNG1);
  send(r, 'text/html', GAP_PAGE);
});
const gapUrl = `http://localhost:${gapSrv.port}/`; // localhost, so the service worker is allowed
for (const [name, type, opts] of [
  ['chromium', chromium, { channel: 'chrome' }],
  ['firefox', firefox, {}],
  ['webkit', webkit, {}],
]) {
  const b = await type.launch(opts);
  const out = {};
  try {
    const har = join(OUT, `${name}.har`);
    const live = await b.newContext({
      recordHar: { path: har, content: 'embed' },
      viewport: { width: 800, height: 600 },
    });
    const p = await live.newPage();
    await p.goto(gapUrl);
    await p.waitForFunction(() => window.__sw, null, { timeout: 8000 }).catch(() => {});
    out.liveServiceWorker = await p.evaluate(() => window.__sw ?? 'no answer');
    const html = await p.content();
    await live.close();
    const { readFileSync } = await import('node:fs');
    const entries = JSON.parse(readFileSync(har, 'utf8')).log.entries.map(
      (e) => new URL(e.request.url).pathname,
    );
    out.harHasLazyImage = entries.includes('/lazy.png');
    out.harHasApiData = entries.includes('/api/data');
    out.harHasSwScript = entries.includes('/sw.js');
    // replay, scripts on, with and without service workers
    for (const sw of ['allow', 'block']) {
      const rc = await b.newContext({ serviceWorkers: sw });
      await rc.routeFromHAR(har, { notFound: 'abort' });
      const rp = await rc.newPage();
      await rp.goto(gapUrl).catch(() => {});
      await rp.waitForFunction(() => window.__sw, null, { timeout: 6000 }).catch(() => {});
      out[`replayServiceWorkers_${sw}`] = await rp
        .evaluate(() => window.__sw ?? 'no answer')
        .catch((e) => `error ${e.message.slice(0, 40)}`);
      await rc.close();
    }
    // unfolded static copy of the virtual list
    const uc = await b.newContext({ javaScriptEnabled: false, viewport: { width: 800, height: 600 } });
    await uc.route(gapUrl, (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: html.replace(
          '</head>',
          '<style>#v{height:auto!important;overflow:visible!important}</style></head>',
        ),
      }),
    );
    const up = await uc.newPage();
    await up.goto(gapUrl);
    out.unfoldedVirtualList = await up.evaluate(() => ({
      rowsInCopy: document.querySelectorAll('.r').length,
      listHeight: document.getElementById('v').getBoundingClientRect().height,
      lastRow: [...document.querySelectorAll('.r')].pop()?.textContent,
    }));
    await uc.close();
  } catch (e) {
    out.error = e.message.split('\n')[0];
  }
  results[`G_${name}`] = out;
  await b.close();
}
gapSrv.close();

// ---------------- V: viewport shapes, zoom kinds, lifted contexts ----------------
const cross = await serve(0, (q, r) => send(r, 'text/html', CROSS));
const crossUrl = `http://127.0.0.1:${cross.port}/`;
const main = await serve(0, (q, r) =>
  send(r, 'text/html', RESPONSIVE.replace('<iframe id="cross" ', `<iframe id="cross" src="${crossUrl}" `)),
);
const mainUrl = `http://localhost:${main.port}/`;
const browser = await chromium.launch({ channel: 'chrome' });

// V1: one copy, many viewport shapes (scripts off; what shows and what is cut off at each)
{
  const live = await browser.newContext();
  const lp = await live.newPage();
  await lp.goto(mainUrl);
  const html = await lp.content();
  await live.close();
  const shapes = {
    phone: [360, 800],
    desktop: [1280, 800],
    giantWide: [4000, 800],
    shortWide: [1280, 200],
    tallNarrow: [600, 3000],
    giantBoth: [4000, 3000],
  };
  const per = {};
  for (const [label, [width, height]] of Object.entries(shapes)) {
    const c = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: false });
    await c.route(mainUrl, (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await c.route(crossUrl, (r) => r.fulfill({ contentType: 'text/html', body: CROSS }));
    const p = await c.newPage();
    const t = performance.now();
    await p.goto(mainUrl);
    await p.screenshot({ path: join(OUT, `shape-${label}.png`) });
    const took = Math.round(performance.now() - t);
    per[label] = {
      ms: took,
      ...(await p.evaluate(() => {
        const vis = (sel) => {
          const e = document.querySelector(sel);
          if (!e) return false;
          const r = e.getBoundingClientRect();
          return (
            getComputedStyle(e).display !== 'none' &&
            r.width > 0 &&
            r.bottom > 0 &&
            r.top < innerHeight &&
            r.left < innerWidth
          );
        };
        const cut = document.querySelector('.cut');
        return {
          navLinks: vis('nav a'),
          burgerMenu: vis('.burger'),
          sidePanel: vis('.side'),
          cardsPerRow: Math.round(
            document.querySelector('.cols').getBoundingClientRect().width /
              document.querySelector('.cols div').getBoundingClientRect().width,
          ),
          statusCutOff: cut.scrollWidth > cut.clientWidth,
          tallOnly: vis('.tallonly'),
          wideOnly: vis('.wideonly'),
          pageBottomOnScreen: vis('p:last-of-type'),
        };
      })),
    };
    await c.close();
  }
  results.V1_shapes = per;
}

// V2: zoom kinds on a live page: does a click still land, and what does the page see?
{
  const kinds = {
    none: async () => {},
    cssZoom: async (p) => p.evaluate(() => (document.body.style.zoom = '1.5')),
    pageScaleFactor: async (p, cdp) => cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.5 }),
    deviceScaleFactor: async () => {},
  };
  const out = {};
  for (const [label, apply] of Object.entries(kinds)) {
    const c = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: label === 'deviceScaleFactor' ? 2 : 1,
    });
    await c.addInitScript(() => {
      window.__ev = { resize: 0, vv: 0, clicks: [] };
      addEventListener('resize', () => window.__ev.resize++);
      visualViewport?.addEventListener('resize', () => window.__ev.vv++);
      addEventListener('click', (e) => window.__ev.clicks.push(e.target.textContent?.slice(0, 20)), true);
    });
    const p = await c.newPage();
    await p.goto(mainUrl);
    const cdp = await c.newCDPSession(p);
    await apply(p, cdp);
    await p.waitForTimeout(200);
    const before = await p.evaluate(() => ({ resize: window.__ev.resize, vv: window.__ev.vv }));
    // a click by Playwright's locator, and a click at the coordinates a snapshot taken before zoom would give
    await p
      .getByText('Card C')
      .click({ timeout: 3000 })
      .catch(() => {});
    const box = await p.evaluate(() => {
      const r = [...document.querySelectorAll('.cols div')][3].getBoundingClientRect();
      return { x: r.x + 5, y: r.y + 5 };
    });
    await p.mouse.click(box.x, box.y);
    const shot = await p.screenshot();
    out[label] = {
      pageSawAfterZoom: before,
      clicksLanded: await p.evaluate(() => window.__ev.clicks),
      screenshotSize: `${shot.readUInt32BE(16)}x${shot.readUInt32BE(20)}`,
      innerWidth: await p.evaluate(() => innerWidth),
    };
    await c.close();
  }
  results.V2_zoom = out;
}

// V3: lift every frame and shadow root out as its own full-size page, from outside
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await c.newPage();
  await p.goto(mainUrl);
  const cdp = await c.newCDPSession(p);
  const lifted = {};
  const t0 = performance.now();
  // same-origin frame: its document is in the main DOMSnapshot; take its markup from the DOM domain
  const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const walk = (n, f) => {
    f(n);
    for (const k of [
      ...(n.children ?? []),
      ...(n.shadowRoots ?? []),
      ...(n.contentDocument ? [n.contentDocument] : []),
    ])
      walk(k, f);
  };
  const parts = [];
  walk(doc.root, (n) => {
    if (n.nodeName === 'IFRAME' && n.contentDocument)
      parts.push({
        kind: 'same-origin frame',
        backendNodeId: n.contentDocument.children?.[0]?.backendNodeId,
      });
    if (n.shadowRoots)
      for (const sr of n.shadowRoots)
        parts.push({
          kind: `shadow root (${sr.shadowRootType})`,
          children: sr.children.map((k) => k.backendNodeId),
        });
  });
  for (const part of parts) {
    let markup = '';
    if (part.backendNodeId)
      markup = (await cdp.send('DOM.getOuterHTML', { backendNodeId: part.backendNodeId })).outerHTML;
    else
      for (const id of part.children)
        markup += (await cdp.send('DOM.getOuterHTML', { backendNodeId: id })).outerHTML;
    lifted[part.kind] = { markupChars: markup.length, markup };
  }
  // cross-origin frame: its own session gives its own document
  const crossFrame = p.frames().find((f) => f.url().startsWith(crossUrl));
  const fs = await c.newCDPSession(crossFrame);
  const cdoc = await fs.send('DOM.getDocument', { depth: -1 });
  lifted['cross-origin frame'] = {
    markup: (await fs.send('DOM.getOuterHTML', { nodeId: cdoc.root.nodeId })).outerHTML,
  };
  const gatherMs = Math.round(performance.now() - t0);
  // render each lifted part alone, scripts off, stretched to its full content, and unfold its scroll boxes
  const out = { gatherMs };
  for (const [kind, { markup }] of Object.entries(lifted)) {
    const rc = await browser.newContext({ viewport: { width: 400, height: 200 }, javaScriptEnabled: false });
    const body = `<!doctype html><style>*{overflow:visible!important;max-height:none!important}.box{height:auto!important}</style>${markup}`;
    await rc.route('http://lift.invalid/', (r) => r.fulfill({ contentType: 'text/html', body }));
    const rp = await rc.newPage();
    const t = performance.now();
    await rp.goto('http://lift.invalid/');
    const shot = await rp.screenshot({
      fullPage: true,
      path: join(OUT, `lift-${kind.replace(/\W+/g, '-')}.png`),
    });
    out[kind] = {
      renderMs: Math.round(performance.now() - t),
      picture: `${shot.readUInt32BE(16)}x${shot.readUInt32BE(20)}`,
      text: (await rp.evaluate(() => document.body.textContent.replace(/\s+/g, ' ').trim())).slice(0, 120),
    };
    await rc.close();
  }
  results.V3_lifted = out;
  await c.close();
}
await browser.close();
main.close();
cross.close();
console.log(JSON.stringify(results, null, 1));
