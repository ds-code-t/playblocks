// Research probe (Dan, voice, 2026-12-05 11:45): how much of the composite can be captured without
// running anything of ours in the page? It compares today's capture (a script in the page) with a
// capture made only from outside through DevTools (DOMSnapshot, DOM.getNodeForLocation, screenshots),
// rebuilt into canonical markup on our side. A detector page counts what the page can notice.
// Run: node scripts/nonintrusive-probe.ts [--big N]. Writes nothing; prints a JSON report.
import { type CDPSession, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../src/config/index.ts';
import { BrowserDriver } from '../src/driver-browser/index.ts';
import { type SNode, Snapshot } from '../src/snapshot/index.ts';

/** Installed before the page's own code: counts every call a capture script would make. */
const DETECTOR = `(() => {
  const seen = { calls: {}, mutations: 0, globals: [], events: {} };
  window.__seen = seen;
  const wrap = (obj, name, label) => {
    const f = obj[name];
    if (typeof f !== 'function') return;
    obj[name] = function (...a) { seen.calls[label] = (seen.calls[label] || 0) + 1; return f.apply(this, a); };
  };
  wrap(Element.prototype, 'getBoundingClientRect', 'getBoundingClientRect');
  wrap(Element.prototype, 'getClientRects', 'getClientRects');
  wrap(Element.prototype, 'checkVisibility', 'checkVisibility');
  wrap(Element.prototype, 'matches', 'matches');
  wrap(Element.prototype, 'closest', 'closest');
  wrap(Document.prototype, 'elementFromPoint', 'elementFromPoint');
  wrap(Document.prototype, 'elementsFromPoint', 'elementsFromPoint');
  wrap(Document.prototype, 'querySelectorAll', 'querySelectorAll');
  wrap(window, 'getComputedStyle', 'getComputedStyle');
  wrap(Node.prototype, 'cloneNode', 'cloneNode');
  const before = new Set(Object.getOwnPropertyNames(window).concat(Object.getOwnPropertySymbols(window).map(String)));
  seen.newGlobals = () => Object.getOwnPropertyNames(window).concat(Object.getOwnPropertySymbols(window).map(String)).filter((k) => !before.has(k) && k !== '__seen');
  for (const t of ['focus', 'blur', 'scroll', 'mouseover', 'mousemove', 'pointermove', 'resize', 'visibilitychange'])
    addEventListener(t, () => { seen.events[t] = (seen.events[t] || 0) + 1; }, true);
  new MutationObserver((l) => { seen.mutations += l.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
})();`;

const PAGE = (big: number) => `<!doctype html><html><head><title>Probe</title>
<style>.gone{display:none}.inv{visibility:hidden}.band{position:fixed;left:0;top:0;width:100%;height:60px;background:#fff;z-index:5}
#sc{height:80px;overflow:auto;border:1px solid}</style></head><body>
<div class="band"><button>Band button</button></div>
<button id="under">Under the band</button>
<h1 style="margin-top:80px">Shop</h1>
<label>Name <input id="name"></label>
<label>Password <input type="password" id="pw"></label>
<label><input type="checkbox" id="agree"> I agree</label>
<select id="colour"><option>Red</option><option>Green</option></select>
<button class="gone">Gone</button><button class="inv">Invisible</button>
<button aria-label="Settings"><i class="icon"></i></button>
<details><summary>More</summary><button>Inside details</button></details>
<div id="sc"><p>one</p><p>two</p><p>three</p><p>four</p><button>Deep in scroller</button></div>
<div id="openhost"></div><div id="closedhost"></div>
<canvas id="cv" width="300" height="40"></canvas>
<iframe id="fr" srcdoc="<button>Framed</button>" style="width:200px;height:60px"></iframe>
<div popover id="pop">Popover text</div>
<table>${Array.from({ length: big }, (_, i) => `<tr><td>Row ${i}</td><td><button>Edit ${i}</button></td></tr>`).join('')}</table>
<div style="height:1500px"></div><button>Far below</button>
<script>
  document.getElementById('openhost').attachShadow({ mode: 'open' }).innerHTML = '<button>Open shadow</button>';
  document.getElementById('closedhost').attachShadow({ mode: 'closed' }).innerHTML = '<button>Closed shadow</button>';
  document.getElementById('cv').getContext('2d').fillText('Painted words', 10, 20);
  document.getElementById('pop').showPopover();
</script></body></html>`;

// ---------- the DevTools-only capture ----------

const STYLES = [
  'display',
  'visibility',
  'opacity',
  'overflow-x',
  'overflow-y',
  'pointer-events',
  'color',
  'background-color',
];
const VOID = new Set([
  'input',
  'img',
  'br',
  'hr',
  'meta',
  'link',
  'area',
  'base',
  'col',
  'embed',
  'source',
  'track',
  'wbr',
]);
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'META', 'LINK', 'TITLE']);
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Snap {
  documents: {
    nodes: {
      parentIndex: number[];
      nodeType: number[];
      nodeName: number[];
      nodeValue: number[];
      backendNodeId: number[];
      attributes: number[][];
      shadowRootType?: { index: number[]; value: number[] };
      contentDocumentIndex?: { index: number[]; value: number[] };
      inputValue?: { index: number[]; value: number[] };
      inputChecked?: { index: number[] };
      optionSelected?: { index: number[] };
    };
    layout: {
      nodeIndex: number[];
      bounds: number[][];
      styles: number[][];
      paintOrders?: number[];
      scrollRects?: number[][];
      clientRects?: number[][];
    };
    scrollOffsetX?: number;
    scrollOffsetY?: number;
    contentWidth?: number;
    contentHeight?: number;
  }[];
  strings: string[];
}

