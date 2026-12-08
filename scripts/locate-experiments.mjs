// Research probe (not product code), 2026-12-06 night, for open item 14 (Dan, voice, 23:18 to 23:21).
// What does each building block of a "programmatic locator" cost on small and huge pages?
//   text-first: find the quoted words (in-page text walk, DevTools DOM.performSearch)
//   climb: from each text hit up to the nearest element of the type
//   counts: how many of a type exist, and how many are visible, without reading everything
//   point: what sits under the text's centre (elementsFromPoint)
//   names: DevTools Accessibility.queryAXTree by name and role (no full tree)
//   tables: a cell by its column header and its row's label cell
//   flat pairs: label and checkbox in one shared box, label first or control first
//   compared with: DOMSnapshot with boxes, Playwright getByRole/getByText counts
// Run: node scripts/locate-experiments.mjs [--rows 300,1000,3000] (capped at 3,000 rows, batch 10, G130) [--json]
import { createServer } from 'node:http';
import { chromium, firefox } from '@playwright/test';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const SIZES = arg('--rows', '300,1000,3000')
  .split(',')
  .map((n) => Math.min(Number(n), 3000));
const JSON_OUT = process.argv.includes('--json');

const page = (rows) => `<!doctype html><html><body>
<header><h1>Orders</h1><button id="save">Save</button></header>
<div role="tablist"><button role="tab" aria-selected="true">Main</button><button role="tab">Other</button></div>
<section id="main"><div class="flat">
  <span>Subscribe</span><input type="checkbox" id="c1"><span>Newsletter</span><input type="checkbox" id="c2">
</div>
<div class="flat2"><input type="checkbox" id="c3"><span>Accept terms</span><input type="checkbox" id="c4"><span>Share data</span></div>
<div class="field"><div>Due date</div><div>2026-12-24</div></div>
<label>Customer <input id="cust"></label>
<div><div>Account number</div><div><input id="acct" placeholder="Enter account"></div></div>
</section>
<section id="other" hidden><button>Save</button></section>
<table id="big"><thead><tr><th>Name</th><th>Amount</th><th>Action</th></tr></thead><tbody>
${Array.from({ length: rows }, (_, i) => `<tr><td>Row ${i}</td><td>${(i * 7) % 1000}.00</td><td><button>Edit ${i}</button></td></tr>`).join('')}
</tbody></table></body></html>`;

