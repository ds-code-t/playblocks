// Every loop over a page's things, and `every`, on a list that is drawn again at each press: away for a moment,
// row by row, with a row gone for good, hidden, or with nothing that tells its rows. Each one is done, or the
// line says why not. In a test and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/** Rows with a button each, two where `two`; `words` are a row's own, and `act` is what a press does. */
const list = (
  act: string,
  { words = 'n', two = false } = {},
) => `<h1>Orders</h1><table id="t"></table><script>
  const log = [];
  let names = ['Ada', 'Bo', 'Cy', 'Di'], drawn = 0, run = 0;
  const button = (n) => '<button onclick="press(\\'' + n + '\\')">Pick</button>';
  const draw = (all = names) => {
    drawn++;
    t.innerHTML = all.map((n) => '<tr><td>' + ${words} + '</td><td>' + button(n)${two ? ' + button(n)' : ''} + '</td></tr>').join('');
  };
  const reload = (ms = 150) => { t.innerHTML = ''; setTimeout(draw, ms); };
  const byRow = () => {
    t.innerHTML = '';
    const me = ++run;
    const next = (k) => { if (me !== run) return; draw(names.slice(0, k)); if (k < names.length) setTimeout(next, 60, k + 1); };
    setTimeout(next, 100, 1);
  };
  const drop = (n) => { names = names.filter((x) => x !== n); };
  const hide = (n) => { for (const r of t.rows) if (r.cells[0].textContent === n) r.style.display = 'none'; };
  function press(n) { log.push(n); ${act}; }
  draw();</script>`;

const LOOP = 'for every Row, click the "Pick" Button in it';
const EVERY = 'click every "Pick" Button';
/** Each way of going through them. */
const ALL = [
  LOOP,
  'in every Row, click the "Pick" Button',
  EVERY,
  'for every "Pick" Button, click it',
  'save every Row as "rows", then for all of {{rows}}, click the "Pick" Button in it',
];
const EACH = 'Ada, Bo, Cy, Di';

interface Case {
  page: string;
  lines: string[];
  pressed: string;
  fails?: RegExp;
  /** How long a phrase waits, and the most the line may take (ms). */
  time?: number;
  most?: number;
}
const CASES: Case[] = [
  { page: list('reload()'), lines: ALL, pressed: EACH },
  // The press answers first, and the list goes a moment later.
  { page: list('setTimeout(reload, 40)'), lines: ALL, pressed: EACH },
  { page: list('byRow()'), lines: ALL, pressed: EACH },
  { page: list('draw()'), lines: ALL, pressed: EACH },
  // One that a press took away for good has one wait, and is left out; those after it have their turn.
  { page: list("if (n === 'Ada') drop('Bo'); reload()"), lines: ALL, pressed: 'Ada, Cy, Di', time: 900 },
  {
    page: list("if (n === 'Ada') drop('Bo'); if (n === 'Cy') drop('Di'); draw()"),
    lines: ALL,
    pressed: 'Ada, Cy',
    time: 900,
  },
  { page: list('names = []; draw()'), lines: ALL, pressed: 'Ada', time: 900, most: 2500 },
  { page: list('drop(n); draw()'), lines: ALL, pressed: EACH },
  // The first button of a row takes the row with it: one wait for the line, not one for each row.
  {
    page: list('drop(n); draw()', { two: true }),
    lines: ['for every Row, for every "Pick" Button in it, click it'],
    pressed: EACH,
    time: 2000,
    most: 6500,
  },
  // Out of sight is not gone.
  {
    page: list("if (n === 'Ada') hide('Bo')"),
    lines: ALL,
    pressed: 'Ada',
    fails: /2 of 4 is out of sight/,
    time: 500,
  },
  {
    page: list("if (n === 'Ada') { hide('Bo'); setTimeout(draw, 300); }"),
    lines: ALL,
    pressed: EACH,
  },
  // Drawn again with other words, a row is none of those there: nothing says which it is.
  {
    page: list('reload()', { words: "n + ' ' + drawn" }),
    lines: ALL.slice(0, 4),
    pressed: 'Ada',
    fails: /2 of 4 cannot be told apart/,
    time: 700,
  },
];

for (const how of ['page', 'session'] as const)
  test(`each of a list that is drawn again at each press has its turn (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const wrong: string[] = [];
    for (const { page: html, lines, pressed: want, fails, time = 5000, most = 60_000 } of CASES)
      for (const line of lines) {
        await page.goto('about:blank');
        await page.setContent(html);
        const host = driverHost(new BrowserDriver(page), process.cwd(), page);
        const from = Date.now();
        const failed = await withScope('test', 'list', async () =>
          (how === 'page'
            ? runSentence(page, line, { timeout: time })
            : runOnDriver(host, line, { timeout: time })
          ).then(
            () => undefined,
            (e) => (e as Error).message,
          ),
        );
        const took = Date.now() - from;
        const pressed = ((await page.evaluate('log')) as string[]).join(', ');
        const asSaid = fails ? fails.test(failed ?? '') : failed === undefined;
        if (pressed !== want || !asSaid || took > most)
          wrong.push(
            `${line}\n    on ${/function press.*/.exec(html)}\n    pressed "${pressed}", not "${want}", in ${took} ms: ${failed ?? 'it passed'}`,
          );
      }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });

test('the steps under a loop, and a repeat group, wait for each as the line does', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'list.spec.ts': `import { pb, repeat, test } from 'playblocks';
import { expect } from '@playwright/test';
const LIST = ${JSON.stringify(list('reload()'))};
const RENAMED = ${JSON.stringify(list('reload()', { words: "n + ' ' + drawn" }))};
const pressed = (page) => page.evaluate("log.join(', ')");

test('steps nested under a loop', async ({ page }) => {
  await page.setContent(LIST);
  await pb('for every Row:', async () => {
    await pb('click the "Pick" Button in it');
  });
  expect(await pressed(page)).toBe('${EACH}');
});
test('a repeat group', async ({ page }) => {
  await page.setContent(LIST);
  await repeat({ forEvery: 'Row', context: true }, async () => {
    await pb('click the "Pick" Button');
  });
  expect(await pressed(page)).toBe('${EACH}');
});
test('a repeat group whose rows come back with other words', async ({ page }) => {
  await page.setContent(RENAMED);
  await expect(repeat({ forEvery: 'Row', context: true }, async () => {
    await pb('click the "Pick" Button');
  })).rejects.toThrow(/2 of 4 cannot be told apart/);
});
`,
  });
  const r = await runTests(dir, {});
  assert.equal(r.passed, 3, JSON.stringify(r).slice(0, 3000));
});
