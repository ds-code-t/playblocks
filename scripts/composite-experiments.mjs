// Research probe (not product code): an experimental round on composite sources, 2026-12-05.
// Chromium: E1 freeze sequence, E2 hit-test grid, E3 recorded REST data against a virtual list,
// E4 raw against patched static copy with a pixel self-check, E5 print-to-PDF as a source,
// E6 OCR on a canvas clip, E7 identity matching after the page changes.
// Firefox and WebKit: E8 live full-page events, and a patched copy through Playwright's API.
// Run: node scripts/composite-experiments.mjs   (needs tesseract and pdftotext for E5 and E6)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const OUT = join(tmpdir(), 'pb-composite-exp');
mkdirSync(OUT, { recursive: true });
const ITEMS = Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`);

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Composite experiments</title>
<style>
body{margin:0;font:14px sans-serif} header{position:sticky;top:0;background:#246;color:#fff;height:32px}
@keyframes slide{from{transform:translateX(0)}to{transform:translateX(160px)}}
#anim{width:30px;height:30px;background:#c33;animation:slide 1.2s linear infinite}
#vlist{height:160px;overflow:auto;border:1px solid #888;position:relative}
#vlist .spacer{height:${ITEMS.length * 24}px} #vlist .row{position:absolute;left:0;right:0;height:24px}
#glass{position:absolute;left:600px;top:60px;width:180px;height:40px;pointer-events:none;background:rgba(0,0,0,.08)}
#under{position:absolute;left:600px;top:60px;width:180px;height:40px}
</style></head><body>
<header>Composite lab</header>
<div id="anim"></div>
<button id="under">Under the glass</button><div id="glass"></div>
<label>Name <input id="name"></label> <label><input type="checkbox" id="agree"> Agree</label>
<select id="size"><option>Small</option><option>Large</option></select>
<div id="host"></div>
<canvas id="cv" width="260" height="40"></canvas>
<div aria-hidden="true" id="ah">Decorative label</div>
<span id="ghost" style="color:#fff">Ghostwhite secret</span> <span style="color:rgba(0,0,0,0)">Clearink note</span>
<div inert><button id="inertbtn">Inert action</button></div>
<div id="vlist"><div class="spacer"></div></div>
<ul id="rows"><li data-k="a"><button>Edit</button> Alpha</li><li data-k="b"><button>Edit</button> Beta</li><li data-k="c"><button>Edit</button> Gamma</li></ul>
<button id="save" data-k="save">Save</button>
<dialog id="dlg"><p>Are you sure?</p><button>OK</button></dialog>
<p style="margin-top:900px">Bottom text far below</p>
<script>
window.__ticks=0; setInterval(()=>window.__ticks++,50);
const sr=document.getElementById('host').attachShadow({mode:'closed'}); sr.innerHTML='<button>Closed shadow action</button>';
const cx=document.getElementById('cv').getContext('2d'); cx.font='22px sans-serif'; cx.fillText('CANVAS TOTAL 42',8,28);
const sheet=new CSSStyleSheet(); sheet.replaceSync('#save{background:rgb(10,120,60);color:#fff}'); document.adoptedStyleSheets=[sheet];
fetch('/api/items').then(r=>r.json()).then(items=>{
  const box=document.getElementById('vlist');
  const draw=()=>{ box.querySelectorAll('.row').forEach(r=>r.remove()); const first=Math.floor(box.scrollTop/24);
    for(let i=first;i<Math.min(items.length,first+8);i++){const d=document.createElement('div');d.className='row';d.style.top=(i*24)+'px';d.textContent=items[i];box.appendChild(d);} };
  box.addEventListener('scroll',draw); draw(); window.__ready=true; });
</script></body></html>`;

