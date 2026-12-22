// `the`, `a` and `any` do what their definitions say, on both adapters, however the thing is
// described: `the` is the one meant (two that fit stop the step, a check and a condition too), `a`
// takes the first that fits, `any` acts on each one there is or on none, and `any 2nd` on the second.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<button onclick="log('one')">Save</button><button onclick="log('two')">Save</button>
<button onclick="log('only')">Send</button>
<table aria-label="Team"><tr><td>Ada</td><td>5</td><td><button onclick="log('Ada')">Edit</button></td></tr>
<tr><td>Bo</td><td>7</td><td><button onclick="log('Bo')">Edit</button></td></tr></table>
<button hidden>Gone</button><button hidden>Gone</button><div id="log"></div>
<script>function log(w) { document.getElementById('log').textContent += w + ';'; }</script>`;

async function launch(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

const logOf = (page: Page) => page.locator('#log').textContent();

/** Each line on a fresh page: what it clicked, or the error it stopped with. */
async function each(page: Page, run: (line: string) => Promise<unknown>, lines: string[]) {
  const out: Record<string, string> = {};
  for (const line of lines) {
    await page.setContent(PAGE);
    try {
      await run(line);
      out[line] = (await logOf(page)) ?? '';
    } catch (e) {
      out[line] = `error: ${(e as Error).message.split('\n')[0]}`;
    }
  }
  return out;
}

const LINES = [
  'click the "Save" Button',
  'click a "Save" Button',
  'click any "Save" Button',
  'click any 2nd "Save" Button',
  'click any "Gone" Button',
  'click the "Send" Button',
  // What only a comparing word tells apart is found as any other thing is.
  'click the Button equaling "Save"',
  'click a Button equaling "Save"',
  'click the Button equaling "Send"',
  'click the "Edit" Button in the Row with a Cell that is greater than 4',
  'click the "Edit" Button in the Row with a Cell that is greater than 6',
  'save the Button equaling "Save" as "s"',
  'save a Button equaling "Save" as "s"',
  // A check and a condition are asked of the one meant.
  'ensure the "Save" Button is visible',
  'ensure the Cell in the "Team" Table is "Ada"',
  'ensure the Cell in the "Team" Table is not "x"',
  'ensure the Button equaling "Save" is visible',
  'if the "Save" Button is visible, click the "Send" Button',
  'ensure a "Save" Button is visible',
  'ensure a Cell in the "Team" Table is "Ada"',
  'ensure a Button equaling "Save" is visible',
  'ensure the "Edit" Button in the Row containing "Bo" is visible',
  // That it is not there, or not shown, is so when none is.
  'ensure the "Gone" Button is hidden',
  'ensure the "Gone" Button is not visible',
  'ensure the Button equaling "Gone" is not visible',
  'ensure the "Save" Button is not visible',
  'ensure the Button equaling "Save" does not exist',
  'if the "Save" Button is not visible, click the "Send" Button',
];

function expectations(out: Record<string, string>): void {
  assert.match(out['click the "Save" Button'], /^error: 2 elements match Button "Save"$/);
  assert.equal(out['click a "Save" Button'], 'one;');
  assert.equal(out['click any "Save" Button'], 'one;two;');
  assert.equal(out['click any 2nd "Save" Button'], 'two;');
  assert.equal(out['click any "Gone" Button'], '');
  assert.equal(out['click the "Send" Button'], 'only;');
  const several = (line: string, n: number) =>
    assert.match(out[line], new RegExp(`^error: .*\\b${n} elements match`), line);
  const does = (line: string, what: string) => assert.equal(out[line], what, line);
  several('click the Button equaling "Save"', 2);
  does('click a Button equaling "Save"', 'one;');
  does('click the Button equaling "Send"', 'only;');
  several('click the "Edit" Button in the Row with a Cell that is greater than 4', 2);
  does('click the "Edit" Button in the Row with a Cell that is greater than 6', 'Bo;');
  several('save the Button equaling "Save" as "s"', 2);
  does('save a Button equaling "Save" as "s"', '');
  several('ensure the "Save" Button is visible', 2);
  several('ensure the Cell in the "Team" Table is "Ada"', 6);
  several('ensure the Cell in the "Team" Table is not "x"', 6);
  several('ensure the Button equaling "Save" is visible', 2);
  several('if the "Save" Button is visible, click the "Send" Button', 2);
  does('ensure a "Save" Button is visible', '');
  does('ensure a Cell in the "Team" Table is "Ada"', '');
  does('ensure a Button equaling "Save" is visible', '');
  does('ensure the "Edit" Button in the Row containing "Bo" is visible', '');
  does('ensure the "Gone" Button is hidden', '');
  does('ensure the "Gone" Button is not visible', '');
  does('ensure the Button equaling "Gone" is not visible', '');
  assert.match(out['ensure the "Save" Button is not visible'], /^error: .*visible/);
  assert.match(out['ensure the Button equaling "Save" does not exist'], /^error: /);
  does('if the "Save" Button is not visible, click the "Send" Button', '');
}

test('the, a and any on a page (pb)', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  expectations(await each(page, (line) => runSentence(page, line, { timeout: 800 }), LINES));
});

test('the, a and any on a driver acting by ref (step)', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const h = driverHost(new BrowserDriver(page), process.cwd(), page);
  expectations(await each(page, (line) => runOnDriver(h, line, { timeout: 800 }), LINES));
});
