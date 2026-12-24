// A line that says what is not so fails, and the line that says the opposite holds: a thing held against a
// saved value goes by the value's kind, a pattern is a pattern wherever it stands, a how-many word counts
// what a name holds, the Dialog and the Page are the ones on the page, and a phrase on a thing works that
// thing however it is named. Each pair is two lines of which exactly one can be true.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { useLocale } from '../lexicon/index.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(() => browser?.close());

const HTML = `<title>Shop</title><h1>Shop</h1><p>ada@x.com</p><p>an Error came</p>
  <table><tr><td>One</td><td>$40.00</td><td>12/24/2026</td><td>5.0</td><td>baaa</td><td>Go now</td></tr></table>
  <label>Name <input id="name" value="Ada"></label> <label>Count <input id="count" value="3"></label>
  <label><input id="agree" type="checkbox">Agree</label>
  <label>Color <select id="color"><option>Red</option><option>Blue</option></select></label>
  <button>Go</button> <button>Stop</button>
  <div role="dialog" aria-label="Sign in"><p>Wrong password</p></div>`;

const TICKS = `<label><input type="checkbox">Agree</label> <label><input type="checkbox" checked>Terms</label>
  <label><input type="checkbox" class="some">Some</label> <label><input type="radio" checked>Express</label>
  <div role="switch" aria-checked="true" tabindex="0">Dark mode</div> <button aria-pressed="true">Bold</button>
  <img alt="Logo" width="40" height="40" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">
  <script>document.querySelector('.some').indeterminate = true</script>`;

/** Saved before every line. */
const SAVED = {
  l: ['Red', 'Blue'],
  none: [],
  ways: [['Red'], ['Blue']],
  way: ['Red'],
  five: 5,
  message: 'an error came',
  order: 'R-17',
  yes: true,
  no: false,
  nm: 'Name',
  ct: 'Count',
  ag: 'Agree',
  go: 'Go',
  gone: 'Nowhere',
};
const FIRST = `save "$40" money as "price", save "2026-12-24" date as "due", save "a+" regex as "as"`;

/** A line run on the page as it came, with what is saved; what it left behind. */
async function run(line: string, prepare = FIRST, html = HTML): Promise<void> {
  await page.setContent(html);
  await runSentence(page, prepare, { timeout: 400 });
  await runSentence(page, line, { timeout: 400 });
}

/** Of each pair, the first holds and the second fails. */
const pairs = (what: string, said: [holds: string, fails: string][], html = HTML) =>
  test(what, () =>
    withScope('test', what, async () => {
      useLocale(() => ({ dateOrder: 'month-first', decimal: 'point' }));
      const wrong: string[] = [];
      for (const [holds, fails] of said) {
        for (const [k, v] of Object.entries(SAVED)) data.set(k, v);
        await run(holds, FIRST, html).catch((e) =>
          wrong.push(`${holds} failed: ${(e as Error).message.split('\n')[0]}`),
        );
        await run(fails, FIRST, html).then(
          () => wrong.push(`${fails} did not fail`),
          (e) => assert.doesNotMatch((e as Error).message, /^cannot read|is not a function/, fails),
        );
      }
      useLocale(() => ({}));
      assert.deepEqual(wrong, []);
    }),
  );

