// Where a line looks: in the place it gives, in front of the line or after its thing, and where it
// gives none in the page's Main Area. What a place is told by (`in the 2nd Row`) is counted where the
// line looks. An element is named so that the step finds that very one. On a page and on a live
// session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import type { PbError } from '../registry/index.ts';
import { RECIPES, Snapshot } from '../snapshot/index.ts';
import { nameElement } from './naming.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const button = (id: string, name: string) =>
  `<button id="${id}" onclick="told.textContent = id">${name}</button>`;
const table = (id: string) =>
  `<table>${[1, 2].map((i) => `<tr><td>${id}${i}</td><td>${button(id + i, 'Delete')}</td></tr>`).join('')}</table>`;
const PAGE = `${table('o')}<section aria-label="Order">${button('go', 'Go')}</section>${button('publish', 'Publish')}
<main>${table('a')}${table('b')}<section aria-label="Order">${button('ok', 'Go')}</section></main>
<div role="dialog" aria-label="Note" style="position:fixed;top:400px;background:white">${table('d')}</div><p id="told"></p>`;

/** Lines with the button each presses, or how it fails. */
const IN_MAIN: [string, string | RegExp][] = [
  ['in the 2nd Row, click the "Delete" Button', 'a2'],
  ['in the 2nd Row as "r", click the "Delete" Button', 'a2'],
  ['in the 2nd Table, in the 2nd Row, click the "Delete" Button', 'b2'],
  ['in the "Order" Section, click the "Go" Button', 'ok'],
  ['click the "Delete" Button in the 2nd Row', 'a2'],
  ['click the 1st "Delete" Button below the 1st Row', 'a2'],
  ['in the 2nd Row, ensure the 1st Cell is "a2", then ensure the 1st Cell in the 3rd Row is "b1"', /a2|b1/],
  ['click the "Publish" Button', /outside the Main Area/],
  ['ensure the "Publish" Button is visible', /outside the Main Area/],
  // A dialog is looked for anywhere, and the whole page is a place too.
  ['click the "Delete" Button in the 2nd Row in the "Note" Dialog', 'd2'],
  ['in the "Note" Dialog, click the "Delete" Button in the 2nd Row', 'd2'],
  ['click the "Publish" Button in the Default Context', 'publish'],
  ['click the 1st "Delete" Button in the 2nd Row in the Default Context', 'o2'],
  // A value is read off the thing a step on it would find.
  ['ensure the 1st Cell text equals "a1"', ''],
  ['ensure the 1st Cell text in the Default Context equals "o1"', ''],
  ['ensure the 1st Cell text in the 2nd Row in the Default Context equals "o2"', ''],
  ['ensure the 1st Cell text in the 2nd Row in the "Note" Dialog equals "d2"', ''],
  ['in the 2nd Row, ensure the 1st Cell text in the Default Context equals "o1"', ''],
  [
    `ensure the "Publish" Button in the Default Context is any of (the "Go" Button and the "Publish" Button in the Default Context)`,
    '',
  ],
];
const IN_ANY: [string, string | RegExp][] = [
  ['in the 2nd Table, click the "Delete" Button in the 2nd Row', 'a2'],
  ['in the 3rd Table, click every "Delete" Button below the 1st Row', 'b2'],
  // What stands nowhere in the place is looked for on the whole page.
  ['in the 2nd Table, click the 1st "Delete" Button below the "Publish" Button', 'a1'],
];

for (const how of ['page', 'session'] as const)
  test(`a line looks in its place, or in the Main Area, and counts there (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      unregisterCategory('Main Area');
      await browser.close();
    });
    const page = await browser.newPage();
    const driver = new BrowserDriver(page);
    const told = () => page.locator('#told').textContent();
    const runs = (line: string) =>
      withScope('test', 'looks', () =>
        how === 'page'
          ? runSentence(page, line, { timeout: 700 })
          : runOnDriver(driverHost(driver, process.cwd(), page), line, { timeout: 700 }),
      );
    const all = async (lines: [string, string | RegExp][]) => {
      for (const [line, want] of lines) {
        await page.setContent(PAGE);
        if (typeof want !== 'string') {
          const e = await runs(line).then(
            () => assert.fail(`it passed: ${line}`),
            (x: PbError) => x,
          );
          assert.match(`${e.message}; ${e.possibleCause}`, want, line);
          continue;
        }
        await runs(line);
        assert.equal(await told(), want, line);
      }
    };
    await all(IN_ANY);
    registerCategory('Main Area', { roles: [], css: 'main' });
    await all(IN_MAIN);
    // Each button by the name the naming engine gives it: the step presses that one.
    await page.setContent(PAGE);
    const snap = new Snapshot(await driver.snapshot(RECIPES.agent));
    for (const id of ['o1', 'go', 'publish', 'a1', 'b2', 'ok', 'd2']) {
      const { thing } = nameElement(snap, snap.byEl.get(snap.doc.querySelector(`#${id}`)!)!);
      assert.ok(thing, `${id} has no name`);
      await runs(`click ${thing}`);
      assert.equal(await told(), id, thing);
    }
  });
