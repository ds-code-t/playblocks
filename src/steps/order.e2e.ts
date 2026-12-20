// Order and length in steps: text has no order unless alphabetically; longer and shorter compare
// lengths.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

test('order and length on values and on what the page shows', async (t: TestContext) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<label>Name <input value="Robert"></label><p>Total: <span id="t">$40.00</span></p>');
  const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
  await ok('ensure "Bob" is alphabetically greater than "al"');
  await ok('ensure "Robert" is longer than 3');
  await ok('ensure "{{x}}" is shorter than "Robert"'.replace('{{x}}', 'Bob'));
  await ok('ensure the "Name" Textbox is longer than 5');
  // Text has no order of its own: the line is refused as it is read, naming the adverb that gives one.
  await assert.rejects(ok('ensure "Bob" is greater than "Al"'), /alphabetically gives it one/);
});
