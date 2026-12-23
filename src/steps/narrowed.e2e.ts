// What a line says after `it`, after a group in parentheses and after `of` narrows them: the step acts on
// those that are as said and on no other, and where none is, it says so and presses nothing. On a page
// and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runInScope, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import type { PbError } from '../registry/index.ts';
import { resolve } from '../template/index.ts';
import { namesHere } from './named.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const row = (name: string, state: string) =>
  `<tr><td>${name}</td><td>${state}</td><td>${['Pick', 'More'].map((b) => `<button onclick="log.push('${b} ${name}')">${b}</button>`).join('')}</td></tr>`;
const HTML = `<script>const log = [];</script>
<section aria-label="Tips" id="tips"><button onclick="tips.remove()">Close</button><button>Tip</button></section>
<div id="main"><section aria-label="Billing"><h3>Billing</h3><button onclick="log.push('Next')">Next</button></section></div>
<table aria-label="Orders">${row('Ada', 'Open')}${row('Bo', 'Shut')}${row('Cy', 'Open')}${row('Di', 'Shut')}</table>
<section aria-label="Notes"><label>Name <input></label><label>City <input></label></section>`;

const REMOVED = /"Tips", where it is looked for, was removed/;
const PICK = 'click the "Pick" Button in the 2nd Row';
/** What holds it: a thing that contains it, one with it, and none that does. */
const HOLDS: Case[] = [
  [[`${PICK}, then ensure the 2nd Row contains it`], 'Pick Bo'],
  [[`${PICK}, then ensure the 3rd Row does not contain it`], 'Pick Bo'],
  [[`${PICK}, then ensure the 2nd Row does not contain it`], /holds for 0 of 1/, 'Pick Bo'],
  [[`${PICK}, then ensure the 3rd Row contains it`], /holds for 0 of 1/, 'Pick Bo'],
  [[`${PICK}, then ensure no Row contains it`], /holds for 1 of 4/, 'Pick Bo'],
  [[`${PICK}, then click the "More" Button in the Row containing it`], 'Pick Bo, More Bo'],
  [[`${PICK}, then click the "More" Button in the Row with it`], 'Pick Bo, More Bo'],
  [[`${PICK}, then if the 2nd Row contains it, click the "Pick" Button in the 3rd Row`], 'Pick Bo, Pick Cy'],
  [
    [`${PICK}, then in every Row that does not contain it, click the "More" Button`],
    'Pick Bo, More Ada, More Cy, More Di',
  ],
  [['ensure the 2nd Row does not contain it'], /nothing to refer to/, ''],
];
/** A place said after a thing that is inside another: one inside that too, or one that holds both. */
const PLACED: Case[] = [
  [['click the "Pick" Button in the 1st Row with exactly 3 Cells in the "Orders" Table'], 'Pick Ada'],
  [['ensure every Row with exactly 3 Cells in the "Orders" Table is visible'], ''],
  [['ensure the 2nd Row with a "Pick" Button in the "Orders" Table is visible'], ''],
  [['ensure no Row with a "Pick" Button in the "Notes" Section exists'], ''],
  // A Section labelled as its heading is one, whatever box it stands in.
  [['in the "Billing" Section, click the "Next" Button'], 'Next'],
  [['ensure no Row with a "Pick" Button in the 1st Cell exists'], ''],
  [['ensure the 1st Row with a "Pick" Button in the 3rd Cell is visible'], ''],
];
/** Every one in a place that is gone: it says so. */
const GONE: Case[] = [
  [['in the "Tips" Section, click the "Close" Button, then click every "Tip" Button'], REMOVED, ''],
  [
    ['in the "Tips" Section, click the "Close" Button, then ensure every "Tip" Button is visible'],
    REMOVED,
    '',
  ],
  [
    [
      'in the "Tips" Section, click the "Close" Button, then ensure every Button with exactly 9 Cells is visible',
    ],
    REMOVED,
    '',
  ],
];

/** Lines, one after the other, with what they press or what the names they save hold; or how the last one fails, pressing nothing more. */
type Case = [lines: string[], pressed: string | RegExp, before?: string];

