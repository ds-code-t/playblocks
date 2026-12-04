import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1000, height: 1600 } });
// The top window's own capture listeners: what a person's input looks like from there.
await page.addInitScript(() => {
  (window as any).__seen = [];
  for (const t of ['click', 'keydown'])
    window.addEventListener(t, (e) => (window as any).__seen.push({ t, target: (e.target as Element).id || (e.target as Element).tagName, path0: (e.composedPath()[0] as Element).tagName, x: (e as MouseEvent).clientX }), true);
});
await page.goto('http://127.0.0.1:47811/'); await page.waitForTimeout(1200);
const main = await page.context().newCDPSession(page);
await main.send('DOM.enable'); await main.send('Runtime.enable');
const find = (node: any, pred: (n: any) => boolean): any => {
  if (pred(node)) return node;
  for (const k of ['children', 'shadowRoots']) for (const c of node[k] ?? []) { const r = find(c, pred); if (r) return r; }
  if (node.contentDocument) return find(node.contentDocument, pred);
  return undefined;
};
const attr = (n: any, a: string) => { const i = (n.attributes ?? []).indexOf(a); return i >= 0 ? n.attributes[i + 1] : undefined; };
const byText = (root: any, text: string) => find(root, (n) => n.nodeName === 'BUTTON' && n.children?.some((c: any) => c.nodeValue === text));
const byLabel = (root: any, label: string) => find(root, (n) => attr(n, 'aria-label') === label);
const center = async (s: any, backendNodeId: number) => { const { model } = await s.send('DOM.getBoxModel', { backendNodeId }); const q = model.content; return { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2 }; };
const read = async (s: any, backendNodeId: number, fn: string) => { const { object } = await s.send('DOM.resolveNode', { backendNodeId }); const r = await s.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: fn, returnByValue: true }); return r.result.value; };
const results: Record<string, unknown> = {};
const doc = (await main.send('DOM.getDocument', { depth: -1, pierce: true })).root;
// A. Closed shadow: click and type by position, read back through DevTools.
for (const name of ['Closed shadow btn', 'Nested closed btn', 'Decl closed btn', 'InShadow closed btn', 'Same closed btn']) {
  const n = byText(doc, name);
  if (!n) { results[name] = 'not in tree'; continue; }
  const c = await center(main, n.backendNodeId);
  const hit = await main.send('DOM.getNodeForLocation', { x: Math.round(c.x), y: Math.round(c.y), includeUserAgentShadowDOM: false });
  await page.mouse.click(c.x, c.y);
  results[name] = { center: c, hitTestIsIt: hit.backendNodeId === n.backendNodeId || hit.backendNodeId === n.children?.[0]?.backendNodeId, clicked: await read(main, n.backendNodeId, 'function(){return this.dataset.hit||null}') };
}
{
  const f = byLabel(doc, 'Closed field'); const c = await center(main, f.backendNodeId);
  await page.mouse.click(c.x, c.y); await page.keyboard.type('typed in closed');
  results['Closed field typing'] = await read(main, f.backendNodeId, 'function(){return this.value}');
}
results['top listener saw'] = await page.evaluate(() => (window as any).__seen.slice(0, 3));
// B. Out-of-process frames (sandbox without scripts, cross origin): own session, frame-relative coordinates.
for (const [fid, label, kind] of [['sbnone', 'Sandbox none', 'checkbox'], ['cross', 'Cross closed btn', 'button']] as const) {
  const frameEl = byText(doc, '__none__') ?? find(doc, (n) => attr(n, 'id') === fid);
  const box = (await main.send('DOM.getBoxModel', { backendNodeId: frameEl.backendNodeId })).model.content;
  const fr = await page.$(`#${fid}`).then((h) => h!.contentFrame());
  const s = await page.context().newCDPSession(fr!);
  await s.send('DOM.enable'); await s.send('Runtime.enable');
  const d = (await s.send('DOM.getDocument', { depth: -1, pierce: true })).root;
  const n = kind === 'checkbox' ? byLabel(d, label) : byText(d, label);
  const c = await center(s, n.backendNodeId);
  // Is the box in the frame's own coordinates or the page's?
  const inPage = c.x > box[0] && c.y > box[1];
  const x = inPage ? c.x : c.x + box[0] + 1, y = inPage ? c.y : c.y + box[1] + 1;
  const topHit = await main.send('DOM.getNodeForLocation', { x: Math.round(x), y: Math.round(y) });
  const innerHit = await s.send('DOM.getNodeForLocation', { x: Math.round(x - (inPage ? 0 : box[0] + 1)), y: Math.round(y - (inPage ? 0 : box[1] + 1)) }).catch((e: Error) => ({ err: e.message }));
  // A listener installed from outside, in an isolated world, before the click.
  const world = await s.send('Page.createIsolatedWorld', { frameId: (await s.send('Page.getFrameTree')).frameTree.frame.id, worldName: 'pbrec', grantUniveralAccess: true }).catch((e: Error) => ({ err: e.message }));
  let listen: unknown = 'no world';
  if ((world as any).executionContextId) {
    listen = await s.send('Runtime.evaluate', { contextId: (world as any).executionContextId, expression: `window.__got=[];document.addEventListener('click',e=>window.__got.push((e.target.getAttribute&&e.target.getAttribute('aria-label'))||e.target.textContent),true);'ok'`, returnByValue: true }).then((r: any) => r.result.value ?? r.exceptionDetails?.text).catch((e: Error) => e.message);
  }
  await page.mouse.click(x, y);
  const got = (world as any).executionContextId ? await s.send('Runtime.evaluate', { contextId: (world as any).executionContextId, expression: 'JSON.stringify(window.__got)', returnByValue: true }).then((r: any) => r.result.value).catch((e: Error) => e.message) : null;
  results[`frame ${fid}`] = { inPageCoords: inPage, topHitIsIframe: topHit.backendNodeId === frameEl.backendNodeId, innerHitIsIt: (innerHit as any).backendNodeId === n.backendNodeId || (innerHit as any).backendNodeId === n.children?.[0]?.backendNodeId, isolatedWorld: (world as any).err ?? 'made', listenerInstall: listen, listenerGot: got,
    state: await read(s, n.backendNodeId, kind === 'checkbox' ? 'function(){return this.checked}' : 'function(){return this.dataset.hit||null}').catch((e: Error) => 'read failed: ' + e.message) };
}
// C. Playwright's own evaluate in the sandbox-without-scripts frame: does a listener it adds fire?
{
  const fr = await page.$('#sbnone').then((h) => h!.contentFrame());
  const r = await fr!.evaluate(() => { (window as any).__pw = []; document.addEventListener('input', (e) => (window as any).__pw.push((e.target as HTMLInputElement).value), true); return 'installed'; }).catch((e: Error) => 'evaluate failed: ' + e.message.slice(0, 80));
  await fr!.locator('input[aria-label="Sandbox none field"]').click(); await page.keyboard.type('ab');
  results['playwright evaluate in no-script frame'] = { r, got: await fr!.evaluate(() => (window as any).__pw).catch((e: Error) => e.message.slice(0, 80)) };
}
// D. Canvas: the hit test gives the canvas; the click reaches it.
{
  const n = find(doc, (x) => attr(x, 'id') === 'cv'); const c = await center(main, n.backendNodeId);
  await page.mouse.click(c.x - 40, c.y);
  results.canvas = { hit: await read(main, n.backendNodeId, 'function(){return this.dataset.hit}') };
}
console.log(JSON.stringify(results, null, 1));
await browser.close();
