// What a thing says of itself is what a person sees of it: a field's label and name, a button's, the
// options of a list; and a number is typed into a field as this run's numbers are written. On a page and
// on a live session alike.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { useLocale } from '../lexicon/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(async () => {
  clearLooseFlags();
  await browser?.close();
});

/** Lists whose options are not all there for a person: in a group that is hidden, or open with some out of sight. */
const LISTS = `
  <label>Fruit <select><optgroup label="Ripe"><option>Fig</option></optgroup>
    <optgroup label="Gone" hidden><option>Plum</option></optgroup></select></label>
  <b id="t">Town</b> <div role="combobox" aria-expanded="true" aria-controls="l" aria-labelledby="t" tabindex="0">Bern</div>
  <ul role="listbox" id="l"><li role="option">Bern</li><li role="option" style="visibility:hidden">Rome</li>
    <li role="option">Oslo</li></ul>`;

const LABELS = `
  <style>.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}</style>
  <label>Phone<span style="display:none"> hidden help</span><input></label>
  <label for="mail">Email<span class="sr"> (required)</span></label><input id="mail">
  <label for="vis">Vis<span style="visibility:hidden"> no</span></label><input id="vis">
  <label>Size <select id="size"><option>S</option><option hidden>XS</option><option style="display:none">XXS</option>
    <option>L</option></select></label>
  <div><div id="row">Bread</div><div id="qty">Qty</div><input aria-labelledby="row qty"></div>
  <label>Agree <input type="checkbox"> to <a href="#">terms</a></label>
  <label for="two">First</label><label for="two">Second</label><input id="two">
  <div id="hid" style="display:none">Hidden label</div><input aria-labelledby="hid">
  <label for="notes">Notes <button>?</button></label><textarea id="notes">abc</textarea>
  <button>Delete<span class="sr"> order 5</span></button>`;

