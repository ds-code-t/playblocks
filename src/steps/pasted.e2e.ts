// A paste as the page hears of it: one that takes the text apart over its boxes gets it, one that wants
// no paste in a field keeps it out, which the line says, and everywhere else the text stands in the field, as
// after a person's paste. The computer's clipboard is not touched, and no title of Playwright's holds a
// secret pasted so.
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
<label>Held <input id="held" value="F" onpaste="return false"></label>
<label>Rich <span id="rich" role="textbox" aria-label="Rich" contenteditable style="display:inline-block;width:200px;border:1px solid"></span></label>
<script>
  window.heard = [];
  for (const type of ['paste', 'beforeinput', 'input'])
    document.addEventListener(type, (e) => heard.push(type + ' ' + (e.clipboardData?.getData('text/plain') ?? e.data)));
</script>`;

/** Each way a line runs on a page: in a test, and on a live session. */
const ways = (page: Page, mode?: 'full'): [string, (line: string) => Promise<unknown>][] => {
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  return [
    ['test', (line) => runSentence(page, line, { timeout: 1000, mode })],
    ['session', (line) => runOnDriver(host, line, { timeout: 1000, mode })],
  ];
};
/** What a line says of a page that keeps a paste out. */
const KEPT_OUT = /the page keeps a paste out there: nothing of the text went in/;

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
    // The first box holds its digit already.
    await page.evaluate(() => {
      document.querySelectorAll('fieldset input').forEach((e, i) => {
        if (i) (e as HTMLInputElement).value = '';
      });
    });
    await run('paste "482913" into the 1st Textbox');
    assert.equal(await held(), '482913', way);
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
    // Whether the field holds something or not: a line that did nothing is no line that passed.
    for (const [name, id, had] of [
      ['Again', '#again', ''],
      ['Held', '#held', 'F'],
    ]) {
      await assert.rejects(run(`paste "Ada" into the "${name}" Textbox`), KEPT_OUT, `${way}, ${name}`);
      assert.deepEqual([await heard(), await page.inputValue(id)], [['paste Ada'], had], way);
    }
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

test('with full access a text entered where the focus is is no paste, and a paste is one', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page, 'full')) {
    await page.setContent(PLAIN);
    const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
    await page.click('#held');
    await page.keyboard.press('End');
    await run('enter "abc"');
    await run('in the "Held" Textbox, enter "de"');
    await run('enter "f" into the "Held" Textbox');
    assert.equal(await page.inputValue('#held'), 'Fabcdef', way);
    assert.ok(!(await heard()).some((e) => e.startsWith('paste')), way);
    for (const line of [
      'paste "abc"',
      'in the "Held" Textbox, paste "abc"',
      'paste "abc" into the "Held" Textbox',
    ])
      await assert.rejects(run(line), KEPT_OUT, `${way}: ${line}`);
  }
  await page.close();
});

test('a page that asks what kind of input comes hears of a paste, and may keep it out or write it its own way', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page)) {
    await page.setContent(`<label>Typed <input id="typed" value="F"></label> <label>Own <input id="own"></label>
<label>Tags <input id="tags"></label><p id="all"></p><label>Later <input id="later"></label><p id="found"></p>
<script>
  typed.addEventListener('beforeinput', (e) => { if (e.inputType === 'insertFromPaste') e.preventDefault(); });
  own.addEventListener('beforeinput', (e) => {
    if (e.inputType !== 'insertFromPaste') return;
    e.preventDefault();
    own.setRangeText(e.data.trim().toUpperCase());
  });
  // Handed on: the field stays as empty as it was, and the text is somewhere else at once, or a while after.
  tags.onpaste = (e) => { e.preventDefault(); all.textContent = e.clipboardData.getData('text'); };
  later.onpaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text');
    setTimeout(() => { found.textContent = text; }, 400);
  };