const PICKS = 'ensure every "Pick" Button is visible';
const IT: Case[] = [
  // It is the button of the 2nd row, whatever is asked of it.
  [['click the "Pick" Button in the 2nd Row, then click it in the 2nd Row'], 'Pick Bo, Pick Bo'],
  [['click the "Pick" Button in the 2nd Row, then click it in the 3rd Row'], /nothing was found/, 'Pick Bo'],
  [
    ['click the "Pick" Button in the 2nd Row, then click it containing "More"'],
    /nothing was found/,
    'Pick Bo',
  ],
  [
    ['click the "Pick" Button in the 2nd Row, then click it that is disabled'],
    /nothing was found/,
    'Pick Bo',
  ],
  // Of several, those that are so.
  [[`${PICKS}, then click them in the 2nd Row`], 'Pick Bo'],
  [
    [`${PICKS}, then click them in the Row containing "Cy" or in the Row containing "Ada"`],
    'Pick Ada, Pick Cy',
  ],
  [[`${PICKS}, then click them below the Row containing "Bo"`], 'Pick Cy, Pick Di'],
  [[`${PICKS}, then click them not in the 1st Row`], 'Pick Bo, Pick Cy, Pick Di'],
  [[`${PICKS}, then click them whose name is "More"`], /nothing was found/, ''],
  [[`${PICKS}, then click all of them`], 'Pick Ada, Pick Bo, Pick Cy, Pick Di'],
  [[`${PICKS}, then click 2 of them`], 'Pick Ada, Pick Bo'],
  [[`${PICKS}, then click 1 of them below the 2nd Row`], 'Pick Cy'],
  [[`${PICKS}, then click 3 of them below the 2nd Row`], /2 found, and it needs 3/, ''],
  // As a place, in front of a line, inside a description and in a loop.
  [['ensure every Row is visible, then click the "Pick" Button in them containing "Bo"'], 'Pick Bo'],
  [
    ['ensure every Row is visible, then in them containing "Open", click every "Pick" Button'],
    'Pick Ada, Pick Cy',
  ],
  [
    ['ensure every Row is visible, then for every "Pick" Button in them containing "Shut": click it'],
    'Pick Bo, Pick Di',
  ],
  // A field typed into, and one that is ruled out.
  [
    [
      'enter "x" into the "Name" Textbox, then enter "y" into it whose label is "Name"',
      'ensure the "Name" Textbox value contains "y"',
    ],
    '',
  ],
  [
    ['enter "x" into the "Name" Textbox, then enter "y" into it whose label is "City"'],
    /nothing was found/,
    '',
  ],
  // Checks.
  [[`${PICKS}, then ensure them in the 2nd Row are visible`], ''],
  [['ensure the 2nd Row is visible, then ensure it containing "Bo" is visible'], ''],
  [['ensure the 2nd Row is visible, then ensure it containing "Ada" is visible'], /holds for 0/],
  [['ensure the 2nd Row is visible, then ensure it containing "Ada" is not visible'], ''],
  [['ensure the 2nd Row is visible, then ensure it containing "Ada" does not exist'], ''],
  [['ensure the 2nd Row is visible, then ensure it containing "Bo" does not exist'], /Bo/],
  [['ensure the 2nd Row is visible, then ensure it containing "Bo"'], ''],
  [['ensure the 2nd Row is visible, then ensure it containing "Ada"'], /holds for 0 of 1/],
  [['ensure every Row is visible, then ensure none of them containing "Zed" are visible'], ''],
  [['ensure every Row is visible, then ensure none of them containing "Bo" are visible'], /holds for 1 of 1/],
  [
    ['ensure the 2nd Row is visible, then if it containing "Ada" is visible, click the 1st "Pick" Button'],
    '',
  ],
];

