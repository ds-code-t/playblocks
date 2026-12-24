// A paste as the page hears of it: one that takes the text apart over its boxes gets it, one that does
// nothing with it fails the line, which says so, and everywhere else the text stands in the field, as
// after a person's paste. The computer's clipboard is not touched, and no title of Playwright's holds a
// secret pasted so.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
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
/** What a line says of a page that took a paste and did nothing that shows. */
const KEPT_OUT = /the page took the paste itself, and nothing on it changed in a second/;
/** What it says where nothing there takes a text. */
const NOWHERE = /nothing takes a text where the focus is: nothing of the text went in/;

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

test('a page hears of a paste by each word a real one gives, in the same order, with the text in them', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page)) {
    // A field that takes digits alone, as React's `onBeforeInput` says it, and one that leaves a paste to its boxes.
    await page.setContent(`<label>Digits <input id="digits"></label> <label>Any <input id="any" value="old "></label>
<div id="rich" role="textbox" aria-label="Rich" contenteditable><p>old </p></div><div id="host"></div>
<script>
  window.heard = [];
  digits.addEventListener('textInput', (e) => { if (/\\D/.test(e.data)) e.preventDefault(); });
  host.attachShadow({ mode: 'open' }).innerHTML = '<label>Inner <input></label>';
  for (const type of ['paste', 'beforeinput', 'textInput', 'input'])
    document.addEventListener(type, (e) => heard.push([type, e.inputType ?? '', e.target.id || e.target.localName, e.data ?? null, (e.clipboardData ?? e.dataTransfer)?.getData('text') ?? null].join(' ')));
</script>`);
    const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
    await assert.rejects(run('paste "abc" into the "Digits" Textbox'), KEPT_OUT, way);
    assert.equal(await page.inputValue('#digits'), '', way);
    await run('paste "123" into the "Digits" Textbox');
    assert.equal(await page.inputValue('#digits'), '123', way);
    await heard();
    await run('paste "new" into the "Any" Textbox');
    const field = (of: string) => [
      `paste  ${of}  new`,
      `beforeinput insertFromPaste ${of} new `,
      `textInput  ${of} new `,
      `input insertFromPaste ${of} new `,
    ];
    assert.deepEqual(await heard(), field('any'), way);
    assert.equal(await page.inputValue('#any'), 'old new', way);
    // Out of a shadow root too, each once.
    await run('paste "new" into the "Inner" Textbox');
    assert.deepEqual(await heard(), field('host'), way);
    await run('paste "new" into the "Rich" Textbox');
    // The element the caret stands in, and the text itself once it went in.
    assert.deepEqual(
      await heard(),
      [
        'paste  p  new',
        'beforeinput insertFromPaste p  new',
        'textInput  p  ',
        'input insertFromPaste rich  new',
      ],
      way,
    );
  }
  // One that takes nothing of it, by its kind or its length, hears of an input all the same.
  for (const field of ['type="number" value="12"', 'value="abc" maxlength="3"']) {
    await page.setContent(`<input ${field}>`);
    await page.evaluate(() => {
      document.addEventListener('input', (e) => document.body.append(`${(e as InputEvent).data}`));
    });
    await page.focus('input');
    await giveGesture(page, undefined, { text: 'x', how: 'paste' });
    assert.equal(await page.innerText('body'), 'null', field);
  }
  await page.close();
});

