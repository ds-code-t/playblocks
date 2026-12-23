// Layouts any page may have, where what comes later in the page does not lie over what comes before
// it, and where what stands outside a box is not cut off by it: a person sees each element and clicks
// it, and so does a step. What really lies under something, or really is cut off, stays refused.
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const WORDS = 'Some words of a paragraph that go on for a while and wrap onto the next line. '.repeat(3);
const said = (word: string) => `onclick="said.textContent = '${word}'; return false"`;
/** A control that takes the click for itself. */
const own = (tag: string, words: string) =>
  `${tag} onclick="said.textContent = 'pressed'; event.stopPropagation()">${words}`;
const FRAME = `<body style="margin:0"><p>Top words</p><div style="height:400px"></div><p>Deep words</p><p>Deep words</p>
  <button onclick="this.textContent = 'Pressed'">Deep go</button>
  <div style="overflow:auto;height:40px"><div style="height:200px"></div><a href="#x">Inner link</a></div></body>`;
const frame = (more = '') =>
  `<iframe ${more} width="300" height="100" srcdoc='${FRAME.replaceAll("'", '&#39;')}'></iframe>`;

/** A table whose head and first column stay as the rest scrolls, with a cell wider than what they leave free. */
const people = (left: number, top: number) => `<style>#box{width:320px;height:180px;overflow:auto}
  #box table{border-spacing:0;table-layout:fixed;width:940px}#box td,#box th{padding:4px;background:#fff;text-align:left}
  #box thead th{position:sticky;top:0;z-index:2}#box tr>:first-child{position:sticky;left:0;z-index:1}#box thead tr>:first-child{z-index:3}</style>
  <div id="box"><table><colgroup><col width="200"><col width="120"><col width="120"><col width="300"><col width="200"></colgroup>
  <thead><tr><th>Name</th><th>Town</th><th>Age</th><th>Pay</th><th>Note</th></tr></thead><tbody>${Array.from(
    { length: 12 },
    (_, i) =>
      `<tr><td>Person ${i + 1}</td><td ${said(`went to ${i + 1}`)}>Town ${i + 1}</td><td>${20 + i}</td><td><button ${said(`pay ${i + 1}`)}>Go</button> ${i + 1}00</td><td>-</td></tr>`,
  ).join('')}</tbody></table></div><script>box.scrollTo(${left}, ${top})</script>`;
const PEOPLE = [
  'save the 5th "Town" Cell as "t", then ensure "{{t}}" is "Town 5"',
  'click the 5th "Town" Cell, then ensure the "went to 5" Text is visible',
  'save the 5th "Name" Cell as "n", then ensure "{{n}}" is "Person 5"',
  'in the 3rd Row, save the "Name" Cell as "n", then ensure "{{n}}" is "Person 2"',
  'ensure exactly 12 "Town" Cells exist',
  'save the 5th "Pay" Cell as "p", then ensure "{{p}}" is "Go 500"',
  'click the "Go" Button in the 5th "Pay" Cell, then ensure the "pay 5" Text is visible',
];

