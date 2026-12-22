// What is said of a kind of value (`a number that is greater than 9`) and of what a thing holds
// (`a label that is not "Zip"`) counts: on a real page, in what a step finds, checks and asks.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
  await page.setContent(`<table>
    <tr><td onclick="hit(this)">Case 7</td><td onclick="hit(this)">1 hour</td></tr>
    <tr><td onclick="hit(this)">Case 12</td><td onclick="hit(this)">3 hours</td></tr></table>
    <p>Total 5 items</p>
    <label>Name <input value="Ada" onclick="hit(this)"></label>
    <label>Zip <input value="7" onclick="hit(this)" aria-invalid="true" aria-errormessage="e"></label>
    <span id="e" role="alert">is taken</span>
    <script>function hit(x) { document.title = x.value ?? x.textContent; }</script>`);
});
after(() => browser?.close());

const holds = (claim: string) =>
  runSentence(page, `ensure ${claim}`, { timeout: 300 }).then(
    () => true,
    (e: Error & { code?: string }) => {
      if (e.code !== 'E_ASSERT') throw e;
      return false;
    },
  );

test('a condition on a kind of value is asked of each value found', async () => {
  for (const [claim, is] of [
    ['exactly 1 Cell with a duration that is less than 2 hours exists', true],
    ['exactly 2 Cells with a duration that is less than 2 hours exist', false],
    ['the "Total 5 items" Text contains a number that is greater than 9', false],
    ['the "Total 5 items" Text contains a number that is greater than 4', true],
    ['the "Total 5 items" Text contains no number', false],
    ['the "Total 5 items" Text contains no number that is greater than 9', true],
    ['the "Zip" Textbox has a value that is greater than 5', true],
    ['the "Zip" Textbox has a value that is greater than 9', false],
    ['the "Zip" Textbox has an error containing "taken"', true],
    ['the "Zip" Textbox has an error containing "short"', false],
    ['the "Name" Textbox has no error containing "taken"', true],
  ] as const)
    assert.equal(await holds(claim), is, claim);
});

test('a step acts on what is as the line says, and on nothing else', async () => {
  for (const [line, hit] of [
    ['click the Cell with a number that is greater than 9', 'Case 12'],
    ['click the Cell with a number between 6 and 8', 'Case 7'],
    ['click the Cell with a duration equaling "3 hours"', '3 hours'],
    ['click the Textbox with a label that is "Zip"', '7'],
    ['click the Textbox with a label that is not "Zip"', 'Ada'],
    ['click the Textbox with a label that is not "Name" and that contains "i"', '7'],
    ['click the Textbox with no label containing "Zip"', 'Ada'],
  ]) {
    await runSentence(page, line, { timeout: 1000 });
    assert.equal(await page.title(), hit, line);
  }
  await assert.rejects(
    runSentence(page, 'click the Cell with a number that is greater than 99', { timeout: 300 }),
    /nothing was found/,
  );
  await assert.rejects(
    runSentence(page, 'ensure the "Total 5 items" Text contains no number and no date'),
    /"no number" stands alone after its comparing word/,
  );
});