pairs('a thing is held against a saved value by its kind, whichever side it stands on', [
  ['ensure the 2nd Cell is {{price}}', 'ensure the 2nd Cell is not {{price}}'],
  ['ensure any Cell is {{price}}', 'ensure no Cell is {{price}}'],
  ['ensure {{price}} is the 2nd Cell', 'ensure {{price}} is not the 2nd Cell'],
  ['ensure {{price}} is any of the Cells', 'ensure {{price}} is none of the Cells'],
  ['get the 2nd Cell, then ensure it is {{price}}', 'get the 2nd Cell, then ensure it is not {{price}}'],
  ['ensure the 3rd Cell is {{due}}', 'ensure the 3rd Cell is not {{due}}'],
  ['ensure the 4th Cell is {{five}}', 'ensure the 4th Cell is not {{five}}'],
  [
    'if the 2nd Cell is {{price}} then log "y", else fail the test with "else"',
    'if the 2nd Cell is not {{price}} then log "y", else fail the test with "else"',
  ],
  ['ensure "Ada" is the "Name" Textbox', 'ensure "Ada" is not the "Name" Textbox'],
  [
    'ensure the 6th Cell contains the "Go" Button\'s label',
    'ensure the 6th Cell does not contain the "Go" Button\'s label',
  ],
  [
    'ensure the "Go" Button is the "Go" Button\'s label',
    'ensure the "Stop" Button is the "Go" Button\'s label',
  ],
]);

pairs('a pattern is one against a saved value too, and stays one where it is kept', [
  ['ensure {{message}} contains /error/', 'ensure {{message}} does not contain /error/'],
  ['ensure "{{message}}" contains /ERROR/i', 'ensure "{{message}}" does not contain /ERROR/i'],
  ['ensure {{order}} equals /R-\\d+/', 'ensure {{order}} does not equal /R-\\d+/'],
  ['ensure {{order}} is "x" or /R-\\d+/', 'ensure {{order}} is none of ("x" and /R-\\d+/)'],
  [
    'if {{message}} contains /error/ then log "y", else fail the test with "else"',
    'if {{message}} does not contain /error/ then log "y", else fail the test with "else"',
  ],
  ['ensure the 5th Cell contains {{as}}', 'ensure the 5th Cell does not contain {{as}}'],
  [
    'save /A+/i as "r", then ensure the 5th Cell contains {{r}}',
    'save /A+/i as "r", then ensure the 5th Cell does not contain {{r}}',
  ],
  [
    'set "r" to /a+/, then ensure "baaa" contains {{r}}',
    'set "r" to /a+/, then ensure "baaa" does not contain {{r}}',
  ],
]);

pairs('a word that says how many counts what a name or a member holds, and what is written', [
  ['ensure "Red" is any of {{l}}', 'ensure "Red" is none of {{l}}'],
  ['ensure "Green" is none of {{l}}', 'ensure "Green" is any of {{l}}'],
  ['ensure "Red" is any of ("x" and {{l}})', 'ensure "Red" is none of ("x" and {{l}})'],
  ['ensure the "Color" Dropdown is any of {{l}}', 'ensure the "Color" Dropdown is none of {{l}}'],
  ['ensure {{way}} is any of {{ways}}', 'ensure {{way}} is none of {{ways}}'],
  ['ensure "Red" is none of {{none}}', 'ensure "Red" is any of {{none}}'],
  ['ensure "Red" is any of \'data: {{l}}\'', 'ensure "Red" is none of \'data: {{l}}\''],
  ['ensure any of {{l}} is "Red"', 'ensure none of {{l}} is "Red"'],
  ['ensure exactly 1 of {{l}} is "Red"', 'ensure all of {{l}} are "Red"'],
  ['ensure any of ("Red" and "Blue") is "Red"', 'ensure none of ("Red" and "Blue") is "Red"'],
  ['ensure none of ("Red" and "Blue") is "Green"', 'ensure all of ("Red" and "Blue") are "Red"'],
  [
    'ensure exactly 1 of (the 1st Cell and the 2nd Cell) is "One"',
    'ensure exactly 2 of (the 1st Cell and the 2nd Cell) are "One"',
  ],
  [
    'ensure "Red" is any of (the "Color" Dropdown\'s options)',
    'ensure "Red" is none of (the "Color" Dropdown\'s options)',
  ],
  ['ensure "Go" is any of (the Buttons\' labels)', 'ensure "Go" is none of (the Buttons\' labels)'],
  [
    'ensure {{price}} is (the 1st Cell or the 2nd Cell)',
    'ensure {{price}} is not (the 1st Cell or the 2nd Cell)',
  ],
  [
    'ensure the 2nd Cell is (the 1st Cell or the 2nd Cell)',
    'ensure the 2nd Cell is not (the 1st Cell or the 2nd Cell)',
  ],
  [
    'ensure the 2nd Cell is any of (the 1st Cell and {{price}})',
    'ensure the 2nd Cell is none of (the 1st Cell and {{price}})',
  ],
  [
    'ensure any of (the "Color" Dropdown\'s options) is "Red"',
    'ensure none of (the "Color" Dropdown\'s options) is "Red"',
  ],
  [
    'ensure "x" is none of (the "Color" Dropdown\'s options)',
    'ensure "x" is none of (the "Nope" Dropdown\'s options)',
  ],
  [
    'save every Button kept whole as "bs", then ensure exactly 2 of {{bs}} are visible',
    'save every Button kept whole as "bs", then ensure none of {{bs}} are visible',
  ],
  [
    'click the Button whose label is any of ("x" and {{go}}), then ensure it is "Go"',
    'click the Button whose label is any of {{l}}',
  ],
]);

