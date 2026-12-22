// The locked grammar on a real page: in-chain quantifiers, counts,
// picks, ranges, every Nth, per-member ordinals, the claim slot, loops, waits and no-action.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, namedElement } from '../data/index.ts';
import { parseSentence } from './grammar.ts';
import { outcome } from './outcome.ts';
import { runSentence } from './run.ts';
import { setSettings } from '../settings/index.ts';

const PAGE = `<table>
  <tr><td><input type="checkbox" aria-label="a1" checked></td><td><input type="checkbox" aria-label="a2" checked></td></tr>
  <tr><td><input type="checkbox" aria-label="b1" checked></td><td><input type="checkbox" aria-label="b2"></td></tr>
  <tr><td><input type="checkbox" aria-label="c1"></td><td><input type="checkbox" aria-label="c2"></td></tr>
</table>
<button onclick="log('Add')">Add</button>
<button onclick="log('Save')">Save</button>
<div id="log"></div>
<div id="later"></div>
<script>
  function log(x) { document.getElementById('log').textContent += x + ';'; }
  setTimeout(() => { document.getElementById('later').innerHTML = '<p>Done</p>'; }, 600);
</script>`;

async function open(): Promise<{ browser: Browser; page: Page }> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  const page = await browser.newPage();
  await page.setContent(PAGE);
  return { browser, page };
}

const logOf = (page: Page) => page.locator('#log').textContent();

test('the locked grammar on a page: checks', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const fails = (s: string) => assert.rejects(runSentence(page, s, { timeout: 300 }), Error, s);
  // In-chain quantifiers: the Row with every Checkbox checked is the first one.
  await ok('ensure a Row has no Checkbox that is not checked');
  await ok('ensure every Row with a Checkbox that is checked has exactly 2 Checkboxes');
  await ok('ensure a Row has no Checkbox that is checked');
  await fails('ensure every Row with no Checkbox that is not checked contains "zz"');
  // Counts after the filters.
  await ok('ensure a Row has exactly 1 checked Checkbox');
  await ok('ensure a Row with at least 2 checked Checkboxes');
  await fails('ensure a Row with more than 2 checked Checkboxes');
  // A pick, then a state on it.
  await ok('ensure Checkbox #2 is checked');
  await fails('ensure Checkbox #4 is checked');
  // Ranges and every Nth.
  await ok('ensure every Checkbox in the 1st to 3rd Checkboxes is checked');
  await fails('ensure every 2nd Checkbox is checked');
  // The quantifier wrappers as checks (worked table).
  await ok('ensure some Rows with no Checkbox that is not checked exist');
  await fails('ensure no Checkbox is checked');
  await ok('ensure Checkboxes count equals 6');
  await fails('ensure every Dialog is visible');
  // The empty-set setting lowers every to silent.
  setSettings(data.scope, { emptyEvery: 'silent' });
  try {
    await ok('ensure every Dialog is visible');
  } finally {
    setSettings(data.scope, { emptyEvery: 'fail' });
  }
});

