// A value read through a value type is what the type gives, in whatever slot of a step it stands.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { clearLooseFlags, flagsNow } from '../records/index.ts';
import { maskText } from '../template/index.ts';
import { runSentence } from './run.ts';

test('a value read through a type is typed, saved, logged and compared as the type gives it', async (t: TestContext) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent('<label>Note <input id="n"></label><label>Other <input id="o"></label>');
  const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
  const note = () => page.locator('#n').inputValue();
  await withScope('test', 'typed values', async () => {
    data.set('c', 'rgb(255, 0, 0)');
    await ok('enter "{{c}}" hex into the "Note" Textbox');
    assert.equal(await note(), '#ff0000');
    await ok('ensure the "Note" Textbox is "{{c}}" hex');
    await ok('set the "Note" Textbox to {{c}} hex');
    assert.equal(await note(), '#ff0000');
    await ok('save "{{c}}" hex as "h"');
    assert.equal(String(data.get('h')), '#ff0000');
    assert.equal(await ok('return "7" number'), 7);
    await page.locator('#n').fill('');
    await ok('enter "Order ABC" lowercase into the "Note" Textbox');
    assert.equal(await note(), 'order abc');
    await ok('set the "Note" Textbox to "0.5 minutes" duration');
    assert.equal(await note(), '0.5 minutes', 'as it is written: its number is {{(x.plain)}}');
    // A value that is not one stops the step before it touches the page.
    await assert.rejects(ok('set the "Note" Textbox to "ten" number'), /"ten" cannot be read as number/);
    await assert.rejects(
      ok('enter "85003 Phoenix" zip-code into the "Note" Textbox'),
      /cannot be read as zip-code/,
    );
    assert.equal(await note(), '0.5 minutes');
    // Masked: the page gets the value, and from then on nothing PlayBlocks says shows it.
    await ok('set the "Note" Textbox to "typ3d-in" mask');
    assert.equal(await note(), 'typ3d-in');
    assert.equal(maskText('typ3d-in'), '******');
    data.set('p', 'typ3d-ref');
    await ok('set the "Note" Textbox to "{{p}}!" mask');
    assert.equal(await note(), 'typ3d-ref!');
    assert.equal(maskText('typ3d-ref!'), '******');
    // Into each field a line names, and read off one.
    await ok('set every Textbox to "typ3d-all" mask');
    assert.equal(await page.locator('#o').inputValue(), 'typ3d-all');
    await page.locator('#o').fill('typ3d-read');
    await ok('save the "Other" Textbox mask as "kept"');
    assert.match(String(data.get('kept')), /^\[~mask: pbm-/);
    await ok('set the "Note" Textbox to "{{kept}}"');
    assert.equal(await note(), 'typ3d-read');
    assert.equal(maskText('typ3d-read'), '******');
    // In a check a masked value is its secret, written there, filled or stored; a raw one is its text.
    await ok('ensure the "Other" Textbox is {{kept}}');
    await ok('ensure {{kept}} is "typ3d-read"');
    await ok('ensure every Textbox is "{{kept}}" mask');
    data.set('t', 'typ3d-r');
    await ok('ensure every Textbox starts with "{{t}}" mask');
    await assert.rejects(ok('ensure the "Other" Textbox is "{{t}}" mask'), /typ3d|\*{6}|is/);
    await ok('save "12" raw as "twelve"');
    await ok('ensure {{twelve}} number is 12');
    await ok('ensure {{twelve}} is a number');
    // What a secret reads as is a secret too.
    data.set('mixed', 'TyP3d-Mixed');
    await ok('save "{{mixed}}" mask as "sealed"');
    await ok('set the "Note" Textbox to "{{sealed}}" lowercase');
    assert.equal(await note(), 'typ3d-mixed');
    assert.equal(maskText('typ3d-mixed'), '******');
    // Nothing found: there is nothing to mask, and it is flagged as any unfilled value is.
    clearLooseFlags();
    await ok('set the "Note" Textbox to "{{nobody}}" mask');
    assert.equal(await note(), '{{nobody}}');
    assert.match(String(flagsNow()[0]?.detail), /still held \{\{nobody\}\}/);
    assert.equal(maskText('null {{nobody}}'), 'null {{nobody}}');
  });
});