pairs('a value contains a thing where it contains what the thing holds', [
  ['ensure "Ada L" contains the "Name" Textbox', 'ensure "Ada L" does not contain the "Name" Textbox'],
  ['ensure "One" does not contain the 2nd Cell', 'ensure "One" contains the 2nd Cell'],
  ['ensure {{l}} does not contain the 1st Cell', 'ensure {{l}} contains the 1st Cell'],
  ['ensure "One, Go now" contains exactly 2 Cells', 'ensure "One, Go now" contains every Cell'],
  ['ensure "x" contains no Cell', 'ensure "x" contains any Cell'],
  [
    'click the "Name" Textbox, then ensure "Ada L" contains it',
    'click the "Name" Textbox, then ensure "x" contains it',
  ],
  [
    'ensure "One" does not contain the 1st Cell\'s "title" attribute',
    'ensure "One" contains the 1st Cell\'s "title" attribute',
  ],
]);

pairs(
  'a box, a radio button and a switch hold whether they are ticked, whichever side they stand on',
  [
    ['ensure the "Terms" Checkbox is "true"', 'ensure the "Terms" Checkbox is ""'],
    ['ensure the "Terms" Checkbox is {{yes}}', 'ensure the "Terms" Checkbox is not {{yes}}'],
    ['ensure {{yes}} is the "Terms" Checkbox', 'ensure {{no}} is the "Terms" Checkbox'],
    ['ensure the "Agree" Checkbox is "false"', 'ensure the "Agree" Checkbox is ""'],
    ['ensure the "Some" Checkbox is "partly checked"', 'ensure the "Some" Checkbox is ""'],
    ['ensure the "Express" Radio is "true"', 'ensure the "Express" Radio is not "true"'],
    ['ensure exactly 1 Checkbox is "true"', 'ensure any Checkbox is ""'],
    ['ensure the Checkbox that is "true" is the "Terms" Checkbox', 'click the Checkbox that is ""'],
    ['ensure "a, b" does not contain the "Terms" Checkbox', 'ensure "a, b" contains the "Terms" Checkbox'],
    ['ensure {{l}} does not contain the "Express" Radio', 'ensure {{l}} contains the "Express" Radio'],
    ['ensure the "Terms" Checkbox is filled', 'ensure the "Terms" Checkbox is empty'],
    ['ensure the "Agree" Checkbox is empty', 'ensure the "Agree" Checkbox is filled'],
    ['ensure the "Some" Checkbox is not blank', 'ensure the "Some" Checkbox is blank'],
    [
      'if the "Terms" Checkbox is {{yes}} then log "y", else fail the test with "else"',
      'if the "Terms" Checkbox is empty then log "y", else fail the test with "else"',
    ],
    // The words drawn on one are looked in, and are no value of it.
    [
      'ensure the "Dark mode" Switch contains "Dark"',
      'ensure the "Dark mode" Switch does not contain "Dark"',
    ],
    ['ensure the "Dark mode" Switch is "true"', 'ensure the "Dark mode" Switch is "Dark mode"'],
    ['ensure the "Bold" Toggle is {{yes}}', 'ensure the "Bold" Toggle is "Bold"'],
    ['ensure the "Bold" Button is "Bold"', 'ensure the "Bold" Button is "true"'],
  ],
  TICKS,
);

