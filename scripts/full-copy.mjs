// Research probe (not product code).
// A complete offline copy of a live page, built only from outside (DevTools), with:
//   - every closed and open shadow root, written as open declarative shadow DOM;
//   - every frame, same-origin and cross-origin, written in as srcdoc, recursively;
//   - typed values, ticks and selections; canvases as pictures; scroll positions restored;
//   - scripts removed.
// Then every element marked with data-truth gets a human level, two ways:
//   live:  from outside only (DOMSnapshot boxes and styles, ancestor clips, DevTools hit tests);
//   copy:  measured freely inside the copy (everything is open and same-origin there).
// Levels: visible, covered, scroll (reachable by scrolling the page or a box), hidden.
// Run: node scripts/full-copy.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { shot } from '../src/driver-browser/index.ts';

const OUT = join(tmpdir(), 'pb-full-copy');
// ROWS adds a big table below the canvas; BUDGET=1 builds the copy with a cut walk, plain markup for
// containers with more than CUT children, and typed values from the accessibility tree (no DOMSnapshot).
const ROWS = Number(process.env.ROWS ?? 0);
const BUDGET = process.env.BUDGET === '1';
const CUT = 500;
const VALUES = process.env.VALUES ?? 'ax'; // 'ax' (outside) or 'iso' (Playwright's utility world)
mkdirSync(OUT, { recursive: true });

const FRAME_BODY = (
  label,
) => `<!doctype html><html><head><style>body{margin:0;font:13px sans-serif}button{display:block;margin:4px}</style></head><body>
<button data-truth="visible">${label} top</button>
<input data-truth="visible" id="fin" value="">
<div style="height:600px"></div>
<button data-truth="scroll">${label} below the frame fold</button>
<div id="fhost"></div>
<script>const r=document.getElementById('fhost').attachShadow({mode:'closed'});r.innerHTML='<button data-truth="scroll">${label} shadow below fold</button>';</script>
</body></html>`;

const MAIN = (crossUrl) => `<!doctype html><html><head><style>
body{margin:0;font:14px sans-serif} button{margin:4px}
.box{height:70px;overflow:auto;border:1px solid #888;width:260px}
.cover{position:absolute;left:0;top:0;width:200px;height:34px;background:#fff}
iframe{width:300px;height:130px;border:1px solid #444;display:block;margin:6px 0}
</style></head><body>
<button data-truth="visible">Main visible</button>
<input data-truth="visible" id="name">
<div style="position:relative"><button data-truth="covered">Main covered</button><div class="cover"></div></div>
<button data-truth="hidden" style="display:none">Main display none</button>
<button data-truth="hidden" style="visibility:hidden">Main visibility hidden</button>
<div class="box"><button data-truth="visible">Box top</button><p>one</p><p>two</p><p>three</p><p>four</p><p>five</p><button data-truth="scroll">Box bottom</button></div>
<div id="host"></div>
<iframe id="same" srcdoc="${FRAME_BODY('Same-origin frame').replace(/"/g, '&quot;')}"></iframe>
<iframe id="cross" src="${crossUrl}"></iframe>
<canvas id="cv" width="200" height="30"></canvas>
${ROWS ? `<table id="big"><tbody>${Array.from({ length: ROWS }, (_, i) => `<tr><td>Row ${i}</td><td><input value="r${i}"></td></tr>`).join('')}</tbody></table>` : ''}
<div style="height:900px"></div>
<button data-truth="scroll">Main below the fold</button>
<script>
const r=document.getElementById('host').attachShadow({mode:'closed'});
r.innerHTML='<style>.sbox{height:50px;overflow:auto;width:220px;border:1px dashed #999}</style><button data-truth="visible">Shadow visible</button><div class="sbox"><p>a</p><p>b</p><button data-truth="scroll">Shadow box bottom</button></div><button data-truth="hidden" hidden>Shadow hidden</button>';
document.getElementById('cv').getContext('2d').fillText('Canvas words 77',5,20);
</script></body></html>`;

