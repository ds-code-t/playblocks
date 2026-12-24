// Several things found by the phrase in front, gone through by a loop, a context or a phrase (`for all of them`,
// `in all of them`, `click all of them`), and so many of a set (`click 3 Buttons`), on a page that takes some of them
// away: for a moment, for good, out of sight, under a cover, among others just like them, or while a press waits for
// one. Each is done or left out and said so, or the line says why not. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { useGrammar } from './core.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/**
 * Four rows with two buttons each. `onPick` is what a press on Ada's `Pick` does besides, and `onKey` what a key does,
 * to `bo`, the second row, and `pick`, its button. `over(ms)` puts a sheet over that button, for good with no time.
 */
const page = (
  onKey: string,
  onPick = '',
  names = ['Ada', 'Bo', 'Cy', 'Di'],
) => `<style>td { border: 1px solid; } #sheet { position: absolute; background: #fff; }</style>
<script>const log = [];</script><button onclick="log.push('Stay')">Stay</button><table id="t"></table><script>
let names = ${JSON.stringify(names)};
const button = (n, does) => '<td><button onclick="' + does + '(\\'' + n + '\\')">' + (does === 'pick' ? 'Pick' : 'Oust') + '</button></td>';
const draw = () => { t.innerHTML = names.map((n) => '<tr><td>' + n + '</td>' + button(n, 'pick') + button(n, 'oust') + '</tr>').join(''); };
const away = (ms) => { t.innerHTML = ''; if (ms) setTimeout(draw, ms); };
const second = () => ({ bo: t.rows[1], pick: t.rows[1]?.querySelector('button') });
const over = (ms) => {
  const r = second().pick.getBoundingClientRect(), sheet = document.createElement('div');
  sheet.id = 'sheet'; sheet.textContent = 'Wait';
  for (const [k, v] of Object.entries({ left: r.x, top: r.y, width: r.width, height: r.height })) sheet.style[k] = v + 'px';
  document.body.append(sheet); if (ms) setTimeout(() => sheet.remove(), ms);
};
const goes = (ms) => setTimeout(() => second().bo.remove(), ms);
function pick(n) { log.push(n); const { bo, pick } = second(); if (n === 'Ada') { ${onPick} } }
function oust(n) { log.push(n); if (n === 'Ada') names = names.filter((x) => x !== 'Bo'); away(150); }
addEventListener('keydown', () => { const { bo, pick } = second(); ${onKey} });
draw();</script>`;

const PICKS = 'ensure every "Pick" Button is visible, then press "F9", then ';
const ROWS = 'ensure every Row is visible, then press "F9", then ';
/** Each way of going through `them`, where they are buttons to press. */
const THEM = [
  'click them',
  'click all of them',
  'for them, click it',
  'for all of them, click it',
  'for all of them as "one", click {{one}}',
  'tap them',
].map((x) => PICKS + x);
/** A phrase, a loop and a verb of the project's own on them. */
const FEW = [THEM[0]!, THEM[3]!, THEM[5]!];
/** The same where they are rows with a button in each. */
const IN_THEM = [
  'for all of them, click the "Pick" Button in it',
  'in all of them, click the "Pick" Button',
].map((x) => ROWS + x);
const LOOPS = ['for every "Pick" Button, click it', 'for every Row, click the "Pick" Button in it'];
const EVERY = ['click every "Pick" Button', ...LOOPS];
const EACH = 'Ada, Bo, Cy, Di';

interface Case {
  page: string;
  lines: string[];
  pressed: string;
  fails?: RegExp;
}
const OUT_OF_SIGHT = /1 of them is out of sight/;
const COVERED = /Button "Pick"\. The composite: .* is covered by .*"Wait"/;
const CASES: Case[] = [
  // Away for a moment as the loop begins: they are waited for, all of them.
  { page: page('away(400)'), lines: [...THEM, ...IN_THEM], pressed: EACH },
  {
    page: page("bo.style.display = 'none'; setTimeout(() => { bo.style.display = ''; }, 400)"),
    lines: THEM,
    pressed: EACH,
  },
  // For good: the line says so, but where it takes those that are there.
  {
    page: page('away()'),
    lines: THEM.slice(2, 5),
    pressed: '',
    fails: /each of the 4 found was gone by its turn/,
  },
  { page: page('away()'), lines: THEM.slice(0, 2), pressed: '', fails: /it was removed/ },
  { page: page('away()'), lines: [`${PICKS}for any of them, click it`], pressed: '' },
  // One that has left is left out; one out of sight stops the line before anything is pressed.
  { page: page('bo.remove()'), lines: [...THEM, ...IN_THEM], pressed: 'Ada, Cy, Di' },
  { page: page("bo.style.display = 'none'"), lines: [...THEM, ...IN_THEM], pressed: '', fails: OUT_OF_SIGHT },
  {
    page: page("bo.style.display = 'none'"),
    lines: [`${PICKS}for any of them, click it`],
    pressed: 'Ada, Cy, Di',
  },
  // What is said after them takes those that are so, once one is there.
  {
    page: page('away(400)'),
    lines: [`${ROWS}for all of them containing "Bo", click the "Pick" Button in it`],
    pressed: 'Bo',
  },
  // Two just like each other, drawn anew: nobody can tell which is which.
  {
    page: page('away(300)', '', ['Ada', 'Bo', 'Bo', 'Cy']),
    lines: FEW,
    pressed: '',
    fails: /it could be any of 2 elements/,
  },
  {
    page: page('', 'setTimeout(draw, 30)', ['Ada', 'Bo', 'Bo', 'Cy']),
    lines: FEW,
    pressed: 'Ada',
    fails: /it could be any of 2 elements|cannot be told apart/,
  },
  // Under a cover: waited for, and what stops the line says what is over it, before any other is pressed.
  { page: page('over(400)'), lines: [...FEW, PICKS + EVERY[0]], pressed: EACH },
  { page: page('over()'), lines: THEM.slice(0, 2), pressed: '', fails: COVERED },
  { page: page('over()'), lines: [THEM[3]!, PICKS + EVERY[0]], pressed: 'Ada', fails: COVERED },
  { page: page('', 'over()'), lines: FEW, pressed: 'Ada', fails: COVERED },
  {
    page: page('over()'),
    lines: ['hover over the "Pick" Button in the 2nd Row, then press "F9", then click it'],
    pressed: '',
    fails: COVERED,
  },
  // What is over it does not take it away for a wait, nor for a check of anything but that it shows.
  {
    page: page('over()'),
    lines: ['wait for them', 'wait for it', 'ensure they are enabled'].map((x) => PICKS + x),
    pressed: '',
  },
  { page: page('over()'), lines: [`${PICKS}ensure they are visible`], pressed: '', fails: /not visible/ },
  // One that goes while its press waits for it is as one that went before its turn.
  { page: page('', 'pick.disabled = true; goes(300)'), lines: [...FEW, ...EVERY], pressed: 'Ada, Cy, Di' },
  { page: page('', 'over(300); goes(300)'), lines: [THEM[4]!, EVERY[0]!], pressed: 'Ada, Cy, Di' },
  {
    page: page(
      '',
      'pick.disabled = true; goes(200); setTimeout(() => { pick.disabled = false; t.rows[0].after(bo); }, 400)',
    ),
    lines: [THEM[0]!, ...EVERY],
    pressed: EACH,
  },
  // Once something was done on it, or where the row it stood in is there still, the line stops.
  {
    page: page('', 'pick.disabled = true; goes(300)'),
    lines: [
      'for every "Pick" Button, hover over it, then click it',
      'for every "Pick" Button, save "x" as "last", then click it',
    ],
    pressed: 'Ada',
    fails: /was removed/,
  },
  {
    page: page('', 'pick.disabled = true; setTimeout(() => pick.remove(), 300)'),
    lines: [LOOPS[1]!],
    pressed: 'Ada',
    fails: /was removed/,
  },
  // One switched off for a moment is waited for by itself, not by the words that name them all.
  {
    page: page('', 'pick.disabled = true; setTimeout(() => { pick.disabled = false; }, 300)'),
    lines: [EVERY[0]!],
    pressed: EACH,
  },
  // So many of a set, and a set that `it` narrows, have their turns too: as many as the line says, or it stops.
  {
    page: page('', 'setTimeout(draw, 30)'),
    lines: ['click 3 "Pick" Buttons', 'for 3 "Pick" Buttons, click it'],
    pressed: 'Ada, Bo, Cy',
  },
  {
    page: page('', '', ['Ada', 'Bo', 'Cy']),
    lines: [
      'click 3 "Oust" Buttons',
      'for 3 "Oust" Buttons, click it',
      'in exactly 3 Rows, click the "Oust" Button',
    ],
    pressed: 'Ada, Cy',
    fails: /2 done, and it needs 3: the others were gone by their turn/,
  },
  {
    page: page(''),
    lines: ['ensure every Row is visible, then click every "Oust" Button in them'],
    pressed: 'Ada, Cy, Di',
  },
  // How often a loop over a set runs is what its how-many word says, in front of `of` too.
  {
    page: page(''),
    lines: ['for all of the "Nope" Buttons, click it'],
    pressed: '',
    fails: /there is nothing to repeat for/,
  },
  {
    page: page(''),
    lines: [
      'for any of the "Nope" Buttons, click it',
      'for none of the "Pick" Buttons, click it',
      'ensure every "Pick" Button is visible, then for none of them, click it',
    ],
    pressed: '',
  },
  {
    page: page('away(400)'),
    lines: ['press "F9", then for all of the "Pick" Buttons, click it'],
    pressed: EACH,
  },
  { page: page(''), lines: ['click the "Stay" Button, then for it, click it'], pressed: 'Stay, Stay' },
];

