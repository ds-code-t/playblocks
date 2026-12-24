// Several things and values in one step: a list `set` or a given line keeps under a name, a name of a
// given line wherever a step reads one, a loop over what is read off things, and a written list of which
// one is not there.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, type NamedElement, thingKept, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import type { DriverHost } from './finder.ts';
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
  page.setContent(`<title>Shop</title>
    <label>Name <input id="name" value="Ada"></label> <label>Count <input id="count" value="3" max="9"></label>
    <label>Color <select><option>Red</option><option>Blue</option></select></label>
    <button>Go</button> <button>Stop</button> <button>5</button> <a href="#x">Go</a>
    <section aria-label="A"><h2>A</h2><p>ada@x.com and cy@x.com</p></section>
    <section aria-label="B"><h2>B</h2><p>bo@x.com</p></section>
    <table aria-label="Orders"><tr><th>Who</th><th>Price</th></tr>
      <tr><td>Ada</td><td>$40.00</td></tr><tr><td>Bo</td><td>$10.00</td></tr></table>
    <output id="pressed"></output>
    <script>for (const b of document.querySelectorAll('button')) b.onclick = () => (pressed.value += b.textContent + ' ')</script>`),
);

// Each test runs from both sides: a page of the test's own, and a live session, which reads through a driver.
let how: 'page' | 'session' = 'page';
let host: DriverHost;
const run = (line: string) =>
  how === 'page' ? runSentence(page, line, { timeout: 600 }) : runOnDriver(host, line, { timeout: 600 });
const fails = (line: string, why: RegExp) => assert.rejects(run(line), why, line);
const count = () => page.locator('#count').inputValue();
const pressed = async () => (await page.locator('#pressed').textContent())?.trim();
/** What a name holds, and everything it held: as text, so that a thing is told by its words. */
const plain = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(plain) : typeof v === 'number' || v === undefined ? v : String(v);
const has = (name: string) => plain(resolve(`{{${name}}}`));
const all = (name: string) => plain(resolve(`{{$all(${name})}}`));
function both(title: string, fn: () => Promise<void>) {
  for (const side of ['page', 'session'] as const)
    test(`${title} (${side})`, () => {
      how = side;
      host = driverHost(new BrowserDriver(page), process.cwd(), page);
      return withScope('test', 'several', async () => {
        data.set('note', 'AZ 85003, or NY 10001');
        await fn();
      });
    });
}

both('set keeps every one of several under the name, and save the last', async () => {
  await run('set "z" to every zip-code in "{{note}}"');
  assert.deepEqual(has('z'), ['85003', '10001']);
  await run('ensure {{z}} contains "85003"');
  await run('for all of {{z}} as "q", save {{q}} as "each"');
  assert.deepEqual(all('each'), ['85003', '10001']);
  await run('save every zip-code in "{{note}}" as "s"');
  assert.equal(has('s'), '10001');
  assert.deepEqual(all('s'), ['85003', '10001']);
  await run(`set "z" to the Buttons' labels`);
  assert.deepEqual(has('z'), ['Go', 'Stop', '5']);
  await run('set "z" to ("a" and "b")');
  assert.deepEqual(has('z'), ['a', 'b']);
  await run('get every zip-code in "{{note}}", then set "z" to it');
  assert.deepEqual(has('z'), ['85003', '10001']);
  // What a name holds as one list takes what is inserted; a name of values one after another gets one more.
  await run('insert "x" into "z"');
  assert.deepEqual(has('z'), ['85003', '10001', 'x']);
  assert.equal((all('z') as unknown[]).length, 1);
  await run('insert "x" into "s"');
  assert.equal(has('s'), 'x');
  assert.deepEqual(all('s'), ['85003', '10001', 'x']);
  // Several are put in one by one, whichever of the two it holds.
  await run('insert ("a" and "b") into "z"');
  assert.deepEqual(has('z'), ['85003', '10001', 'x', 'a', 'b']);
  await run('insert ("a" and "b") into "s"');
  assert.deepEqual(all('s'), ['85003', '10001', 'x', 'a', 'b']);
});

both('a given line of several things or values is all of them', async () => {
  await run('given "z" is every zip-code in "{{note}}"');
  await run('ensure {{z}} contains "85003"');
  await run('given "z" is ("a" and "b")');
  await run('for all of {{z}} as "q", save {{q}} as "each"');
  assert.deepEqual(all('each'), ['a', 'b']);
  await run('given "z" is every Button');
  // Of values it is the list, and of things each: one of them says so where a line says any.
  await run('ensure any of {{z}} contains "Go"');
  await fails('ensure {{z}} contains "Go"', /holds for 1 of 3/);
  await run('for all of {{z}} as "b", click {{b}}');
  assert.equal(await pressed(), 'Go Stop 5');
  for (const several of ['every Button whose label is not "5"', 'the Buttons whose label is not "5"']) {
    await run(`given "z" is ${several}`);
    await run('for all of {{z}} as "b", click {{b}}');
  }
  assert.equal(await pressed(), 'Go Stop 5 Go Stop Go Stop');
  await run('given "z" is (the "Stop" Button and the "Name" Textbox)');
  await run('ensure any of {{z}} is "Ada"');
  await run('for all of {{z}} as "b", click {{b}}');
  // Joined by `or`, it is the one that is there.
  await run('given "z" is (the "Nope" Button or the "5" Button)');
  await run('click {{z}}');
  assert.equal(await pressed(), 'Go Stop 5 Go Stop Go Stop Stop 5');
  await run('given "z" is every email in "{{note}}"');
  await fails('for all of {{z}} as "q", log {{q}}', /every email: none was found/);
});