</script>`);
    await assert.rejects(run('paste "abc" into the "Typed" Textbox'), KEPT_OUT, way);
    await run('enter "abc" into the "Typed" Textbox');
    assert.equal(await page.inputValue('#typed'), 'Fabc', way);
    await run('paste " abc " into the "Own" Textbox');
    assert.equal(await page.inputValue('#own'), 'ABC', way);
    await run('paste "red,green" into the "Tags" Textbox, then ensure the "red,green" Text is visible');
    await run('paste "4006381" into the "Later" Textbox, then ensure the "4006381" Text is visible');
  }
  await page.close();
});

test('several lines, tabs and spaces stand as a pasted text does, told to the page as one input', async () => {
  const page = await browser.newPage();
  const text = 'one\n\ttwo  x\n\nfour';
  for (const [html, holds] of [
    ['<textarea>old</textarea>', 'oldone\n\ttwo  x\n\nfour|'],
    ['<input value="old">', 'oldone \ttwo  x  four|'],
    // Text alone, or white space that counts: a line's end is a letter of it.
    ['<div contenteditable="plaintext-only">old</div>', 'oldone\n\ttwo  x\n\nfour|'],
    ['<div contenteditable style="white-space: pre-wrap">old</div>', 'oldone\n\ttwo  x\n\nfour|'],
    // Else each line is a block, like the one the caret is in, in the letters it is in.
    [
      '<div contenteditable>old</div>',
      'oldone<div><span style="white-space:pre">\t</span>two&nbsp; x</div><div><br></div><div>four|</div>',
    ],
    [
      '<div contenteditable><p class="k">o<b>ld</b></p></div>',
      '<p class="k">o<b>ld</b><b>one</b></p><p class="k"><b><span style="white-space:pre">\t</span>two&nbsp; x</b></p><p class="k"><b><br></b></p><p class="k"><b>four|</b></p>',
    ],
  ]) {
    await page.setContent(html);
    await page.evaluate(() => {
      const el = document.body.firstElementChild as HTMLElement;
      const said: string[] = [];
      for (const type of ['paste', 'beforeinput', 'input']) el.addEventListener(type, () => said.push(type));
      Object.assign(window, { said });
      el.focus();
    });
    await page.keyboard.press('Control+End');
    await giveGesture(page, undefined, { text, how: 'paste' });
    const now = await page.evaluate(() => {
      // Where the caret stands then.
      const el = document.body.firstElementChild as HTMLInputElement;
      const { said } = window as unknown as { said: string[] };
      if (el.value !== undefined) {
        el.setRangeText('|');
        return [el.value, said];
      }
      getSelection()!.getRangeAt(0).insertNode(new Text('|'));
      el.normalize();
      return [el.innerHTML, said];
    });
    assert.deepEqual(now, [holds, ['paste', 'beforeinput', 'input']], html);
  }
  await page.close();
});

test('a page whose rules take no markup or no style from a script takes one too, and hears of no try; a long one takes no time', async () => {
  const page = await browser.newPage();
  const said: string[] = [];
  page.on('console', (m) => said.push(m.text()));
  for (const rules of ["require-trusted-types-for 'script'; trusted-types mine", "style-src 'self'"]) {
    await page.goto('about:blank');
    await page.setContent(
      `<meta http-equiv="Content-Security-Policy" content="${rules}"><div id="it" contenteditable></div>`,
    );
    await page.click('#it');
    await giveGesture(page, undefined, { text: 'one\ttwo\nthree', how: 'paste' });
    assert.match(await page.innerText('#it'), /^one\stwo\nthree$/, rules);
  }
  assert.deepEqual(said, []);
  await page.goto('about:blank');
  await page.setContent('<textarea id="long"></textarea>');
  await page.click('#long');
  const lines = 'a line of it\n'.repeat(5000);
  const at = Date.now();
  await giveGesture(page, undefined, { text: lines, how: 'paste' });
  assert.ok(Date.now() - at < 5000, `${Date.now() - at} ms`);
  assert.equal(await page.inputValue('#long'), lines);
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
        : `<h1>Shop</h1><iframe src="https://${host}/in"></iframe><iframe src="https://other.test/in"></iframe><div id="host"></div><div id="shut"></div><div id="framed"></div>
      <script>for (const [name, at, mode] of [['Inner', host, 'open'], ['Closed', shut, 'closed']]) {
        const root = at.attachShadow({ mode }); root.innerHTML = '<label>' + name + ' <input></label>';
        root.querySelector('input').addEventListener('paste', (e) => { e.preventDefault(); e.target.value = 'took ' + e.clipboardData.getData('text'); });
      }
      framed.attachShadow({ mode: 'closed' }).innerHTML = '<iframe src="https://third.test/in"></iframe>';</script>`;
    return r.fulfill({ contentType: 'text/html', body: `<!doctype html>${body}` });
  });
  for (const [way, run] of ways(page)) {
    await page.goto('https://shop.test/');
    for (const n of [1, 2, 3]) {
      await run(`paste "48291${n}" into the 1st Textbox in the ${['1st', '2nd', '3rd'][n - 1]} Frame`);
      const at = ['shop', 'other', 'third'][n - 1];
      const inputs = page.frame({ url: `https://${at}.test/in` })!.locator('fieldset input');
      const held = await inputs.evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value).join(''));
      assert.equal(held, `48291${n}`, `${way}, frame ${n}`);
    }
    for (const name of ['Inner', 'Closed']) {
      await run(`paste "it" into the "${name}" Textbox`);
      await run(`ensure the "${name}" Textbox is "took it"`);
    }
  }
  await context.close();
});
