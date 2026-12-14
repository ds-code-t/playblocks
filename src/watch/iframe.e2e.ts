// Cross-site frames and workers. Audits issues (a cookie, a CORS failure) are already
// mirrored onto the page session. A long task inside a cross-site iframe is not: it
// arrives only after that frame's own session starts a violations report. Chrome
// refuses the same report for a worker ("Violations are not supported for this target"),
// so the worker test uses an issue Chrome does emit.
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { detectBrowsers } from '../config/index.ts';
import { Watch } from './watch.ts';

function serve(html: string): Promise<{ server: Server; url: string }> {
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    r.end(html);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function chrome() {
  const { chromium } = await import('@playwright/test');
  const found = detectBrowsers()[0];
  return chromium.launch({
    headless: true,
    ...(found && found.channel !== 'chromium' ? { channel: found.channel } : {}),
  });
}

test('a cross-site iframe violation reaches the watch', async (t) => {
  const child = await serve(`<!doctype html><button id="go">Burn</button><script>
    document.getElementById('go').addEventListener('click', function () {
      document.cookie = 'pb=1; SameSite=None';
      const t0 = performance.now();
      while (performance.now() - t0 < 200) {}
    });
  </script>`);
  // 127.0.0.1 and localhost are different sites, so the iframe is out of process.
  // Two ports on 127.0.0.1 are the same site and share the page's DevTools session.
  const childSite = child.url.replace('127.0.0.1', 'localhost');
  const parent = await serve(`<!doctype html><title>Parent</title><iframe src="${childSite}"></iframe>`);
  const browser = await chrome();
  t.after(async () => {
    await browser.close().catch(() => {});
    child.server.close();
    parent.server.close();
  });
  const page = await browser.newPage();
  const w = new Watch();
  await w.attach(page);
  await page.goto(parent.url);
  const frame = page.frames().find((f) => f.url().startsWith(childSite));
  assert.ok(frame, 'the cross-site iframe loaded');
  const before = w.rows.length;
  await frame.click('#go');
  let hit = false;
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 100));
    // The row has to name the iframe's host. A log from the parent page does not close the gap.
    hit = w.rows.slice(before).some((r) => r.kind === 'log' && JSON.stringify(r).includes('localhost'));
    if (hit) break;
  }
  assert.ok(
    hit,
    `no iframe log row; rows: ${JSON.stringify(
      w.rows
        .slice(before)
        .filter((r) => r.kind === 'log' || r.kind === 'console')
        .slice(0, 12),
    )}`,
  );
});

test('a cross-site iframe long task reaches the watch', async (t) => {
  const child = await serve(`<!doctype html><button id="go">Burn</button><script>
    document.getElementById('go').addEventListener('click', function () {
      const t0 = performance.now();
      while (performance.now() - t0 < 250) {}
    });
  </script>`);
  const childSite = child.url.replace('127.0.0.1', 'localhost');
  const parent = await serve(`<!doctype html><iframe src="${childSite}"></iframe>`);
  const browser = await chrome();
  t.after(async () => {
    await browser.close().catch(() => {});
    child.server.close();
    parent.server.close();
  });
  const page = await browser.newPage();
  const w = new Watch();
  await w.attach(page);
  await page.goto(parent.url);
  const frame = page.frames().find((f) => f.url().startsWith(childSite));
  assert.ok(frame, 'the cross-site iframe loaded');
  await new Promise((r) => setTimeout(r, 200));
  const before = w.rows.length;
  await frame.click('#go');
  let hit = false;
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 100));
    hit = w.rows.slice(before).some((r) => r.kind === 'log' && r.sub === 'violation');
    if (hit) break;
  }
  assert.ok(
    hit,
    `no iframe violation; rows: ${JSON.stringify(
      w.rows
        .slice(before)
        .filter((r) => r.kind === 'log')
        .slice(0, 8),
    )}`,
  );
});

test('a worker issue reaches the watch', async (t) => {
  const api = await serve('ok');
  const apiSite = api.url.replace('127.0.0.1', 'localhost');
  const pageServer = await serve(`<!doctype html><button id="go">Go</button><script>
    document.getElementById('go').addEventListener('click', function () {
      const src = 'onmessage=function(){ fetch(${JSON.stringify(apiSite)}).catch(function(){}) }';
      const w = new Worker(URL.createObjectURL(new Blob([src])));
      w.postMessage(1);
    });
  </script>`);
  const browser = await chrome();
  t.after(async () => {
    await browser.close().catch(() => {});
    pageServer.server.close();
    api.server.close();
  });
  const page = await browser.newPage();
  const w = new Watch();
  await w.attach(page);
  await page.goto(pageServer.url);
  const before = w.rows.length;
  await page.click('#go');
  let hit = false;
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 100));
    hit = w.rows.slice(before).some((r) => r.kind === 'log' && JSON.stringify(r).includes('localhost'));
    if (hit) break;
  }
  assert.ok(
    hit,
    `no worker issue; rows: ${JSON.stringify(
      w.rows
        .slice(before)
        .filter((r) => r.kind === 'log')
        .slice(0, 8),
    )}`,
  );
});
