// Rows a page draws with no markup for one: a line of its list is the Row, whatever else of the page says the
// same words. A header with a person's own name over a list of people, a menu beside it, buttons under the
// words, two lists; words in two lines and in pieces, grids, columns and cards. Where nothing tells whose a
// button is, a line says so and holds neither way. Every way a line asks of one, on a page and on a live session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const says = (what: string) => `onclick="document.title += ' ${what}'"`;
const row = (n: string) => `<div style="display:flex"><div style="width:90px">${n}</div>
  <input type="checkbox" aria-label="Pick ${n}" ${says(`tick ${n}`)}>
  <button ${says(`open ${n}`)}>Open</button><button ${says(`delete ${n}`)}>Delete</button></div>`;
const LIST = ['Ada', 'Di', 'Cy'].map(row).join('');
const OUT = `Signed in as Di <button ${says('log out')}>Log out</button>`;
const MENU = `<div style="width:120px">${['Home', 'Inbox', 'Sent']
  .map((n) => `<div style="height:22px"><button ${says(n)}>${n}</button></div>`)
  .join('')}</div>`;

const PEOPLE = ['Adalbert', 'Di', 'Cy'];
const acts = (n: string) =>
  `<button ${says(`open ${n}`)}>Open</button> <button ${says(`delete ${n}`)}>Delete</button>`;
const PIC = '<img alt="" width="16" height="16" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">';
const TABLE = '<table><tr><td>Mon</td><td>8</td></tr><tr><td>Tue</td><td>9</td></tr></table>';
const DELETE = 'ensure no "Delete" Button in the Row containing "Di" exists';
/** The lines that are right where the row is told: a press lands in it, and a check fails over what is in it. */
const TOLD: [string, string | RegExp][] = [
  ['click every Button in the Row containing "Di"', 'open Di delete Di'],
  [DELETE, /it holds for 1 of 1 Button/],
  ['ensure no "Log out" Button in the Row containing "Di" exists', ''],
];
const UNTOLD = /whether Button "Delete" is in Row ~"Di" cannot be told/;

