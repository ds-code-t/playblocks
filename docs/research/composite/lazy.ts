// How lazy the composite can get (2026-12-04): frames captured in parallel, a "nothing changed"
// check between steps, and the share of a big page a person can see (the viewport).
import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
import { capturePage } from '../../../src/driver/capture.ts';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const med = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const time = async (fn: () => Promise<unknown>, n = 7) => { const xs: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(); xs.push(performance.now() - t); } return Math.round(med(xs) * 10) / 10; };
const opts = (prefix: string) => ({ prefix, offsetX: 0, offsetY: 0, maxHits: 500 });
const out: Record<string, unknown> = {};
await page.goto('http://127.0.0.1:47811/'); await page.waitForTimeout(800);
const frames = page.frames();
out.frames = frames.length;
out['every frame one after another (ms)'] = await time(async () => { for (const f of frames) await f.evaluate(capturePage, opts('x')).catch(() => {}); });
out['every frame at once (ms)'] = await time(() => Promise.all(frames.map((f) => f.evaluate(capturePage, opts('x')).catch(() => {}))));
// A change counter kept by a MutationObserver: reading it is all a step pays when nothing changed.
await page.evaluate(() => { (window as any).__pbGen = 0; new MutationObserver(() => (window as any).__pbGen++).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); });
out['"did anything change?" check (ms)'] = await time(() => page.evaluate(() => (window as any).__pbGen));
// The big page: how much of it is in the viewport.
await page.setContent(`<!doctype html><table>${Array.from({ length: 3000 }, (_, i) => `<tr><td>Row ${i}</td><td><input aria-label="Qty ${i}"></td><td><button>Edit ${i}</button></td></tr>`).join('')}</table>`);
out['big page: elements in the viewport'] = await page.evaluate(() => { let n = 0; for (const e of document.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && r.width && r.height) n++; } return `${n} of ${document.querySelectorAll('*').length}`; });
out['big page: whole capture (ms)'] = await time(() => page.evaluate(capturePage, { ...opts(''), maxHits: 2000 }));
console.log(JSON.stringify(out, null, 1));
await browser.close();
