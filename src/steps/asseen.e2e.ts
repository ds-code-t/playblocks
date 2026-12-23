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
}
