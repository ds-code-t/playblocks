// A check of the past is the check itself, asked of the page as it stood at each moment of its time: what
// stood there already and went within it counts, however long the page, in a web component too, and what a
// thing is, where it stands and what is claimed of it are told as they are of the page now.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";

/** A shop that loads, a cart, a dialog, a long list and two web components, each changed by a button. */
const SHOP = `<!doctype html><title>Shop</title><style>
.panel { display: none } .panel.open { display: block }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0) }
#veil { position: fixed; inset: 0; background: #fff; display: none } #veil.on { display: block }
.more { display: none } label:has(:checked) + .more { display: block }
#shout { text-transform: uppercase }
</style>
<div id="busy">Loading</div>
<section aria-labelledby="ct"><h2 id="ct">Cart</h2><p id="total">Total 40</p><button onclick="note('cart')">Save cart</button><div id="cart"></div></section>
<section aria-label="Wishes"><button onclick="note('wishes')">Save wishes</button><div id="wishes"></div></section>
<button onclick="busy.remove()">Load</button>
<button onclick="total.innerHTML = 'Total <b>55</b>'; units.textContent = 7">Add</button><section aria-label="Units" id="units">12</section>
<button onclick="one.classList.remove('open'); two.classList.add('open')">Second</button>
<div id="one" class="panel open"><p>First panel</p></div><div id="two" class="panel"><p>Second panel</p></div>
<button onclick="edit.show(); setTimeout(() => { state.textContent = 'Saving' }, 100); setTimeout(() => edit.remove(), 500)">Edit</button>
<dialog id="edit" aria-label="Edit"><p id="state">Ready</p></dialog>
<table id="list" aria-label="Orders"><thead><tr><th>Order</th><th>State</th></tr></thead><tbody></tbody></table>
<button onclick="list.tBodies[0].innerHTML = ''">Clear</button>
<label><input type="checkbox" id="agree">Agree</label><p class="more">Thank you for it</p>
<button id="pay" onclick="pay.disabled = true; setTimeout(() => pay.disabled = false, 300)">Pay</button>
<span class="sr">Read aloud</span><p>Under the veil</p><div id="veil"></div>
<button onclick="setTimeout(() => veil.classList.add('on'), 50); setTimeout(() => veil.classList.remove('on'), 2500)">Veil</button>
<p id="shout">sold out</p><button onclick="shout.remove()">Restock</button>
<button onclick="location = '/next'">Leave</button>
<button onclick="location = '/slow'; setTimeout(() => { busy.textContent = 'On the way' }, 200)">Go on</button>
<x-bar id="bar"></x-bar><x-card id="card"><span id="light">In the light</span></x-card>
<button onclick="bar.tell('Copied')">Copy</button><button onclick="light.remove()">Dim</button>
<iframe title="Bank" srcdoc="<p id=b>Card needed</p><button onclick='b.remove()'>Give</button>" width="300" height="80"></iframe>
<script>
for (let i = 1; i <= 400; i++) list.tBodies[0].insertRow().innerHTML = '<td>Order ' + i + '</td><td>' + (i % 2 ? 'Sent' : 'Open') + '</td>';
function note(where) {
  const p = document.createElement('p');
  p.textContent = 'Saved';
  document.getElementById(where).append(p);
  setTimeout(() => p.remove(), 300);
}
customElements.define('x-bar', class extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<p>Bar at rest</p>'; }
  tell(text) {
    const d = document.createElement('div');
    d.setAttribute('role', 'status');
    d.textContent = text;
    this.shadowRoot.append(d);
    setTimeout(() => d.remove(), 300);
  }
});
customElements.define('x-card', class extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<section aria-label="Card"><slot></slot></section>'; }
});
</script>`;

