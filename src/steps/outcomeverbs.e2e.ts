// The outcome verbs on a page: open, close, expand,
// collapse, minimize, maximize; each type says how, and each ends in its state. `dismiss` on a
// message closes the message.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { currentScope, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { setSettings } from '../settings/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `
<details aria-label="More"><summary>More</summary><p>Hidden words</p></details>
<button aria-expanded="false" aria-controls="menu" onclick="this.setAttribute('aria-expanded', this.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); menu.hidden = !menu.hidden">Menu</button>
<ul id="menu" hidden><li>One</li></ul>
<dialog aria-label="Help"><p>Help text</p></dialog>
<section aria-label="Chat" data-state="normal">
  <button onclick="this.parentElement.dataset.state = 'minimized'">Minimize</button>
  <button onclick="this.parentElement.dataset.state = 'maximized'">Maximize</button>
</section>
<div role="group" aria-label="Stuck">nothing to open</div>
<div class="toast">Saved <button aria-label="Close" onclick="this.parentElement.remove()">x</button></div>`;

async function open(): Promise<{ browser: Browser; page: Page }> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  const page = await browser.newPage();
  await page.setContent(PAGE);
  return { browser, page };
}

test('outcome verbs: a disclosure, a dialog, a window, and a clear failure', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  const run = (s: string) => runSentence(page, s, { timeout: 1500 });
  // A details element: expand clicks its summary; expanding again does nothing; collapse shuts it.
  await run('expand the "More" Group');
  assert.equal(await page.locator('details').evaluate((d) => (d as HTMLDetailsElement).open), true);
  await run('expand the "More" Group');
  assert.equal(await page.locator('details').evaluate((d) => (d as HTMLDetailsElement).open), true);
  await run('collapse the "More" Group');
  assert.equal(await page.locator('details').evaluate((d) => (d as HTMLDetailsElement).open), false);
  // aria-expanded: open is expand for a disclosure, close is collapse.
  await run('open the "Menu" Button');
  assert.equal(await page.getByRole('button', { name: 'Menu' }).getAttribute('aria-expanded'), 'true');
  await run('close the "Menu" Button');
  assert.equal(await page.getByRole('button', { name: 'Menu' }).getAttribute('aria-expanded'), 'false');
  // A dialog: in human mode a closed dialog is not there (opened by what a person clicks); outside
  // it, open shows it (visible) and close hides it.
  await assert.rejects(run('open the "Help" Dialog'), /not shown, so in human mode it is not there/);
  // A dialog's own show() and close() are scripts in the page's own world: the level page.
  await withScope('test', 'dialog-own-way', async () => {
    setSettings(currentScope(), { level: 'page' });
    await runSentence(page, 'open the "Help" Dialog', { timeout: 1500, mode: 'full' });
    assert.equal(await page.locator('dialog').evaluate((d) => (d as HTMLDialogElement).open), true);
    await run('close the "Help" Dialog');
    assert.equal(await page.locator('dialog').evaluate((d) => (d as HTMLDialogElement).open), false);
  });
  // A window: its Minimize and Maximize buttons, then the state.
  await run('minimize the "Chat" Pane');
  assert.equal(await page.locator('section').getAttribute('data-state'), 'minimized');
  await run('maximize the "Chat" Pane');
  assert.equal(await page.locator('section').getAttribute('data-state'), 'maximized');
  // Nothing says how: a clear error that names the fix.
  await assert.rejects(run('expand the "Stuck" Group'), /does not say how it is expanded/);
});

const opener = (id: string) =>
  `<button id="${id}" aria-expanded="false" onclick="this.setAttribute('aria-expanded', this.getAttribute('aria-expanded') !== 'true')">Part</button>`;
const PARTS = `${opener('a')}${opener('b')}<details><summary>Notes</summary><p>In it</p></details>
<dialog aria-label="Ask">Sure?</dialog><button onclick="document.querySelector('dialog').showModal()">Ask</button>`;

for (const how of ['page', 'session'] as const)
  test(`each of a set is opened and shut, and one under a cover waits for it (${how})`, async (t) => {
    const { browser, page } = await open();
    t.after(() => browser.close());
    await page.setContent(PARTS);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (s: string) =>
      how === 'page' ? runSentence(page, s, { timeout: 1000 }) : runOnDriver(host, s, { timeout: 1000 });
    const opened = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[aria-expanded=true], details[open]')].map((e) => e.id || e.localName),
      );
    await run('expand every "Part" Button');
    assert.deepEqual(await opened(), ['a', 'b']);
    // The one that is open already is left open.
    await run('collapse the 1st "Part" Button');
    await run('expand every Expander');
    assert.deepEqual(await opened(), ['a', 'b', 'details']);
    // A native disclosure by the words a person presses.
    await run('ensure the "Notes" Expander is expanded, then collapse the "Notes" Expander');
    assert.deepEqual(await opened(), ['a', 'b']);
    await run('click the "Ask" Button');
    await assert.rejects(run('collapse the 1st "Part" Button'), /is covered by .*dialog/);
    // One open as asked needs no press, so nothing is in its way.
    await run('expand the 1st "Part" Button');
    if (how === 'session')
      await assert.rejects(run('close the "Ask" Dialog'), /no Close Button in it to press/);
  });

test('dismiss on a message closes the message, as close does, and the page stays open', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await runSentence(page, 'dismiss the Toast', { timeout: 1500 });
  assert.equal(page.isClosed(), false);
  assert.equal(await page.locator('.toast').count(), 0);
});

test('a bare reference is asked what its word needs when it resolves', async (t) => {
  const { browser, page } = await open();
  t.after(() => browser.close());
  await page.setContent(`${PAGE}<label>Name <input type="text"></label>`);
  const run = (s: string) => runSentence(page, s, { timeout: 1500 });
  // A Textbox carries no dismissible: dismissing what "it" turns out to be is refused, naming why.
  await assert.rejects(run('click the "Name" Textbox, then dismiss it'), /needs the tag dismissible/);
  // A Toast does: "it" is the Toast found by the phrase before, and it is dismissed.
  await run('wait for the Toast, then dismiss it');
  assert.equal(await page.locator('.toast').count(), 0);
});
