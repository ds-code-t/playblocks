// The embedded web graft: a desktop app's own page, captured through its
// DevTools port, replaces the accessibility tree's view of it. Here the "app" is Chrome with a
// DevTools port and the desktop tree is recorded, so the graft runs on any machine with Chrome.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
// The grammar, which reads the description the page is asked for by.
import '../steps/index.ts';
import { RecordedUiaBackend } from './backend.ts';
import { WindowsDriver } from './driver.ts';
import type { UiaNode } from './uia.ts';

test('a desktop app with a DevTools port: its page is grafted in and acted on through it', async (t) => {
  const port = 9300 + Math.floor(Math.random() * 500);
  const ch = detectBrowsers()[0];
  const app = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'],
  });
  t.after(() => app.close());
  const own = await app.newPage({ viewport: { width: 800, height: 520 } });
  await own.setContent(
    `<title>Shop</title><h1>Shop</h1><p id="o">nothing</p><button onclick="o.textContent='bought'">Buy</button>
     <label>Order log <textarea id="log"></textarea></label>
     <label>Password <input type="password" value="tulip-42-river"></label>
     <script>log.value = 'one more line, '.repeat(60) + 'done'</script>`,
  );
  // The window as an accessibility tree sees it: a title bar and a document as big as the page.
  const probe = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const vp = await probe
    .contexts()[0]
    .pages()[0]
    .evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
  await probe.close();
  const [w, h, dpr] = vp as number[];
  const tree: UiaNode = {
    type: 'Window',
    name: 'Shop',
    runtimeId: '1',
    rect: [100, 100, w * dpr, h * dpr + 40],
    children: [
      { type: 'Button', name: 'Close', runtimeId: '2', rect: [100, 100, 40, 40] },
      {
        type: 'Document',
        name: 'Shop',
        runtimeId: '3',
        rect: [100, 140, w * dpr, h * dpr],
        children: [{ type: 'Text', name: 'Buy', runtimeId: '4', rect: [110, 180, 40, 20] }],
      },
    ],
  };
  const driver = new WindowsDriver(new RecordedUiaBackend([tree]), { app: join('x', 'shop.exe') });
  driver.graft = { port };
  t.after(() => driver.close());
  const snap = new Snapshot(await driver.snapshot());
  assert.ok(
    snap.file.sources?.some((s) => s.name === 'cdp'),
    JSON.stringify(snap.file.sources),
  );
  const buy = query(snap, 'the "Buy" Button', { mode: 'human' });
  assert.equal(buy.length, 1, 'the page replaced the tree view of it');
  assert.match(buy[0].ref, /^w0n\d+$/);
  assert.ok(query(snap, 'the "Close" Button').length === 1, 'the window keeps its own controls');
  const b = snap.node(buy[0].ref);
  assert.ok(b.box && b.box.y >= 40, `moved below the title bar: ${JSON.stringify(b.box)}`);
  await driver.act(buy[0].ref, { pointer: 'press' });
  const after = new Snapshot(await driver.snapshot());
  assert.equal(query(after, 'text="bought"').length, 1);
  // The step's read has what the page's fields hold in full, as in a browser; what is kept of the window does not.
  const held = (thing: string) => after.heldValue(after.node(query(after, thing, { mode: 'human' })[0].ref));
  assert.match(held('the "Order log" Textbox') ?? '', /^one more line, .*done$/);
  assert.equal(held('the "Password" Textbox'), 'tulip-42-river');
  assert.doesNotMatch(JSON.stringify(after.file), /tulip|done/);
});