for (const how of ['page', 'session'] as const) {
  const on = (html: string, fn: (run: (line: string) => Promise<unknown>) => Promise<void>) => async () => {
    await page.setContent(html);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    await withScope('test', 'as seen', () =>
      fn((line) =>
        how === 'page'
          ? runSentence(page, line, { timeout: 600 })
          : runOnDriver(host, line, { timeout: 600 }),
      ),
    );
  };

  test(
    `a label, a name and a list's options hold what is seen (${how})`,
    on(LABELS, async (run) => {
      for (const [thing, label] of [
        ['the "Phone" Textbox', 'Phone'],
        ['the "Email" Textbox', 'Email'],
        ['the "Vis" Textbox', 'Vis'],
        ['the "Agree to terms" Checkbox', 'Agree to terms'],
        ['the "First" Textbox', 'First'],
        ['the "Notes" Textarea', 'Notes'],
        ['the "Delete" Button', 'Delete'],
        // Tied to two texts, it is both; a label nobody sees is what names the field for want of another.
        ['(the Textbox whose label is "Bread Qty")', 'Bread Qty'],
        ['the "Hidden label" Textbox', 'Hidden label'],
      ]) {
        await run(`ensure ${thing}'s label is "${label}"`);
        await run(`ensure ${thing}'s name is "${label}"`);
      }
      await run('click the Textbox whose label is "Phone"');
      await run('click the Textbox whose name is "Email"');
      await run(`ensure the "Size" Dropdown's options are "S" and "L"`);
      await run(`save the "Size" Dropdown's options as "sizes"`);
      assert.deepEqual((resolve('{{$all(sizes)}}') as unknown[]).map(String), ['S', 'L']);
    }),
  );

  test(
    `the options of a list are those a person finds in it (${how})`,
    on(LISTS, async (run) => {
      await run(`ensure the "Fruit" Dropdown's options are "Fig"`);
      await run(`save the "Town" Dropdown's options as "towns"`);
      assert.deepEqual((resolve('{{$all(towns)}}') as unknown[]).map(String), ['Bern', 'Oslo']);
    }),
  );

  test(
    `a number is typed as this run writes numbers, and as a number field takes it (${how})`,
    on(
      '<label>Count <input id="count"></label><label>Amount <input id="amount" type="number" step="0.01"></label>',
      async (run) => {
        const held = (id: string) => page.locator(`#${id}`).inputValue();
        const typed = async (line: string) => {
          await page.locator('#count').fill('');
          await run(line);
          return held('count');
        };
        await run('save "0.1" number plus "0.2" number as "sum"');
        assert.equal(data.get('sum'), 0.3);
        assert.equal(await typed('enter {{sum}} into the "Count" Textbox'), '0.3');
        useLocale(() => ({ dateOrder: 'day-first', decimalMark: ',' }));
        try {
          assert.equal(await typed('enter "1,5" number into the "Count" Textbox'), '1,5');
          await run('save "1,5" number as "x"');
          assert.equal(await typed('enter {{x}} into the "Count" Textbox'), '1,5');
          assert.equal(await typed('set the "Count" Textbox to {{x}} plus "0,25" number'), '1,75');
          // What was typed reads back as the number it is.
          await run('ensure the "Count" Textbox number is "1,75" number');
          await run('ensure the "Count" Textbox is {{x}} plus "0,25" number');
          assert.equal(await typed('set the "Count" Textbox to "€1,5" money plus "€0,25" money'), '€1,75');
          // Among other words it is a text's.
          assert.equal(await typed('enter "{{x}} kg" into the "Count" Textbox'), '1.5 kg');
          // A number field holds a point, whatever the locale.
          await run('set the "Amount" Textbox to {{x}} plus "0,25" number');
          assert.equal(await held('amount'), '1.75');
          await run('set the "Amount" Textbox to "2,5"');
          assert.equal(await held('amount'), '2.5');
        } finally {
          useLocale(() => ({}));
        }
      },
    ),
  );

  test(
    `the number of a number field, a slider and a bar reads as a person of the locale writes it (${how})`,
    on(
      `<label>Weight <input id="weight" type="number" step="any" value="1.234"></label>
       <label>Copy <input id="copy" type="number" step="any"></label> <label>Note <input id="note"></label>
       <label>Level <input id="level" type="range" min="0" max="2" step="0.125" value="0.125"></label>
       <style>[role]{display:inline-block;width:40px;height:20px;background:#999}</style>
       <span role="slider" tabindex="0" aria-label="Drawn" aria-valuenow="1.234"></span>
       <span role="spinbutton" tabindex="0" aria-label="Turned" aria-valuenow="1.234"></span>
       <label>Tank <meter value="0.125"></meter></label> <label>Load <progress value="0.125"></progress></label>
       <label>Price <input id="price" value="1.234"></label>`,
      async (run) => {
        const held = (id: string) => page.locator(`#${id}`).inputValue();
        const fails = (line: string, why: RegExp) => assert.rejects(run(line), why, line);
        useLocale(() => ({ dateOrder: 'day-first', decimalMark: ',' }));
        try {
          for (const thing of ['"Weight" Spinbutton', '"Drawn" Slider', '"Turned" Spinbutton']) {
            await run(`ensure the ${thing} number is "1,234" number`);
            await run(`ensure the ${thing} number is less than 2`);
            await fails(`ensure the ${thing} number is "1234" number`, /1[.,]234/);
            await fails(`ensure the ${thing} number is greater than 1000`, /1[.,]234/);
          }
          for (const bar of ['"Level" Slider', '"Tank" Meter', '"Load" Progressbar'])
            await run(`ensure the ${bar} number is "0,125" number`);
          // As text it is what a person writes, and a filter goes by what a check reads.
          await run('ensure the "Weight" Spinbutton is "1,234"');
          await run('ensure the "Drawn" Slider is "1,234"');
          await run('ensure the 1st Spinbutton containing "1,234" is visible');
          await fails('ensure any Spinbutton containing "1.234" is visible', /1\.234/);
          // One typed into another, straight, saved or added to, is the same number.
          await run('set the "Copy" Spinbutton to the "Weight" Spinbutton value');
          assert.equal(await held('copy'), '1.234');
          await run('save the "Weight" Spinbutton as "w"');
          await run('set the "Copy" Spinbutton to "1"');
          await run('enter {{w}} into the "Note" Textbox');
          assert.equal(await held('note'), '1,234');
          await run('set the "Copy" Spinbutton to {{w}}');
          assert.equal(await held('copy'), '1.234');
          await run('set the "Weight" Spinbutton to the "Weight" Spinbutton number plus 1');
          assert.equal(await held('weight'), '2.234');
          await run('save "3,75" number as "x"');
          await run('set the "Copy" Spinbutton to {{x}}, then ensure it is {{x}}');
          // The keys that move a slider are counted by what it holds.
          await run('set the "Level" Slider to "1,5"');
          assert.equal(await held('level'), '1.5');
          await run('ensure the "Level" Slider is "1,5"');
          // A text field holds what stands in it.
          await run('ensure the "Price" Textbox number is "1234" number');
        } finally {
          useLocale(() => ({}));
        }
        await run('ensure the "Copy" Spinbutton is "3.75"');
      },
    ),
  );
}
