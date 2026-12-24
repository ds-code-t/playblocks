// A name that several things have, wherever a step takes a thing: a list of kept things (what a given line
// names, what a save keeps under one name of another) is acted on, asked and read as each of them, and
// `all of`, `any of` and `none of` are of each that was saved under a name. On a page and on a live session
// alike.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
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

const button = (id: string, says: string, does = `pressed.value += '${id} '`) =>
  `<button id="${id}" onclick="${does}">${says}</button>`;
const PAGE = `<output id="pressed"></output>${button('go', 'Go')}${['p1', 'p2', 'p3'].map((id) => button(id, 'Pick')).join('')}
  ${button('drop', 'Drop', 'p1.remove()')}${button('hide', 'Hide', "p2.style.display = 'none'")}
  ${button('say', 'Say', "p2.textContent = 'Done'")}
  ${button('clear', 'Clear', 'for (const p of [p1, p2, p3]) p.remove()')}
  <input aria-label="Name" value="Ada"><input aria-label="Town" value="Rome">
  <label>Size <select><option>S<option>M</select></label><label>Color <select><option>Red</select></label>
  <table><tr><td>5</td></tr><tr><td>12</td></tr></table>`;

type Run = (...lines: string[]) => Promise<unknown>;
/** A test of lines from both sides; `on` begins anew: a fresh page, on which they run. */
function both(title: string, fn: (on: Run, side: 'page' | 'session') => Promise<void>) {
  for (const side of ['page', 'session'] as const)
    test(`${title} (${side})`, () =>
      withScope('test', 'several', async () => {
        const host = driverHost(new BrowserDriver(page), process.cwd(), page);
        await fn(async (...lines) => {
          await page.setContent(PAGE);
          for (const line of lines)
            await (side === 'page'
              ? runSentence(page, line, { timeout: 400 })
              : runOnDriver(host, line, { timeout: 400 }));
        }, side);
      }));
}
const pressed = async () => ((await page.textContent('#pressed')) ?? '').trim();
const typed = () => page.$$eval('input', (all) => all.map((x) => x.value).join(' '));
const saved = () => (resolve('{{$all(got)}}') as unknown[]).map(String).join('|');
const PICKS = 'given "z" is every "Pick" Button';
const FIELDS = 'given "z" is every Textbox';
/** The same things, saved under a name one by one: read alone, it is the last. */
const EACH = 'get every "Pick" Button as "z"';

both('a step on a name of several things is on each of them', async (on) => {
  const presses = async (...lines: string[]) => {
    await on(...lines);
    return pressed();
  };
  assert.equal(await presses(PICKS, 'click {{z}}'), 'p1 p2 p3');
  assert.equal(await presses(PICKS, 'click {{z}}', 'click {{z}}'), 'p1 p2 p3 p1 p2 p3');
  assert.equal(await presses(PICKS, 'click {{z}} 2 times'), 'p1 p2 p3 p1 p2 p3');
  assert.equal(await presses(PICKS, 'click {{z}} and the "Go" Button'), 'p1 p2 p3 go');
  assert.equal(await presses(PICKS, 'hover over the "Go" Button -> click {{z}}'), 'p1 p2 p3');
  assert.equal(await presses(PICKS, 'if able to click {{z}} then click the "Go" Button'), 'p1 p2 p3 go');
  assert.equal(await presses(PICKS, 'click {{z}}, then click them'), 'p1 p2 p3 p1 p2 p3');
  assert.equal(await presses('given "z" is the "Pick" Buttons', 'click {{z}}'), 'p1 p2 p3');
  assert.equal(
    await presses('given "z" is (the "Go" Button and the 2nd "Pick" Button)', 'click {{z}}'),
    'go p2',
  );
  assert.equal(await presses(PICKS, 'given "f" is every Textbox', 'click {{z[1]}}'), 'p2');
  // One of them where a line says so, and none where any allows it.
  assert.equal(await presses(PICKS, 'click any of {{z}}'), 'p1');
  assert.equal(await presses('given "z" is any "Nope" Button', 'click {{z}}'), '');
  const says = async (...lines: string[]) => {
    await on(FIELDS, ...lines);
    return typed();
  };
  assert.equal(await says('enter "x" into {{z}}'), 'Adax Romex');
  assert.equal(await says('set {{z}} to "x"'), 'x x');
  assert.equal(await says('clear {{z}}'), ' ');
  assert.equal(await says('press "a" on {{z}}'), 'aAda aRome');
});