test('the locked grammar on a page: actions, loops, waits and no-action', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  const run = (s: string) => runSentence(page, s, { timeout: 2000 });
  // An ordinal inside a quantifier works per member (a click flips each box, so the third Row's
  // box ends up ticked).
  await run('click the 1st Checkbox in every Row');
  assert.deepEqual(
    await page.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked)),
    [false, true, false, false, true, false],
  );
  await run('click every 2nd Checkbox');
  assert.deepEqual(
    await page.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked)),
    [false, false, false, true, true, true],
  );
  // A bare {{x}} can stand for a word: where the step does not read with it as a value, it is filled
  // before the step is read (the data side's fillWildcards); filled with nothing it vanishes.
  data.set('neg', '');
  await run('ensure the "Add" Button is {{neg}} visible');
  data.set('neg', 'not');
  await assert.rejects(runSentence(page, 'ensure the "Add" Button is {{neg}} visible', { timeout: 300 }));
  // no with an action does nothing (`do not` is dropped).
  await run('click no Button');
  assert.equal(await logOf(page), '');
  // any with an action on nothing does nothing; every fails.
  await run('click any Dialog');
  await assert.rejects(
    runSentence(page, 'click every Dialog', { timeout: 300 }),
    /every needs at least one|nothing/,
  );
  // repeat N times covers the rest of the sentence; "3 times" after a phrase only that phrase.
  await run('2 times, click the "Add" Button');
  assert.equal(await logOf(page), 'Add;Add;');
  await run('click the "Save" Button 3 times');
  assert.equal(await logOf(page), 'Add;Add;Save;Save;Save;');
  // wait until a claim, checked every checkGap ms; with an or limit it ends quietly with false.
  setSettings(data.scope, { checkGap: 50 });
  assert.equal(
    await run(
      'until the "Done" Text is visible, or the Step duration is greater than 5 seconds then wait for 1 second',
    ),
    true,
  );
  assert.equal(
    await run(
      'until the "Never" Text is visible, or the Step duration is greater than 300 milliseconds then wait for 1 second',
    ),
    false,
  );
  await assert.rejects(
    runSentence(page, 'ensure the "Never" Text is visible', { timeout: 300 }),
    /holds for|not visible|not found|did not/,
  );
  // repeat until with limits: quiet true or false.
  assert.equal(
    await run(
      'until the "Done" Text is visible, or the Step round is greater than 3 then click the "Add" Button',
    ),
    true,
  );
  // for every over members, the member handed down as it.
  await page.evaluate(() => {
    document.getElementById('log')!.textContent = '';
  });
  await run('for every Button containing "a", click it');
  assert.equal(await logOf(page), 'Save;');
  // as "name": the member is a named element (description, trusted key, snapshot).
  await run('for every Button containing "a" as "btn", click it');
  assert.equal(namedElement('btn')?.description, 'Button containing "a"');
  // A named element as a target: by identity (.live) or by its description again (.query).
  await run('click {{btn.live}}');
  await run('click {{btn.query}}');
  assert.equal(await logOf(page), 'Save;Save;Save;Save;');
  await run('for no Button, click it');
  assert.equal(await logOf(page), 'Save;Save;Save;Save;');
});

test('several values on the right of a claim are compared each, and a dropdown offers one list of options', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent(`<label>Name <input value="Ada"></label>
    <label>Color <select><option>Red</option><option>Blue</option></select></label>`);
  data.set('kept', ['Red', 'Blue']);
  data.set('one', 'Red');
  // Each line holds, and its other way round (is and is not, contains and does not contain) fails.
  const holds = async (line: string, turned: string) => {
    await runSentence(page, line, { timeout: 300 });
    await assert.rejects(runSentence(page, turned, { timeout: 300 }), { code: 'E_ASSERT' }, turned);
  };
  const the = 'ensure the "Color" Dropdown options';
  for (const [line, turned] of [
    ['ensure the "Name" Textbox is "Bo" or "Ada"', 'ensure the "Name" Textbox is not "Bo" or "Ada"'],
    ['ensure the "Name" Textbox is not "Bo" or "Al"', 'ensure the "Name" Textbox is "Bo" or "Al"'],
    [
      'ensure the "Name" Textbox value is loosely "bo" or "ada"',
      'ensure the "Name" Textbox value is not loosely "bo" or "ada"',
    ],
    ['ensure "b" is loosely "A" or "B"', 'ensure "b" is "A" or "B"'],
    // The how-many word in front of a list counts for a value too.
    ['ensure "abc" contains none of ("x" and "y")', 'ensure "abc" contains none of ("a" and "y")'],
    ['ensure "abc" contains all of ("a" and "b")', 'ensure "abc" contains all of ("a" and "y")'],
    ['ensure "abc" contains exactly 1 of ("a" and "y")', 'ensure "abc" contains exactly 1 of ("a" and "b")'],
    [
      'ensure {{kept}} contains none of ("Pink" and "Green")',
      'ensure {{kept}} contains none of ("Pink" and "Red")',
    ],
    // The options: all of them in their order, or some of them in any.
    [`${the} are "Red" and "Blue"`, `${the} are not "Red" and "Blue"`],
    [`${the} equal "Red" and "Blue"`, `${the} are "Blue" and "Red"`],
    [`${the} are not "Red"`, `${the} are "Red"`],
    [`${the} are loosely "red" and "blue"`, `${the} are "red" and "blue"`],
    [`${the} are "{{one}}" and "Blue"`, `${the} are "Blue" and "{{one}}"`],
    [`${the} are {{kept}}`, `${the} are not {{kept}}`],
    [`${the} are ("Red" and "Green") or ("Red" and "Blue")`, `${the} are "Red" or "Blue"`],
    [`${the} contain "Blue" and "Red"`, `${the} contain "Blue" and "Green"`],
    [`${the} contain "Green" or "Red"`, `${the} contain "Green" or "Pink"`],
    [`${the} contain none of ("Pink" and "Green")`, `${the} contain none of ("Red" and "Blue")`],
    [`${the} do not contain "Green"`, `${the} do not contain "Green" or "Red"`],
    [`${the} contain /Bl.*/`, `${the} contain /Bl/`],
  ])
    await holds(line, turned);
  await assert.rejects(
    runSentence(page, `${the} contain none of ("Red" and "Green")`, { timeout: 300 }),
    /does not have the options none of \("Red", "Green"\); it has \["Red","Blue"\]/,
  );
  assert.throws(() => parseSentence(`${the} are the "Name" Textbox`), /compared with texts or with a list/);
});

