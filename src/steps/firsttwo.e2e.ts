// A range names so many (`the first 2 Buttons`, `the 2nd to 4th Cells`), as a count does: a line waits until there
// are as many, and then does something with each, or fails saying how many there are; it never makes do with
// fewer. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const button = (name: string) => `<button onclick="log.push('${name}')">${name}</button>`;
/** One Pay, and a second one a moment after F2; one Section that says Error; rows of two cells and of one. */
const PAGE = `<script>const log = [];
  addEventListener('keydown', (e) => { if (e.key === 'F2') setTimeout(() => more.innerHTML = \`${button('Pay all')}\`, 300); });</script>
  <section aria-label="One"><h2>One</h2>${button('Go')}<p>Error 5</p></section>${button('Pay')}<span id="more"></span>
  <table><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table>`;

const PAY = 'the first 2 Buttons containing "Pay"';
const FEW = /1 found, and it needs 2/;
/** A line, what it pressed, and how it fails. */
const LINES: [line: string, pressed: string, fails?: RegExp][] = [
  // With one there no line passes, and none presses it.
  [`click ${PAY}`, '', FEW],
  ['double-click the last 2 Buttons containing "Pay"', '', FEW],
  [`hover over ${PAY}`, '', FEW],
  [`get ${PAY}`, '', FEW],
  [`save ${PAY} as "k"`, '', FEW],
  [`for ${PAY}, click it`, '', FEW],
  ['drag the first 3 Rows to the Table', '', /3 Row: 2 found, and it needs 3/],
  [`ensure ${PAY} are visible`, '', /it holds for 1 of 2 \(only 1 of 2 is there\)/],
  [`ensure ${PAY} exist`, '', /it holds for 1 of 2/],
  [`wait for ${PAY}`, '', /did not appear/],
  ['click every "Go" Button in the first 2 Sections', '', FEW],
  ['in the first 2 Sections, click the "Go" Button', '', FEW],
  ['ensure no Text containing "Error" in the first 2 Sections exists', '', FEW],
  ['click the 2nd to 5th Cells', '', /Cell 2 to 5: 2 found, and it needs 4/],
  ['ensure the first 2 Cells in the 2nd Row are visible', '', /only 1 of 2 is there/],
  ['click the first 2 Cells in every Row', '', FEW],
  ['get the first 3 numbers in "4 and 7"', '', /the first 3 number: 2 found, and it needs 3/],
  ['ensure the first 2 numbers in "4" are "4"', '', /only 1 of 2 is there/],
  // A condition on them is a no, and the next way of an `or` is taken.
  [`if ${PAY} are visible, click the "Pay" Button, else click the "Go" Button`, 'Go'],
  [`click ${PAY} or the "Go" Button`, 'Go'],
  // As many as it says, there or to come.
  [`press "F2", then click ${PAY}`, 'Pay, Pay all'],
  [`press "F2", then ensure ${PAY} are visible, then click them`, 'Pay, Pay all'],
  [`press "F2", then get ${PAY}, then click them`, 'Pay, Pay all'],
  [`press "F2", then for ${PAY}, click it`, 'Pay, Pay all'],
  ['click the last 2 Buttons', 'Go, Pay'],
  ['ensure the first 3 Cells are visible', ''],
  ['ensure the first 2 Cells in the 1st Row are visible', ''],
  // A range counted from both ends holds as many as there are.
  ['ensure the 2nd to last Cells are visible', ''],
];

for (const how of ['page', 'session'] as const)
  test(`the first 2 are two (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const wrong: string[] = [];
    for (const [line, want, fails] of LINES) {
      await page.goto('about:blank');
      await page.setContent(PAGE);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const timeout = fails ? 300 : 2000;
      const failed = await withScope('test', 'ranges', async () =>
        (how === 'page' ? runSentence(page, line, { timeout }) : runOnDriver(host, line, { timeout })).then(
          () => undefined,
          (e: Error) => e.message,
        ),
      );
      const pressed = ((await page.evaluate('log')) as string[]).join(', ');
      const asSaid = fails ? fails.test(failed ?? '') : failed === undefined;
      if (pressed !== want || !asSaid)
        wrong.push(`${line}\n    pressed "${pressed}", not "${want}": ${failed ?? 'it passed'}`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });
