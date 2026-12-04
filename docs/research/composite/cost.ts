// What a composite snapshot costs per step, against Playwright's own locators (2026-12-04).
// Run from this folder with the demo server on 47900 and the obscured fixture on 47811.
import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
import { BrowserDriver } from '../../../src/driver-browser/index.ts';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const big = `<!doctype html><title>Big</title><table>${Array.from({ length: 3000 }, (_, i) => `<tr><td>Row ${i}</td><td><input aria-label="Qty ${i}"></td><td><button>Edit ${i}</button></td></tr>`).join('')}</table>`;
const med = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const time = async (fn: () => Promise<unknown>, n = 7) => { const xs: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(); xs.push(performance.now() - t); } return Math.round(med(xs) * 10) / 10; };
const rows: Record<string, unknown>[] = [];
for (const [name, go, target] of [
  ['demo kitchen page', () => page.goto('http://127.0.0.1:47900/kitchen.html'), 'Submit'],
  ['obscured fixture (frames, shadows)', () => page.goto('http://127.0.0.1:47811/'), 'Top btn'],
  ['3000-row table (12k elements)', () => page.setContent(big), 'Edit 2999'],
] as const) {
  await go(); await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page);
  const driver = new BrowserDriver(page);
  const elements = await page.evaluate(() => document.querySelectorAll('*').length);
  rows.push({
    page: name,
    elements,
    'our composite (BrowserDriver.snapshot)': await time(() => driver.snapshot()),
    'CDP DOMSnapshot': await time(() => cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] })),
    'CDP DOM.getDocument pierce': await time(() => cdp.send('DOM.getDocument', { depth: -1, pierce: true })),
    'CDP full accessibility tree': await time(() => cdp.send('Accessibility.getFullAXTree')),
    'screenshot (viewport)': await time(() => page.screenshot()),
    'Playwright getByRole count': await time(() => page.getByRole('button', { name: target }).count()),
    'Playwright getByRole boundingBox': await time(() => page.getByRole('button', { name: target }).first().boundingBox()),
  });
}
console.log(JSON.stringify(rows, null, 1));
await browser.close();