const GROUP: Case[] = [
  // Found first, then asked: the 2nd Row, which holds no "Ada"; the 2nd of those with "Open" is another.
  [['click the "Pick" Button in (the 2nd Row) containing "Bo"'], 'Pick Bo'],
  [['click the "Pick" Button in (the 2nd Row) containing "Open"'], /nothing|not found|no /i, ''],
  [['click the "Pick" Button in the 2nd Row containing "Open"'], 'Pick Cy'],
  [['in (the 2nd Row) containing "Bo", click the "Pick" Button'], 'Pick Bo'],
  [['in (the 2nd Row) containing "Ada", click the "Pick" Button'], /nothing was found/, ''],
  // The place gets the name, of a group and of whatever only the evaluator finds.
  [
    ['in (the 2nd Row) containing "Bo" as "r", click the "Pick" Button', 'click the "More" Button in {{r}}'],
    'Pick Bo, More Bo',
  ],
  [
    [
      'in the Row whose name contains "Cy" as "r", click the "Pick" Button',
      'click the "More" Button in {{r}}',
    ],
    'Pick Cy, More Cy',
  ],
  [
    [
      'ensure every Row is visible, then in them containing "Di" as "r": click the "Pick" Button',
      'click the "More" Button in {{r}}',
    ],
    'Pick Di, More Di',
  ],
  [['click (the 1st "Pick" Button) in the 1st Row'], 'Pick Ada'],
  [['click (the 1st "Pick" Button) in the 2nd Row'], /nothing was found/, ''],
  [['click (the 1st "Pick" Button and the 2nd "Pick" Button) in the 2nd Row'], 'Pick Bo'],
  [['click (the 3rd "Pick" Button or the 2nd "Pick" Button) below the 1st Row'], 'Pick Cy'],
  [['click (every "Pick" Button) in the 2nd Row'], 'Pick Bo'],
  [['click all of (the "Pick" Buttons) below the 2nd Row'], 'Pick Cy, Pick Di'],
  [['click 2 of (the last 3 "Pick" Buttons) not in the 3rd Row'], 'Pick Bo, Pick Di'],
  [['click (the "Pick" Button) in the 2nd Row'], /4 elements match/, ''],
  [
    [
      'ensure (the 2nd Row) containing "Bo" is visible, then ensure (the 2nd Row) containing "Ada" is not visible',
    ],
    '',
  ],
  [['ensure (the 2nd Row or the 3rd Row) containing "Cy" is visible'], ''],
  [['ensure (the 2nd Row and the 3rd Row) containing "Ada" are visible'], /holds for 0/],
  // None of several is as said: none of them is there.
  [['ensure (the 2nd Row or the 3rd Row) containing "Zed" is not visible'], ''],
  [['ensure (the 2nd Row and the 3rd Row) containing "Zed" are not visible'], ''],
  [['ensure (the 2nd Row or the 3rd Row) containing "Cy" is not visible'], /holds for 0 of 1/],
  [['ensure (the 2nd Row and the 3rd Row) containing "Zed" do not contain "Open"'], /holds for 0 of 0/],
];

const OF: Case[] = [
  [['click the "Pick" Button in any of the Rows containing "Bo"'], 'Pick Bo'],
  [['click all of the "Pick" Buttons below the 2nd Row'], 'Pick Cy, Pick Di'],
  [['click 1 of the "Pick" Buttons in the 3rd Row'], 'Pick Cy'],
  [['click 2 of the "Pick" Buttons in the 3rd Row'], /1 found, and it needs 2/, ''],
  [['for all of the Rows containing "Open", click the "Pick" Button in it'], 'Pick Ada, Pick Cy'],
  [['ensure all of the Rows containing "Open" contain "Open"'], ''],
  [['ensure none of the Rows containing "Bo" contain "Open"'], ''],
  [['ensure none of the Rows containing "Cy" contain "Open"'], /Open/],
  [['ensure exactly 2 of the Rows containing "Shut" are visible'], ''],
];

/** The page as it stood is asked the same; only a test's page keeps how it was. */
const PAST: Case[] = [
  [['ensure the 2nd Row is visible, then ensure it containing "Bo" was visible'], ''],
  [['ensure the 2nd Row is visible, then ensure it containing "Ada" was visible'], /Ada/],
  [['ensure the 2nd Row is visible, then ensure it containing "Ada" was not visible'], ''],
  [
    [
      'ensure (the 2nd Row) containing "Bo" was visible, then ensure (the 2nd Row) containing "Ada" was not visible',
    ],
    '',
  ],
  [['ensure (the 2nd Row) containing "Ada" was visible'], /Ada/],
  [['ensure all of the Rows containing "Open" were visible'], ''],
  [[`${PICKS}, then ensure them in the 2nd Row were visible`], ''],
  [[`${PICKS}, then ensure none of them in the 2nd Row were visible`], /2nd Row/],
];
const NO_PAST = /looks back in a browser's timeline/;

for (const how of ['page', 'session'] as const)
  test(`what is said after it, a group and of narrows them (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const wrong: string[] = [];
    const on = async <T>(lines: string[], then?: () => T): Promise<{ failed?: string; got?: T }> => {
      await page.goto('about:blank');
      await page.setContent(HTML);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      return withScope('test', 'narrowed', async () => {
        for (const line of lines)
          try {
            await (how === 'page'
              ? runSentence(page, line, { timeout: 900 })
              : runOnDriver(host, line, { timeout: 900 }));
          } catch (e) {
            return { failed: `${(e as Error).message}\n${(e as PbError).possibleCause ?? ''}` };
          }
        return { got: then?.() };
      });
    };
    const past = how === 'page' ? PAST : PAST.map(([lines]): Case => [lines, NO_PAST, '']);
    for (const [lines, want, before = ''] of [
      ...IT,
      ...HOLDS,
      ...PLACED,
      ...GONE,
      ...GROUP,
      ...OF,
      ...past,
    ]) {
      const { failed } = await on(lines);
      const pressed = ((await page.evaluate('log')) as string[]).join(', ');
      const said = lines.at(-1);
      if (typeof want === 'string') {
        if (failed !== undefined || pressed !== want)
          wrong.push(`${said}\n    pressed "${pressed}", not "${want}"${failed ? `: ${failed}` : ''}`);
      } else if (!want.test(failed ?? 'it passed') || pressed !== before)
        wrong.push(`${said}\n    pressed "${pressed}", not "${before}": ${failed ?? 'it passed'}`);
    }
    // What is saved is what is as said: one, or a list where several are.
    const words = (name: string) => () => {
      // As the lines after it read the name.
      const texts = runInScope(namesHere(), () => resolve(`{{$all(${name}).text}}`)) as string | string[];
      return [texts]
        .flat()
        .map((x) => /\w+/.exec(x)?.[0])
        .join(', ');
    };
    const saves: [lines: string[], name: string, want: string][] = [
      [['ensure every Row is visible, then save them containing "Bo" as "r"'], 'r', 'Bo'],
      [['ensure every Row is visible, then save them containing "Open" as "r"'], 'r', 'Ada, Cy'],
      [['save (the 2nd Row) containing "Bo" as "r"'], 'r', 'Bo'],
      [['save all of the Rows containing "Shut" as "r"'], 'r', 'Bo, Di'],
      [['save all of the Rows as "r"'], 'r', 'Ada, Bo, Cy, Di'],
      [['click 1 of the Rows containing "Shut" as "r"'], 'r', 'Bo'],
      [
        ['ensure every Row is visible, then click the "Pick" Button in them containing "Cy" as "r"'],
        'r',
        'Cy',
      ],
      [['ensure every Row is visible, then ensure them containing "Cy" are visible as "r"'], 'r', 'Cy'],
    ];
    for (const [lines, name, want] of saves) {
      const { failed, got } = await on(lines, words(name));
      if (got !== want)
        wrong.push(`${lines.at(-1)}\n    kept "${got}", not "${want}"${failed ? `: ${failed}` : ''}`);
    }
    const none = await on(['save (the 2nd Row) containing "Ada" as "r"']);
    if (!/nothing was found/.test(none.failed ?? ''))
      wrong.push(`save of what is not there: ${none.failed ?? 'it passed'}`);
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });
