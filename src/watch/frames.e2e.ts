// EventSource frames, and the frame-size setting for WebSocket text.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { test } from 'node:test';
import { detectBrowsers } from '../config/index.ts';
import { Watch } from './watch.ts';

function chrome() {
  return import('@playwright/test').then(({ chromium }) => {
    const found = detectBrowsers()[0];
    return chromium.launch({
      headless: true,
      ...(found && found.channel !== 'chromium' ? { channel: found.channel } : {}),
    });
  });
}

test('an EventSource frame reaches the watch', async (t) => {
  const server = createServer((q: IncomingMessage, r: ServerResponse) => {
    if (q.url === '/events') {
      r.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      r.write('event: ping\ndata: hello-from-sse\n\n');
      return;
    }
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end('<!doctype html><script>new EventSource("/events");</script>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const browser = await chrome();
  t.after(async () => {
    await browser.close().catch(() => {});
    server.close();
  });
  const page = await browser.newPage();
  const w = new Watch({ frameBytes: 8 });
  await w.attach(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  let hit = false;
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 100));
    hit = w.rows.some((r) => r.kind === 'net' && r.sub === 'eventsource' && String(r.text).includes('hello'));
    if (hit) break;
  }
  const row = w.rows.find((r) => r.kind === 'net' && r.sub === 'eventsource');
  assert.ok(hit, JSON.stringify(w.rows.filter((r) => r.kind === 'net').slice(0, 8)));
  assert.ok(String(row?.text).length <= 8);
});

test('a WebSocket frame keeps only the configured number of characters', async (t) => {
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end('<!doctype html><script>new WebSocket("ws://" + location.host + "/ws");</script>');
  });
  server.on('upgrade', (req, socket: Socket) => {
    const key = String(req.headers['sec-websocket-key'] ?? '');
    const accept = createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    const payload = Buffer.from('abcdefghijklmnopqrstuvwxyz');
    socket.write(Buffer.concat([Buffer.from([0x81, payload.length]), payload]));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const browser = await chrome();
  t.after(async () => {
    await browser.close().catch(() => {});
    server.close();
  });
  const page = await browser.newPage();
  const w = new Watch({ frameBytes: 10 });
  await w.attach(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  let row: { text?: string; bytes?: number } | undefined;
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 100));
    row = w.rows.find((r) => r.kind === 'ws' && r.sub === 'received') as
      | { text?: string; bytes?: number }
      | undefined;
    if (row) break;
  }
  assert.ok(row, JSON.stringify(w.rows.filter((r) => r.kind === 'ws').slice(0, 6)));
  assert.equal(row.bytes, 26);
  assert.equal(row.text, 'abcdefghij');
});
