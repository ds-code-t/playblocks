// Research probe (not product code), 2026-12-05, round 5.
// Q1 Does OCR of faint, small text get better through lenses: forced colours, a 3x device scale, both?
// Q2 Find a page's layout breakpoints by binary search on the width of a copy.
// Q3 Find overlays with fewer hit tests: a uniform grid against an adaptive quadtree that refines only
//    where the predicted top node (from boxes and paint order) and the measured one disagree.
// Run: node scripts/lens-experiments.mjs   (needs tesseract)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const OUT = join(tmpdir(), 'pb-lens-exp');
mkdirSync(OUT, { recursive: true });
const results = {};
const browser = await chromium.launch({ channel: 'chrome' });

// ---------- Q1: OCR through lenses ----------
{
  const LINES = [
    'Invoice 4471 overdue by 12 days',
    'Contact billing at ext 2093',
    'Last sync 09:41 from node b7',
  ];
  const html = `<!doctype html><body style="margin:0;background:#fff"><div id="faint" style="padding:6px;width:330px">${LINES.map((l) => `<p style="margin:2px 0;font:10px sans-serif;color:#c8c8c8">${l}</p>`).join('')}</div></body>`;
  const words = LINES.join(' ').toLowerCase().split(/\s+/);
  const score = (text) => {
    const got = text.toLowerCase().split(/\s+/);
    return +(words.filter((w) => got.includes(w)).length / words.length).toFixed(2);
  };
  const lenses = {
    plain: { deviceScaleFactor: 1 },
    forcedColours: { deviceScaleFactor: 1, forced: true },
    scale3x: { deviceScaleFactor: 3 },
    scale3xForced: { deviceScaleFactor: 3, forced: true },
  };
  const out = {};
  for (const [label, l] of Object.entries(lenses)) {
    const c = await browser.newContext({
      deviceScaleFactor: l.deviceScaleFactor,
      viewport: { width: 400, height: 120 },
    });
    const p = await c.newPage();
    await p.setContent(html);
    if (l.forced) await p.emulateMedia({ forcedColors: 'active' });
    const file = join(OUT, `ocr-${label}.png`);
    await p.locator('#faint').screenshot({ path: file });
    const t = performance.now();
    const text = execFileSync('tesseract', [file, '-', '--psm', '6'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString();
    out[label] = { wordsRight: score(text), ocrMs: Math.round(performance.now() - t) };
    await c.close();
  }
  results.Q1_ocr_lenses = out;
}

// ---------- Q2: breakpoints by binary search on width ----------
{
  const css = `nav a{display:inline} .burger{display:none} @media(max-width:599px){nav a{display:none}.burger{display:inline}}
  .side{display:block;float:left;width:180px} @media(max-width:899px){.side{display:none}}
  .grid{display:grid;grid-template-columns:1fr 1fr 1fr} @media(max-width:1199px){.grid{grid-template-columns:1fr 1fr}} @media(max-width:479px){.grid{grid-template-columns:1fr}}`;
  const html = `<!doctype html><style>${css}</style><nav><a>Home</a><a>Orders</a><span class="burger">Menu</span></nav><div class="side">Filters</div><div class="grid"><div>A</div><div>B</div><div>C</div><div>D</div></div>`;
  const truth = [480, 600, 900, 1200];
  const c = await browser.newContext({ viewport: { width: 1600, height: 600 }, javaScriptEnabled: false });
  const p = await c.newPage();
  await p.setContent(html);
  let renders = 0;
  const signature = async (w) => {
    renders++;
    await p.setViewportSize({ width: w, height: 600 });
    // which elements are shown, and how many grid columns: a layout signature that ignores sizes
    return p.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .map(
          (e) =>
            `${e.tagName}:${getComputedStyle(e).display}:${getComputedStyle(e).gridTemplateColumns.split(' ').length}`,
        )
        .join('|'),
    );
  };
  const found = [];
  const t = performance.now();
  const search = async (lo, hi, slo, shi) => {
    if (slo === shi) return;
    if (hi - lo <= 1) {
      found.push(hi);
      return;
    }
    const mid = Math.floor((lo + hi) / 2);
    const sm = await signature(mid);
    await search(lo, mid, slo, sm);
    await search(mid, hi, sm, shi);
  };
  // a coarse sweep first, so a change that reverts between two samples is not missed
  const steps = [320, 640, 960, 1280, 1600];
  const sigs = [];
  for (const w of steps) sigs.push(await signature(w));
  for (let i = 0; i < steps.length - 1; i++) await search(steps[i], steps[i + 1], sigs[i], sigs[i + 1]);
  results.Q2_breakpoints = {
    found,
    truth,
    layoutRenders: renders,
    ms: Math.round(performance.now() - t),
    naiveRenders: 1600 - 320,
  };
  await c.close();
}

// ---------- Q3: uniform grid against an adaptive quadtree, to find overlays ----------
{
  const c = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const p = await c.newPage();
  // three things the structure would miss without paint order: a small click-through badge, a glass panel, and a corner toast
  await p.setContent(`<body style="margin:0">
    <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:4px;padding:4px">${Array.from({ length: 96 }, (_, i) => `<button style="height:56px">B${i}</button>`).join('')}</div>
    <div id="glass" style="position:fixed;left:300px;top:200px;width:180px;height:110px;background:rgba(0,0,0,.05)"></div>
    <div id="badge" style="position:fixed;left:700px;top:90px;width:22px;height:22px;background:red;border-radius:50%"></div>
    <div id="toast" style="position:fixed;right:10px;bottom:10px;width:260px;height:48px;background:#333;color:#fff">Saved</div></body>`);
  const cdp = await c.newCDPSession(p);
  // predicted top node at a point: the deepest button under it, ignoring the fixed overlays (what a naive reading of boxes gives)
  const boxes = await p.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return [r.x, r.y, r.right, r.bottom, b.textContent];
    }),
  );
  const predict = (x, y) => boxes.find(([l, t, r, b]) => x >= l && x < r && y >= t && y < b)?.[4] ?? 'BG';
  let calls = 0;
  const actual = async (x, y) => {
    calls++;
    const { backendNodeId } = await cdp.send('DOM.getNodeForLocation', {
      x: Math.floor(x),
      y: Math.floor(y),
    });
    const { node } = await cdp.send('DOM.describeNode', { backendNodeId, depth: 1 });
    if (node.nodeName === 'BUTTON') return node.children?.[0]?.nodeValue ?? 'BUTTON';
    if (node.attributes?.includes('id')) return `#${node.attributes[node.attributes.indexOf('id') + 1]}`;
    return 'BG'; // page background or the grid's gaps
  };
  const overlays = new Set();
  // uniform grid at step s
  const uniform = async (s) => {
    calls = 0;
    overlays.clear();
    for (let y = s / 2; y < 768; y += s)
      for (let x = s / 2; x < 1024; x += s) {
        const a = await actual(x, y);
        if (a.startsWith('#')) overlays.add(a);
      }
    return { step: s, calls, found: [...overlays].sort() };
  };
  // quadtree: sample the four corners and the centre of a cell; refine where prediction and measurement disagree
  // or the corners disagree with each other, down to a minimum cell size
  const quad = async (min) => {
    calls = 0;
    overlays.clear();
    const cell = async (x, y, w, h) => {
      const pts = [
        [x + w / 2, y + h / 2],
        [x + 2, y + 2],
        [x + w - 2, y + 2],
        [x + 2, y + h - 2],
        [x + w - 2, y + h - 2],
      ];
      const got = [];
      let disagree = false;
      for (const [px, py] of pts) {
        const a = await actual(px, py);
        got.push(a);
        if (a.startsWith('#')) overlays.add(a);
        if (a !== predict(px, py)) disagree = true;
      }
      if (disagree && w > min) {
        const hw = w / 2,
          hh = h / 2;
        for (const [cx, cy] of [
          [x, y],
          [x + hw, y],
          [x, y + hh],
          [x + hw, y + hh],
        ])
          await cell(cx, cy, hw, hh);
      }
    };
    await cell(0, 0, 1024, 768);
    return { minCell: min, calls, found: [...overlays].sort() };
  };
  // guided: test the centre and four inset corners of every control (the things a step may act on)
  const guided = async () => {
    calls = 0;
    overlays.clear();
    const covered = new Set();
    for (const [l, t, r, b, name] of boxes)
      for (const [px, py] of [
        [(l + r) / 2, (t + b) / 2],
        [l + 3, t + 3],
        [r - 3, t + 3],
        [l + 3, b - 3],
        [r - 3, b - 3],
      ]) {
        if (px >= 1024 || py >= 768) continue;
        const a = await actual(px, py);
        if (a.startsWith('#')) {
          overlays.add(a);
          covered.add(name);
        }
      }
    return { calls, found: [...overlays].sort(), controlsPartlyCovered: covered.size };
  };
  results.Q3_overlay_search = {
    guidedByControls: await guided(),
    truth: ['#badge', '#glass', '#toast'],
    uniform64: await uniform(64),
    uniform32: await uniform(32),
    uniform16: await uniform(16),
    quadtree32: await quad(32),
    quadtree16: await quad(16),
  };
  await c.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 1));
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
