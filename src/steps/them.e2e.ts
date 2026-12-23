// What `them` is after a phrase on several things: all of them, whether a list names them, a set or a
// count, and whatever the phrase did (a check, an action, a wait). On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const NAMES = ['Ada', 'Bo', 'Cy'];
/** Boxes, fields and a table whose rows are drawn anew, with nothing that tells them but their words, after each press. */
const HTML = `<script>const log = [];</script>
${['Tea', 'Milk'].map((n) => `<label><input type="checkbox" onclick="log.push('${n}')">${n}</label>`).join('')}
<label>Name <input></label><label>City <input></label>
<button onclick="log.push('Drop'); this.remove()">Drop</button><button onclick="log.push('Quit'); this.remove()">Quit</button>
<button onclick="log.push('Stay')">Stay</button>
<table id="t"></table><script>
const draw = () => { t.innerHTML = ${JSON.stringify(NAMES)}.map((n) => '<tr><td>' + n + '</td><td><button onclick="act(\\'' + n + '\\')">Pick</button></td></tr>').join(''); };
function act(n) { log.push(n); setTimeout(draw, 30); }
draw();</script>`;

/** A line with what it presses, or how it fails and what it pressed until then. */
type Case = [line: string, pressed: string, failed?: RegExp];

const BOTH = 'the "Tea" Checkbox and the "Milk" Checkbox';
const CASES: Case[] = [
  // Each way of naming several, under each kind of phrase.
  [`ensure ${BOTH} are visible, then click them`, 'Tea, Milk'],
  [`ensure (${BOTH}) are visible, then click it`, 'Tea, Milk'],
  [`verify ${BOTH} are not checked, then click them`, 'Tea, Milk'],
  [`click ${BOTH}, then click them`, 'Tea, Milk, Tea, Milk'],
  [`hover over ${BOTH}, then click them`, 'Tea, Milk'],
  [`wait for ${BOTH}, then click them`, 'Tea, Milk'],
  ['click every "Pick" Button, then click them', 'Ada, Bo, Cy, Ada, Bo, Cy'],
  ['click 2 "Pick" Buttons, then click them', 'Ada, Bo, Ada, Bo'],
  ['click the "Pick" Button in the 3rd Row and the "Stay" Button, then click them', 'Cy, Stay, Cy, Stay'],
  ['click the "Stay" Button and every Checkbox, then click them', 'Stay, Tea, Milk, Stay, Tea, Milk'],
  ['click 2 "Pick" Buttons and the "Stay" Button, then click them', 'Ada, Bo, Stay, Ada, Bo, Stay'],
  ['click no "Nope" Button and the "Stay" Button, then click them', 'Stay, Stay'],
  ['drag every Row to the "Name" Textbox, then click the "Pick" Button in them containing "Bo"', 'Bo'],
  // Of a list joined by `or`, the one that was used.
  ['click the "Nope" Button or the "Stay" Button, then click it', 'Stay, Stay'],
  ['ensure the "Tea" Checkbox or the "Nope" Checkbox is visible, then click it', 'Tea'],
  // One named twice is one of them.
  ['ensure the "Tea" Checkbox and the 1st Checkbox are visible, then click them', 'Tea'],
  [
    'ensure the "Tea" Checkbox and the 1st Checkbox are visible, then ensure exactly 1 of them is visible',
    '',
  ],
  // What is said of them is asked of each.
  [`ensure ${BOTH} are visible, then ensure exactly 2 of them are visible`, ''],
  [`ensure ${BOTH} are visible, then ensure they are checked`, '', /not checked/],
  [
    'ensure the "Pick" Button in the 1st Row and the "Pick" Button in the 2nd Row are visible, then click them in the 1st Row',
    'Ada',
  ],
  ['enter "x" into the "Name" Textbox and the "City" Textbox, then ensure their count is 2', ''],
  ['enter "x" into every Textbox, then ensure they are "y"', '', /"x"/],
  // Those that are gone by then are none of them; where all are, nothing is pressed in their place.
  ['click the "Drop" Button and the "Stay" Button, then click them', 'Drop, Stay, Stay'],
  ['click the "Stay" Button and the "Drop" Button, then click them', 'Stay, Drop, Stay'],
  ['click the "Drop" Button and the "Quit" Button, then click them', 'Drop, Quit', /removed|nothing matches/],
];

for (const how of ['page', 'session'] as const)
  test(`after a phrase on several, them is all of them (${how})`, async (t) => {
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
    for (const [line, want, fails] of CASES) {
      await page.goto('about:blank');
      await page.setContent(HTML);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const failed = await withScope('test', 'them', async () =>
        (how === 'page'
          ? runSentence(page, line, { timeout: 1200 })
          : runOnDriver(host, line, { timeout: 1200 })
        ).then(
          () => undefined,
          (e) => (e as Error).message,
        ),
      );
      const pressed = ((await page.evaluate('log')) as string[]).join(', ');
      const asSaid = fails ? fails.test(failed ?? '') : failed === undefined;
      if (pressed !== want || !asSaid)
        wrong.push(`${line}\n    pressed "${pressed}", not "${want}": ${failed ?? 'it passed'}`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });
