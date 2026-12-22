// An element a line has found stays that element: a page that draws its list again at each press does
// not lose it, and one kept under a name is a place, a thing and a member of a loop wherever a line
// may say one, on a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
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
            return (e as Error).message;
          }
      });
      const said = lines.at(-1);
      if (typeof want !== 'string') return assert.match(failed ?? 'it passed', want, said);
      assert.equal(((await page.evaluate('log')) as string[]).join(', '), want, said);
    };
    for (const c of REDRAWN) await runs(DRAWN, c);
    for (const c of NAMED) await runs(STILL, c);
  });