const serve = (body) =>
  new Promise((ok) => {
    const s = createServer((_q, r) => {
      r.writeHead(200, { 'content-type': 'text/html' });
      r.end(typeof body === 'function' ? body() : body);
    });
    s.listen(0, '127.0.0.1', () => ok({ s, port: s.address().port }));
  });
const cross = await serve(FRAME_BODY('Cross-origin frame'));
const crossUrl = `http://localhost:${cross.port}/`; // a different origin from 127.0.0.1
const main = await serve(() => MAIN(crossUrl));
const URL_ = `http://127.0.0.1:${main.port}/`;

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
const page = await ctx.newPage();
await page.goto(URL_);
await page.waitForTimeout(300);
// The test's own actions on the live page: type, and scroll the page a little.
await page.fill('#name', 'Ada typed');
await page.frameLocator('#cross').locator('#fin').fill('typed in cross frame');
// scroll one box in the cross-origin frame, so restoring scroll positions is tested
await page
  .frameLocator('#cross')
  .locator('body')
  .evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(200);
writeFileSync(join(OUT, 'live.png'), await shot(page));

// ---------------- from outside: sessions for the main target and each out-of-process frame ----------------
const t0 = performance.now();
const mainCdp = await ctx.newCDPSession(page);
const sessions = new Map(); // frameId -> cdp session for out-of-process frames
for (const f of page.frames()) {
  if (f === page.mainFrame()) continue;
  try {
    const s = await ctx.newCDPSession(f);
    const { frameTree } = await s.send('Page.getFrameTree');
    sessions.set(frameTree.frame.id, s);
  } catch {
    /* same-process frame: no own session */
  }
}
const STY = ['display', 'visibility', 'overflow-x', 'overflow-y'];
const snapOf = async (cdp) => {
  const s = await cdp.send('DOMSnapshot.captureSnapshot', {
    computedStyles: STY,
    includeDOMRects: true,
    includePaintOrder: true,
  });
  // per backendNodeId: layout bounds, styles, values, scroll offsets
  const by = new Map();
  for (const d of s.documents) {
    const L = new Map(d.layout.nodeIndex.map((ni, k) => [ni, k]));
    const val = new Map(
      (d.nodes.inputValue?.index ?? []).map((ni, k) => [ni, s.strings[d.nodes.inputValue.value[k]]]),
    );
    const chk = new Set(d.nodes.inputChecked?.index ?? []);
    const sel = new Set(d.nodes.optionSelected?.index ?? []);
    d.nodes.backendNodeId.forEach((b, ni) => {
      const k = L.get(ni);
      const scroll = k === undefined ? null : d.layout.scrollRects?.[k];
      by.set(b, {
        box: k === undefined ? null : d.layout.bounds[k],
        styles:
          k === undefined
            ? null
            : Object.fromEntries(STY.map((p, j) => [p, s.strings[d.layout.styles[k][j]]])),
        value: val.get(ni),
        checked: chk.has(ni),
        selected: sel.has(ni),
        scroll: scroll ? [scroll[0], scroll[1]] : null,
        docScroll: [d.scrollOffsetX ?? 0, d.scrollOffsetY ?? 0],
        paint: k === undefined ? -1 : (d.layout.paintOrders?.[k] ?? -1),
      });
    });
  }
  return by;
};
const mainSnap = BUDGET ? new Map() : await snapOf(mainCdp);
const frameSnaps = new Map();
for (const [fid, s] of sessions) frameSnaps.set(fid, BUDGET ? new Map() : await snapOf(s));

// Serialize a DevTools node tree to markup. Closed and open shadow roots become open declarative
// shadow DOM; frames become srcdoc, recursively; scripts go; values are written in.
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const VOID = new Set([
  'input',
  'br',
  'img',
  'meta',
  'link',
  'hr',
  'area',
  'base',
  'col',
  'embed',
  'source',
  'track',
  'wbr',
]);
const canvases = []; // [marker, cdp session, backendNodeId]
let marker = 0;