both('a check of a name of several things asks each of them', async (on) => {
  const holds = (given: string, claim: string) =>
    on(given, `ensure ${claim}`).then(
      () => true,
      (e) => {
        assert.equal(e.code, 'E_ASSERT', `${given}; ${claim}: ${e.message}`);
        return false;
      },
    );
  for (const [claim, held] of [
    ['is "Pick"', true],
    ['is not "Pick"', false],
    ['is "Go"', false],
    ['is "Go" or "Pick"', true],
    ['contains "ic"', true],
    ['does not contain "ic"', false],
    ['is longer than 2', true],
    ['is visible', true],
    ['are not visible', false],
    ['are enabled and visible', true],
    ['is a Button', true],
    ['exists', true],
    ['does not exist', false],
    ['is right of the "Go" Button', true],
  ] as const)
    assert.equal(await holds(PICKS, `{{z}} ${claim}`), held, claim);
  assert.equal(await holds(PICKS, `{{z}}'s label is "Pick"`), true);
  assert.equal(await holds(PICKS, `{{z}}'s count is 3`), true);
  // On the other side of a claim too: a place, and what is read off each.
  assert.equal(await holds(PICKS, 'the "Go" Button is left of {{z}}'), true);
  assert.equal(await holds(PICKS, 'the 3rd Button is left of {{z}}'), false);
  assert.equal(await holds(PICKS, `"Pick" is {{z}}'s label`), true);
  assert.equal(await holds(FIELDS, `"Name" is {{z}}'s label`), false);
  // One that is not so is enough, where not all of them are the same.
  for (const [claim, held] of [
    ['is "Ada"', false],
    ['is not "Ada"', false],
    ['is not "Bo"', true],
    [`'s label is "Name"`, false],
  ] as const)
    assert.equal(await holds(FIELDS, `{{z}}${claim.startsWith("'") ? '' : ' '}${claim}`), held, claim);
  assert.equal(await holds('given "z" is every Cell', '{{z}} is greater than 4'), true);
  assert.equal(await holds('given "z" is every Cell', '{{z}} is greater than 6'), false);
  assert.equal(await holds('given "z" is every Cell', 'the Table contains {{z}}'), true);
  assert.equal(await holds('given "z" is every Cell', 'the 1st Row contains {{z}}'), false);
  // So does a condition, on the thing and on what it says.
  const took = async (claim: string) => {
    await on(PICKS, `if ${claim} then save "then" as "took", else save "else" as "took"`);
    return String(resolve('{{took}}'));
  };
  assert.equal(await took('{{z}} is visible'), 'then');
  assert.equal(await took('{{z}} is "Pick"'), 'then');
  assert.equal(await took('{{z}} is not "Pick"'), 'else');
});

both('what is read off a name of several things is read off each', async (on) => {
  const reads = async (...lines: string[]) => {
    await on('save "" as "got"', 'forget "got"', ...lines);
    return saved();
  };
  assert.equal(await reads(FIELDS, `save {{z}}'s label as "got"`), 'Name|Town');
  assert.equal(await reads(FIELDS, 'save {{z}} text as "got"'), 'Ada|Rome');
  assert.equal(await reads(FIELDS, `save {{z}}'s label text as "got"`), 'Name|Town');
  assert.equal(await reads(`save every Textbox's label text as "got"`), 'Name|Town');
  assert.equal(await reads(FIELDS, `save {{z}}'s count as "got"`), '2');
  assert.equal(await reads(FIELDS, 'save all of {{z}} as "got"'), 'Ada|Rome');
  assert.equal(await reads(FIELDS, `save all of {{z}}'s label as "got"`), 'Name|Town');
  assert.equal(await reads(FIELDS, `save any of {{z}}'s label as "got"`), 'Name');
  // So does a loop, of one kept thing and of several.
  const each = `for {{z}}'s label as "one", save {{one}} as "got"`;
  assert.equal(await reads(FIELDS, each), 'Name|Town');
  assert.equal(await reads('get the 1st Textbox as "z"', each), 'Name');
  // Asked as a structure, it is the list.
  assert.equal(await reads(FIELDS, 'save {{z}} structure as "got"'), 'Ada|Rome');
});

both('all of, any of and none of a name are of each that was saved under it', async (on) => {
  const after1 = async (line: string) => {
    await on(EACH, line);
    return pressed();
  };
  assert.equal(await after1('click {{z}}'), 'p3');
  assert.equal(await after1('click all of {{z}}'), 'p1 p2 p3');
  assert.equal(await after1('click any of {{z}}'), 'p1');
  await on('get every Textbox as "z"', 'enter "x" into all of {{z}}');
  assert.equal(await typed(), 'Adax Romex');
  const fails = (...lines: string[]) => assert.rejects(on(...lines), { code: 'E_ASSERT' }, lines.join('; '));
  for (const keeps of [
    'get every Textbox as "z"',
    'get every Textbox text as "z"',
    'forget "z", then save "Ada" and "Rome" as "z"',
  ]) {
    await on(keeps, 'ensure any of {{z}} is "Ada"');
    await on(keeps, 'ensure none of {{z}} are "Bo"');
    await on(keeps, 'ensure exactly 1 of {{z}} is "Ada"');
    await fails(keeps, 'ensure all of {{z}} are "Rome"');
    await fails(keeps, 'ensure none of {{z}} are "Ada"');
  }
  await fails('get every Textbox as "z"', `ensure all of {{z}}'s label is "Town"`);
  // What is read off a thing and is a list itself is each of it, on either side, of one thing and of several.
  for (const keeps of [
    'get the 1st Dropdown as "z"',
    'get every Dropdown as "z"',
    'given "z" is every Dropdown',
  ]) {
    await on(keeps, `ensure any of {{z}}'s options is "M"`);
    await on(keeps, `ensure "M" is any of {{z}}'s options`);
    await on(keeps, `ensure "XL" is none of {{z}}'s options`);
    await on(keeps, `ensure "Size" is any of {{z}}'s label`);
    await fails(keeps, `ensure none of {{z}}'s options is "M"`);
    await fails(keeps, `ensure "M" is none of {{z}}'s options`);
  }
  await assert.rejects(on(EACH, 'click none of {{z}}'), /"none of \(…\)" goes with a check/);
  await assert.rejects(on(EACH, 'save none of {{z}} as "got"'), /"none of \(…\)" goes with a check/);
});