/** What shows with nothing written on it, what never shows, fields, two things of one name, and rows alike. */
const DESK = `<!doctype html><meta charset="utf-8"><title>Desk</title><style>
@keyframes flash { 0%, 100% { opacity: 0 } 50% { opacity: 1 } }
.flash { opacity: 0; animation: flash 1s 1 } .never { opacity: 0 } #pop { margin: 0 }
#chat { height: 0; overflow: hidden }
.help .tip { display: none } .help:hover .tip { display: inline }
@keyframes away { from, to { opacity: 0 } } .last { animation: away 600ms 1 }
.small { display: none } @media (max-width: 700px) { .small { display: block } }
</style>
<p class="small">Small screen</p>
<button onclick="const d = document.createElement('p'); d.className = 'last'; d.textContent = 'At last'; document.body.append(d); setTimeout(() => d.style.display = 'none', 1000)">Last</button>
<button onclick="const d = document.createElement('div'); d.className = 'flash'; d.textContent = 'Keyframed'; document.body.append(d)">Key</button>
<p id="w" class="never">Animated</p><button onclick="w.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], 600)">Animate</button>
<div id="lamp"><template shadowrootmode="open"><p style="opacity: 0">Lamp glows</p></template></div>
<button onclick="setTimeout(() => lamp.shadowRoot.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], 600), 600)">Glow</button>
<div id="pop" popover>Popped</div><button onclick="pop.showPopover(); setTimeout(() => pop.hidePopover(), 300)">Pop</button>
<p class="styled">By sheet</p><button onclick="const s = document.createElement('style'); s.textContent = '.styled { display: none }'; document.head.append(s)">Sheet</button>
<p class="never">Nobody saw</p><p style="display:none">Payment declined</p><p>Seen <span hidden>unseen</span> words</p>
<button aria-label="Shut it" onclick="this.remove()">×</button>
<div id="chat"><p>Chat words</p></div><button onclick="chat.style.height = '50px'; setTimeout(() => chat.style.height = '0', 300)">Open chat</button>
<p class="help"><b>Help</b> <span class="tip">A hint</span></p>
<h2 id="t1">Todo</h2><ul id="todo" aria-labelledby="t1"><li id="a">Task A</li></ul>
<h2 id="t2">Done</h2><ul id="done" aria-labelledby="t2"></ul><button onclick="done.append(a)">Move</button>
<div id="two"></div><button onclick="two.innerHTML = '<p>Twin</p><p>Twin</p>'; setTimeout(() => two.innerHTML = '', 400)">Twice</button>
<table aria-label="Staff"><tbody id="staff"><tr><td>Ann</td><td>Idle</td></tr><tr><td>Bob</td><td>Idle</td></tr><tr><td>Bob</td><td>Idle</td></tr></tbody></table>
<button onclick="const c = staff.rows[1].cells[1]; c.textContent = 'Saving'; setTimeout(() => { c.textContent = 'Idle' }, 300)">Save it</button>
<button onclick="staff.prepend(staff.rows[2])">Sort</button><button onclick="staff.innerHTML = ''">Wipe</button>
<label>Size <select><option>Small</option><option>Large</option></select></label>
<label><input type="radio" name="way" checked>Air</label><label><input type="radio" name="way">Sea</label>
<label>Name <input id="n"></label><button onclick="n.value = 'By script'; setTimeout(() => n.value = 'Later', 400)">Fill</button>
<label>Notes <textarea></textarea></label>
<label>Code <input autocomplete="one-time-code" oninput="if (this.value.length == 6) location = '/next'"></label>`;