test('the how-many words on a page: some, counts, the only, a counted loop', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const fails = (s: string, why?: RegExp) =>
    assert.rejects(runSentence(page, s, { timeout: 300 }), why ?? Error, s);
  const checked = () =>
    page.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked));
  // As a test: some is at least one; a count tallies the ones that pass; the only says how many there are.
  await ok('ensure some Checkboxes are checked');
  await fails('ensure some Buttons are checked');
  await ok('ensure exactly 3 Checkboxes are checked');
  await fails('ensure exactly 2 Checkboxes are checked');
  await ok('ensure at least 2 Checkboxes are checked');
  await fails('ensure more than 3 Checkboxes are checked');
  await ok('ensure the only 3 checked Checkboxes are checked');
  await fails('ensure the only 6 Checkboxes are checked');
  await fails('ensure the only 2 checked Checkboxes are checked');
  // A how-many word in front of a list: how many of the items hold.
  await ok('ensure the "Add" Button contains none of ("Save" and "Delete")');
  await fails('ensure the "Add" Button contains none of ("Add" and "Delete")');
  await ok('ensure the "Save" Button contains exactly 1 of ("Save" and "Add")');
  await fails('ensure the "Save" Button contains exactly 2 of ("Save" and "Add")');
  await ok('ensure the "Save" Button contains at least 1 of ("Save" and "Add" and "Delete")');
  // is: with a value; is the (the same element); is a as a filter.
  await ok('ensure the "Add" Button is "Add"');
  await fails('ensure the "Add" Button is "Save"');
  await ok('ensure the Button containing "Save" is the 2nd Button');
  await fails('ensure the Button containing "Save" is the 1st Button');
  await ok('ensure the Button containing "Save" is not the 1st Button');
  await ok('ensure the Button containing "Save" is a Button');
  await fails('ensure the Button containing "Save" is a Checkbox');
  // with the identifier is the long form of the text in front of a type.
  await ok('ensure the Button with an identifier equaling "Save" is visible');
  await fails('ensure the Button with an identifier equaling "Nope" is visible');
  await ok('ensure the 2nd Button is the Button with an identifier equaling "Save"');
  await fails('ensure the 1st Button is the Button with an identifier equaling "Save"');
  await ok('ensure the 1st Button is not the Button with an identifier equaling "Save"');
  await ok('ensure the Button with an identifier containing "av" is visible');
  await ok('ensure the Button with an identifier that loosely equals "save" is visible');
  await fails('ensure the Button with an identifier equaling "save" is visible');
  await ok('ensure the Button with a label starting with "Ad" is visible');
  // Where a word acts: a count says how many to take (the first ones, in page order).
  await ok('click 1 Button');
  assert.equal(await logOf(page), 'Add;');
  await ok('click the only "Save" Button');
  assert.equal(await logOf(page), 'Add;Save;');
  await fails('click 3 Buttons', /2 found, and it needs 3/);
  await fails('click the only 1 Button', /"the only" says there are exactly 1/);
  // A count word other than a plain number is for checks only, never in an action: `click at most
  // 5 Buttons` does not read; every one is `every`.
  await fails('click at most 5 Buttons', /cannot stand here/);
  await ok('click every Button');
  assert.equal(await logOf(page), 'Add;Save;Add;Save;');
  await fails('click some Buttons', /cannot stand here|does not say which to act on/);
  // A loop takes what an action takes.
  await ok('for 2 unchecked Checkboxes, click it');
  assert.deepEqual(await checked(), [true, true, true, true, true, false]);
  await ok('for the only 1 unchecked Checkbox, click it');
  assert.deepEqual(await checked(), [true, true, true, true, true, true]);
  await fails('for 3 Buttons, click it', /2 found, and it needs 3/);
  // A comparison word takes a kind of value (the Cell contains a number); is a <type>
  // asks the owner itself, so a Button is a Button and never a number.
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.textContent = '42 items';
    document.body.append(b);
  });
  await ok('ensure the 3rd Button contains a number');
  await fails('ensure the 1st Button contains a number');
  await ok('ensure the 3rd Button starts with a number');
  await fails('ensure the 3rd Button equals a number');
  await ok('ensure the Button containing a number is the 3rd Button');
  await ok('ensure the 3rd Button is a Button');
  await fails('ensure the 3rd Button is a number');
  await page.evaluate(() => document.querySelector('button:last-of-type')?.remove());
  // A unit after a number: the units of a duration are its variants.
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.textContent = '90 minutes';
    document.body.append(b);
  });
  await ok('ensure the 3rd Button duration is less than 2 hours');
  await fails('ensure the 3rd Button duration is less than 1 hour');
  await ok('ensure the 3rd Button duration equals 5400 seconds');
  await ok('ensure the 3rd Button contains a duration');
  await page.evaluate(() => document.querySelector('button:last-of-type')?.remove());
  await fails('for at most 5 Buttons, click it', /cannot stand here/);
  await ok('for every Button, click it');
  assert.equal(await logOf(page), 'Add;Save;Add;Save;Add;Save;');
});

test('the failure-mode slot on a page: verify and try before a step, if verified, if able to', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  const run = (s: string) => runSentence(page, s, { timeout: 300 });
  // try: a failure is ignored, and the step gives back whether it worked.
  assert.equal(await run('try click the "Nope" Button'), false);
  assert.equal(await run('try click the "Add" Button'), true);
  assert.equal(await logOf(page), 'Add;');
  assert.equal(await run('try the "Nope" Button is visible'), false);
  assert.equal(await run('try the "Add" Button is visible'), true);
  // verify in front of an action: the failure is recorded as soft. Inside a Playwright test the test
  // then carries on; here there is no Playwright test, so its soft expect throws, and only the
  // record is counted.
  const soft = async (s: string) => {
    const before = outcome().softs.length;
    await run(s).catch(() => undefined);
    return outcome().softs.length - before;
  };
  assert.equal(await soft('verify click the "Nope" Button'), 1);
  assert.equal(await soft('verify click the "Save" Button'), 0, 'a step that works records nothing');
  assert.equal(await logOf(page), 'Add;Save;');
  // if able to: the step is attempted; a failure gives false and is not recorded.
  assert.equal(await soft('if able to click the "Nope" Button then click the "Save" Button'), 0);
  assert.equal(await logOf(page), 'Add;Save;');
  assert.equal(await soft('if able to click the "Add" Button then click the "Save" Button'), 0);
  assert.equal(await logOf(page), 'Add;Save;Add;Save;');
  // if verified: a condition that does not hold gives false and is also recorded as a soft failure.
  assert.equal(await soft('if verified the "Nope" Button is visible then click the "Save" Button'), 1);
  assert.equal(await logOf(page), 'Add;Save;Add;Save;');
  assert.equal(await soft('if verified the "Add" Button is visible then click the "Save" Button'), 0);
  assert.equal(await logOf(page), 'Add;Save;Add;Save;Save;');
});

