// Batch 14 (design.md, locked 2026-12-08 09:34): G158, an unfilled template that is used is a
// warning and a flag, and a later failure names the flagged step; G135's registry on a real failure.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { clearLooseFlags, flagsNow } from '../records/index.ts';
import { runSentence } from './run.ts';

async function launch(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

test('G158: a typed value still holding {{...}} goes on, is flagged, and a later failure names it', async (t) => {
  const browser = await launch();
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  clearLooseFlags();
  const page = await browser.newPage();
  await page.setContent('<label>Id <input id="id"></label>');
  await runSentence(page, 'type "{{customer.id}}" into the "Id" Textbox', { timeout: 2000 });
  assert.equal(await page.locator('#id').inputValue(), '{{customer.id}}');
  assert.match(String(flagsNow()[0]?.detail), /the value typed still held \{\{customer\.id\}\}/);
  // An unclosed {{ on one line is plain text, never flagged (G157).
  clearLooseFlags();
  await runSentence(page, 'type "a {{b" into the "Id" Textbox', { timeout: 2000 });
  assert.equal(flagsNow().length, 0);
  await runSentence(page, 'type "{{customer.id}}" into the "Id" Textbox', { timeout: 2000 });
  await assert.rejects(
    () => runSentence(page, 'click the "Pay" Button', { timeout: 500 }),
    /Possible cause: the value typed still held \{\{customer\.id\}\}/,
  );
});
