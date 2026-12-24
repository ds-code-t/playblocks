// What a check of how many Texts say something counts: the words a person reads now, and no others. Words in a
// tab that is not open, in a shut part or a menu say nothing yet; the words right in a place (an Alert, an
// Item, a Cell, the page itself) are a Text in it, and those a style puts out of sight are in nothing. On a
// page and on a live session, now and in the past.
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

const MORE = `<section aria-label="Order"><details><summary>More</summary><p>Refund <b>denied</b></p></details><p>All well</p></section>
<div role="tablist"><button role="tab" aria-selected="false" aria-controls="two">Two</button></div>
<div role="tabpanel" id="two" style="display: none"><p>Money <i style="display: none">not</i> back</p></div>
<p style="color: transparent">Faint <b style="color: black">dark</b></p>
<div style="content-visibility: hidden; height: 20px">Left out</div>
<iframe srcdoc="<p>Framed</p><p style='display: none'>Gone there</p><details><summary>More</summary>Shut there</details>"></iframe>`;

test('nor are words that nobody sees counted, in a place, in a frame or in no colour', async (t) => {
  for (const [way, run] of await ways(t, MORE)) {
    for (const line of [
      'ensure no 1st Text in every Section contains "denied"',
      'ensure no Text contains "Faint"',
      'ensure any Text contains "dark"',
      'ensure no Text contains "Left out"',
      'ensure any Text contains "Framed"',
      'ensure no Text contains "Gone there"',
      'ensure no Text contains "Shut there"',
      // Once it is open it says this, and never the word that stays hidden.
      'ensure the Text containing "Money back" exists',
    ])
      await run(line);
    await assert.rejects(run('ensure the Text containing "Money not back" exists'), /nothing matches/, way);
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
      'ensure exactly 1 Element contains the "Card declined" Text',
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
      ['in the "Note" Dialog, ensure no Text contains "Order kept"', /it holds for 1 of \d+/],
      ['ensure no Text in the "Note" Dialog contains "Order kept"', /it holds for 1 of \d+/],
      ['in the Alert, ensure no Text contains "Card declined"', /it holds for 1 of \d+/],
      ['in the "Sum" Section, ensure no Text contains "Total due"', /it holds for 1 of \d+/],
      ['in the "Sum" Section, ensure the "Total due" Text does not exist', /it shows "Total due"/],
      ['in the 2nd Item in the "Fruit" List, ensure no Text contains "Pears"', /it holds for 1 of \d+/],
      ['in the 1st Cell in the 2nd Row, ensure no Text contains "Ada"', /it holds for 1 of \d+/],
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

const CUT = `<style>.sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap }
.fold { max-height: 0; overflow: hidden } .zone { width: 200px; height: 20px }</style>
<p>Shop</p><div class="zone"><div role="dialog" style="display: none"><p>Payment refused</p></div></div>
<div class="zone"><b style="visibility: hidden">Order lost</b></div>
<div role="alert" class="zone"><i style="display: none">Card declined</i></div>
<section aria-label="Cart"><span style="margin-right: 20px">Total</span><span>12</span> <span class="sr">pounds sterling</span><button>Delete<span class="sr"> order 5</span></button><div class="fold"><p>Refund denied</p></div><div class="fold">Refund late</div></section>
<div style="position: absolute; left: -9999px">Far off</div><a style="display: block; width: 90px; overflow: hidden; text-indent: -999px">Logo</a>
<table><tr><td><select><option>Open</option><option selected>Shut</option></select></td></tr></table>
<span style="display: contents">Contents <b>here</b></span><div style="line-height: 0">Low line</div><div style="width: 0; white-space: nowrap">Thin line</div>`;

test('words that a style puts out of sight are said by nothing they stand in', async (t) => {
  for (const [way, run] of await ways(t, CUT)) {
    for (const words of [
      'Payment refused',
      'Order lost',
      'Card declined',
      'pounds sterling',
      'order 5',
      'Refund denied',
      'Refund late',
      'Far off',
      'Logo',
    ]) {
      await run(`ensure no Text contains "${words}"`);
      await run(`ensure no Element contains "${words}"`);
      await run(`ensure the Page does not contain "${words}"`);
      for (const line of [`ensure any Text contains "${words}"`, `ensure the Page contains "${words}"`])
        await assert.rejects(run(line), /it holds for 0 of \d+|it shows/, `${way}: ${line}`);
    }
    for (const line of [
      'ensure no Alert contains "declined"',
      'ensure (the "Cart" Section) text is "Total 12 Delete"',
      'ensure no Button contains "order"',
      // It is called so by who cannot see it, too.
      'ensure the "Delete order 5" Button is visible',
      'ensure the 1st Cell contains "Shut"',
      'ensure the 1st Cell does not contain "Open"',
      // A thing of no size cuts off nothing by that alone.
      'ensure any Text contains "Contents here"',
      'ensure the "Low line" Text is visible',
      'ensure the "Thin line" Text is visible',
      'ensure the Page contains "Contents here" and contains "Low line"',
    ])
      await run(line);
  }
});

const HANGING = `<!doctype html><meta charset="utf-8"><style>body { margin: 0 }</style>
<div style="width: 300px; height: 100px; overflow-y: auto"><div style="height: 300px">List</div><div style="margin: 0 -12px">Refund denied</div></div>
<main style="width: 400px; height: 200px; overflow: auto"><iframe style="width: 380px; height: 2000px; border: 0" srcdoc="<div style='height: 640px'>Top</div><p>Payment refused</p><button>Pay again</button>"></iframe></main>
<div style="width: 0; white-space: nowrap">Thin words<br><iframe style="width: 90px; height: 90px" srcdoc=""></iframe></div>
<div style="zoom: 1.5"><div style="width: 200px; height: 60px; overflow: auto"><div style="height: 150px"></div><p>Zoomed words</p></div></div>
<div style="height: 400px"></div>
<section aria-label="Low" style="margin: 0 -12px">Far down</section>
<script>document.querySelector('main').scrollTop = 550</script>`;

test('what hangs off a box that scrolls, or stands in a long frame scrolled on, is in sight', async (t) => {
  for (const [way, run] of await ways(t, HANGING)) {
    for (const line of [
      'ensure any Text contains "Refund denied"',
      'ensure the Page contains "Refund denied"',
      'ensure any Text contains "Payment refused"',
      'ensure the "Pay again" Button is visible',
      'ensure the "Low" Section is visible',
      // Of no width, and high by what stands under its words: they are as large as they are drawn.
      'ensure any Text contains "Thin words"',
      // How far a box scrolls is told as large as it is drawn.
      'ensure any Text contains "Zoomed words"',
    ])
      await run(line);
    for (const line of ['ensure no Text contains "Refund denied"', 'ensure no "Pay again" Button exists'])
      await assert.rejects(run(line), /it holds for 1 of/, `${way}: ${line}`);
  }
});

/** Things that a style gives no box of their own, their words in blocks: seen where those are, and out of sight with them. */
const NO_BOX = `<!doctype html><meta charset="utf-8"><style>[role=row], .none { display: contents } .low { height: 0 }</style>
<div role="table" aria-label="Fruit" style="display: grid; grid-template-columns: 200px 100px">
  <div role="row"><div role="cell">Apples</div><div role="cell">10</div></div>
  <div role="row"><div role="cell">Kiwis</div><div role="cell">20</div></div></div>
<ul><li class="none"><div>Pears</div></li><li class="none"><div class="none"><p>Plums</p></div></li></ul>
<section class="none" aria-label="Bill"><h2>Total</h2><p>Ten euros</p></section>
<div role="status" class="low"><div style="position: fixed; top: 300px; left: 300px">Order saved</div></div>
<div role="alert" class="none"><p style="opacity: 0">Faded alert</p></div>
<div role="alert" class="none"><p style="visibility: hidden">Hidden alert</p></div>
<div role="alert" class="none"><p style="position: absolute; width: 1px; height: 1px; overflow: hidden">Alert for a reader</p></div>
<div role="alert" class="none"><p style="position: absolute; left: -9999px">Alert far off</p></div>
<div role="alert" class="low" style="overflow: hidden"><p>Shut alert</p></div>
<div role="alert" class="none" style="zoom: 1.5"><p style="position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; zoom: 1.5">Alert drawn large for a reader</p></div>`;

test('a thing with no box of its own is where the blocks in it show', async (t) => {
  for (const [way, run] of await ways(t, NO_BOX)) {
    for (const line of [
      'ensure exactly 2 Rows are visible',
      'ensure the 2nd Row contains "20"',
      'ensure exactly 2 Items are visible',
      'ensure the "Bill" Section contains "Ten euros"',
      'ensure any Text contains "Order saved"',
      'ensure no Alert exists',
    ])
      await run(line);
    for (const line of [
      'ensure no Row contains "Kiwis"',
      'ensure no Item contains "Plums"',
      'ensure no Section exists',
      'ensure the "Bill" Section is not visible',
    ])
      await assert.rejects(run(line), /it holds for 1 of|is visible/, `${way}: ${line}`);
  }
});

const FRAMED = `<title>Shop</title><main aria-label="Desk">Main words
<iframe srcdoc="Outer says <iframe srcdoc='Inner says'></iframe> and more <p style='display: none'>Gone there</p>"></iframe> after it</main>
<section aria-label="Card">In it <iframe srcdoc="Card declined"></iframe></section>
<iframe srcdoc="Never shown" style="display: none"></iframe><iframe srcdoc="Faded away" style="opacity: 0"></iframe>
<details><summary>More</summary><iframe srcdoc="Still shut"></iframe></details>
<p>We <span style="content-visibility: hidden">take cards</span> here</p><table style="content-visibility: hidden"><tr><td>By table</td></tr></table>
<video>This browser plays no film</video><canvas>This browser draws nothing</canvas>
<x-bare>Handed on</x-bare><script>customElements.define('x-bare', class extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host { display: contents }</style><slot></slot>'; } })</script>
<div style="clip-path: polygon(0 0, 0 0, 0 0)">Cut to nothing</div><svg width="90" height="20"><defs><text y="12">Kept for later</text></defs><text y="12">Drawn</text></svg>`;

test('a place says what a frame in it shows, where the frame stands, and nothing said in its stead', async (t) => {
  for (const [way, run] of await ways(t, FRAMED)) {
    for (const line of [
      'ensure the Main contains "Main words Outer says Inner says and more after it"',
      'ensure the "Card" Section contains "In it Card declined"',
      'ensure the "Card" Section does not contain "Inner says"',
      'ensure the Page contains "Card declined"',
      ...['Gone there', 'Never shown', 'Faded away', 'Still shut'].map(
        (words) => `ensure the Page does not contain "${words}"`,
      ),
      // A part of a line and a table are never left out, whatever their style says.
      'ensure the Page contains "We take cards here By table"',
      'ensure any Text contains "take cards"',
      'ensure no Text contains "This browser"',
      // What a component of no size shows in its slot, and a drawing's words but for those it keeps.
      'ensure any Text contains "Handed on"',
      'ensure any Text contains "Drawn"',
      ...['Cut to nothing', 'Kept for later'].flatMap((words) => [
        `ensure no Text contains "${words}"`,
        `ensure the Page does not contain "${words}"`,
      ]),
    ])
      await run(line);
    await assert.rejects(run('ensure the Page does not contain "Inner says"'), /Inner says and more/, way);
  }
});

test('so it is of what a page showed, too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'past.spec.ts': `import { expect, pb, test } from 'playblocks';
const LAST = ' in the last 1 minute';
test('what went', async ({ page }) => {
  await page.setContent('<section aria-label="Order"><div role="alert" id="a">Card <b>declined</b></div><details><summary>More</summary><p>Refund <b>denied</b></p>Loose</details><div hidden>Payment refused</div><i style="position: absolute; clip: rect(0, 0, 0, 0)">for a reader</i></section><button id="Paid" onclick="a.textContent = this.id">Go</button>');
  await pb('click the "Go" Button');
  await pb('in the Alert, ensure any Text contains "Paid"');
  for (const held of ['any Text contained "Card declined"', 'any Text was "Paid"', 'no Text contained "Refund denied"', 'no Text contained "Payment refused"', 'no Text contained "Loose"', 'the "Order" Section contained "Card declined"', 'the "Order" Section did not contain "Payment refused"', 'the "Order" Section did not contain "Refund"', 'the "Order" Section did not contain "for a reader"', 'no Text contained "for a reader"'])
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