// What a comparison word reads: what the element holds. A field is called
// one thing (its label) and holds another (what is typed in it, the option chosen).
const HOLDS = `<label>Name <input value="Ada Lovelace"></label>
<label>Email <input value="ada@example.com"></label>
<label>Notes <textarea>first draft</textarea></label>
<label>Size <select><option value="s">Small</option><option value="l" selected>Large</option></select></label>
<button>Save order</button>
<table>
  <tr><th>Item</th><th>Amount</th></tr>
  <tr><td>Apple</td><td>5</td></tr>
  <tr><td>Bread</td><td>12</td></tr>
</table>
<table><tr><td>Pear</td><td>7</td></tr><tr><td>Plum</td><td>9</td></tr></table>
<label>Agree <input type="checkbox"></label>
<section aria-label="Box with a field"><input aria-label="Inner"></section>
<section aria-label="Empty box" style="height:20px"><div></div></section>
<table aria-label="Facts"><tr><th>Weight</th><td>3 kg</td></tr><tr><th>Colour</th><td>Red</td></tr></table>`;

test('what a comparison word reads on a page: what the element holds', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent(HOLDS);
  // What is typed now, not what the page first drew.
  await page.locator('textarea').fill('Call back on Monday');
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const no = async (s: string) => {
    let failed = false;
    await ok(s).catch(() => {
      failed = true;
    });
    assert.ok(failed, `should not hold: ${s}`);
  };
  // The name picks the box; every comparison word reads what it holds.
  await ok('ensure the "Name" Textbox equals "Ada Lovelace"');
  await ok('ensure the "Name" Textbox is "Ada Lovelace"');
  await ok('ensure the "Name" Textbox contains "Ada"');
  await ok('ensure the "Name" Textbox starts with "Ada"');
  await ok('ensure the "Name" Textbox ends with "Lovelace"');
  await ok('ensure the "Name" Textbox contains /^Ada/');
  await ok('ensure the /^Na/ Textbox contains "Ada"');
  await no('ensure the "Name" Textbox contains "Name"');
  await ok('ensure the "Name" Textbox does not contain "Bob"');
  await no('ensure the "Name" Textbox does not contain "Ada"');
  await ok('ensure the "Notes" Textbox contains "Monday"');
  await no('ensure the "Notes" Textbox contains "draft"');
  // A dropdown holds the option chosen, by its words.
  await ok('ensure the "Size" Dropdown equals "Large"');
  await ok('ensure the "Size" Dropdown contains "Lar"');
  await no('ensure the "Size" Dropdown contains "Small"');
  // The same in a filter, for a check and for an action.
  await ok('ensure the Textbox containing "ada@" is visible');
  await ok('ensure the Textbox starting with "Call" is visible');
  await ok('ensure the Textbox equaling "Ada Lovelace" is visible');
  await no('ensure the Textbox containing "Email" is visible');
  await ok('ensure the Dropdown containing "Large" is visible');
  await no('ensure the Dropdown containing "Small" is visible');
  // An action finds its field the same way.
  await ok('set the Textbox containing "ada@" to "grace@example.com"');
  await ok('ensure the "Email" Textbox equals "grace@example.com"');
  await no('set the Textbox containing "Email" to "nope"');
  await ok('select "Small" from the Dropdown containing "Large"');
  await ok('ensure the "Size" Dropdown equals "Small"');
  // The identifier (the text in front of the type) and the label, named as parts.
  await ok('ensure the Textbox with an identifier equaling "Name" equals "Ada Lovelace"');
  await no('ensure the Textbox with an identifier equaling "Ada Lovelace" is visible');
  await ok('ensure the Textbox with an identifier containing "mai" equals "grace@example.com"');
  await ok('ensure the Textbox with an identifier that loosely equals "name" equals "Ada Lovelace"');
  await ok('ensure the Textbox with a label equaling "Name" equals "Ada Lovelace"');
  await ok('ensure the Textbox with a label containing "ote" is visible');
  await ok('ensure exactly 2 Textboxes with a label equaling /Name|Email/ are visible');
  await ok('ensure the "Size" Dropdown label is "Size"');
  await ok('set the Textbox with a label equaling "Notes" to "done"');
  await ok('ensure the "Notes" Textbox equals "done"');
  await ok('ensure exactly 2 /Name|Email/ Textboxes are visible');
  await ok('ensure the "Name" Textbox label equals "Name"');
  await ok('ensure the "Size" Dropdown label equals "Size"');
  // has a value (an empty Textbox does not have a value).
  await ok('ensure the "Name" Textbox has a value');
  await ok('clear the "Notes" Textbox');
  await ok('ensure the "Notes" Textbox has no value');
  await no('ensure the "Notes" Textbox has a value');
  await ok('ensure exactly 4 Textboxes exist');
  await ok('ensure exactly 2 Textboxes that have a value exist');
  await ok('ensure every Textbox that has no value is visible');
  await ok('ensure the Button has a value');
  // A ticked control has a value; a container has one when it holds any text or any control.
  await no('ensure the "Agree" Checkbox has a value');
  await ok('click the "Agree" Checkbox');
  await ok('ensure the "Agree" Checkbox has a value');
  await ok('ensure the "Box with a field" Region has a value');
  await ok('ensure the "Empty box" Region has no value');
  // A sideways table: a Cell is called by its row header.
  await ok('ensure the "Weight" Cell is "3 kg"');
  await ok('ensure the "Colour" Cell in the "Facts" Table contains "Red"');
  // On a plain element what it holds is its text.
  await ok('ensure the Button containing "order" is visible');
  await ok('ensure the "Save order" Button equals "Save order"');
  // A Cell is compared by its own text, never by its column header.
  await ok('ensure exactly 0 Cells containing "Amount" are visible');
  await ok('ensure exactly 1 Row with a Cell containing "App" is visible');
  await ok('ensure the Cell equaling "12" is visible');
  // A Cell is called by its column header: its own words are what it holds.
  await no('ensure the "Apple" Cell is visible');
  await ok('ensure the Cell containing "Apple" is visible');
  await ok('ensure the "Amount" Cell in the Row containing "Bread" equals "12"');
  await ok('ensure the "Amount" Cell in the Row containing "Bread" is "12"');
  await ok(
    'ensure the Cell with an identifier equaling "Amount" and in the Row containing "Apple" equals "5"',
  );
  // With no header above it, a Cell answers to its own words.
  await ok('ensure the "Pear" Cell is visible');
  await ok('ensure the Cell containing "Plum" is visible');
});

