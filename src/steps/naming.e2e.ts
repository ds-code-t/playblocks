// Naming an element on a real page: what is written finds exactly that element, read as a step reads
// it. The order of what is tried shows in what names each: a type and its name, a look, a container,
// a neighbour, and a position last; an element nothing names gets no words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { query, RECIPES, Snapshot } from '../snapshot/index.ts';
import { contextIn, likelyAct, nameElement, nameOfGone, stepSaying } from './naming.ts';
import './run.ts';

const edit = (n: number) =>
  `<tr><td>${n}</td><td>Ada ${n}</td><td><button aria-label="Edit"><svg width="16" height="16" class="bi bi-pencil"><rect width="16" height="16"/></svg></button></td></tr>`;
const PAGE = `<h1>Pay for your order</h1>
<form aria-label="Checkout"><label>Full name <input id="full"></label>
<label>Color <select id="color"><option>Red</option><option>Blue</option></select></label>
<label><input type="checkbox" id="agree"> Agree</label> <button id="pay">Pay</button></form>
<form aria-label="Refund"><button id="refund">Pay</button></form>
<a href="#help" id="help">Help</a>
<table aria-label="Orders"><tr><th>Id</th><th>Who</th><th></th></tr>${[1041, 1042, 1043].map(edit).join('')}</table>
<button id="save">Save</button><h3>Emails</h3><button id="keep">Save</button>
<div style="height:300px"></div><button id="x1">x</button><button id="x2">x</button>
<div id="block" style="width:40px;height:40px;background:red"></div>
<button id="braces">{{oops}}</button>`;

test('an element is named by words that find it alone, as a step reads them', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const snap = new Snapshot(await new BrowserDriver(page).snapshot(RECIPES.agent));
  const at = (css: string) => snap.byEl.get(snap.doc.querySelector(css)!)!;
  const named = (css: string, o = {}) => nameElement(snap, at(css), o);
  const want: [string, string | undefined, string | undefined, string?][] = [
    ['#full', 'the "Full name" Textbox', 'name', 'enter "Ada" into the "Full name" Textbox'],
    ['#color', 'the "Color" Dropdown', 'name', 'select "Ada" from the "Color" Dropdown'],
    ['#agree', 'the "Agree" Checkbox', 'name', 'click the "Agree" Checkbox'],
    ['h1', 'the "Pay for your order" Heading', 'name', 'ensure the "Pay for your order" Heading is visible'],
    ['#pay', 'the "Pay" Button in the "Checkout" Form', 'container'],
    ['#refund', 'the "Pay" Button in the "Refund" Form', 'container'],
    ['table', 'the "Orders" Table', 'name'],
    ['tr:nth-child(3) button', 'the Edit Button in the "1042" Row', 'container'],
    ['#save', 'the "Save" Button above the "Emails" Heading', 'neighbour'],
    ['#keep', 'the "Save" Button below the "Emails" Heading', 'neighbour'],
    ['#x2', 'the 2nd "x" Button', 'position'],
    ['#block', undefined, undefined],
  ];
  for (const [css, thing, by, step] of want) {
    const n = named(css);
    assert.deepEqual([n.thing, n.by], [thing, by], `${css}: ${JSON.stringify(n.tried)}`);
    if (!thing) continue;
    // The test itself, asked again: read by the grammar, it finds that element and no other.
    assert.deepEqual(
      query(snap, thing).map((m) => m.ref),
      [at(css).ref],
      thing,
    );
    if (step) assert.equal(stepSaying(likelyAct(at(css), n.type), thing, 'Ada'), step);
  }
  // What a type says of the moment names nothing: the element a click gave the focus, the tab open now
  // and the option chosen are named by what they are, so the step finds them once that has moved on.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div role="tablist" aria-label="Left"><button role="tab" aria-selected="true" id="tab1">Notes</button></div>
       <div role="tablist" aria-label="Right"><button role="tab" aria-selected="false" id="tab2">Notes</button></div>`,
    );
  });
  for (const [css, thing] of [
    ['#refund', 'the "Pay" Button in the "Refund" Form'],
    ['tr:nth-child(3) button', 'the Edit Button in the "1042" Row'],
    ['#x2', 'the 2nd "x" Button'],
    ['#tab1', 'the 1st "Notes" Tab'],
  ]) {
    await page.locator(css).focus();
    const now = new Snapshot(await new BrowserDriver(page).snapshot(RECIPES.agent));
    const n = now.byEl.get(now.doc.querySelector(css)!)!;
    assert.ok(n.el.hasAttribute('data-pb-focused'), css);
    const said = nameElement(now, n);
    assert.equal(said.thing, thing, JSON.stringify(said.tried));
  }

  // A name with a reference in it would be read as one: another word names the element.
  assert.doesNotMatch(named('#braces').thing ?? '', /\{\{/);

  // Inside a context, what is written is relative to it, and found there.
  const orders = contextIn(snap, ['fill in the order', 'in the "Orders" Table:']);
  assert.ok('scope' in orders && orders.scope?.ref === at('table').ref, JSON.stringify(orders));
  assert.equal(orders.in, 'in the "Orders" Table');
  assert.equal(
    named('tr:nth-child(3) button', { scope: orders.scope }).thing,
    'the Edit Button in the "1042" Row',
  );
  const checkout = contextIn(snap, ['in the "Checkout" Form:']);
  assert.ok('scope' in checkout);
  assert.equal(named('#pay', { scope: checkout.scope }).thing, 'the "Pay" Button');
  assert.deepEqual(contextIn(snap, ['in the "Nope" Table:']), {
    problem: 'the context finds nothing on this page: in the "Nope" Table',
  });
  assert.match(JSON.stringify(contextIn(snap, ['in the Form:'])), /finds 2 on this page/);

  // One that left the page with its action: its role and the name a person saw.
  assert.equal(nameOfGone('button', 'Send'), 'the "Send" Button');
  assert.equal(nameOfGone('button', ''), undefined);
});
