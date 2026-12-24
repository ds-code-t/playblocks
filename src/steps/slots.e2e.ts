// A slot of a line (`'Button/Link: {{x}}'`) on a real page: each kind filled rightly, wrongly and with
// nothing, in what a step acts on, types, checks and names, and a slot for a word before the line is read.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, flow, withScope } from '../data/index.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(() => browser?.close());
beforeEach(() =>
  page.setContent(`<title>-</title>
    <button onclick="hit('button Save')" ondblclick="hit('twice Save')">Save</button>
    <button onclick="hit('button Both')">Both</button> <a href="#" onclick="hit('link Both')">Both</a>
    <a href="#" onclick="hit('link Help')">Help</a>
    <button onclick="hit('button 5')">5</button>
    <label>Amount <input id="n"></label>
    <table aria-label="Orders"><tr><td>Ada</td><td><button onclick="hit('open Ada')">Open</button></td></tr>
    <tr><td>Bo</td><td><button onclick="hit('open Bo')">Open</button></td></tr></table>
    <p>Total 40</p>
    <script>function hit(x) { document.title = x; }</script>`),
);

const run = (line: string) => runSentence(page, line, { timeout: 600 });
const amount = () => page.locator('#n').inputValue();
const inTest = (fn: () => Promise<void>) => withScope('test', 'slots', fn);

test('a slot for a thing: a text is its name, a kept element is itself, anything else is refused', () =>
  inTest(async () => {
    data.set('t', 'Save');
    await run(`click 'Button: {{t}}'`);
    assert.equal(await page.title(), 'button Save');
    // Of several types, the one that is there.
    data.set('t', 'Help');
    await run(`click 'Button/Link: {{t}}'`);
    assert.equal(await page.title(), 'link Help');
    // Both are there: which is meant cannot be told.
    data.set('t', 'Both');
    await assert.rejects(run(`click 'Button/Link: {{t}}'`), /2 elements match/);
    // A tag stands for the types that carry it.
    data.set('t', 'Amount');
    await run(`enter "7" into '@typeable: {{t}}'`);
    assert.equal(await amount(), '7');
    // A kept element of the kind, and one that is none.
    await run('hover over the "Save" Button as "b"');
    await run(`click 'Button/Link: {{b}}'`);
    assert.equal(await page.title(), 'button Save');
    await run('hover over the Row containing "Bo" as "r"');
    await assert.rejects(
      run(`click 'Button: {{r}}'`),
      /'Button: \{\{r\}\}' takes a Button, and \{\{r\}\} holds a Row/,
    );
    await run(`click the "Open" Button in 'Row: {{r}}'`);
    assert.equal(await page.title(), 'open Bo');
    await run(`in 'Row: {{r}}', click the "Open" Button`);
    await run(`ensure 'Row: {{r}}' contains "Bo"`);
    await run(`ensure 'Row: {{r}}' is visible`);
    await assert.rejects(run(`ensure 'Row: {{b}}' is visible`), /takes a Row, and \{\{b\}\} holds a Button/);
    // A number is no thing.
    data.set('n', 5);
    await assert.rejects(run(`click 'Button: {{n}}'`), /takes a Button, and \{\{n\}\} holds the number 5/);
    // Filled with nothing it stays what it is, and the step says so.
    await assert.rejects(run(`click 'Button: {{nobody}}'`), /'Button: \{\{nobody\}\}' is not filled/);
    data.set('e', '');
    await assert.rejects(run(`click 'Button: {{e}}'`), /'Button: \{\{e\}\}' is not filled/);
  }));

test('a slot for a value: a text is read as its kind, anything else is of it already', () =>
  inTest(async () => {
    data.set('a', '1,234.50');
    await run(`enter 'number: {{a}}' into the "Amount" Textbox`);
    assert.equal(await amount(), '1234.5');
    data.set('a', 'ten');
    await assert.rejects(
      run(`enter 'number: {{a}}' into the "Amount" Textbox`),
      /'number: \{\{a\}\}' takes a number, and \{\{a\}\} holds "ten"/,
    );
    assert.equal(await amount(), '1234.5');
    // A list is no number, a true is no text.
    data.set('l', [1, 2]);
    await assert.rejects(
      run(`enter 'number: {{l}}' into the "Amount" Textbox`),
      /takes a number, and .*\[1,2\]/,
    );
    data.set('yes', true);
    await assert.rejects(run(`log 'text: {{yes}}'`), /takes a text, and \{\{yes\}\} holds the boolean true/);
    await run(`log 'data: {{yes}}'`);
    // Several kinds: the one it fits. A plain text that fits two is refused.
    data.set('d', '2026-12-24');
    await run(`ensure 'number/date: {{d}}' is before "2027-01-01"`);
    data.set('five', '5');
    await assert.rejects(
      run(`log 'text/number: {{five}}'`),
      /takes one of its kinds, and \{\{five\}\} holds "5"/,
    );
    await run(`ensure 'number: {{five}}' is less than 6`);
    await run(`ensure 'number: {{five}}' is "5.0"`);
    await run(`ensure the "Total 40" Text contains 'text: {{t}}'`).catch((e: Error) =>
      assert.match(e.message, /'text: \{\{t\}\}' is not filled/),
    );
    // Read further, compared, saved and asked for its truth as the kind it is.
    await run(`save 'date: {{d}}' as "saved"`);
    assert.equal(String(data.get('saved')), '2026-12-24');
    await run(`ensure 'date: {{d}}'s month is 12`);
    data.set('done', 'no');
    await assert.rejects(run(`ensure 'boolean: {{done}}'`));
    await run(`if 'boolean: {{done}}' then click the "Save" Button, else click the "Help" Link`);
    assert.equal(await page.title(), 'link Help');
    // No kind: whatever it holds, and never nothing.
    await run(`set the "Amount" Textbox to '{{five}}'`);
    assert.equal(await amount(), '5');
    await assert.rejects(run(`enter '{{nobody}}' into the "Amount" Textbox`), /found nothing|is not filled/);
    data.set('e', '');
    await assert.rejects(run(`enter '{{e}}' into the "Amount" Textbox`), /'\{\{e\}\}' is not filled/);
    // A name in front of a type is a value.
    data.set('t', 'Save');
    await run(`click the 'text: {{t}}' Button`);
    assert.equal(await page.title(), 'button Save');
  }));

