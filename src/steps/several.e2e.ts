// A phrase on several things takes each as it says itself: as many as it says, none where it says none, in
// turn, on the page as the one before left it; and of things joined by `or` the first there is. As many as it
// says are waited for, as one thing is, and a plural alone is refused, whatever stands beside it. On a page
// and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const button = (says: string, name: string, more = '') =>
  `<button onclick="told.textContent += '${says} '; ${more}">${name}</button>`;
/** Two buttons and two fields that come a moment after the page, and two that come a moment after a press. */
const PAGE = `${button('A1', 'A')}${button('A2', 'A')}${button('B', 'B')}${button('C', 'C', 'late.hidden = false')}
<span id="late" hidden>${button('D', 'D')}</span><p id="told"></p>
${button('G', 'G', 'setTimeout(() => (called.hidden = false), 300)')}<span id="called" hidden>${button('H1', 'H')}${button('H2', 'H')}</span>
<span id="soon" hidden>${button('E1', 'E')}${button('E2', 'E')}<label>T <input></label><label>T <input></label></span>
<script>setTimeout(() => (soon.hidden = false), 400);</script>`;

/** Lines with what they press, or how they fail and what was pressed by then. */
const LINES: [string, string, RegExp?][] = [
  ['click no "A" Button and the "B" Button', 'B'],
  ['click the "B" Button and no "A" Button', 'B'],
  ['click no "A" Button and no "B" Button', ''],
  ['click 2 "A" Buttons and the "B" Button', 'A1 A2 B'],
  ['click (exactly 2 "A" Buttons and the "B" Button)', 'A1 A2 B'],
  ['click 1 "C" Button and the "D" Button', 'C D'],
  ['click the "B" Button and no "A" Button, then click it', 'B B'],
  ['click no "A" Button or the "B" Button', 'B'],
  ['click 3 "A" Buttons or the "B" Button', 'B'],
  ['click 2 "A" Buttons or the "B" Button', 'A1 A2'],
  ['click the 1st "A" Button whose name loosely equals "a" or the "B" Button', 'A1'],
  ['click 3 "A" Buttons and the "B" Button', '', /2 found, and it needs 3/],
  ['click 2 "A" Buttons and the "X" Button', 'A1 A2', /no Button "X" was found/],
  // What is not there yet, or not all of it.
  ['click 2 "E" Buttons', 'E1 E2'],
  ['click (exactly 2 "E" Buttons and the "B" Button)', 'E1 E2 B'],
  ['click no "B" Button and every "E" Button', 'E1 E2'],
  ['click the 1st "G" Button and 2 "H" Buttons', 'G H1 H2'],
  ['set 2 "T" Textboxes to "x", then click the "B" Button', 'B'],
  ['get 2 "E" Buttons, then click them', 'E1 E2'],
  ['for 2 "E" Buttons, click it', 'E1 E2'],
  ['click 3 "E" Buttons', '', /^3 Button "E": 2 found, and it needs 3/],
  // A plural alone says neither how many nor each of them.
  ['click the "A" Buttons', '', /^2 elements match Button "A"/],
  ['click (the "A" Buttons and exactly 1 "B" Button)', '', /^2 elements match Button "A"/],
  ['click (no "X" Button and the "A" Buttons)', '', /^2 elements match Button "A"/],
  ['click (the "A" Buttons or exactly 1 "B" Button)', '', /^2 elements match Button "A"/],
  ['click the "A" Buttons whose name loosely equals "a"', '', /^2 elements match Button "A"/],
  ['click the "B" Buttons', '', /^"Button" means more than one; 1 found: Button "B"/],
  ['click (no "X" Button and the "B" Buttons)', '', /^"Button" means more than one; 1 found: Button "B"/],
];

for (const how of ['page', 'session'] as const)
  test(`a phrase on several things takes each as it says itself (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const driver = new BrowserDriver(page);
    for (const [line, pressed, why] of LINES) {
      await page.goto('about:blank');
      await page.setContent(PAGE);
      const failed = await withScope('test', 'several', () =>
        how === 'page'
          ? runSentence(page, line, { timeout: 1200 })
          : runOnDriver(driverHost(driver, process.cwd(), page), line, { timeout: 1200 }),
      ).then(
        () => undefined,
        (e: PbError) => e.message,
      );
      if (why) assert.match(failed ?? 'it passed', why, line);
      else assert.equal(failed, undefined, line);
      assert.equal((await page.locator('#told').textContent())!.trim(), pressed, line);
    }
  });
