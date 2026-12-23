// A paste as the page hears of it: one that takes the text apart over its boxes gets it, one that wants
// no paste in a field gets none, and everywhere else the text stands in the field, as after a person's
// paste. The computer's clipboard is not touched, and no title of Playwright's holds a secret pasted so.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver, giveGesture } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

/** Six boxes of a code, over which the page spreads a code pasted into any of them. */
const BOXES = `<fieldset aria-label="Code">${Array.from({ length: 6 }, () => '<input maxlength="1" size="1">').join('')}</fieldset>
<script>{
  const boxes = [...document.querySelectorAll('fieldset input')];
  for (const [i, box] of boxes.entries())
    box.addEventListener('paste', (e) => {
      e.preventDefault();
      [...e.clipboardData.getData('text')].forEach((c, k) => { if (boxes[i + k]) boxes[i + k].value = c; });
      boxes.at(-1).focus();
    });
}</script>`;
const PLAIN = `<label>Note <input id="note" value="old "></label>
<label>Again <input id="again" onpaste="return false"></label>
<label>Rich <span id="rich" role="textbox" aria-label="Rich" contenteditable style="display:inline-block;width:200px;border:1px solid"></span></label>
<script>
  window.heard = [];
  for (const type of ['paste', 'beforeinput', 'input'])
    document.addEventListener(type, (e) => heard.push(type + ' ' + (e.clipboardData?.getData('text/plain') ?? e.data)));
</script>`;

/** Each way a line runs on a page: in a test, and on a live session. */
const ways = (page: Page): [string, (line: string) => Promise<unknown>][] => {
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  return [
    ['test', (line) => runSentence(page, line, { timeout: 1000 })],
    ['session', (line) => runOnDriver(host, line, { timeout: 1000 })],
  ];
};

test('a page that spreads a pasted code over its boxes hears of the paste, once', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page)) {
    await page.setContent(BOXES);
    await run('paste "482913" into the 1st Textbox');
    const held = () =>
      page
        .locator('fieldset input')
        .evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value).join(''));
    assert.equal(await held(), '482913', way);
    await run('ensure the 6th Textbox is "3"');
  }
  await page.close();
});

test('elsewhere the text goes in where the caret is, but where the page wants no paste', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page)) {
    await page.setContent(PLAIN);
    const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
    await run('paste "Ada 🙂" into the "Note" Textbox');
    assert.deepEqual(await heard(), ['paste Ada 🙂', 'beforeinput Ada 🙂', 'input Ada 🙂'], way);
    assert.equal(await page.inputValue('#note'), 'old Ada 🙂', way);
    await run('paste "Ada" into the "Again" Textbox');
    assert.deepEqual([await heard(), await page.inputValue('#again')], [['paste Ada'], ''], way);
    await run('paste "two words" into the "Rich" Textbox');
    assert.equal(await page.locator('#rich').textContent(), 'two words', way);
    await heard();
    // What is typed or set is no paste.
    await run('enter "x" into the "Note" Textbox');
    await run('set the "Note" Textbox to "new"');
    assert.deepEqual(
      (await heard()).filter((e) => e.startsWith('paste')),
      [],
      way,
    );
  }
  // A text set without a title is put in at once too.
  await page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
  await giveGesture(page, page.locator('#note'), { text: 'set', how: 'set', untold: true });
  assert.equal(await page.inputValue('#note'), 'set');
  assert.ok(
    !(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).includes('paste set'),
  );
  await page.close();
});

test('so too in a frame of the page or of another site, and in a shadow root', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await context.route('https://*.test/**', (r) => {
    const { host, pathname } = new URL(r.request().url());
    const body =
      pathname === '/in'
        ? BOXES
        : `<h1>Shop</h1><iframe src="https://${host}/in"></iframe><iframe src="https://other.test/in"></iframe><div id="host"></div>
      <script>const root = host.attachShadow({ mode: 'open' }); root.innerHTML = '<label>Inner <input></label>';
      root.querySelector('input').addEventListener('paste', (e) => { e.preventDefault(); e.target.value = 'took ' + e.clipboardData.getData('text'); });</script>`;
    return r.fulfill({ contentType: 'text/html', body: `<!doctype html>${body}` });
  });
  for (const [way, run] of ways(page)) {
    await page.goto('https://shop.test/');
    for (const n of [1, 2]) {
      await run(`paste "48291${n}" into the 1st Textbox in the ${n === 1 ? '1st' : '2nd'} Frame`);
      const inputs = page.frames()[n].locator('fieldset input');
      const held = await inputs.evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value).join(''));
      assert.equal(held, `48291${n}`, `${way}, frame ${n}`);
    }
    await run('paste "it" into the "Inner" Textbox');
    await run('ensure the "Inner" Textbox is "took it"');
  }
  await context.close();
});
