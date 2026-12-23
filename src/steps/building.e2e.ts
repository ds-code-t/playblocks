// A value built from another (`plus`, `minus`), values found in a text (`the first zip-code in …`) and a
// value made anew (`replace`), wherever a step takes a value: saved, typed, checked, looped over, kept by
// a given line, on a page and with none.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { typeOf } from '../lexicon/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { maskText, resolve } from '../template/index.ts';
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
beforeEach(() =>
  page.setContent(`<title>Order 7</title>
    <section aria-label="Contact"><h2>Contact</h2><p>Ada: ada@example.com, 200 W Washington St, Phoenix, AZ 85003.
      Bo: bo@example.org</p></section>
    <section aria-label="Empty"><h2>Empty</h2><p>Nobody</p></section>
    <table aria-label="Orders">
      <tr><th>Name</th><th>Price</th><th>Tax</th><th>Total</th><th>Start</th><th>Due</th></tr>
      <tr><td>Ada</td><td>$40.00</td><td>$2.50</td><td>$42.50</td><td>2026-12-01</td><td>2026-12-04</td></tr>
      <tr><td>Bo</td><td>$10.00</td><td>$1.00</td><td>$12.00</td><td>2026-01-31</td><td>2026-02-28</td></tr>
    </table>
    <label>Count <input id="n"></label>
    <label>Notes <textarea id="t">Call 85003 or 10001</textarea></label>`),
);

// Each test runs from both sides: a page of the test's own, and a live session, which reads through a driver.
let how: 'page' | 'session' = 'page';
const run = (line: string) =>
  how === 'page'
    ? runSentence(page, line, { timeout: 600 })
    : runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), line, { timeout: 600 });
const fails = (line: string, why: RegExp) => assert.rejects(run(line), why, line);
const count = () => page.locator('#n').inputValue();
const kept = (name: string) => resolve(`{{$all(${name})}}`);
const text = (name: string) => String(data.get(name));
function both(title: string, fn: () => Promise<void>) {
  for (const side of ['page', 'session'] as const)
    test(`${title} (${side})`, () => {
      how = side;
      return withScope('test', 'building', fn);
    });
}

