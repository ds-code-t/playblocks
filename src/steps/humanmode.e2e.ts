// Human mode's names (locked, Dan, voice, 2026-12-12 01:45): a name only a screen reader hears names
// nothing in human mode, and a step on it fails saying so, never using another box (the aria-label
// Checkbox bug); `under the hood, …` lets one sentence step out of human mode, noted in the log.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

test('the aria-label Checkbox: human mode says no box is called that; under the hood finds it', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<table>
  <tr><td><input type="checkbox" aria-label="a1" checked></td><td><input type="checkbox" aria-label="a2" checked></td></tr>
  <tr><td><input type="checkbox" aria-label="b1" checked></td><td><input type="checkbox" aria-label="b2"></td></tr></table>`);
  const human = (s: string) => runSentence(page, s, { timeout: 600, mode: 'human' });
  const boxes = () =>
    page.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked));
  for (const s of [
    'ensure the "b2" Checkbox is not checked',
    'ensure the "b2" Checkbox is checked',
    'click the "b2" Checkbox',
  ])
    await assert.rejects(human(s), /no Checkbox is called "b2" that a person can see/, s);
  assert.deepEqual(await boxes(), [true, true, true, false], 'no other box was touched');
  // The phrase's exception: the rest of the sentence may use the hidden name.
  await human('under the hood, ensure the "b2" Checkbox is not checked');
  await human('under the hood, click the "b2" Checkbox');
  assert.deepEqual(await boxes(), [true, true, true, true]);
  // Outside human mode the hidden name finds it; checking the wrong state says what it is.
  await runSentence(page, 'ensure the "b2" Checkbox is checked', { timeout: 600, mode: 'full' });
  await assert.rejects(
    runSentence(page, 'ensure the "b2" Checkbox is not checked', { timeout: 600, mode: 'full' }),
    /is checked/,
  );
});

test('two queries per definition: the unrestricted one joins outside human mode', async (t) => {
  const { registerCategory, unregisterCategory } = await import('../describe/index.ts');
  registerCategory('Order Card', { roles: [], css: '.card', unrestricted: 'css=[data-testid=order-card]' });
  t.after(() => unregisterCategory('Order Card'));
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div class="card">One</div><div data-testid="order-card">Two</div>');
  await runSentence(page, 'ensure exactly 1 Order Card exists', { timeout: 600, mode: 'human' });
  await runSentence(page, 'ensure exactly 2 Order Cards exist', { timeout: 600, mode: 'full' });
  await runSentence(page, 'under the hood, ensure exactly 2 Order Cards exist', {
    timeout: 600,
    mode: 'human',
  });
});
