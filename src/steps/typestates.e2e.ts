// What a type says of a state is heard by every line: a check of one state or of two, a filter, a how-many word,
// a condition, `it` and a kept name. So a pressed button is ticked as a Toggle, a box says the words of its label
// where a check looks into them, as where it is found by them, and a drop-down that only asks for a choice has
// none. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const lamp = (name: string, on = '') => `<span class="lamp ${on}">${name}</span>`;
const card = (name: string, price: string) =>
  `<label style="border:1px solid"><input type="radio" name="plan"><b>${name}</b> <i>${price}</i></label>`;
const drawn = (name: string, says: string, mark = '') =>
  `<span id="for-${name}">${name}</span><button type="button" role="combobox" aria-expanded="false" ${mark}
     aria-labelledby="for-${name}"><span>${says}</span></button>`;
const PAGE = `${lamp('A', 'on')}${lamp('B')}
  <button aria-pressed="true">Bold</button><button aria-pressed="false">Italic</button><button aria-pressed="mixed">Mixed</button>
  ${card('Pro plan', '$15')}${card('Team plan', '$40')}
  <label><input type="checkbox">News</label><label>City <input value="Paris"></label>
  <label>Town <select><option value="" disabled selected>Pick a town</option><option>Oslo</option></select></label>
  <label>Home <select><option value="" disabled>Pick a town</option><option selected>Oslo</option></select></label>
  <label>Any <select multiple><option>Oslo</option><option>Rome</option></select></label>
  ${drawn('From', 'Pick a town', 'data-placeholder=""')}${drawn('To', 'Oslo')}`;

/** Lines that hold; `not`: the ones of the same things that do not. */
const HOLD = [
  // A type that says how a state shows.
  'ensure the "A" Lamp is checked',
  'ensure the "A" Lamp is checked and visible',
  'ensure exactly 1 Lamp is checked and visible',
  'ensure the checked Lamp is the "A" Lamp',
  'ensure exactly 1 Lamp that is checked is visible',
  'ensure the "A" Lamp is visible, then ensure it is checked',
  'ensure the "B" Lamp is visible, then ensure it is not checked',
  'save the "A" Lamp as "k", then ensure {{k}} is checked',
  'save the "Bold" Button as "k", then ensure {{k}} is checked',
  'ensure any of (the "A" Lamp and the "B" Lamp) is checked and visible',
  // A pressed button, as a Toggle.
  'ensure the "Bold" Toggle is checked',
  'ensure the "Bold" Toggle is "true"',
  'ensure the "Bold" Toggle is filled',
  'ensure the "Bold" Toggle has a value',
  'ensure the "Italic" Toggle is unchecked',
  'ensure the "Italic" Toggle is empty',
  'ensure the "Italic" Toggle has no value',
  'ensure the "Mixed" Toggle is "partly checked"',
  'ensure the "Mixed" Toggle is not empty',
  'ensure the "Mixed" Toggle is not checked',
  'ensure the "Mixed" Toggle is not unchecked',
  'ensure the checked "Bold" Toggle is visible',
  'ensure exactly 1 Toggle is checked and visible',
  // A card is what stands in its label, where a word looks into it, and never its value.
  'ensure the "Pro plan" Radio contains "$15"',
  'ensure exactly 2 Radios contain "plan"',
  'ensure the Radio containing "$40" is visible, then ensure it contains "Team"',
  'ensure the Checkbox contains "News"',
  'ensure the Checkbox is "false"',
  'ensure the "City" Textbox does not contain "City"',
  'ensure exactly 1 Text contains "News"',
  // A drop-down that asks for a choice has none, whoever draws it.
  'ensure the "Town" Dropdown is empty',
  'ensure the "Town" Dropdown has no value',
  'ensure the "Any" Dropdown is empty',
  'ensure the "From" Dropdown is empty',
  'ensure the "From" Dropdown has no value',
  `ensure the "From" Dropdown's label is "From"`,
  'ensure the "Home" Dropdown is filled',
  'ensure the "Home" Dropdown has a value',
  'ensure the "To" Dropdown is filled',
  'ensure the "To" Dropdown is "Oslo"',
];
const NOT = [
  'save the "Italic" Button as "k", then ensure {{k}} is checked',
  'save the "Italic" Button as "k", then ensure {{k}} is filled',
  'ensure no Lamp is checked and visible',
  'ensure the "A" Lamp is visible, then ensure it is not checked',
  'ensure every Lamp is checked and visible',
  'ensure the "Bold" Toggle is not checked',
  'ensure the "Italic" Toggle is filled',
  'ensure the "Italic" Toggle has a value',
  'ensure no Radio contains "$40"',
  'ensure the "Pro plan" Radio does not contain "$15"',
  'ensure the "Pro plan" Radio contains "$40"',
  'ensure no Checkbox contains "News"',
  'ensure the "News" Checkbox is "News"',
  'ensure the "Town" Dropdown is filled',
  'ensure the "From" Dropdown is filled',
  'ensure the "From" Dropdown has a value',
  'ensure the "Any" Dropdown is filled',
  'ensure the "Home" Dropdown is empty',
];

for (const how of ['page', 'session'] as const)
  test(`every line hears what a type says of a state (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    registerCategory('Lamp', {
      roles: [],
      css: '.lamp',
      tags: ['checkable'],
      states: { checked: '.on' },
    });
    t.after(async () => {
      unregisterCategory('Lamp');
      await browser.close();
    });
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (line: string, timeout: number) =>
      withScope('test', 'states', async () =>
        how === 'page' ? runSentence(page, line, { timeout }) : runOnDriver(host, line, { timeout }),
      );
    for (const line of HOLD) await run(line, 1500).catch((e) => assert.fail(`${line}: ${e.message}`));
    for (const line of NOT)
      await assert.rejects(run(line, 150), (e: { code?: string }) => e.code === 'E_ASSERT', line);
    await run(
      'if the "A" Lamp is checked and visible, click the "Bold" Button, else click the "Italic" Button',
      1500,
    );
    // The failure says the words it was asked of.
    await assert.rejects(
      run('ensure the "Pro plan" Radio contains "$30"', 100),
      /but it shows "Pro plan \$15"/,
    );
  });