pairs(
  'a picture with no words is part of nothing',
  [
    ['ensure "a, b" does not contain the "Logo" Image', 'ensure "a, b" contains the "Logo" Image'],
    ['ensure {{l}} contains no Image', 'ensure {{l}} contains every Image'],
  ],
  TICKS,
);

pairs(
  'a password box shows dots, which are the words of no Text, and holds what is typed in it',
  [
    ['ensure no Text contains "hunter2"', 'ensure any Text contains "hunter2"'],
    ['ensure every Text is not "hunter2"', 'ensure any Text is "hunter2"'],
    ['ensure no Text containing "hunter2" exists', 'ensure the Text containing "hunter2" is visible'],
    ['ensure the "hunter2" Text does not exist', 'click the "hunter2" Text'],
    ['wait for no "hunter2" Text', 'wait for the "hunter2" Text'],
    ['ensure the "Password" Textbox is "hunter2"', 'ensure the "Password" Textbox is ""'],
    ['ensure any Textbox contains "hunter2"', 'ensure no Textbox contains "hunter2"'],
    [
      'save every Text as "all", then ensure none of {{all}} contains "hunter2"',
      'save every Text as "all", then ensure any of {{all}} contains "hunter2"',
    ],
    [
      'save the 4th Text text as "t", then ensure "{{t}}" is ""',
      'save the 4th Text text as "t", then ensure "{{t}}" is "hunter2"',
    ],
    ['ensure any Text contains "Ada"', 'ensure no Text contains "Ada"'],
  ],
  '<label>Name <input value="Ada"></label> <label>Password <input type="password" value="hunter2"></label>',
);

pairs(
  'words beside a link, a field, a star or an icon are asked where every Text is, as where none is',
  [
    ['ensure any Text contains "failed"', 'ensure every Text does not contain "failed"'],
    ['ensure any Element contains "failed"', 'ensure every Element does not contain "failed"'],
    [
      'ensure the 1st Text is "Payment failed. Try again"',
      'for every Text, ensure it does not contain "failed"',
    ],
    ['ensure the 2nd Text is "Try again"', 'ensure every visible Text does not contain "failed"'],
    ['ensure exactly 1 Text contains "again"', 'ensure every Text does not contain "Name"'],
    ["ensure the Texts' count is 10", 'ensure every Text does not contain "City"'],
    // What is still to be opened says nothing yet.
    ['ensure every Text does not contain "Shut"', "ensure the Texts' count is 11"],
    ['ensure every Text does not contain "Paris"', 'ensure every Text does not contain "Rome"'],
    ['ensure any Text is "Save"', 'ensure every Text does not contain "Save"'],
  ],
  `<p>Payment failed. <a href="#">Try again</a></p><label>Name <input></label>
   <label>City <b>*</b> <input value="Rome"></label><button><img alt="" width="9" height="9">Save</button>
   <details><summary>More</summary>Shut <b>words</b></details>`,
);

