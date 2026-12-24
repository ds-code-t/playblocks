// Every loop over a page's things, and `every`, on a list that is drawn again at each press: away for a moment,
// row by row, with a row gone for good, hidden, called something else, or with nothing that tells its rows, and
// with the whole page loaded anew. Each one is done, or the line says why not. In a test and on a live session
// alike.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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
  let names = ['Ada', 'Bo', 'Cy', 'Di'], out = [], next = 'Ada', drawn = 0, run = 0;
  const button = (n) => '<button onclick="press(\\'' + n + '\\')">Pick</button>';
  const draw = (all = names) => {
    drawn++;
    t.innerHTML = all.filter((n) => !out.includes(n)).map((n) => '<tr><td>' + ${words} + '</td><td>' + button(n)${two ? ' + button(n)' : ''} + '</td></tr>').join('');
  };
  const reload = (ms = 150) => { t.innerHTML = ''; setTimeout(draw, ms); };
  const byRow = () => {
    t.innerHTML = '';
    const me = ++run;
    const next = (k) => { if (me !== run) return; draw(names.slice(0, k)); if (k < names.length) setTimeout(next, 60, k + 1); };
    setTimeout(next, 100, 1);
  };
  const away = (n, ms) => { out.push(n); draw(); setTimeout(() => { out = []; draw(); }, ms); };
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
  // Once Bo is gone for good, one that takes longer to load than those beside it stand has its turn at the end.
  {
    page: list("if (n === 'Ada') { drop('Bo'); draw(); } if (n === 'Cy') away('Di', 600)"),
    lines: ALL,
    pressed: 'Ada, Cy, Di',
    time: 900,
  },
  // Where the first takes them all away, or the list is away for longer than a phrase waits, the line says so,
  // but where it takes whatever is there.
  {
    page: list('names = []; draw()'),
    lines: ALL,
    pressed: 'Ada',
    fails: /2 of 4 is gone, and every other with it: 1 done/,
    time: 900,
    most: 2500,
  },
  {
    page: list('names = []; draw()'),
    lines: [
      'for any Row, click the "Pick" Button in it',
      'in any Row, click the "Pick" Button',
      'click any "Pick" Button',
      'save every Row as "rows", then for any of {{rows}}, click the "Pick" Button in it',
    ],
    pressed: 'Ada',
    time: 900,
    most: 2500,
  },
  { page: list('drop(n); draw()'), lines: ALL, pressed: EACH },
  {
    page: list('reload()'),
    lines: [
      'for the first 2 Rows, click the "Pick" Button in it',
      'save every Row as "rows", then for 2 of {{rows}}, click the "Pick" Button in it',
    ],
    pressed: 'Ada, Bo',
  },
  // The first button of a row takes the row with it: no wait for each row, but for the first, the last and the end.
  {
    page: list('drop(n); draw()', { two: true }),
    lines: [
      'for every Row, for every "Pick" Button in it, click it',
      'in every Row, for every "Pick" Button, click it',
    ],
    pressed: EACH,
    // Three waits, and two more where each row had one.
    time: 3000,
    most: 14_000,
  },
  // One whose first press has it load itself anew, slower than the others: its second button is back at the end.
  {
    page: list("if (n === 'Ada') { drop(n); draw(); } else if (n === 'Bo') away(n, 900)", { two: true }),
    lines: ['for every Row, for every "Pick" Button in it, click it'],
    pressed: 'Ada, Bo, Cy, Cy, Di, Di',
    fails: /2 of 2 came back once the line was past it/,
    time: 1500,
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
  // A list that marks the next one in its words: the row stands there, and may be the one meant.
  {
    page: list('next = names[names.indexOf(n) + 1]; draw()', { words: "(n === next ? 'Next: ' : '') + n" }),
    lines: ALL.slice(0, 4),
    pressed: 'Ada',
    fails: /2 of 4 cannot be told apart/,
    time: 700,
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

async function chrome(t: TestContext): Promise<Browser> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  return browser;
}

/** Run a line on a test's page or on a live session: what it stopped with. */
const run = (page: Page, how: 'page' | 'session', line: string, timeout: number) =>
  withScope('test', 'list', async () =>
    (how === 'page'
      ? runSentence(page, line, { timeout })
      : runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), line, { timeout })
    ).then(
      () => undefined,
      (e) => (e as Error).message,
    ),
  );

for (const how of ['page', 'session'] as const)
  test(`each of a list that is drawn again at each press has its turn (${how})`, async (t) => {
    const page = await (await chrome(t)).newPage();
    const wrong: string[] = [];
    for (const { page: html, lines, pressed: want, fails, time = 5000, most = 60_000 } of CASES)
      for (const line of lines) {
        await page.goto('about:blank');
        await page.setContent(html);
        const from = Date.now();
        const failed = await run(page, how, line, time);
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

test('each has its turn where a press loads the whole page anew, also a while after it', async (t) => {
  const done = "sessionStorage.log = [...(sessionStorage.log ? [sessionStorage.log] : []), n].join(', ')";
  const KINDS = {
    form: 'const go = (n) => { const f = document.createElement("form"); document.body.append(f); f.submit(); };',
    // The next press is given as the page goes, or waits for its button in the one that comes.
    slow: 'const go = () => fetch("/late").then(() => location.reload());',
  };
  const server = createServer((req, res) => {
    const kind = KINDS[new URL(req.url!, 'http://x').pathname.slice(1) as keyof typeof KINDS];
    res.setHeader('content-type', 'text/html');
    const page = list(`${done}; go(n)`).replace('const log = [];', `const log = []; ${kind ?? ''}`);
    setTimeout(() => res.end(kind ? page : ''), kind?.includes('fetch') || !kind ? 120 : 0);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const browser = await chrome(t);
  const wrong: string[] = [];
  for (const kind of Object.keys(KINDS))
    for (const line of [LOOP, EVERY, 'for every "Pick" Button, click it'])
      for (const how of ['page', 'session'] as const) {
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${port}/${kind}`);
        const failed = await run(page, how, line, 5000);
        // The last press loads the page once more: asked as it goes, it is asked again.
        const log = () => page.waitForLoadState().then(() => page.evaluate('sessionStorage.log'));
        const pressed = await log().catch(log);
        if (failed || pressed !== EACH) wrong.push(`${kind}, ${how}: ${line}: "${pressed}": ${failed}`);
        await page.close();
      }
  assert.deepEqual(wrong, []);
});

test('the steps under a loop, and a repeat group, wait for each as the line does', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'list.spec.ts': `import { pb, repeat, test } from 'playblocks';
import { expect } from '@playwright/test';
const LIST = ${JSON.stringify(list('reload()'))};
const RENAMED = ${JSON.stringify(list('reload()', { words: "n + ' ' + drawn" }))};
const BO_GOES = ${JSON.stringify(list("if (n === 'Ada') { drop('Bo'); draw(); } if (n === 'Cy') away('Di', 600)"))};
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
test('a row that is gone, and one that comes at the end', async ({ page }) => {
  await page.setContent(BO_GOES);
  const nth = [];
  const ran = await repeat({ forEvery: 'Row', context: true }, async ({ pass }) => {
    nth.push(pass);
    await pb('click the "Pick" Button');
  });
  expect([await pressed(page), nth, ran]).toEqual(['Ada, Cy, Di', [1, 3, 4], 3]);
  await page.goto('about:blank');
  await page.setContent(BO_GOES);
  await pb('click every "Pick" Button');
  expect(await pressed(page)).toBe('Ada, Cy, Di');
});
test('a repeat group of which none is there by its turn', async ({ page }) => {
  // The list empties itself as the group's title is asked for: its rows are found by then, and none had its turn.
  const emptied = async (over) => {
    await page.goto('about:blank');
    await page.setContent(LIST);
    const title = { get: () => (page.evaluate('names = []; draw()'), 'each row') };
    return repeat(Object.defineProperties({ ...over, context: true }, { title }), () =>
      pb('click the "Pick" Button'),
    );
  };
  await expect(emptied({ forEvery: 'Row' })).rejects.toThrow(/each of the 4 found was gone by its turn/);
  expect(await emptied({ forAny: 'Row' })).toBe(0);
});
`,
  });
  const r = await runTests(dir, {});
  assert.equal(r.passed, 5, JSON.stringify(r).slice(0, 3000));
  // One that is gone is told, once it is, and not one that comes at the end: a warning, but where any will do.
  const told = readdirSync(join(dir, 'playblocks-results'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .flatMap((f) =>
      readFileSync(join(dir, 'playblocks-results', f), 'utf8')
        .trim()
        .split('\n'),
    )
    .map((l) => JSON.parse(l) as { msg?: string; lvl?: string })
    .flatMap(({ msg = '', lvl }) => (/is gone;/.test(msg) ? [`${lvl ?? 'info'} ${msg}`] : []));
  const none = [1, 2, 3, 4].map((k) => `repeat: item ${k} of 4 is gone; skipped`);
  assert.deepEqual(
    told.sort(),
    [
      ...none.map((x) => `info ${x}`),
      'warn every: element 2 of 4 is gone; skipped',
      ...[none[1]!, ...none].map((x) => `warn ${x}`),
    ].sort(),
  );
});
