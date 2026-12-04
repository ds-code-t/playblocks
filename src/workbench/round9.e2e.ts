// The overlay and the Workbench after round 9's findings (R9-1 to R9-8): secret fields by whole
// words, the shield in frames and under an input method, recording in frames (agent actions left
// out, keys kept), placements kept across same-document navigation, comment cover reports after
// placement, the panel brought back on screen after a reload, names taken when the person acted,
// and the agent's own typing left out of a recording.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { installOverlay } from './overlay.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const PAGES: Record<string, string> = {
  '/form': `<!doctype html><title>Form</title>
    <p><label>Zip code <input id="zip" name="zip" aria-label="Zip code" inputmode="numeric"></label></p>
    <p><label>Code from the app <input id="otp" name="otp_code" inputmode="numeric"></label></p>
    <p><label>Promo <input id="promo" name="promo_code" placeholder="Promo code" inputmode="numeric"></label></p>
    <p><label>Assistant <input id="sec" name="secretary"></label></p>`,
};

async function serve(t: { after(fn: () => void): void }, pages = PAGES): Promise<string> {
  const server = createServer((q, r) =>
    r
      .writeHead(200, { 'content-type': 'text/html' })
      .end(pages[(q.url ?? '/').split('?')[0]] ?? '<p>none</p>'),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function overlayPage(url: string): Promise<{ page: Page; sent: Record<string, unknown>[] }> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const sent: Record<string, unknown>[] = [];
  await page.exposeBinding('__pbToHost', (_s, m: Record<string, unknown>) => void sent.push(m));
  await page.addInitScript(installOverlay);
  await page.goto(url);
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  return { page, sent };
}

const fromHost = (page: Page, msg: Record<string, unknown>) =>
  page.evaluate((m) => (window as any).__pbFromHost(m), msg);

test('the recorder keeps a numeric zip code and hides a one-time code, by whole words (R9-1)', async (t) => {
  const base = await serve(t);
  const { page, sent } = await overlayPage(`${base}/form`);
  try {
    await fromHost(page, { type: 'state', messages: [], control: '', recording: true, palette: [] });
    for (const [sel, text] of [
      ['#zip', '94107'],
      ['#otp', '123456'],
      ['#promo', '4242'],
      ['#sec', 'Ada'],
    ]) {
      await page.fill(sel, text);
      await page.press(sel, 'Tab');
    }
    const fills = sent.filter((m) => m.type === 'rec' && m.action === 'fill').map((m) => m.value);
    assert.deepEqual(fills, ['94107', '{{secret:value}}', '4242', 'Ada']);
  } finally {
    await page.close();
  }
});