pairs(
  'what a style draws beside the words of a thing is asked where every one is, as where none is',
  [
    ['ensure any Text contains "kg"', 'ensure every Text does not contain "kg"'],
    ['ensure any Text is "42 kg"', 'ensure every Text is not "42 kg"'],
    ['ensure any Text ends with "kg"', 'ensure every Text does not end with "kg"'],
    ['ensure any Text contains /k./', 'ensure every Text does not contain /k./'],
    ['ensure every Text does not contain "lb"', 'ensure every Text contains none of ("kg" and "lb")'],
    [
      'ensure the "Orders" Heading contains a number',
      'ensure the "Orders" Heading does not contain a number',
    ],
    [
      'get "kg", then ensure any Text contains it and is visible',
      'get "kg", then ensure every Text does not contain it and is visible',
    ],
    ['ensure exactly 3 Texts contain "kg"', 'ensure the Texts do not contain "kg"'],
    ['ensure the 2nd Text contains "kg"', 'ensure the 2nd Text does not contain "kg"'],
    ['get the 2nd Text, then ensure it is "42 kg"', 'for every Text, ensure it does not contain "kg"'],
    [
      'if any Text contains "kg" then log "y", else fail the test with "else"',
      'if every Text does not contain "kg" then log "y", else fail the test with "else"',
    ],
    ['ensure any Element contains "kg"', 'ensure every Element does not contain "kg"'],
    ['ensure the 1st Cell is "7 kg"', 'ensure no Cell contains "kg"'],
    [
      'ensure the Cell containing "kg" is the 1st Cell',
      'ensure the Cell not containing "kg" is the 1st Cell',
    ],
    ['ensure any Row contains "7 kg"', 'ensure every Row does not contain "kg"'],
    ['ensure the "Orders" Heading contains "5 new"', 'ensure the "Orders" Heading does not contain "5 new"'],
    ['ensure any Button contains "9 new"', 'ensure no Button contains "9 new"'],
    ['ensure the Page contains "42 kg"', 'ensure the Page does not contain "42 kg"'],
    [
      'get "kg", then ensure the 2nd Text contains it',
      'get "kg", then ensure the 2nd Text does not contain it',
    ],
    // A value stays the words of the page: what is read, counted with and saved.
    ['ensure the 2nd Text is "42"', 'ensure the 2nd Text is not "42"'],
    ['ensure the 2nd Text is shorter than 4', 'ensure the 2nd Text is longer than 4'],
    ['ensure the 2nd Text is greater than 41', 'ensure the 2nd Text is less than 42'],
    ['ensure the 1st Cell number is 7', 'ensure the 1st Cell text is "7 kg"'],
    [
      'save the 2nd Text as "w", then ensure {{w}} is "42"',
      'save the 2nd Text as "w", then ensure {{w}} is "42 kg"',
    ],
    // Nothing is empty for having no value.
    ['ensure no Text is ""', 'ensure any Text is ""'],
  ],
  `<style>.kg::after { content: " kg" } .new::after { content: " " attr(data-n) " new" }</style>
   <h2 class="new" data-n="5">Orders</h2><p class="kg">42</p><table><tr><td class="kg">7</td><td>Plums</td></tr></table>
   <button class="new" data-n="9">Mail</button><label class="kg">Town <input value="Rome"></label>`,
);

const PART = 'role="spinbutton" contenteditable tabindex="0"';
pairs(
  'what stands in a field is what is typed there, whatever its style draws beside it',
  [
    ['ensure the "Town" Textbox does not contain "km"', 'ensure the "Town" Textbox contains "km"'],
    ['ensure the "Day" Textbox contains "2026"', 'ensure the "Day" Textbox does not contain "2026"'],
    ['ensure the "Day" Textbox does not contain "km"', 'ensure the "Day" Textbox contains "km"'],
  ],
  `<style>.km::after { content: " km" }</style><label class="km">Town <input value="Rome"></label>
   <p id="day">Day</p><div role="group" class="km" aria-labelledby="day"><span ${PART} aria-label="month" aria-valuemin="1"
   aria-valuemax="12" aria-valuenow="1">01</span>/<span ${PART} aria-label="day" aria-valuemin="1" aria-valuemax="31"
   aria-valuenow="2">02</span>/<span ${PART} aria-label="year" aria-valuemin="0" aria-valuemax="9999" aria-valuenow="2026">2026</span></div>`,
);