both('plus and minus: a value and what its kind takes, left to right, in every place of a step', async () => {
  data.set('shipped', '2026-12-12');
  data.set('deadline', '2026-12-16');
  data.set('n', 5);
  await run('ensure "{{shipped}}" date plus 3 days is before "{{deadline}}" date');
  await fails(
    'ensure "{{shipped}}" date plus 5 days is before "{{deadline}}" date',
    /holds for 0 of 1.*2026-12-17/,
  );
  await run('ensure "{{shipped}}" date plus 3 days minus 2 hours is after "2026-12-14" date');
  await run('ensure "{{shipped}}" date is "{{deadline}}" date minus 4 days');
  await run('ensure "{{shipped}}" date is "{{deadline}}" date minus 3 days within 1');
  await run('ensure "2026-12-14" date is between "{{shipped}}" date and "{{shipped}}" date plus 3 days');
  await run('ensure {{n}} equals 5 plus 3 within 3');
  await fails('ensure {{n}} equals 5 plus 3 within 2', /holds for 0 of 1/);
  await run('ensure {{n}} plus 1 minus 2 is 4');
  await run('ensure {{n}} plus "0.1" number is about "5.1" number');
  // What comes of it is of the left side's kind, and keeps it.
  await run('save "{{shipped}}" date plus 1 month as "next"');
  assert.equal(text('next'), '2027-01-12');
  assert.equal(typeOf(data.get('next')), 'date');
  await run(`ensure {{next}}'s month is 1`);
  await run(`ensure ("{{shipped}}" date plus 1 month)'s year is 2027`);
  // A saved value of a kind needs no kind named; one that is text does.
  await run(`set "next" to '{{next}}' plus 3 days`);
  assert.equal(text('next'), '2027-01-15');
  await fails(`set "x" to '{{shipped}}' plus 3 days`, /nothing is added to "2026-12-12": it is text/);
  // A number with no unit counts for a number and for money, and says too little for the rest.
  await run('save "3 days" duration plus 2 hours as "wait"');
  assert.equal(text('wait'), '3 days 2 hours');
  await fails('save "3 days" duration plus 2 as "x"', /"2" is not added to a duration/);
  await fails('save "2 MB" size minus 1 as "x"', /"1" is not taken from a size/);
  // A number written without quotes is kept as one, so it counts; one that says more than a number, as written.
  await run('set "k" to 0');
  await run('for every number in "4, 5 and 6", set "k" to {{k}} plus 1');
  assert.equal(data.get('k'), 3);
  await run('save 7 as "seven"');
  assert.equal(data.get('seven'), 7);
  await run('save 007 as "agent"');
  assert.equal(data.get('agent'), '007');
  await run('insert 5 into "fives"');
  await run('ensure {{fives[0]}} plus 1 is 6');
  // What the phrase before gave is added to, and is an amount.
  await run('get "$40" money, then set "sum" to it plus "$2.50" money');
  assert.equal(text('sum'), '$42.50');
  await run('get {{n}}, then set "sum" to 10 minus it');
  assert.equal(data.get('sum'), 5);
  // Typed, handed to a step, asked in a condition, kept by a given line.
  await run('enter {{n}} plus 1 into the "Count" Textbox');
  assert.equal(await count(), '6');
  await run('set the "Count" Textbox to "$40" money plus 5 minus "$2.50" money');
  assert.equal(await count(), '$42.50');
  const back = await run('return {{n}} minus 7');
  // A session tells what came back in its account of the step.
  assert.deepEqual(back, how === 'page' ? -2 : { done: ['return: -2'], saved: {} });
  await run(
    'if {{n}} plus 1 is greater than 5 then set the "Count" Textbox to "yes", else set the "Count" Textbox to "no"',
  );
  assert.equal(await count(), 'yes');
  // A name that holds nothing is said, whichever side it is on.
  await fails('log {{nobody}} plus 1', /"plus" needs a value, and \{\{nobody\}\} found nothing/);
  await fails('log {{n}} minus {{nobody}}', /"minus" needs a value, and \{\{nobody\}\} found nothing/);
});

both('a part of a thing takes an amount, and is one', async () => {
  await run(
    'in the Row containing "Ada", ensure the "Total" Cell money is the "Price" Cell money plus the "Tax" Cell money',
  );
  await fails(
    'in the Row containing "Bo", ensure the "Total" Cell money is the "Price" Cell money plus the "Tax" Cell money',
    /\$12\.00/,
  );
  await run('in the Row containing "Ada", ensure the "Due" Cell date is the "Start" Cell date plus 3 days');
  await run('ensure (the "Start" Cell date in the Row containing "Bo") plus 1 month is "2026-02-28"');
  await run('in the Row containing "Ada", save the "Price" Cell money plus the "Tax" Cell money as "sum"');
  assert.equal(text('sum'), '$42.50');
  await run('in the Row containing "Ada", set "price" to the "Price" Cell money');
  assert.equal(typeOf(data.get('price')), 'money');
  await run('set the "Count" Textbox to the title');
  assert.equal(await count(), 'Order 7');
  // One that comes later is waited for.
  await page.evaluate(() => {
    setTimeout(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<section aria-label="Fee"><h2>Fee</h2></section><label>Fee <input value="$3"></label>',
      );
    }, 250);
  });
  await run('ensure "$45" money is "$42" money plus the "Fee" Textbox money');
  await fails(
    'in the 1st Row containing "Ada", log the "Price" Cell money plus the "Nothing" Cell money',
    /nothing was found for "plus"/,
  );
  await fails(
    'in the Row containing "Ada", log the "Price" Cell money plus the "Start" Cell date',
    /is not added to money, which takes money or a number/,
  );
});

