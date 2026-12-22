// The network, the clock and downloads in steps (pickleball's agent tools as the idea).
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, profile, resolve, test } from 'playblocks';

const PAGE = `
<button id="load" onclick="fetch('https://shop.test/api/orders').then(r => r.json()).then(d => out.textContent = d.length + ' orders').catch(e => out.textContent = 'offline')">Load</button>
<button id="pay" onclick="fetch('https://shop.test/api/pay', { method: 'POST' }).then(r => out.textContent = 'pay ' + r.status)">Pay</button>
<button onclick="out.textContent = new Date().toISOString().slice(0, 16)">Now</button>
<a href="data:text/plain,hello%20there" download="note.txt">Export</a>
<p id="out"></p>`;

test.beforeEach(async ({ page }) => {
  await page.setContent(PAGE);
});

test('answer the page with a value or a status; stop answering; block', async () => {
  // An answer made up changes what the app gets: the level anything, which a test says it may reach.
  profile({ level: 'anything' });
  // (A list saved with "save" goes in as one entry per item; $all reads them all back.)
  await pb('save {{[{"id": 1}, {"id": 2}]}} as "orders"');
  await pb('answer "/api/orders" with "{{$all(orders)}}"');
  await pb('click the "Load" Button, then ensure the "2 orders" Text is visible');
  await pb('answer "**/api/pay" with a "503" status');
  await pb('click the "Pay" Button, then ensure the "pay 503" Text is visible');
  await pb('stop answering "/api/orders"');
  await pb('block requests to "/api/orders"');
  await pb('click the "Load" Button, then ensure the "offline" Text is visible');
});

test('wait for a request the phrase before makes, and keep its response', async () => {
  profile({ level: 'anything' });
  await pb('answer "/api/orders" with {{[{"id": 7}]}}');
  await pb('click the "Load" Button, then wait for the "/api/orders" Request, then save it as "resp"');
  expect(resolve('{{resp.status}}')).toBe(200);
  expect(resolve('{{resp.body[0].id}}')).toBe(7);
});

test('go offline and online', async () => {
  await pb('go offline, then click the "Load" Button, then ensure the "offline" Text is visible');
  await pb('go online');
});

test("the page's clock: set, pause, move forward", async () => {
  // The page's clock is a script in the page's own world: this test says it may go that far.
  profile({ level: 'page' });
  await pb('set the Clock to "2026-01-01T09:00:00Z"');
  await pb('click the "Now" Button, then ensure the "2026-01-01T09:00" Text is visible');
  await pb('advance the Clock by 2 hours');
  await pb('click the "Now" Button, then ensure the "2026-01-01T11:00" Text is visible');
});

test('wait for the download the click starts, and keep the file', async () => {
  await pb('click the "Export" Link, then wait for the "note.txt" Download, then save it as "file"');
  expect(resolve('{{file.name}}')).toBe('note.txt');
  expect(readFileSync(resolve('{{file.file}}') as string, 'utf8')).toBe('hello there');
});

test('wait for each of two files by its name, or for one that may not come', async ({ page }) => {
  await page.setContent(`<button onclick="document.querySelectorAll('a').forEach((a) => a.click())">Export all</button>
    <a href="data:text/plain,1" download="orders.csv"></a><a href="data:text/plain,2" download="users-7.csv"></a>`);
  await pb('click the "Export all" Button, then wait for the "users-*.csv" Download, then save it as "users"');
  expect(resolve('{{users.name}}')).toBe('users-7.csv');
  await pb(
    'click the "Export all" Button, then wait for the "users-7.csv" Download, then wait for the "orders.csv" Download, then save it as "orders"',
  );
  expect(resolve('{{orders.name}}')).toBe('orders.csv');
  await pb('click the "Export all" Button, then wait for the "stock.csv" Download or 1 second, then save it as "stock"');
  expect(resolve('{{stock}}')).toBe(false);
});
