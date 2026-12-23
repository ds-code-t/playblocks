// Where a press on an element goes that has words right in it: on the element itself. Where its middle is
// something else it holds (a button in a dialog, an item of an item, a card on the page) it is pressed on
// those words, so a line that names a text never presses the button beside it. In a test and on a live session.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const HEAD = `<!doctype html><meta charset="utf-8"><style>body { margin: 0 }</style><script>
pressed = []; for (const on of ['click', 'contextmenu', 'dblclick']) addEventListener(on, (e) => { e.preventDefault(); pressed.push(on + ' ' + (e.target.id || e.target.localName)) }, true)</script>`;

/** What each line presses on a page drawn anew for it, as a test runs it and as a live session does. */
async function presses(t: TestContext, pages: [html: string, lines: [line: string, on: string][]][]) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  for (const [html, lines] of pages)
    for (const [line, on] of lines)
      for (const [way, run] of [
        ['test', () => runSentence(page, line, { timeout: 1000 })],
        ['session', () => runOnDriver(host, line, { timeout: 1000 })],
      ] as const) {
        await page.setContent(HEAD + html);
        await run();
        // The browser gives a double click after its two clicks.
        assert.equal((await page.evaluate<string[]>('pressed')).at(-1), on, `${way}: ${line}`);
      }
}

test('words right in a place are pressed, not the button in its middle', async (t) => {
  await presses(t, [
    [
      '<body style="height: 600px">Database error <button id="del" style="position: absolute; left: 400px; top: 250px; width: 200px; height: 100px">Delete all</button></body>',
      [
        ['click the Text containing "Database error"', 'click body'],
        ['right-click the Text containing "Database error"', 'contextmenu body'],
        ['double-click the Text containing "Database error"', 'dblclick body'],
        ['click the "Delete all" Button', 'click del'],
      ],
    ],
    [
      `<div role="dialog" aria-label="Note" id="note" style="width: 300px; text-align: center">Order kept<br><button id="ok" style="width: 200px; height: 60px">OK</button></div>
       <ul><li id="apples" style="width: 300px">Apples <button id="rm" style="width: 230px">Remove</button></li></ul>
       <p id="kept" style="width: 200px"><b id="b">Kept</b> <i id="i">for now</i> <button id="undo" style="width: 80px; margin-left: -20px">Undo</button></p>
       <p id="own" style="width: 260px"><label id="lab">A long label of its own <input type="checkbox"></label> beside</p>
       <div id="said" style="width: 300px">Saved <span id="un" style="display: inline-block; width: 250px">Undo it</span></div>
       <script>un.onclick = () => {}</script>`,
      [
        ['in the "Note" Dialog, click the Text containing "Order kept"', 'click note'],
        ['click the Text containing "Apples"', 'click apples'],
        ['click the 1st Item', 'click apples'],
        ['click the Text containing "Kept for now"', 'click i'],
        ['click the Text containing "beside"', 'click own'],
        ['click the Text containing "Saved"', 'click said'],
      ],
    ],
    // A thing of its kind in it, and a page longer than the window, whose middle no one can tell.
    [
      '<ul><li id="fruit" style="width: 200px">Fruit<ul><li id="a">Apples</li><li id="p">Pears</li><li id="k">Kiwis</li></ul></li></ul>',
      [
        ['click the Text containing "Fruit"', 'click fruit'],
        ['click the "Pears" Text', 'click p'],
      ],
    ],
    [
      '<body>Welcome <div style="height: 1500px"><a id="all" href="#x" style="display: block; height: 1500px">All of it</a></div></body>',
      [['click the Text containing "Welcome"', 'click body']],
    ],
    [
      '<body style="height: 2000px">Welcome <button id="pay" style="position: absolute; left: 400px; top: 200px; width: 200px; height: 200px">Pay now</button></body>',
      [['click the Text containing "Welcome"', 'click body']],
    ],
    // Scrolled away as the line begins.
    [
      '<div style="height: 1500px"></div><div id="note" style="width: 300px; text-align: center">Order kept<br><button id="ok" style="width: 200px; height: 60px">OK</button></div><div style="height: 1500px"></div>',
      [['click the Text containing "Order kept"', 'click note']],
    ],
    // What covers the words leaves the rest of the element.
    [
      '<div id="note" style="width: 400px; height: 100px; text-align: center">Order kept<br><button id="ok" style="width: 200px; margin: 20px">OK</button></div><div style="position: absolute; top: 0; left: 100px; width: 200px; height: 20px; background: #ccc"></div>',
      [['click the Text containing "Order kept"', 'click note']],
    ],
  ]);
});

test('words of a thing with no size are pressed where they are drawn', async (t) => {
  await presses(t, [
    [
      `<p>See <span id="all" style="display: contents">all <b id="b">of it</b></span></p><p style="border: 5px solid"><i id="low" style="display: block; line-height: 0">Low line</i></p>
       <div id="thin" style="width: 0; white-space: nowrap">Thin line</div>
       <p><span><b id="in" style="display: block; line-height: 0">Line in a line</b></span></p>`,
      [
        ['click the Text containing "all of it"', 'click all'],
        ['click the "Low line" Text', 'click low'],
        ['click the "Thin line" Text', 'click thin'],
        ['click the "Line in a line" Text', 'click in'],
      ],
    ],
  ]);
});

test('where the middle is the element itself, or all of it is pressed as one, the middle is pressed', async (t) => {
  await presses(t, [
    [
      `<p id="p" style="width: 300px">See <a id="a" href="#x">all the terms of it</a></p>
       <button id="save" style="width: 200px; height: 80px">Save<div id="now" style="height: 40px">now</div></button>
       <label id="city" style="display: block; width: 340px">City <input id="c" style="width: 280px"></label>`,
      [
        ['click the "all the terms of it" Text', 'click a'],
        ['click the "Save now" Button', 'click now'],
        ['click the "City" Label', 'click c'],
      ],
    ],
  ]);
});
