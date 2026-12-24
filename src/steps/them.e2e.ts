// What `them` is after a phrase on several things: all of them, whether a list names them, a set or a
// count, and whatever the phrase did (a check, an action, a wait, a verb of the project's own). And what a
// phrase on `them` does where some are gone or out of sight, or the page draws them anew, for a moment or
// after each press. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { useGrammar } from './core.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const NAMES = ['Ada', 'Bo', 'Cy'];
/** A button that says its name when it is pressed, and then does more. */
const button = (name: string, more = '') => `<button onclick="log.push('${name}'); ${more}">${name}</button>`;
/**
 * Boxes, fields, buttons that go, hide or come back, and a table whose rows are drawn anew, with nothing that
 * tells them but their words, after each press.
 */
const HTML = `<script>const log = [];</script>
${['Tea', 'Milk'].map((n) => `<label><input type="checkbox" onclick="log.push('${n}')">${n}</label>`).join('')}
<label>Name <input></label><label>City <input></label>
${button('Drop', 'this.remove()')}${button('Quit', 'this.remove()')}
${button('Hide', "this.style.display = 'none'")}
${button('Back', "this.style.display = 'none'; setTimeout(() => { this.style.display = ''; }, 400)")}
${button('Rid', "document.getElementById('kin').remove()")}<span id="kin">${button('Kin')}</span>
${button('Fuse', "setTimeout(() => document.getElementById('kin').remove(), 800)")}
${button('Stay')}${button('Keep')}<button disabled>Off</button>
<table id="t"></table><script>
const draw = () => { t.innerHTML = ${JSON.stringify(NAMES)}.map((n) => '<tr><td>' + n + '</td><td><button onclick="act(\\'' + n + '\\')">Pick</button></td></tr>').join(''); };
function act(n) { log.push(n); setTimeout(draw, 30); }
draw();</script>`;

/**
 * Three rows drawn anew by a key (F9: the table is empty for a while) or by each press on `Pick`, one of them
 * hidden (F2), away for a while (F4) or taken off (F6) by a key, a press on `Oust` that takes the next row off, and
 * a box they are dragged to, which a key draws anew with them (F8). No word of theirs is selected on the way, as
 * pages that drag by hand have it.
 */
const MOVES = `<style>table { user-select: none; } td, section { border: 1px solid; } section { width: 300px; height: 120px; }</style>
<script>const log = [];</script><table id="t"></table><section aria-label="Bin"><h2>Bin</h2></section><script>
let names = ${JSON.stringify([...NAMES, 'Di'])}, held;
const cell = (n, does) => '<td><button onclick="' + does + '(\\'' + n + '\\', this)">' + (does === 'pick' ? 'Pick' : 'Oust') + '</button></td>';
const draw = () => { t.innerHTML = names.map((n) => '<tr><td>' + n + '</td>' + cell(n, 'pick') + cell(n, 'oust') + '</tr>').join(''); };
const anew = (ms) => { t.innerHTML = ''; setTimeout(draw, ms); };
function pick(n) { log.push(n); }
function oust(n) { log.push(n); if (n === 'Ada') names = names.filter((x) => x !== 'Bo'); anew(150); }
const rowOf = (e) => e.target.closest?.('tr')?.cells[0].textContent;
addEventListener('mousedown', (e) => { held = rowOf(e); });
addEventListener('mouseup', (e) => { if (held && e.target.closest('section')) log.push(held); held = undefined; });
addEventListener('keydown', ({ key }) => {
  const bo = t.rows[1];
  if (key === 'F2') bo.style.display = 'none';
  if (key === 'F4') { bo.style.display = 'none'; setTimeout(() => { bo.style.display = ''; }, 400); }
  if (key === 'F6') bo.remove();
  if (key === 'F9' || key === 'F8') anew(400);
  const bin = document.querySelector('section');
  if (key === 'F8') setTimeout(() => { bin.outerHTML = String(bin.outerHTML); }, 200);
});
draw();</script>`;

/** A line with what it presses, or how it fails and what it pressed until then. */
type Case = [line: string, pressed: string, failed?: RegExp];

