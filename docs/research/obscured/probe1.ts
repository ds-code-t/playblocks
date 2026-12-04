import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
import { BrowserDriver } from '../../../src/driver-browser/index.ts';
const URL0 = 'http://127.0.0.1:47811/';
const NAMES = ['Top btn','Open shadow btn','Closed shadow btn','Closed field','Nested closed btn','InShadow btn','InShadow closed btn',
 'Decl open btn','Decl closed btn','Decl closed field','Same btn','Same closed btn','Cross btn','Cross closed btn','Sandbox none','Sandbox none field',
 'Sandbox scripts btn','Sandbox same btn','Blank btn','Data btn','Deepest btn','Canvas btn','Svg link','Popover btn','Later btn'];
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1000, height: 1600 } });
await page.goto(URL0); await page.waitForTimeout(1200);
const out: Record<string, Record<string, unknown>> = Object.fromEntries(NAMES.map((n) => [n, {}]));
// 1. Playwright locators in every frame (open shadow pierced).
for (const f of page.frames()) {
  let names: string[] = [];
  try {
    names = [
      ...(await f.locator('button').allInnerTexts()),
      ...(await f.locator('input').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || ''))),
      ...(await f.locator('text=Svg link').count() ? ['Svg link'] : []),
    ];
  } catch (e) { console.log('frame eval failed', f.url().slice(0, 60), String(e).slice(0, 80)); }
  for (const n of names) if (out[n.trim()]) out[n.trim()].playwright = true;
}
// 2. Our capture.
const snap = await new BrowserDriver(page).snapshot();
for (const n of NAMES) out[n].capture = snap.html.includes(n);
// 3. CDP DOM pierce (main session) and per-OOPIF sessions.
const cdp = await page.context().newCDPSession(page);
const texts = (node: any, acc: string[] = []) => {
  if (node.nodeValue) acc.push(node.nodeValue.trim());
  if (node.attributes) for (let i = 0; i < node.attributes.length; i += 2) if (node.attributes[i] === 'aria-label') acc.push(node.attributes[i + 1]);
  for (const k of ['children', 'shadowRoots']) for (const c of node[k] ?? []) texts(c, acc);
  if (node.contentDocument) texts(node.contentDocument, acc);
  if (node.templateContent) texts(node.templateContent, acc);
  return acc;
};
const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
const mainTexts = texts(doc.root);
let oopTexts: string[] = [];
for (const f of page.frames()) {
  try { const s = await page.context().newCDPSession(f); const d = await s.send('DOM.getDocument', { depth: -1, pierce: true }); oopTexts.push(...texts(d.root).map((t) => `OOP:${t}`)); } catch {}
}
for (const n of NAMES) out[n].cdpPierce = mainTexts.includes(n) ? 'main' : oopTexts.includes(`OOP:${n}`) ? 'own session' : false;
// 4. DOMSnapshot.
const ds = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
for (const n of NAMES) out[n].domSnapshot = ds.strings.includes(n) || ds.strings.some((s: string) => s.trim() === n);
console.log(JSON.stringify(out, null, 0).replace(/\},/g, '},\n'));
await browser.close();
