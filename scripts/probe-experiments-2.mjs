// Research probe (not product code), 2026-12-05, round 4.
// R1 How cheap can an effect map get? Fresh context per element, against one context reloaded from the
//    HAR per element, against four contexts in parallel.
// R2 State exploration: breadth-first over click sequences to depth 2, with a state hash.
// R3 Hover menus found from outside (CSS.forcePseudoState) against real mouse hovers.
// R4 Vue 3 internals as a source, development and production builds.
// R5 Data dependencies: break one REST call at a time and see what disappears.
// R6 Which text depends on the clock, time zone and language.
// Run: node scripts/probe-experiments-2.mjs   (Vue's global builds are read from VUE_DIR, default /tmp/reactlib/node_modules/vue/dist)
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const VUE_DIR = process.env.VUE_DIR ?? '/tmp/reactlib/node_modules/vue/dist';
const OUT = join(tmpdir(), 'pb-probe-exp2');
mkdirSync(OUT, { recursive: true });

const page = (vueFile) => `<!doctype html><html><head><meta charset="utf-8"><title>Probe lab 2</title><style>
body{margin:0;font:14px sans-serif} [role=tabpanel][hidden]{display:none}
.menu{position:relative;display:inline-block} .menu ul{display:none;margin:0;padding:4px;border:1px solid #888}
.menu:hover ul{display:block} .tip{display:none} .has-tip:hover .tip{display:inline}
</style></head><body>
<p id="who">Loading user</p>
<div role="tablist"><button role="tab" id="t1" aria-selected="true">Orders</button><button role="tab" id="t2">Returns</button></div>
<section role="tabpanel" id="p1"><ul id="orders"></ul><button id="more">Load more</button></section>
<section role="tabpanel" id="p2" hidden><button id="newret">New return</button></section>
<div class="menu"><span>Account</span><ul><li><a href="#profile">Profile</a></li><li><a href="#logout">Log out</a></li></ul></div>
<span class="has-tip">Fees <span class="tip">Fees are 2% per order</span></span>
<button id="opendlg">Delete all</button>
<dialog id="dlg"><p>Delete everything?</p><button id="yes">Yes</button><button id="no">No</button></dialog>
<p id="when"></p><p id="price"></p>
<div id="vapp"><counter-box></counter-box></div>
<script>
const $=(id)=>document.getElementById(id);
fetch('/api/user').then(r=>r.ok?r.json():Promise.reject()).then(u=>$('who').textContent='Signed in as '+u.name).catch(()=>$('who').textContent='');
let page=0; const loadOrders=()=>fetch('/api/orders?page='+page).then(r=>r.ok?r.json():[]).then(o=>{for(const x of o){const li=document.createElement('li');li.textContent=x;$('orders').appendChild(li);}});
loadOrders(); $('more').onclick=()=>{page++;loadOrders();};
for(const [t,p,o,op] of [['t1','p1','t2','p2'],['t2','p2','t1','p1']]) $(t).onclick=()=>{$(p).hidden=false;$(op).hidden=true;$(t).setAttribute('aria-selected','true');$(o).setAttribute('aria-selected','false');};
$('newret').onclick=()=>fetch('/api/returns',{method:'POST'}).then(()=>{$('p2').insertAdjacentHTML('beforeend','<p>Return started</p>');});
$('opendlg').onclick=()=>$('dlg').showModal(); $('no').onclick=()=>$('dlg').close();
$('yes').onclick=()=>fetch('/api/orders',{method:'DELETE'}).then(()=>{$('orders').innerHTML='';$('dlg').close();});
$('when').textContent='Today is '+new Date().toLocaleDateString()+' at '+new Date().toLocaleTimeString();
$('price').textContent='Total '+new Intl.NumberFormat(undefined,{style:'currency',currency:'EUR'}).format(1234.5);
</script>
<script src="/${vueFile}"></script>
<script>
Vue.createApp({components:{CounterBox:{data:()=>({n:0}),template:'<button id="vbtn" @click="n++">Clicked {{n}}</button>'}}}).mount('#vapp');
</script></body></html>`;