// Budget mode: build the node tree one level at a time; a node with more than CUT children is not
// expanded but marked, and copied later as plain markup. Form values come from the accessibility tree.
const axMs = [];
const isoWorlds = new Map();
async function cutTree(cdp, snap) {
  const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  const expand = async (n) => {
    if (VALUES === 'iso' && n.nodeType === 1 && ['input', 'textarea', 'select'].includes(n.localName)) {
      // an isolated world in the session's top frame: page scripts cannot see it
      if (!isoWorlds.has(cdp)) {
        const { frameTree } = await cdp.send('Page.getFrameTree');
        isoWorlds.set(
          cdp,
          (await cdp.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'pb-copy' }))
            .executionContextId,
        );
      }
      const tIso = performance.now();
      const obj = await cdp
        .send('DOM.resolveNode', { backendNodeId: n.backendNodeId, executionContextId: isoWorlds.get(cdp) })
        .catch(() => null);
      if (obj) {
        const r = await cdp.send('Runtime.callFunctionOn', {
          objectId: obj.object.objectId,
          functionDeclaration: 'function(){return [this.value, !!this.checked]}',
          returnByValue: true,
        });
        snap.set(n.backendNodeId, { value: r.result.value[0], checked: r.result.value[1] });
        axMs.push(Math.round(performance.now() - tIso));
      } else axMs.push('iso failed');
    }
    if (VALUES === 'ax' && n.nodeType === 1 && ['input', 'textarea', 'select'].includes(n.localName)) {
      const tAx = performance.now();
      const ax = await cdp
        .send('Accessibility.getPartialAXTree', { backendNodeId: n.backendNodeId, fetchRelatives: false })
        .catch(() => null);
      const a = ax?.nodes?.[0];
      const checked = a?.properties?.find((p) => p.name === 'checked')?.value?.value;
      snap.set(n.backendNodeId, { value: a?.value?.value, checked: checked === 'true' || checked === true });
      axMs.push(Math.round(performance.now() - tAx));
    }
    if (n.childNodeCount > CUT) {
      n.cut = true;
      return;
    }
    if (n.childNodeCount && !n.children) {
      const got = await cdp.send('DOM.describeNode', {
        backendNodeId: n.backendNodeId,
        depth: 1,
        pierce: true,
      });
      n.children = got.node.children ?? [];
      if (got.node.shadowRoots) n.shadowRoots = got.node.shadowRoots;
      if (got.node.contentDocument) n.contentDocument = got.node.contentDocument;
    }
    for (const k of [
      ...(n.children ?? []),
      ...(n.shadowRoots ?? []),
      ...(n.contentDocument ? [n.contentDocument] : []),
    ]) {
      if (
        !k.children &&
        k.childNodeCount <= CUT &&
        (k.childNodeCount || k.nodeType === 9 || k.nodeType === 11)
      ) {
        const got = await cdp
          .send('DOM.describeNode', { backendNodeId: k.backendNodeId, depth: 1, pierce: true })
          .catch(() => null);
        if (got) {
          k.children = got.node.children ?? [];
          if (got.node.shadowRoots) k.shadowRoots = got.node.shadowRoots;
          if (got.node.contentDocument) k.contentDocument = got.node.contentDocument;
        }
      }
      await expand(k);
    }
  };
  await expand(root);
  return root;
}
async function serialize(node, snap, cdp) {
  if (node.nodeType === 3) return esc(node.nodeValue);
  if (node.nodeType === 8) return '';
  if (node.nodeType === 9)
    return `<!doctype html>${(await Promise.all((node.children ?? []).map((c) => serialize(c, snap, cdp)))).join('')}`;
  if (node.nodeType === 11)
    return (await Promise.all((node.children ?? []).map((c) => serialize(c, snap, cdp)))).join('');
  if (node.nodeType !== 1) return '';
  const tag = node.localName;
  if (tag === 'script') return '';
  if (node.cut)
    return (await cdp.send('DOM.getOuterHTML', { backendNodeId: node.backendNodeId })).outerHTML
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/^<(\w+)/, '<$1 data-pb-copied="plain"');
  const info = snap.get(node.backendNodeId) ?? {};
  const a = {};
  for (let i = 0; i < (node.attributes ?? []).length; i += 2) a[node.attributes[i]] = node.attributes[i + 1];
  if (tag === 'input' && info.value !== undefined) a.value = info.value;
  if (tag === 'input' && info.checked) a.checked = '';
  if (tag === 'option' && info.selected) a.selected = '';
  if (info.scroll && (info.scroll[0] || info.scroll[1]))
    a['data-pb-scroll'] = `${info.scroll[0]},${info.scroll[1]}`;
  let inner = '';
  if (tag === 'iframe') {
    let doc = node.contentDocument;
    let s2 = snap;
    let c2 = cdp;
    if (!doc && node.frameId && sessions.has(node.frameId)) {
      c2 = sessions.get(node.frameId);
      s2 = frameSnaps.get(node.frameId);
      doc = BUDGET
        ? await cutTree(c2, s2)
        : (await c2.send('DOM.getDocument', { depth: -1, pierce: true })).root;
    }
    if (doc) {
      a.srcdoc = await serialize(doc, s2, c2);
      const top =
        s2.get(doc.backendNodeId)?.docScroll ??
        (doc.children?.[0] ? s2.get(doc.children[0].backendNodeId)?.docScroll : null);
      if (top) a['data-pb-doc-scroll'] = top.join(',');
    }
    delete a.src;
  }
  if (tag === 'canvas') {
    a['data-pb-canvas'] = String(++marker);
    canvases.push([marker, cdp, node.backendNodeId]);
  }
  for (const sr of node.shadowRoots ?? [])
    inner += `<template shadowrootmode="open" data-pb-was="${sr.shadowRootType}">${await serialize(sr, snap, cdp)}</template>`;
  if (tag === 'template' && node.templateContent) inner += await serialize(node.templateContent, snap, cdp);
  for (const c of node.children ?? []) inner += await serialize(c, snap, cdp);
  const open = `<${tag}${Object.entries(a)
    .map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${attr(v)}"`))
    .join('')}>`;
  return VOID.has(tag) ? open : `${open}${inner}</${tag}>`;
}
const tTree = performance.now();
const rootDoc = BUDGET
  ? await cutTree(mainCdp, mainSnap)
  : (await mainCdp.send('DOM.getDocument', { depth: -1, pierce: true })).root;
const treeMs = Math.round(performance.now() - tTree);
const tSer = performance.now();
let copyHtml = await serialize(rootDoc, mainSnap, mainCdp);
const serializeMs = Math.round(performance.now() - tSer);
// canvases: a picture of each, from outside
for (const [m, cdp, backendNodeId] of canvases) {
  try {
    const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId });
    const [x, y] = model.content;
    const { data } = await mainCdp.send('Page.captureScreenshot', {
      clip: { x, y, width: model.width, height: model.height, scale: 1 },
      captureBeyondViewport: false,
    });
    copyHtml = copyHtml.replace(
      new RegExp(`<canvas([^>]*)data-pb-canvas="${m}"([^>]*)></canvas>`),
      `<img$1$2 data-pb-was="canvas" src="data:image/png;base64,${data}">`,
    );
  } catch {
    /* off screen or in a frame: left as an empty canvas */
  }
}
const docScroll = BUDGET
  ? await mainCdp
      .send('Page.getLayoutMetrics')
      .then((m) => [m.cssVisualViewport.pageX, m.cssVisualViewport.pageY])
  : (mainSnap.get(rootDoc.backendNodeId)?.docScroll ?? [0, 0]);
const buildMs = Math.round(performance.now() - t0);
writeFileSync(join(OUT, 'copy.html'), copyHtml);

// ---------------- levels from outside, on the live page ----------------
async function liveLevels() {
  const out = [];
  // walk the pierced tree, carrying ancestor clips and the frame offset
  const walk = async (node, ctxw) => {
    if (node.nodeType === 1) {
      const info = ctxw.snap.get(node.backendNodeId);
      const a = {};
      for (let i = 0; i < (node.attributes ?? []).length; i += 2)
        a[node.attributes[i]] = node.attributes[i + 1];
      let clips = ctxw.clips;
      if (
        info?.box &&
        info.styles &&
        (info.styles['overflow-x'] !== 'visible' || info.styles['overflow-y'] !== 'visible')
      ) {
        const [x, y, w, h] = info.box;
        clips = [...clips, [x - ctxw.scroll[0] + ctxw.off[0], y - ctxw.scroll[1] + ctxw.off[1], w, h]];
      }
      if (a['data-truth']) {
        const label =
          [...(node.children ?? [])]
            .map((c) => c.nodeValue ?? '')
            .join('')
            .trim() ||
          a.id ||
          node.localName;
        let level = 'hidden';
        if (info?.box && info.box[2] > 0 && info.box[3] > 0 && info.styles?.visibility === 'visible') {
          const [x, y, w, h] = info.box;
          let r = [
            x - ctxw.scroll[0] + ctxw.off[0],
            y - ctxw.scroll[1] + ctxw.off[1],
            x - ctxw.scroll[0] + ctxw.off[0] + w,
            y - ctxw.scroll[1] + ctxw.off[1] + h,
          ];
          for (const [cx, cy, cw, ch] of [...ctxw.clips, [0, 0, 900, 600]])
            r = [Math.max(r[0], cx), Math.max(r[1], cy), Math.min(r[2], cx + cw), Math.min(r[3], cy + ch)];
          if (r[2] - r[0] > 1 && r[3] - r[1] > 1) {
            // hit test at the centre of the part that shows, in the session that owns the node
            const lx = Math.floor((r[0] + r[2]) / 2 - ctxw.off[0] + (ctxw.oopif ? 0 : 0));
            const ly = Math.floor((r[1] + r[3]) / 2 - ctxw.off[1]);
            const at = ctxw.oopif ? [lx, ly] : [Math.floor((r[0] + r[2]) / 2), Math.floor((r[1] + r[3]) / 2)];
            const hit = await ctxw.cdp
              .send('DOM.getNodeForLocation', { x: at[0], y: at[1] })
              .catch(() => null);
            const own = (b) =>
              b === node.backendNodeId || (node.children ?? []).some((c) => c.backendNodeId === b);
            let mine = hit && own(hit.backendNodeId);
            if (hit && !mine && ctxw.frameDoc && hit.backendNodeId === ctxw.frameRootEl) {
              // DevTools' hit test stops at a same-process child frame's root: decide inside the frame by paint order
              const px = (r[0] + r[2]) / 2 - ctxw.off[0] + ctxw.scroll[0];
              const py = (r[1] + r[3]) / 2 - ctxw.off[1] + ctxw.scroll[1];
              let top = null;
              for (const b of ctxw.frameDoc) {
                const i = ctxw.snap.get(b);
                if (!i?.box || i.styles?.visibility !== 'visible') continue;
                const [bx, by, bw, bh] = i.box;
                if (px >= bx && px < bx + bw && py >= by && py < by + bh && (!top || i.paint >= top.paint))
                  top = { b, paint: i.paint };
              }
              mine = top && own(top.b);
              ctxw.fallbacks.n++;
            }
            level = mine ? 'visible' : 'covered';
          } else level = 'scroll';
        }
        out.push({ label, truth: a['data-truth'], level });
      }
      if (node.localName === 'iframe') {
        const fb = info?.box;
        const off = fb
          ? [fb[0] - ctxw.scroll[0] + ctxw.off[0] + 1, fb[1] - ctxw.scroll[1] + ctxw.off[1] + 1]
          : ctxw.off;
        const fclip = fb ? [...clips, [off[0], off[1], fb[2] - 2, fb[3] - 2]] : clips;
        if (node.contentDocument) {
          const ds = ctxw.snap.get(node.contentDocument.backendNodeId)?.docScroll ?? [0, 0];
          const ids = [];
          const collect = (n) => {
            if (n.nodeType === 1) ids.push(n.backendNodeId);
            for (const k of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) collect(k);
          };
          collect(node.contentDocument);
          const rootEl = node.contentDocument.children?.find((c) => c.nodeType === 1)?.backendNodeId;
          await walk(node.contentDocument, {
            ...ctxw,
            clips: fclip,
            off,
            scroll: ds,
            frameDoc: ids,
            frameRootEl: rootEl,
          });
        } else if (node.frameId && sessions.has(node.frameId)) {
          const c2 = sessions.get(node.frameId);
          const d = (await c2.send('DOM.getDocument', { depth: -1, pierce: true })).root;
          const s2 = frameSnaps.get(node.frameId);
          const ds = s2.get(d.backendNodeId)?.docScroll ?? [0, 0];
          await walk(d, {
            ...ctxw,
            snap: s2,
            cdp: c2,
            clips: fclip,
            off,
            scroll: ds,
            oopif: true,
            frameDoc: null,
          });
        }
        return;
      }
      for (const sr of node.shadowRoots ?? []) await walk(sr, { ...ctxw, clips });
      for (const c of node.children ?? []) await walk(c, { ...ctxw, clips });
      return;
    }
    for (const c of node.children ?? []) await walk(c, ctxw);
  };
  const fallbacks = { n: 0 };
  await walk(rootDoc, {
    snap: mainSnap,
    cdp: mainCdp,
    clips: [],
    off: [0, 0],
    scroll: docScroll,
    oopif: false,
    fallbacks,
  });
  out.fallbacks = fallbacks.n;
  return out;
}
const t1 = performance.now();
const live = BUDGET ? Object.assign([], { fallbacks: 0, skipped: true }) : await liveLevels();
const liveMs = Math.round(performance.now() - t1);

// ---------------- the copy: open it, restore scroll, measure freely ----------------
const cctx = await browser.newContext({ viewport: { width: 900, height: 600 }, javaScriptEnabled: false });
await cctx.route('http://copy.invalid/', (r) => r.fulfill({ contentType: 'text/html', body: copyHtml }));
const cp = await cctx.newPage();
await cp.goto('http://copy.invalid/');
await cp.waitForTimeout(200);
const copyLevels = await cp.evaluate(([sx, sy]) => {
  // restore scroll positions everywhere (page, frames, boxes), then classify every data-truth element
  const restore = (doc) => {
    for (const e of doc.querySelectorAll('*')) {
      const v = e.getAttribute('data-pb-scroll');
      if (v) {
        const [x, y] = v.split(',').map(Number);
        e.scrollLeft = x;
        e.scrollTop = y;
      }
      if (e.shadowRoot) restore(e.shadowRoot);
      if (e.tagName === 'IFRAME' && e.contentDocument) {
        const ds = e.getAttribute('data-pb-doc-scroll');
        if (ds) e.contentWindow.scrollTo(...ds.split(',').map(Number));
        restore(e.contentDocument);
      }
    }
  };
  window.scrollTo(sx, sy);
  restore(document);
  const out = [];
  const visit = (root, clips, off, win) => {
    for (const e of root.querySelectorAll('*')) {
      if (e.hasAttribute('data-truth')) {
        const label = e.textContent.trim() || e.id || e.tagName.toLowerCase();
        let level = 'hidden';
        const b = e.getBoundingClientRect();
        if (e.checkVisibility({ visibilityProperty: true }) && b.width > 0 && b.height > 0) {
          let r = [b.left + off[0], b.top + off[1], b.right + off[0], b.bottom + off[1]];
          // ancestor clips inside this document (shadow hosts included)
          for (
            let a = e.parentElement || e.getRootNode().host;
            a;
            a = a.parentElement || a.getRootNode().host
          ) {
            const cs = getComputedStyle(a);
            if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
              const c = a.getBoundingClientRect();
              r = [
                Math.max(r[0], c.left + off[0]),
                Math.max(r[1], c.top + off[1]),
                Math.min(r[2], c.right + off[0]),
                Math.min(r[3], c.bottom + off[1]),
              ];
            }
          }
          for (const [cx, cy, cw, ch] of [...clips, [0, 0, innerWidth, innerHeight]])
            r = [Math.max(r[0], cx), Math.max(r[1], cy), Math.min(r[2], cx + cw), Math.min(r[3], cy + ch)];
          if (r[2] - r[0] > 1 && r[3] - r[1] > 1) {
            const doc = e.getRootNode();
            const hit = (doc.elementFromPoint ? doc : e.ownerDocument).elementFromPoint(
              (r[0] + r[2]) / 2 - off[0],
              (r[1] + r[3]) / 2 - off[1],
            );
            level = hit === e || e.contains(hit) ? 'visible' : 'covered';
          } else level = 'scroll';
        }
        out.push({ label, truth: e.getAttribute('data-truth'), level });
      }
      if (e.shadowRoot) visit(e.shadowRoot, clips, off, win);
      if (e.tagName === 'IFRAME' && e.contentDocument) {
        const f = e.getBoundingClientRect();
        const o = [f.left + off[0] + 1, f.top + off[1] + 1];
        visit(e.contentDocument, [...clips, [o[0], o[1], f.width - 2, f.height - 2]], o, e.contentWindow);
      }
    }
  };
  visit(document, [], [0, 0], window);
  return out;
}, docScroll);
writeFileSync(join(OUT, 'copy.png'), await shot(cp));
await cctx.close();
const pixdiff = Number(
  execFileSync('python3', [
    '-c',
    `import sys;from PIL import Image,ImageChops
