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
    // What stands in the middle of such words is no part of them.
    [
      `<section style="border: 25px solid; width: 300px"><div role="alert" id="kept" style="display: contents">Order kept<br><button id="del">Delete</button><br>until noon</div></section>
       <ul><li id="apples" style="display: contents">Apples <button id="rm" style="width: 120px">Remove</button> fresh</li></ul>
       <div id="thin" style="width: 0; white-space: nowrap">Kept <a id="see" href="#x">see the order</a> now</div>
       <p><i id="low" style="display: block; line-height: 0">Low <a id="all" href="#x">all of the line</a> line</i></p>`,
      [
        ['click the Text containing "Order kept"', 'click kept'],
        ['click the Alert', 'click kept'],
        ['click the "Delete" Button', 'click del'],
        ['click the 1st Item', 'click apples'],
        ['click the Text containing "Kept see"', 'click thin'],
        ['click the Text containing "Low all"', 'click low'],
      ],
    ],
    // Its words in blocks of their own: a table laid out as a grid, whose rows have no box. The middle of the 1st
    // row is a button, that of the 2nd nothing at all, and a menu hangs off the 3rd.
    [
      `<div role="table" style="display: grid; grid-template-columns: repeat(3, 100px); gap: 20px">
       <div role="row" style="display: contents"><div role="cell" id="pears">Pears</div><button id="rm">Remove</button><div role="cell">5</div></div></div>
       <div role="table" style="display: grid; grid-template-columns: repeat(4, 100px); gap: 40px">
       <div role="row" style="display: contents"><div role="cell" id="kiwis">Kiwis from far</div><div role="cell">2</div><div role="cell">3</div><div role="cell">4</div></div></div>
       <div role="table" style="display: grid; grid-template-columns: 100px 100px">
       <div role="row" style="display: contents"><div role="cell" id="figs">Figs</div><div role="cell">20</div><div id="menu" style="position: absolute; left: 600px; top: 400px">Copy</div></div></div>
       <div role="alert" style="height: 0"><p id="hangs" style="margin: 0; width: 200px">Hangs out</p></div>`,
      [
        ['click the Row containing "Pears"', 'click pears'],
        ['click the Row containing "Kiwis"', 'click kiwis'],
        ['click the Row containing "Figs"', 'click figs'],
        ['in the Row containing "Pears", click the "Remove" Button', 'click rm'],
        ['click the Alert', 'click hangs'],
      ],
    ],
    // A label, whose middle is the edge between its words and a link; and words for a reader alone are none to press.
    [
      `<label style="display: contents"><div id="yes">I agree</div><a href="#w">Why that is asked of you</a></label>
       <div role="table" style="display: grid; grid-template-columns: 100px 300px"><div role="row" style="display: contents">
       <div role="cell" id="plums">Plums</div><div role="cell" id="bare" style="text-align: right"><button>Drop</button></div><span style="position: absolute; width: 1px; height: 1px; overflow: hidden; white-space: nowrap">Words for a reader alone, and many of them</span></div></div>`,
      [
        ['click the Label', 'click yes'],
        ['click the Row', 'click plums'],
      ],
    ],
    // On a page of no height there is nothing it stands in, and one that says nothing is pressed on what it shows.
    [
      '<div role="alert" style="height: 0"><p id="alone" style="margin: 0; width: 200px">All alone</p></div>',
      [['click the Alert containing "All"', 'click alone']],
    ],
    [
      `<div style="display: flex; gap: 60px"><a href="#x" style="display: contents"><img id="one" alt="One" width="50" height="50"><img alt="Two" width="50" height="50"></a></div>`,
      [['click the Link', 'click one']],
    ],
  ]);
});

test('a thing of no size under another is not pressed through it', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const host = driverHost(new BrowserDriver(page, { timeout: 500 }), process.cwd());
  for (const inner of [
    '<p style="margin: 0; width: 200px">Order kept</p>',
    '<div style="width: 0">Kept</div>',
  ])
    for (const run of [
      () => runSentence(page, 'click the Alert', { timeout: 500 }),
      () => runOnDriver(host, 'click the Alert', { timeout: 500 }),
    ]) {
      await page.setContent(
        `${HEAD}<div role="alert" style="height: 0; width: 0">${inner}</div><div id="over" style="position: relative; height: 100px"></div>`,
      );
      await assert.rejects(run(), /Timeout/, inner);
      assert.deepEqual(await page.evaluate('pressed'), [], inner);
    }
});

/** The page of a frame that says what is pressed in it. */
const FRAME = `<body style='margin: 0' onclick='parent.pressed.push(&quot;click in the frame&quot;)'><button style='width: 300px; height: 100px'>Pay now</button>`;