const VUE = {
  dev: readFileSync(join(VUE_DIR, 'vue.global.js'), 'utf8'),
  prod: readFileSync(join(VUE_DIR, 'vue.global.prod.js'), 'utf8'),
};
let broken = null; // which API path fails, for R5
const srv = createServer((q, r) => {
  const path = q.url.split('?')[0];
  const json = (b) => {
    r.writeHead(200, { 'content-type': 'application/json' });
    r.end(JSON.stringify(b));
  };
  if (path === '/vue-dev.js' || path === '/vue-prod.js') {
    r.writeHead(200, { 'content-type': 'text/javascript' });
    return r.end(path === '/vue-dev.js' ? VUE.dev : VUE.prod);
  }
  if (path.startsWith('/api/') && broken && path.startsWith(broken)) {
    r.writeHead(500);
    return r.end();
  }
  if (path === '/api/user') return json({ name: 'Ada' });
  if (path === '/api/orders' && q.method === 'GET') {
    const p = Number(new URL(q.url, 'http://x').searchParams.get('page'));
    return json([1, 2, 3].map((i) => `Order ${p * 3 + i}`));
  }
  if (path.startsWith('/api/')) return json({ ok: true });
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(page(q.url.includes('prod') ? 'vue-prod.js' : 'vue-dev.js'));
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const results = {};
const browser = await chromium.launch({ channel: 'chrome' });

// Record the live page once.
const har = join(OUT, 'lab2.har');
{
  const c = await browser.newContext({ recordHar: { path: har, content: 'embed' } });
  const p = await c.newPage();
  await p.goto(BASE);
  await p.waitForSelector('#orders li');
  await p.waitForSelector('#vbtn');
  await c.close();
}
const stub = async (c) => {
  await c.routeFromHAR(har, { notFound: 'fallback' });
  await c.route(/\/api\/(returns|orders\?page=[1-9])|\/api\/orders$/, (r) =>
    r.fulfill({ contentType: 'application/json', body: '["Order stub"]' }),
  );
};
const openCopy = async (c, p) => {
  await p.goto(BASE);
  await p.waitForSelector('#vbtn', { timeout: 5000 }).catch(() => {});
};
const CANDIDATES = [
  '#t1',
  '#t2',
  '#more',
  '#newret',
  '.menu span',
  'a[href="#profile"]',
  'a[href="#logout"]',
  '.has-tip',
  '#opendlg',
  '#yes',
  '#no',
  '#vbtn',
  '#who',
  '#price',
];
let UNSTABLE = [];
const stateOf = (p) =>
  p.evaluate((skip) => {
    const vis = [...document.querySelectorAll('body *')]
      .filter((e) => e.checkVisibility() && e.children.length === 0 && !skip.includes(e.id))
      .map((e) => e.textContent.trim())
      .filter(Boolean);
    return vis.join('|') + (document.querySelector('dialog')?.open ? '|DIALOG' : '');
  }, UNSTABLE);
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 8);
const effectOf = async (p, sel) => {
  const before = await stateOf(p);
  const reqs = [];
  const on = (r) => r.url().includes('/api/') && reqs.push(`${r.method()} ${new URL(r.url()).pathname}`);
  p.on('request', on);
  await p
    .locator(sel)
    .first()
    .dispatchEvent('click')
    .catch(() => {});
  await p.waitForTimeout(120);
  p.off('request', on);
  const after = await stateOf(p);
  return { changed: before !== after, reqs, state: hash(after), raw: after };
};

// ---------- R6: text that depends on the clock, time zone and language ----------
{
  const variants = [
    { timezoneId: 'America/Phoenix', locale: 'en-US' },
    { timezoneId: 'Asia/Tokyo', locale: 'ja-JP' },
    { timezoneId: 'Europe/Berlin', locale: 'de-DE' },
  ];
  const texts = [];
  for (const v of variants) {
    const c = await browser.newContext(v);
    await stub(c);
    const p = await c.newPage();
    await openCopy(c, p);
    texts.push(
      await p.evaluate(() => [...document.querySelectorAll('p')].map((e) => `${e.id}=${e.textContent}`)),
    );
    await c.close();
  }
  const unstable = texts[0].filter((t, i) => texts.some((x) => x[i] !== t)).map((t) => t.split('=')[0]);
  UNSTABLE = unstable;
  results.R6_locale_time = {
    unstableTextIds: unstable,
    samples: texts.map((t) => t.filter((x) => /^(when|price)=/.test(x))),
  };
}

// ---------- R1: cost of an effect map ----------
{
  const t1 = performance.now();
  for (const sel of CANDIDATES) {
    const c = await browser.newContext();
    await stub(c);
    const p = await c.newPage();
    await openCopy(c, p);
    await effectOf(p, sel);
    await c.close();
  }
  const fresh = (performance.now() - t1) / CANDIDATES.length;
  const t2 = performance.now();
  {
    const c = await browser.newContext();
    await stub(c);
    const p = await c.newPage();
    for (const sel of CANDIDATES) {
      await openCopy(c, p);
      await effectOf(p, sel);
    }
    await c.close();
  }
  const reload = (performance.now() - t2) / CANDIDATES.length;
  const t3 = performance.now();
  const lanes = 4;
  await Promise.all(
    Array.from({ length: lanes }, async (_, lane) => {
      const c = await browser.newContext();
      await stub(c);
      const p = await c.newPage();
      for (let i = lane; i < CANDIDATES.length; i += lanes) {
        await openCopy(c, p);
        await effectOf(p, CANDIDATES[i]);
      }
      await c.close();
    }),
  );
  const parallel = (performance.now() - t3) / CANDIDATES.length;
  results.R1_effect_map_cost = {
    candidates: CANDIDATES.length,
    msPerElement: {
      freshContext: Math.round(fresh),
      reloadSameContext: Math.round(reload),
      fourLanesParallel: Math.round(parallel),
    },
  };
}

// ---------- R2: breadth-first states to depth 2 ----------
{
  const c = await browser.newContext();
  await stub(c);
  const p = await c.newPage();
  const t = performance.now();
  await openCopy(c, p);
  const start = hash(await stateOf(p));
  const seen = new Map([[start, []]]);
  let frontier = [[]];
  const onlyAtDepth2 = [];
  let clicks = 0;
  for (let depth = 1; depth <= 2; depth++) {
    const next = [];
    for (const path of frontier)
      for (const sel of CANDIDATES) {
        await openCopy(c, p);
        for (const prev of path)
          await p
            .locator(prev)
            .first()
            .dispatchEvent('click')
            .catch(() => {});
        if (path.length) await p.waitForTimeout(100);
        const e = await effectOf(p, sel);
        clicks += path.length + 1;
        if (!seen.has(e.state)) {
          seen.set(e.state, [...path, sel]);
          next.push([...path, sel]);
          if (depth === 2) onlyAtDepth2.push([...path, sel].join(' then '));
        }
      }
    frontier = next;
  }
  results.R2_states = {
    distinctStates: seen.size,
    clicks,
    seconds: +((performance.now() - t) / 1000).toFixed(1),
    reachedOnlyAtDepth2: onlyAtDepth2,
  };
  await c.close();
}

// ---------- R3: hover menus from outside, against real hovers ----------
{
  const c = await browser.newContext();
  await stub(c);
  const p = await c.newPage();
  await openCopy(c, p);
  const cdp = await c.newCDPSession(p);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const visibleText = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter((e) => e.checkVisibility() && !e.children.length)
        .map((e) => e.textContent.trim())
        .filter(Boolean),
    );
  const base = new Set(await visibleText());
  const doc = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: doc.root.nodeId, selector: 'body *' });
  const t = performance.now();
  const forced = {};
  for (const nodeId of nodeIds) {
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
    const shown = (await visibleText()).filter((x) => !base.has(x));
    if (shown.length) {
      const { node } = await cdp.send('DOM.describeNode', { nodeId });
      forced[
        `${node.localName}${node.attributes?.includes('class') ? `.${node.attributes[node.attributes.indexOf('class') + 1]}` : ''}`
      ] = shown;
    }
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
  }
  const forcedMs = Math.round(performance.now() - t);
  const t2 = performance.now();
  const hovered = {};
  for (const sel of ['.menu span', '.has-tip', '#more', '#opendlg']) {
    await p.hover(sel);
    const shown = (await visibleText()).filter((x) => !base.has(x));
    if (shown.length) hovered[sel] = shown;
    await p.mouse.move(890, 690);
  }
  results.R3_hover = {
    forcedHover: { elementsTried: nodeIds.length, ms: forcedMs, revealed: forced },
    realHover: { ms: Math.round(performance.now() - t2), revealed: hovered },
  };
  await c.close();
}