both('a name of a given line is worked out wherever a step reads it', async () => {
  const yes = async (cond: string) => {
    await run(`if ${cond} then set the "Count" Textbox to "yes", else set the "Count" Textbox to "no"`);
    return (await count()) === 'yes';
  };
  await run('given "z" is the first zip-code in "{{note}}"');
  data.set('note', 'IL 60601');
  assert.equal(await yes('{{z}} is "60601"'), true, 'worked out where it is read, and not where it is given');
  await run('given "z" is the first zip-code in "{{note}}"');
  assert.equal(await yes('{{z}} is "85003"'), false);
  await run('given "z" is the first zip-code in "{{note}}"');
  const back = await run('return {{z}}');
  if (how === 'page') assert.equal(String(back), '60601');
  else assert.match(JSON.stringify(back), /60601/);
  await run('given "t" is the "Orders" Table');
  await run('given "z" is the 1st Cell in {{t}}');
  assert.equal(await yes('{{z}} is "Ada"'), true, 'one that names another');
  await run('given "t" is the "Orders" Table');
  await run('for every Row in {{t}}, insert "x" into "rows"');
  assert.equal((all('rows') as unknown[]).length, 3);
  await run('given "t" is the "Orders" Table');
  await run('until {{t}} is visible: log "x"');
  await run('given "t" is the "Orders" Table');
  await run('click the "Go" Button and ensure {{t}} is visible');
  // What the phrase before gave is still `it`: working a name out is no phrase.
  await run(
    'given "z" is the first zip-code in "{{note}}". get "5". if {{z}} is "0" then log "n". set the "Count" Textbox to it',
  );
  assert.equal(await count(), '5');
});

both('a given thing that is not there: a condition is false, an absence holds, a step says so', async () => {
  const yes = async (cond: string) => {
    await run('given "z" is the "Nope" Textbox');
    await run(`if ${cond} then set the "Count" Textbox to "yes", else set the "Count" Textbox to "no"`);
    return (await count()) === 'yes';
  };
  assert.equal(await yes('{{z}} is visible'), false);
  assert.equal(await yes('{{z}} does not exist'), true);
  assert.equal(await yes('{{z}} is hidden'), true);
  await run('given "z" is the "Nope" Textbox');
  await run('ensure {{z}} does not exist');
  await run('given "z" is the "Nope" Textbox');
  await run('ensure {{z}} is not visible');
  for (const none of [
    'every "Nope" Button',
    '(the "Nope" Button or the "Gone" Button)',
    'the first email in "x"',
  ]) {
    await run(`given "z" is ${none}`);
    await run('ensure {{z}} does not exist');
  }
  for (const [some, of] of [
    ['the "Name" Textbox', 1],
    ['every Button', 3],
    ['(the "Nope" Button or the "Go" Button)', 1],
  ] as const) {
    await run(`given "z" is ${some}`);
    await fails('ensure {{z}} does not exist', new RegExp(`holds for 0 of ${of}`));
  }
  for (const line of ['click {{z}}', 'ensure {{z}} is visible']) {
    await run('given "z" is the "Nope" Textbox');
    await fails(line, /no Textbox is called "Nope"|nothing matches Textbox "Nope"/);
  }
  await run('given "z" is the "Nope" Textbox');
  await fails('wait for {{z}}', /\{\{z\}\} is not there: the "Nope" Textbox/);
  // A wait looks anew, so one that comes is there.
  await run('given "z" is the "Late" Button');
  await page.evaluate(() => {
    setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<button>Late</button>'), 250);
  });
  await run('wait for {{z}}');
});

