import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1000, height: 1600 } });
const main = await page.context().newCDPSession(page);
await main.send('Page.enable'); await main.send('DOM.enable'); await main.send('Runtime.enable');
// An isolated-world script on every new document of the main frame and its same-process frames.
const SRC = `window.__rec=[];for(const t of ['click','keydown','input'])document.addEventListener(t,e=>{const p=e.composedPath()[0];window.__rec.push(t+':'+(p.getAttribute&&p.getAttribute('aria-label')||p.textContent||p.tagName).slice(0,30)+(e.key?':'+e.key:''))},true);`;
await main.send('Page.addScriptToEvaluateOnNewDocument', { source: SRC, worldName: 'pbrec', runImmediately: true });
await page.goto('http://127.0.0.1:47811/'); await page.waitForTimeout(1200);
const ctxs: any[] = [];
main.on('Runtime.executionContextCreated', (e: any) => ctxs.push(e.context));
await main.send('Runtime.disable'); await main.send('Runtime.enable'); await page.waitForTimeout(200);
const recIn = async (s: any, list: any[], frameId?: string) => {
  const c = list.find((x) => x.name === 'pbrec' && (!frameId || x.auxData?.frameId === frameId));
  if (!c) return 'no pbrec world';
  return (await s.send('Runtime.evaluate', { contextId: c.id, expression: 'JSON.stringify(window.__rec)', returnByValue: true })).result.value;
};
const out: Record<string, unknown> = {};
// 1. Closed shadow: the isolated world's document listener, composedPath()[0].
const doc = (await main.send('DOM.getDocument', { depth: -1, pierce: true })).root;
const findT = (n: any, p: (n: any) => boolean): any => { if (p(n)) return n; for (const k of ['children', 'shadowRoots']) for (const c of n[k] ?? []) { const r = findT(c, p); if (r) return r; } };
const ctr = async (n: any) => { const q = (await main.send('DOM.getBoxModel', { backendNodeId: n.backendNodeId })).model.content; return [(q[0] + q[4]) / 2, (q[1] + q[5]) / 2]; };
const cbtn = await ctr(findT(doc, (n) => n.nodeName === 'BUTTON' && n.children?.some((c: any) => c.nodeValue === 'Closed shadow btn')));
const cfield = await ctr(findT(doc, (n) => (n.attributes ?? []).includes('Closed field')));
await page.mouse.click(cbtn[0], cbtn[1]);
const tree = (await main.send('Page.getFrameTree')).frameTree;
out['main isolated world, click in closed shadow'] = await recIn(main, ctxs, tree.frame.id);
// 2. Same thing but on the closed root itself.
const host = (function f(n: any): any { if ((n.attributes ?? []).join(' ').includes('id closed')) return n; for (const k of ['children']) for (const c of n[k] ?? []) { const r = f(c); if (r) return r; } })(doc);
const rootNode = host.shadowRoots[0];
const mainWorld = ctxs.find((x) => x.name === 'pbrec' && x.auxData?.frameId === tree.frame.id);
const { object } = await main.send('DOM.resolveNode', { backendNodeId: rootNode.backendNodeId, executionContextId: mainWorld.id });
await main.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: `function(){window.__root=[];this.addEventListener('click',e=>window.__root.push(e.target.textContent),true)}` });
await page.mouse.click(cbtn[0], cbtn[1]);
out['listener on the closed root (via DevTools)'] = (await main.send('Runtime.evaluate', { contextId: mainWorld.id, expression: 'JSON.stringify(window.__root)', returnByValue: true })).result.value;
out.shadowRootType = rootNode.shadowRootType;
// 3. Keys in the closed field.
const field = await page.evaluate(() => 0);
await main.send('Runtime.evaluate', { contextId: mainWorld.id, expression: 'window.__rec.length=0' });
await page.mouse.click(cfield[0], cfield[1]); await page.keyboard.type('xy');
out['keys typed in closed field, seen in main world'] = await recIn(main, ctxs, tree.frame.id);
// 4. Same-process frames: did the new-document script run there (blank, data, deep, same)?
const kids = (t: any): any[] => [t, ...(t.childFrames ?? []).flatMap(kids)];
for (const f of kids(tree).slice(1)) out[`frame ${f.frame.url.slice(0, 40)} has pbrec`] = !!ctxs.find((x) => x.name === 'pbrec' && x.auxData?.frameId === f.frame.id);
// 5. Out-of-process frames need their own session: the no-script sandbox after a reload of that frame.
const fr = await page.$('#sbnone').then((h) => h!.contentFrame());
const s = await page.context().newCDPSession(fr!);
await s.send('Page.enable'); await s.send('Runtime.enable');
await s.send('Page.addScriptToEvaluateOnNewDocument', { source: SRC, worldName: 'pbrec', runImmediately: true });
const sctx: any[] = []; s.on('Runtime.executionContextCreated', (e: any) => sctx.push(e.context));
await page.evaluate(() => { const f = document.getElementById('sbnone') as HTMLIFrameElement; f.srcdoc = f.srcdoc + '<p>again</p>'; });
await page.waitForTimeout(800);
const fr2 = await page.$('#sbnone').then((h) => h!.contentFrame());
const s2 = await page.context().newCDPSession(fr2!).catch(() => s);
await s2.send('Runtime.enable'); const s2ctx: any[] = []; s2.on('Runtime.executionContextCreated', (e: any) => s2ctx.push(e.context));
await s2.send('Runtime.disable'); await s2.send('Runtime.enable'); await page.waitForTimeout(200);
await fr2!.locator('input[aria-label="Sandbox none field"]').click(); await page.keyboard.type('zz');
out['no-script frame after its reload: same session?'] = s2 === s;
out['no-script frame after its reload, recorded'] = await recIn(s2, [...sctx, ...s2ctx]);
console.log(JSON.stringify(out, null, 1));
await browser.close();
