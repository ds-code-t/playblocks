// What a check of how many Texts say something counts: the words a person reads now, and no others. Words in a
// tab that is not open, in a shut part or a menu say nothing yet; the words right in a place (an Alert, an
// Item, a Cell, the page itself) are a Text in it. On a page and on a live session, now and in the past.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

type Run = (line: string) => Promise<unknown>;

/** A page, and a step run on it as a test runs it and as a live session does. */
async function ways(t: TestContext, html: string): Promise<[string, Run][]> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(html);
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  return [
    ['test', (line) => runSentence(page, line, { timeout: 400 })],
    ['session', (line) => runOnDriver(host, line, { timeout: 400 })],
  ];
}

const SHUT = `<!doctype html><meta charset="utf-8"><title>Shut</title>
<style>.menu ul { display: none } .menu:hover ul { display: block }</style>
<section aria-label="Order">
  <div role="tablist"><button role="tab" aria-selected="true" aria-controls="one">Open</button><button role="tab" aria-selected="false" aria-controls="two">Failed</button></div>
  <div role="tabpanel" id="one"><p>All is well</p></div>
  <div role="tabpanel" id="two" hidden><p>Payment <b>refused</b></p></div>
  <details><summary>More</summary><p>Refund <i>denied</i></p>Loose words</details>
</section>
<p>Paid in <span style="opacity: 0">error</span></p>
<nav><ul><li class="menu">File<ul><li>Shut down</li></ul></li></ul></nav>
<div style="height: 3000px"></div><p>Far <b>below</b></p>`;

test('words that something has to be opened for are said by no Text yet', async (t) => {
  for (const [way, run] of await ways(t, SHUT)) {
    for (const line of [
      'ensure no Text contains "Payment refused"',
      'ensure no Text contains "refused"',
      'ensure no Text contains "Refund denied"',
      'ensure no Text contains "Loose words"',
      'ensure no Text contains "Shut down"',
      'ensure exactly 0 Texts contain "Payment"',
      // Nor is what is clear.
      'ensure no Text contains "error"',
      'ensure any Text is "Paid in"',
      'ensure any Text contains "All is well"',
      'ensure the "Order" Section contains no Text containing "Payment refused"',
      // Scrolling is all that is between.
      'ensure any Text contains "Far below"',
      // It is there, to be opened, and a line may ask for one that does not show.
      'ensure the "Shut down" Text exists',
      'ensure the Text containing "Payment refused" is not visible',
      'ensure any Text contains "Payment refused" and is not visible',
      // What opens it says its own words, and is called by them.
      'ensure any Text is "File"',
      'ensure the "File" Text is visible',
    ])
      await run(line);
    for (const [line, why] of [
      ['ensure any Text contains "Payment refused"', /it holds for 0 of \d+/],
      ['ensure any Text is "Shut down"', /it holds for 0 of \d+/],
      ['ensure any Text contains "File Shut"', /it holds for 0 of \d+/],
      ['ensure no Text contains "Far below"', /it holds for 1 of \d+/],
      ['ensure the "Order" Section contains a Text containing "Payment refused"', /it holds for 0 of 1/],
    ] as const)
      await assert.rejects(run(line), why, `${way}: ${line}`);
  }
});

const PLACES = `Welcome to the shop
<div role="dialog" aria-label="Note" style="width: 300px">Order kept <button>OK</button></div>
<div role="alert">Card <b>declined</b></div>
<section aria-label="Sum">Total due</section>
<ul aria-label="Fruit"><li>Apples</li><li>Pears</li></ul>
<table><tr><th>Name</th><th>State</th></tr><tr><td>Ada</td><td>Paid</td></tr></table>`;

