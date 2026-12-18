// The interactive state on a live page (Dan, 2026-12-18): a control, or what sits inside one, that
// can be acted on now; plain text is not.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

test('interactive on a page: a button and a linked image are, a disabled button and plain text are not', async (t: TestContext) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    '<button>Pay</button><button disabled>Refund</button><a href="#"><img alt="Logo" style="width:20px;height:20px;display:inline-block" src="data:,"></a><p>Note</p>',
  );
  const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
  await ok('ensure the "Pay" Button is interactive');
  await ok('ensure the "Refund" Button is not interactive');
  await ok('ensure the 1st Image is interactive');
  await ok('ensure the "Note" Text is not interactive');
  await assert.rejects(ok('ensure the "Note" Text is interactive'));
});
