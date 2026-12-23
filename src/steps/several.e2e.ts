// A phrase on several things takes each as it says itself: as many as it says, none where it says none, in
// turn, on the page as the one before left it; and of things joined by `or` the first there is. On a page and
// on a live session alike.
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
const PAGE = `${button('A1', 'A')}${button('A2', 'A')}${button('B', 'B')}${button('C', 'C', 'late.hidden = false')}
<span id="late" hidden>${button('D', 'D')}</span><p id="told"></p>`;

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
      await page.setContent(PAGE);
      const failed = await withScope('test', 'several', () =>
        how === 'page'
          ? runSentence(page, line, { timeout: 700 })
          : runOnDriver(driverHost(driver, process.cwd(), page), line, { timeout: 700 }),
      ).then(
        () => undefined,
        (e: PbError) => e.message,
      );
      if (why) assert.match(failed ?? 'it passed', why, line);
      else assert.equal(failed, undefined, line);
      assert.equal((await page.locator('#told').textContent())!.trim(), pressed, line);
    }
  });