test('a page that takes a paste elsewhere has taken it: another page, a tab, its server, a tick, a frame', async () => {
  const context = await browser.newContext();
  let answered = 0;
  await context.route('https://*.test/**', async (r) => {
    const url = new URL(r.request().url());
    // A server that takes longer than a line waits for.
    if (url.pathname === '/slow') await new Promise((ok) => setTimeout(ok, 1500));
    if (url.pathname === '/poll') answered++;
    const box = (does: string) =>
      `<label>Scan <input id="scan"></label><script>scan.onpaste = (e) => { e.preventDefault(); const text = e.clipboardData.getData('text'); ${does}; };</script>`;
    const body = url.searchParams.has('does')
      ? `<label><input type="checkbox" id="tick"> Seen</label><canvas id="drawn"></canvas><iframe id="own" srcdoc="<p>Own</p>"></iframe>
        <script>setInterval(() => { fetch('/poll?at=14006381' + Date.now()).catch(() => {}); }, 100);</script>${box(url.searchParams.get('does')!)}`
      : url.pathname === '/round'
        ? '<iframe src="/in"></iframe><iframe id="ad" src="/ad"></iframe><script>setInterval(() => ad.contentWindow.location.replace("/ad?" + Date.now()), 200);</script>'
        : url.pathname === '/in'
          ? `${box("location.href = '/slow'")}<label>Other <input id="other" onpaste="return false"></label>`
          : '<h1>Found</h1>';
    await r.fulfill({ contentType: 'text/html', body: `<!doctype html>${body}` }).catch(() => {});
  });
  for (const way of [0, 1]) {
    const page = await context.newPage();
    const [name, run] = ways(page)[way]!;
    const open = (does: string) => page.goto(`https://shop.test/?does=${encodeURIComponent(does)}`);
    const paste = 'paste "4006381 é" into the "Scan" Textbox';
    const taking = [
      "location.href = '/slow'",
      "open('/slow')",
      "open('/slow', '', 'noopener')",
      'open().document.write(text)',
      "fetch('/slow?q=' + encodeURIComponent(text))",
      "fetch('/slow', { method: 'POST', body: JSON.stringify({ at: 1, text }) })",
      "fetch('/slow', { method: 'POST', body: new URLSearchParams({ code: text.replace(' ', '') }) })",
      'tick.checked = true',
      "own.contentDocument.querySelector('p').textContent = text",
      "history.pushState(0, '', '/found')",
    ];
    // A session's paste is the same one: some of them say so.
    for (const does of way ? taking.filter((_, i) => i % 3 === 1) : taking) {
      await open(does);
      await run(paste).catch((e: Error) => assert.fail(`${name}, ${does}: ${e.message}`));
      for (const tab of context.pages()) if (tab !== page) await tab.close();
      await page.bringToFront();
    }
    // What only the page knows is not told as nothing, and its own questions to its server say nothing of it.
    for (const does of [
      '0',
      "drawn.getContext('2d').fillText(text, 9, 9)",
      "fetch('/slow?n=' + text.length)",
    ]) {
      await open(does);
      const before = answered;
      await assert.rejects(run(paste), KEPT_OUT, `${name}, ${does}`);
      assert.ok(answered > before);
    }
    // In a frame that goes on, beside one that goes on by itself.
    await page.goto('https://shop.test/round');
    await run('paste "4006381" into the "Scan" Textbox in the 1st Frame');
    await page.goto('https://shop.test/round');
    await assert.rejects(run('paste "4006381" into the "Other" Textbox in the 1st Frame'), KEPT_OUT, name);
    await page.close();
  }
  await context.close();
});

test('a paste where nothing takes a text fails, but where the page does something with it', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page)) {
    await page.setContent(`<label>Date <input id="date" readonly></label> <button id="go">Go</button> <input type="checkbox" id="tick">
<div id="rich" contenteditable>rich</div><p id="out"></p>`);
    await assert.rejects(run('paste "abc" into the "Date" Textbox'), NOWHERE, way);
    for (const id of ['#go', '#tick', '#date']) {
      // The text that was written in before keeps its caret, and gets none of it.
      await page.click('#rich');
      await page.focus(id);
      await assert.rejects(run('paste "abc"'), NOWHERE, `${way}, ${id}`);
      assert.equal(await page.innerText('#rich'), 'rich', way);
    }
    await page.evaluate(() => {
      document.addEventListener('paste', (e) => {
        const text = e.clipboardData!.getData('text');
        setTimeout(() => document.querySelector('#out')!.append(text), 200);
      });
    });
    await run('paste "abc", then ensure the "abc" Text is visible');
  }
  await page.close();
});