function serve() {
  const s = createServer((q, r) => {
    if (q.url === '/api/items') {
      r.writeHead(200, { 'content-type': 'application/json' });
      return r.end(JSON.stringify(ITEMS));
    }
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(PAGE);
  });
  return new Promise((ok) =>
    s.listen(0, '127.0.0.1', () =>
      ok({
        url: `http://127.0.0.1:${s.address().port}/`,
        close: () => {
          s.closeAllConnections();
          s.close();
        },
      }),
    ),
  );
}

const ms = async (fn) => {
  const t = performance.now();
  const v = await fn();
  return [v, Math.round(performance.now() - t)];
};
const tryStep = async (name, fn) => {
  try {
    const r = await Promise.race([
      fn(),
      new Promise((_, j) => setTimeout(() => j(new Error('timeout 6s')), 6000)),
    ]);
    return { step: name, ok: true, ...(r && typeof r === 'object' ? r : { value: r }) };
  } catch (e) {
    return { step: name, ok: false, error: e.message.split('\n')[0].slice(0, 90) };
  }
};
const png = (b64) => Buffer.from(b64, 'base64');
// Pixel difference between two PNG files, in Python (PIL), as a fraction of pixels differing by > 24 on any channel.
function pixdiff(a, b) {
  const py = `import sys;from PIL import Image,ImageChops
a=Image.open(sys.argv[1]).convert('RGB');b=Image.open(sys.argv[2]).convert('RGB')
if a.size!=b.size: b=b.resize(a.size)
d=ImageChops.difference(a,b).point(lambda v:255 if v>24 else 0).convert('L')
print(round(100*sum(1 for v in d.getdata() if v)/ (a.size[0]*a.size[1]),2))`;
  return Number(execFileSync('python3', ['-c', py, a, b]).toString().trim());
}

const results = {};
const srv = await serve();
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
const bodies = [];
cdp.on('Network.responseReceived', (e) => {
  if (e.response.mimeType === 'application/json') bodies.push(e.requestId);
});
await page.goto(srv.url);
await page.waitForFunction(() => window.__ready);
await page.fill('#name', 'Ada Lovelace');
await page.check('#agree');
await page.selectOption('#size', 'Large');

// ---------- E1: freeze sequence ----------
{
  const shot = async () =>
    (await cdp.send('Page.captureScreenshot', { clip: { x: 0, y: 32, width: 220, height: 32, scale: 1 } }))
      .data;
  const steps = [];
  await cdp.send('Animation.enable');
  steps.push(
    await tryStep('animations to 0', async () => cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })),
  );
  steps.push(
    await tryStep('two shots 300 ms apart identical', async () => {
      const a = await shot();
      await page.waitForTimeout(300);
      return { identical: a === (await shot()) };
    }),
  );
  const t0 = await page.evaluate(() => window.__ticks);
  steps.push(
    await tryStep('virtual time pause', async () =>
      cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' }),
    ),
  );
  steps.push(
    await tryStep('DOMSnapshot while both frozen', async () => ({
      docs: (await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] })).documents.length,
    })),
  );
  steps.push(
    await tryStep('accessibility tree while frozen', async () => ({
      nodes: (await cdp.send('Accessibility.getFullAXTree')).nodes.length,
    })),
  );
  steps.push(await tryStep('screenshot while both frozen', async () => ({ bytes: (await shot()).length })));
  await page.waitForTimeout(300);
  steps.push(
    await tryStep('timers stopped', async () => ({
      ticksDuring: (await page.evaluate(() => window.__ticks)) - t0,
    })),
  );
  steps.push(
    await tryStep('release virtual time', async () =>
      cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance' }),
    ),
  );
  steps.push(await tryStep('screenshot after release', async () => ({ bytes: (await shot()).length })));
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  results.E1_freeze = steps;
}

// ---------- E2: hit-test grid ----------
{
  await cdp.send('DOM.getDocument', { depth: 0 });
  const nameOf = async (backendNodeId) => {
    const n = (await cdp.send('DOM.describeNode', { backendNodeId })).node;
    const id = n.attributes ? n.attributes[n.attributes.indexOf('id') + 1] : '';
    return `${n.nodeName}${n.pseudoType ? `::${n.pseudoType}` : ''}${id && n.attributes.includes('id') ? `#${id}` : ''}`;
  };
  const run = async (label) => {
    const cells = [];
    const [, took] = await ms(async () => {
      for (let y = 40; y < 700; y += 40)
        for (let x = 20; x < 900; x += 40) {
          const a = await cdp.send('DOM.getNodeForLocation', { x, y }).catch(() => null);
          const b = await cdp
            .send('DOM.getNodeForLocation', { x, y, ignorePointerEventsNone: true })
            .catch(() => null);
          cells.push({ x, y, a: a?.backendNodeId, b: b?.backendNodeId });
        }
    });
    const differ = cells.filter((c) => c.a !== c.b);
    const kinds = {};
    for (const c of differ) {
      const k = `${await nameOf(c.a)} vs ${await nameOf(c.b)}`;
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    const names = {};
    for (const c of cells) {
      const k = await nameOf(c.a);
      if (k.startsWith('::') || k.includes('::')) names[k] = (names[k] ?? 0) + 1;
    }
    return {
      label,
      points: cells.length,
      callsMs: took,
      msPerPoint: +(took / (cells.length * 2)).toFixed(2),
      disagreeing: differ.length,
      kinds,
      pseudoHits: names,
    };
  };
  const closed = await run('dialog closed');
  await page.evaluate(() => document.getElementById('dlg').showModal());
  const open = await run('modal dialog open');
  await page.evaluate(() => document.getElementById('dlg').close());
  results.E2_hitgrid = [closed, open];
}

// ---------- E3: recorded REST data against the virtual list ----------
{
  const json = JSON.parse((await cdp.send('Network.getResponseBody', { requestId: bodies[0] })).body);
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
  const text = snap.documents[0].layout.text
    .map((i) => (i >= 0 ? snap.strings[i] : ''))
    .filter((t) => /^Order \d+$/.test(t));
  const scroller = await page.evaluate(() => {
    const b = document.getElementById('vlist');
    return { scrollHeight: b.scrollHeight, clientHeight: b.clientHeight, rowHeight: 24 };
  });
  const matched = text.filter((t) => json.includes(t)).length;
  results.E3_rest_vs_dom = {
    apiItems: json.length,
    rowsInDom: text.length,
    rowsMatchedToApi: matched,
    estimatedRowsFromScroller: Math.round(scroller.scrollHeight / scroller.rowHeight),
    note: 'no page call was used: the response body came from the Network domain, rows from DOMSnapshot',
  };
}

// ---------- E4: raw against patched static copy, with a pixel self-check ----------
{
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  writeFileSync(join(OUT, 'live.png'), await page.screenshot());
  // raw copy
  const raw = await page.content();
  // patched copy, built only from outside or utility-world reads
  let html = await page.content({ includeShadow: true });
  const vals = {
    name: await page.inputValue('#name'),
    agree: await page.isChecked('#agree'),
    size: await page.inputValue('#size'),
  };
  html = html
    .replace('id="name"', `id="name" value="${vals.name}"`)
    .replace('id="agree"', `id="agree"${vals.agree ? ' checked' : ''}`)
    .replace(`<option>${vals.size}</option>`, `<option selected>${vals.size}</option>`);
  // closed shadow root: its markup from the DOM domain (pierce)
  const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const host = (await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#host' })).nodeId;
  const hostNode = (await cdp.send('DOM.describeNode', { nodeId: host, depth: 2, pierce: true })).node;
  const sr = hostNode.shadowRoots?.[0];
  const srHtml = sr
    ? (await cdp.send('DOM.getOuterHTML', { backendNodeId: sr.children[0].backendNodeId })).outerHTML
    : '';
  html = html.replace(
    '<div id="host"></div>',
    `<div id="host"><template shadowrootmode="open">${srHtml}</template></div>`,
  );
  // constructed stylesheets
  const sheets = [];
  cdp.on('CSS.styleSheetAdded', (e) => sheets.push(e.header));
  await cdp.send('CSS.enable');
  let css = '';
  for (const h of sheets.filter((s) => s.isConstructed))
    css += (await cdp.send('CSS.getStyleSheetText', { styleSheetId: h.styleSheetId })).text;
  // canvas: swap for a picture of its pixels
  const box = await page.locator('#cv').boundingBox();
  const cvShot = (await cdp.send('Page.captureScreenshot', { clip: { ...box, scale: 1 } })).data;
  html = html.replace(
    /<canvas id="cv"[^>]*><\/canvas>/,
    `<img id="cv" width="260" height="40" src="data:image/png;base64,${cvShot}">`,
  );
  html = html.replace('</head>', `<style>${css}*{animation-play-state:paused!important}</style></head>`);
  const viewOf = async (markup, name, scrollY) => {
    const c = await browser.newContext({ viewport: { width: 900, height: 700 }, javaScriptEnabled: false });
    await c.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: markup }));
    const p = await c.newPage();
    await p.goto(srv.url);
    await p.evaluate((y) => window.scrollTo(0, y), scrollY).catch(() => {});
    await p.screenshot({ path: join(OUT, `${name}.png`) });
    await c.close();
    return pixdiff(join(OUT, 'live.png'), join(OUT, `${name}.png`));
  };
  const y = await page.evaluate(() => scrollY);
  results.E4_copy_selfcheck = {
    rawCopyPixelsDifferent: await viewOf(raw, 'copy-raw', y),
    patchedCopyPixelsDifferent: await viewOf(html, 'copy-patched', y),
    patched: [
      'typed value',
      'checkbox',
      'select',
      'closed shadow (DOM domain)',
      'constructed sheet (CSS domain)',
      'canvas as picture',
    ],
    note: 'virtual list rows are in the serialized DOM, so they show; the live animation was frozen with Animation.setPlaybackRate 0',
  };
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
}

// ---------- E5: print-to-PDF as a text-and-position source ----------
{
  await page.evaluate(() => {
    window.__print = { before: 0, after: 0, mq: 0 };
    addEventListener('beforeprint', () => window.__print.before++);
    addEventListener('afterprint', () => window.__print.after++);
    matchMedia('print').addEventListener('change', () => window.__print.mq++);
  });
  const [pdf, took] = await ms(
    async () => (await cdp.send('Page.printToPDF', { printBackground: true })).data,
  );
  writeFileSync(join(OUT, 'page.pdf'), png(pdf));
  const words = execFileSync('pdftotext', ['-bbox', join(OUT, 'page.pdf'), '-']).toString();
  const has = (w) => words.includes(`>${w}<`);
  results.E5_print_pdf = {
    ms: took,
    pageSaw: await page.evaluate(() => window.__print),
    textWithBoxes: {
      Bottom: has('Bottom'),
      Closed: has('Closed'),
      Decorative: has('Decorative'),
      Inert: has('Inert'),
      CANVAS: has('CANVAS'),
      Ada: has('Ada'),
    },
    wordCount: (words.match(/<word /g) ?? []).length,
  };
}

// ---------- E6: OCR on the canvas clip ----------
{
  const box = await page.locator('#cv').boundingBox();
  writeFileSync(
    join(OUT, 'canvas.png'),
    png((await cdp.send('Page.captureScreenshot', { clip: { ...box, scale: 2 } })).data),
  );
  const [text, took] = await ms(async () =>
    execFileSync('tesseract', [join(OUT, 'canvas.png'), '-', '--psm', '7'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim(),
  );
  results.E6_canvas_ocr = { text, ms: took };
}

// ---------- E9: one token, every source (the evidence matrix), and ghost text by colour ----------
{
  const tokens = [
    'Bottom',
    'Closed',
    'Decorative',
    'Inert',
    'CANVAS',
    'Ada',
    'Ghostwhite',
    'Clearink',
    'Order 1000',
    'Order 1150',
  ];
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', {
    computedStyles: ['color'],
    includeBlendedBackgroundColors: true,
    includeTextColorOpacities: true,
  });
  const S = snap.strings;
  const d = snap.documents[0];
  const strTable = S.join('\n');
  const layoutText = d.layout.text.map((i) => (i >= 0 ? S[i] : '')).join('\n');
  const ax = JSON.stringify((await cdp.send('Accessibility.getFullAXTree')).nodes.map((n) => n.name?.value));
  const pdfWords = execFileSync('pdftotext', [join(OUT, 'page.pdf'), '-']).toString();
  writeFileSync(
    join(OUT, 'viewport.png'),
    png((await cdp.send('Page.captureScreenshot', { format: 'png' })).data),
  );
  const [ocr, ocrMs] = await ms(async () =>
    execFileSync('tesseract', [join(OUT, 'viewport.png'), '-'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString(),
  );
  const domText = (await page.content()).replace(/<script[\s\S]*?<\/script>/g, '');
  results.E9_evidence = {
    ocrMs,
    columns: ['markup', 'stringTable', 'layoutText', 'accessibility', 'printPdf', 'ocrViewport'],
    rows: Object.fromEntries(
      tokens.map((t) => [
        t,
        [
          domText.includes(t),
          strTable.includes(t),
          layoutText.includes(t),
          ax.includes(t),
          pdfWords.includes(t),
          ocr.includes(t),
        ]
          .map((b) => (b ? 1 : 0))
          .join(''),
      ]),
    ),
  };
  // ghost text: text colour against the blended background behind it
  const ghosts = [];
  const layoutOf = new Map(d.layout.nodeIndex.map((ni, k) => [ni, k]));
  d.layout.text.forEach((ti, k) => {
    if (ti < 0) return;
    const node = d.layout.nodeIndex[k];
    const pk = layoutOf.get(d.nodes.parentIndex[node]);
    const fg = S[d.layout.styles[k][0]] ?? '';
    const bgi = pk === undefined ? -1 : d.layout.blendedBackgroundColors?.[pk];
    const bg = bgi >= 0 ? S[bgi] : '';
    const clear = /rgba\(.*,\s*0\)$/.test(fg);
    if (clear || (fg && fg === bg)) ghosts.push({ text: S[ti].slice(0, 30), fg, bg });
  });
  results.E9_ghost_text = ghosts;
}

// ---------- E7: identity after the page changes: first exact hit against scored matching ----------
{
  const take = async () => {
    const s = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
    const d = s.documents[0];
    const S = s.strings;
    const L = new Map(d.layout.nodeIndex.map((ni, k) => [ni, k]));
    const nodes = [];
    for (let i = 0; i < d.nodes.nodeName.length; i++) {
      if (S[d.nodes.nodeName[i]] !== 'BUTTON' || !L.has(i)) continue;
      const at = d.nodes.attributes[i];
      const attr = {};
      for (let k = 0; k < at.length; k += 2) attr[S[at[k]]] = S[at[k + 1]];
      const kids = [];
      // text of the button and of its parent's own text (neighbour text)
      for (let j = 0; j < d.nodes.parentIndex.length; j++)
        if (d.nodes.parentIndex[j] === i && d.nodes.nodeType[j] === 3) kids.push(S[d.nodes.nodeValue[j]]);
      const p = d.nodes.parentIndex[i];
      const near = [];
      for (let j = 0; j < d.nodes.parentIndex.length; j++)
        if (d.nodes.parentIndex[j] === p && d.nodes.nodeType[j] === 3)
          near.push(S[d.nodes.nodeValue[j]].trim());
      const pat = d.nodes.attributes[p];
      let truth = attr['data-k'];
      for (let k = 0; k < pat.length; k += 2) if (S[pat[k]] === 'data-k') truth = S[pat[k + 1]];
      nodes.push({
        name: kids.join('').trim(),
        near: near.join(' ').trim(),
        box: d.layout.bounds[L.get(i)],
        truth,
      });
    }
    return nodes.filter((n) => n.truth);
  };
  const before = await take();
  // change the page: rename Save, reorder rows, insert a banner that shifts everything down
  await page.evaluate(() => {
    document.getElementById('save').textContent = 'Save changes';
    const ul = document.getElementById('rows');
    ul.insertBefore(ul.children[2], ul.children[0]);
    const b = document.createElement('div');
    b.style.height = '50px';
    b.textContent = 'New banner';
    document.body.insertBefore(b, document.body.firstChild);
  });
  const after = await take();
  const sim = (a, b) => {
    const words = (t) => new Set(t.toLowerCase().split(/\W+/).filter(Boolean));
    const jac = (x, y) => {
      const A = words(x);
      const B = words(y);
      const i = [...A].filter((w) => B.has(w)).length;
      return A.size + B.size ? i / (A.size + B.size - i) : 1;
    };
    const dy = Math.abs(a.box[1] - b.box[1]);
    return 3 * jac(a.name, b.name) + 2 * jac(a.near, b.near) + 1 / (1 + dy / 50);
  };
  // first exact hit: same button text, first one found
  const firstHit = before.map((b) => after.find((a) => a.name === b.name));
  const firstOk = firstHit.filter((a, i) => a && a.truth === before[i].truth).length;
  // greedy best-score, each candidate used once (a cheap stand-in for the Hungarian method)
  const pairs = [];
  for (let i = 0; i < before.length; i++)
    for (let j = 0; j < after.length; j++) pairs.push([sim(before[i], after[j]), i, j]);
  pairs.sort((x, y) => y[0] - x[0]);
  const used = new Set();
  const got = new Map();
  for (const [s, i, j] of pairs) if (!got.has(i) && !used.has(j)) got.set(i, [j, s]) && used.add(j);
  const scoredOk = [...got].filter(([i, [j]]) => after[j].truth === before[i].truth).length;
  const margins = before.map((b) => {
    const s = after.map((a) => sim(b, a)).sort((x, y) => y - x);
    return +(s[0] - s[1]).toFixed(2);
  });
  results.E7_identity = {
    targets: before.length,
    firstExactHitCorrect: firstOk,
    scoredMatchingCorrect: scoredOk,
    marginsBestOverRunnerUp: margins,
  };
}

await browser.close();

// ---------- E8: Firefox and WebKit ----------
for (const [name, type] of [
  ['firefox', firefox],
  ['webkit', webkit],
]) {
  const b = await type.launch();
  const c = await b.newContext({ viewport: { width: 900, height: 700 } });
  await c.addInitScript(() => {
    window.__ev = { resize: 0, ro: 0, vv: 0 };
    addEventListener('resize', () => window.__ev.resize++);
    visualViewport?.addEventListener('resize', () => window.__ev.vv++);
    document.addEventListener('DOMContentLoaded', () =>
      new ResizeObserver(() => window.__ev.ro++).observe(document.documentElement),
    );
  });
  const p = await c.newPage();
  await p.goto(srv.url);
  await p.waitForFunction(() => window.__ready);
  await p.waitForTimeout(300);
  const base = await p.evaluate(() => ({ ...window.__ev }));
  await p.screenshot({ fullPage: true });
  await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ ...window.__ev }));
  await p.fill('#name', 'Ada Lovelace');
  const noScripts = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '');
  const shadowOpen = noScripts(await p.content({ includeShadow: true })).includes('Closed shadow action');
  results[`E8_${name}`] = {
    fullPageEvents: Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - base[k]])),
    copyHasClosedShadow: shadowOpen,
    copyHasTypedValue: (await p.content()).includes('Ada Lovelace'),
    playwrightReadsTypedValue: (await p.inputValue('#name')) === 'Ada Lovelace',
  };
  await b.close();
}
srv.close();
console.log(JSON.stringify(results, null, 1));
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
