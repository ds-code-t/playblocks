// A real page watched: console, page errors with stacks, network joined by id, a failed request, a
// dialog, the person's own (trusted) clicks and typing pushed at once, and DOM changes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { diagnose, Watch } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('a watched page reports what happened, as rows an agent can filter', async () => {
  const page = await browser.newPage();
  await page.route('**/api/**', (r) =>
    r.request().url().includes('broken') ? r.abort() : r.fulfill({ status: 500, body: '{"error":"no"}' }),
  );
  await page.goto('data:text/html,<p>start</p>');
  const w = new Watch();
  await w.attach(page);
  await page.setContent(`
    <label>Name <input id="n"></label><button id="b" onclick="document.body.append(document.createElement('div'));fetch('https://shop.test/api/orders?token=abc')">Buy</button>
    <script>console.warn('slow start'); setTimeout(() => { throw new Error('kaboom') }, 10); fetch('https://shop.test/api/broken').catch(() => {});</script>`);
  await page.waitForTimeout(300);
  const before = w.seq;
  // The person types and clicks (trusted events): rows arrive at once.
  const waiting = w.wait({ since: before, human: true, match: '"sub":"click"' }, 3000);
  await page.click('#n');
  const first = await waiting;
  assert.equal(first.rows[0].sub, 'click');
  await page.keyboard.type('Ada');
  await page.click('#b');
  await page.waitForTimeout(800);
  const rows = w.read({ limit: 500 }).rows;
  const has = (pred: (r: (typeof rows)[number]) => boolean, what: string) => assert.ok(rows.some(pred), what);
  has((r) => r.kind === 'console' && r.level === 'warn' && r.text === 'slow start', 'console warning');
  has(
    (r) => r.kind === 'error' && String(r.text).includes('kaboom') && Array.isArray(r.stack),
    'page error with stack',
  );
  has((r) => r.kind === 'net' && r.sub === 'failed', 'a failed request');
  has((r) => r.kind === 'net' && r.sub === 'response' && r.status === 500, 'a 500 response');
  has(
    (r) => r.kind === 'net' && r.sub === 'request' && String(r.url).includes('token=%5Bredacted%5D'),
    'redacted token',
  );
  has((r) => r.kind === 'input' && r.sub === 'type' && r.chars === 3, 'typing summarised');
  has((r) => r.kind === 'input' && r.sub === 'click' && String(r.target).includes('Buy'), 'the click on Buy');
  has((r) => r.kind === 'dom' && Number(r.added) >= 1, 'a DOM change');
  // Script clicks are not the person.
  await page.evaluate(() => (document.querySelector('#b') as HTMLButtonElement).click());
  await page.waitForTimeout(300);
  assert.equal(w.read({ since: w.seq - 5, human: true }).rows.filter((r) => r.sub === 'click').length, 0);
  await page.close();
});

test('a one-time code typed by the person is redacted in the change row', async () => {
  const page = await browser.newPage();
  await page.goto('data:text/html,<p>start</p>');
  const w = new Watch();
  await w.attach(page);
  await page.setContent(`<label>One-time code <input id="otp" autocomplete="one-time-code" inputmode="numeric"></label>
    <label>PIN <input name="pin"></label><label>Note <input id="note"></label>`);
  await page.waitForTimeout(200);
  for (const [sel, text] of [
    ['#otp', '123456'],
    ['[name=pin]', '4321'],
    ['#note', 'hello'],
  ]) {
    await page.click(sel);
    await page.keyboard.type(text);
    await page.keyboard.press('Tab');
  }
  await page.waitForTimeout(400);
  const changes = w.read({ limit: 500 }).rows.filter((r) => r.kind === 'input' && r.sub === 'change');
  const dump = JSON.stringify(changes);
  assert.ok(!dump.includes('123456') && !dump.includes('4321'), dump);
  assert.ok(
    changes.some((r) => String(r.target).includes('#otp') && r.value === '[redacted]'),
    dump,
  );
  // Ordinary fields keep their value (intended).
  assert.ok(
    changes.some((r) => r.value === 'hello'),
    dump,
  );
  await page.close();
});

test('a site with no icon, which the browser asks for by itself, is no error of the page; a file the page asks for is', async (t) => {
  const server = createServer((q, r) =>
    q.url === '/'
      ? r.writeHead(200, { 'content-type': 'text/html' }).end('<h1>Shop</h1><img src="/gone.png" alt="">')
      : r.writeHead(404).end(),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const page = await browser.newPage();
  t.after(() => page.close());
  const w = new Watch();
  await w.attach(page);
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  const lines = () =>
    w.rows.filter((r) => r.kind === 'console').map((r) => ({ level: r.level, where: String(r.where) }));
  for (let i = 0; i < 50 && lines().length < 2; i++) await page.waitForTimeout(100);
  const level = (file: string) => lines().find((l) => l.where.includes(file))?.level;
  assert.equal(level('/gone.png'), 'error', JSON.stringify(lines()));
  assert.equal(level('/favicon.ico'), 'info', JSON.stringify(lines()));
  const said = diagnose(w.rows);
  assert.match(said, /GET http.*gone\.png -> 404/);
  assert.equal(said.match(/Failed to load resource/g)?.length, 1, said);
});
