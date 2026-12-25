// Capture time of the light and agent recipes on a page of 20,000 rows.
// Times BrowserDriver.snapshot(RECIPES.light) and RECIPES.agent. PlayBlocks code is unchanged.
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../../../src/config/index.ts';
import { BrowserDriver } from '../../../src/driver-browser/index.ts';
import { RECIPES } from '../../../src/snapshot/index.ts';

const rows = 20000;
const html = `<!doctype html><title>20k</title><table>${Array.from({ length: rows }, (_, i) => `<tr><td>Row ${i}</td><td><button>Go</button></td></tr>`).join('')}</table>`;
const server = createServer((_q, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const ch = detectBrowsers()[0];
const browser = await chromium.launch({
  channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
});
const out = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('button');
  const driver = new BrowserDriver(page);
  const plan = [
    ['light', 1],
    ['agent', 1],
    ['step', 3],
    ['big-page', 3],
    ['failure', 3],
  ];
  for (const [name, times] of plan) {
    for (let i = 1; i <= times; i++) {
      const t = performance.now();
      const file = await driver.snapshot(RECIPES[name]);
      const ms = Math.round(performance.now() - t);
      out.push({
        recipe: name,
        run: i,
        ms,
        hits: RECIPES[name].hits,
        budgetMs: RECIPES[name].budgetMs ?? null,
        picture: Boolean(file.screenshot),
        htmlChars: file.html.length,
      });
      console.log(`${name} #${i} ${ms} ms html ${file.html.length} picture ${Boolean(file.screenshot)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
const dest = join(import.meta.dirname, 'raw', 'recipe-time.json');
writeFileSync(dest, JSON.stringify(out, null, 1));
console.log(dest);
