// The network, the clock and downloads in steps (Phase 52; pickleball's agent tools as the idea).
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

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
  // (A list saved with "save" goes in as one entry per item; $all reads them all back.)
  await pb('save "{{ [{"id": 1}, {"id": 2}] }}" as "orders"');
  await pb('when the page calls "/api/orders", answer with "{{$all(orders)}}"');
  await pb('click the "Load" Button, then ensure the "2 orders" Text is visible');
  await pb('when the page calls "**/api/pay", answer with status 503');
  await pb('click the "Pay" Button, then ensure the "pay 503" Text is visible');
  await pb('stop answering "/api/orders"');
  await pb('block requests to "/api/orders"');
  await pb('click the "Load" Button, then ensure the "offline" Text is visible');
});

test('wait for a request the phrase before makes, and keep its response', async () => {
  await pb('when the page calls "/api/orders", answer with "{{ [{"id": 7}] }}"');
  await pb('click the "Load" Button, then wait for the request to "/api/orders", then save it as "resp"');
  expect(resolve('{{resp.status}}')).toBe(200);
  expect(resolve('{{resp.body[0].id}}')).toBe(7);
});

test('go offline and online', async () => {
  await pb('go offline, then click the "Load" Button, then ensure the "offline" Text is visible');
  await pb('go online');
});

test("the page's clock: set, pause, move forward", async () => {
  await pb('set the clock to "2026-01-01T09:00:00Z"');
  await pb('click the "Now" Button, then ensure the "2026-01-01T09:00" Text is visible');
  await pb('move the clock forward 2 hours');
  await pb('click the "Now" Button, then ensure the "2026-01-01T11:00" Text is visible');
});

test('wait for the download the click starts, and keep the file', async () => {
  await pb('click the "Export" Link, then wait for the download, then save it as "file"');
  expect(resolve('{{file.name}}')).toBe('note.txt');
  expect(readFileSync(resolve('{{file.file}}') as string, 'utf8')).toBe('hello there');
});
