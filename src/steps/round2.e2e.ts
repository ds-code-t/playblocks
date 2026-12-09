// The second round of the 2026-12-09 build on a real page: async `where` entries in steps, and the
// grammar rows built in round 2 (judgment calls in docs/review/build-2026-12-09-round2-engine.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { where, withScope } from '../data/index.ts';
import { runSentence } from './run.ts';

async function open(html: string): Promise<{ browser: Browser; page: Page }> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  const page = await browser.newPage();
  await page.setContent(html);
  return { browser, page };
}

test('an async where entry (a subflow) is worked out before the phrase that reads it', async (t) => {
  const { browser, page } = await open('<label>Order <input id="q"></label>');
  t.after(() => browser.close());
  let calls = 0;
  await withScope('step', 'async where', async () => {
    where({
      orderId: async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 20));
        return `O-${calls}`;
      },
    });
    await runSentence(page, 'type "{{orderId}}" into the "Order" Textbox', { timeout: 2000 });
  });
  assert.equal(await page.locator('#q').inputValue(), 'O-1');
  assert.equal(calls, 1);
});
