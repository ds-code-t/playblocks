// Lines at once on one page share its one mouse and its one keyboard. Each input is given whole, on a page and on a
// live session: a press is not lost, a text goes into its own field, what belongs together stands together, and a
// line that waits for its thing keeps nobody from what brings it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const button = (name: string, does = `log.push('${name}')`) => `<button onclick="${does}">${name}</button> `;
const field = (name: string, id: string, more = '') => `<label>${name} <input id="${id}" ${more}></label> `;
/** A press on Del has a sheet over the whole page `after` so many ms; the Yes on it takes it away. */
const asks = (after: number) =>
  button('Del', `log.push('Del'); setTimeout(() => sure.hidden = false, ${after})`) +
  '<style>#sure:not([hidden]) { position: fixed; inset: 0; background: #fff }</style>' +
  `<div id="sure" hidden>Sure? ${button('Yes', "log.push('Yes'); sure.hidden = true")}</div>`;
const NAMES = ['N1', 'N2', 'N3'];
const LONG = 'Ada '.repeat(150);
/** What was pressed, in any order. */
const PRESSED = 'log.sort().join()';

/** A page, the lines on it at once, and what the page knows in the end. */
const CASES: Record<string, [html: string, lines: string[], know: string, want: string]> = {
  'three presses': [
    NAMES.map((n) => button(n)).join(''),
    NAMES.map((n) => `click the "${n}" Button`),
    PRESSED,
    'N1,N2,N3',
  ],
  'presses far apart': [
    NAMES.map((n) => button(n)).join('<div style="height: 2000px"></div>'),
    NAMES.map((n) => `click the "${n}" Button`),
    PRESSED,
    'N1,N2,N3',
  ],
  'two texts and a press': [
    field('Name', 'a') + field('City', 'b') + button('N1'),
    [
      'enter "Ada Lovelace" into the "Name" Textbox',
      'paste "Bologna" into the "City" Textbox',
      'click the "N1" Button',
    ],
    '[a.value, b.value, log].join()',
    'Ada Lovelace,Bologna,N1',
  ],
  'fields that are set': [
    field('Name', 'a', 'value="x"') +
      field('Due', 'b', 'type="date"') +
      field('Volume', 'c', 'type="range" value="50"') +
      field('Gift', 'd', 'type="checkbox"'),
    [
      'set the "Name" Textbox to "Ada"',
      'set the "Due" Date Box to "2026-12-24"',
      'set the "Volume" Slider to "57"',
      'set the "Gift" Checkbox to "true"',
    ],
    '[a.value, b.value, c.value, d.checked].join()',
    'Ada,2026-12-24,57,true',
  ],
  'keys on a field': [
    field('Name', 'a', 'value="abc"') + field('City', 'b', 'value="def"'),
    [
      'press "Control+A" on the "Name" Textbox; press "Backspace"',
      'press "End" on the "City" Textbox; press "x"',
    ],
    '[a.value, b.value].join()',
    ',defx',
  ],
  'a key after a text, where the focus is': [
    `<form onsubmit="log.push('sent ' + a.value); return false">${field('Name', 'a')}</form>${field('City', 'b')}${button('N1')}`,
    [
      'enter "Ada" into the "Name" Textbox; press "Enter"',
      'click the "N1" Button',
      'enter "Bologna" into the "City" Textbox',
    ],
    '[log.sort(), b.value].join()',
    'N1,sent Ada,Bologna',
  ],
  'keys where a press put the focus': [
    field('Name', 'a') + field('City', 'b', 'value="def"') + button('N1'),
    [
      'click the "City" Textbox, then press "End", then press "x"',
      'click the "N1" Button',
      'enter "Ada" into the "Name" Textbox',
    ],
    '[log, a.value, b.value].join()',
    'N1,Ada,defx',
  ],
  'a field that is left once its text is in, and one that keeps the focus': [
    field('Name', 'a') + field('City', 'b', 'onblur="log.push(\'left\')"'),
    [
      // Long enough for the press to come while it is typed.
      `enter "${LONG}" into the "Name" Textbox, then wait for 400 milliseconds`,
      'wait for 300 milliseconds, then click the "City" Textbox, then wait for 400 milliseconds, then ensure it is focused',
    ],
    '[a.value, log].join()',
    `${LONG},`,
  ],
  'a press with a key held': [
    button('A', "log.push('A' + event.shiftKey)") + button('B', "log.push('B' + event.shiftKey)"),
    ['shift-click the "A" Button', 'click the "B" Button'],
    PRESSED,
    'Atrue,Bfalse',
  ],
  'a menu that shows under the mouse': [
    `<style>#file > * { display: none } #file:hover > * { display: block }</style><div id="file" style="width: 150px; height: 80px">File${button('PDF')}</div><div style="height: 200px"></div>${button('N1')}`,
    ['hover over the "File" Text; click the "PDF" Button', 'click the "N1" Button'],
    PRESSED,
    'N1,PDF',
  ],
  'the mouse pressed, moved and let go': [
    `<table style="height: 30px"><tr><td id="card">Card</td></tr></table><section id="bin" aria-label="Bin" style="position: absolute; left: 300px; top: 100px; width: 200px; height: 200px"></section>${button('N1')}${button('N2')}
    <script>let held; card.onpointerdown = (e) => { held = true; e.preventDefault(); };
    addEventListener('pointerup', (e) => { if (held) log.push(document.elementFromPoint(e.clientX, e.clientY) === bin ? 'dropped' : 'missed'); held = false; });</script>`,
    [
      'press the mouse on the "Card" Cell, then move the mouse to the "Bin" Section, then release the mouse',
      'click the "N1" Button',
      'click the "N2" Button',
    ],
    PRESSED,
    'N1,N2,dropped',
  ],
  'a drag': [
    `<ul><li draggable="true" style="width: 100px" ondragstart="event.dataTransfer.setData('text', 'c')">Card</li></ul><section aria-label="Bin" style="position: absolute; left: 300px; top: 100px; width: 200px; height: 200px" ondragover="event.preventDefault()" ondrop="event.preventDefault(); log.push('dropped')"></section>${button('N1')}`,
    ['drag the "Card" List Item to the "Bin" Section', 'click the "N1" Button'],
    PRESSED,
    'N1,dropped',
  ],
  'a list that shuts where another thing is pressed': [
    `<span id="colour">Colour</span><button role="combobox" aria-expanded="false" aria-controls="list" id="box" aria-labelledby="colour" onclick="open_(list.hidden)">Red</button><ul role="listbox" id="list" hidden>${['Red', 'Blue'].map((x) => `<li role="option" onclick="box.textContent = '${x}'; open_(false)">${x}</li>`).join('')}</ul>${button('N1')}
    <script>const open_ = (is) => { list.hidden = !is; box.setAttribute('aria-expanded', is); };
    addEventListener('mousedown', (e) => { if (!list.contains(e.target) && e.target !== box) open_(false); });</script>`,
    ['select "Blue" from the "Colour" Dropdown', 'click the "N1" Button'],
    '[box.textContent, log].join()',
    'Blue,N1',
  ],
  'every one of a set, and a text': [
    NAMES.map((n) => button(n)).join('') + field('Name', 'a'),
    ['click every Button', 'enter "Ada Lovelace" into the "Name" Textbox'],
    '[log, a.value].join()',
    'N1,N2,N3,Ada Lovelace',
  ],
  'a list drawn anew at each press': [
    `<p id="all"></p><script>const draw = () => { all.innerHTML = ${JSON.stringify(NAMES)}.map((n) => '<button onclick="log.push(this.textContent); draw()">' + n + '</button>').join(' '); }; draw();</script>`,
    NAMES.map((n) => `click the "${n}" Button`),
    PRESSED,
    'N1,N2,N3',
  ],
  // One waits for what another does.
  'a button that a text switches on at its first letter': [
    field('Name', 'a', 'oninput="save.disabled = false"') +
      `<button id="save" disabled onclick="log.push('saved')">Save</button>`,
    ['click the "Save" Button', 'enter "Ada Lovelace" into the "Name" Textbox'],
    '[log, a.value].join()',
    'saved,Ada Lovelace',
  ],
  'a line that waits for the press of another': [
    button('Start', "log.push('Start'); go.hidden = false") +
      `<button id="go" hidden onclick="log.push('Go'); setTimeout(() => said.textContent = 'Done', 100)">Go</button><p id="said"></p>`,
    ['click the "Start" Button, then wait for the "Done" Text', 'click the "Go" Button'],
    PRESSED,
    'Go,Start',
  ],
  ...Object.fromEntries(
    [0, 40, 100].map((ms) => [
      `a sheet that comes ${ms} ms after a press`,
      [
        asks(ms) + field('Name', 'a') + button('N1'),
        [
          'click the "Del" Button, then click the "Yes" Button',
          'enter "Ada" into the "Name" Textbox',
          'click the "N1" Button',
        ],
        '[log.sort(), a.value].join()',
        'Del,N1,Yes,Ada',
      ],
    ]),
  ),
  'a button switched off, and one taken away, after a press': [
    button('Del', "log.push('Del'); setTimeout(() => { save.disabled = true; gone.remove(); }, 40)") +
      `<button id="save" onclick="log.push('saved')">Save</button><span id="place"><button id="gone" onclick="log.push('gone')">Gone</button></span>` +
      field('Name', 'a', 'oninput="save.disabled = this.value !== \'Ada\'"') +
      button('Back', "log.push('Back'); place.append(kept)") +
      '<script>const kept = gone;</script>',
    [
      'click the "Del" Button, then enter "Ada" into the "Name" Textbox, then click the "Back" Button',
      'click the "Save" Button',
      'click the "Gone" Button',
    ],
    '[log.sort(), a.value].join()',
    'Back,Del,gone,saved,Ada',
  ],
};