both('the values of a kind in a text: which, how many, of a saved value and of a thing', async () => {
  data.set('address', '200 W Washington St, Phoenix, AZ 85003, or 350 5th Ave, New York, NY 10001');
  await run('save the first zip-code in "{{address}}" as "zip"');
  assert.equal(text('zip'), '85003');
  assert.equal(typeOf(data.get('zip')), 'zip-code');
  await run('save every zip-code in "{{address}}" as "zips"');
  assert.deepEqual((kept('zips') as unknown[]).map(String), ['85003', '10001']);
  await run('save the last zip-code in {{address}} as "last"');
  assert.equal(text('last'), '10001');
  await run('ensure the 2nd zip-code in "{{address}}" is "10001"');
  await run('ensure "85003" is the first zip-code in "{{address}}"');
  await run('ensure "10001" is a zip-code in "{{address}}"');
  await fails('ensure "99999" is a zip-code in "{{address}}"', /holds for 0 of 1/);
  // `the` names one, `a` takes the first, `every` needs one and `any` none.
  await fails('save the zip-code in "{{address}}" as "x"', /2 were found, and "the zip-code" names one/);
  await run('save a zip-code in "{{address}}" as "a"');
  assert.equal(text('a'), '85003');
  await run('save the zip-code in the "Contact" Section as "there"');
  assert.equal(text('there'), '85003');
  await fails('save every email in "{{address}}" as "x"', /every email: none was found/);
  await run('save any email in "{{address}}" as "none"');
  assert.equal(data.get('none'), undefined);
  await fails('save the first email in "{{address}}" as "x"', /no email was found/);
  data.set('one', 'to ada@example.com');
  await fails('save the emails in "{{one}}" as "x"', /several of email are named, and 1 was found/);
  // In checks: how many, each of them, none.
  await run('ensure the emails in the "Contact" Section contain "@example"');
  await run('ensure at least 2 emails in the "Contact" Section contain "@example"');
  await fails('ensure every email in the "Contact" Section contains "@example.com"', /holds for 1 of 2/);
  await run('ensure no email in the "Empty" Section');
  await fails('ensure no email in the "Contact" Section', /holds for 2 of 2/);
  await run('ensure exactly 2 emails in the "Contact" Section');
  await run(`ensure (the emails in the "Contact" Section)'s count is 2`);
  await run(`ensure (the first email in the "Contact" Section)'s user is "ada"`);
  // What is said of each, before the place is counted.
  data.set('t', '3 apples, 12 pears and 40 plums');
  await run('save every number in "{{t}}" that is greater than 9 as "big"');
  assert.deepEqual(kept('big'), [12, 40]);
  await run('save the first number in "{{t}}" that is greater than 9 as "f"');
  assert.equal(data.get('f'), 12);
  await run('ensure (the last number in "{{t}}") plus 2 is 42');
  await run('ensure the first number in "{{t}}" is less than (the last number in "{{t}}") minus 30');
  // A pattern and plain words: one group is what is looked for.
  await run('save every /R-(\\d+)/ Match in "R-17 and R-9" as "refs"');
  assert.deepEqual(kept('refs'), ['17', '9']);
  await run('ensure the 2nd /r-\\d+/i Match in "R-17 and R-9" is "R-9"');
  await run('ensure exactly 2 "an" Matches in "banana"');
  // A loop goes through them, and one with nothing to go through says so.
  await run('for every email in the "Contact" Section as "e", set the "Count" Textbox to {{e}}');
  assert.equal(await count(), 'bo@example.org');
  await run('for the first 2 numbers in "{{t}}" as "k", set the "Count" Textbox to {{k}} plus 1');
  assert.equal(await count(), '13');
  await fails('for every email in "{{t}}", log "x"', /nothing to repeat for/);
  // Typed where a step takes a value.
  await run('set the "Count" Textbox to the first zip-code in "{{address}}"');
  assert.equal(await count(), '85003');
  // A name nothing was saved under is never a text with nothing in it.
  await fails('ensure no email in "{{nobody}}"', /"in" needs a value, and "\{\{nobody\}\}" found nothing/);
  // A list, and keys and values, are looked through text by text.
  data.set('order', { to: 'AZ 85003', lines: [{ note: 'or 10001' }] });
  await run('save every zip-code in {{order}} as "all"');
  assert.deepEqual((kept('all') as unknown[]).map(String), ['85003', '10001']);
});

