// One capture per page per moment: reused within a phrase while nothing changed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { newMoment, pageCapture } from './capture.ts';

test('a capture is reused until the page changes or a new phrase starts', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<input id="a"><button>Go</button>');
    const a = await pageCapture(page);
    assert.equal(a.reused, false);
    const b = await pageCapture(page);
    assert.equal(b.reused, true);
    assert.equal(b.file, a.file);
    await page.fill('#a', 'typed'); // input: no DOM mutation, but the counter hears it
    assert.equal((await pageCapture(page)).reused, false);
    assert.equal((await pageCapture(page)).reused, true);
    await page.evaluate(() => document.body.append('more'));
    assert.equal((await pageCapture(page)).reused, false);
    newMoment();
    assert.equal((await pageCapture(page)).reused, false, 'a new phrase captures again');
  } finally {
    await browser.close();
  }
});

test('a still page is read once while the stamp holds, and every change a check can depend on reads it again', async (t) => {
  const { createServer } = await import('node:http');
  const serve = (html: string) =>
    new Promise<{ close: () => void; port: number }>((resolve) => {
      const server = createServer((_q, r) => {
        r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        r.end(html);
      });
      server.listen(0, '127.0.0.1', () =>
        resolve({ close: () => server.close(), port: (server.address() as { port: number }).port }),
      );
    });
  const child = await serve('<!doctype html><p id="t">first</p>');
  // 127.0.0.1 and localhost are different sites, so the frame runs in a process of its own.
  const parent = await serve(`<!doctype html>
    <input id="a"><input id="c" type="checkbox">
    <select id="s"><option>One</option><option>Two</option></select>
    <p id="p" aria-describedby="x">text</p>
    <div id="open"></div><div id="closed"></div>
    <iframe src="http://localhost:${child.port}/"></iframe>
    <div style="height:3000px"></div>
    <script>
      const o = document.getElementById('open').attachShadow({ mode: 'open' });
      o.innerHTML = '<p id="in">inside</p>';
      window.__closed = document.getElementById('closed').attachShadow({ mode: 'closed' });
      window.__closed.innerHTML = '<p id="in">inside</p>';
    </script>`);
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    await browser.close();
    child.close();
    parent.close();
  });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${parent.port}/`);
  const frame = page.frames().find((f) => f.url().includes(`localhost:${child.port}`));
  assert.ok(frame, 'the cross-site frame loaded');
  newMoment();
  await pageCapture(page);
  // Nothing changes: the read is kept past the moment a stamp from outside alone would allow.
  await page.waitForTimeout(1200);
  assert.equal((await pageCapture(page)).reused, true, 'a still page is read once');
  type P = import('@playwright/test').Page;
  const changes: [string, (p: P) => Promise<unknown>][] = [
    ['typing', (p) => p.locator('#a').pressSequentially('ab')],
    ['ticking', (p) => p.locator('#c').click()],
    ['choosing', (p) => p.locator('#s').selectOption('Two')],
    ['scrolling', (p) => p.mouse.wheel(0, 300)],
    [
      'a change inside an open shadow root',
      (p) => p.evaluate(() => (document.getElementById('open')!.shadowRoot!.firstChild!.textContent = 'new')),
    ],
    [
      'a change inside a closed shadow root',
      (p) =>
        p.evaluate(
          () => ((window as unknown as { __closed: ShadowRoot }).__closed.firstChild!.textContent = 'new'),
        ),
    ],
    [
      'a change inside a cross-site frame',
      () => frame.evaluate(() => (document.getElementById('t')!.textContent = 'second, and longer')),
    ],
    [
      'an attribute nothing draws',
      (p) => p.evaluate(() => document.getElementById('p')!.setAttribute('aria-describedby', 'y')),
    ],
    [
      'an attribute nothing draws inside an open shadow root',
      (p) =>
        p.evaluate(() =>
          (document.getElementById('open')!.shadowRoot!.firstChild as Element).setAttribute(
            'aria-describedby',
            'y',
          ),
        ),
    ],
  ];
  for (const [name, change] of changes) {
    await change(page);
    await page.waitForTimeout(150);
    assert.equal((await pageCapture(page)).reused, false, `${name} reads the page again`);
    assert.equal((await pageCapture(page)).reused, true, `after ${name}, the still page is kept`);
  }
  // The cap is a safety net: past it the page is read again, changed or not.
  await page.waitForTimeout(3200);
  assert.equal((await pageCapture(page)).reused, false, 'past the cap the page is read again');
});
