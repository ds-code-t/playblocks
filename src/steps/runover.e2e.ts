// A Text whose words run over elements in it (`<p>Total <b>40</b></p>`): it is the same one wherever a
// line names it by what it says. In parentheses with something read off it, with two things said of it, as
// one of so many, inside another thing; on a page and on a live session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<!doctype html><meta charset="utf-8"><title>Words over elements</title>
<style>.kg::after { content: " kg"; } .red { color: rgb(255, 0, 0); }</style>
<section aria-label="Order"><h2>Your order</h2>
  <p id="total">Total <b>40</b></p><p class="kg" id="weight">42</p><p>Sek<b>ret</b> code</p>
  <p id="long">Super&shy;cali&shy;fragi<b>lis&shy;tic</b></p>
  <div id="note"><span>Paid by <a href="/ada">Ada <i>Lovelace</i></a></span><p>Sent <b>late</b></p></div>
</section>
<section aria-label="Empty"><p>Un<b>paid</b><br>since May</p></section>
<ul><li>One <i>x</i></li><li>Two <i>y</i></li></ul>
<label>Name <input value="Sent"></label>
<label>Pick <select><option>None</option><option>Super&shy;cali one</option><option>No&#8288;break</option></select></label>
<p style="display: none">Gone <b>away</b></p>
<a href="/docs">Docs <b>page</b></a>`;

test('a Text whose words run over elements is found by them wherever a line says so', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  for (const [way, run] of [
    ['test', (line: string) => runSentence(page, line, { timeout: 400 })],
    ['session', (line: string) => runOnDriver(host, line, { timeout: 400 })],
  ] as const) {
    for (const line of [
      // Read off it, and looked for in it.
      'ensure (the Text containing "Total") text is "Total 40"',
      'ensure (the 1st Text starting with "Tot") text is "Total 40"',
      'ensure (the Text containing "Total")\'s "id" attribute is "total"',
      'ensure the first number in the Text containing "Total" is 40',
      'save (the Text containing "Total") text as "a", then ensure "{{a}}" is "Total 40"',
      'ensure (the Text containing "Ada") text is "Ada Lovelace"',
      // By every way its words are read: with those its style draws, and pieces that touch as one word.
      'ensure (the Text containing "42 kg")\'s "id" attribute is "weight"',
      'ensure (the "42 kg" Text)\'s "id" attribute is "weight"',
      'ensure (the Text containing "Sekret") text contains "code"',
      // Where a word may break nobody reads a sign, whether the line has it or not.
      'ensure (the Text containing "Supercali")\'s "id" attribute is "long"',
      'ensure (the "Supercalifragilistic" Text)\'s "id" attribute is "long"',
      'ensure (the Text containing "Super\u00adcali") text is "Supercalifragilistic"',
      'ensure (the Text containing "Supercali") text starts with "Super\u00adcali"',
      'select "Supercali one" from the "Pick" Dropdown, then ensure the "Pick" Dropdown is "Supercali one"',
      'set the "Pick" Dropdown to "None", then set the "Pick" Dropdown to "Super\u00adcali one", then ensure the "Pick" Dropdown is "Supercali one"',
      'select "Nobreak" from the "Pick" Dropdown, then ensure the "Pick" Dropdown is "Nobreak"',
      'ensure any "Supercali" Match in "a Super\u00adcali b" exists',
      'replace every "Supercali" Match in "a Super\u00adcali b" with "x" as "r", then ensure "{{r}}" is "a x b"',
      'ensure "1\u00ad2" number is greater than 5',
      'ensure the Text containing "Unpaid since" is visible',
      'ensure (the Text containing "Unpaid since") text contains "May"',
      // By two things said of it, a pattern, a list, what another thing holds.
      'ensure (the Text containing "Total" that contains "40") text is "Total 40"',
      'ensure (the Text containing /l 4/) text is "Total 40"',
      'ensure (the Text containing ("Paid" and "late")) text contains "Ada"',
      'click the Text that is "Total 40", then ensure it is "Total 40"',
      'ensure (the Text containing "late" that starts with the "Name" Textbox text) text is "Sent late"',
      // In a place, and as what a place holds.
      'in the "Order" Section, ensure (the Text containing "Total") text is "Total 40"',
      'ensure (the Text containing "Total" in the "Order" Section) text is "Total 40"',
      'ensure the "Order" Section contains a Text that is "Total 40"',
      'ensure the "Empty" Section does not contain a Text that is "Total 40"',
      // By a thing it holds, and as what it is.
      'ensure the Text containing the "Ada Lovelace" Link is visible',
      'ensure (the Text containing the "Ada Lovelace" Link) text is "Paid by Ada Lovelace"',
      'ensure (the Text containing "Paid" that contains the "Ada Lovelace" Link) text contains "by"',
      'ensure the Text containing the "Docs page" Link is not visible',
      'click the Text containing "Total", then ensure it is a Text',
      'click the "x" Text, then ensure it is a Text',
      // One of so many.
      'ensure any Text is "Total 40", then ensure it contains "Total"',
      'ensure at least 1 Text contains "Sekret code"',
      'ensure exactly 2 Texts start with "Sent"',
      'ensure no Text contains "Total 41"',
      'ensure no Text contains "Gone away"',
      'ensure any Text does not contain "Total"',
      // An Element is the innermost too; a thing told by its role is itself, also round another.
      'ensure (the Element containing "Total") text is "Total 40"',
      'ensure (the Link containing "Docs")\'s "href" attribute is "/docs"',
      'ensure (the Textbox containing "Sent")\'s label is "Name"',
      'ensure (the List containing "Two") text contains "One"',
    ])
      await run(line);
    for (const [line, why] of [
      ['ensure no Text contains "Total 40"', /it holds for 1 of \d+/],
      ['ensure no Text is "42 kg"', /it holds for 1 of \d+/],
      ['ensure the Text containing the "Ada Lovelace" Link is not visible', /is visible/],
      ['click the "Empty" Section, then ensure it is a Text', /it holds for 0 of 1/],
      ['ensure no Text contains "Total 40" and is visible', /it holds for 1 of \d+/],
      ['ensure no Element contains "Total 40"', /it holds for 1 of \d+/],
      ['ensure exactly 2 Texts contain "Total"', /it holds for 1 of \d+/],
      ['ensure (the Text containing "Total") text is "40"', /it is "Total 40"/],
      ['ensure (the Text containing "Gone") text is "Gone away"', /no Text was found/],
      ['get (the Text containing "Total") number', /"Total 40" cannot be read as number/],
      ['get (the Text containing "e") text', /elements match Text/],
    ] as const)
      await assert.rejects(run(line), why, `${way}: ${line}`);
  }
  // Read off every one, each is the innermost that says so; with nothing said, each with words right in it.
  for (const [line, texts] of [
    ['get (every Text containing "o" in the 1st List) text', ['Two y']],
    ['get (every Text in the 1st List) text', ['One x', 'x', 'Two y', 'y']],
    ['get (every Text containing "Supercali") text', ['Supercalifragilistic']],
    ['get (every Text not containing "x" in the 1st List) text', ['Two y', 'y']],
  ] as const)
    assert.deepEqual(await runSentence(page, line), texts, line);
});

test('how many Texts said something is told of what a page showed, too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'past.spec.ts': `import { expect, pb, test } from 'playblocks';
const LAST = ' in the last 5 seconds';
test('a line that went', async ({ page }) => {
  await page.setContent('<p>Total <b>40</b></p><p id="gone">Saved <i>just now</i></p><button onclick="gone.remove()">Go</button>');
  await pb('click the "Go" Button');
  await pb('ensure no Text contains "Saved just now"');
  for (const held of ['any Text contained "Saved just now"', 'any Text was "Total 40"', 'exactly 1 Text contained "Total 40"', 'no Text contained "Total 41"'])
    await pb('ensure ' + held + LAST);
  for (const not of ['no Text contained "Saved just now"', 'no Text was "Total 40"', 'any Text contained "Total 41"'])
    await expect(pb('ensure ' + not + LAST, { timeout: 300 }), not).rejects.toThrow(/looked back/);
});
`,
  });
  const r = await runTests(dir, {});
  assert.deepEqual([r.passed, r.failed], [1, 0], JSON.stringify(r.failures));
});