const BOTH = 'the "Tea" Checkbox and the "Milk" Checkbox';
const KS = 'the "Keep" Button and the "Stay" Button';
const DROP = 'click the "Drop" Button and the "Stay" Button';
const BACK = 'click the "Back" Button and the "Stay" Button';
const FUSE =
  'click the "Fuse" Button, then ensure the "Stay" Button and the "Kin" Button are visible and enabled, then wait for 1 second';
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
  // Of `it` too, whatever is said: a claim with two parts, a word that compares, which one it is.
  [
    `click the "Tea" Checkbox, then ensure ${BOTH} are visible, then ensure they are checked and visible`,
    'Tea',
    /1 of 2/,
  ],
  [`ensure ${KS} are visible, then ensure they start with "K"`, '', /1 of 2/],
  [`ensure ${KS} are visible, then ensure they are the "Stay" Button`, '', /1 of 2/],
  [`ensure ${KS} are visible, then if it starts with "K", click the "Kin" Button`, ''],
  // A verb of the project's own does its way on each alone, and after it `them` is all of them.
  ['poke every "Pick" Button, then click them', 'Ada, Bo, Cy, Ada, Bo, Cy'],
  ['poke every Checkbox', 'Tea, Milk'],
  [`ensure ${BOTH} are visible, then poke them, then click them`, 'Tea, Milk, Tea, Milk'],
  // A wait for each of a set, by itself, in a list and beside others found in looks of their own.
  ['wait for every "Pick" Button, then click them', 'Ada, Bo, Cy'],
  ['wait for the "Stay" Button and every Checkbox, then click them', 'Stay, Tea, Milk'],
  ['wait for the "Nope" Button or every Checkbox, then click them', 'Tea, Milk'],
  [
    'wait for 3 "Pick" Buttons and the "Stay" Button and the "Pick" Button in the Row containing "Bo", then click them',
    'Ada, Bo, Cy, Stay',
  ],
  // Named anywhere in a list, it is what the phrase in front was on.
  [
    `click ${KS}, then click the "Kin" Button and them, then click them`,
    'Keep, Stay, Kin, Keep, Stay, Kin, Keep, Stay',
  ],
  ['click the "Stay" Button, then click the "Keep" Button and it', 'Stay, Keep, Stay'],
  [
    'click the "Stay" Button, then click the "Keep" Button and no "Nope" Button, then click it',
    'Stay, Keep, Keep',
  ],
  ['drag the 1st Row and the 2nd Row to the "Name" Textbox, then ensure exactly 2 of them are visible', ''],
  // One that is gone or hidden answers a check as it would alone; one that comes back is waited for.
  [`${DROP}, then ensure they are visible`, 'Drop, Stay', /1 of them is gone or out of sight/],
  [`${DROP}, then ensure they are enabled`, 'Drop, Stay', /1 of them is gone or out of sight/],
  [`${DROP}, then ensure they are enabled and visible`, 'Drop, Stay', /1 of them is gone or out of sight/],
  [
    `${DROP}, then if they are visible, click the "Kin" Button, else click the "Keep" Button`,
    'Drop, Stay, Keep',
  ],
  [`${DROP}, then wait for them`, 'Drop, Stay', /did not appear/],
  [
    'click the "Hide" Button and the "Stay" Button, then ensure they are visible',
    'Hide, Stay',
    /1 of them is gone/,
  ],
  ['click the "Drop" Button and the "Quit" Button, then ensure they are not visible', 'Drop, Quit'],
  ['click the "Drop" Button and the "Quit" Button, then ensure none of them is visible', 'Drop, Quit'],
  ['click the "Drop" Button, then ensure it is visible and enabled', 'Drop', /it was removed/],
  [`${BACK}, then ensure they are visible`, 'Back, Stay'],
  [`${BACK}, then ensure they are visible and enabled`, 'Back, Stay'],
  [`${BACK}, then wait for them, then click them`, 'Back, Stay, Back, Stay'],
  // One that a check found, and that went by itself since.
  [`${FUSE}, then ensure they are visible`, 'Fuse', /1 of them is gone or out of sight/],
  [`${FUSE}, then click them`, 'Fuse, Stay'],
  // What acts leaves out those that are gone, at its start or by a turn of its own; where all are, nothing is
  // pressed in their place. After it, `them` is those it was on.
  [`${DROP}, then click them`, 'Drop, Stay, Stay'],
  ['click the "Stay" Button and the "Drop" Button, then click them', 'Stay, Drop, Stay'],
  [`${DROP}, then click them, then ensure they are visible`, 'Drop, Stay, Stay'],
  [
    'ensure the "Rid" Button and the "Kin" Button and the "Stay" Button are visible, then click them',
    'Rid, Stay',
  ],
  ['click the "Drop" Button and the "Quit" Button, then click them', 'Drop, Quit', /it was removed/],
  // One that is out of sight is waited for, as `it` alone is.
  [`${BACK}, then click them`, 'Back, Stay, Back, Stay'],
  [
    'click the "Hide" Button and the "Stay" Button, then click them',
    'Hide, Stay',
    /1 of them is out of sight/,
  ],
  ['ensure the "Off" Button and the "Stay" Button are visible, then click them', '', /is disabled|Timeout/],
];

