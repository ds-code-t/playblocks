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
/** A press on Ask has a dialog open, with a clear backdrop over the whole page: all under it is seen as before. */
const dialog = `${button('Ask', "log.push('Ask'); sure.hidden = false")}<style>#sure:not([hidden]) { position: fixed; inset: 0; display: grid; place-items: center } #sure > div { width: 200px; border: 1px solid; background: #fff }</style><div id="sure" hidden><div role="dialog">Sure? ${button('Yes', "log.push('Yes'); sure.hidden = true")}</div></div>`;
const NAMES = ['N1', 'N2', 'N3'];
const EIGHT = Array.from({ length: 8 }, (_, i) => `N${i + 1}`);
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
  // Between two phrases of it another line had the keyboard: it goes on where it was, wherever its own keys led.
  'a key where a line left the focus, after what gives no input': [
    field('Name', 'a') + field('City', 'b', 'value="de"') + field('Zip', 'c'),
    [
      'click the "City" Textbox; press "End", then ensure it is visible, then 2 times, press "x"',
      'wait for 50 milliseconds, then enter "Ada" into the "Name" Textbox',
    ],
    '[a.value, b.value].join()',
    'Ada,dexx',
  ],
  'a key where a key of its own led, in a text edited in place': [
    field('Name', 'a') +
      field('City', 'b') +
      '<div contenteditable role="textbox" aria-label="Note" id="note">abc</div>',
    [
      'click the "City" Textbox; press "Tab"; press "ArrowRight", then wait for 300 milliseconds, then enter "x"',
      'wait for 50 milliseconds, then enter "Ada" into the "Name" Textbox',
    ],
    '[a.value, b.value, note.textContent].join()',
    'Ada,,axbc',
  ],
  'a key once the line has let go of the focus itself': [
    field('Name', 'a') + field('City', 'b'),
    [
      'enter "Bologna" into the "City" Textbox, then wait for 300 milliseconds, then press "x"',
      'enter "Ada" into the "Name" Textbox; press "Shift"',
    ],
    '[a.value, b.value].join()',
    'Ada,Bologna',
  ],
  'texts and keys in the field a context gives': [
    field('Name', 'a') + field('City', 'b') + field('Zip', 'c'),
    [
      'in the "Name" Textbox, enter "Ada Lovelace"',
      'in the "City" Textbox, enter "Bologna"',
      'in the "Zip" Textbox, press "x"',
    ],
    '[a.value, b.value, c.value].join()',
    'Ada Lovelace,Bologna,x',
  ],
  'a key on each of three fields': [
    field('Name', 'a') + field('City', 'b') + field('Zip', 'c'),
    ['press "x" on the "Name" Textbox', 'press "y" on the "City" Textbox', 'press "z" on the "Zip" Textbox'],
    '[a.value, b.value, c.value].join()',
    'x,y,z',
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
  'two lists that each shut where another thing is pressed': [
    ['Colour', 'Size']
      .map(
        (name, i) =>
          `<span id="name${i}">${name}</span><button role="combobox" aria-expanded="false" aria-controls="list${i}" id="box${i}" aria-labelledby="name${i}" onclick="open_(${i}, this.nextElementSibling.hidden)">None</button><ul role="listbox" id="list${i}" hidden>${['Red', 'Blue'].map((x) => `<li role="option" onclick="box${i}.textContent = '${x}'; open_(${i}, false)">${x}</li>`).join('')}</ul>`,
      )
      .join('') +
      `<script>const open_ = (i, is) => { window['list' + i].hidden = !is; window['box' + i].setAttribute('aria-expanded', is); };
    addEventListener('mousedown', (e) => { for (const i of [0, 1]) if (!window['list' + i].contains(e.target) && e.target !== window['box' + i]) open_(i, false); });</script>`,
    ['select "Blue" from the "Colour" Dropdown', 'select "Red" from the "Size" Dropdown'],
    '[box0.textContent, box1.textContent].join()',
    'Blue,Red',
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
  'a wait that is chained to a press': [
    button('Start', "log.push('Start'); go.hidden = false") +
      `<button id="go" hidden onclick="log.push('Go'); said.textContent = 'Done'">Go</button><p id="said"></p>`,
    ['click the "Start" Button; wait for the "Done" Text', 'click the "Go" Button'],
    PRESSED,
    'Go,Start',
  ],
  'a press that goes on from another, of a thing that another line brings': [
    button('Start') +
      button('Show', 'go.hidden = false') +
      '<button id="go" hidden onclick="log.push(\'Go\')">Go</button>',
    ['click the "Start" Button; click the "Go" Button', 'click the "Show" Button'],
    'log.join()',
    'Start,Go',
  ],
  "a press under a dialog's clear backdrop, a text and a switch": [
    `${dialog}${button('N1')}${field('City', 'b')}<style>.box input { position: absolute; opacity: 0 } .box i { display: inline-block; width: 30px; height: 16px; background: #888 } .box input:checked + i { background: #080 }</style><label class="box"><input id="c" type="checkbox" role="switch"><i></i> Wifi</label>`,
    [
      'click the "Ask" Button, then click the "Yes" Button',
      'click the "N1" Button',
      'enter "Bologna" into the "City" Textbox',
      'click the "Wifi" Switch',
    ],
    '[log.sort(), b.value, c.checked].join()',
    'Ask,N1,Yes,Bologna,true',
  ],
  'a drag of a thing that a sheet covers': [
    `${asks(60)}<ul><li draggable="true" style="width: 100px" ondragstart="event.dataTransfer.setData('text', 'c')">Card</li></ul><section aria-label="Bin" style="position: absolute; left: 300px; top: 100px; width: 200px; height: 200px" ondragover="event.preventDefault()" ondrop="event.preventDefault(); log.push('dropped')"></section>`,
    ['click the "Del" Button, then click the "Yes" Button', 'drag the "Card" List Item to the "Bin" Section'],
    PRESSED,
    'Del,Yes,dropped',
  ],
  'eight presses, each far from the others': [
    EIGHT.map((n) => button(n)).join('<div style="height: 1200px"></div>'),
    EIGHT.map((n) => `click the "${n}" Button`),
    PRESSED,
    EIGHT.join(),
  ],
  ...Object.fromEntries(
    [0, 40, 100].map((ms) => [
      `a sheet that comes ${ms} ms after a press`,
      [
        asks(ms) +
          field('Name', 'a') +
          button('N1') +
          '<div style="height: 1500px"></div>' +
          button('Low', "log.push('Low' + event.shiftKey)") +
          field('City', 'b'),
        [
          'click the "Del" Button, then click the "Yes" Button',
          'enter "Ada" into the "Name" Textbox',
          'click the "N1" Button',
          'shift-click the "Low" Button',
          'click the "City" Textbox; press "x"',
        ],
        '[log.sort(), a.value, b.value].join()',
        'Del,Lowtrue,N1,Yes,Ada,x',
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

test('lines that wait in vain end soon after their time', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    `${NAMES.map((n) => button(n)).join('')}<div style="position: fixed; inset: 0"></div>`,
  );
  const began = Date.now();
  const ends = await withScope('test', 'in vain', () =>
    Promise.all(
      NAMES.map((n) =>
        runSentence(page, `click the "${n}" Button`, { timeout: 3000 }).then(
          () => 'it passed',
          (e: Error) => e.message,
        ),
      ),
    ),
  );
  const took = Date.now() - began;
  for (const said of ends) assert.match(said, /Timeout 3000ms exceeded|timed out after 3000 ms/);
  assert.ok(took < 8000, `three lines of 3 seconds each took ${took} ms`);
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
flow('Late', () => pb('wait for 250 milliseconds, then click the "N3" Button'));
flow('Keys', async () => {
  await pb('click the "City" Textbox');
  for (const key of ['x', 'y', 'z']) await pb('wait for 150 milliseconds, then press "' + key + '"');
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
const CARD = '<p id="pad" style="width: 200px">Pad</p><script>pad.onmousedown = (e) => { log.push("down"); e.preventDefault(); }; addEventListener("mouseup", (e) => { if (log.includes("down") && !log.includes("up")) log.push(e.target.id === "b" ? "up" : "lost"); });</script>';
const CARRY = 'press the mouse on the "Pad" Text, then wait for 400 milliseconds, then move the mouse to the "Name" Textbox, then move the mouse to the "City" Textbox, then release the mouse';
test('a line that holds the button down beside others under one colon, and beside a run it began', async ({ page }) => {
  await page.setContent(PAGE + CARD);
  await pb('in the Default Context:', () => Promise.all([pb(CARRY), pb('wait for 250 milliseconds, then click the "N1" Button'), press('N2')]));
  expect(await pressed(page)).toBe('N1,N2,down,up');
  await page.evaluate('log.length = 0');
  await pb('run "Late" in the background, then ' + CARRY);
  await waitFor('Late');
  expect(await pressed(page)).toBe('N3,down,up');
});
test('the lines of a flow in the background go on where the one before left the focus, and the mouse', async ({ page }) => {
  await page.setContent(PAGE + '<div id="pad" style="width: 100px; height: 100px">Pad</div><script>addEventListener("mousemove", (e) => (window.at = [e.clientX, e.clientY]));</script>');
  await pb('run "Keys" in the background');
  await pb('wait for 100 milliseconds, then enter "Ada" into the "Name" Textbox; press "Shift"');
  await waitFor('Keys');
  expect(await typed(page)).toBe('Ada,xyz');
  const middle = await page.evaluate('(({ x, y }) => [x + 60, y + 60].map(Math.round))(pad.getBoundingClientRect())');
  await Promise.all([pb("hover over the \\"Pad\\" Text, then wait for 300 milliseconds, then move the mouse by '10, 10'"), pb('wait for 100 milliseconds, then click the "N1" Button')]);
  expect(await page.evaluate('window.at.map(Math.round)')).toEqual(middle);
});
test('two lines over two tabs, one in each first', async ({ page }) => {
  const other = await page.context().newPage();
  await page.setContent('<title>First</title>' + PAGE);
  await other.setContent('<title>Second</title>' + PAGE);
  for (const and of ['; ', ' -> '])
    await Promise.all([['First', 'Second'], ['Second', 'First']].map(([a, b], i) =>
      pb('click the "N' + (i + 1) + '" Button in the "' + a + '" Tab' + and + 'click the "N' + (i + 1) + '" Button in the "' + b + '" Tab')));
  expect([await pressed(page), await pressed(other)]).toEqual(['N1,N1,N2,N2', 'N1,N1,N2,N2']);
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
  assert.deepEqual([s.passed, s.failed, s.flaky], [8, 0, 0], JSON.stringify(s.failures, null, 1));
});
