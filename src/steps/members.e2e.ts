// Members read off a real page: the order a label and a value are told in, each step of it with the
// next one beside it that would say otherwise; a member of a project's own type, by a query, an
// attribute and the kind of value it is; and what a save keeps of each.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data } from '../data/index.ts';
import { registerCategory } from '../element-types/index.ts';
import { standsFor } from '../lexicon/index.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(() => browser?.close());

const run = (line: string) => runSentence(page, line, { timeout: 400, mode: 'full' });
const refused = (line: string, why: RegExp) => assert.rejects(run(line), why, line);
/** What a save of something gives where its value is wanted. */
async function kept(what: string): Promise<unknown> {
  await run(`save ${what} as "kept"`);
  return standsFor(data.get('kept'));
}

test('a label is the one tied to a field, else its name for screen readers, else its placeholder', async () => {
  await page.setContent(`
    <label for="a">Tied</label><input id="a" name="a" aria-label="Spoken" placeholder="Hint">
    <span id="by">Tied by id</span><input id="b" aria-labelledby="by" placeholder="Hint b">
    <input id="c" aria-label="Spoken c" placeholder="Hint c">
    <input id="d" placeholder="Hint d">
    <input id="e">
    <label>Size <select id="f"><option>Small<option>Large</select></label>
    <select id="g"><option value="" disabled selected>Pick a colour<option>Red</select>
    <select id="h"><option>Red<option>Blue</select>
    <button id="i">Save</button>`);
  const of = (n: string) => `the ${n} Textbox's label`;
  assert.equal(await kept(of('1st')), 'Tied');
  assert.equal(await kept(of('2nd')), 'Tied by id');
  assert.equal(await kept(of('3rd')), 'Spoken c');
  assert.equal(await kept(of('4th')), 'Hint d');
  // Nothing says it: the save stops, and a search leaves it out.
  await refused(`save ${of('5th')} as "x"`, /cannot tell the label/);
  await run(`ensure exactly 4 Textboxes whose label is not empty are visible`);
  // The words of the label, without the options of the list inside it.
  assert.equal(await kept(`the 1st Dropdown's label`), 'Size');
  // What a list shows before anything is chosen is its placeholder; an option chosen is no label.
  assert.equal(await kept(`the 2nd Dropdown's label`), 'Pick a colour');
  await refused(`save the 3rd Dropdown's label as "x"`, /cannot tell the label/);
  assert.equal(await kept(`the Button's label`), 'Save');
});

test('a value is what is in the field, else the value for screen readers, else the words drawn', async () => {
  await page.setContent(`
    <label>Name <input value="Ada"></label> <label>Note <input value="old"></label>
    <label><input type="checkbox" checked> Terms</label> <label><input type="checkbox"> News</label>
    <label><input type="radio" name="r" checked> By post</label>
    <button role="switch" aria-checked="true">Night</button>
    <label>Volume <input type="range" min="0" max="100" value="30"></label>
    <label>Colour <select><option>Red<option selected>Blue</select></label>
    <label>Sizes <select multiple size="3"><option selected>S<option selected>M<option>L</select></label>
    <div role="progressbar" aria-label="Upload" aria-valuenow="40" aria-valuetext="40 of 100 files">Uploading</div>
    <div role="spinbutton" aria-label="Seats" aria-valuenow="3">three</div>
    <h2>Total</h2><p>  Pay   40 dollars </p>
    <img alt="Logo" src="x.png" width="9" height="9">`);
  await page.fill('input >> nth=1', 'new');
  for (const [what, value] of [
    ['the "Name" Textbox', 'Ada'],
    // What is typed, never the value the page was written with.
    ['the "Note" Textbox', 'new'],
    [`the "Note" Textbox's "value" attribute`, 'old'],
    ['the "Terms" Checkbox', true],
    ['the "News" Checkbox', false],
    ['the "By post" Radio Button', true],
    ['the "Night" Switch', true],
    ['the "Colour" Dropdown', 'Blue'],
    ['the "Sizes" Listbox', 'S, M'],
    ['the "Total" Heading', 'Total'],
  ] as const)
    assert.equal(await kept(what), value, what);
  assert.equal(String(await kept('the "Volume" Slider')), '30');
  assert.match(String(await kept('the "Upload" Progressbar')), /40/);
  // A picture holds nothing and draws no words.
  await refused('save the "Logo" Image value as "x"', /cannot tell the value/);
});

test("a type's own member: a query, an attribute, the kind of value it is, and a variant's before its type's", async () => {
  registerCategory('Order Card', {
    css: '.order',
    plural: 'Order Cards',
    members: {
      status: 'css=.status',
      due: { read: 'attribute:data-due', kind: 'date', about: 'when it is due' },
    },
    variants: [{ name: 'paid', query: 'css=.paid', members: { status: 'css=.stamp' } }],
  } as never);
  await page.setContent(`
    <div class="order" data-due="2026-12-24"><b>Ada</b> <i class="status">Open</i></div>
    <div class="order paid" data-due="2026-01-02"><b>Bo</b> <i class="status">old</i> <u class="stamp">Paid</u></div>
    <div class="order"><b>Cy</b></div>`);
  assert.equal(await kept(`the 1st Order Card's status`), 'Open');
  assert.equal(await kept(`the 2nd Order Card's status`), 'Paid');
  await run(`ensure the Order Card whose status is "Paid" contains "Bo"`);
  // It is compared as the kind it is, and read further by that kind's members.
  await run(`ensure the 1st Order Card's due is after "2026-06-01" date`);
  await run(`ensure the 1st Order Card's due's month is 12`);
  await run(`ensure exactly 1 Order Card whose due is before "2026-06-01" date is visible`);
  await refused(`ensure the 1st Order Card's status is "Closed"`, /it is "Open"/);
  await refused(`ensure the 1st Order Card's price is 3`, /price/);
});

test('a member of every one of a group, and a claim on the group itself', async () => {
  await page.setContent('<button>Save</button><button>Cancel</button><button>Close</button>');
  await run(`ensure the Buttons are visible, then ensure their count is 3`);
  await run(`ensure the Buttons are visible, then ensure they contain "a" or "e"`);
  await refused(`ensure the Buttons are visible, then ensure they contain "Save"`, /Save/);
  await refused(
    `ensure the Buttons are visible, then ensure their labels are "Save"`,
    /1 of 3; they are "Cancel", "Close"/,
  );
});

test("a dropdown's options against another's, their count, and one of several values or things", async () => {
  await page.setContent(`<label>A <select><option>Red<option>Blue</select></label>
    <label>B <select><option>Red<option>Blue</select></label><label>C <select><option>Red</select></label>`);
  await run(`ensure the "A" Dropdown's options equal the "B" Dropdown's options`);
  await refused(
    `ensure the "A" Dropdown's options equal the "C" Dropdown's options`,
    /they are "Red", "Blue"/,
  );
  await run(`ensure the "A" Dropdown's options' count is 2`);
  await run(`ensure the "A" Dropdown's options are none of ("Green" and "Pink")`);
  await run('ensure the "A" Dropdown is any of ("Red" and "Green")');
  await run('ensure the "A" Dropdown is none of ("Blue" and "Green")');
  await refused('ensure the "A" Dropdown is none of ("Red" and "Green")', /holds for 0 of 1/);
  // Things: the same one, whichever of them it is.
  await run('ensure the "B" Dropdown is any of (the "A" Dropdown and the "B" Dropdown)');
  await run('ensure the "C" Dropdown is none of (the "A" Dropdown and the "B" Dropdown)');
  await refused('ensure the "C" Dropdown is none of the Dropdowns', /holds for 0 of 1/);
  await refused('ensure the "B" Dropdown is none of (the "A" Dropdown and the "B" Dropdown)', /holds for 0/);
});

test('a member of a kept element is read off it as it is now; one of a saved value, off the value', async () => {
  await page.setContent(`<label>Name <input id="n" value="Ada"></label>
    <button onclick="this.textContent = 'Saved'">Save</button>`);
  await run(`click the "Save" Button as "button", then ensure {{button}}'s label is "Saved"`);
  assert.equal(await kept(`{{button}}'s label`), 'Saved');
  await run(`click the "Name" Textbox as "field", then ensure {{field}}'s "id" attribute is "n"`);
  await run(`ensure the "Name" Textbox's label is {{field}}'s label`);
  await run(`ensure {{field}}'s label is "Zip" or "Name"`);
  await refused(`ensure {{field}}'s label is "Zip"`, /it is "Name"/);
  data.set('order', { lines: ['a', 'b'], due: '2026-12-24' });
  await run(`ensure {{order.lines}}'s count is 2`);
  await run(`ensure {{order.due}} date's month is 12`);
  await refused(`ensure {{order.nothing}}'s label is "x"`, /nothing to read the label of/);
  await refused(
    `ensure {{order.due}}'s month is 12`,
    /nothing says which kind of value its month is a part of/,
  );
});