both('of what a name holds, what is gone is left out while others are there', async (on) => {
  await on(PICKS, 'ensure {{z}} exist', 'click the "Drop" Button', 'click {{z}}');
  assert.equal(await pressed(), 'p2 p3');
  await on(EACH, 'click the "Hide" Button', 'click all of {{z}}');
  assert.equal(await pressed(), 'p1 p3');
  await on(PICKS, 'ensure {{z}} exist', 'click the "Drop" Button', `save {{z}}'s label as "names"`);
  assert.equal((resolve('{{$all(names)}}') as unknown[]).length, 2);
  // Of a check it is one of them, that is not there.
  await assert.rejects(
    on(PICKS, 'ensure {{z}} exist', 'click the "Drop" Button', 'ensure {{z}} are visible'),
    {
      code: 'E_ASSERT',
    },
  );
  for (const line of ['click {{z}}', 'click all of {{z}}', `save {{z}}'s label as "names"`])
    await assert.rejects(
      on(PICKS, 'ensure {{z}} exist', 'click the "Clear" Button', line),
      /\{\{z\[0\]\}\}, \{\{z\[1\]\}\}, \{\{z\[2\]\}\} are there no more/,
    );
  // A thing the line itself names is needed.
  await assert.rejects(
    on(
      'get the 1st "Pick" Button as "a"',
      'click the "Drop" Button',
      'click all of ({{a}} and the "Go" Button)',
    ),
    { code: 'E_NOT_FOUND' },
  );
});

both('where one thing is meant, a name of several is refused in those words', async (on) => {
  await assert.rejects(
    on(PICKS, 'click the Button right of {{z}}'),
    /\{\{z\}\} holds several things, and one is meant/,
  );
});

test('a check of the past looks back at each of them', () =>
  withScope('test', 'several', async () => {
    const run = async (...lines: string[]) => {
      await page.setContent(PAGE);
      for (const line of lines) await runSentence(page, line, { timeout: 400 });
    };
    for (const claim of [
      '{{z}} were visible',
      '{{z}} were "Pick"',
      'all of {{z}} were "Pick"',
      '{{z}} were not "Go"',
    ])
      await run(PICKS, `ensure ${claim}`);
    for (const claim of [
      '{{z}} were "Go"',
      '{{z}} were not visible',
      'all of {{z}} were "Go"',
      'none of {{z}} were visible',
    ])
      await assert.rejects(run(PICKS, `ensure ${claim}`), { code: 'E_ASSERT' }, claim);
    // One of them that says something else is enough for a no.
    const said = (claim: string) =>
      run(PICKS, 'ensure {{z}} exist', `click the "Say" Button, then ensure ${claim}`);
    await said('any of {{z}} was "Done"');
    await assert.rejects(said('{{z}} were "Done"'), { code: 'E_ASSERT' });
    // What one of them said before counts, as of the page then.
    for (const claim of ['{{z}} were "Pick"', 'all of {{z}} were "Pick"', '{{z}} contained "ic"'])
      await said(`${claim} in the last 1 minute`);
    await assert.rejects(said('{{z}} were not "Pick" in the last 1 minute'), { code: 'E_ASSERT' });
    // So it is of what is read off them, and off one.
    for (const keeps of [PICKS, 'given "z" is the 2nd "Pick" Button']) {
      const read = (claim: string) =>
        run(keeps, 'ensure {{z}} exists', `click the "Say" Button, then ensure {{z}}${claim}`);
      await read(`'s label was "Pick" in the last 1 minute`);
      await read(' text was "Pick" in the last 1 minute');
      await read(`'s label was not "Go"`);
      for (const claim of [`'s label was "Go"`, `'s label was not "Pick" in the last 1 minute`])
        await assert.rejects(read(claim), { code: 'E_ASSERT' }, claim);
    }
    await assert.rejects(run('save "Pick" as "z"', `ensure {{z}} text was not "Go"`), /\{\{z\}\} is a value/);
  }));
