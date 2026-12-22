// The chat panel is dragged, resized and popped out of the page and back; nothing done on PlayBlocks'
// own UI reaches the page's handlers; and the panel answers quickly.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { overlayScript } from './overlay.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

// A page whose own handlers count every event they see, and a menu that closes on any click
// outside it (the kind of handler that broke when the panel's clicks reached the page).
const PAGE = `<!doctype html><body style="height:2000px">
<div id="menu" style="padding:8px;border:1px solid">Menu open</div>
<p id="out">0</p>
<script>
  window.seen = {};
  for (const t of ['click','mousedown','mouseup','pointerdown','pointerup','focusin','keydown','wheel','contextmenu','dblclick']) {
    document.addEventListener(t, (e) => {
      window.seen[t] = (window.seen[t] || 0) + 1;
      if (t === 'click' && !document.getElementById('menu').contains(e.target)) {
        document.getElementById('menu').textContent = 'Menu closed';
      }
    });
  }
</script></body>`;

async function serve(t: { after(fn: () => void): void }): Promise<string> {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

async function overlayPage(url: string): Promise<{ page: Page; sent: Record<string, unknown>[] }> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const sent: Record<string, unknown>[] = [];
  await page.exposeBinding('__pbToHost', (_s, m: Record<string, unknown>) => void sent.push(m));
  await page.addInitScript(() => {
    (window as any).__pbOverlayOpen = true;
  });
  await page.addInitScript({ content: overlayScript() });
  await page.goto(url);
  await page.waitForFunction(() => !!(window as any).__pbOverlay);
  return { page, sent };
}

const o = (page: Page, sel: string) => page.locator(`[data-pb-overlay] ${sel}`);
const box = async (page: Page) => (await o(page, '#pb-panel').boundingBox())!;

test('clicks, typing, scrolling and right-clicks on the panel never reach the page', async (t) => {
  const { page } = await overlayPage(await serve(t));
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await o(page, '#pb-bar').click();
  await o(page, '#pb-text').click();
  await o(page, '#pb-text').fill('hello');
  await page.keyboard.press('ArrowLeft');
  await o(page, '#pb-log').hover();
  await page.mouse.wheel(0, 100);
  await o(page, '#pb-log').click({ button: 'right' });
  await o(page, '#pb-point').dblclick();
  const seen = (await page.evaluate(() => (window as any).seen)) as Record<string, number>;
  assert.deepEqual(seen, {}, `the page saw ${JSON.stringify(seen)}`);
  assert.equal(await page.textContent('#menu'), 'Menu open', "the page's outside-click handler never ran");
  // The page's own clicks still reach it.
  await page.click('#out');
  assert.equal((await page.evaluate(() => (window as any).seen.click)) as number, 1);
  assert.deepEqual(errors, []);
});

test('the panel is dragged by its bar, resized from its corner, and keeps both after a reload', async (t) => {
  const { page } = await overlayPage(await serve(t));
  t.after(() => page.close());
  await o(page, '#pb-bar').click(); // open
  const start = await box(page);
  // A drag moves it and does not toggle it.
  await page.mouse.move(start.x + 60, start.y + 12);
  await page.mouse.down();
  await page.mouse.move(start.x - 100, start.y - 150, { steps: 8 });
  await page.mouse.up();
  const moved = await box(page);
  assert.ok(
    Math.abs(moved.x - (start.x - 160)) <= 2 && Math.abs(moved.y - (start.y - 162)) <= 2,
    JSON.stringify(moved),
  );
  assert.equal(await o(page, '#pb-text').isVisible(), true, 'still open after the drag');
  // Dragged past the edge, it stays on screen.
  await page.mouse.move(moved.x + 60, moved.y + 12);
  await page.mouse.down();
  await page.mouse.move(-500, -500, { steps: 4 });
  await page.mouse.up();
  const clamped = await box(page);
  assert.ok(clamped.x >= 0 && clamped.y >= 0, JSON.stringify(clamped));
  // Resize from the corner (the browser's resize handle).
  const b = await box(page);
  await page.mouse.move(b.x + b.width - 3, b.y + b.height - 3);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width + 120, b.y + b.height + 80, { steps: 6 });
  await page.mouse.up();
  const sized = await box(page);
  assert.ok(sized.width > b.width + 80, `wider: ${b.width} -> ${sized.width}`);
  // After a reload the place and size are kept for the session.
  await page.waitForTimeout(100);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__pbOverlay);
  await o(page, '#pb-bar').click();
  const back = await box(page);
  assert.ok(
    Math.abs(back.x - sized.x) <= 2 && Math.abs(back.width - sized.width) <= 2,
    JSON.stringify({ back, sized }),
  );
});