/** A button by itself, two called alike, two out of sight, one switched off, and one that takes the last away. */
const MIXED = `<script>const log = [];</script>${['Twin', 'Twin', 'Stay', 'Keep']
  .map((n) => `<button onclick="log.push('${n}')">${n}</button>`)
  .join('')}<button disabled>Off</button>
<button onclick="log.push('Fuse'); setTimeout(() => last.remove(), 500)">Fuse</button><button id="last">Last</button>
${['Ghost', 'Wisp'].map((n) => `<button style="display: none">${n}</button>`).join('')}`;
const LISTS: [line: string, pressed: string, fails?: RegExp][] = [
  // Of a list joined by `or`, the one that holds will do, wherever it stands.
  ['ensure the "Twin" Button or the "Stay" Button is enabled', ''],
  ['ensure the "Stay" Button or the "Twin" Button is enabled', ''],
  ['ensure the "Twin" Button or the "Stay" Button starts with "S"', ''],
  ['ensure the "Stay" Button or the "Twin" Button starts with "S"', ''],
  ['if the "Twin" Button or the "Stay" Button is enabled, click it', 'Stay'],
  // Where none of the others holds, or each has to, it has to say which.
  ['ensure the "Twin" Button or the "Off" Button is enabled', '', /2 elements match Button "Twin"/],
  ['ensure the "Twin" Button or the "Stay" Button starts with "K"', '', /2 elements match Button "Twin"/],
  ['ensure the "Twin" Button and the "Stay" Button start with "S"', '', /2 elements match Button "Twin"/],
  ['ensure exactly 1 of (the "Twin" Button and the "Stay" Button) starts with "S"', '', /2 elements match/],
  // `it` in a list is what the phrase in front was on, for a thing placed by it too.
  [
    'click the "Stay" Button, then click the 1st "Twin" Button and the 1st Button after it',
    'Stay, Twin, Keep',
  ],
  // What was waited for to be gone is no `it`.
  [
    'click the "Fuse" Button, then click the "Stay" Button, then wait for no "Last" Button, then click it',
    'Fuse, Stay, Stay',
  ],
  // Those a check found out of sight are not there to be pressed.
  [
    'ensure the "Ghost" Button and the "Wisp" Button are hidden, then click them',
    '',
    /2 of them are out of sight/,
  ],
];

