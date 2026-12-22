// An element a line has found stays that element: a page that draws its list again at each press does
// not lose it, a press that changes what it was told by leaves the rest of the line where it was, and one
// kept under a name is a place, a thing and a member of a loop wherever a line may say one, on a page and
// on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const rows = (names: string[], act: (s: string) => string) =>
  names
    .map(
      (n, i) =>
        `<tr><td>${n}</td><td>${i + 3}</td><td>${['Pick', 'More'].map((b) => `<button onclick="${act(`${b} ${n}`)}">${b}</button>`).join('')}</td></tr>`,
    )
    .join('');

/** Every press is noted, and 30 ms later the whole table is another one. */
const DRAWN = `<div id="t"></div><script>const log = [];
function draw() { t.innerHTML = '<table>' + ${JSON.stringify(rows(['Ada', 'Bo', 'Cy'], (s) => `act('${s}')`))} + '</table><input>'; }
function act(s) { log.push(s); setTimeout(draw, 30); }
draw();</script>`;
const STILL = `<p><button onclick="log.push('Top')">Top</button></p>
<table>${rows(['Ada', 'Bo', 'Cy', 'Di'], (s) => `log.push('${s}')`)}</table><script>const log = [];</script>`;

/** Lines, one after the other, with what they press: `Pick Ada, More Bo`, or how the last one fails. */
type Case = [lines: string[], pressed: string | RegExp];

const PICKS = 'Pick Ada, Pick Bo, Pick Cy';
const REDRAWN: Case[] = [
  [['for every Row as "r", click the "Pick" Button in {{r}}'], PICKS],
  [['in every Row, click the "Pick" Button'], PICKS],
  [['click every "Pick" Button'], PICKS],
  [['for every "Pick" Button, click it'], PICKS],
  [['ensure every "Pick" Button is visible, then click them'], PICKS],
  [['in the Row containing "Bo", click the "Pick" Button, then click the "More" Button'], 'Pick Bo, More Bo'],
  [
    ['in every Row, click the "Pick" Button, then click the "More" Button'],
    'Pick Ada, More Ada, Pick Bo, More Bo, Pick Cy, More Cy',
  ],
  [['click the "Pick" Button in the Row containing "Bo", then click it'], 'Pick Bo, Pick Bo'],
  [['click the 1st "Pick" Button, then enter "x" into the 1st Textbox'], 'Pick Ada'],
  [
    [
      'ensure the Row containing "Bo" is visible as "r"',
      'click the "Pick" Button in {{r}}',
      'click the "More" Button in {{r}}',
    ],
    'Pick Bo, More Bo',
  ],
];

const KEPT = [
  'ensure the Row containing "Bo" is visible as "r"',
  'ensure the Row containing "Cy" is visible as "q"',
];
const kept = (line: string, pressed: string | RegExp = ''): Case => [[...KEPT, line], pressed];
const NAMED: Case[] = [
  // The place a line looks in, in front of it, after its thing, and left out.
  kept('in {{r}}, click the "Pick" Button', 'Pick Bo'),
  kept('in {{r.live}}, click the "Pick" Button', 'Pick Bo'),
  kept('in {{r}}: click the "Pick" Button', 'Pick Bo'),
  kept('in {{r}} and in {{q}}, click every "Pick" Button', 'Pick Bo, Pick Cy'),
  kept('not in {{r}}, click every "Pick" Button', 'Pick Ada, Pick Cy, Pick Di'),
  kept('below {{r}}, click the 1st "Pick" Button', 'Pick Cy'),
  kept('click every "Pick" Button below {{r}}', 'Pick Cy, Pick Di'),
  kept('click the Button left of the "More" Button in {{r}}', 'Pick Bo'),
  // In a loop, and a loop in a loop.
  kept('for every Button in {{r}} as "b", click {{b}}', 'Pick Bo, More Bo'),
  kept('in {{r}}, for every Button, click it', 'Pick Bo, More Bo'),
  kept('for every Row below {{r}} as "x", click the "Pick" Button in {{x}}', 'Pick Cy, Pick Di'),
  // The thing itself, and what a check is told by it.
  kept('ensure {{r}} is a Row, then ensure {{r}} is the 2nd Row'),
  kept('ensure {{r}} is a Button', /is a Button/),
  kept('ensure {{r}} is the 3rd Row', /3rd Row/),
  kept('ensure {{r}} contains the "Pick" Button'),
  kept('ensure {{r}} contains the "Nope" Button', /Nope/),
  kept('ensure {{r}} and {{q}} are visible, then ensure {{r}} exists'),
  kept('ensure {{r}} is below the Row containing "Ada"'),
  kept('ensure the Row containing "Ada" is below {{r}}', /below/),
  kept('ensure the Cell containing "Bo" is in {{r}}'),
  kept('ensure the Cell containing "Ada" is in {{r}}', /Ada/),
  kept('ensure the 2nd Cell of {{r}} is "4"'),
  kept('ensure {{r}} is not visible', /visible/),
];

/** Orders, some of them open: Close changes the word in the row, and `then` is what the page does with it. */
const orders = (then: string, open = [1, 3]) => `<div id="t"></div><script>const log = [];
let all = [1, 2, 3].map((n) => ({ n, open: ${JSON.stringify(open)}.includes(n) }));
const button = (b, n) => '<button onclick="act(\\'' + b + '\\',' + n + ')">' + b + '</button>';
const row = ({ n, open }) => '<tr><td>Order ' + n + '</td><td>' + (open ? 'Open' : 'Closed') + '</td><td>' + button('Close', n) + button('Note', n) + '</td></tr>';
function draw() { t.innerHTML = '<table>' + all.map(row).join('') + '</table>'; }
function act(b, n) {
  log.push(b + ' ' + n);
  if (b !== 'Close') return;
  const [one, rows] = [all.find((x) => x.n === n), [...document.querySelectorAll('tr')]];
  one.open = false;
  ${then};
}
draw();</script>`;
const WORD = "rows[all.indexOf(one)].cells[1].textContent = 'Closed'";
const SORTED = 'all.sort((a, b) => b.open - a.open); draw()';
const TAKEN = 'all = all.filter((x) => x.open); draw()';

/** What the line was led by says something else once its first press is done. */
const LED: Case[] = [
  [
    ['in the 1st Row containing "Open", click the "Close" Button, then click the "Note" Button'],
    'Close 1, Note 1',
  ],
  [
    ['in the last Row containing "Open", click the "Close" Button, then click the "Note" Button'],
    'Close 3, Note 3',
  ],
  [['in a Row containing "Open", click the "Close" Button, then click the "Note" Button'], 'Close 1, Note 1'],
  [
    [
      'in the 1st Row containing "Open", click the "Close" Button, then if the 2nd Cell is "Closed", click the "Note" Button, else click the "Close" Button',
    ],
    'Close 1, Note 1',
  ],
  [
    ['in the 1st Row containing "Open", click the "Close" Button, then ensure the 2nd Cell is "Closed"'],
    'Close 1',
  ],
  [['in the 1st Row, click the "Close" Button, then click the "Note" Button'], 'Close 1, Note 1'],
  [
    ['in the 1st Row containing "Open": click the "Close" Button, then click the "Note" Button'],
    'Close 1, Note 1',
  ],
  [
    ['not in the 1st Row containing "Open", click the 1st "Close" Button, then click every "Note" Button'],
    /^Close 2, Note [23], Note [23]$/,
  ],
  [
    ['click the "Close" Button in the 1st Row containing "Open" as "r"', 'click the "Note" Button in {{r}}'],
    'Close 1, Note 1',
  ],
  [['click the "Close" Button in the 3rd Row, then click it'], 'Close 3, Close 3'],
];
const GONE: Case[] = [
  [
    ['in the 1st Row containing "Open", click the "Close" Button, then click the "Note" Button'],
    /Row "Order 1.*was removed/s,
  ],
  [
    ['in the 1st Row containing "Open", click the "Close" Button, then ensure the 2nd Cell is "Open"'],
    /no Cell was found/,
  ],
];

/** A panel the page draws anew, with another tree in it: what it is called, or its type, is all that says it is the same. */
const panel = (first: string, js: string) => `<div>${first}</div><script>const log = [];
const t = document.querySelector('div');
const put = (html, ms) => setTimeout(() => { t.innerHTML = html; }, ms);
const step = (n) => '<div role="dialog">' + '<p>'.repeat(n) + 'Step ' + n + ' <button onclick="log.push(' + n + '); t.innerHTML = \\'\\'; put(step(' + (n + 1) + '), 60)">Next</button></div>';
${js}</script>`;
const CART = '<section><header><h2>Cart</h2></header><button onclick="log.push(1)">Buy</button></section>';
const ANEW: [html: string, Case][] = [
  [
    panel('<section><div><h2>Cart</h2></div><p>Loading</p></section>', `put(\`${CART}\`, 300);`),
    [['in the Section containing "Cart", click the "Buy" Button'], '1'],
  ],
  [
    panel(
      `<section><h2>Cart</h2><button onclick="put(\`${CART.replaceAll('"', '&quot;')}\`, 60)">Refresh</button></section>`,
      '',
    ),
    [['in the "Cart" Section, click the "Refresh" Button, then click the "Buy" Button'], '1'],
  ],
  [
    panel('', 't.innerHTML = step(1);'),
    [['in the Dialog, click the "Next" Button, then click the "Next" Button'], '1, 2'],
  ],
];

/** A list whose last item comes to the top at each press. */
const TURNED = `<ul id="t"></ul><script>const log = [];
let names = ['Ada', 'Bo', 'Cy', 'Di', 'Ed'];
const draw = () => { t.innerHTML = names.map((n) => '<li>' + n + ' <button onclick="act(\\'' + n + '\\')">Pick</button></li>').join(''); };
function act(n) { log.push(n); names.unshift(names.pop()); draw(); }
draw();</script>`;
const TURNING: Case[] = [
  [['click the 3rd "Pick" Button, then click it'], 'Cy, Cy'],
  [['ensure the 3rd "Pick" Button is visible, then click it, then click it'], 'Cy, Cy'],
  [['click every "Pick" Button, then click it'], 'Ada, Bo, Cy, Di, Ed, Ed'],
];

/** After each press the table is another one again and again, so a press meets the moment of it. */
const RESTLESS = DRAWN.replace(
  'setTimeout(draw, 30)',
  'for (let ms = 10; ms < 250; ms += 12) setTimeout(draw, ms)',
);
const RESTLESSLY: Case[] = [
  ['click the "Pick" Button in {{r}}, then click the "More" Button in {{r}}'],
  ['in {{r}}, click the "Pick" Button, then click the "More" Button'],
].map(([line]) => [
  [`for every Row as "r", ${line}`],
  'Pick Ada, More Ada, Pick Bo, More Bo, Pick Cy, More Cy',
]);

for (const how of ['page', 'session'] as const)
  test(`an element found is the same one once the page is drawn again, and one kept is a place (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const runs = async (html: string, [lines, want]: Case) => {
      await page.goto('about:blank');
      await page.setContent(html);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const failed = await withScope('test', 'held', async () => {
        for (const [i, line] of lines.entries())
          try {
            await (how === 'page'
              ? runSentence(page, line, { timeout: 2000 })
              : runOnDriver(host, line, { timeout: 2000 }));
          } catch (e) {
            if (i < lines.length - 1 || typeof want === 'string') throw e;
            return [(e as PbError).message, (e as PbError).possibleCause].join('\n');
          }
      });
      const said = lines.at(-1);
      const pressed = ((await page.evaluate('log')) as string[]).join(', ');
      if (typeof want !== 'string') return assert.match(failed ?? pressed, want, said);
      assert.equal(pressed, want, said);
    };
    for (const c of REDRAWN) await runs(DRAWN, c);
    for (const c of NAMED) await runs(STILL, c);
    for (const then of [WORD, 'draw()', SORTED]) for (const c of LED) await runs(orders(then), c);
    const one = 'in the Row containing "Open", click the "Close" Button, then click the "Note" Button';
    await runs(orders(WORD, [2]), [[one], 'Close 2, Note 2']);
    for (const c of GONE) await runs(orders(TAKEN), c);
    for (const [html, c] of ANEW) await runs(html, c);
    for (const c of TURNING) await runs(TURNED, c);
    for (const c of RESTLESSLY) await runs(RESTLESS, c);
  });