test('pop out and back in', async (t) => {
  const { page, sent } = await overlayPage(await serve(t));
  t.after(() => page.close());
  await o(page, '#pb-bar').click();
  await o(page, '#pb-text').fill('kept while away');
  const pip = await page.evaluate(() => 'documentPictureInPicture' in window);
  await o(page, '#pb-pop').click();
  if (pip) {
    // The panel itself moved into an always-on-top window.
    await page.waitForFunction(() => (window as any).__pbOverlay.popped() === 'window');
    assert.ok(sent.some((m) => m.type === 'popped'));
    await page.evaluate(() => (window as any).__pbOverlay.panel().querySelector('#pb-pop').click());
  } else {
    // The Workbench opens its chat window; a chip stays on the page.
    await page.waitForFunction(() => (window as any).__pbOverlay.popped() === 'chat window');
    assert.ok(sent.some((m) => m.type === 'popout'));
    await o(page, '#pb-chip').waitFor({ state: 'visible' });
    assert.equal(await o(page, '#pb-panel').isVisible(), false);
    // The chat window's "Back into the page" docks it through the Workbench.
    await page.evaluate(() => (window as any).__pbFromHost({ type: 'docked' }));
    await o(page, '#pb-panel').waitFor({ state: 'visible' });
    // And the chip's own Back button works too.
    await o(page, '#pb-pop').click();
    await o(page, '#pb-dock').click();
    assert.ok(sent.some((m) => m.type === 'dock'));
  }
  await page.waitForFunction(() => (window as any).__pbOverlay.popped() === '');
  assert.equal(await o(page, '#pb-text').inputValue(), 'kept while away', 'the same panel came back');
  await o(page, '#pb-text').fill('works again');
  await o(page, '#pb-send').click();
  assert.ok(sent.some((m) => m.type === 'chat' && m.text === 'works again'));
});

test('the panel answers quickly: messages, placements and the person typing', async (t) => {
  const { page, sent } = await overlayPage(await serve(t));
  t.after(() => page.close());
  await o(page, '#pb-bar').click();
  // A message from the agent is on screen within one frame or two.
  const shown = (await page.evaluate(async () => {
    const t0 = performance.now();
    (window as any).__pbFromHost({
      type: 'state',
      messages: [{ id: 'm1', from: 'agent', text: 'quick' }],
      control: '',
      recording: false,
    });
    await new Promise((r) => requestAnimationFrame(() => r(0)));
    const ok = !!(window as any).__pbOverlay.panel().querySelector('[data-id="m1"]');
    return ok ? performance.now() - t0 : -1;
  })) as number;
  assert.ok(shown >= 0 && shown < 100, `message shown in ${shown} ms`);
  // A placement follows its element after a scroll within a few frames.
  await page.evaluate(() => {
    const el = document.getElementById('out')!;
    const k = Symbol.for('playblocks.refs');
    (window as any)[k] = { byRef: new Map([['e1', el]]), byEl: new Map([[el, 'e1']]) };
    (window as any).__pbFromHost({ type: 'place', placements: [{ id: 'p1', kind: 'highlight', ref: 'e1' }] });
  });
  const follow = (await page.evaluate(async () => {
    window.scrollBy(0, 200);
    const t0 = performance.now();
    const el = document.getElementById('out')!;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(0)));
      const hl = (window as any).__pbOverlay.host.shadowRoot.querySelector('.place.hl') as HTMLElement;
      if (hl && Math.abs(hl.getBoundingClientRect().top - el.getBoundingClientRect().top) < 2)
        return performance.now() - t0;
    }
    return -1;
  })) as number;
  assert.ok(follow >= 0 && follow < 300, `placement followed in ${follow} ms`);
  // Sending a message is one binding call, at once.
  const t0 = Date.now();
  await o(page, '#pb-text').fill('fast');
  await o(page, '#pb-text').press('Enter');
  await page.waitForFunction(() => true);
  assert.ok(sent.some((m) => m.text === 'fast'));
  assert.ok(Date.now() - t0 < 1500);
});