async function opened(t: TestContext) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  useGrammar({
    words: [
      {
        key: 'tap',
        kind: 'verb',
        about: 'Presses it.',
        uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
        way: 'click it',
      },
    ],
  });
  t.after(async () => {
    useGrammar(undefined);
    clearLooseFlags();
    await browser.close();
  });
  const at = await browser.newPage();
  return {
    /** Run a line on a page anew: what it pressed, and how it failed. */
    async run(how: 'page' | 'session', html: string, line: string, mode: 'human' | 'full' = 'human') {
      await at.goto('about:blank');
      await at.setContent(html);
      const host = driverHost(new BrowserDriver(at), process.cwd(), at);
      const opts = { timeout: 800, mode };
      const failed = await withScope('test', 'them', () =>
        (how === 'page' ? runSentence(at, line, opts) : runOnDriver(host, line, opts)).then(
          () => undefined,
          (e) => (e as Error).message,
        ),
      );
      return { failed, pressed: ((await at.evaluate('log')) as string[]).join(', ') };
    },
  };
}

for (const how of ['page', 'session'] as const)
  test(`each of them has its turn, or the line says why not (${how})`, async (t) => {
    const { run } = await opened(t);
    const wrong: string[] = [];
    const all = [
      ...CASES.flatMap((c) => c.lines.map((line) => ({ ...c, line }))),
      ...LISTS.map(([line, pressed, fails]) => ({ page: MIXED, line, pressed, fails })),
    ];
    for (const { page: html, line, pressed: want, fails } of all) {
      const { failed, pressed } = await run(how, html, line);
      if (pressed !== want || !(fails ? fails.test(failed ?? '') : failed === undefined))
        wrong.push(`${line}\n    pressed "${pressed}", not "${want}": ${failed ?? 'it passed'}`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
    // A wait is for what a person sees; in full mode for what is there, but what is to go is gone once no one sees it.
    assert.match((await run(how, MIXED, 'wait for the "Ghost" Button')).failed ?? '', /did not appear/);
    for (const wait of ['wait for the "Ghost" Button', 'wait for no "Ghost" Button'])
      assert.equal((await run(how, MIXED, wait, 'full')).failed, undefined, wait);
  });

test('what is left out of them is said in the log', async (t) => {
  const dir = freshProject(t, {
    'left.spec.ts': `import { expect, test, pb } from 'playblocks';
const PAGE = ${JSON.stringify(page('bo.remove()'))};
const PICKS = 'ensure every "Pick" Button is visible, then press "F9", then ';
for (const line of ['click them', 'for all of them, click it', 'for any of them, click it'])
  test(line, async ({ page }) => {
    await page.setContent(PAGE);
    await pb(PICKS + line);
    expect(await page.evaluate('log.join()')).toBe('Ada,Cy,Di');
  });
test('steps under a loop are the test\\'s own: one that goes in its pass stops it', async ({ page }) => {
  await page.setContent(${JSON.stringify(page('', 'pick.disabled = true; goes(300)'))});
  let passes = 0;
  const loop = pb('for every "Pick" Button:', async () => {
    passes++;
    await pb('click it', { timeout: 1000 });
  });
  await expect(loop).rejects.toThrow(/was removed/);
  expect([passes, await page.evaluate('log.join()')]).toEqual([2, 'Ada']);
});
`,
  });
  const r = await runTests(dir, {});
  assert.equal(r.passed, 4, JSON.stringify(r).slice(0, 3000));
  const told = readdirSync(join(dir, 'playblocks-results'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .flatMap((f) =>
      readFileSync(join(dir, 'playblocks-results', f), 'utf8')
        .trim()
        .split('\n'),
    )
    .flatMap((l) => (JSON.parse(l) as { msg?: string }).msg ?? [])
    .filter((msg) => /of them is gone/.test(msg));
  assert.deepEqual(told.sort(), [
    'click it: 1 of them is gone; left out',
    'repeat: 1 of them is gone; skipped',
  ]);
});
