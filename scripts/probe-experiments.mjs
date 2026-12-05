// Research probe (not product code), 2026-12-05, round 3. Dan, 14:52.
// P1 What can each element do? Listeners read from outside on the live page; then, in a copy that runs
//    the page's own scripts from a HAR (never the live app), click every candidate in a fresh copy and
//    record what happened. Also each candidate "in context" (hit test at its centre) against "alone"
//    (everything else hidden).
// P2 Device modes (phone, tablet, desktop) on a replayed copy.
// P3 Accessibility modes: reduced motion, forced colours, more contrast.
// P4 CSS stripped, and CSS overridden to reveal things.
// P5 Scripts off, and a framework (React 18) read from inside: component names and handlers.
// Run: node scripts/probe-experiments.mjs   (React 18 UMD files are read from REACT_DIR, default /tmp/reactlib)
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';

const REACT_DIR = process.env.REACT_DIR ?? '/tmp/reactlib/node_modules';
const OUT = join(tmpdir(), 'pb-probe-exp');

const APP = `<!doctype html><html><head><meta charset="utf-8"><title>Probe lab</title><style>
body{margin:0;font:14px sans-serif}
.menu{position:relative;display:inline-block} .menu ul{display:none;position:absolute;margin:0;padding:4px;background:#fff;border:1px solid #888}
.menu:hover ul{display:block}
@media (hover:none){.menu ul{display:block;position:static}}
.call{display:none} @media (pointer:coarse){.call{display:inline-block}}
@keyframes pulse{from{opacity:1}to{opacity:.3}} .pulse{animation:pulse .5s infinite alternate}
.motion-note{display:none} @media (prefers-reduced-motion:reduce){.pulse{animation:none}.motion-note{display:block}}
.hint{display:none} @media (prefers-contrast:more){.hint{display:block}}
.ghostbtn{background:transparent;border:0;color:#999}
.cover{position:absolute;left:0;top:200px;width:300px;height:40px;background:#fff}
.hidden-tab{display:none}
</style></head><body>
<div id="root"></div>
<div class="menu"><span>Account</span><ul><li><a href="#profile">Profile</a></li><li><a href="#logout">Log out</a></li></ul></div>
<button class="call">Call support</button>
<span class="pulse">Live</span><p class="motion-note">Animations reduced</p><p class="hint">High contrast hint</p>
<button class="ghostbtn" id="ghost">Quiet action</button>
<div style="position:relative;height:260px"><button id="covered" style="position:absolute;top:205px">Covered button</button><div class="cover"></div></div>
<div class="hidden-tab" id="tab2">Second tab content</div>
<span id="fakebtn" style="cursor:pointer">Pretend link</span>
<div id="plain">Plain text</div>
<script>
document.getElementById('fakebtn').addEventListener('click',()=>{document.getElementById('tab2').style.display='block'});
document.getElementById('ghost').addEventListener('click',()=>fetch('/api/track',{method:'POST',body:'x'}));
if(/iPhone|Android/.test(navigator.userAgent)) document.body.insertAdjacentHTML('beforeend','<p id="uaonly">Get the mobile app</p>');
</script>
<script src="/react.js"></script><script src="/react-dom.js"></script>
<script>
function SaveButton(props){return React.createElement('button',{id:'rsave',onClick:props.onSave},'Save draft');}
function Toolbar(){const [n,setN]=React.useState(0);return React.createElement('div',{className:'toolbar'},
  React.createElement(SaveButton,{onSave:()=>setN(n+1)}),React.createElement('span',{id:'count'},'Saved '+n));}
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Toolbar));
</script></body></html>`;