test('the words right in a place are a Text in it', async (t) => {
  for (const [way, run] of await ways(t, PLACES)) {
    for (const line of [
      'in the "Note" Dialog, ensure any Text contains "Order kept"',
      'in the Alert, ensure exactly 1 Text contains "Card declined"',
      'in the Alert, ensure exactly 1 Text contains "declined"',
      'in the "Sum" Section, ensure the "Total due" Text is visible',
      'in the "Sum" Section, not in the Alert, ensure any Text is "Total due"',
      'in the "Fruit" List, in the 2nd Item, ensure any Text is "Pears"',
      'in the 2nd Item in the "Fruit" List, click the "Pears" Text, then ensure it is a Text',
      'ensure any Text in the 1st Cell in the 2nd Row is "Ada"',
      'ensure the "Total due" Text is in the "Sum" Section',
      'ensure (the Text of the 2nd Item in the "Fruit" List) text is "Pears"',
      'ensure every Cell in the 2nd Row contains a Text',
      'ensure the 2nd Row contains the "Paid" Text',
      'ensure (the Item containing the "Pears" Text) text is "Pears"',
      // Of nothing else: no thing is in itself, and no Text holds itself.
      'in the "Sum" Section, ensure no Section is visible',
      'ensure the "Pears" Text does not contain the "Pears" Text',
      'in the "Fruit" List, ensure no Text contains "Total due"',
      // And the words right on the page.
      'ensure the Text containing "Welcome to" is visible',
    ])
      await run(line);
    for (const [line, why] of [
      ['in the "Note" Dialog, ensure no Text contains "Order kept"', /it holds for 1 of 1/],
      ['ensure no Text in the "Note" Dialog contains "Order kept"', /it holds for 1 of 1/],
      ['in the Alert, ensure no Text contains "Card declined"', /it holds for 1 of 1/],
      ['in the "Sum" Section, ensure no Text contains "Total due"', /it holds for 1 of 1/],
      ['in the "Sum" Section, ensure the "Total due" Text does not exist', /it shows "Total due"/],
      ['in the 2nd Item in the "Fruit" List, ensure no Text contains "Pears"', /it holds for 1 of 1/],
      ['in the 1st Cell in the 2nd Row, ensure no Text contains "Ada"', /it holds for 1 of 1/],
      ['ensure no Text contains "Welcome to"', /it holds for 1 of \d+/],
      ['ensure any Text not in the "Note" Dialog contains "Order kept"', /it holds for 0 of \d+/],
    ] as const)
      await assert.rejects(run(line), why, `${way}: ${line}`);
  }
});

const HOLDS = `<p id="paid">Paid by <a href="/ada">Ada</a></p><p>Kept <b>note</b></p>
<button role="tab" aria-controls="two" aria-selected="false">Two</button><div role="tabpanel" id="two" hidden><p>Lost to <a href="/bob">Bob</a></p></div>`;

test('how many Texts hold a thing counts the ones it is found in', async (t) => {
  for (const [way, run] of await ways(t, HOLDS)) {
    for (const line of [
      'ensure any Text contains the "Ada" Link, then ensure it starts with "Paid"',
      'ensure exactly 1 Text contains a Link',
      'ensure exactly 1 Text contains the "Ada" Link and starts with "Paid"',
      'ensure any Text contains the "note" Text',
      'ensure any Element contains the "Ada" Link',
      'get the "Ada" Link, then ensure any Text contains it, then ensure it starts with "Paid"',
      'ensure no Text contains the "Eve" Link',
      'ensure no Text contains the "Bob" Link',
      'ensure any Text contains the "Bob" Link and is not visible',
    ])
      await run(line);
    for (const line of [
      'ensure no Text contains the "Ada" Link',
      'ensure no Text contains a Link',
      'ensure no Text contains the "note" Text',
      'ensure no Element contains the "Ada" Link',
      'get the "Ada" Link, then ensure no Text contains it',
    ])
      await assert.rejects(run(line), /it holds for 1 of \d+/, `${way}: ${line}`);
  }
});

test('so it is of what a page showed, too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'past.spec.ts': `import { expect, pb, test } from 'playblocks';
const LAST = ' in the last 1 minute';
test('what went', async ({ page }) => {
  await page.setContent('<section aria-label="Order"><div role="alert" id="a">Card <b>declined</b></div><details><summary>More</summary><p>Refund <b>denied</b></p>Loose</details><div hidden>Payment refused</div></section><button id="Paid" onclick="a.textContent = this.id">Go</button>');
  await pb('click the "Go" Button');
  await pb('in the Alert, ensure any Text contains "Paid"');
  for (const held of ['any Text contained "Card declined"', 'any Text was "Paid"', 'no Text contained "Refund denied"', 'no Text contained "Payment refused"', 'no Text contained "Loose"', 'the "Order" Section contained "Card declined"', 'the "Order" Section did not contain "Payment refused"', 'the "Order" Section did not contain "Refund"'])
    await pb('ensure ' + held + LAST);
  await pb('in the Alert, ensure any Text contained "Card declined"' + LAST);
  for (const not of ['ensure no Text contained "Card declined"', 'ensure any Text contained "Refund denied"', 'in the Alert, ensure no Text contained "Card declined"'])
    await expect(pb(not + LAST, { timeout: 300 }), not).rejects.toThrow(/looked back/);
});
`,
  });
  const r = await runTests(dir, {});
  assert.deepEqual([r.passed, r.failed], [1, 0], JSON.stringify(r.failures));
});