pairs('a value by itself is judged by its truth', [
  ['ensure {{yes}}', 'ensure {{no}}'],
  ['ensure "x"', 'ensure {{nobody}}'],
]);

pairs('the Dialog is the one the page shows', [
  ['ensure the Dialog contains "Wrong password"', 'ensure the Dialog does not contain "Wrong password"'],
  ['ensure the Dialog\'s label is "Sign in"', 'ensure the Dialog\'s label is not "Sign in"'],
  ['ensure the Dialog\'s "role" attribute is "dialog"', 'ensure the Dialog\'s "role" attribute is ""'],
  ["ensure the Dialogs' count is 1", "ensure the Dialogs' count is 0"],
]);

pairs('the Page is all that is on it, from wherever a line looks', [
  ['ensure the 1st email in the Page is "ada@x.com"', 'ensure no email in the Page'],
  ['ensure exactly 1 "Error" Match in the Page', 'ensure no "Error" Match in the Page'],
  ['ensure the Page contains "Wrong password"', 'ensure the Page does not contain "Wrong password"'],
  ['ensure the Page is visible', 'ensure the Page does not exist'],
  ['ensure the "Go" Button in the Page is visible', 'ensure no "Go" Button in the Page'],
  [
    'in the "Sign in" Dialog, ensure the 1st email in the Page is "ada@x.com"',
    'in the "Sign in" Dialog, ensure no email in the Page',
  ],
  [
    'in the Table, ensure the "Go" Button in the Page is visible',
    'in the Table, ensure no "Go" Button in the Page',
  ],
  ['ensure the Page\'s title is "Shop"', 'ensure the Page\'s title is not "Shop"'],
]);

test('what a line sets and reads is the thing its slot or its name stands for', () =>
  withScope('test', 'things in slots', async () => {
    for (const [k, v] of Object.entries(SAVED)) data.set(k, v);
    const field = (id: string) => page.locator(`#${id}`).inputValue();
    await run(`set 'Textbox: {{ct}}' to "7"`);
    assert.equal(await field('count'), '7');
    await run(`set '@typeable: {{ct}}' to 'Textbox: {{nm}}' value`);
    assert.equal(await field('count'), 'Ada');
    await run(`save the "Count" Textbox as "box", then set {{box}} to "8"`);
    assert.equal(await field('count'), '8');
    await run(`set 'Dropdown: {{c}}' to "Blue"`, 'save "Color" as "c"');
    assert.equal(await field('color'), 'Blue');
    await assert.rejects(run(`set 'Textbox: {{gone}}' to "7"`), /nothing was found/);
    // A name that holds no thing is what is saved under it; one with a reference in it is filled.
    await run('set {{five}} to 6');
    assert.equal(data.get('five'), 6);
    await run('save "x" as "one-{{go}}"');
    assert.equal(data.get('one-Go'), 'x');
    await assert.rejects(run('save "x" as "one-{{nobody}}"'), /\{\{nobody\}\} found nothing/);
    for (const line of ['set "{{five}}" to 6', 'insert "x" into "{{l}}"', 'save "x" as "{{go}}"'])
      await assert.rejects(run(line), /a name is written as it is, and "\{\{\w+\}\}" is a reference/);
    data.set('basket', 'a');
    await run('insert "b" into {{basket}}');
    assert.deepEqual([data.get('basket'), data.get('{{basket}}')], ['b', undefined]);
    // What is read off a slot for a thing is that thing's.
    const kept = async (line: string) => {
      await run(line);
      return data.get('v');
    };
    assert.equal(await kept(`save 'Textbox: {{nm}}' value as "v"`), 'Ada');
    assert.equal(await kept(`set "v" to 'Textbox: {{nm}}' text`), 'Ada');
    assert.equal(await kept(`get 'Textbox: {{nm}}' value, then save it as "v"`), 'Ada');
    assert.equal(await kept(`save 'Checkbox: {{ag}}' value as "v"`), false);
    await assert.rejects(run(`save 'Button: {{gone}}' value as "v"`), /nothing was found/);
    // By itself it is the thing, as one a line names is.
    await run(`save 'Textbox: {{ct}}' as "v", then set {{v}} to "9", then ensure {{v.label}} is "Count"`);
    assert.equal(await field('count'), '9');
    await run(
      `save the "Count" Textbox as "box", then save 'Textbox: {{box}}' as "v", then set {{v}} to "4"`,
    );
    assert.equal(await field('count'), '4');
    // And it is waited for as one.
    await run(`wait for 'Button: {{go}}'`);
    await assert.rejects(run(`wait for 'Button: {{gone}}'`), /did not appear/);
    await run(`wait for 'duration: {{d}}'`, 'save "0.1 seconds" as "d"');
  }));

