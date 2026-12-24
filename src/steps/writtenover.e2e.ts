// The next one of a kind is not the one a line was in: written into the same element, as React, Vue and Angular do
// where one component shows another order (a page, a card, a dialog, a row and a list item with no key), or drawn
// anew in its place. And what changes in place while it stays the same one: a state, a count, a name edited, a
// panel that folds, a page that loads.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { phraseIn } from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { ledTo } from './led.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { hold } from './pagefind.ts';
import { runSentence } from './run.ts';

type Case = [lines: string[], want: string | RegExp];

/**
 * Orders shown by one component each, written into the elements that are there: `shape` is one order's markup, its
 * texts by their class, `ms` how long after a press the page writes (-1 at once, in the press itself).
 */
const queue = (shape: string, many: number, ms: number, around = 'div') => `<${around} id="t"></${around}>
<script>const log = [];
const orders = [12, 13, 14, 15, 16].map((n, i) => ({ n, who: ['Ann', 'Bob', 'Cid', 'Dee', 'Eve'][i], state: i % 2 ? 'Paid' : 'Open' }));
t.innerHTML = ${JSON.stringify(shape)}.repeat(${many});
const all = [...t.querySelectorAll('.one')];
const write = () => all.forEach((one, i) => { for (const k of ['n', 'who', 'state']) { const e = one.querySelector('.' + k); if (e) e.textContent = orders[i] ? orders[i][k] : ''; } });
t.onclick = (e) => {
  const i = all.indexOf(e.target.closest('.one'));
  if (i < 0 || e.target.tagName !== 'BUTTON') return;
  log.push(e.target.textContent + ' ' + orders[i].n);
  if (e.target.textContent !== 'Approve') return;
  orders.splice(i, 1);
  ${ms < 0 ? 'write()' : `setTimeout(write, ${ms})`};
};
write();</script>`;
const TEXTS = '<p class="who"></p><p class="state"></p>';
const PRESS = '<button>Approve</button><button>Note</button>';
const SHAPES: Record<string, [thing: string, shape: string, many: number, around?: string]> = {
  section: ['Section', `<section class="one"><h2>Order <i class="n"></i></h2>${TEXTS}${PRESS}</section>`, 1],
  card: ['Card', `<div class="one card"><h2>Order <i class="n"></i></h2>${TEXTS}${PRESS}</div>`, 1],
  bare: ['Card', `<div class="one card"><p>Order <i class="n"></i></p>${TEXTS}${PRESS}</div>`, 1],
  dialog: [
    'Dialog',
    `<div class="one" role="dialog"><h2>Order <i class="n"></i></h2>${TEXTS}${PRESS}</div>`,
    1,
  ],
  row: [
    'Row',
    `<tr class="one"><td>Order <i class="n"></i></td><td class="who"></td><td class="state"></td><td>${PRESS}</td></tr>`,
    3,
    'table',
  ],
  item: [
    'List Item',
    `<li class="one"><b>Order <i class="n"></i></b> <span class="who"></span> ${PRESS}</li>`,
    3,
    'ul',
  ],
};
const over = (thing: string): Case[] => [
  [
    [`in the ${thing} containing "Order 12", click the "Approve" Button, then click the "Note" Button`],
    'Approve 12',
  ],
  [[`click the "Approve" Button in the ${thing} containing "Order 12", then click it`], 'Approve 12'],
  [
    [
      `save the ${thing} containing "Order 12" as "o"`,
      'click the "Approve" Button in {{o}}',
      'click the "Note" Button in {{o}}',
    ],
    'Approve 12',
  ],
];

/** One thing whose texts are written in place: `next` says what each press makes of them, and `log` what was pressed. */
const one = (html: string, next: string) => `${html}<script>const log = [];
const $ = (s) => document.querySelector(s);
const say = (s, t) => { $(s).textContent = t; };
document.addEventListener('click', (e) => { const b = e.target; if (b.tagName !== 'BUTTON') return; log.push(b.textContent); (${next})(b.textContent, b); });</script>`;
const two = (place: string, a: string, b: string): string =>
  `in ${place}, click the "${a}" Button, then click the "${b}" Button`;
const rows = (all: string[][], more = '') =>
  `<table>${all.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}<td><button>Go</button> <button>Note</button></td></tr>`).join('')}</table>
<script>const log = []; const all = ${JSON.stringify(all)};
const trs = [...document.querySelectorAll('tr')];
const write = () => trs.forEach((tr, i) => { if (all[i]) all[i].forEach((c, k) => { tr.children[k].textContent = c; }); else tr.remove(); });
document.addEventListener('click', (e) => { if (e.target.tagName !== 'BUTTON') return; const i = trs.indexOf(e.target.closest('tr')); log.push(e.target.textContent + ' ' + all[i][0]); if (e.target.textContent === 'Go') { ${more}; write(); } });</script>`;

/** What changes in place while it stays the same one, and goes on. */
const STAYS: Record<string, [html: string, Case]> = {
  'a state in front of a name': [
    one(
      '<div class="card"><p id="s">Open</p><p>Pears</p><button>Close</button><button>Note</button></div>',
      "() => say('#s', 'Closed')",
    ),
    [[two('the Card containing "Open"', 'Close', 'Note')], 'Close, Note'],
  ],
  'a number and its price': [
    one(
      '<div class="card"><b id="n">1</b> <i id="p">€4.00</i> <button>More</button></div>',
      "() => { say('#n', '2'); say('#p', '€8.00'); }",
    ),
    [['click the "More" Button in the 1st Card, then click it'], 'More, More'],
  ],
  'a count in a heading, and what it counts': [
    one(
      '<div class="card"><h2 id="h">Cart (1)</h2><p id="p">1 thing</p><button>More</button></div>',
      "() => { say('#h', 'Cart (2)'); say('#p', '2 things'); }",
    ),
    [['click the "More" Button in the Card containing "1 thing", then click it'], 'More, More'],
  ],
  'a heading that follows a field': [
    `<section><h2 id="h">Untitled</h2><label>Name <input oninput="h.textContent = this.value"></label><button onclick="log.push(h.textContent)">Save</button></section><script>const log = [];</script>`,
    [
      ['in the "Untitled" Section, enter "Pears" into the "Name" Textbox, then click the "Save" Button'],
      'Pears',
    ],
  ],
  'a panel that folds': [
    one(
      '<section><h2>More</h2><button>Fold</button><div id="b"><p>One</p><p>Two</p></div></section>',
      "() => { $('#b').hidden = !$('#b').hidden; }",
    ),
    [[two('the "More" Section', 'Fold', 'Fold')], 'Fold, Fold'],
  ],
  'a page that loads': [
    one(
      '<section><h2>Order 12</h2><p>Ann</p><button>Reload</button><button>Note</button></section>',
      "(t) => { if (t !== 'Reload') return; const was = $('section').innerHTML; $('section').innerHTML = '<p>Loading</p>'; setTimeout(() => { $('section').innerHTML = was; }, 300); }",
    ),
    [
      [
        'save the Section containing "Order 12" as "s"',
        'click the "Reload" Button in {{s}}',
        'click the "Note" Button in {{s}}',
      ],
      'Reload, Note',
    ],
  ],
  'a wizard told by its type': [
    one(
      '<div role="dialog"><h2 id="h">Step 1</h2><p id="p">Your name</p><button>Next</button></div>',
      "() => { say('#h', 'Step 2'); say('#p', 'Your address'); }",
    ),
    [
      [
        'in the Dialog, click the "Next" Button, then click the "Next" Button',
        'click the "Next" Button in the Dialog, then click it',
      ],
      'Next, Next, Next, Next',
    ],
  ],
  'a list told by words that stay': [
    one(
      '<div class="card"><h2 id="h">12 results</h2><p id="p">Page 1 of 3</p><p>Sizes</p><button>Small</button><button>Large</button></div>',
      "() => { say('#h', '5 results'); say('#p', 'Page 1 of 1'); }",
    ),
    [[two('the Card containing "Sizes"', 'Small', 'Large')], 'Small, Large'],
  ],
  'a message': [
    `<div role="alert"><b id="h">Saving</b><p id="p">Please wait</p></div><script>const log = []; setTimeout(() => { h.textContent = 'Saved'; p.textContent = 'All is well'; }, 400);</script>`,
    [['wait for the Alert, then ensure it contains "Saved"'], ''],
  ],
  'a name edited in its row': [
    rows(
      [
        ['Ann', 'Open'],
        ['Bob', 'Open'],
      ],
      "all[i][0] = 'Anna'",
    ),
    [[two('the Row containing "Ann"', 'Go', 'Note')], 'Go Ann, Note Anna'],
  ],
  'a row whose fields are all edited': [
    rows(
      [
        ['Ann', 'Open'],
        ['Bob', 'Paid'],
      ],
      '',
    ).replace(
      '{ ; write(); }',
      `{ const cells = [...trs[i].children].slice(0, 2);
        if (!cells[0].querySelector('input')) cells.forEach((c, k) => { c.innerHTML = '<label>' + ['Name', 'State'][k] + ' <input value="' + c.textContent + '"></label>'; });
        else { all[i] = cells.map((c) => c.querySelector('input').value); write(); } }`,
    ),
    [
      [
        'in the 1st Row, click the "Go" Button, then set the "Name" Textbox to "Eve", then set the "State" Textbox to "Shut", then click the "Go" Button, then click the "Note" Button',
      ],
      'Go Ann, Go Ann, Note Eve',
    ],
  ],
  'two states that change places': [
    rows(
      [
        ['Open', 'Pears'],
        ['Shut', 'Plums'],
      ],
      "all[0][0] = 'Shut'; all[1][0] = 'Open'",
    ),
    [[two('the Row containing "Open"', 'Go', 'Note')], 'Go Open, Note Shut'],
  ],
};

/** What is another by then though something of it stays, or is found in another element. */
const ANOTHER: Record<string, [html: string, Case, stops?: true]> = {
  'a wizard told by its first step': [
    STAYS['a wizard told by its type']![0],
    [[two('the "Step 1" Dialog', 'Next', 'Next')], 'Next'],
    true,
  ],
  'an order with words that every order has': [
    one(
      '<section><h1 id="h">Order 12</h1><dl><dt>Customer</dt><dd id="w">Ann</dd></dl><p>Look at it with care.</p><a href="#">All orders</a><button>Approve</button><button>Note</button></section>',
      "() => { say('#h', 'Order 13'); say('#w', 'Bob'); }",
    ),
    [[two('the Section containing "Order 12"', 'Approve', 'Note')], 'Approve'],
    true,
  ],
  'an order that comes after a while of loading': [
    one(
      '<section><h2>Order 12</h2><p>Ann</p><button>Next</button><button>Note</button></section>',
      "() => { const was = $('section').innerHTML; $('section').innerHTML = '<p>Loading</p>'; setTimeout(() => { $('section').innerHTML = was.replace('12', '13').replace('Ann', 'Bob'); }, 300); }",
    ),
    [
      [
        'save the Section containing "Order 12" as "s"',
        'click the "Next" Button in {{s}}',
        'click the "Note" Button in {{s}}',
      ],
      'Next',
    ],
    true,
  ],
  'a row like the next one but for its name': [
    rows(
      [
        ['Ann', 'Open'],
        ['Bob', 'Open'],
        ['Cid', 'Open'],
      ],
      'all.splice(i, 1)',
    ),
    [[two('the Row containing "Ann"', 'Go', 'Note')], 'Go Ann'],
    true,
  ],
  'a row that has moved': [
    rows(
      [
        ['Ann', 'Open'],
        ['Bob', 'Open'],
        ['Cid', 'Open'],
      ],
      'all.reverse()',
    ),
    [[two('the Row containing "Ann"', 'Go', 'Note')], 'Go Ann, Note Ann'],
  ],
  'one in front of it': [
    rows(
      [
        ['Ann', 'Open'],
        ['Bob', 'Open'],
      ],
      "all.unshift(['Zoe', 'Open']); all.pop()",
    ),
    [
      [
        'click the "Go" Button in the 1st Row, then click the "Note" Button in {{r}}'.replace(
          ', then click the "Note" Button in {{r}}',
          '',
        ),
        'ensure the 1st Row contains "Zoe"',
      ],
      'Go Ann',
    ],
  ],
  'each of a list that the press takes from it': [
    rows(
      [
        ['Ann', 'Open'],
        ['Bob', 'Open'],
        ['Cid', 'Paid'],
        ['Dee', 'Open'],
      ],
      'all.splice(i, 1)',
    ),
    [['for every Row as "r", click the "Go" Button in {{r}}'], 'Go Ann, Go Bob, Go Cid, Go Dee'],
  ],
};

/** Rows, cards and pages drawn anew at each press, `next` what they are then: another in the place of the one before. */
const anew = (
  all: string[][],
  one: string,
  next: string,
  around = 'div',
) => `<${around} id="t"></${around}><script>const log = [];
let all = ${JSON.stringify(all)};
const draw = () => { t.innerHTML = all.map((r) => ${one}).join(''); };
document.addEventListener('click', (e) => { if (e.target.tagName !== 'BUTTON') return; const i = [...t.children].findIndex((x) => x.contains(e.target)); log.push(e.target.textContent + ' ' + all[i].join(' ')); (${next})(i); });
draw();</script>`;
const DAYS = anew(
  [
    ['12 Dec', 'Pears'],
    ['13 Dec', 'Figs'],
  ],
  `'<div role="row"><span role="cell">' + r.join('</span><span role="cell">') + '</span><button>OK</button><button>Note</button></div>'`,
  "(i) => { all.splice(i, 1); all.push(['12 Dec', 'Plums']); draw(); }",
);
const PRODUCT = (attr: string) =>
  anew(
    [['Pears'], ['Plums']],
    `'<div class="card" ${attr}><p>New</p><p>' + r[0] + '</p><button>OK</button></div>'`,
    '() => { all.shift(); draw(); }',
  ).replace('all.map', 'all.slice(0, 1).map');
const LOADS = anew(
  [
    ['Ann', 'Open'],
    ['Bo', 'Open'],
  ],
  `'<div role="row"><span role="cell">' + r.join('</span><span role="cell">') + '</span><button>OK</button><button>Note</button></div>'`,
  "() => { t.innerHTML = '<p>Loading</p>'; setTimeout(draw, 500); }",
);
const DRAWN_ANEW: Record<string, [html: string, Case, stops?: true]> = {
  'a row named by its place, and the next one of that day': [
    DAYS,
    [[two('the 1st Row', 'OK', 'Note')], 'OK 12 Dec Pears'],
    true,
  ],
  'a button in it': [
    DAYS,
    [['click the "OK" Button in the 1st Row, then click it'], 'OK 12 Dec Pears'],
    true,
  ],
  'a row kept by its place': [
    DAYS,
    [
      ['save the 1st Row as "r"', 'click the "OK" Button in {{r}}', 'click the "Note" Button in {{r}}'],
      'OK 12 Dec Pears',
    ],
    true,
  ],
  'a card by one test id for all': [
    PRODUCT('data-testid="product-card"'),
    [[two('the Card containing "Pears"', 'OK', 'OK')], 'OK Pears'],
    true,
  ],
  'one kept by its place while the page loads': [
    LOADS,
    [
      ['save the 2nd Row as "d"', 'click the "OK" Button in {{d}}', 'click the "Note" Button in {{d}}'],
      'OK Bo Open, Note Bo Open',
    ],
  ],
  'each row of a loop while the page loads': [
    LOADS,
    [
      ['for every Row as "r": click the "OK" Button in {{r}}; click the "Note" Button in {{r}}'],
      'OK Ann Open, Note Ann Open, OK Bo Open, Note Bo Open',
    ],
  ],
  'a button in a box with its own id, where another says the same': [
    anew(
      [['a1']],
      `'<div class="card" id="' + r[0] + '"><p>New</p><button>OK</button></div>'`,
      "() => { all = [['a1'], ['b2']]; draw(); }",
    ),
    [['click the "OK" Button in the Card containing "New", then click it'], 'OK a1, OK a1'],
  ],
};

for (const how of ['page', 'session'] as const)
  test(`the next one in the place of another is not it, and what changes in place is (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    /** What was pressed, and what the last line failed with. */
    const runs = async (html: string, lines: string[], timeout: number) => {
      await page.goto('about:blank');
      await page.setContent(html);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const failed = await withScope('test', 'over', async () => {
        for (const [i, line] of lines.entries())
          try {
            await (how === 'page'
              ? runSentence(page, line, { timeout })
              : runOnDriver(host, line, { timeout }));
          } catch (e) {
            if (i < lines.length - 1) throw e;
            return [(e as PbError).message, (e as PbError).possibleCause].join('\n');
          }
      });
      return { failed, pressed: ((await page.evaluate('log')) as string[]).join(', ') };
    };
    const wrong: string[] = [];
    const tried = async (
      name: string,
      html: string,
      [lines, want]: Case,
      stops: boolean,
      timeout: number,
    ) => {
      const { failed, pressed } = await runs(html, lines, timeout).catch((e: Error) => ({
        failed: `an earlier line: ${e.message}`,
        pressed: '',
      }));
      if (pressed !== want || !!failed !== stops) wrong.push(`${name}: ${pressed}; ${failed}`);
    };
    // Written in the press itself, and a moment after it.
    for (const [name, [thing, shape, many, around]] of Object.entries(SHAPES))
      for (const [k, c] of over(thing).entries())
        await tried(`${name} ${k}`, queue(shape, many, [-1, 25][k % 2]!, around), c, true, 600);
    for (const [name, [html, c]] of Object.entries(STAYS)) await tried(name, html, c, false, 2000);
    for (const [name, [html, c, stops]] of [...Object.entries(ANOTHER), ...Object.entries(DRAWN_ANEW)])
      await tried(name, html, c, !!stops, stops ? 600 : 2000);
    assert.deepEqual(wrong, []);
    if (how === 'session') return;
    // Written between the look that found it and the hold on it: it is not held, and is looked for anew.
    await page.goto('about:blank');
    await page.setContent(queue(SHAPES.section![1], 1, -1));
    const { snap, driver } = await pageFrame(page);
    const ok = snap.nodes.find((n) => n.role === 'button')!;
    const section = snap.byEl.get(ok.el.closest('section')!)!;
    ledTo(ok, () => [{ el: ok.el }, { el: section.el, words: [phraseIn(snap, section, 'Order 12')!] }]);
    const held = await hold(page, snap, driver, ok);
    assert.equal(await held.count(), 1);
    await page.evaluate('orders.shift(); write()');
    assert.equal(await held.count(), 0);
    await assert.rejects(hold(page, snap, driver, ok), { code: 'E_STALE_REF' });
    // The next one of those beside it drawn with it, so too.
    await page.setContent('<div><button>Edit</button><button>Copy</button><button>Delete</button></div>');
    const bar = await pageFrame(page);
    const copy = bar.snap.nodes.find((n) => n.name === 'Copy')!;
    const kept = await hold(page, bar.snap, bar.driver, copy);
    assert.equal(await kept.count(), 1);
    await page.evaluate("[...document.querySelectorAll('button')][1].textContent = 'Delete'");
    await page.evaluate("[...document.querySelectorAll('button')][2].remove()");
    assert.equal(await kept.count(), 0);
    await assert.rejects(hold(page, bar.snap, bar.driver, copy), { code: 'E_STALE_REF' });
    // Of several that say the same the hold goes on with the one beside its label, also where its own element went.
    const tag = (t: string) => `<span>${t} <button>x</button></span>`;
    for (const [labels, now] of [
      [
        ['red', 'blue'],
        ['pink', 'red', 'blue'],
      ],
      [['red', 'blue'], ['blue']],
    ] as const) {
      await page.setContent(`<div>${labels.map(tag).join('')}</div>`);
      const tags = await pageFrame(page);
      const blue = tags.snap.nodes.filter((n) => n.role === 'button')[1]!;
      const its = await hold(page, tags.snap, tags.driver, blue);
      await page.evaluate((all) => {
        const [bar] = document.querySelectorAll('div');
        for (const [i, t] of all.entries())
          (bar!.children[i] ?? bar!.appendChild(bar!.children[0]!.cloneNode(true))).firstChild!.nodeValue =
            `${t} `;
        while (bar!.children.length > all.length) bar!.lastElementChild!.remove();
      }, now);
      assert.equal(
        await its.evaluate((e) => e.previousSibling!.nodeValue, undefined, { timeout: 2000 }),
        'blue ',
      );
    }
    // Slots show what stands in another order in the page: each is itself all the same.
    await page.setContent('<x-bar><button slot="a"></button><button></button></x-bar>');
    await page.evaluate(
      `document.querySelector('x-bar').attachShadow({ mode: 'open' }).innerHTML = '<p><slot></slot><slot name="a"></slot></p>'`,
    );
    const slots = await pageFrame(page);
    for (const n of slots.snap.nodes.filter((x) => x.role === 'button'))
      assert.equal(await (await hold(page, slots.snap, slots.driver, n)).count(), 1);
  });