test('as after anything on a page: the nearest thing is named, parentheses name the whole', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent(`<table>
  <tr><td>Ada</td><td><a href="#" onclick="log('view Ada');return false">View</a></td></tr>
  <tr><td>Bo</td><td><a href="#" onclick="log('view Bo');return false">View</a></td></tr>
</table>
<button onclick="log('Save')">Save</button>
<div id="log"></div>
<script>function log(x) { document.getElementById('log').textContent += x + ';'; }</script>`);
  const run = (s: string) => runSentence(page, s, { timeout: 400 });
  // The phrase's own thing, named, and there for the rest of the line.
  await run('hover over the "Save" Button as "b", click {{b}}');
  assert.equal(await logOf(page), 'Save;');
  assert.equal(namedElement('b')?.type, 'Button');
  // The nearest thing before the name: the Row the Link is in.
  await run('click the Link in the Row containing "Bo" as "r"');
  assert.equal(await logOf(page), 'Save;view Bo;');
  assert.equal(namedElement('r')?.type, 'Row');
  await run('ensure {{r}} contains "Bo"');
  await run('click the Link in {{r}}');
  assert.equal(await logOf(page), 'Save;view Bo;view Bo;');
  // Parentheses name the whole thing: the Link.
  await run('hover over (the Link in the Row containing "Ada") as "l"');
  assert.equal(namedElement('l')?.type, 'Link');
  await run('click {{l}}');
  assert.equal(await logOf(page), 'Save;view Bo;view Bo;view Ada;');
  // After a check, and nothing to name when nothing is found.
  await run('ensure the "Save" Button is visible as "seen"');
  assert.equal(namedElement('seen')?.type, 'Button');
  await assert.rejects(run('click the "Nope" Button as "x"'));
  assert.equal(namedElement('x'), undefined);
});