// ---------- R4: Vue internals, development and production builds ----------
{
  const out = {};
  for (const build of ['dev', 'prod']) {
    const c = await browser.newContext();
    const p = await c.newPage();
    await p.goto(`${BASE}${build === 'prod' ? '?prod' : ''}`);
    await p.waitForSelector('#vbtn');
    out[build] = await p.evaluate(() => {
      const el = document.getElementById('vbtn');
      const inst = el.__vueParentComponent;
      const reg = (i) => {
        const parentComps = i?.parent?.type?.components ?? i?.appContext?.components ?? {};
        return Object.keys(parentComps).find((k) => parentComps[k] === i.type) ?? i?.type?.name ?? null;
      };
      const vei = Object.getOwnPropertySymbols(el).find((x) => String(x) === 'Symbol(_vei)');
      // production: walk the app's own vnode tree from the root to the element
      const app = document.getElementById('vapp').__vue_app__;
      let viaRoot = null;
      const walk = (vn, comp) => {
        if (!vn || viaRoot) return;
        if (vn.el === el)
          viaRoot = {
            componentName: comp ? reg(comp) : null,
            stateKeys: Object.keys(comp?.data ?? {}),
            handlers: Object.keys(vn.props ?? {}).filter((k) => /^on[A-Z]/.test(k)),
          };
        if (vn.component) walk(vn.component.subTree, vn.component);
        if (Array.isArray(vn.children)) for (const ch of vn.children) walk(ch, comp);
      };
      walk(app?._instance?.subTree, app?._instance);
      return {
        hasInstance: !!inst,
        componentName: inst ? reg(inst) : null,
        stateKeys: inst ? Object.keys(inst.data ?? {}) : [],
        handlers: vei ? Object.keys(el[vei]) : [],
        viaAppRoot: viaRoot,
        devtoolsHook: typeof window.__VUE_DEVTOOLS_GLOBAL_HOOK__,
        appOnRoot: !!document.getElementById('vapp').__vue_app__,
      };
    });
    await c.close();
  }
  results.R4_vue = out;
}

// ---------- R5: break one REST call at a time ----------
{
  const visible = (p) =>
    p.evaluate(
      (skip) =>
        [...document.querySelectorAll('body *')]
          .filter((e) => e.checkVisibility() && !e.children.length && !skip.includes(e.id))
          .map((e) => e.textContent.trim())
          .filter(Boolean),
      UNSTABLE,
    );
  const shot = async () => {
    const c = await browser.newContext();
    const p = await c.newPage();
    await p.goto(BASE);
    await p.waitForTimeout(400);
    const v = await visible(p);
    await c.close();
    return v;
  };
  broken = null;
  const base = await shot();
  const deps = {};
  for (const api of ['/api/user', '/api/orders']) {
    broken = api;
    const v = new Set(await shot());
    deps[api] = base.filter((x) => !v.has(x));
  }
  broken = null;
  results.R5_data_dependencies = deps;
}

await browser.close();
srv.close();
console.log(JSON.stringify(results, null, 1));
