// `the`, `a` and `any` in an action do what their definitions say, on both adapters: `the` is the
// one meant (two that fit stop the step), `a` takes the first that fits, `any` acts on each one
// there is or on none, and `any 2nd` on the second.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<button onclick="log('one')">Save</button><button onclick="log('two')">Save</button>
<button onclick="log('only')">Send</button><div id="log"></div>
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
];

function expectations(out: Record<string, string>): void {
  assert.match(out['click the "Save" Button'], /^error: 2 elements match Button "Save"$/);
  assert.equal(out['click a "Save" Button'], 'one;');
  assert.equal(out['click any "Save" Button'], 'one;two;');
  assert.equal(out['click any 2nd "Save" Button'], 'two;');
  assert.equal(out['click any "Gone" Button'], '');
  assert.equal(out['click the "Send" Button'], 'only;');
}

test('the, a and any in an action on a page (pb)', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  expectations(await each(page, (line) => runSentence(page, line, { timeout: 800 }), LINES));
});

test('the, a and any in an action on a driver acting by ref (step)', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const h = driverHost(new BrowserDriver(page), process.cwd(), page);
  expectations(await each(page, (line) => runOnDriver(h, line, { timeout: 800 }), LINES));
});
