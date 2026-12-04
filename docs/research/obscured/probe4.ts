import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1000, height: 1600 } });
await page.goto('http://127.0.0.1:47811/'); await page.waitForTimeout(1200);
const out: Record<string, unknown> = {};
const world = async (s: any) => {
  const ft = (await s.send('Page.getFrameTree')).frameTree.frame.id;
  return (await s.send('Page.createIsolatedWorld', { frameId: ft, worldName: 'pbshield', grantUniveralAccess: true })).executionContextId;
};
const SHIELD = `for(const t of ['pointerdown','mousedown','mouseup','click','keydown','beforeinput','input'])window.addEventListener(t,e=>{e.preventDefault();e.stopImmediatePropagation()},{capture:true,passive:false});'on'`;
// 1. A shield from an isolated world, in a frame with page scripts (its onclick) and in one without.
for (const [id, sel, check] of [['sbscripts', 'button', 'function(){return this.dataset.hit||"0"}'], ['sbnone', 'input[type=checkbox]', 'function(){return this.checked}']] as const) {
  const fr = await page.$(`#${id}`).then((h) => h!.contentFrame());
  const s = await page.context().newCDPSession(fr!);
  await s.send('Page.enable'); await s.send('Runtime.enable'); await s.send('DOM.enable');
  const ctx = await world(s);
  await s.send('Runtime.evaluate', { contextId: ctx, expression: SHIELD });
  const box = await fr!.locator(sel).boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const d = (await s.send('DOM.getDocument', { depth: -1 })).root;
  const { nodeId } = await s.send('DOM.querySelector', { nodeId: d.nodeId, selector: sel });
  const { object } = await s.send('DOM.resolveNode', { nodeId });
  out[`shield from isolated world in ${id}`] = (await s.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: check, returnByValue: true })).result.value;
}
// 2. Reading inside closed shadows from our own world: DevTools hands each closed root to the
// world as a property only that world sees; a walker there then descends like an open root.
const main = await page.context().newCDPSession(page);
await main.send('DOM.enable'); await main.send('Page.enable');
const ctx = await world(main);
const doc = (await main.send('DOM.getDocument', { depth: -1, pierce: true })).root;
const closed: any[] = [];
(function walk(n: any) { for (const r of n.shadowRoots ?? []) { if (r.shadowRootType === 'closed') closed.push(r); walk(r); } for (const c of n.children ?? []) walk(c); if (n.contentDocument && false) walk(n.contentDocument); })(doc);
for (const r of closed) {
  const { object } = await main.send('DOM.resolveNode', { backendNodeId: r.backendNodeId, executionContextId: ctx });
  await main.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: `function(){ (window.__roots ||= new WeakMap()).set(this.host, this) }` });
}
const walked = (await main.send('Runtime.evaluate', { contextId: ctx, returnByValue: true, expression: `(() => { const names = []; const root = (el) => el.shadowRoot || (window.__roots && window.__roots.get(el));
  const walk = (n) => { for (const c of n.children || []) { if (c.tagName === 'BUTTON') names.push(c.textContent); const r = root(c); if (r) walk(r); walk(c); } };
  walk(document); return names; })()` })).result.value;
out['closed roots handed to our world'] = closed.length;
out['buttons a walker in our world sees'] = walked;
// 3. The page cannot see what our world added: its own view of the closed host.
out['page sees __roots'] = await page.evaluate(() => typeof (window as any).__roots);
console.log(JSON.stringify(out, null, 1));
await browser.close();