interface Page {
  html: string;
  /** Lines that hold on it, each run alone. */
  hold?: string[];
  /** Lines a person could not do or say. */
  refused?: string[];
}
const PAGES: Record<string, Page> = {
  'a button floated beside a heading': {
    html: `<style>.pull-right { float: right }</style><button class="pull-right" ${said('new')}>New order</button><h2>Orders</h2><p>${WORDS}</p>`,
    hold: [
      'ensure the "New order" Button is visible',
      'click the "New order" Button, then ensure the "new" Text is visible',
      'ensure the "Orders" Heading is visible',
    ],
  },
  'a table whose cells stand apart, the middle of a row between two of them': {
    html: `<table style="border-spacing:40px 2px"><tr ${said('first')}><td>A-1</td><td>Tea</td></tr><tr ${said('second')} onmouseover="over.textContent = 'over it'"><td>A-2</td><td>Milk</td></tr></table><p id="over"></p>`,
    hold: [
      'click the 2nd Row, then ensure the "second" Text is visible',
      'click the Row containing "Tea", then ensure the "first" Text is visible',
      'hover over the 2nd Row, then ensure the "over it" Text is visible',
    ],
  },
  'a table of two equal columns, and of three, a button in the middle of a cell': {
    html: `<style>.t{width:400px;table-layout:fixed;text-align:center}</style>
      <table class="t"><tr ${said('first')}><td>${own('<button', 'Delete')}</button></td><td>Ada</td></tr></table>
      <table class="t"><tr ${said('second')}><td>1</td><td>${own('<button', 'Delete')}</button></td><td>Bo</td></tr></table>
      <table class="t"><tr ${said('third')}><td>${own('<input type="checkbox"', '')}</td><td>Cy</td></tr></table>`,
    hold: [
      'click the Row containing "Ada", then ensure the "first" Text is visible',
      'click the Row containing "Bo", then ensure the "second" Text is visible',
      'click the Row containing "Cy", then ensure the "third" Text is visible',
    ],
  },
  'a link floated before a paragraph, and labels floated before their fields': {
    html: `<a href="#back" style="float:left">Back</a><p>${WORDS}</p>
      <div><label for="n" style="float:left;width:90px">Name</label><div><input id="n"></div></div>
      <dl><dt style="float:left;width:90px">Owner</dt><dd style="margin:0">Ada</dd></dl>`,
    hold: [
      'click the "Back" Link',
      'ensure the "Name" Label is visible',
      'enter "Bo" into the "Name" Textbox, then ensure the "Name" Textbox is "Bo"',
      'ensure the "Owner" Text is visible',
    ],
  },
  'a cell over several rows': {
    html: `<table border="1"><tr><td rowspan="5"><button ${said('went')}>Cell go</button> <a href="#c">Cell link</a> cell text</td><td>a</td></tr>
      <tr><td>b</td></tr><tr style="background:#eee"><td>c</td></tr><tr><td>d</td></tr><tr><td>e</td></tr></table>`,
    hold: [
      'click the "Cell go" Button, then ensure the "went" Text is visible',
      'click the "Cell link" Link',
      'ensure the "Cell go" Button is visible',
    ],
  },
  'a picture behind the whole page': {
    html: `<div style="position:fixed;inset:0;background:#eef;z-index:-1"></div><h1>Welcome</h1><button ${said('in')}>Sign in</button>`,
    hold: [
      'ensure the "Welcome" Heading is visible',
      'click the "Sign in" Button, then ensure the "in" Text is visible',
    ],
  },
  'a label that floats over its field, and words under a panel, which the pointer both goes through': {
    html: `<div style="position:relative;height:40px"><label for="mail" style="position:absolute;left:8px;top:6px;z-index:1;pointer-events:none">Email</label><input id="mail" style="width:200px;padding:6px"></div>
      <div style="position:relative;height:40px"><span style="position:absolute;left:8px;top:6px;pointer-events:none">Behind</span><div style="position:relative;width:200px;height:30px;background:#eee">Panel</div></div>`,
    hold: [
      'ensure the "Email" Label is visible',
      'enter "a@b.c" into the "Email" Textbox',
      'ensure the "Panel" Text is visible',
    ],
    refused: ['ensure the "Behind" Text is visible'],
  },
  'a button pulled over the end of its field': {
    html: `<input placeholder="Find" style="width:200px"><button style="margin-left:-45px" ${said('found')}>Go</button>`,
    hold: [
      'click the "Go" Button, then ensure the "found" Text is visible',
      'enter "x" into the "Find" Textbox',
    ],
  },
  'a link round a heading, with a button floated beside it': {
    html: `<button style="float:right" ${said('edit')}>Edit</button><a href="#t"><h3>Title</h3></a>`,
    hold: ['click the "Edit" Button, then ensure the "edit" Text is visible', 'click the "Title" Heading'],
  },
  'a table whose head and first column stay, scrolled to the right': { html: people(300, 0), hold: PEOPLE },
  'such a table scrolled down': { html: people(0, 100), hold: PEOPLE },
  'such a table scrolled both ways, to its end': { html: people(9999, 9999), hold: PEOPLE },
  'two items of a grid in one place, the first drawn last': {
    html: `<div style="display:grid"><button style="grid-area:1/1;order:1" ${said('one')}>One</button><button style="grid-area:1/1">Two</button></div>`,
    hold: ['click the "One" Button, then ensure the "one" Text is visible'],
    refused: ['click the "Two" Button'],
  },
  'a menu and a bar that stand outside the box they are written in': {
    html: `<div style="overflow:hidden;height:30px">Bar <ul style="position:absolute;top:60px;left:20px;margin:0"><li><a href="#one" ${said('one')}>Item one</a></li></ul>
        <div style="position:fixed;top:200px;left:10px"><button ${said('fixed')}>Fixed</button></div></div>`,
    hold: [
      'click the "Item one" Link, then ensure the "one" Text is visible',
      'click the "Fixed" Button, then ensure the "fixed" Text is visible',
    ],
  },
  'what a box does cut off': {
    html: `<div style="position:relative;overflow:hidden;height:30px">Bar <ul style="position:absolute;top:60px;left:20px;margin:0"><li><a href="#one">Item one</a></li></ul></div>
      <div style="transform:translate(0);overflow:hidden;height:30px">Moved <div style="position:fixed;top:90px"><button>Fixed</button></div></div>`,
    refused: ['ensure the "Item one" Link is visible', 'ensure the "Fixed" Button is visible'],
  },
  'what does lie under something': {
    html: `<button>Under</button><h2 style="margin:0;width:200px">Title</h2><div style="position:absolute;left:0;top:0;width:300px;height:100px;background:#cfc">Sheet</div>
      <div style="margin-top:80px;height:30px">Early</div><div style="margin-top:-30px;height:30px;background:#fee">Late</div>`,
    refused: ['ensure the "Under" Button is visible', 'ensure the "Title" Heading is visible'],
  },
  'a bar that stays at the foot of the window, and one at its head': {
    html: `<div style="height:545px"></div><button ${said('first')}>First</button><div style="height:50px"></div><button ${said('low')}>Low</button><div style="height:2000px"></div>
      <div style="position:fixed;bottom:0;left:0;right:0;height:60px;background:#333;color:#fff">We use cookies</div><header style="position:fixed;top:0;left:0;right:0;height:50px;background:#eee">Shop</header>`,
    hold: [
      'click the "First" Button',
      'click the "Low" Button',
      'ensure the "First" Button is visible',
      'scroll down by 1500, then click the "Low" Button',
    ],
  },
  'a list with a head that stays': {
    html: `<div style="height:150px;overflow:auto"><table><tr><th style="position:sticky;top:0;background:#fff">Name</th></tr>
      ${Array.from({ length: 30 }, (_, i) => `<tr><td><button ${said(`row ${i}`)}>Row ${i}</button></td></tr>`).join('')}</table></div>`,
    hold: [
      'click the "Row 20" Button, then click the "Row 3" Button, then ensure the "row 3" Text is visible',
    ],
  },
  'a panel over the page, with a sheet behind it': {
    html: `<button style="margin:150px 200px">Under</button><div style="height:2000px"></div>
      <div style="position:fixed;inset:0;background:rgba(0,0,0,.4)"></div><div style="position:fixed;left:150px;top:100px;width:300px;height:200px;background:#fff">Sure? <button ${said('yes')}>Yes</button></div>`,
    hold: ['click the "Yes" Button, then ensure the "yes" Text exists'],
    refused: ['ensure the "Under" Button is visible', 'click the "Under" Button'],
  },
  'a frame that scrolls': {
    html: frame(),
    hold: [
      'click the "Deep go" Button, then ensure the "Pressed" Button is visible',
      'ensure exactly 2 "Deep words" Texts exist',
      'click the "Inner link" Link',
    ],
    refused: ['ensure no "Deep go" Button exists'],
  },
  'a frame that scrolls, further down a page': {
    html: `<h1>Top</h1><div style="height:1500px"></div>${frame()}`,
    hold: ['click the "Deep go" Button, then ensure the "Pressed" Button is visible'],
  },
  'a frame that does not scroll': {
    html: frame('scrolling="no"'),
    hold: ['ensure the "Top words" Text is visible', 'ensure no "Deep go" Button exists'],
    refused: ['ensure the "Deep words" Text is visible'],
  },
  'a card whose link lies clear over all of it': {
    html: `<div style="position:relative;width:300px"><h3>Card</h3><p>Words</p><a href="#a" aria-label="Read" style="position:absolute;inset:0"></a><button style="position:relative" ${said('bought')}>Buy</button></div>`,
    hold: [
      'ensure the "Card" Heading is visible',
      'ensure the "Words" Text is visible',
      'click the "Buy" Button, then ensure the "bought" Text is visible',
    ],
    // The click would land on the link.
    refused: ['click the "Card" Heading'],
  },
  'a card whose style stretches its link over it, and one dimmed while it loads': {
    html: `<style>.c{position:relative;width:300px}.far::after,.dim::after{content:"";position:absolute;inset:0}.dim::after{background:rgba(255,255,255,.7)}</style>
      <div class="c"><h3>Card</h3><a class="far" href="#a">Read</a></div><div class="c dim"><h3>Loading</h3><button>Buy</button></div>`,
    hold: ['ensure the "Card" Heading is visible', 'click the "Read" Link'],
    refused: ['ensure the "Loading" Heading is visible', 'click the "Buy" Button'],
  },
  'controls their own style draws': {
    html: `<style>.own{position:relative;z-index:0}.own::before,.own::after{content:"";position:absolute;inset:0}.own::after{background:#06c}
        .bar{position:relative;width:200px;height:12px;margin:20px 0}.bar>div{position:absolute;left:40%;width:12px;height:12px}
        .under::after{z-index:-1}.tint::after{background:none}.tint:hover::after{background:rgba(0,0,0,.3)}.busy::after{background:#fff}</style>
      <label for="dot">Dot</label> <button class="own" id="dot" style="width:20px;height:20px" ${said('dot')}></button>
      <label for="wifi">Wifi</label> <button class="own" id="wifi" role="switch" aria-checked="false" style="width:40px;height:20px" onclick="this.setAttribute('aria-checked', 'true')"></button>
      <label><input type="checkbox" class="own" style="appearance:none;width:18px;height:18px"> Agree</label>
      <span id="vol">Volume</span><div class="bar"><div class="own" role="slider" tabindex="0" aria-labelledby="vol" aria-valuemin="0" aria-valuemax="100" aria-valuenow="40"
        onkeydown="const v = Number(this.ariaValueNow) + (/Up|Right/.test(event.key) ? 1 : /Down|Left/.test(event.key) ? -1 : 0); this.ariaValueNow = v; this.style.left = v + '%'"></div></div>
      <div class="own" draggable="true" role="img" aria-label="Card" style="width:40px;height:40px"></div>
      <section aria-label="Bin" style="width:200px;height:60px;border:1px solid" ondragover="event.preventDefault()" ondrop="said.textContent = 'dropped'"></section>
      <button class="own under" ${said('saved')}>Save</button>
      <button class="own tint" onclick="count.textContent++"><span>Add</span></button> <output id="count">0</output>
      <button class="own busy">Pay</button>`,
    hold: [
      'ensure the "Dot" Button is visible',
      'click the "Dot" Button, then ensure the "dot" Text is visible',
      'hover over the "Dot" Button',
      'click the "Wifi" Switch, then ensure the "Wifi" Switch is checked',
      'click the "Agree" Checkbox, then ensure the "Agree" Checkbox is checked',
      'set the "Volume" Slider to "43", then ensure the "Volume" Slider is "43"',
      'drag the "Card" Image to the "Bin" Section, then ensure the "dropped" Text is visible',
      'click the "Save" Button, then ensure the "saved" Text is visible',
      // The mouse is over it at the second click.
      'click the "Add" Button, then click the "Add" Button, then ensure the "2" Text is visible',
    ],
    // A sheet over its words, while it loads say.
    refused: ['ensure the "Pay" Button is visible', 'click the "Pay" Button'],
  },
  'light words on a photo, on a gradient and on a colour their button draws': {
    html: `<style>.cta{position:relative;z-index:0;color:#fff;background:none;border:0;padding:8px}.cta::before{content:"";position:absolute;inset:0;background:#06c;z-index:-1}</style>
      <div style="position:relative;height:80px"><img alt="" width="300" height="80" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='80'%3E%3Crect width='300' height='80' fill='navy'/%3E%3C/svg%3E"><h2 style="position:absolute;left:10px;top:10px;margin:0;color:#fff">Sail with us</h2></div>
      <button style="color:#fff;background:linear-gradient(#06c,#039)" ${said('booked')}>Book</button> <button class="cta" ${said('called')}>Call</button>
      <p style="color:#fff">Trap</p>`,
    hold: [
      'ensure the "Sail with us" Heading is visible',
      'click the "Book" Button, then ensure the "booked" Text is visible',
      'click the "Call" Button, then ensure the "called" Text is visible',
      'ensure the "Trap" Text is not visible',
    ],
    refused: ['ensure no "Sail with us" Heading is visible', 'ensure the "Trap" Text is visible'],
  },
  'a panel over the words of headings wider than it, and a picture under a tint': {
    html: `<h1>Title</h1><h2><a href="#t">Linked</a></h2><h2>Free</h2><div style="position:absolute;left:0;top:0;width:300px;height:125px;background:#cfc">Panel</div>
      <div style="position:relative;width:200px;height:60px"><img alt="Hero" width="200" height="60" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"><div style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div></div>`,
    hold: ['ensure the "Free" Heading is visible', 'ensure the "Hero" Image is visible'],
    refused: ['ensure the "Title" Heading is visible', 'ensure the "Linked" Heading is visible'],
  },
  'a button its style lets clicks through, and one under a clear file field': {
    html: `<a class="btn" role="button" href="#n" style="pointer-events:none">Next</a>
      <div style="position:relative;display:inline-block"><button>Choose file</button><input type="file" style="position:absolute;inset:0;opacity:0"></div>`,
    hold: ['ensure the "Next" Button is visible', 'ensure the "Choose file" Button is visible'],
    refused: ['click the "Next" Button'],
  },
  'a card that turns to its back when it is clicked, and one that turns under the mouse': {
    html: `<style>.scene{width:200px;height:90px;perspective:600px;margin:10px}.card{position:relative;width:100%;height:100%;transform-style:preserve-3d}
        .card.over{transform:rotateY(180deg)}.side{position:absolute;inset:0;backface-visibility:hidden;background:#eef}.back{transform:rotateY(180deg)}
        .scene.tip:hover .card{transform:rotateX(180deg)}.tip .back{transform:rotateX(180deg)}</style>
      <div class="scene"><div class="card"><div class="side"><p>Front words</p><button onclick="this.closest('.card').classList.add('over')">Turn</button></div>
        <div class="side back"><p>Back words</p><button ${said('bought')}>Buy</button></div></div></div>
      <section class="scene tip" aria-label="Plan"><div class="card"><div class="side">Our plan</div><div class="side back"><button ${said('chosen')}>Choose</button></div></div></section>`,
    hold: [
      'ensure the "Front words" Text is visible',
      'ensure the "Back words" Text is not visible',
      'ensure no "Buy" Button exists',
      'click the "Turn" Button, then ensure the "Turn" Button is not visible, then click the "Buy" Button, then ensure the "bought" Text is visible',
      'ensure the "Our plan" Text is visible, then hover over the "Plan" Section, then click the "Choose" Button, then ensure the "chosen" Text is visible',
    ],
    refused: ['ensure the "Buy" Button is visible', 'click the "Buy" Button', 'click the "Choose" Button'],
  },
  'a button and a field whose middle something lies over, at the foot of a page that scrolls no further': {
    html: `<div style="height:1200px"></div><button style="width:300px;height:50px;text-align:left" ${said('sent')}>Send</button><br><input aria-label="Code" placeholder="Code" style="width:300px;height:40px">
      <div style="position:fixed;left:100px;bottom:0;width:500px;height:300px;background:#cfc">Chat with us</div>`,
    hold: [
      'ensure the "Send" Button is visible',
      'click the "Send" Button, then ensure the "sent" Text exists',
      'double-click the "Send" Button',
      'enter "42" into the "Code" Textbox, then ensure the "Code" Textbox is "42"',
    ],
  },
  'a page that does not scroll': {
    html: `<style>body{overflow:hidden}</style><p>Here</p><div style="height:2000px"></div><button>Low</button>`,
    hold: ['ensure the "Here" Text is visible', 'ensure no "Low" Button exists'],
    refused: ['ensure the "Low" Button is visible', 'click the "Low" Button'],
  },
  'a page that hides what stands beside it, and a sheet put away under the window': {
    html: `<style>body{overflow-x:hidden}</style><div style="position:absolute;left:1400px;top:10px">Beside</div><div style="height:2000px"></div><button ${said('low')}>Low</button>
      <div style="position:fixed;left:0;right:0;bottom:-300px;height:250px;background:#eee">Filters</div>`,
    hold: ['click the "Low" Button, then ensure the "low" Text is visible'],
    refused: ['ensure the "Beside" Text is visible', 'ensure the "Filters" Text is visible'],
  },
  'a dialog that holds the page still while it is open': {
    html: `<style>.held{overflow:hidden}</style><div style="height:2000px"></div><button ${said('low')}>Low</button>
      <div id="ask" role="dialog" style="position:fixed;left:300px;top:100px;width:300px;height:200px;background:#fff">Sure? <button onclick="ask.remove(); document.body.className = ''">Yes</button></div>
      <img src="data:," alt="" onerror="document.body.className = 'held'">`,
    hold: [
      'ensure the "Low" Button exists',
      'click the "Yes" Button, then click the "Low" Button, then ensure the "low" Text is visible',
    ],
    refused: ['ensure the "Low" Button is visible', 'click the "Low" Button'],
  },
  'a list that scrolls, further down a page': {
    html: `<div style="height:700px"></div><div style="height:200px;overflow:auto"><div style="height:600px"></div><button ${said('deep')}>Deep go</button><div style="height:300px"></div></div><div style="height:900px"></div>`,
    hold: ['click the "Deep go" Button, then ensure the "deep" Text exists'],
  },
  'a list and a frame taller than the window, further down a page': {
    html: `<div style="height:500px"></div><div style="height:1600px;overflow:auto"><div style="height:2600px"></div><button ${said('deep')}>In the list</button><div style="height:300px"></div></div>
      <iframe width="300" height="1500" srcdoc="<body style='margin:0'><div style='height:2500px'></div><button onclick='this.textContent=1'>In the frame</button><div style='height:300px'></div></body>"></iframe>`,
    hold: [
      'click the "In the list" Button, then ensure the "deep" Text exists',
      'click the "In the frame" Button, then ensure the "1" Button is visible',
    ],
  },
  'a chat with its newest line below, and a row and a page that read from right to left': {
    html: `<style>html{direction:rtl}</style><div style="height:150px;width:300px;overflow:auto;display:flex;flex-direction:column-reverse">
      ${Array.from({ length: 40 }, (_, i) => `<p style="margin:4px"><button ${said(`line ${i}`)}>Line ${i}</button></p>`).join('')}</div>
      <div style="width:300px;overflow:auto;white-space:nowrap">${Array.from({ length: 20 }, (_, i) => `<button style="width:80px" ${said(`cell ${i}`)}>Cell ${i}</button>`).join('')}</div>
      <div style="width:3000px"><button style="float:left" ${said('far')}>Far</button>Near</div>`,
    hold: [
      'click the "Line 35" Button, then click the "Line 0" Button, then ensure the "line 0" Text is visible',
      'click the "Cell 17" Button, then ensure the "cell 17" Text is visible',
      'click the "Far" Button, then ensure the "far" Text exists',
    ],
  },
  'buttons the page gives no value': {
    html: `<form ${said('').replace('onclick', 'data-x')}><input name="q"><input type="submit" ${said('sent')}><input type="reset" ${said('cleared')} style="text-transform:uppercase"></form>`,
    hold: [
      'click the "Submit" Button, then ensure the "sent" Text is visible',
      'click the "RESET" Button, then ensure the "cleared" Text is visible',
    ],
  },
};