async function devtoolsCapture(page: Page, cdp: CDPSession) {
  const t0 = performance.now();
  const snap = (await cdp.send('DOMSnapshot.captureSnapshot', {
    computedStyles: STYLES,
    includePaintOrder: true,
    includeDOMRects: true,
  })) as unknown as Snap;
  const tSnap = performance.now() - t0;
  const vp = page.viewportSize() ?? { width: 1280, height: 720 };
  const S = snap.strings;
  let ref = 0;
  const byBackend = new Map<number, string>();
  const boxes = new Map<string, number[]>();
  const actable: { ref: string; backend: number; box: number[] }[] = [];

  const docMarkup = (di: number, ox: number, oy: number): string => {
    const d = snap.documents[di];
    const n = d.nodes;
    const kids = new Map<number, number[]>();
    n.parentIndex.forEach((p, i) => {
      if (p >= 0) (kids.get(p) ?? kids.set(p, []).get(p)!).push(i);
    });
    const layout = new Map<number, { b: number[]; st: number[]; scroll?: number[]; client?: number[] }>();
    d.layout.nodeIndex.forEach((ni, k) => {
      layout.set(ni, {
        b: d.layout.bounds[k],
        st: d.layout.styles[k],
        scroll: d.layout.scrollRects?.[k],
        client: d.layout.clientRects?.[k],
      });
    });
    const sparse = (s?: { index: number[]; value: number[] }) => {
      const m = new Map<number, number>();
      s?.index.forEach((ix, k) => {
        m.set(ix, s.value[k]);
      });
      return m;
    };
    const shadow = sparse(n.shadowRootType);
    const content = sparse(n.contentDocumentIndex);
    const value = sparse(n.inputValue);
    const checked = new Set(n.inputChecked?.index ?? []);
    const selected = new Set(n.optionSelected?.index ?? []);
    const sx = d.scrollOffsetX ?? 0;
    const sy = d.scrollOffsetY ?? 0;
    const walk = (i: number, hidden: boolean): string => {
      const type = n.nodeType[i];
      // Text is kept even where it is not shown, as today's capture keeps it (names of options).
      if (type === 3) return esc(S[n.nodeValue[i]] ?? '');
      // A shadow root (open or closed alike): its content goes into the host, as today's capture does.
      if (type === 11) return (kids.get(i) ?? []).map((k) => walk(k, hidden)).join('');
      if (type === 9) return (kids.get(i) ?? []).map((k) => walk(k, hidden)).join('');
      if (type !== 1) return '';
      const name = S[n.nodeName[i]];
      // Pseudo-elements (::marker, ::before, ::backdrop) are boxes, not elements.
      if (SKIP.has(name) || name.startsWith('::')) return '';
      const tag = name.toLowerCase();
      const r = `n${ref++}`;
      byBackend.set(n.backendNodeId[i], r);
      const attrs = n.attributes[i];
      const parts = [`<${tag} data-pb-id="${r}"`];
      let type2 = '';
      for (let k = 0; k < attrs.length; k += 2) {
        const an = S[attrs[k]] ?? '';
        const av = S[attrs[k + 1]] ?? '';
        if (an === 'type') type2 = av;
        if (/^(on|style$|srcdoc$)/.test(an)) continue;
        parts.push(` ${an}="${esc(av)}"`);
      }
      if (value.has(i))
        parts.push(` value="${esc(type2 === 'password' ? '******' : (S[value.get(i)!] ?? ''))}"`);
      if (checked.has(i)) parts.push(' checked');
      if (selected.has(i)) parts.push(' selected');
      const l = layout.get(i);
      let hide = hidden;
      if (!l) {
        if (!hidden) parts.push(' data-pb-display="none"');
        hide = true;
      } else {
        const st = Object.fromEntries(STYLES.map((s, k) => [s, S[l.st[k]]]));
        if (st.visibility === 'hidden' || st.visibility === 'collapse' || Number(st.opacity) === 0)
          parts.push(' data-pb-hidden="1"');
        if (!hidden && (l.b[2] > 0 || l.b[3] > 0)) {
          const b = [l.b[0] - sx + ox, l.b[1] - sy + oy, l.b[2], l.b[3]].map((v) => Math.round(v * 10) / 10);
          parts.push(` data-pb-box="${b.join(',')}"`);
          boxes.set(r, b);
          if (/^(button|a|input|select|textarea|summary)$/.test(tag))
            actable.push({ ref: r, backend: n.backendNodeId[i], box: b });
        }
        const ov = st['overflow-y'] !== 'visible' ? st['overflow-y'] : st['overflow-x'];
        if (ov && ov !== 'visible' && tag !== 'html' && tag !== 'body') {
          parts.push(` data-pb-ov="${ov}"`);
          // Scroll position and size of a scroll container, from its scroll and client rects.
          const sc = l.scroll;
          const cl = l.client;
          if (sc?.length === 4 && cl?.length === 4)
            parts.push(` data-pb-scroll="${sc[0]},${sc[1]},${sc[2]},${sc[3]},${cl[2]},${cl[3]}"`);
        }
      }
      void shadow;
      let inner = (kids.get(i) ?? []).map((k) => walk(k, hide)).join('');
      if (content.has(i) && l) inner += docMarkup(content.get(i)!, l.b[0] - sx + ox, l.b[1] - sy + oy);
      if (VOID.has(tag)) return `${parts.join('')}>`;
      return `${parts.join('')}>${inner}</${tag}>`;
    };
    return walk(0, false);
  };
  const d0 = snap.documents[0];
  const html = docMarkup(0, 0, 0).replace(
    /^<html data-pb-id="n0"/,
    `<html data-pb-id="n0" data-pb-page-scroll="${d0.scrollOffsetX ?? 0},${d0.scrollOffsetY ?? 0},${d0.contentWidth ?? vp.width},${d0.contentHeight ?? vp.height},${vp.width},${vp.height}"`,
  );
  const tMarkup = performance.now() - t0 - tSnap;
  // Hit tests from outside: Chrome says what is on top at each control's middle.
  const t1 = performance.now();
  let tested = 0;
  const covers = new Map<string, string>();
  for (const a of actable) {
    const [x, y, w, h] = a.box;
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (cx < 0 || cy < 0 || cx >= vp.width || cy >= vp.height || tested >= 500) continue;
    tested++;
    try {
      const r = (await cdp.send('DOM.getNodeForLocation', {
        x: Math.round(cx),
        y: Math.round(cy),
        includeUserAgentShadowDOM: false,
        ignorePointerEventsNone: true,
      })) as { backendNodeId: number };
      const hit = byBackend.get(r.backendNodeId);
      if (hit && hit !== a.ref) covers.set(a.ref, hit);
    } catch {}
  }
  const tHits = performance.now() - t1;
  return { html, covers, tSnap, tMarkup, tHits, nodes: ref, tested };
}

