// Research probe (not product code), 2026-12-05, round 10: reruns of Grok round 3 sessions 5 to 12
// (raw, unchecked answers) that matter to the composite and the complete copy.
// B1 (S6) Firefox, raw WebDriver BiDi: browsingContext.locateNodes with includeShadowTree "all" and
//    maxDomDepth reads a closed shadow root's contents from outside; the page sees nothing.
// B2 (S5) DOM.getTopLayerElements is empty until DOM.getDocument has pulled the tree.
// B3 (S5) CSS.forcePseudoState(hover) is invisible to the page's MutationObserver, but the page's own
//    getComputedStyle sees the forced style.
// B4 (S6) WebKit: does every screenshot path write a style into the page?
// B5 (S9) DOMSnapshot isClickable: buttons with and without listeners, native controls without.
// B6 (S10) OCR: page segmentation mode against scale, on small text with and without a border.
// Run: node scripts/round3-reruns.mjs
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const OUT = mkdtempSync(join(tmpdir(), 'pb-r3-'));
const PAGE = `<!doctype html><html><head><style>
#menu ul{display:none} #menu:hover ul{display:block} @keyframes s{to{transform:translateX(80px)}} #anim{width:20px;height:20px;background:red;animation:s 1s infinite}
dialog::backdrop{background:rgba(0,0,0,.3)}</style></head><body>
<div id="anim"></div><div id="menu"><span>Account</span><ul><li>Profile</li></ul></div>
<button id="withlistener">Has listener</button><button id="plain">No listener</button>
<input id="txt"><input type="checkbox" id="cb"><details><summary id="sum">More</summary>x</details><a id="lnk" href="#x">Link</a>
<div id="host"></div><div id="ohost"></div>
<dialog id="dlg"><p>Sure?</p></dialog><div popover id="pop">Pop</div>
<script>
document.getElementById('withlistener').addEventListener('click',()=>{});
document.getElementById('host').attachShadow({mode:'closed'}).innerHTML='<button>Closed shadow action</button>';
document.getElementById('ohost').attachShadow({mode:'open'}).innerHTML='<button>Open shadow action</button>';
window.__m=0; new MutationObserver(r=>window.__m+=r.length).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
</script></body></html>`;
const srv = createServer((q, r) => {
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(PAGE);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${srv.address().port}/`;
const results = {};

// ---------- B1: Firefox BiDi ----------
{
  const FF = firefox.executablePath();
  const profile = mkdtempSync(join(tmpdir(), 'pb-ff-'));
  const child = spawn(FF, ['--headless', '--remote-debugging-port=0', '--profile', profile], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let buf = '';
  try {
    const wsUrl = await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error(`no BiDi url: ${buf.slice(-200)}`)), 20000);
      const on = (d) => {
        buf += d;
        const m = buf.match(/WebDriver BiDi listening on (ws:\/\/\S+)/);
        if (m) {
          clearTimeout(t);
          ok(m[1]);
        }
      };
      child.stdout.on('data', on);
      child.stderr.on('data', on);
    });
    const ws = new WebSocket(`${wsUrl}/session`);
    await new Promise((ok, no) => {
      ws.addEventListener('open', ok, { once: true });
      ws.addEventListener('error', () => no(new Error('ws')), { once: true });
    });
    let seq = 1;
    const call = (method, params, timeout = 10000) =>
      new Promise((ok, no) => {
        const id = seq++;
        const t = setTimeout(() => no(new Error(`timeout ${method}`)), timeout);
        const on = (ev) => {
          const m = JSON.parse(ev.data);
          if (m.id !== id) return;
          clearTimeout(t);
          ws.removeEventListener('message', on);
          ok(m);
        };
        ws.addEventListener('message', on);
        ws.send(JSON.stringify({ id, method, params }));
      });
    await call('session.new', { capabilities: {} });
    const tree = await call('browsingContext.getTree', {});
    const context = tree.result.contexts[0].context;
    await call('browsingContext.navigate', { context, url: URL_, wait: 'complete' });
    const textOf = (n, acc = []) => {
      const v = n?.value;
      if (!v) return acc;
      if (v.nodeType === 3) acc.push(v.nodeValue);
      for (const c of v.children ?? []) textOf(c, acc);
      if (v.shadowRoot) textOf(v.shadowRoot, acc);
      return acc;
    };
    const locate = async (selector, serializationOptions) => {
      const t = performance.now();
      const r = await call('browsingContext.locateNodes', {
        context,
        locator: { type: 'css', value: selector },
        serializationOptions,
      });
      const n = r.result?.nodes?.[0];
      return {
        ms: Math.round(performance.now() - t),
        shadowMode: n?.value?.shadowRoot?.value?.mode ?? null,
        text: textOf(n).join(' ').trim() || null,
      };
    };
    const both = { maxDomDepth: 20, includeShadowTree: 'all' };
    const out = {
      closedBothFlags: await locate('#host', both),
      closedShadowFlagOnly: await locate('#host', { includeShadowTree: 'all' }),
      closedDepthOnly: await locate('#host', { maxDomDepth: 20 }),
      openBothFlags: await locate('#ohost', both),
      openOnlyWhenOpenFlag: await locate('#ohost', { maxDomDepth: 20, includeShadowTree: 'open' }),
      closedWhenOpenFlag: await locate('#host', { maxDomDepth: 20, includeShadowTree: 'open' }),
    };
    const ev = await call('script.evaluate', {
      expression: 'window.__m',
      target: { context },
      awaitPromise: false,
    });
    out.pageMutationsSeen = ev.result?.result?.value;
    results.B1_firefox_bidi = out;
    ws.close();
  } catch (e) {
    results.B1_firefox_bidi = { error: e.message };
  } finally {
    child.kill();
  }
}

// ---------- B2, B3, B5: Chromium ----------
{
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage();
  await p.goto(URL_);
  const cdp = await p.context().newCDPSession(p);
  // B2
  await p.evaluate(() => {
    document.getElementById('dlg').showModal();
  });
  const top = () =>
    cdp.send('DOM.getTopLayerElements').then(
      (r) => r.nodeIds.length,
      (e) => `error: ${e.message.split(': ').pop()}`,
    );
  const before = await top();
  await cdp.send('DOM.enable');
  const enabledOnly = await top();
  await cdp.send('DOM.getDocument', { depth: 1 });
  const shallow = await top();
  await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const deep = await top();
  results.B2_top_layer = {
    beforeAnything: before,
    afterDomEnable: enabledOnly,
    afterShallowGetDocument: shallow,
    afterDeepGetDocument: deep,
  };
  await p.evaluate(() => document.getElementById('dlg').close());
  // B3
  await p.mouse.move(800, 500);
  await p.evaluate(() => {
    window.__m = 0;
  });
  await cdp.send('CSS.enable');
  const doc = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#menu' });
  const shownBefore = await p.evaluate(() => getComputedStyle(document.querySelector('#menu ul')).display);
  await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
  const shownForced = await p.evaluate(() => getComputedStyle(document.querySelector('#menu ul')).display);
  const matches = await p.evaluate(() => document.getElementById('menu').matches(':hover'));
  results.B3_forced_hover = {
    pageDisplayBefore: shownBefore,
    pageDisplayWhileForced: shownForced,
    pageMatchesHover: matches,
    pageMutations: await p.evaluate(() => window.__m),
  };
  await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
  // B5
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
  const d = snap.documents[0];
  const clickable = new Set(d.nodes.isClickable?.index ?? []);
  const ids = {};
  d.nodes.attributes.forEach((at, i) => {
    for (let k = 0; k < at.length; k += 2)
      if (snap.strings[at[k]] === 'id') ids[snap.strings[at[k + 1]]] = clickable.has(i);
  });
  results.B5_isClickable = Object.fromEntries(
    ['withlistener', 'plain', 'txt', 'cb', 'sum', 'lnk'].map((k) => [k, ids[k]]),
  );
  await b.close();
}

// ---------- B4: WebKit screenshots ----------
{
  const b = await webkit.launch();
  const p = await b.newPage();
  await p.goto(URL_);
  const m = async (fn) => {
    await p.evaluate(() => {
      window.__m = 0;
    });
    await fn();
    await p.waitForTimeout(50);
    return p.evaluate(() => window.__m);
  };
  results.B4_webkit_screenshot_mutations = {
    default: await m(() => p.screenshot()),
    caretInitial: await m(() => p.screenshot({ caret: 'initial' })),
    caretInitialAnimationsAllow: await m(() => p.screenshot({ caret: 'initial', animations: 'allow' })),
    clip: await m(() => p.screenshot({ caret: 'initial', clip: { x: 0, y: 0, width: 100, height: 50 } })),
  };
  await b.close();
}

// ---------- B6: OCR modes against scale ----------
{
  const b = await chromium.launch({ channel: 'chrome' });
  const out = {};
  for (const scale of [1, 3]) {
    const p = await b.newPage({ deviceScaleFactor: scale });
    await p.setContent(
      '<body style="margin:0;background:#fff"><button id="b" style="font:11px sans-serif;border:1px solid #888;padding:2px 6px">Pay now</button> <span id="s" style="font:10px sans-serif;color:#c8c8c8">Invoice 4471 overdue</span></body>',
    );
    for (const [id, want] of [
      ['b', 'Pay now'],
      ['s', 'Invoice 4471 overdue'],
    ]) {
      const f = join(OUT, `ocr-${id}-${scale}.png`);
      await p.locator(`#${id}`).screenshot({ path: f });
      for (const psm of ['6', '7', '11']) {
        const t = execFileSync('tesseract', [f, '-', '--psm', psm], { stdio: ['ignore', 'pipe', 'ignore'] })
          .toString()
          .replace(/\s+/g, ' ')
          .trim();
        out[`${id === 'b' ? 'bordered button' : 'faint text'} scale ${scale} psm ${psm}`] =
          t === want ? 'exact' : t || '(nothing)';
      }
    }
    await p.close();
  }
  results.B6_ocr = out;
  await b.close();
}
srv.close();
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
