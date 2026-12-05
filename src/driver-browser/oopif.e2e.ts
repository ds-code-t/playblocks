// Cross-origin frames (composite rebuild C8): Chromium puts a frame from another site in its own
// process. The capture must still see inside it, through Playwright's frame list.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { queryOne, Snapshot } from '../snapshot/index.ts';
import { BrowserDriver } from './index.ts';

test('a cross-origin (out-of-process) frame is captured, with its own refs and offset', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    if (req.url === '/inner') res.end('<button>Inside the other site</button>');
    else {
      const port = (server.address() as AddressInfo).port;
      res.end(
        `<h1>Outer</h1><iframe src="http://localhost:${port}/inner" style="width:300px;height:80px;margin-top:40px"></iframe>`,
      );
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: ['--site-per-process'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.frameLocator('iframe').locator('button').waitFor();
  const file = await new BrowserDriver(page).snapshot();
  const snap = new Snapshot(file);
  const b = queryOne(snap, 'the "Inside the other site" Button');
  assert.match(b.ref, /^f\d+n\d+$/);
  assert.ok(b.box!.y >= 40, 'offset by the frame');
  assert.equal(file.frames?.length, 1);
});