for (const how of ['page', 'session'] as const)
  test(`lines at once on one page each give their input whole (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const run = (line: string) =>
      how === 'page'
        ? runSentence(page, line, { timeout: 4000 })
        : runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), line, { timeout: 4000 });
    const wrong: string[] = [];
    for (const [name, [html, lines, know, want]] of Object.entries(CASES))
      for (let i = 0; i < 3; i++) {
        await page.goto('about:blank');
        await page.setContent(`<script>const log = [];</script>${html}`);
        const said = await withScope('test', 'at once', () =>
          Promise.all(
            lines.map((line) =>
              run(line).then(
                () => '',
                (e: Error) => ` ${line}: ${e.message.split('\n')[0]}`,
              ),
            ),
          ),
        );
        const is = String(await page.evaluate(know));
        if (is !== want || said.join('')) wrong.push(`${name}: ${is}${said.join('')}`);
      }
    assert.deepEqual(wrong, []);
  });

const SPEC = `import { expect } from '@playwright/test';
import { flow, inBackground, pb, test, waitFor } from 'playblocks';
const button = (name: string, does = "log.push('" + name + "')") => '<button onclick="' + does + '">' + name + '</button> ';
const PAGE = '<script>const log = [];</script>' + ['N1', 'N2', 'N3'].map((n) => button(n)).join('')
  + '<label>Name <input id="a"></label><label>City <input id="b"></label>';
const press = (n: string) => pb('click the "' + n + '" Button');
flow('Types', async () => {
  await pb('enter "Ada Lovelace" into the "Name" Textbox');
  await pb('enter "Bologna" into the "City" Textbox');
});
flow('Clears', () => pb('if the "Fine" Button is visible, click it'));
test.beforeEach(({ page }) => page.setContent(PAGE));
const pressed = (page) => page.evaluate('log.sort().join()');
const typed = (page) => page.evaluate('[a.value, b.value].join()');

test('lines of a test', async ({ page }) => {
  for (let i = 0; i < 3; i++) await Promise.all(['N1', 'N2', 'N3'].map(press));
  expect(await pressed(page)).toBe('N1,N1,N1,N2,N2,N2,N3,N3,N3');
});
test('a run in the background', async ({ page }) => {
  await pb('run "Types" in the background');
  inBackground('Presses', () => press('N3'));
  await press('N1');
  await press('N2');
  await waitFor('Types');
  await waitFor('Presses');
  expect([await pressed(page), await typed(page)]).toEqual(['N1,N2,N3', 'Ada Lovelace,Bologna']);
});
test("a Dialog that one line answers", async ({ page }) => {
  await page.setContent(PAGE + button('Ask', "log.push(confirm('Sure?'))"));
  await Promise.all([pb('click the "Ask" Button, then accept the Dialog'), press('N1'), press('N2')]);
  expect(await pressed(page)).toBe('N1,N2,true');
});
test('the lines under a colon hold the button down together', async ({ page }) => {
  await page.setContent(PAGE + '<p id="pad" style="width: 200px">Pad</p><script>pad.onmousedown = () => log.push("down"); addEventListener("mouseup", (e) => { if (log.includes("down") && !log.includes("up")) log.push(e.target.id === "b" ? "up" : "lost"); });</script>');
  await Promise.all([
    pb('in the Default Context:', async () => {
      await pb('press the mouse on the "Pad" Text');
      await pb('move the mouse to the "City" Textbox');
      await pb('release the mouse');
    }),
    pb('wait for the "Pad" Text, then click the "N1" Button'),
    press('N2'),
  ]);
  expect(await pressed(page)).toBe('N1,N2,down,up');
});
test('what a whenever line does between them', async ({ page }) => {
  await page.setContent(PAGE + button('Show', "log.push('Show'); fine.hidden = false") + '<style>#fine:not([hidden]) { position: fixed; inset: 0; background: #fff }</style><div id="fine" hidden>News ' + button('Fine', "log.push('Fine'); fine.hidden = true") + '</div>');
  await pb('whenever the page changes, run "Clears"', async () => {
    await Promise.all([press('Show'), press('N1'), pb('enter "Ada" into the "Name" Textbox; press "Tab"')]);
  });
  expect([await pressed(page), await typed(page)]).toEqual(['Fine,N1,Show', 'Ada,']);
});
`;

test('the lines of a test, its runs in the background, a Dialog and a whenever line beside each other', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, timeout: 30_000 });\n",
    'tests/lines.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed, s.flaky], [5, 0, 0], JSON.stringify(s.failures, null, 1));
});
