// A context that says how many of it there are (`in exactly 3 "A" Groups, …`): the rest of the line is done in
// each there is, once there are as many as it says, and in none where there are more or fewer. `any` takes each
// there is, and a plural alone asks for two. A name after the context is each one's in its turn. After a thing,
// a place says where that one thing is, so in several at once it is nowhere, and the failure says so.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(async () => {
  clearLooseFlags();
  await browser?.close();
});

const group = (name: string, k: number) =>
  `<fieldset><legend>${name}</legend><button onclick="told.textContent += '${name}${k} '">Go</button></fieldset>`;
/** So many groups `A`, `late` more of them a moment after, and one group `B`. */
const groups = (n: number, late = 0) => `<title>Boxes</title><main>${Array.from({ length: n }, (_, i) =>
  group('A', i + 1),
).join('')}</main>${group('B', 1)}<p id="told"></p><script>
  setTimeout(() => { for (let k = 1; k <= ${late}; k++)
    document.querySelector('main').insertAdjacentHTML('beforeend',
      '<fieldset><legend>A</legend><button onclick="told.textContent += \\'A' + (${n} + k) + ' \\'">Go</button></fieldset>') }, 500);
</script>`;

/** What each line does over so many groups: what it presses, or why it does not. */
const LINES: [line: string, there: number, does: string | RegExp][] = [
  ['in exactly 3 "A" Groups, click the "Go" Button', 3, 'A1 A2 A3'],
  ['in exactly 3 "A" Groups, click the "Go" Button', 1, /exactly 3 Group "A": 1 found, and it needs 3/],
  ['in exactly 2 "A" Groups, click the "Go" Button', 3, /3 found, and there are to be exactly 2/],
  ['in exactly 1 "A" Group, click the "Go" Button', 1, 'A1'],
  ['in exactly 1 "A" Group, click the "Go" Button', 2, /2 found, and there are to be exactly 1/],
  ['in exactly 2 "A" Groups within 1, click the "Go" Button', 3, 'A1 A2 A3'],
  ['in at least 2 "A" Groups, click the "Go" Button', 3, 'A1 A2 A3'],
  ['in at least 2 "A" Groups, click the "Go" Button', 1, /1 found, and it needs 2/],
  ['in at most 2 "A" Groups, click the "Go" Button', 2, 'A1 A2'],
  ['in at most 2 "A" Groups, click the "Go" Button', 3, /3 found, and there are to be at most 2/],
  ['in at most 2 "A" Groups, click the "Go" Button', 0, ''],
  ['in any "A" Group, click the "Go" Button', 2, 'A1 A2'],
  ['in any "A" Group, click the "Go" Button', 0, ''],
  ['in every "A" Group, click the "Go" Button', 0, /nothing (matches|to repeat for)/],
  ['in the "A" Groups, click the "Go" Button', 2, 'A1 A2'],
  ['in the "A" Groups, click the "Go" Button', 1, /"Group" means more than one; 1 found/],
  ['for the "A" Groups, click the "Go" Button in it', 1, /"Group" means more than one; 1 found/],
  ['for the "A" Groups, click the "Go" Button in it', 2, 'A1 A2'],
  ['not in any "A" Group, click the "Go" Button', 2, 'B1'],
  ['not in any "A" Group, click the "Go" Button', 0, 'B1'],
  ['in (exactly 2 "A" Groups and the "B" Group), click every "Go" Button', 2, 'A1 A2 B1'],
  ['in (exactly 2 "A" Groups and the "B" Group), click every "Go" Button', 1, /1 found, and it needs 2/],
  ['in exactly 2 "A" Groups as "g", click the "Go" Button in {{g}}', 2, 'A1 A2'],
  ['in every "A" Group as "g", click the "Go" Button in {{g}}', 2, 'A1 A2'],
  // A plain number takes the first so many, as `the first 2` does.
  ['for 2 "A" Groups, click the "Go" Button in it', 3, 'A1 A2'],
  ['in the first 2 "A" Groups, click the "Go" Button', 3, 'A1 A2'],
  // It is in all of them at once.
  ['click the "Go" Button in exactly 2 "A" Groups', 2, /nothing was found/],
  ['click the "Go" Button in every "A" Group', 1, 'A1'],
  ['click the 1st "Go" Button in every "A" Group', 2, 'A1 A2'],
  // What is said of one in every one of them is said of each, and in any of them of one.
  ['if the 1st "Go" Button in every "A" Group is visible, click it', 2, 'A1 A2'],
  ['ensure the 1st "Go" Button in every Group is in the "A" Group', 2, /it holds for 2 of 3/],
  // None is no place, and some says of no one which.
  ['in no "A" Group, click the "Go" Button', 1, /somewhere there is, and "no" does not say where/],
  ['in some "A" Group, click the "Go" Button', 1, /somewhere there is, and "some" does not say where/],
  ['near exactly 2 "A" Groups, click the "Go" Button', 2, /says how many there are of what a line looks in/],
  [
    'not in exactly 2 "A" Groups, click the "Go" Button',
    2,
    /says how many there are of what a line looks in/,
  ],
  ['in no App, click the "Go" Button', 1, /a step takes one App, not several/],
];

for (const how of ['page', 'session'] as const) {
  const run = (line: string, timeout = 400) =>
    how === 'page'
      ? runSentence(page, line, { timeout })
      : runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), line, { timeout });
  const pressed = async () => ((await page.locator('#told').textContent()) ?? '').trim();

  test(`a context is held to how many it says there are (${how})`, async (t) => {
    for (const [line, there, does] of LINES)
      await t.test(`${line}, of ${there}`, () =>
        withScope('test', 'counted', async () => {
          await page.setContent(groups(there));
          if (typeof does === 'string') await run(line);
          else await assert.rejects(run(line), (e: PbError) => does.test(e.message), line);
          assert.equal(await pressed(), typeof does === 'string' ? does : '');
        }),
      );
  });

  test(`as many as a context says are waited for (${how})`, () =>
    withScope('test', 'late', async () => {
      await page.setContent(groups(2, 1));
      await run('in exactly 3 "A" Groups, click the "Go" Button', 3000);
      assert.equal(await pressed(), 'A1 A2 A3');
      await page.setContent(groups(1, 1));
      await run('in the "A" Groups, click the "Go" Button', 3000);
      assert.equal(await pressed(), 'A1 A2');
    }));

  // One and no more is a place as any other, and the line gives what its last phrase does.
  test(`a line in the one there is gives its value (${how})`, () =>
    withScope('test', 'one', async () => {
      await page.setContent(groups(1));
      for (const place of ['in exactly 1 "A" Group', 'in the only "A" Group'])
        assert.match(JSON.stringify(await run(`${place}, get the "Go" Button's label`)), /\bGo"/, place);
    }));

  test(`a thing said to be in several at once is told as such (${how})`, () =>
    withScope('test', 'at once', async () => {
      await page.setContent(groups(2));
      const cause = async (line: string) => {
        const e = await run(line).then(
          () => assert.fail(line),
          (x: PbError) => x,
        );
        return (e as PbError).possibleCause ?? '';
      };
      for (const line of [
        'click the "Go" Button in every "A" Group',
        'click every "Go" Button in exactly 2 "A" Groups',
        'ensure the "Go" Button in every "A" Group is visible',
      ])
        assert.match(await cause(line), /one Button is in .* at once; a place in front of the line/);
    }));
}