/** A page, and on it lines that pass (with what they pressed) or fail (with why). */
const PAGES: Record<string, { html: string; lines: [string, string | RegExp][] }> = {
  'a header over the list': {
    html: `<header>${OUT}</header><main>${LIST}</main>`,
    lines: [
      ['click the 1st Button in the Row containing "Di"', 'open Di'],
      ['click every Button in the Row containing "Di"', 'open Di delete Di'],
      ['for every Button in the Row containing "Di", click it', 'open Di delete Di'],
      ['for any Checkbox in the Row containing "Cy", click it', 'tick Cy'],
      ['click 2 Buttons in the "Cy" Row', 'open Cy delete Cy'],
      ['click the "Delete" Button in the 1st Row containing "Di"', 'delete Di'],
      ['ensure no "Delete" Button in the Row containing "Di" exists', /it holds for 1 of 1 Button/],
      ['ensure no "Delete" Button in the Row containing "Zed" exists', ''],
      ['ensure the 1st Text in the "Cy" Row is "Cy"', ''],
      ['ensure no Text containing "D" in the Row containing "Di" exists', /it holds for/],
      ['ensure no Row containing "Di" exists', /whether Row ~"Di" is there cannot be told/],
      ['ensure the Row containing "Di" is visible', /whether Row ~"Di" is there cannot be told/],
      ['ensure no Row containing "Zed" exists', ''],
      ['in the Row containing "Di", click the "Open" Button', /its rows with no markup that says so/],
    ],
  },
  'a header, and no list yet': {
    html: `<header>${OUT}</header><main>Loading</main>`,
    lines: [
      ['click the 1st Button in the Row containing "Di"', /nothing matches Button #1/],
      ['ensure no Button in the Row containing "Di" is visible', ''],
    ],
  },
  'nothing but boxes': {
    html: `<div>${OUT}</div><div style="display:flex">${MENU}<div>${LIST}</div></div>`,
    lines: [
      ['click the 1st Button in the Row containing "Di"', /Row ~"Di" could be any of 2 lines/],
      ['click every Button in the Row containing "Di"', /Row ~"Di" could be any of 2 lines/],
      ['ensure no Button in the Row containing "Di" is visible', /Row ~"Di" could be any of 2 lines/],
      ['click the "Delete" Button in the Row containing "Di"', 'delete Di'],
      ['click the 1st Button in the 2nd Row containing "Di"', 'open Di'],
      ['click the 1st Button in the Row containing "Ada"', 'open Ada'],
      ['click every Button in the "Cy" Row', 'open Cy delete Cy'],
    ],
  },
  'a header over a table': {
    html: `<div>${OUT}</div><table><tr><td>Ada</td><td><button ${says('open Ada')}>Open</button></td></tr></table>`,
    lines: [
      ['click the 1st Button in the Row containing "Di"', /nothing matches Button #1/],
      ['ensure no Button in the Row containing "Di" is visible', /is in Row ~"Di" cannot be told/],
      ['ensure no "Open" Button in the Row containing "Di" exists', ''],
      ['ensure no Row containing "Di" exists', ''],
      ['click the 1st Button in the Row containing "Ada"', 'open Ada'],
    ],
  },
  'two lines of words, each of two, the buttons beside them': {
    html: PEOPLE.map(
      (
        n,
      ) => `<div style="display:flex;align-items:center"><div><div><span>${n}</span> <span>Admin</span></div>
        <div><span>${n}@x.org</span> <span>Paris</span></div></div>${acts(n)}</div>`,
    ).join(''),
    lines: TOLD,
  },
  'the same with the buttons under them': {
    html: PEOPLE.map(
      (n) => `<div style="margin:9px"><div><span>${n}</span> <span>Admin</span></div>
        <div><span>${n}@x.org</span> <span>Paris</span></div><div>${acts(n)}</div></div>`,
    ).join(''),
    lines: TOLD,
  },
  'a grid in one box, a picture beside the name': {
    html: `<div style="display:grid;grid-template-columns:150px 100px 200px">${PEOPLE.map(
      (n) => `<div>${PIC}<span>${n}</span></div><div>Active</div><div>${acts(n)}</div>`,
    ).join('')}</div>`,
    lines: TOLD,
  },
  'a grid whose rows have no box, beside a table': {
    html: `${TABLE}<div style="display:grid;grid-template-columns:150px 200px">${PEOPLE.map(
      (n) => `<div style="display:contents"><div>${n}</div><div>${acts(n)}</div></div>`,
    ).join('')}</div>`,
    lines: TOLD,
  },
  'a list drawn a column at a time, a badge beside the name, and a table': {
    html: `${TABLE}<div style="display:flex">${[(n: string) => `<span>${n}</span> <i>Admin</i>`, acts]
      .map(
        (cell) =>
          `<div style="width:150px">${PEOPLE.map((n) => `<div style="height:26px">${cell(n)}</div>`).join('')}</div>`,
      )
      .join('')}</div>`,
    lines: TOLD,
  },
  'cards side by side, and a header that says the words': {
    html: `<header>${OUT}</header><div style="display:flex">${PEOPLE.map(
      (n) => `<div style="width:150px"><div>${n}</div><div>${n}@x.org</div><div>${acts(n)}</div></div>`,
    ).join('')}</div>`,
    lines: TOLD,
  },
  'names in pieces, in cards whose words are centred': {
    html: PEOPLE.map(
      (n) => `<div style="text-align:center;width:300px"><span><b>${n}</b> Smith</span><br>
        <span>${n}@x.org</span><br>${acts(n)}</div>`,
    ).join(''),
    lines: [
      ['click every Button in the Row containing "Di Smith"', 'open Di delete Di'],
      ['ensure no "Delete" Button in the Row containing "Di Smith" exists', /it holds for 1 of 1/],
      ['ensure no "Delete" Button in the Row containing "Di Jones" exists', ''],
    ],
  },
  'the letters a search marks, beside the buttons': {
    html: `<ul>${PEOPLE.map((n) => `<li><mark>${n[0]}</mark>${n.slice(1)} ${acts(n)}</li>`).join('')}</ul>`,
    lines: TOLD,
  },
  'a menu in the box of the rows, as tall as all of them': {
    html: `<div style="display:grid;grid-template-columns:120px 300px">
      <div style="grid-row:span 3">${MENU}</div>${PEOPLE.map((n) => `<div>${n} ${acts(n)}</div>`).join('')}</div>`,
    lines: TOLD,
  },
  'a list of words beside a list of rows': {
    html: `<div style="display:flex"><div>${PEOPLE.map((n) => `<div><span>${n}</span> <i>Paris</i></div>`).join('')}</div>
      <div>${['Desk', 'Lamp', 'Sofa'].map(row).join('')}</div></div>`,
    lines: [
      [DELETE, ''],
      ['ensure no Button in the Row containing "Di" is visible', ''],
      ['ensure any Text in the Row containing "Di" is "Paris"', ''],
    ],
  },
  'days with their events beside them': {
    html: [['Standup', 'Di sync'], ['Planning']]
      .map(
        (day, k) => `<div style="display:flex"><div style="width:80px">Day ${k}
          <button ${says('add')}>Add</button></div><div>${day
            .map((e) => `<div>${e} <button ${says(`join ${e}`)}>Join</button></div>`)
            .join('')}</div></div>`,
      )
      .join(''),
    lines: [
      ['click every Button in the Row containing "Di sync"', 'join Di sync'],
      ['ensure no "Add" Button in the Row containing "Di sync" exists', ''],
    ],
  },
  'a row asked for in other words, and what its texts are': {
    html: PEOPLE.map(
      (n) => `<div style="display:flex"><div style="width:90px">${n}</div>
        <div style="width:90px">${n === 'Cy' ? 'Blocked' : 'Active'}</div>${acts(n)}</div>`,
    ).join(''),
    lines: [
      ['ensure no Text in the Row containing "Di" is "Active"', /it holds for 1 of/],
      ['ensure none of the Texts in the Row containing "Di" equals "Active"', /it holds for 1 of/],
      ['ensure any Text in the Row containing "Di" is "Active"', ''],
      ['ensure no Text in the Row containing "Di" is "Blocked"', ''],
      ['ensure no "Delete" Button of the Row containing "Di" exists', /it holds for 1 of 1 Button/],
      ['ensure no "Delete" Button in the Row containing "Di Active" exists', /it holds for 1 of 1 Button/],
      ['ensure no "Delete" Button in the Row containing "Di Blocked" exists', ''],
      ['ensure no Row contains "Di"', /whether Row ~"Di" is there cannot be told/],
      ['ensure none of the Rows starts with "Di"', /cannot be told/],
      ['ensure no Row contains "Zed"', ''],
      ['if no Row contains "Di", click the "Delete" Button in the Row containing "Cy"', /cannot be told/],
      ['ensure no "Delete" Button in any Row containing "Di" exists', /cannot be told/],
      ['ensure no "Delete" Button in a Row not containing "Zed" exists', /is in such a Row cannot be told/],
      ['ensure no "Close" Button in a Row not containing "Zed" exists', ''],
      ['ensure no "Delete" Button in the Row below the Row containing "Di" exists', /cannot be told/],
      ['ensure no "Delete" Button below the Row containing "Zed" exists', ''],
    ],
  },
  'one row, and a table': {
    html: `${TABLE}<div>${row('Di')}</div>`,
    lines: [
      [DELETE, UNTOLD],
      ['ensure no "Close" Button in the Row containing "Di" exists', ''],
      ['click the "Delete" Button in the Row containing "Di"', /which row it is/],
    ],
  },
  'a card by itself, its buttons under the words': {
    html: `<div style="padding:9px"><h3>Di</h3><p>di@x.org</p>${acts('Di')}</div>`,
    lines: [[DELETE, UNTOLD]],
  },
  'a table that says the words too': {
    html: `<table><tr><td>Di signed in</td></tr><tr><td>Ada left</td></tr></table>
      <section aria-label="People">${LIST}</section>`,
    lines: [
      [DELETE, UNTOLD],
      [`in the "People" Section, ${DELETE}`, /it holds for 1 of 1 Button/],
      ['in the "People" Section, click the "Delete" Button in the Row containing "Di"', 'delete Di'],
      ['click the "Delete" Button in the Row containing "Di" in the "People" Section', 'delete Di'],
      ['ensure no "Log out" Button in the Row containing "Di" exists', ''],
    ],
  },
  'a row with markup and nothing in it to press, under a header': {
    html: `<div>${OUT}</div><table><tr><td>Ada</td><td>${acts('Ada')}</td></tr><tr><td>Di</td></tr></table>`,
    lines: [['ensure no Button in the Row containing "Di" is visible', '']],
  },
  'a row that is gone, with a message that says so': {
    html: `<p>Di was deleted</p>${row('Ada')}${row('Cy')}`,
    lines: [
      [DELETE, ''],
      ['ensure no Button in the Row containing "Di" is visible', ''],
    ],
  },
  'the buttons under the words, in two lists': {
    html: ['Active', 'Archived']
      .map(
        (list) =>
          `<section aria-label="${list}"><h2>${list}</h2>${['Ada', 'Di']
            .map(
              (n) => `<div><div>${n}</div><div>${n}@x.org</div>
              <div><button ${says(`${list} ${n}`)}>Open</button></div></div>`,
            )
            .join('')}</section>`,
      )
      .join(''),
    lines: [
      ['ensure no Button in the Row containing "Di" is visible', /Row ~"Di" could be any of 2 lines/],
      ['click the "Open" Button in the Row containing "Di" in the "Archived" Section', 'Archived Di'],
      ['in the "Archived" Section, click the "Open" Button in the Row containing "Di"', 'Archived Di'],
      [
        'in the "Active" Section, ensure no Button in the Row containing "Di" is visible',
        /it holds for 1 of 1/,
      ],
      ['click every "Open" Button in the Rows containing "Di"', 'Active Di Archived Di'],
    ],
  },
};

test('a row with no markup is the line of its list, on each page and in each kind of line', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const where of ['a page', 'a live session'])
    for (const [name, { html, lines }] of Object.entries(PAGES)) {
      const page = await browser.newPage();
      await page.setContent(html);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      await withScope('test', where, async () => {
        for (const [line, want] of lines) {
          const at = `${where}, ${name}: ${line}`;
          await page.evaluate(() => (document.title = ''));
          const run =
            where === 'a page'
              ? runSentence(page, line, { timeout: 300 })
              : runOnDriver(host, line, { timeout: 300 });
          const failed = await run.then(
            () => '',
            (e: Error & { possibleCause?: string }) => `${e.message} ${e.possibleCause}`,
          );
          const pressed = (await page.title()).trim();
          if (typeof want === 'string') assert.deepEqual([failed, pressed], ['', want], at);
          else {
            assert.match(failed, want, at);
            assert.equal(pressed, '', at);
          }
        }
      });
      await page.close();
    }
});

test('a thing kept out of such a row goes with it, and is nowhere once the row is gone', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const where of ['a page', 'a live session'])
    for (const thing of ['the 1st Button in the "Di" Row', 'the "Open" Button in the Row containing "Di"']) {
      const page = await browser.newPage();
      const draw = (names: string[]) =>
        page.setContent(`<main>${names.map(row).join('')}</main>`).then(() => undefined);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const run = (line: string) =>
        where === 'a page'
          ? runSentence(page, line, { timeout: 300 })
          : runOnDriver(host, line, { timeout: 300 });
      await draw(['Ada', 'Di', 'Cy']);
      await withScope('test', where, async () => {
        await run(`save ${thing} as "x"`);
        // Drawn anew in another order.
        await draw(['Di', 'Ada', 'Cy']);
        await run('click {{x}}');
        assert.equal((await page.title()).trim(), 'open Di', `${where}: ${thing}`);
        await draw(['Ada', 'Eve', 'Cy']);
        await assert.rejects(run('click {{x}}'), /\{\{x\}\} is/, `${where}: ${thing}`);
        assert.equal((await page.title()).trim(), '', `${where}: ${thing}`);
      });
      await page.close();
    }
});