both('a given line keeps a value that is made or found, worked out when a step uses it', async () => {
  data.set('t', 'due 2026-12-12');
  await run('given "due" is the first date in "{{t}}"');
  data.set('t', 'due 2026-12-20');
  await run('ensure {{due}} is "2026-12-20"');
  await run('given "price" is the 2nd Cell money in the Row containing "Ada"');
  await run('ensure {{price}} plus (the 3rd Cell money in the Row containing "Ada") is "$42.50"');
  await fails(
    'ensure {{price}} plus the 3rd Cell money in the Row containing "Ada" is "$42.50"',
    /"Row" cannot stand here/,
  );
  await run('given "price" is the 2nd Cell money in the Row containing "Ada"');
  await run('ensure {{price}} is "$40"');
  await fails('ensure {{price}} is "$41"', /expected "\$40\.00" to be "\$41"/);
  await run('given "from" is 5');
  await run('set "to" to {{from}} plus 1');
  assert.equal(data.get('to'), 6);
});

both('replace: a new value, and the one it looks in stays as it was', async () => {
  const note = 'Zip 85003, then 10001; due 13/10/2026.';
  data.set('note', note);
  await run('replace every zip-code in "{{note}}" with "XXXXX" as "masked"');
  assert.equal(text('masked'), 'Zip XXXXX, then XXXXX; due 13/10/2026.');
  assert.equal(text('note'), note);
  await run('replace the last zip-code in "{{note}}" with 5 as "one"');
  assert.equal(text('one'), 'Zip 85003, then 5; due 13/10/2026.');
  await run('replace the date in "{{note}}" with iso-date as "iso"');
  assert.equal(text('iso'), 'Zip 85003, then 10001; due 2026-10-13.');
  await run('replace the first "0" Match in "{{note}}" with "$&" as "raw"');
  assert.equal(text('raw'), 'Zip 85$&03, then 10001; due 13/10/2026.');
  await run('replace every /zip (\\d+)/i Match in "{{note}}" with "#" as "group"');
  assert.equal(text('group'), 'Zip #, then 10001; due 13/10/2026.');
  // What it gives is what the next phrase calls it, and any other step's value.
  await run(
    'replace any zip-code in "{{note}}" with (the first zip-code in "NY 10001"), then save it as "both"',
  );
  assert.equal(text('both'), 'Zip 10001, then 10001; due 13/10/2026.');
  await run('get "{{note}}", then replace the 2nd zip-code in it with "x", then save it as "it2"');
  assert.equal(text('it2'), 'Zip 85003, then x; due 13/10/2026.');
  // None: every stops, any leaves the text as it is, the first says it is not there.
  await fails('replace every email in "{{note}}" with "x" as "x"', /every email: none was found/);
  await run('replace any email in "{{note}}" with "x" as "same"');
  assert.equal(text('same'), note);
  await fails('replace the first email in "{{note}}" with "x" as "x"', /no email was found/);
  await fails('replace the zip-code in "{{note}}" with "x" as "x"', /2 were found/);
  // Of a thing, the text on it: the page stays as it is.
  await run('replace every zip-code in the "Notes" Textarea text with "#" as "typed"');
  assert.equal(text('typed'), 'Call # or #');
  assert.equal(await page.locator('#t').inputValue(), 'Call 85003 or 10001');
  data.set('order', { to: 'AZ 85003', n: 2 });
  await run('replace every zip-code in {{order}} with "#" as "o"');
  assert.deepEqual(data.get('o'), { to: 'AZ #', n: 2 });
  // What is said of each, as where it is saved: the others stay.
  data.set('t', '3 apples, 12 pears and 40 plums');
  await run('replace every number in "{{t}}" that is greater than 9 with "#" as "big"');
  assert.equal(text('big'), '3 apples, # pears and # plums');
  await run('replace the first number in "{{t}}" that is greater than 9 with "#" as "big"');
  assert.equal(text('big'), '3 apples, # pears and 40 plums');
  await run(
    'replace every number in "{{t}}" that is greater than 9 and that is less than 20 with "#" as "big"',
  );
  assert.equal(text('big'), '3 apples, # pears and 40 plums');
  await fails('replace every number in "{{t}}" that is greater than 99 with "#" as "x"', /none was found/);
});

