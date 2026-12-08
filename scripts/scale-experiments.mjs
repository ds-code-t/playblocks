// Research probe (not product code), 2026-12-05, round 8: checking Grok round 3 session 3 (lazy-engineer)
// and what it means for the locked complete copy.
// S1 DOM change events: silent until DOM.getDocument has been called? (Grok L22)
// S2 A walk that cuts any node with too many children, plus a cheap fingerprint
//    (Performance metrics node count and the content height): cost, and does the fingerprint move? (Grok L25, L32, L34)
// S3 What the complete copy's two outside reads cost as the page grows: DOM.getDocument (pierce) and
//    DOMSnapshot with rects, at 300, 1k, 2k and 3k rows (capped at 3,000 rows, batch 10, G130; first measured up to 50k); and the same with the cut walk instead.
// Run: node scripts/scale-experiments.mjs
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const page = (
  rows,
) => `<!doctype html><body><header><button id="save">Save</button><p id="t">Status ok</p></header>
<table id="big"><tbody>${Array.from({ length: rows }, (_, i) => `<tr><td>Row ${i}</td><td><button>Edit ${i}</button></td></tr>`).join('')}</tbody></table>
<div id="host"></div><script>document.getElementById('host').attachShadow({mode:'closed'}).innerHTML='<button>Closed action</button>'</script></body>`;
const cache = new Map();
const srv = createServer((q, r) => {
  const rows = Number(new URL(q.url, 'http://x').searchParams.get('rows') ?? 10);
  if (!cache.has(rows)) cache.set(rows, page(rows));
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(cache.get(rows));
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = (rows) => `http://127.0.0.1:${srv.address().port}/?rows=${rows}`;
const browser = await chromium.launch({ channel: 'chrome' });
const results = {};
const ms = async (fn) => {
  const t = performance.now();
  const v = await fn();
  return [v, Math.round(performance.now() - t)];
};

// ---------- S1 ----------
{
  const p = await browser.newPage();
  await p.goto(url(10));
  const cdp = await p.context().newCDPSession(p);
  let events = 0;
  for (const e of [
    'DOM.childNodeInserted',
    'DOM.childNodeRemoved',
    'DOM.characterDataModified',
    'DOM.attributeModified',
    'DOM.childNodeCountUpdated',
  ])
    cdp.on(e, () => events++);
  await cdp.send('DOM.enable');
  await p.evaluate(() => {
    document.getElementById('t').textContent = 'Status changed';
    document.getElementById('save').setAttribute('data-x', '1');
  });
  await p.waitForTimeout(150);
  const before = events;
  await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  await p.evaluate(() => {
    document.getElementById('t').textContent = 'Status changed again';
    document.getElementById('save').setAttribute('data-x', '2');
    document.body.appendChild(document.createElement('div'));
  });
  await p.waitForTimeout(150);
  results.S1_dom_events = { beforeGetDocument: before, afterGetDocument: events - before };
  await p.close();
}

// ---------- S2 and S3 ----------
const fingerprint = async (cdp) => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const nodes = metrics.find((m) => m.name === 'Nodes').value;
  const { cssContentSize } = await cdp.send('Page.getLayoutMetrics');
  return `${nodes}:${Math.round(cssContentSize.height)}`;
};
const cutWalk = async (cdp, maxChildren = 500, budget = 3000) => {
  // depth-limited reads; any node with more children than maxChildren is recorded as a cut, not expanded
  const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  let kept = 0;
  const cuts = [];
  const queue = [root];
  while (queue.length && kept < budget) {
    const n = queue.shift();
    kept++;
    if (n.childNodeCount > maxChildren) {
      cuts.push(`${n.nodeName}:${n.childNodeCount}`);
      continue;
    }
    let kids = n.children;
    if (!kids && n.childNodeCount) {
      const got = await cdp
        .send('DOM.describeNode', { backendNodeId: n.backendNodeId, depth: 1, pierce: true })
        .catch(() => null);
      kids = got?.node.children ?? [];
    }
    for (const k of [
      ...(kids ?? []),
      ...(n.shadowRoots ?? []),
      ...(n.contentDocument ? [n.contentDocument] : []),
    ])
      queue.push(k);
  }
  return { kept, cuts };
};
results.S3_scale = {};
for (const rows of [300, 1000, 2000, 3000]) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(url(rows), { timeout: 120000 });
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Performance.enable');
  const [, fpMs] = await ms(() => fingerprint(cdp));
  const [cut, cutMs] = await ms(() => cutWalk(cdp));
  const [, docMs] = await ms(() => cdp.send('DOM.getDocument', { depth: -1, pierce: true }));
  const [, snapMs] = await ms(() =>
    cdp.send('DOMSnapshot.captureSnapshot', {
      computedStyles: ['display', 'visibility', 'overflow-x', 'overflow-y'],
      includeDOMRects: true,
      includePaintOrder: true,
    }),
  );
  const row = {
    fingerprintMs: fpMs,
    cutWalkMs: cutMs,
    cutKept: cut.kept,
    cuts: cut.cuts,
    fullGetDocumentMs: docMs,
    snapshotWithRectsMs: snapMs,
  };
  if (rows === 3000) {
    // S2: does the fingerprint stay put when idle and move on a text edit (which keeps the node count)?
    const a = await fingerprint(cdp);
    await p.waitForTimeout(300);
    const idle = await fingerprint(cdp);
    await p.evaluate(() => {
      document.getElementById('t').textContent =
        'Status changed to a much longer text that wraps onto a second line '.repeat(8);
    });
    const textEdit = await fingerprint(cdp);
    await p.evaluate(() => {
      document.querySelector('#big tbody tr td').firstChild.data = 'Row 0 renamed';
    });
    const smallEdit = await fingerprint(cdp);
    results.S2_fingerprint = {
      idleSame: a === idle,
      textEditThatWrapsMoved: textEdit !== idle,
      sameLengthTextEditMoved: smallEdit !== textEdit,
      sample: a,
    };
  }
  results.S3_scale[rows] = row;
  await ctx.close();
}
await browser.close();
srv.close();
console.log(JSON.stringify(results, null, 1));
