// An unfilled template that is used is a warning and a flag, and a later failure names the
// flagged step; the cause registry on a real failure.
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

test('a typed value still holding {{...}} goes on, is flagged, and a later failure names it', async (t) => {
  const browser = await launch();
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  clearLooseFlags();
  const page = await browser.newPage();
  await page.setContent('<label>Id <input id="id"></label>');
  await runSentence(page, 'enter "{{customer.id}}" into the "Id" Textbox', { timeout: 2000 });
  assert.equal(await page.locator('#id').inputValue(), '{{customer.id}}');
  assert.match(String(flagsNow()[0]?.detail), /the value typed still held \{\{customer\.id\}\}/);
  // An unclosed {{ on one line is plain text, never flagged.
  clearLooseFlags();
  await runSentence(page, 'enter "a {{b" into the "Id" Textbox', { timeout: 2000 });
  assert.equal(flagsNow().length, 0);
  await runSentence(page, 'enter "{{customer.id}}" into the "Id" Textbox', { timeout: 2000 });
  await assert.rejects(
    () => runSentence(page, 'click the "Pay" Button', { timeout: 500 }),
    /Possible cause: the value typed still held \{\{customer\.id\}\}/,
  );
});

test('a name nothing has saved is an answer to a check and a condition, in the run too', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const ok = (s: string) => runSentence(page, s, { timeout: 200 });
  for (const ref of ['{{nobody}}', '{{run: nobody}}']) {
    await ok(`ensure "${ref}" is not resolved`);
    await assert.rejects(ok(`ensure "${ref}" is resolved`), new RegExp(`\\${ref} is not filled`));
    await assert.rejects(ok(`ensure "Hi ${ref}" is resolved`), new RegExp(`\\${ref} is not filled`));
    // A condition on it does not hold, and is no error; the branch not taken would fail.
    await ok(`if "${ref}" is resolved, fail the step with "taken"`);
    await ok(`if ${ref} has a value, fail the step with "taken"`);
    await ok(`if ${ref} is true, fail the step with "taken"`);
  }
  // The step that needs the value says why it may be missing.
  await assert.rejects(ok('wait for the "{{run: nobody}}" Step'), /found nothing[\s\S]*another worker/);
});

test('hover-only content is not displayed until hovered; aiming at it fails with "appears on hover"', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      .acts { visibility: hidden }
      tr:hover .acts { visibility: visible }
      .tip { opacity: 0 }
      .help:hover .tip { opacity: 1 }
    </style>
    <table><tr><td>Alice</td><td class="acts"><button onclick="this.dataset.hit=1">Delete</button></td></tr></table>
    <p class="help">Help <span class="tip">Opens the guide</span></p>`);
  const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
  await ok('ensure the "Delete" Button is not displayed');
  await assert.rejects(
    () => runSentence(page, 'click the "Delete" Button', { timeout: 500 }),
    /appears on hover: it may show only while the mouse is over it, and the test may not hover over the "Alice Delete" Row first/,
  );
  await ok('hover over the "Alice" Cell');
  await ok('click the "Delete" Button');
  assert.equal(await page.locator('button').getAttribute('data-hit'), '1');
  await page.mouse.move(600, 600);
  await ok('ensure the "Opens the guide" Text is not displayed');
  await assert.rejects(
    () => runSentence(page, 'click the "Opens the guide" Text', { timeout: 500 }),
    /appears on hover/,
  );
});