a=Image.open(sys.argv[1]).convert('RGB');b=Image.open(sys.argv[2]).convert('RGB')
d=ImageChops.difference(a,b).point(lambda v:255 if v>24 else 0).convert('L')
print(round(100*sum(1 for v in d.get_flattened_data() if v)/(a.size[0]*a.size[1]),2))`,
    join(OUT, 'live.png'),
    join(OUT, 'copy.png'),
  ]).toString(),
);

const score = (rows) => ({
  right: rows.filter((r) => r.level === r.truth).length,
  of: rows.length,
  wrong: rows.filter((r) => r.level !== r.truth).map((r) => `${r.label}: ${r.level} (truth ${r.truth})`),
});
console.log(
  JSON.stringify(
    {
      mode: BUDGET ? 'budget' : 'full',
      rows: ROWS,
      buildCopyMs: buildMs,
      treeMs,
      axCallsMs: axMs,
      serializeMs,
      plainlyCopied: (copyHtml.match(/data-pb-copied="plain"/g) ?? []).length,
      liveLevelsMs: liveMs,
      outOfProcessFrames: sessions.size,
      copyBytes: copyHtml.length,
      copyHas: {
        closedShadowText: copyHtml.includes('Shadow visible'),
        crossOriginFrameText: copyHtml.includes('Cross-origin frame top'),
        nestedShadowInCrossFrame: copyHtml.includes('Cross-origin frame shadow below fold'),
        typedValueMain: copyHtml.includes('Ada typed'),
        typedValueCrossFrame: copyHtml.includes('typed in cross frame'),
        canvasAsPicture: copyHtml.includes('data-pb-was="canvas"'),
        scripts: /<script/i.test(copyHtml),
      },
      selfCheckPixelsDifferent: pixdiff,
      live: { ...score(live), paintOrderFallbacks: live.fallbacks },
      copy: score(copyLevels),
    },
    null,
    1,
  ),
);
await browser.close();
main.s.close();
cross.s.close();