flow('Weigh', { inputs: { most: { kind: '@orderable' } } }, async ({ most }) => most);

test('a slot, and an input, whose kind is a tag of value types takes whatever carries it', () =>
  inTest(async () => {
    // A number, an amount of money or a length of time: it stays the text it is.
    data.set('a', '0420');
    await run(`enter '@orderable: {{a}}' into the "Amount" Textbox`);
    assert.equal(await amount(), '0420');
    await run(`ensure '@orderable: {{a}}' is greater than 5`);
    await run(`ensure '@orderable: {{a}}' equals "0420"`);
    // One type and its variants: it is of that type, with its members.
    data.set('a', '$5');
    await run(`ensure '@orderable: {{a}}'s amount is 5`);
    data.set('d', '2026-12-24');
    await run(`ensure '@dated: {{d}}' is before "2027-01-01"`);
    await run(`ensure '@dated: {{d}}'s month is 12`);
    data.set('a', 'Ada');
    await run(`ensure '@sized: {{a}}' is "Ada"`);
    await assert.rejects(
      run(`ensure '@orderable: {{a}}' is greater than 5`),
      /takes what carries @orderable \(a number, .* and more\), and \{\{a\}\} holds "Ada"/,
    );
    await run(`run "Weigh" passing "most" set to "42" as "w"`);
    assert.equal(data.get('w'), '42');
    // What a thing holds is asked as a text is.
    await run(`run "Weigh" passing "most" set to the "5" Button as "w"`);
    assert.equal(data.get('w'), '5');
    await assert.rejects(
      run(`run "Weigh" passing "most" set to the "Save" Button as "w"`),
      /the most of .*Weigh.* is what carries @orderable .*, and this is "Save"/,
    );
  }));

test('a thing or a value: where it stands says which, and a text that could be both is refused', () =>
  inTest(async () => {
    data.set('five', '5');
    await run(`click 'Button/number: {{five}}'`);
    assert.equal(await page.title(), 'button 5');
    await assert.rejects(run(`log 'Button/number: {{five}}'`), /which is a number and the name of a Button/);
    data.set('five', 5);
    await run(`log 'Button/number: {{five}}'`);
  }));

test('a slot for a word is filled before the line is read, and never brings in more than one', () =>
  inTest(async () => {
    data.set('how', 'double-click');
    await run(`'click/double-click: {{how}}' the "Save" Button`);
    assert.equal(await page.title(), 'twice Save');
    data.set('how', 'click');
    await run(`'~verb: {{how}}' the "Help" Link`);
    assert.equal(await page.title(), 'link Help');
    data.set('how', 'hover over');
    await assert.rejects(
      run(`'click/double-click: {{how}}' the "Save" Button`),
      /takes one of click, double-click, and \{\{how\}\} holds "hover over"/,
    );
    data.set('how', 'click the "Help" Link, then click');
    await assert.rejects(
      run(`'~verb: {{how}}' the "Save" Button`),
      /takes one word \(verb\), and \{\{how\}\}/,
    );
    data.set('how', 'clik');
    await assert.rejects(
      run(`'~verb: {{how}}' the "Save" Button`),
      (e: Error & { possibleCause?: string }) =>
        /takes one word/.test(e.message) && /"click"/.test(String(e.possibleCause)),
    );
    await assert.rejects(
      run(`'~verb: {{nobody}}' the "Save" Button`),
      /'~verb: \{\{nobody\}\}' is not filled/,
    );
    // One that may be filled with nothing vanishes.
    await run(`ensure the "Total 40" Text '~adverb/~none: {{nobody}}' contains "Total"`);
    await assert.rejects(run(`ensure the "Total 40" Text '~adverb/~none: {{nobody}}' contains "total"`));
    data.set('how', 'loosely');
    await run(`ensure the "Total 40" Text '~adverb/~none: {{how}}' contains "total"`);
    // What a claim is made with, and what happens when it fails.
    data.set('claim', 'starts with');
    await run(`ensure the "Total 40" Text '~claim: {{claim}}' "Total"`);
    data.set('mode', 'try');
    assert.equal(await run(`'ensure/try: {{mode}}' the "Nobody" Button is visible`), false);
    data.set('mode', 'ensure');
    await assert.rejects(run(`'ensure/try: {{mode}}' the "Nobody" Button is visible`));
  }));