const files = {
  '/react.js': readFileSync(join(REACT_DIR, 'react/umd/react.development.js'), 'utf8'),
  '/react-dom.js': readFileSync(join(REACT_DIR, 'react-dom/umd/react-dom.development.js'), 'utf8'),
};
const srv = createServer((q, r) => {
  if (files[q.url]) {
    r.writeHead(200, { 'content-type': 'text/javascript' });
    return r.end(files[q.url]);
  }
  if (q.url.startsWith('/api/')) {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end('{"ok":true}');
  }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(APP);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${srv.address().port}/`;
const results = {};
const browser = await chromium.launch({ channel: 'chrome' });
const har = join(OUT, 'probe.har');
const { mkdirSync } = await import('node:fs');
mkdirSync(OUT, { recursive: true });

// ---------- record the live page once (network level only) ----------
const live = await browser.newContext({
  viewport: { width: 900, height: 700 },
  recordHar: { path: har, content: 'embed' },
});
const lp = await live.newPage();
await lp.goto(URL_);
await lp.waitForSelector('#rsave');
const cdp = await live.newCDPSession(lp);

// ---------- P1a: listeners and clickability from outside, on the live page ----------
{
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['cursor'] });
  const d = snap.documents[0];
  const S = snap.strings;
  const clickable = new Set(d.nodes.isClickable?.index ?? []);
  const doc = await cdp.send('DOM.getDocument', { depth: -1 });
  const ids = ['rsave', 'ghost', 'covered', 'fakebtn', 'plain', 'count'];
  const rows = {};
  for (const id of ids) {
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: `#${id}` });
    const { object } = await cdp.send('DOM.resolveNode', { nodeId, objectGroup: 'probe' });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', {
      objectId: object.objectId,
      depth: 0,
    });
    const { node } = await cdp.send('DOM.describeNode', { nodeId });
    const idx = d.nodes.backendNodeId.indexOf(node.backendNodeId);
    const li = d.layout.nodeIndex.indexOf(idx);
    rows[id] = {
      ownListeners: listeners.map((l) => l.type),
      isClickableFlag: clickable.has(idx),
      cursor: li >= 0 ? S[d.layout.styles[li][0]] : null,
    };
  }
  await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'probe' });
  results.P1a_outside = rows;
}
await live.close();

