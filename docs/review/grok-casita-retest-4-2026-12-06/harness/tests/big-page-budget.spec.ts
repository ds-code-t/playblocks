// Part 4, second run. Same 20,000-row page with the step budget set under one find,
// so the over-budget line has to appear. The held line is still one line for the page.
import { createServer } from 'node:http';
import { expect } from '@playwright/test';
import { pb, settings, test } from 'playblocks';

const html = `<!doctype html><title>none</title><table>${Array.from({ length: 20000 }, (_, i) => {
  const row = i + 1;
  return `<tr><td>Row ${row}</td><td><button onclick="document.title='Row ${row}'">Go</button></td></tr>`;
}).join('')}</table>`;

const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
});
const ready = new Promise((ok) => server.listen(0, '127.0.0.1', ok));

test('ten clicks with a 300 ms step budget', async ({ page }) => {
  test.setTimeout(180_000);
  settings({ composite: { recipe: 'step', budgetMs: 300 } });
  await ready;
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  await pb(`go to "${url}"`);
  for (const n of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
    await pb(`click the ${n}th "Go" Button`);
    await expect(page).toHaveTitle(`Row ${n}`, { timeout: 5000 });
  }
});

test.afterAll(() => {
  server.close();
});