const ASKED = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const fails = (line, why) => expect(pb(line, { timeout: 300 })).rejects.toThrow(why);
test("the browser's own dialog is the Dialog where the page shows none", async ({ page }) => {
  await page.setContent('<p>Nothing</p>');
  await fails('ensure the Dialog does not contain "x"', /no Dialog was found/);
  await page.setContent(\`<button onclick="alert('Saved!')">Save</button>\`);
  await pb('click the "Save" Button');
  await pb('ensure the Dialog is "Saved!"');
  await fails('ensure the Dialog does not contain "Saved"', /the last dialog said "Saved!"/);
  // A long one is told by how it begins, how long it is, and where the words stand.
  await page.setContent(\`<button onclick="alert('word '.repeat(300) + 'Saved!')">Save</button>\`);
  await pb('click the "Save" Button');
  await fails('ensure the Dialog does not contain "Saved"', /^the last dialog said "(word ?){100}…" \\(1506 letters\\) \\(it is there from letter 1501 on\\)$/m);
  // So are a long field and a long text on the page.
  await page.setContent('<h1></h1><label>Note <textarea></textarea></label>');
  await page.evaluate(() => {
    const long = 'word '.repeat(300) + 'zebra';
    document.querySelector('h1').textContent = long;
    document.querySelector('textarea').value = long;
  });
  const said = '"(word ?){100}…" \\\\(1505 letters\\\\)', there = ' \\\\(it is there from letter 1501 on\\\\)';
  for (const [line, why] of [
    ['ensure the "Note" Textbox is "x"', 'is ' + said + ', not "x"'],
    ['ensure the "Note" Textbox contains "x"', 'holds ' + said + '; expected it to contain "x"'],
    ['ensure the "Note" Textbox does not contain "zebra"', 'holds ' + said + '; expected it not to contain "zebra"' + there],
    ['ensure the "Note" Textbox does not exist', 'but it holds ' + said],
    ['ensure the Heading contains "x"', 'but it shows ' + said],
    ['ensure the Heading does not contain "zebra"', 'but it shows ' + said + there],
    ['ensure the Heading ends with "x"', 'it holds for 0 of 1; it is "…(word ?)+zebra" \\\\(1505 letters\\\\)'],
    ['ensure the "Note" Textbox ends with "x"', 'it holds for 0 of 1; it is "…(word ?)+zebra" \\\\(1505 letters\\\\)'],
  ]) await fails(line, new RegExp(why + '$', 'm'));
  await pb('ensure the Heading contains "zebra"');
  // One the page draws comes before it.
  await page.setContent('<div role="dialog" aria-label="Sign in">Wrong password</div>');
  await pb('ensure the Dialog contains "Wrong"');
  await fails('ensure the Dialog is "Saved!"', /Dialog is "Wrong password"/);
});
`;

test("the browser's own dialog is the Dialog where the page shows none", async (t) => {
  const dir = freshProject(t, { 't.spec.ts': ASKED });
  assert.equal((await runTests(dir, {})).failed, 0);
});