test('what takes a press for itself in the middle of words is not pressed for them', async (t) => {
  const middle = 'width: 400px; text-align: center';
  await presses(t, [
    // A page of its own, a film with its keys, a picture with a map, and what the page's root listens for.
    [
      `<div id="card" style="${middle}">Pay by card<br><iframe style="width: 300px; height: 100px" srcdoc="${FRAME}"></iframe></div>
       <div id="film" style="${middle}">Our film<br><video id="v" controls style="width: 300px; height: 90px"></video></div>
       <div id="shops" style="${middle}">Our shops<br><img id="im" usemap="#m" alt="" style="width: 300px; height: 90px" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='90'/%3E"></div>
       <map name="m"><area id="area" shape="rect" coords="0,0,300,90" href="#x"></map>
       <div id="saved" style="width: 300px">Saved <span id="undo" class="undo" style="display: inline-block; width: 250px; cursor: pointer">Undo it</span></div>`,
      [
        ['click the Text containing "Pay by card"', 'click card'],
        ['click the Text containing "Our film"', 'click film'],
        ['click the Text containing "Our shops"', 'click shops'],
        ['click the Text containing "Saved"', 'click saved'],
        ['click the "Undo it" Text', 'click undo'],
      ],
    ],
    // A link in a label is no field of it, and a button in a link is no part of the link.
    [
      `<div style="width: 400px"><input type="checkbox" id="c"><label for="c" id="agree" style="display: inline-block; width: 300px; text-align: center">I agree to <a id="terms" href="#t">all of the terms here</a></label></div>
       <label id="sure" style="display: inline-block; cursor: default"><span id="yes" style="cursor: pointer">I am sure</span> <a id="why" href="#w">what it is that this is about</a></label>
       <a id="shoes" href="#s" style="display: block; width: 300px"><div id="name" style="text-align: center">Shoes<br><button id="keep" style="width: 200px">Keep</button></div></a>`,
      [
        ['click the "I agree to all of the terms here" Label', 'click agree'],
        ['click the "all of the terms here" Link', 'click terms'],
        ['click the "I am sure what it is that this is about" Label', 'click yes'],
        ['click the "Shoes Keep" Link', 'click name'],
      ],
    ],
    // A label has one field, which a press on it goes to: a button in it is none of its own, and neither is a second one.
    [
      `<label id="terms" style="display: inline-block; ${middle}"><input type="checkbox"> I accept <button type="button" id="all" style="width: 250px">all of the terms</button></label>
       <input type="checkbox" id="c"><label for="c" id="news" style="display: inline-block; ${middle}">Send me <button type="button" style="width: 250px">all of the news</button></label>
       <label id="keep" style="display: inline-block; ${middle}"><input type="checkbox">Keep for <input value="30" style="width: 200px"> days</label>
       <label id="name" style="display: inline-block; ${middle}"><input type="hidden">Name <input id="field" style="width: 300px"></label>`,
      [
        ['click the Label containing "I accept"', 'click terms'],
        ['click the "all of the terms" Button', 'click all'],
        ['click the Label containing "Send me"', 'click news'],
        ['click the Label containing "Keep for"', 'click keep'],
        ['click the Label containing "Name"', 'click field'],
      ],
    ],
    // Words in a box of their own beside what stands in the middle, in a list as libraries draw it.
    [
      `<ul style="width: 300px; margin: 0; padding: 0"><li id="pears" style="display: flex; justify-content: center"><div style="width: 60px"><span id="word">Pears</span></div><button id="rm" style="width: 200px; height: 60px">Remove</button></li></ul>
       <table><tr><td style="width: 150px">Kiwis from far off</td><td><button id="drop" style="width: 200px">Drop</button></td><td id="cell" style="width: 220px">New</td></tr></table>`,
      [
        ['click the Item containing "Pears"', 'click word'],
        ['click the Row containing "Kiwis"', 'click cell'],
      ],
    ],
    // Words in no colour are none, and those a style draws are.
    [
      `<div id="blank" style="width: 300px; text-align: center"><span style="color: transparent">Nobody reads these words here</span> No<br><button id="b" style="width: 200px; height: 80px">Go</button></div>
       <style>#count::before { content: "3 new"; display: block }</style><div id="count" style="width: 200px"><button id="open" style="width: 200px; height: 80px">Open</button></div>`,
      [
        ['click the Text containing "No"', 'click blank'],
        ['click the "3 new" Text', 'click count'],
      ],
    ],
    // Thick borders are no columns.
    [
      `<div id="thick" style="border: 40px solid; width: 200px; text-align: center">Bordered<br><button id="in" style="width: 150px; height: 60px">Go</button></div>`,
      [['click the Text containing "Bordered"', 'click thick']],
    ],
    // The middle stands between two pixels, the lower of which is the button's.
    [
      `<div id="near" style="position: relative; width: 200px; height: 57px">Order<button id="edge" style="position: absolute; left: 0; top: 29px; width: 200px; height: 20px">Edge</button></div>`,
      [['click the Text containing "Order"', 'click near']],
    ],
  ]);
});

test('a thing in a box that scrolls is pressed where it shows', async (t) => {
  await presses(t, [
    [
      `<div style="width: 300px; height: 200px; overflow-y: auto"><div style="height: 400px"></div><div id="row" style="margin: 0 -12px">Refund denied</div><div style="height: 100px"></div></div>
       <div style="height: 200px; width: 300px; overflow: auto"><div id="long" role="group" aria-label="Long" style="height: 700px"></div></div><div style="height: 400px"></div>`,
      [
        ['click the Text containing "Refund denied"', 'click row'],
        ['click the "Long" Group', 'click long'],
      ],
    ],
    // Words of no box of their own at its edge, half in sight, are pressed on that half.
    [
      `<div id="list" style="width: 300px; height: 60px; overflow: auto; line-height: 18px"><div style="height: 52px"></div><div id="half" style="display: contents">Half shown</div><div style="height: 90px"></div></div><button id="next">Next</button>`,
      [['click the Text containing "Half shown"', 'click half']],
    ],
    // Those it has scrolled away are brought there first: what stands under the box is not pressed for them.
    ...['display: contents', 'width: 0; white-space: nowrap'].map((style): [string, [string, string][]] => [
      `<div style="width: 300px; height: 60px; overflow: auto"><div style="height: 90px"></div><div id="away" style="${style}">Scrolled away</div></div><button id="under" style="display: block; width: 300px; height: 80px">Delete</button>`,
      [['click the Text containing "Scrolled away"', 'click away']],
    ]),
  ]);
});