test('a check against a number or a named type on a page: none of it is no, two readings stop, a row that cannot be told is left out', async (t: TestContext) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const row = (name: string, price: string) =>
    `<tr><td>${name}</td><td>${price}</td><td><button>Pick ${name}</button></td></tr>`;
  await page.setContent(`
    <label>Note <input value="hello"></label><label>Memo <input></label>
    <label>Fee <input value="$5.00"></label><label>Either <input value="1,234"></label>
    <label>Order <input value="90071992547409931"></label><label>Due <input value="2026-02-30"></label>
    <label>Preis <input value="1.234,50 €"></label>
    <button onclick="this.textContent = 'saved'">save me</button>
    <table aria-label="Prices"><tr><th>Name</th><th>Price</th><th>Pick</th></tr>
      ${row('Ada', '$40')}${row('Bo', 'call us')}${row('Cy', '$1,234.50')}</table>
    <p id="log"></p>
    <script>document.querySelector('table').onclick = (e) => {
      if (e.target.tagName === 'BUTTON') document.querySelector('#log').textContent += e.target.textContent + ';';
    }</script>`);
  const run = (s: string) => runSentence(page, s, { timeout: 400 });
  const stops = (s: string, why: RegExp) => assert.rejects(run(s), why, s);
  await withScope('test', 'none of it', async () => {
    // The runner's own check of a field, and the evaluator's of a type named after it.
    for (const s of [
      'ensure the "Note" Textbox is not 5',
      'ensure the "Memo" Textbox is not 5',
      'ensure the "Fee" Textbox is 5',
      'ensure the "Note" Textbox money is not "$5"',
      'ensure the "Due" Textbox date is not "2026-03-02"',
      'ensure no Cell is 5',
      'ensure no Row with a Cell that is 41 is visible',
      'ensure the "Preis" Textbox money is "1234.5"',
      'ensure the "Preis" Textbox is greater than 1000',
      'ensure the "Order" Textbox is not "90071992547409930"',
      // What it is cannot be told, and that it is none of these can.
      'ensure the "Order" Textbox is not 5',
      'ensure the "Either" Textbox is not 5',
      'ensure the "Either" Textbox number is not 5',
      'ensure the "Either" Textbox is greater than 1',
      // One row holds, whatever "call us" is.
      'ensure any "Price" Cell is greater than "$50"',
      // Single quotes hold the words in them, also where they name a value that is kept.
      'save "hello" as "price", then ensure the "Note" Textbox is not \'price\'',
      'ensure the "Note" Textbox text is not \'price\'',
      'ensure the "Note" Textbox text is \'hello\'',
      'ensure the "Note" Textbox text is \'{{price}}\'',
      'save \'{"a":1}\' as "r", then ensure "{{r}}" json is \'{ "a": 1 }\'',
    ])
      await run(s);
    await stops('ensure the "Note" Textbox is 5', /is "hello", not "5"/);
    await stops('ensure the "Memo" Textbox is 5', /is "", not "5"/);
    await stops('ensure the "Fee" Textbox is not 5', /is "\$5\.00"/);
    await stops(
      'ensure the "Note" Textbox money is "$5"',
      /holds for 0 of 1 \("hello" cannot be read as money\)/,
    );
    await stops('ensure the "Due" Textbox date is "2026-03-02"', /no calendar has month 2, day 30/);
    for (const s of ['is 1234', 'is not 1234'])
      await stops(`ensure the "Either" Textbox ${s}`, /it could be 1234 or 1\.234/);
    await stops(
      'ensure the "Order" Textbox is "90071992547409930" number',
      /more digits than a number holds/,
    );
    await stops('ensure every "Price" Cell is greater than "$10"', /"call us"/);
    await stops('ensure the "Gone" Textbox number is 5', /: no Textbox is called "Gone"\n/);
    await stops('ensure "N/A" numerically equals "N/A"', /to equal "N\/A" \("N\/A" is blank/);
    await stops('ensure the "Note" Textbox is greater than 5', /"hello" has none/);
    await stops('ensure the "Note" Textbox is a number', /no thing is a number/);
    // An `if` takes its else, and stops on what could be two.
    await run('if the "Memo" Textbox is 5 then save "yes" as "took", else save "no" as "took"');
    assert.equal(data.get('took'), 'no');
    await stops('if the "Either" Textbox is 1234 then save "yes" as "took"', /it could be 1234 or 1\.234/);
    // One row that cannot be compared stops no search of the others.
    await run('click the "Pick Cy" Button in the Row with a "Price" Cell that is greater than "$50"');
    assert.equal(await page.locator('#log').textContent(), 'Pick Cy;');
    await stops(
      'ensure the Row with a "Name" Cell that is greater than "$50" is visible',
      /none of the \d could be compared/,
    );
    // A type after a filter's value reads that value.
    await run('click the Button containing "SAVE ME" lowercase');
    await run('ensure the "saved" Button is visible');
    await stops('ensure the Cell containing "soon" date is visible', /"soon" cannot be read as date/);
  });
});