test('what a person sees and clicks on ordinary pages, a step does', async (t) => {
  const pages = Object.entries(PAGES);
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'pages.spec.ts': `import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';
const quick = { timeout: 1500 };
const show = (page, html) => page.setContent('<!doctype html><body>' + html + '<p id="said"></p></body>');
for (const [name, { html, hold = [], refused = [] }] of ${JSON.stringify(pages)})
  test.describe(name, () => {
    for (const line of hold)
      test(line, async ({ page }) => {
        await show(page, html);
        await pb(line, quick);
      });
    for (const line of refused)
      test('refused: ' + line, async ({ page }) => {
        await show(page, html);
        await expect(pb(line, quick)).rejects.toThrow();
      });
  });

// The wheel is turned over the box that has scrolled it away: the page, the frame, the list in it.
test('scrolling to a thing in a list in a frame brings it into view', async ({ page }) => {
  await show(page, '<div style="height:900px"></div>' + ${JSON.stringify(frame())});
  await pb('scroll to the "Inner link" Link');
  const link = await page.frameLocator('iframe').getByText('Inner link').boundingBox();
  const box = await page.locator('iframe').boundingBox();
  const { height } = page.viewportSize();
  expect(link.y).toBeGreaterThanOrEqual(Math.max(0, box.y) - 1);
  expect(link.y + link.height).toBeLessThanOrEqual(Math.min(height, box.y + box.height) + 1);
  const inner = await page.frameLocator('iframe').locator('div').nth(1).evaluate((d) => [d.scrollTop, d.ownerDocument.defaultView.scrollY]);
  expect(Math.min(...inner)).toBeGreaterThan(0);
});
// With no time given it is not waited for until the test's own time is up.
test('a drop-down that has no such option says which it has, and one that comes late is waited for', async ({ page }) => {
  await show(page, '<label>Colour <select id="c"><option>Red</option></select></label>');
  await expect(pb('select "Nope" from the "Colour" Dropdown')).rejects.toThrow(/the list has no option "Nope"[^]*it has "Red"/);
  await page.evaluate(() => setTimeout(() => c.add(new Option('Navy  blue')), 400));
  await pb('select "Navy blue" from the "Colour" Dropdown, then ensure the "Colour" Dropdown is "Navy blue"', quick);
  await show(page, '<label>Plan <select><option>Free<option disabled>Gold<option disabled value="1">Silver<option value="2">Silver</select></label>');
  await expect(pb('select "Gold" from the "Plan" Dropdown', quick)).rejects.toThrow(/the option "Gold" of the list is disabled/);
  await expect(pb('select "Free" and "Nope" from the "Plan" Dropdown', quick)).rejects.toThrow(/the list has no option "Nope"/);
  await pb('select "Silver" from the "Plan" Dropdown', quick);
  await expect(page.locator('select')).toHaveValue('2');
});
test('a click on what is seen under something clear says where it would land', async ({ page }) => {
  await show(page, '<div style="position:relative;width:300px"><h3>Card</h3><a href="#a" style="position:absolute;inset:0"></a></div><button style="pointer-events:none">Next</button>');
  await expect(pb('click the "Card" Heading', quick)).rejects.toThrow(/seen, but a click on it lands on n\\d+ \\(a\\), which lies clear over it/);
  await expect(pb('click the "Next" Button', quick)).rejects.toThrow(/seen, but a click on it goes to .* which holds it: its style lets a click through/);
});
test('a click on a button whose own style draws over its words says so, and waits for it to go', async ({ page }) => {
  await show(page, '<style>.busy{position:relative}.busy::after{content:"";position:absolute;inset:0;background:#fff}</style><button class="busy" onclick="said.textContent = 1">Pay</button>');
  for (const dismiss of [false, true]) {
    profile({ reveal: { dismiss } });
    await expect(pb('click the "Pay" Button', quick)).rejects.toThrow(/"Pay"\\) is covered by what its own style draws over its words: a person would wait for it to go(?!,)/);
  }
  await page.evaluate(() => setTimeout(() => document.querySelector('.busy').className = '', 500));
  await pb('click the "Pay" Button, then ensure the "1" Text is visible');
});
test('with scrolling left to the test, what a frame has scrolled away is not visible yet', async ({ page }) => {
  await show(page, ${JSON.stringify(frame())});
  profile({ autoScroll: false });
  await expect(pb('ensure the "Deep go" Button is visible', quick)).rejects.toThrow();
  await expect(pb('click the "Deep go" Button', quick)).rejects.toThrow(/scroll/);
  await pb('scroll to the "Deep go" Button, then click it, then ensure the "Pressed" Button is visible');
});
`,
  });
  await runTests(dir, {});
});