// ---------- P1b: click every candidate in a fresh replayed copy, and record the effect ----------
const replayCopy = async (opts = {}) => {
  const c = await browser.newContext({ viewport: { width: 900, height: 700 }, ...opts });
  await c.routeFromHAR(har, { notFound: 'abort' });
  await c.route('**/api/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' })); // never the real backend
  const p = await c.newPage();
  await p.goto(URL_);
  await p.waitForSelector('#rsave', { timeout: 5000 }).catch(() => {});
  return { c, p };
};
{
  const candidates = [
    '#rsave',
    '#ghost',
    '#covered',
    '#fakebtn',
    '#plain',
    '.menu span',
    'a[href="#logout"]',
  ];
  const effects = {};
  const t0 = performance.now();
  for (const sel of candidates) {
    const { c, p } = await replayCopy();
    await p.evaluate(() => {
      window.__fx = { mutations: 0, texts: [] };
      new MutationObserver((rs) => {
        window.__fx.mutations += rs.length;
      }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    const requests = [];
    p.on('request', (r) => requests.push(`${r.method()} ${new URL(r.url()).pathname}`));
    const urlBefore = p.url();
    const before = await p.evaluate(() => document.body.innerText);
    // a forced click: dispatched on the element itself, ignoring anything on top of it
    const clicked = await p
      .locator(sel)
      .first()
      .dispatchEvent('click')
      .then(() => 'dispatched')
      .catch((e) => `failed ${e.message.slice(0, 30)}`);
    await p.waitForTimeout(150);
    const after = await p.evaluate(() => document.body.innerText);
    const fx = await p.evaluate(() => window.__fx);
    const added = after.split('\n').filter((l) => l && !before.includes(l));
    effects[sel] = {
      clicked,
      mutations: fx.mutations,
      requests,
      urlChanged: p.url() !== urlBefore ? p.url().replace(URL_, '') : false,
      newText: added,
    };
    await c.close();
  }
  results.P1b_click_everything = { msTotal: Math.round(performance.now() - t0), perElement: effects };
}

// ---------- P1c: each candidate in context (hit test at its centre) against alone (all else hidden) ----------
{
  const { c, p } = await replayCopy({ javaScriptEnabled: true });
  results.P1c_context_vs_alone = await p.evaluate(() => {
    const out = {};
    for (const sel of ['#rsave', '#ghost', '#covered', '#fakebtn', '.menu ul a']) {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      const inContext =
        r.width > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
      // alone: hide everything that is not the element, its ancestors or its descendants
      const keep = new Set();
      for (let a = el; a; a = a.parentElement) keep.add(a);
      for (const k of el.querySelectorAll('*')) keep.add(k);
      const hidden = [];
      for (const x of document.body.querySelectorAll('*'))
        if (!keep.has(x)) {
          hidden.push([x, x.style.visibility]);
          x.style.visibility = 'hidden';
        }
      for (let a = el.parentElement; a; a = a.parentElement)
        if (getComputedStyle(a).display === 'none') a.dataset.wasNone = '1';
      const r2 = el.getBoundingClientRect();
      const alone =
        r2.width > 0 && document.elementFromPoint(r2.x + r2.width / 2, r2.y + r2.height / 2) === el;
      for (const [x, v] of hidden) x.style.visibility = v;
      out[sel] = { inContext, alone, hasBox: r.width > 0 };
    }
    return out;
  });
  await c.close();
}

// ---------- P2: device modes on a replayed copy ----------
{
  const modes = { desktop: {}, phone: devices['iPhone 13'], tablet: devices['iPad (gen 7)'] };
  const out = {};
  for (const [label, dev] of Object.entries(modes)) {
    const { c, p } = await replayCopy(dev);
    out[label] = await p.evaluate(() => {
      const vis = (sel) => {
        const e = document.querySelector(sel);
        return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      };
      return {
        menuItemsAlwaysShown: vis('.menu ul'),
        callButton: vis('.call'),
        mobileAppBanner: vis('#uaonly'),
        viewport: `${innerWidth}x${innerHeight}`,
      };
    });
    await c.close();
  }
  results.P2_device_modes = out;
}

// ---------- P3: accessibility modes ----------
{
  const out = {};
  for (const [label, media] of Object.entries({
    normal: {},
    reducedMotion: { reducedMotion: 'reduce' },
    forcedColors: { forcedColors: 'active' },
    moreContrast: { contrast: 'more' },
  })) {
    const { c, p } = await replayCopy();
    await p.emulateMedia(media);
    await p.waitForTimeout(100);
    const shot1 = await p.locator('.pulse').screenshot();
    await p.waitForTimeout(260);
    const shot2 = await p.locator('.pulse').screenshot();
    const full = await p.screenshot({ path: join(OUT, `a11y-${label}.png`) });
    out[label] = {
      animationStill: shot1.equals(shot2),
      ...(await p.evaluate(() => ({
        motionNote: getComputedStyle(document.querySelector('.motion-note')).display !== 'none',
        contrastHint: getComputedStyle(document.querySelector('.hint')).display !== 'none',
        quietButtonBorder: getComputedStyle(document.getElementById('ghost')).borderTopStyle,
        quietButtonColor: getComputedStyle(document.getElementById('ghost')).color,
      }))),
      pictureBytes: full.length,
    };
    await c.close();
  }
  results.P3_accessibility_modes = out;
}

// ---------- P4: CSS stripped, and CSS overridden to reveal ----------
{
  const { c, p } = await replayCopy({ javaScriptEnabled: true });
  const textOf = () => p.evaluate(() => document.body.innerText);
  const styled = await textOf();
  await p.evaluate(() => {
    for (const s of document.styleSheets) s.disabled = true;
    for (const e of document.querySelectorAll('[style]')) e.removeAttribute('style');
  });
  const stripped = await textOf();
  const onlyStripped = stripped.split('\n').filter((l) => l.trim() && !styled.includes(l.trim()));
  await c.close();
  const { c: c2, p: p2 } = await replayCopy();
  await p2.addStyleTag({
    content:
      '*{display:revert!important;visibility:visible!important;opacity:1!important;position:static!important}',
  });
  const revealed = (await p2.evaluate(() => document.body.innerText))
    .split('\n')
    .filter((l) => l.trim() && !styled.includes(l.trim()));
  await c2.close();
  results.P4_css = { appearsWhenCssStripped: onlyStripped, appearsWithRevealSheet: revealed };
}

// ---------- P5: scripts off, and React's own view of the page ----------
{
  const off = await browser.newContext({ javaScriptEnabled: false });
  await off.routeFromHAR(har, { notFound: 'abort' });
  const op = await off.newPage();
  await op.goto(URL_);
  const scriptsOff = await op.evaluate(() => ({
    reactButton: !!document.getElementById('rsave'),
    rootChildren: document.getElementById('root').children.length,
  }));
  await off.close();
  const { c, p } = await replayCopy();
  const react = await p.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('#root *')) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      if (!key) continue;
      const chain = [];
      for (let f = el[key]; f && chain.length < 6; f = f.return)
        if (typeof f.type === 'function') chain.push(f.type.name);
      const props = el[Object.keys(el).find((k) => k.startsWith('__reactProps$'))] ?? {};
      out.push({
        tag: el.tagName,
        id: el.id,
        components: chain,
        handlers: Object.keys(props).filter((k) => /^on[A-Z]/.test(k)),
      });
    }
    return out;
  });
  await c.close();
  results.P5_framework = { scriptsOff, reactView: react };
}

await browser.close();
srv.close();
console.log(JSON.stringify(results, null, 1));