test('as written on a page: no clean-up of spacing', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent('<label>Note <input value="a  b"></label>');
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const fails = (s: string) => assert.rejects(runSentence(page, s, { timeout: 300 }), Error, s);
  await ok('ensure the "Note" Textbox equals "a b"');
  await ok('ensure the "Note" Textbox literally equals "a  b"');
  await ok('ensure the "Note" Textbox literally equals "a  b"');
  await ok('ensure the "Note" Textbox literally contains "a  b"');
  await fails('ensure the "Note" Textbox literally equals "a b"');
  await fails('ensure the "Note" Textbox literally equals "a b"');
});

test('values compared by their kind on a page: about, units, a margin, colours, conversions', async (t) => {
  const browser = await chromium.launch({
    channel: detectBrowsers()[0]?.channel === 'chromium' ? undefined : detectBrowsers()[0]?.channel,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    '<table><tr><td>$10.40</td><td>1.5 MB</td><td>125 minutes</td><td>rgb(254, 1, 0)</td><td>10:05:30</td></tr></table>',
  );
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const fails = (s: string) => assert.rejects(runSentence(page, s, { timeout: 300 }), Error, s);
  await ok('ensure the 1st Cell money is about "$10"');
  await fails('ensure the 1st Cell money equals "$10"');
  await ok('ensure the 2nd Cell size is less than 2 megabytes');
  await ok('ensure the 3rd Cell duration equals 2 hours within 10 minutes');
  await fails('ensure the 3rd Cell duration equals 2 hours within 1 minute');
  await ok('ensure the 4th Cell color equals "red"');
  await ok('ensure the 5th Cell minute-time equals "10:05"');
  await ok('save the 4th Cell hex as "h"');
  assert.equal(data.get('h'), '#fe0100');
});

test('a double-quoted reference on a page: filled in a check, a filter and a save, read as its type', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent(`<table>
  <tr><td>$12.50</td><td>2026-03-01</td><td><button onclick="log('one')">Open</button></td></tr>
  <tr><td>$7.00</td><td>2026-05-01</td><td><button onclick="log('two')">Open</button></td></tr>
</table>
<label>Name <input value="Ada"></label>
<div id="log"></div>
<script>function log(x) { document.getElementById('log').textContent += x + ';'; }</script>`);
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const fails = (s: string, why: RegExp) => assert.rejects(runSentence(page, s, { timeout: 300 }), why, s);
  data.set('total', '$12.50');
  data.set('sign', '$');
  data.set('limit', '2026-04-01');
  data.set('who', 'Ada');
  // Read as the type the other side names, or its own.
  await ok('ensure the 1st Cell money is "{{total}}"');
  await fails('ensure the 4th Cell money is "{{total}}"', /holds for 0 of 1/);
  await ok('ensure the 2nd Cell date is before "{{limit}}" date');
  await fails('ensure the 5th Cell date is before "{{limit}}" date', /holds for 0 of 1/);
  await ok('ensure "{{total}}" money is greater than "$10"');
  // With no type: in a claim, a filter and a list.
  await ok('ensure exactly 1 Cell equaling "{{total}}" is visible');
  await fails('ensure the "Name" Textbox contains none of ("{{who}}" and "Bo")', /holds for 0 of 1/);
  // The words round a reference are kept.
  await ok('ensure some Cells contain "{{sign}}7.00"');
  await fails('ensure some Cells contain "{{sign}}99"', /holds for 0 of 6/);
  // A save keeps what the reference gives, in its type.
  await ok('save "{{limit}}" date as "s1"');
  assert.equal(data.get('s1'), '2026-04-01');
  await ok('save "{{total}}" amount-code as "s2"');
  assert.equal(data.get('s2'), '12.50 $');
  // One that is no value of the type stops the save, and nothing is kept.
  await fails('save "{{total}}" number as "s3"', /cannot be read as number: it is written as money/);
  assert.equal(data.get('s3'), undefined);
  // One that finds nothing is refused by name, never taken as an empty text that everything contains.
  for (const gone of ['"{{gone}}"', '{{gone}}']) {
    await fails(`ensure some Cells contain ${gone}`, /needs a value, and .*gone.* found nothing/);
    await fails(`click the Button in the Row with a Cell containing ${gone}`, /gone.* found nothing/);
    await fails(`click the Button with an identifier containing ${gone}`, /gone.* found nothing/);
    await fails(
      `ensure every Button with an identifier containing ${gone} is visible`,
      /the name of the Button needs a value, and .*gone.* found nothing/,
    );
  }
  assert.equal(await logOf(page), '');
  await ok('click the Button in the Row with a Cell containing "{{sign}}7.00"');
  assert.equal(await logOf(page), 'two;');
});