const cache = new Map();
const srv = createServer((q, r) => {
  const rows = Number(new URL(q.url, 'http://x').searchParams.get('rows') ?? 10);
  if (!cache.has(rows)) cache.set(rows, page(rows));
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(cache.get(rows));
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = (rows) => `http://127.0.0.1:${srv.address().port}/?rows=${rows}`;

const med = async (fn, n = 5) => {
  const t = [];
  let v;
  for (let i = 0; i < n; i++) {
    const s = performance.now();
    v = await fn();
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  return { ms: Math.round(t[Math.floor(n / 2)] * 10) / 10, v };
};

// ---------- in-page building blocks (one function, run by name) ----------
function inPage({ op, words, type, header, rowLabel }) {
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const TYPES = {
    button: 'button,[role=button],input[type=button],input[type=submit]',
    checkbox: 'input[type=checkbox],[role=checkbox]',
    textbox: 'input:not([type]),input[type=text],textarea,[role=textbox]',
  };
  const sel = TYPES[type] ?? type;
  const shown = (el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  // Text-first: every text node whose words match, then its element.
  const textHits = () => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.data;
      if (t.length >= words.length && t.includes(words[0]) && norm(t) === words) out.push(n.parentElement);
    }
    return out;
  };
  // Climb from a hit to the nearest element of the type: on it, inside it, or sharing the
  // nearest box that holds exactly one of the type (then that one is it).
  const climb = (el) => {
    const on = el.closest(sel);
    if (on) return { el: on, how: 'on' };
    for (let a = el, up = 0; a && up < 8; a = a.parentElement, up++) {
      const inside = a.querySelectorAll(sel);
      if (inside.length === 1) return { el: inside[0], how: `shared box, ${up} up` };
      if (inside.length > 1) {
        // A flat run: pair by order. Label first -> the control after it; control first -> before it.
        const kids = [...a.children];
        const first = kids.find((k) => k.matches(sel) || norm(k.textContent));
        const labelFirst = first && !first.matches(sel);
        const i = kids.indexOf(el === a ? el : kids.find((k) => k.contains(el)));
        const pick = labelFirst
          ? kids.slice(i + 1).find((k) => k.matches(sel))
          : kids
              .slice(0, i)
              .reverse()
              .find((k) => k.matches(sel));
        return pick
          ? { el: pick, how: `flat run, ${labelFirst ? 'label first' : 'control first'}` }
          : undefined;
      }
    }
    return undefined;
  };
  const id = (el) => el && (el.id || `${el.tagName.toLowerCase()}:${norm(el.textContent).slice(0, 20)}`);
  if (op === 'nodes') return document.getElementsByTagName('*').length;
  if (op === 'text') return textHits().length;
  if (op === 'textClimb') {
    const r = textHits().map(climb).filter(Boolean);
    return r.map((x) => `${id(x.el)} (${x.how})`);
  }
  if (op === 'textClimbShown') {
    const r = textHits()
      .filter(shown)
      .map(climb)
      .filter((x) => x && shown(x.el));
    return r.map((x) => `${id(x.el)} (${x.how})`);
  }
  if (op === 'count') return document.querySelectorAll(sel).length;
  if (op === 'countShown') {
    let n = 0;
    for (const el of document.querySelectorAll(sel)) if (shown(el)) n++;
    return n;
  }
  if (op === 'countInView') {
    // How many are in the viewport, and how many lie below it: boxes for every candidate.
    const vh = innerHeight;
    let inView = 0;
    let below = 0;
    for (const el of document.querySelectorAll(sel)) {
      const b = el.getBoundingClientRect();
      if (b.bottom > 0 && b.top < vh) inView++;
      else if (b.top >= vh) below++;
    }
    return { inView, below };
  }
  if (op === 'point') {
    const hit = textHits()[0];
    if (!hit) return 'no text';
    const b0 = hit.getBoundingClientRect();
    if (b0.top < 0 || b0.bottom > innerHeight) hit.scrollIntoView({ block: 'center' });
    const b = hit.getBoundingClientRect();
    const stack = document.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    const top = stack.find((e) => e.matches(sel));
    window.scrollTo(0, 0);
    return top ? `${id(top)} at depth ${stack.indexOf(top)}` : `none of the type (top: ${id(stack[0])})`;
  }
  if (op === 'cellByHeader') {
    // "the Amount Cell in the "Row N" Row": the header's position, then the row by its label cell.
    const ths = [...document.querySelectorAll('th,[role=columnheader]')];
    const h = ths.find((t) => norm(t.textContent) === header);
    if (!h) return 'no header';
    const col = [...h.parentElement.children].indexOf(h);
    const table = h.closest('table,[role=table],[role=grid]');
    const cells = textHits().filter((e) => e.closest('td,[role=cell],[role=gridcell]'));
    void cells;
    // Row by its label cell (first cell), found text-first:
    const w = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (norm(n.data) !== rowLabel) continue;
      const cell = n.parentElement.closest('td,th,[role=cell],[role=gridcell]');
      const row = cell?.parentElement;
      if (row && row.children[0] === cell) return norm(row.children[col]?.textContent ?? '');
    }
    return 'no row';
  }
  if (op === 'readOnlyField') {
    // A label with a value beside it and no control: the value is the Field.
    const hit = textHits()[0];
    const next = hit?.nextElementSibling;
    return next && !next.querySelector('input,select,textarea,button') ? norm(next.textContent) : 'none';
  }
  return 'unknown op';
}

async function measure(browser, rows) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(url(rows));
  const ev = (o) => p.evaluate(inPage, o);
  const last = `Edit ${rows - 1}`;
  const r = { rows, browser: browser.browserType().name() };
  r.nodes = (await ev({ op: 'nodes' })).toString();
  r.textFirst = await med(() => ev({ op: 'text', words: last }));
  r.textClimbShown = await med(() => ev({ op: 'textClimbShown', words: last, type: 'button' }));
  r.saveDuplicateHidden = await med(() => ev({ op: 'textClimbShown', words: 'Save', type: 'button' }));
  r.saveAllHits = await med(() => ev({ op: 'textClimb', words: 'Save', type: 'button' }));
  r.flatLabelFirst = await med(() => ev({ op: 'textClimb', words: 'Newsletter', type: 'checkbox' }));
  r.flatControlFirst = await med(() => ev({ op: 'textClimb', words: 'Accept terms', type: 'checkbox' }));
  r.labelAbove = await med(() => ev({ op: 'textClimb', words: 'Account number', type: 'textbox' }));
  r.countButtons = await med(() => ev({ op: 'count', type: 'button' }));
  r.countShownButtons = await med(() => ev({ op: 'countShown', type: 'button' }));
  r.countInView = await med(() => ev({ op: 'countInView', type: 'button' }));
  r.pointCheck = await med(() => ev({ op: 'point', words: last, type: 'button' }));
  r.cellByHeader = await med(() =>
    ev({ op: 'cellByHeader', header: 'Amount', rowLabel: `Row ${rows - 1}`, words: '' }),
  );
  r.readOnlyField = await med(() => ev({ op: 'readOnlyField', words: 'Due date' }));
  r.pwRoleCount = await med(() => p.getByRole('button', { name: last, exact: true }).count(), 3);
  r.pwTextCount = await med(() => p.getByText(last, { exact: true }).count(), 3);
  if (r.browser === 'chromium') {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('DOM.enable');
    r.cdpSearch = await med(async () => {
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
      void root;
      const s = await cdp.send('DOM.performSearch', { query: last });
      await cdp.send('DOM.discardSearchResults', { searchId: s.searchId });
      return s.resultCount;
    }, 3);
    await cdp.send('Accessibility.enable');
    r.axQuery = await med(async () => {
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
      const q = await cdp.send('Accessibility.queryAXTree', {
        nodeId: root.nodeId,
        accessibleName: last,
        role: 'button',
      });
      return q.nodes.length;
    }, 3);
    r.domSnapshot = await med(async () => {
      const s = await cdp.send('DOMSnapshot.captureSnapshot', {
        computedStyles: ['display', 'visibility', 'opacity'],
        includeDOMRects: true,
      });
      return `${Math.round(JSON.stringify(s).length / 1e6)} MB`;
    }, 3);
    r.metricsNodes = await med(async () => {
      await cdp.send('Performance.enable');
      const { metrics } = await cdp.send('Performance.getMetrics');
      return metrics.find((m) => m.name === 'Nodes')?.value;
    }, 3);
  }
  await p.close();
  return r;
}

const out = [];
const engines = [['chromium', () => chromium.launch({ channel: 'chrome' })]];
if (!process.argv.includes('--no-firefox')) engines.push(['firefox', () => firefox.launch()]);
for (const [name, launch] of engines) {
  let browser;
  try {
    browser = await launch();
  } catch (e) {
    out.push({ browser: name, error: e.message.split('\n')[0] });
    continue;
  }
  for (const rows of SIZES) out.push(await measure(browser, rows));
  await browser.close();
}
srv.close();
if (JSON_OUT) console.log(JSON.stringify(out, null, 1));
else
  for (const r of out) {
    console.log(
      `\n== ${r.browser} ${r.rows ?? ''} rows ${r.nodes ? `(${r.nodes} elements)` : ''} ${r.error ?? ''}`,
    );
    for (const [k, v] of Object.entries(r))
      if (v && typeof v === 'object' && 'ms' in v)
        console.log(`  ${k.padEnd(20)} ${String(v.ms).padStart(8)} ms  ${JSON.stringify(v.v)}`);
  }