const HEAD = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const PAGES = ${JSON.stringify({ '/': SHOP, '/desk': DESK, '/next': '<p>Next page</p>', '/slow': '<p>Next page</p>' })};
test.beforeEach(async ({ page }) => {
  await page.route('https://shop.test/**', async (r) => {
    const { pathname } = new URL(r.request().url());
    if (pathname === '/slow') await new Promise((done) => setTimeout(done, 700));
    await r.fulfill({ contentType: 'text/html', body: PAGES[pathname] });
  });
  await page.goto('https://shop.test/');
  await page.waitForTimeout(300);
});
const press = (name) => pb('click the "' + name + '" Button');
/** The line holds of the test so far, and its opposite does not. */
const was = async (thing, claim = 'visible', time = '1 minute') => {
  await pb('in the last ' + time + ', ensure ' + thing + ' was ' + claim);
  await expect(pb('in the last ' + time + ', ensure ' + thing + ' was not ' + claim)).rejects.toThrow(/no, it did/);
};
const wasNot = async (thing, claim = 'visible', time = '1 minute') => {
  await pb('in the last ' + time + ', ensure ' + thing + ' was not ' + claim);
  await expect(pb('in the last ' + time + ', ensure ' + thing + ' was ' + claim)).rejects.toThrow(/: no \\(looked/);
};
`;

const run = async (t: TestContext, spec: string) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 'past.spec.ts': HEAD + spec });
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CODE: '482913' });
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));
  assert.ok(s.passed > 0);
};

test('what stood on the page and went within the time was seen', async (t) => {
  await run(
    t,
    `
test('taken out', async ({ page }) => {
  await page.waitForTimeout(1500);
  await press('Load');
  await page.waitForTimeout(1000);
  await was('the "Loading" Text');
  await wasNot('the "Loading" Text', 'visible', '1 second');
  await wasNot('the "Unloading" Text');
});
test('far down a long page', async ({ page }) => {
  await press('Clear');
  await was('the "Order 350" Text');
  await was('the "Order 350" Cell');
  await was('the Row containing "Order 350"');
  await wasNot('the "Order 450" Text');
});
test('said something else', async ({ page }) => {
  await page.waitForTimeout(600);
  await press('Add');
  await was('the "Total 40" Text');
  await was('the "Total 55" Text');
  await was('the Text containing "Total"', '"Total 40"');
  await wasNot('the Text containing "Total"', '"Total 41"');
});
test('a time after what it is said to be, and one for all the line asks', async ({ page }) => {
  await press('Add');
  await page.waitForTimeout(100);
  // A minute: one that does not hold waits to its end, and the next line looks back over that too.
  await pb('ensure the Text containing "Total" was "Total 40" in the last 1 minute');
  await pb('ensure the Text containing "Total" was not "Total 41" in the last 1 minute');
  await pb('ensure the "Cart" Section contained the "Total 40" Text in the last 1 minute');
  await pb('ensure the "Units" Section number was between 10 and 14 in the last 1 minute');
  await pb('ensure the "Units" Section number was not between 20 and 30 in the last 1 minute');
  await expect(pb('ensure the "Units" Section number was between 20 and 30 in the last 1 minute')).rejects.toThrow(/: no \\(looked/);
  await pb('ensure the "Units" Section number was 7 plus 5 in the last 1 minute');
  await pb('ensure the "Units" Section number was not the "Units" Section number plus 1 in the last 1 minute');
  await expect(pb('ensure the Text containing "Total" was "Total 41" in the last 1 minute')).rejects.toThrow(/: no \\(looked/);
  await expect(pb('ensure the Text containing "Total" is "Total 40" in the last 1 minute')).rejects.toThrow(/a claim about now/);
  await page.waitForTimeout(1500);
  await pb('ensure the Text containing "Total" was not "Total 40" in the last second');
  await pb('wait for 1 second');
  await pb('in the last minute, if the "Total 40" Text was visible, click the "Restock" Button');
  await pb('ensure the "SOLD OUT" Text is not visible');
});
test('with an adverb, a margin, a kept thing, and in a list that says no', async ({ page }) => {
  await pb('save the "Total 40" Text as "total"');
  await pb('save the "Units" Section as "units"');
  await pb('save "12" as "twelve"');
  await press('Add');
  await page.waitForTimeout(100);
  /** Of two lines that say the opposite, the first holds and the other does not. */
  const holds = async (line, not) => {
    await pb('ensure ' + line + ' in the last 1 minute');
    await expect(pb('ensure ' + not + ' in the last 1 minute')).rejects.toThrow(/: no(, it did)? \\(looked/);
  };
  await holds('the "Cart" Section loosely contained "total 40"', 'the "Cart" Section did not loosely contain "total 40"');
  await holds('the "Cart" Section did not precisely contain "total 40"', 'the "Cart" Section precisely contained "total 40"');
  await holds('the "Cart" Section did not loosely contain "total 41"', 'the "Cart" Section loosely contained "total 41"');
  await holds('the Text containing "Total" text was loosely "TOTAL 40"', 'the Text containing "Total" text was not loosely "TOTAL 40"');
  await holds('the "Units" Section number was 13 within 2', 'the "Units" Section number was not 13 within 2');
  await holds('the "Units" Section number was not 20 within 2', 'the "Units" Section number was 20 within 2');
  // Of a kept thing it is asked how the thing stood, and not what was kept of it.
  await holds('{{total}} loosely contained "total 55"', '{{total}} did not loosely contain "total 55"');
  await holds('{{units}} was less than 10', '{{units}} was not less than 10');
  await holds('{{units}} was not greater than 12', '{{units}} was greater than 12');
  await holds('{{units}} or {{total}} contained "55"', '{{units}} or {{total}} did not contain "55"');
  await holds('the "Total 40" Text in {{cart}} was visible'.replace('{{cart}}', 'the "Cart" Section'), 'no "Total 40" Text was visible');
  await expect(pb('ensure {{twelve}} was not greater than 15 in the last 1 minute')).rejects.toThrow(/{{twelve}} is a value/);
  // At no moment is said of each by itself: the one that showed is no less seen for the other.
  await holds('no "Total 41" Text and no "Total 42" Text was visible', 'no "Total 40" Text and no "Total 41" Text was visible');
  await holds('no "Total 40" Text or no "Total 41" Text was visible', 'no "Total 40" Text or no "Total 55" Text was visible');
  // In a place, and in a time.
  await holds('the "Total 40" Text was visible in the "Cart" Section', 'the "Total 40" Text was visible in the "Wishes" Section');
});
test('hidden by a style, shown by one', async ({ page }) => {
  await press('Second');
  await was('the "First panel" Text');
  await was('the "Second panel" Text');
  await pb('ensure the "First panel" Text is not visible');
});
test('gone with its page', async ({ page }) => {
  await page.waitForTimeout(1000);
  await press('Leave');
  await pb('ensure the "Next page" Text is visible');
  await was('the "Loading" Text');
  await was('the "Order 350" Cell');
  await was('the "Total 40" Text in the "Cart" Section');
  await was('the "Card needed" Text in the "Bank" Iframe');
});
test('said while the next page was on its way', async () => {
  await press('Go on');
  await pb('ensure the "Next page" Text is visible');
  await was('the "On the way" Text');
});
test('as its style draws it', async ({ page }) => {
  await press('Restock');
  await was('the "SOLD OUT" Text');
});
`,
  );
});

test('what shows in a web component was seen', async (t) => {
  await run(
    t,
    `
test('a toast in its root, and what is given to it', async ({ page }) => {
  await press('Copy');
  await page.waitForTimeout(800);
  await pb('ensure the "Copied" Text is not visible');
  await was('the "Copied" Text');
  await press('Dim');
  await was('the "In the light" Text');
  await was('the "In the light" Text in the "Card" Section');
  await wasNot('the "In the light" Text in the "Cart" Section');
});
`,
  );
});

test('a check of the past asks where, what it is and what is claimed of it', async (t) => {
  await run(
    t,
    `
test('where', async ({ page }) => {
  await press('Save cart');
  await page.waitForTimeout(800);
  await was('the "Saved" Text');
  await was('the "Saved" Text in the "Cart" Section');
  await wasNot('the "Saved" Text in the "Wishes" Section');
  await was('the "Saved" Text not in the "Wishes" Section');
  await pb('in the "Cart" Section, in the last minute, ensure the "Saved" Text was visible');
  await expect(pb('in the "Wishes" Section, in the last minute, ensure the "Saved" Text was visible')).rejects.toThrow(/: no/);
  await was('the "Saved" Text after the "Cart" Heading');
  await wasNot('the "Saved" Text after the "Wishes" Heading');
  await expect(pb('ensure the "Saved" Text below the "Cart" Heading was visible')).rejects.toThrow(/cannot tell \`below\`/);
  await wasNot('the "Saved" Text in the "Bank" Iframe');
  await pb('click the "Give" Button in the "Bank" Iframe');
  await was('the "Card needed" Text in the "Bank" Iframe');
  await wasNot('the "Card needed" Text in the "Cart" Section');
});
test('in a place that has gone', async ({ page }) => {
  await press('Edit');
  await page.waitForTimeout(1000);
  await was('the "Saving" Text in the "Edit" Dialog');
  await was('the "Ready" Text in the "Edit" Dialog');
  await wasNot('the "Loading" Text in the "Edit" Dialog');
});
test('what it is', async ({ page }) => {
  await press('Clear');
  await was('the 3rd Row');
  await wasNot('the "Order 350" Button');
  await was('the "Open" Cell in the Row containing "Order 350"');
  await wasNot('the "Sent" Cell in the Row containing "Order 350"');
});
test('what is claimed of it', async ({ page }) => {
  await press('Pay');
  await page.waitForTimeout(700);
  await pb('ensure the "Pay" Button is enabled');
  await was('the "Pay" Button', 'disabled');
  await was('the "Pay" Button', 'enabled');
  await wasNot('the "Load" Button', 'disabled');
  await pb('click the "Agree" Checkbox');
  await pb('click the "Agree" Checkbox');
  await was('the "Agree" Checkbox', 'checked');
  await was('the "Thank you for it" Text');
  await was('the "Pay" Button', 'focused');
  await pb('in the last minute, ensure exactly 401 Rows were visible');
  await expect(pb('in the last minute, ensure exactly 400 Rows were visible')).rejects.toThrow(/: no/);
  // A word of how many: none was seen at any moment.
  await pb('in the last minute, ensure no "Refund" Button was visible');
  await expect(pb('in the last minute, ensure no "Pay" Button was visible')).rejects.toThrow(/no, it did/);
});
test('a long text is told whole', async ({ page }) => {
  const words = Array(60).fill('word').join(' ');
  await page.evaluate((words) => {
    document.body.insertAdjacentHTML('beforeend', '<section aria-label="Terms" id="terms">' + words + ' and no more</section>');
    setTimeout(() => terms.remove(), 400);
  }, words);
  await page.waitForTimeout(800);
  await was('the "Terms" Section', '"' + words + ' and no more"');
  await wasNot('the "Terms" Section', '"' + words.slice(0, 199) + '"');
  await pb('in the last 1 minute, ensure the "Terms" Section contained "no more"');
  await expect(pb('in the last 1 minute, ensure the "Terms" Section did not contain "no more"')).rejects.toThrow(/no, it did/);
});
test('what no person could see, and what lay under something', async ({ page }) => {
  await wasNot('the "Read aloud" Text');
  await press('Veil');
  await page.waitForTimeout(1000);
  await pb('ensure the "Under the veil" Text is not visible');
  await was('the "Under the veil" Text');
});
`,
  );
});

test('what shows for a moment with nothing written on the page was seen, and what never shows was not', async (t) => {
  await run(
    t,
    `
test.beforeEach(({ page }) => page.goto('https://shop.test/desk'));
test('an animation, a popover, a sheet of styles', async ({ page }) => {
  for (const [name, text] of [['Key', 'Keyframed'], ['Animate', 'Animated'], ['Glow', 'Lamp glows'], ['Pop', 'Popped'], ['Sheet', 'By sheet']]) {
    if (/ate$|^Glow/.test(name)) await wasNot('the "' + text + '" Text');
    await press(name);
    await page.waitForTimeout(1500);
    await was('the "' + text + '" Text');
  }
});
test('once an animation is over, at another size of the window, under the mouse, a panel that opens', async ({ page }) => {
  await press('Last');
  await page.waitForTimeout(1300);
  await was('the "At last" Text');
  await wasNot('the "Small screen" Text');
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: 600, height });
  await page.waitForTimeout(300);
  await page.setViewportSize({ width, height });
  await was('the "Small screen" Text');
  await wasNot('the "A hint" Text');
  await pb('hover over the "Help" Text');
  await page.waitForTimeout(100);
  await pb('hover over the "Todo" Heading');
  await was('the "A hint" Text');
  await wasNot('the "Chat words" Text');
  await press('Open chat');
  await page.waitForTimeout(700);
  await was('the "Chat words" Text');
});
test('words out of sight, and a name only a screen reader hears', async () => {
  await wasNot('the "Nobody saw" Text');
  await wasNot('Text containing "Payment declined"');
  await wasNot('Text containing "unseen"');
  await was('Text containing "Seen words"');
  await press('×');
  await was('the "×" Button');
  await wasNot('the "Shut it" Button');
});
test('put elsewhere', async () => {
  await press('Move');
  await was('the "Task A" List Item in the "Todo" List');
  await was('the "Task A" List Item in the "Done" List');
});
test('a kept thing, in what held it', async () => {
  await pb('save the "Task A" List Item as "task", then save "Task A" as "words"');
  const held = (list, what = 'contained {{task}}') => pb('in the last minute, ensure the "' + list + '" List ' + what);
  await held('Todo');
  await held('Done', 'did not contain {{task}}');
  await expect(held('Done')).rejects.toThrow(/: no \\(looked/);
  await press('Move');
  // It stands in the one now, and stood in the other: the thing itself, wherever its words are.
  for (const list of ['Todo', 'Done']) {
    await was('{{task}}', 'in the "' + list + '" List');
    await held(list);
    await expect(held(list, 'did not contain {{task}}')).rejects.toThrow(/no, it did/);
    await held(list, 'contained {{words}}');
  }
  await expect(held('Todo', 'contained "Task B"')).rejects.toThrow(/: no \\(looked/);
});
test('two of one name', async ({ page }) => {
  await press('Twice');
  await page.waitForTimeout(700);
  await was('any "Twin" Text');
  await was('the 2nd "Twin" Text');
  await wasNot('the 3rd "Twin" Text');
  // Which of the two is meant nobody can tell; that none was seen is not so.
  await expect(pb('in the last minute, ensure the "Twin" Text was visible')).rejects.toThrow(/2 elements match/);
  await expect(pb('in the last minute, ensure the "Twin" Text was not visible')).rejects.toThrow(/no, it did/);
});
test('an element that is held', async ({ page }) => {
  await pb('save the 2nd Row as "bob"');
  await pb('save the 3rd Row as "twin"');
  await press('Save it');
  await page.waitForTimeout(700);
  // Its place in the list and its words are no longer what tells the two apart.
  await press('Sort');
  await was('{{bob}}');
  await was('the "Saving" Text in {{bob}}');
  await wasNot('the "Saving" Text in {{twin}}');
  await was('the 2nd Cell in {{bob}}', '"Saving"');
  await wasNot('the 2nd Cell in {{twin}}', '"Saving"');
  await pb('in {{bob}}, in the last minute, ensure the "Saving" Text was visible');
  await expect(pb('in {{twin}}, in the last minute, ensure the "Saving" Text was visible')).rejects.toThrow(/: no/);
  // A row told by its place is the one that stood there then.
  await pb('in the 2nd Row, in the last minute, ensure the "Saving" Text was visible');
  await expect(pb('in the 3rd Row, in the last minute, ensure the "Saving" Text was visible')).rejects.toThrow(/: no/);
  await pb('ensure the 2nd Cell in the 3rd Row is visible, then in the last minute, ensure it was "Saving"');
  await expect(pb('ensure the 2nd Cell in the 1st Row is visible, then in the last minute, ensure it was "Saving"')).rejects.toThrow(/: no/);
  await pb('save "Ann" as "word"');
  await expect(pb('ensure {{word}} was not visible')).rejects.toThrow(/{{word}} is a value/);
  // Gone, each is still the one it was.
  await press('Wipe');
  await was('{{bob}}');
  await was('the "Saving" Text in {{bob}}');
  await wasNot('the "Saving" Text in {{twin}}');
  await was('the "Saving" Text in the Row containing "Bob"');
});
test('a kept thing that is gone', async ({ page }) => {
  await pb('save the "Task A" List Item as "task", then save the 3rd Row as "bob", then save every Row as "rows"');
  await press('Move');
  await page.evaluate(() => document.getElementById('a')!.remove());
  await page.waitForTimeout(1500);
  for (const list of ['Todo', 'Done']) {
    await was('{{task}}', 'in the "' + list + '" List');
    await pb('in the last minute, ensure the "' + list + '" List contained {{task}}');
    await expect(pb('in the last minute, ensure the "' + list + '" List did not contain {{task}}')).rejects.toThrow(/no, it did/);
  }
  await was('{{task}}');
  await wasNot('{{task}}', 'visible', '1 second');
  await wasNot('{{task}}', 'in the "Done" List', '1 second');
  await pb('ensure {{task}} does not exist');
  // Of several kept together, each.
  await press('Wipe');
  await pb('in the last minute, ensure the "Staff" Table contained all of {{$all(rows)}}');
  await expect(pb('in the last minute, ensure the "Staff" Table did not contain any of {{$all(rows)}}')).rejects.toThrow(/no, it did/);
  await was('the "Ann" Cell in {{rows[0]}}');
  await wasNot('the "Ann" Cell in {{bob}}');
  // Gone with its page.
  await page.goto('https://shop.test/next');
  await was('{{task}}');
  await was('the "Idle" Cell in {{bob}}');
});
test('a kept thing drawn anew, and gone after', async ({ page }) => {
  const write = (...items) =>
    page.evaluate((items) => { document.getElementById('todo')!.innerHTML = items.map((x) => '<li>' + x + '</li>').join(''); }, items);
  await write('Milk', 'Bread');
  await pb('save the "Milk" List Item as "milk"');
  await write('Milk', 'Bread', 'Tea');
  await page.waitForTimeout(1500);
  await write('Bread', 'Tea');
  // Its own element went long before: it stood there in the one drawn for it.
  await was('{{milk}}', 'visible', '1 second');
  await page.waitForTimeout(1200);
  await wasNot('{{milk}}', 'visible', '1 second');
  await was('{{milk}}');
  // One that a line found again is followed from there on: the page gives it another name, and takes it out.
  await write('Tea', 'Bread');
  await pb('save the "Tea" List Item as "tea"');
  await write('Tea', 'Bread', 'Rice');
  await pb('ensure {{tea}} is visible');
  await page.evaluate(() => { document.getElementById('todo')!.firstElementChild!.textContent = 'Mint'; });
  await page.waitForTimeout(1200);
  await write('Bread', 'Rice');
  await was('{{tea}}', 'visible', '1 second');
  // Of two alike that are drawn anew nobody can tell which it was, and before that it is told.
  await write('Milk', 'Bread', 'Milk');
  await pb('save the 2nd "Milk" List Item as "second"');
  await write('Milk', 'Bread', 'Milk');
  await page.waitForTimeout(1200);
  for (const not of ['', 'not '])
    await expect(pb('in the last 1 second, ensure {{second}} was ' + not + 'visible')).rejects.toThrow(/cannot tell which/);
  await was('{{second}}');
});
test('what a field held', async ({ page }) => {
  await pb('select "Large" from the "Size" Dropdown');
  await pb('select "Small" from the "Size" Dropdown');
  await was('the "Size" Dropdown', '"Large"');
  await wasNot('the "Size" Dropdown', '"Huge"');
  await pb('click the "Sea" Radio');
  await was('the "Air" Radio', 'checked');
  await was('the "Sea" Radio', 'unchecked');
  await press('Fill');
  await page.waitForTimeout(700);
  await was('the "Name" Textbox', '"By script"');
  await was('the "Name" Textbox', 'empty');
  await wasNot('the "Name" Textbox', '"Cy"');
  // One that held a secret tells nothing of what it held, so nothing of what it did not.
  await pb('save "Zq7-secret" kept secret as "tok"');
  await pb('enter "{{tok}}" into the "Notes" Textbox');
  await pb('clear the "Notes" Textbox');
  for (const not of ['', 'not '])
    await expect(pb('in the last minute, ensure the "Notes" Textbox was ' + not + '"{{tok}}"')).rejects.toThrow(/cannot tell/);
  // The page goes as the last letter of a code is typed.
  await pb('enter "{{secret:CODE}}" into the "Code" Textbox');
  await pb('ensure the "Next page" Text is visible');
  await was('the "Todo" Heading');
  await was('the "Name" Textbox', '"By script"');
});
`,
  );
});