const ROWS = 'ensure every Row is visible';
const PICKS = 'ensure every "Pick" Button is visible';
const TO_BIN = 'to the "Bin" Section';
const MOVED: Case[] = [
  // What is dragged is `them` as any phrase has it: one out of sight stops it, one that comes back is waited for.
  [`${ROWS}, then press "F2", then drag them ${TO_BIN}`, '', /1 of them is out of sight/],
  [`${ROWS}, then press "F4", then drag them ${TO_BIN}`, 'Ada, Bo, Cy, Di'],
  [`${ROWS}, then press "F6", then drag them ${TO_BIN}`, 'Ada, Cy, Di'],
  [`${ROWS}, then press "F9", then drag them ${TO_BIN}`, 'Ada, Bo, Cy, Di'],
  [`${ROWS}, then press "F8", then drag them ${TO_BIN}`, 'Ada, Bo, Cy, Di'],
  [`click the 2nd Row, then press "F9", then drag it ${TO_BIN}`, 'Bo'],
  [
    `ensure the 1st Row and the 2nd Row are visible, then press "F4", then drag the 1st Row containing "Di" and them ${TO_BIN}`,
    'Di, Ada, Bo',
  ],
  // A check found them, and they are away as the next phrase begins.
  [`${PICKS}, then press "F9", then click them`, 'Ada, Bo, Cy, Di'],
  [`${PICKS}, then press "F9", then ensure they are visible, then click them`, 'Ada, Bo, Cy, Di'],
  [`${PICKS}, then press "F9", then wait for them, then click them`, 'Ada, Bo, Cy, Di'],
  [`${PICKS}, then press "F6", then ensure they are visible`, '', /1 of them is gone/],
  // One goes for good, and the page draws the others anew after each press.
  ['ensure every "Oust" Button is visible, then click them', 'Ada, Cy, Di'],
  // A verb of the project's own goes by turns as well, and what its way says stays with its way.
  ['ensure every "Oust" Button is visible, then tap them, then ensure they are visible', 'Ada, Cy, Di'],
  ['tap every "Oust" Button', 'Ada, Cy, Di'],
  ['mind every "Pick" Button, then click them', 'Ada, Bo, Cy, Di, Ada, Bo, Cy, Di'],
  ['mind the "Pick" Button in the 2nd Row, then click it', 'Bo, Bo'],
  ['prod every Row, then ensure their count is 4', 'Ada, Bo, Cy, Di'],
  ['stroke every Row, then ensure their count is 4', ''],
  // A line of its way begins where the one before did: not in the place a condition in that one went to.
  ['turn the 2nd Row', 'Ada'],
];
/** Verbs of the project's own, each with its way: one line of two phrases or of one, a condition, a place, a loop, two lines. */
const WAYS = {
  poke: 'click it, then hover over it',
  tap: 'click it',
  mind: 'if it is enabled, click it',
  prod: 'in it, click the "Pick" Button',
  stroke: 'for every Button in it, hover over it',
  turn: 'if it is visible, in the 3rd Row, hover over the "Pick" Button\nclick the 1st "Pick" Button',
};

for (const how of ['page', 'session'] as const)
  test(`after a phrase on several, them is all of them (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    useGrammar({
      words: Object.entries(WAYS).map(([key, way]) => ({
        key,
        kind: 'verb',
        about: 'Does its way on it.',
        uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
        way,
      })),
    });
    t.after(async () => {
      useGrammar(undefined);
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const wrong: string[] = [];
    const all = [...CASES.map((c) => [HTML, c] as const), ...MOVED.map((c) => [MOVES, c] as const)];
    for (const [html, [line, want, fails]] of all) {
      await page.goto('about:blank');
      await page.setContent(html);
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