test("a value's truth, and the words attached to a field, on a page", async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent(`<form>
  <div><label for="e">Email</label><input id="e" value="ada@example.com" aria-errormessage="em"> <span id="em">Address is taken</span></div>
  <div><label for="n">Name</label><input id="n" value="Al"><div class="warning-text">Looks short</div></div>
  <div><label for="p">Password</label><input id="p" aria-describedby="ph"><small id="ph" class="hint">At least 8 letters</small></div>
  <div><label for="c">City</label><input name="town" value="Rome" id=""></div>
</form>`);
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  const fails = (s: string) => assert.rejects(runSentence(page, s, { timeout: 300 }), /holds for 0 of/, s);
  // A check of a value's truth goes by the rule a condition goes by: "no" and 0 count as false.
  data.set('done', true);
  data.set('trial', 'no');
  data.set('left', 0);
  await ok('ensure "{{done}}" is true');
  await ok('ensure {{done}} is not false');
  await fails('ensure "{{done}}" is falsy');
  await ok('ensure "{{trial}}" is false');
  await ok('ensure "{{left}}" is falsy');
  await fails('ensure "{{trial}}" is truthy');
  await ok('ensure the "Name" Textbox value is truthy');
  await fails('ensure the "Password" Textbox value is truthy');
  // The error, the warning and the info of a field are its markers' words, never what it holds.
  await ok('ensure the "Email" Textbox error is "Address is taken"');
  await fails('ensure the "Email" Textbox error contains "ada"');
  await ok('ensure the "City" Textbox error is empty');
  await fails('ensure the "City" Textbox error contains "Rome"');
  await ok('ensure the "Name" Textbox warning contains "short"');
  await ok('ensure the "Password" Textbox info contains "8 letters"');
  await ok('ensure exactly 1 Textbox with an error containing "taken" is visible');
  await fails('ensure the Textbox with an error containing "ada" is visible');
  await ok('save the "Email" Textbox error as "why"');
  assert.equal(data.get('why'), 'Address is taken');
  // The identifier is the name the page's markup gives it: its id, else its name.
  await ok('ensure the "Email" Textbox identifier is "e"');
  await ok('ensure the "City" Textbox identifier is "town"');
});

test('a failed comparison of two values says what was expected, never its opposite', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  for (const [line, said] of [
    ['ensure "a" is "b"', 'expected "a" to be "b"'],
    ['ensure "a" is not "a"', 'expected "a" not to be "a"'],
    ['ensure "a" equals "b"', 'expected "a" to equal "b"'],
    ['ensure "a" contains "b"', 'expected "a" to contain "b"'],
    ['ensure "a" does not start with "a"', 'expected "a" not to start with "a"'],
    ['ensure 5 is at least 6', 'expected "5" to be at least "6"'],
    ['ensure "a" is "b" or "c"', 'expected "a" to be ("b", or "c")'],
  ])
    await assert.rejects(runSentence(page, line, { timeout: 100 }), (e: Error) => {
      assert.equal(e.message.split('\n')[0], said);
      return true;
    });
});