test('a cell or a paragraph of a text that is edited hears of the paste itself', async () => {
  const page = await browser.newPage();
  for (const [way, run] of ways(page)) {
    await page.setContent(`<div role="textbox" aria-label="Sheet" contenteditable><p>Notes</p><table><tr><td id="a">one</td><td id="b">two</td></tr></table></div>
<script>
  a.onpaste = (e) => { e.preventDefault(); a.textContent = 'took ' + e.clipboardData.getData('text'); };
  b.addEventListener('beforeinput', (e) => { e.preventDefault(); });
</script>`);
    const at = (id: string) =>
      page.evaluate((of) => {
        const cell = document.getElementById(of)!;
        (cell.closest('[contenteditable]') as HTMLElement).focus();
        getSelection()!.collapse(cell.firstChild, 3);
      }, id);
    await at('a');
    await run('paste "9"');
    await at('b');
    await assert.rejects(run('paste "9"'), KEPT_OUT, way);
    assert.deepEqual(await page.locator('td').allTextContents(), ['took 9', 'two'], way);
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
  // The end of a last line begins a line where the text goes on, or a new one at its end; a cell holds its lines itself.
  const cell = (holds: string) => `<table><tbody><tr><td>${holds}</td></tr></tbody></table>`;
  for (const [had, style, at, given, holds] of [
    ['<p>old</p>', '', 1, 'one\n', '<p>oone</p><p>|ld</p>'],
    ['<p>old</p>', '', 3, 'one\n', '<p>oldone</p><div>|<br></div>'],
    ['<p>old</p>', 'white-space: pre-wrap', 1, 'one\n', '<p>oone\n|ld</p>'],
    [cell('old'), '', 3, 'one\ntwo', cell('oldone<div>two|</div>')],
  ] as const) {
    await page.setContent(`<div contenteditable style="${style}">${had}</div>`);
    await page.evaluate((to) => {
      const el = document.body.firstElementChild as HTMLElement;
      el.focus();
      getSelection()!.collapse(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode(), to);
    }, at);
    await giveGesture(page, undefined, { text: given, how: 'paste' });
    const now = await page.evaluate(() => {
      getSelection()!.getRangeAt(0).insertNode(new Text('|'));
      return document.body.firstElementChild!.innerHTML;
    });
    assert.equal(now, holds, `${had} ${style} at ${at}`);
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
  // Rules that name no policy leave this world one of its own: what stands is what stands on any page.
  await page.goto('about:blank');
  await page.setContent(
    `<meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'"><div id="it" contenteditable><p>old</p></div>`,
  );
  await page.click('#it');
  await page.keyboard.press('Control+End');
  await giveGesture(page, undefined, { text: 'one\n\nthree', how: 'paste' });
  assert.equal(await page.innerHTML('#it'), '<p>oldone</p><p><br></p><p>three</p>');
  const lines = 'a line of it\n'.repeat(5000);
  for (const rules of [
    '',
    "require-trusted-types-for 'script'",
    "require-trusted-types-for 'script'; trusted-types mine",
  ]) {
    await page.goto('about:blank');
    await page.setContent(
      `${rules && `<meta http-equiv="Content-Security-Policy" content="${rules}">`}<textarea id="long">old </textarea><button>Go</button>`,
    );
    await page.evaluate(() => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      for (const type of ['input', 'change']) document.addEventListener(type, () => heard.push(type));
    });
    await page.focus('#long');
    await page.keyboard.press('Control+End');
    const at = Date.now();
    await giveGesture(page, undefined, { text: lines, how: 'paste' });
    assert.ok(Date.now() - at < 5000, `${rules}: ${Date.now() - at} ms`);
    assert.equal(await page.inputValue('#long'), `old ${lines}`, rules);
    await page.focus('button');
    const heard = await page.evaluate(() => (window as unknown as { heard: string[] }).heard);
    assert.deepEqual(heard, ['input', 'change'], rules);
    // Undone whole, but where the page's list leaves no way.
    if (rules.includes('mine')) continue;
    await page.focus('#long');
    await page.keyboard.press('Control+Z');
    assert.equal(await page.inputValue('#long'), 'old ', rules);
  }
  assert.deepEqual(said, []);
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

test('a plain text pasted over a secret is no secret, and the run tells it', async (t) => {
  const dir = freshProject(t, {
    't.spec.ts': `import { pb, test } from 'playblocks';
test('one', async ({ page }) => {
  await page.setContent('<label>Note <input></label>');
  await pb('enter "hunter2-note" mask into the "Note" Textbox');
  await page.keyboard.press('Control+A');
  await pb('paste "red shoes"');
  await pb('ensure the "Note" Textbox is "red shoes"');
  await pb('log "She has red shoes"');
});
`,
  });
  assert.deepEqual((await runTests(dir, {})).failures, []);
  const told = filesLeft(dir).filter(([path]) => path.includes('playblocks-results'));
  assert.ok(told.some(([, text]) => text.includes('She has red shoes')));
  assert.ok(!told.some(([, text]) => /She has \*/.test(text)));
});