both('a loop goes through what is read off things, one after another', async () => {
  const each = async (what: string) => {
    data.scope.map.forget('x');
    await run(`for ${what} as "b", save {{b}} as "x"`);
    return all('x');
  };
  assert.deepEqual(await each(`every Button's label`), ['Go', 'Stop', '5']);
  assert.deepEqual(await each(`the first 2 Buttons' labels`), ['Go', 'Stop']);
  assert.deepEqual(await each(`the "Color" Dropdown's options`), ['Red', 'Blue']);
  assert.deepEqual(await each('every Cell text'), ['Ada', '$40.00', 'Bo', '$10.00']);
  assert.deepEqual(await each('the title'), ['Shop']);
  assert.deepEqual(await each(`every "o" Match in every Button's label`), ['o', 'o']);
  assert.deepEqual(await each(`any "Nope" Button's label`), []);
  await run('in the 2nd Row, for every Cell text, save it as "row"');
  assert.deepEqual(all('row'), ['Ada', '$40.00']);
  await fails(
    `for every "Nope" Button's label as "b", log {{b}}`,
    /for every "Nope" Button's label: there is nothing to repeat for/,
  );
  await fails(`for every "Go" Link's "rel" attribute as "b", log {{b}}`, /there is nothing to repeat for/);
  // One that comes later is waited for.
  await page.evaluate(() => {
    setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<i role="tab">Late</i>'), 250);
  });
  assert.deepEqual(await each(`every Tab's label`), ['Late']);
});

both('each of a written list is read by itself, and one that is not there stops the step', async () => {
  await run('save every email in (the "A" Section and the "B" Section) as "x"');
  assert.deepEqual(all('x'), ['ada@x.com', 'cy@x.com', 'bo@x.com']);
  await run('save ("a" and any email in "none") as "some"');
  assert.deepEqual(all('some'), ['a']);
  // What stands in one is a thing where it names one, so it is pressed later.
  await run('save (the "Stop" Button and the "Go" Button) kept whole as "z"');
  await run('for all of {{z}} as "b", click {{b}}');
  assert.equal(await pressed(), 'Stop Go');
  const no: [string, RegExp][] = [
    [`save every "Nope" Button's label as "n"`, /every Button: none was found/],
    [`save every "Nope" Button's label and "a" as "n"`, /every Button: none was found/],
    [`save the "Nope" Buttons' labels as "n"`, /several are named, and none is there/],
    [`save the "Stop" Buttons' labels as "n"`, /several are named, and 1 is there/],
    ['save ("a" and every email in "none") as "n"', /every email: none was found/],
    ['save ("a" and the first email in "none") as "n"', /no email was found/],
    [`save ("a" and the "Nope" Button's label) as "n"`, /nothing was found/],
  ];
  for (const [line, why] of no) await fails(line, why);
  assert.equal(data.get('n'), undefined);
});

both('is with several, no of values, and what is not there', async () => {
  await run('ensure the "Count" Textbox is the first number in "3 of 4" or "12"');
  await run('ensure the "Count" Textbox is "12" or the first number in "3 of 4"');
  await run('ensure the "Count" Textbox is not "12" or the last number in "3 of 4"');
  await fails('ensure the "Count" Textbox is not "12" or the first number in "3 of 4"', /holds for 0 of 1/);
  await run('ensure the "Count" Textbox is a Cell or a Textbox');
  await fails('ensure the "Count" Textbox is a Cell or a Row', /holds for 0 of 1/);
  data.set('n', 5);
  await run('ensure {{n}} is a date or a number');
  await fails('ensure {{n}} is a date or an email', /holds for 0 of 1/);
  await fails(`ensure no Button's label is "Go"`, /holds for 1 of 3; it is "Go"/);
  await fails('ensure no zip-code in "{{note}}" is "10001"', /holds for 1 of 2; it is "10001"/);
  await run(`ensure the "Go" Link's "rel" attribute does not exist`);
  await fails(`ensure the "Go" Link's "rel" attribute exists`, /attribute exists: it is not there/);
  // Two of them, each with a `no` of its own.
  await run('ensure no "Alpha" Text and no "Beta" Text');
  await fails('ensure no "Alpha" Text and no "Ada" Text', /Ada/);
  await fails('ensure no "Ada" Text and no "Alpha" Text', /Ada/);
  await run(`click the Button whose label is {{n}} plus 0`);
  assert.equal(await pressed(), '5');
  data.set('kind', 'Button');
  await run(`click the "Go" '~type: {{kind}}'`);
  assert.equal(await pressed(), '5 Go');
});

both('the count of a name is how many are saved under it, or the items of its list', async () => {
  await run('save every Row as "rows"');
  await run(`ensure {{rows}}'s count is 3`);
  await run('save every zip-code in "{{note}}" as "zips"');
  await run(`save {{zips}}'s count as "n"`);
  assert.equal(data.get('n'), 2);
  await run('set "list" to every Cell text');
  await run(`ensure {{list}}'s count is 4`);
  await run('save the 1st Row as "one"');
  await run(`ensure {{one}}'s count is 1`);
  await fails(`ensure {{one}}'s count is 2`, /it is 1/);
});

both('each thing that is saved of several is told by its place among them', async () => {
  await run('save every Row as "rows"');
  const rows = resolve('{{$all(rows)}}') as NamedElement[];
  assert.deepEqual(
    rows.map((r) => thingKept(r).description),
    ['the 1st Row', 'the 2nd Row', 'the 3rd Row'],
  );
});
