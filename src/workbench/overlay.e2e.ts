// Phase 13: the overlay stays out of the page's way and works on hard pages.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { runSentence } from '../steps/index.ts';
import { startWorkbench } from './index.ts';
import { installOverlay } from './overlay.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

/** Serve one page, with optional response headers, for the length of a test. */
async function serve(t: { after(fn: () => void): void }, html: string, headers: Record<string, string> = {}) {
  const server = createServer((_q, r) =>
    r.writeHead(200, { 'content-type': 'text/html', ...headers }).end(html),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

/** A page with the overlay installed and every message it sends to the Workbench kept. */
async function overlayPage(url: string): Promise<{ page: Page; sent: Record<string, unknown>[] }> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const sent: Record<string, unknown>[] = [];
  await page.exposeBinding('__pbToHost', (_s, m: Record<string, unknown>) => void sent.push(m));
  // PlayBlocks' own tests open the overlay's shadow root to look inside.
  await page.addInitScript(() => {
    (window as any).__pbOverlayOpen = true;
  });
  await page.addInitScript(installOverlay);
  await page.goto(url);
  await page.waitForFunction(() => !!(window as any).__pbOverlay);
  return { page, sent };
}

const o = (page: Page, sel: string) => page.locator(`[data-pb-overlay] ${sel}`);

test('steps never match the overlay: the page button is clicked, not the panel one', async (t) => {
  const url = await serve(
    t,
    `<button onclick="document.getElementById('out').textContent='sent'">Send</button><p id="out">idle</p>`,
  );
  const { page } = await overlayPage(url);
  try {
    await o(page, '#pb-bar').click();
    await assert.doesNotReject(o(page, '#pb-send').waitFor({ state: 'visible' }));
    await runSentence(page, 'click the "Send" Button', { timeout: 5000 });
    assert.equal(await page.textContent('#out'), 'sent');
    await runSentence(page, 'ensure the "Send" Button is visible', { timeout: 5000 });
    await runSentence(page, 'until "PlayBlocks" is not displayed then wait for 1 second', { timeout: 2000 });
  } finally {
    await page.close();
  }
});

test('the panel works over an open modal dialog and goes back when it closes', async (t) => {
  const url = await serve(
    t,
    `<button id="open" onclick="document.getElementById('d').showModal()">Open</button>
     <dialog id="d"><p>Modal</p><button onclick="this.closest('dialog').close()">Close</button></dialog>`,
  );
  const { page } = await overlayPage(url);
  try {
    await page.click('#open');
    await page.waitForFunction(() => (window as any).__pbOverlay.host.parentElement?.id === 'd');
    // A real click: it fails if the dialog covers the panel or makes it inert.
    await o(page, '#pb-bar').click({ timeout: 3000 });
    await o(page, '#pb-text').fill('typed over a modal', { timeout: 3000 });
    assert.equal(await o(page, '#pb-text').inputValue(), 'typed over a modal');
    await page.getByRole('button', { name: 'Close' }).click();
    await page.waitForFunction(() => (window as any).__pbOverlay.host.parentElement === document.body);
    await o(page, '#pb-bar').click({ timeout: 3000 });
  } finally {
    await page.close();
  }
});

test('the overlay works on a page with a strict CSP and Trusted Types', async (t) => {
  const url = await serve(t, '<h1>Strict</h1><button id="b">Target</button>', {
    'content-security-policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; require-trusted-types-for 'script'; trusted-types 'none'",
  });
  const { page } = await overlayPage(url);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  try {
    await page.evaluate(() => {
      const w = window as any;
      w[Symbol.for('playblocks.refs')] = { byRef: new Map([['e1', document.getElementById('b')]]) };
      w.__pbFromHost({ type: 'state', messages: [{ id: 'm1', from: 'agent', text: '<b>hi</b>' }] });
      w.__pbFromHost({ type: 'open' });
      w.__pbFromHost({ type: 'question', question: { id: 'q1', text: 'Pick one', choices: ['A', 'B'] } });
      w.__pbFromHost({
        type: 'place',
        placements: [
          { id: 'p1', kind: 'highlight', ref: 'e1' },
          { id: 'p2', kind: 'comment', ref: 'e1', text: 'note' },
          { id: 'p3', kind: 'checklist', text: 'Todo', items: [{ text: 'one' }] },
        ],
      });
    });
    assert.equal(await o(page, '.msg.agent').textContent(), '<b>hi</b>', 'text is never parsed as HTML');
    await o(page, '[data-answer="A"]').waitFor();
    await o(page, '.hl').waitFor({ state: 'attached' });
    await o(page, '.checklist .item').waitFor();
    // The adopted stylesheet applied: the panel has its fixed width.
    assert.equal(await o(page, '#pb-panel').evaluate((e) => getComputedStyle(e).width), '320px');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test('placements follow scroll, resize, and re-render, stay still otherwise, and report a lost target', async (t) => {
  const url = await serve(
    t,
    '<div style="height:400px"></div><button id="b">Target</button><div style="height:2000px"></div>',
  );
  const { page, sent } = await overlayPage(url);
  try {
    await page.evaluate(() => {
      const w = window as any;
      w[Symbol.for('playblocks.refs')] = { byRef: new Map([['e1', document.getElementById('b')]]) };
      w.__pbFromHost({ type: 'place', placements: [{ id: 'p1', kind: 'highlight', ref: 'e1' }] });
    });
    const hlTop = () => o(page, '.hl').evaluate((e) => Math.round(parseFloat((e as HTMLElement).style.top)));
    const btnTop = () =>
      page.evaluate(() => Math.round(document.getElementById('b')!.getBoundingClientRect().top));
    await o(page, '.hl').waitFor({ state: 'attached' });
    assert.equal(await hlTop(), await btnTop());
    // Nothing changes: the layer is not rebuilt.
    const rebuilds = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          const layer = (window as any).__pbOverlay.host.shadowRoot.getElementById('pb-layer');
          let n = 0;
          const mo = new MutationObserver(() => n++);
          mo.observe(layer, { childList: true, subtree: true, attributes: true });
          setTimeout(() => {
            mo.disconnect();
            done(n);
          }, 600);
        }),
    );
    assert.equal(rebuilds, 0);
    // Scroll.
    await page.evaluate(() => scrollTo(0, 300));
    await page.waitForFunction(() => {
      const hl = (window as any).__pbOverlay.host.shadowRoot.querySelector('.hl') as HTMLElement;
      return (
        Math.round(parseFloat(hl.style.top)) ===
        Math.round(document.getElementById('b')!.getBoundingClientRect().top)
      );
    });
    // Resize of the target.
    await page.evaluate(() => (document.getElementById('b')!.style.width = '300px'));
    await page.waitForFunction(
      () =>
        ((window as any).__pbOverlay.host.shadowRoot.querySelector('.hl') as HTMLElement).style.width ===
        '300px',
    );
    // Window resize.
    await page.setViewportSize({ width: 800, height: 600 });
    await page.waitForFunction(() => {
      const hl = (window as any).__pbOverlay.host.shadowRoot.querySelector('.hl') as HTMLElement;
      return (
        Math.round(parseFloat(hl.style.left)) ===
        Math.round(document.getElementById('b')!.getBoundingClientRect().left)
      );
    });
    // The target leaves the page: the overlay tells the Workbench once.
    await page.evaluate(() => document.getElementById('b')!.remove());
    await page.waitForFunction(() => !(window as any).__pbOverlay.host.shadowRoot.querySelector('.hl'));
    await page.waitForTimeout(400);
    assert.deepEqual(
      sent.filter((m) => m.type === 'lost'),
      [{ type: 'lost', id: 'p1', ref: 'e1' }],
    );
  } finally {
    await page.close();
  }
});

test('typing in the panel does not trigger page shortcuts', async (t) => {
  const url = await serve(
    t,
    `<p id="n">0</p><script>document.addEventListener('keydown', (e) => {
      if (e.key === 'k') document.getElementById('n').textContent = String(+document.getElementById('n').textContent + 1);
    });</script>`,
  );
  const { page } = await overlayPage(url);
  try {
    await page.keyboard.press('k');
    assert.equal(await page.textContent('#n'), '1', 'the shortcut works on the page');
    await o(page, '#pb-bar').click();
    await o(page, '#pb-text').click();
    await page.keyboard.type('kkk');
    assert.equal(await o(page, '#pb-text').inputValue(), 'kkk');
    assert.equal(await page.textContent('#n'), '1');
  } finally {
    await page.close();
  }
});

test('a placement finds its element again after a re-render, and is marked lost when it is gone', async (t) => {
  const url = await serve(
    t,
    `<h1>Store</h1><div id="box"><button>Buy</button></div>
     <button id="redo" onclick="document.getElementById('box').innerHTML='<button>Buy</button>'">Redraw</button>
     <button id="drop" onclick="document.getElementById('box').innerHTML=''">Drop</button>`,
  );
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (p: Promise<Envelope>) => {
    const e = await p;
    assert.ok(e.ok, JSON.stringify(e.err));
    return (e.items ?? []) as { id: string; ref: string; lost?: boolean }[];
  };
  try {
    await ok(agent('session', 'start', url));
    const page = wb.sessions.get().page as Page;
    const [placed] = await ok(
      agent('guide', 'place', '--items', JSON.stringify([{ kind: 'highlight', target: 'the "Buy" Button' }])),
    );
    await page.locator('#redo').evaluate((e) => (e as HTMLElement).click());
    const until = async (want: (p: { ref: string; lost?: boolean }) => boolean) => {
      for (let i = 0; i < 40; i++) {
        const [p] = await ok(agent('guide', 'list'));
        if (want(p)) return p;
        await page.waitForTimeout(150);
      }
      assert.fail(
        `placement did not change: ${JSON.stringify(await ok(agent('guide', 'list')))} from ${JSON.stringify(placed)}`,
      );
    };
    // The re-rendered button is found again and highlighted (refs may keep the same name).
    await page.waitForFunction(
      (ref) => {
        const w = window as any;
        const el = w[Symbol.for('playblocks.refs')]?.byRef.get(ref);
        return !!el?.isConnected && !!w.__pbOverlay.host.shadowRoot.querySelector('.hl');
      },
      (await ok(agent('guide', 'list')))[0].ref,
    );
    const found = (await ok(agent('guide', 'list')))[0];
    assert.ok(!found.lost);
    await page.locator('#drop').evaluate((e) => (e as HTMLElement).click());
    const lost = await until((p) => !!p.lost);
    assert.equal(lost.ref, found.ref);
  } finally {
    await wb.stop();
  }
});

test('the overlay is closed by default: the page and locators cannot reach inside, and steps act on the page', async (t) => {
  const url = await serve(
    t,
    `<button onclick="document.getElementById('out').textContent='sent'">Send</button><p id="out">idle</p>`,
  );
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  assert.ok((await agent('session', 'start', url)).ok);
  assert.ok((await agent('chat', 'send', 'hello')).ok);
  const page = wb.sessions.get().page as Page;
  await page.waitForFunction(() => !!(window as any).__pbOverlay);
  assert.equal(await page.evaluate(() => (window as any).__pbOverlay.host.shadowRoot), null);
  assert.equal(await page.locator('[data-pb-overlay] #pb-bar').count(), 0);
  // Steps find only the page's button.
  assert.ok((await agent('step', 'click the "Send" Button')).ok);
  assert.equal(await page.textContent('#out'), 'sent');
});

test('a comment next to the right edge flips to stay on screen (Floating UI)', async (t) => {
  const url = await serve(t, '<button id="b" style="position:fixed;right:4px;top:200px">Edge</button>');
  const { page } = await overlayPage(url);
  try {
    await page.evaluate(readFileSync(join(import.meta.dirname, 'site', 'vendor', 'floating.js'), 'utf8'));
    await page.evaluate(() => {
      const w = window as any;
      w[Symbol.for('playblocks.refs')] = { byRef: new Map([['e1', document.getElementById('b')]]) };
      w.__pbFromHost({
        type: 'place',
        placements: [{ id: 'p1', kind: 'comment', ref: 'e1', text: 'A long note' }],
      });
    });
    await page.waitForFunction(() => {
      const c = (window as any).__pbOverlay.host.shadowRoot.querySelector('.comment') as HTMLElement;
      const b = document.getElementById('b')!.getBoundingClientRect();
      const r = c?.getBoundingClientRect();
      return !!r && r.right <= innerWidth && r.right <= b.left;
    });
  } finally {
    await page.close();
  }
});

test("the agent's wait for a text is not satisfied by the panel's chat or a label (R8-5)", async (t) => {
  const url = await serve(t, `<button id="b">Go</button><p id="out">idle</p>`);
  const { page } = await overlayPage(url);
  try {
    await page.evaluate(() => {
      const w = window as any;
      w[Symbol.for('playblocks.refs')] = { byRef: new Map([['e1', document.getElementById('b')]]) };
      w.__pbFromHost({ type: 'state', messages: [{ id: 'm1', from: 'agent', text: 'Ready to load' }] });
      w.__pbFromHost({ type: 'open' });
      w.__pbFromHost({
        type: 'place',
        placements: [{ id: 'p1', kind: 'label', ref: 'e1', text: 'Ready to load' }],
      });
    });
    await o(page, '.msg.agent').waitFor();
    const { BrowserDriver } = await import('../driver-browser/index.ts');
    const d = new BrowserDriver(page);
    await assert.rejects(d.wait({ text: 'Ready to load' }, 800), /Timeout/);
    await page.evaluate(() => {
      document.getElementById('out')!.textContent = 'Ready to load';
    });
    await d.wait({ text: 'Ready to load' }, 2000);
  } finally {
    await page.close();
  }
});