/** Elements by a path that both captures share: tag and position among element siblings. */
function paths(snap: Snapshot): Map<string, SNode> {
  const out = new Map<string, SNode>();
  const walk = (el: Element, p: string) => {
    const counts = new Map<string, number>();
    for (const c of Array.from(el.children)) {
      const t = c.tagName.toLowerCase();
      const k = (counts.get(t) ?? 0) + 1;
      counts.set(t, k);
      const cp = `${p}/${t}[${k}]`;
      const n = snap.byRef.get(c.getAttribute('data-pb-id') ?? '');
      if (n) out.set(cp, n);
      walk(c, cp);
    }
  };
  walk(snap.doc.documentElement, '');
  return out;
}

async function main() {
  const big = Number(process.argv[process.argv.indexOf('--big') + 1]) || 200;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.addInitScript(DETECTOR);
  const open = async () => {
    const page = await ctx.newPage();
    await page.setContent(PAGE(big));
    await page.fill('#name', 'Ada');
    await page.fill('#pw', 'secret');
    await page.check('#agree');
    await page.selectOption('#colour', 'Green');
    await page.evaluate(() => {
      const s = (window as any).__seen;
      s.calls = {};
      s.mutations = 0;
      s.events = {};
    });
    return page;
  };
  const seen = (page: Page) =>
    page.evaluate(() => {
      const s = (window as any).__seen;
      return { calls: s.calls, mutations: s.mutations, events: s.events, newGlobals: s.newGlobals() };
    });
  // DevTools first, on a page of its own, so nothing of today's capture is left on it.
  const page1 = await open();
  const g0 = await seen(page1);
  const cdp = await page1.context().newCDPSession(page1);
  const dt = await devtoolsCapture(page1, cdp);
  const dtSeen = await seen(page1);
  // A picture of the canvas, from outside too: the pixels are there; the words need OCR.
  const cv = await page1.locator('#cv').boundingBox();
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: cv!.x, y: cv!.y, width: cv!.width, height: cv!.height, scale: 1 },
  });
  const afterShot = await seen(page1);
  await cdp.detach();
  const page = await open();
  const t0 = performance.now();
  const today = await new BrowserDriver(page).snapshot();
  const todayMs = performance.now() - t0;
  const todaySeen = await seen(page);

  // Both rebuilt into the composite: compare what a step would see.
  const a = new Snapshot(today);
  let html = dt.html;
  for (const [r, c] of dt.covers)
    html = html.replace(`data-pb-id="${r}"`, `data-pb-id="${r}" data-pb-hit="0" data-pb-cover="${c}"`);
  const b = new Snapshot({ v: 1, kind: 'browser', viewport: { width: 1000, height: 700 }, html });
  const pa = paths(a);
  const pb = paths(b);
  let both = 0;
  const diff: Record<string, number> = { role: 0, name: 0, level: 0 };
  const examples: string[] = [];
  for (const [p, x] of pa) {
    const y = pb.get(p);
    if (!y) continue;
    both++;
    for (const k of ['role', 'name', 'level'] as const)
      if (x[k] !== y[k]) {
        diff[k]++;
        if (examples.length < 12)
          examples.push(`${p}: ${k} today=${JSON.stringify(x[k])} devtools=${JSON.stringify(y[k])}`);
      }
  }
  const find = (s: Snapshot, name: string) =>
    s.nodes
      .filter((n) => n.name === name || n.text === name)
      .map((n) => `${n.role}/${n.level}`)
      .join(' ') || 'none';
  const probes = [
    'Under the band',
    'Open shadow',
    'Closed shadow',
    'Framed',
    'Painted words',
    'Popover text',
    'Deep in scroller',
    'Far below',
    'Settings',
    'Inside details',
    'Gone',
  ];
  console.log(
    JSON.stringify(
      {
        page: { rows: big, nodesToday: a.nodes.length, nodesDevtools: b.nodes.length },
        timeMs: {
          today: Math.round(todayMs),
          devtoolsSnapshot: Math.round(dt.tSnap),
          devtoolsMarkup: Math.round(dt.tMarkup),
          devtoolsHitTests: Math.round(dt.tHits),
          hitTests: dt.tested,
        },
        pageNoticed: { before: g0, today: todaySeen, devtools: dtSeen, canvasScreenshot: afterShot },
        compared: { elementsInBoth: both, differences: diff, examples },
        found: Object.fromEntries(probes.map((p) => [p, { today: find(a, p), devtools: find(b, p) }])),
        typed: {
          today: a.nodes.find((n) => n.el.getAttribute('id') === 'name')?.value,
          devtools: b.nodes.find((n) => n.el.getAttribute('id') === 'name')?.value,
          passwordDevtools: b.nodes.find((n) => n.el.getAttribute('id') === 'pw')?.value,
          checkedDevtools: b.nodes.find((n) => n.el.getAttribute('id') === 'agree')?.states,
        },
        canvasPictureBytes: Buffer.from(shot.data, 'base64').length,
      },
      null,
      1,
    ),
  );
  await browser.close();
}

await main();
