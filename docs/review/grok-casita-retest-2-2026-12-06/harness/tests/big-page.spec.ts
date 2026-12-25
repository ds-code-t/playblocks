// Part 4. 20,000 rows, clicks of the 100th through the 1000th Go button.
// Test timeout 180000 ms. Trace comes from the project config (default, then trace off).
import { createServer } from 'node:http';
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const html = `<!doctype html><title>none</title><table>${Array.from({ length: 20000 }, (_, i) => {
  const row = i + 1;
  return `<tr><td>Row ${row}</td><td><button onclick="document.title='Row ${row}'">Go</button></td></tr>`;
}).join('')}</table>`;

const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
});
const ready = new Promise((ok) => server.listen(0, '127.0.0.1', ok));

test('ten clicks on a page of 20,000 rows', async ({ page }) => {
  test.setTimeout(180_000);
  await ready;
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  console.log(`BIG PAGE ${url}`);
  await pb(`go to "${url}"`);
  for (const n of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
    await pb(`click the ${n}th "Go" Button`);
    await expect(page).toHaveTitle(`Row ${n}`, { timeout: 5000 });
    console.log(`HIT Row ${n}`);
  }
});

test.afterAll(() => {
  server.close();
});