both('what is found in a secret, and what is made of one, is one', async () => {
  data.set('s', 'code 48213 for ada@secret.example');
  await run('save "{{s}}" mask as "m"');
  await run('save the first number in {{m}} as "n"');
  assert.equal(maskText('48213'), '******');
  await run('save the first email in {{m}} as "e"');
  assert.equal(maskText('ada@secret.example'), '******');
  await run('replace the first email in {{m}} with "x" as "r"');
  assert.match(text('r'), /^\[~mask: pbm-/);
  await run('ensure {{r}} is "code 48213 for x"');
  await run('replace the first "a" Match in "a b" with "hush-9" mask as "h"');
  assert.match(text('h'), /^\[~mask: pbm-/);
  await run('save "7381" mask as "pin"');
  await run('save {{pin}} number plus 1 as "more"');
  assert.equal(data.get('more'), 7382);
  assert.equal(maskText('7382'), '******');
});

both('what a line cannot mean is refused as it is read, saying how it is written', async () => {
  const no: [string, RegExp][] = [
    ['save every zip-code as "z"', /nothing says what the zip-code is looked for in/],
    ['save a number as "n"', /nothing says where the number is/],
    ['ensure the Cell contains at least 2 numbers', /nothing says what the number is looked for in/],
    ['log the first date in "{{t}}" plus 3 days', /looked for in what an amount is added to/],
    ['log "{{t}}" email plus 3', /nothing is added to "\{\{t\}\}" email: an email takes nothing/],
    ['log "{{t}}" date plus 3', /"3" is not added to a date/],
    ['log "2026-12-12" plus 3 days', /nothing is added to "2026-12-12": it is text/],
    ['save every email Match in "{{t}}" as "x"', /looked for by its own name/],
    ['save every Match in "{{t}}" as "x"', /a Match is of a pattern or a text/],
    ['save every text in "{{t}}" as "x"', /any text is text/],
    [`save the "Notes" Textarea's value as "x"`, /"value" is a kind of value, and no member/],
    ['click the Textbox whose value is "a"', /"value" is a kind of value, and no member/],
    ['save every email in the "Alice" Browser as "x"', /a Browser, a Tab or an App is none/],
    ['replace every date in the "Notes" Textarea with "x"', /cannot read/],
    ['replace every Row in "{{t}}" with "x"', /what is replaced is found in a value/],
    ['enter 5 within 2 into the "Count" Textbox', /a margin says how near a value has to be/],
    ['enter "a" and "b" into the "Count" Textbox', /one value stands here/],
    ['wait for 3 seconds plus 2 seconds', /a wait is for a thing, .* a length of time written whole/],
    ['wait for an email in the "Contact" Section', /a wait is for a thing/],
    ['ensure the first email in "{{t}}" is visible', /needs the tag placed/],
  ];
  for (const [line, why] of no) await fails(line, why);
  assert.equal(await count(), '');
});
