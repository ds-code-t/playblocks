// Rows a page draws with no markup for one: a line of its list is the Row, whatever else of the page says the
// same words. A header with a person's own name over a list of people, a menu beside it, buttons under the
// words, two lists. Every way a line asks of one, on a page and on a live session alike.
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
      ['ensure no Row containing "Di" exists', ''],
      ['click the 1st Button in the Row containing "Ada"', 'open Ada'],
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
