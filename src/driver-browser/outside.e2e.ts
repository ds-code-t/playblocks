// What the outside reader takes from DevTools alone: a text area's typed value (in DOMSnapshot's
// reply) and the focused element (DevTools' own `:focus` matching). Neither runs a script in the page.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { outline, queryOne, type Recipe, RECIPES, Snapshot } from '../snapshot/index.ts';
import { decodePng } from '../select/index.ts';
import { boxesShowing, BrowserDriver, shot } from './index.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import '../steps/index.ts';

const launch = (args: string[] = []) => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined, args });
};

/** The opening tags the markup marks as focused. */
const focusedTags = (html: string): string[] =>
  [...html.matchAll(/<[a-z][\w-]*\s[^>]*data-pb-focused="1"[^>]*>/g)].map((m) => m[0]);

/** Script worlds made in the page from now on (a script run in a compartment of its own makes one). */
async function worldsMade(page: Page): Promise<string[]> {
  const spy = await page.context().newCDPSession(page);
  const made: string[] = [];
  await spy.send('Runtime.enable');
  spy.on('Runtime.executionContextCreated', (e) => made.push(e.context.name));
  return made;
}

test("a text area's typed value comes from the reply: in a frame and a closed shadow root too, and the page sees no read", async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<textarea id="a">start</textarea>
    <textarea id="same">as written</textarea>
    <div id="host"></div>
    <iframe srcdoc="<textarea>frame start</textarea>"></iframe>
    <script>
      // The page counts every read of a text area's value in its own world.
      window.reads = 0;
      const own = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
      Object.defineProperty(HTMLTextAreaElement.prototype, 'value', {
        get() { window.reads++; return own.get.call(this); },
        set(v) { own.set.call(this, v); },
      });
      const root = document.getElementById('host').attachShadow({ mode: 'closed' });
      root.innerHTML = '<textarea>closed start</textarea>';
      root.querySelector('textarea').value = 'typed in closed';
    </script>`);
  await page.locator('#a').fill('typed by hand');
  await page.frameLocator('iframe').locator('textarea').fill('typed in the frame');
  await page.evaluate(() => {
    (window as unknown as { reads: number }).reads = 0;
  });
  const file = await new BrowserDriver(page).snapshot();
  assert.match(file.html, /<textarea [^>]*id="a"[^>]*data-pb-value="typed by hand">start</);
  assert.match(file.html, /<textarea [^>]*id="same"[^>]*data-pb-value="as written">as written</);
  assert.match(
    file.html,
    /<textarea [^>]*data-pb-closed="1"[^>]*data-pb-value="typed in closed">closed start</,
  );
  assert.match(
    file.html,
    /<textarea data-pb-id="f\d+n\d+"[^>]*data-pb-value="typed in the frame"[^>]*>frame start</,
  );
  assert.equal(await page.evaluate(() => (window as unknown as { reads: number }).reads), 0);
});

test('the focused element is found by selector, through shadow roots and frames, with no script in the page', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<input id="light">
    <div id="open"></div><div id="closed"></div>
    <iframe srcdoc="<input id='framed'>"></iframe>
    <script>
      const open = document.getElementById('open').attachShadow({ mode: 'open' });
      open.innerHTML = '<input id="in-open">';
      const closed = document.getElementById('closed').attachShadow({ mode: 'closed' });
      closed.innerHTML = '<div id="deeper"></div>';
      const deeper = closed.getElementById('deeper').attachShadow({ mode: 'closed' });
      deeper.innerHTML = '<input id="in-closed">';
      window.focusIn = { open: () => open.getElementById('in-open').focus(), closed: () => deeper.getElementById('in-closed').focus() };
    </script>`);
  await page.frameLocator('iframe').locator('#framed').waitFor();
  const d = new BrowserDriver(page);
  const focusIn = (where: 'open' | 'closed') =>
    page.evaluate((w) => (window as unknown as { focusIn: Record<string, () => void> }).focusIn[w](), where);
  const made = await worldsMade(page);

  // Nothing has the focus: nothing is marked. And no script of the reader's ran in the tab, not
  // even in a compartment of its own.
  assert.deepEqual(focusedTags((await d.snapshot()).html), []);
  assert.deepEqual(made, []);

  await page.locator('#light').focus();
  assert.match(focusedTags((await d.snapshot()).html).join('\n'), /^<input [^>]*id="light"[^>]*>$/);

  await focusIn('open');
  assert.match(focusedTags((await d.snapshot()).html).join('\n'), /^<input [^>]*id="in-open"[^>]*>$/);

  // Inside a closed root in a closed root: the field itself, when the capture reads closed roots.
  await focusIn('closed');
  assert.match(
    focusedTags((await d.snapshot()).html).join('\n'),
    /^<input [^>]*data-pb-closed="1"[^>]*id="in-closed"[^>]*>$/,
  );
  // A capture that leaves closed roots out marks the host that stands for what is inside.
  assert.match(
    focusedTags((await d.snapshot(RECIPES.light)).html).join('\n'),
    /^<div [^>]*id="closed"[^>]*>$/,
  );

  // Inside a frame: the field in the frame's document.
  await page.frameLocator('iframe').locator('#framed').focus();
  assert.match(
    focusedTags((await d.snapshot()).html).join('\n'),
    /^<input data-pb-id="f\d+n\d+" id="framed"[^>]*>$/,
  );
});

test('a box the page ticks partly and a field a person left invalid are told wherever they stand', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const fields = (at: string) =>
    `<label><input type="checkbox" id="${at}-partly" checked> Some</label> <input type="checkbox" id="${at}-off"> <input type="email" id="${at}-mail">`;
  await page.setContent(`${fields('page')}
    <x-open></x-open><x-closed></x-closed>
    <iframe srcdoc='${fields('frame')}'></iframe>
    <script>
      const inside = (mode, html) => class extends HTMLElement {
        connectedCallback() { (window.roots ??= []).push(this.attachShadow({ mode })); window.roots.at(-1).innerHTML = html; }
      };
      customElements.define('x-inner', inside('closed', \`${fields('nested')}\`));
      customElements.define('x-open', inside('open', \`${fields('open')}<x-inner></x-inner>\`));
      customElements.define('x-closed', inside('closed', \`${fields('closed')}\`));
    </script>`);
  await page.frameLocator('iframe').locator('#frame-mail').waitFor();
  // The page's own script draws the dash; a person types an address that is none, and leaves.
  const fieldsOf = (kind: string) =>
    page.evaluateHandle((k) => {
      const { roots } = window as unknown as { roots: ShadowRoot[] };
      return [document, document.querySelector('iframe')!.contentDocument!, ...roots].map(
        (r) => r.querySelector<HTMLInputElement>(`[id$="-${k}"]`)!,
      );
    }, kind);
  await (await fieldsOf('partly')).evaluate((all) => {
    for (const x of all) x.indeterminate = true;
  });
  const mails = await fieldsOf('mail');
  const places = ['page', 'frame', 'open', 'nested', 'closed'];
  assert.deepEqual(
    (await mails.evaluate((all) => all.map((x) => x.id.split('-')[0]))).sort(),
    [...places].sort(),
  );
  for (const k of places.keys()) {
    await mails.evaluate((all, at) => all[at].focus(), k);
    await page.keyboard.type('nobody');
  }
  await page.mouse.click(700, 500);
  const d = new BrowserDriver(page);
  const made = await worldsMade(page);
  const { html } = await d.snapshot(RECIPES.step);
  assert.deepEqual(made, [], 'no script of the reader ran in the page');
  const tag = (from: string, id: string) =>
    new RegExp(`<input [^>]*id="${id}"[^>]*>`).exec(from)?.[0] ?? `no ${id}`;
  for (const at of places) {
    assert.match(tag(html, `${at}-partly`), /data-pb-checked="mixed"/, at);
    assert.match(tag(html, `${at}-off`), /data-pb-checked="false"/, at);
    assert.match(tag(html, `${at}-mail`), /data-pb-user-invalid="1"/, at);
  }
  // The reader in the page says the same of the box.
  const inPage = await d.snapshot({ ...RECIPES.step, base: 'walker' });
  assert.match(tag(inPage.html, 'open-partly'), /data-pb-checked="mixed"/);
  // Neither checked nor unchecked, and an agent is told why.
  const snap = new Snapshot(await d.snapshot(RECIPES.step));
  const box = snap.nodes.find((n) => n.el.getAttribute('id') === 'page-partly')!;
  assert.deepEqual(
    box.states.filter((x) => /checked/.test(x)),
    [],
  );
  assert.match(outline(snap), /checkbox "Some" \[partly checked\]/);
});

test('in a frame of another site (its own process): the typed value and the focused field', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    if (req.url === '/inner') res.end('<input id="inner"><textarea>inner start</textarea>');
    else {
      const port = (server.address() as AddressInfo).port;
      res.end(
        `<h1>Outer</h1><iframe src="http://localhost:${port}/inner" style="width:300px;height:80px"></iframe>`,
      );
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const browser = await launch(['--site-per-process']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  const inner = page.frameLocator('iframe');
  await inner.locator('textarea').fill('typed in the other site');
  await inner.locator('#inner').focus();
  const file = await new BrowserDriver(page).snapshot();
  assert.equal(file.frames?.length, 1);
  assert.match(
    file.html,
    /<textarea data-pb-id="f\d+n\d+"[^>]*data-pb-value="typed in the other site"[^>]*>inner start</,
  );
  assert.match(focusedTags(file.html).join('\n'), /^<input data-pb-id="f\d+n\d+" id="inner"[^>]*>$/);
});

test('a bordered frame: both readers lay its document inside the border and mark one focused element', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 600, height: 400 } });
  await page.setContent(`<body style="margin:0"><input id="top" aria-label="Top">
    <iframe style="position:absolute;left:40px;top:60px;width:300px;height:100px;border:7px solid #999"
      srcdoc="<body style='margin:0'><button style='position:absolute;left:20px;top:10px'>Inside</button></body>"></iframe></body>`);
  await page.frameLocator('iframe').locator('button').waitFor();
  await page.locator('#top').focus();
  const driver = new BrowserDriver(page);
  const read = async (recipe: Recipe) => {
    const file = await driver.snapshot(recipe);
    const box = queryOne(new Snapshot(file), 'the "Inside" Button').box!;
    const focused = focusedTags(file.html).map((tag) => /^<([\w-]+)/.exec(tag)?.[1]);
    return { inside: [Math.round(box.x), Math.round(box.y)], focused };
  };
  const outsideRead = await read(RECIPES.step);
  assert.equal(driver.lastBase?.base, 'domsnapshot');
  const inPage = await read({ ...RECIPES.step, base: 'walker' });
  assert.equal(driver.lastBase?.base, 'walker');
  assert.deepEqual(outsideRead, { inside: [67, 77], focused: ['input'] });
  assert.deepEqual(inPage, outsideRead);
});

test("both readers write the colour of a left border, so a message is told by its accent bar in either's read", async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(pathToFileURL(join(import.meta.dirname, 'fixtures', 'reader.html')).href);
  await page.waitForSelector('html[data-ready]');
  await page.evaluate(() => {
    const note = document.createElement('p');
    note.style.borderLeft = '4px solid rgb(200, 30, 30)';
    note.textContent = 'Could not save';
    document.body.append(note);
  });
  const driver = new BrowserDriver(page);
  /** Each element with a border, in the page's order (the page cannot reach into a closed root). */
  const read = async (recipe: Recipe) =>
    [...(await driver.snapshot(recipe)).html.matchAll(/<([a-z][\w-]*)\s([^>]*)>/g)]
      .filter((m) => !m[2].includes('data-pb-closed='))
      .flatMap((m) => {
        const colour = /data-pb-border="([^"]*)"/.exec(m[2])?.[1];
        return colour ? [`${m[1]} ${colour}`] : [];
      });
  const outside = await read(RECIPES.step);
  assert.equal(driver.lastBase?.base, 'domsnapshot');
  const inPage = await read({ ...RECIPES.step, base: 'walker' });
  assert.equal(driver.lastBase?.base, 'walker');
  assert.ok(outside.length > 10, outside.join());
  assert.equal(outside.at(-1), 'p 200,30,30');
  assert.deepEqual(inPage, outside);
});

test('every option chosen in a list that takes several is kept, as the page reads them', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<select id="many" multiple>
      <option selected>Red</option><option>Green</option><option>Blue</option>
    </select>
    <select id="one"><option>Small</option><option>Large</option></select>
    <select id="none" multiple><option>A</option><option>B</option></select>`);
  await page.locator('#many').selectOption(['Green', 'Blue']);
  const file = await new BrowserDriver(page).snapshot();
  const read = await page.evaluate(() =>
    ['many', 'one', 'none'].map((id) =>
      [...(document.getElementById(id) as HTMLSelectElement).selectedOptions]
        .map((o) => o.text.trim())
        .join(', '),
    ),
  );
  assert.deepEqual(read, ['Green, Blue', 'Small', '']);
  assert.match(file.html, /<select [^>]*id="many"[^>]*data-pb-value="Green, Blue"/);
  assert.match(file.html, /<select [^>]*id="one"[^>]*data-pb-value="Small"/);
  assert.match(file.html, /<select [^>]*id="none"[^>]*data-pb-value=""/);
  // Each option says whether it is chosen now; the markup's own choice (Red) is not.
  const chosen = [...file.html.matchAll(/<option [^>]*selected=""[^>]*>([^<]*)/g)].map((m) => m[1]);
  assert.deepEqual(chosen, ['Green', 'Blue', 'Small']);
  // The snapshot's node holds them all.
  const snap = new Snapshot(file);
  const ref = /<select data-pb-id="([^"]+)"[^>]*id="many"/.exec(file.html)?.[1];
  assert.ok(ref);
  assert.equal(snap.node(ref).value, 'Green, Blue');
});

test('the read holds the text as drawn and every value in full; the kept frame masks and cuts', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<div id="case" style="text-transform:uppercase">Save   now</div>
    <div id="blocks"><div>first</div><div>second</div></div>
    <div id="inline"><b>a</b><b>b</b></div>
    <div id="flex" style="display:flex;gap:10px"><span>left</span><span>right</span></div>
    <div id="part">Shown <span style="display:none">hidden</span><span style="visibility:hidden">unseen</span></div>
    <label>Password <input id="pw" type="password"></label>
    <textarea id="long"></textarea>`);
  await page.fill('#pw', 's3cret-word');
  const long = 'x'.repeat(620);
  await page.fill('#long', long);
  const file = await new BrowserDriver(page).snapshot();
  const snap = new Snapshot(file);
  const byId = (id: string) => {
    const ref = new RegExp(`<[a-z]+ data-pb-id="([^"]+)"[^>]*\\bid="${id}"`).exec(file.html)?.[1];
    assert.ok(ref, id);
    return snap.node(ref);
  };
  const innerText = (id: string) => page.locator(`#${id}`).evaluate((e) => (e as HTMLElement).innerText);
  // The text as drawn: the page's case, a block below starts a new line, runs that touch join, a gap spaces.
  assert.equal(byId('case').text, 'SAVE NOW');
  assert.equal(byId('case').text, await innerText('case'));
  assert.equal(byId('blocks').text, 'first\nsecond');
  assert.equal(byId('blocks').text, await innerText('blocks'));
  assert.equal(byId('inline').text, await innerText('inline'));
  assert.equal(byId('flex').text, 'left right');
  assert.equal(byId('part').text, 'Shown');
  // The markup keeps the page's own words.
  assert.match(file.html, />Save {3}now</);
  // A password's value: held for the step, masked in the kept frame, nowhere in what is written.
  const pw = byId('pw');
  assert.equal(pw.value, '******');
  assert.equal(snap.heldValue(pw), 's3cret-word');
  assert.ok(!JSON.stringify(file).includes('s3cret'), 'the written file holds no password');
  // A long value: held in full, cut in the kept frame, which says so with the full length.
  const ta = byId('long');
  assert.equal(snap.heldValue(ta), long);
  assert.equal(ta.value?.length, 500);
  assert.equal(ta.valueLength, 620);
  assert.equal(ta.cut, 'value');
  assert.match(file.html, /data-pb-value-length="620"/);
  // A copy written and read again is the kept frame alone.
  const again = new Snapshot(JSON.parse(JSON.stringify(file)));
  assert.equal(again.heldValue(again.node(pw.ref)), '******');
});

test('text that wraps reads as it is written: no space inside a word, a date or a code', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  // Each is narrower than its words. What the page's own `innerText` gives is what a person reads.
  const cases: Record<string, string> = {
    words: 'one two three four',
    date: '2026-12-10',
    code: 'R-1042-77-ABCD-9',
    link: 'see <a href="#">https://a.example/path/to-it?x=1</a> now',
    anywhere: '<span style="overflow-wrap:anywhere">Supercalifragilistic</span>',
    marked: 'super<wbr>cali<wbr>fragil',
    parts: '<span>2026-</span><span>12-10</span>',
    bold: 'Hello <b>big</b> <i>wide</i> world',
    hidden: '2026-<span style="display:none">zzz</span>12-10',
    breaks: '<b>one</b><br><b>two</b>',
    blocks: 'one<div></div>two<div>three</div>',
    button: '<button style="width:58px">Save-and-close</button>',
    // A letter drawn as two, a first letter drawn apart, and text that is drawn from the right.
    capitals: '<span style="text-transform:uppercase">stra&szlig;e-stra&szlig;e &szlig; x</span>',
    letter: '<style>#letter::first-letter { font-size: 30px }</style>Hello there',
    right: '<div dir="rtl">אבג abc דהו 123 זחט</div>',
  };
  await page.setContent(
    `<style>.narrow { width: 60px; font: 16px monospace; margin: 4px }</style>${Object.entries(cases)
      .map(([id, html]) => `<div class="narrow" id="${id}">${html}</div>`)
      .join('')}
    <div class="narrow" id="picture">longer<svg width="20" height="10"></svg>text</div>`,
  );
  const file = await new BrowserDriver(page).snapshot();
  const snap = new Snapshot(file);
  const textOf = (id: string) => {
    const ref = new RegExp(`<div data-pb-id="([^"]+)"[^>]*\\bid="${id}"`).exec(file.html)?.[1];
    assert.ok(ref, id);
    return snap.node(ref).text;
  };
  for (const id of Object.keys(cases)) {
    const drawn = await page.locator(`#${id}`).evaluate((e) => (e as HTMLElement).innerText.trim());
    assert.equal(textOf(id), drawn, id);
  }
  // A picture between two words parts them.
  assert.equal(textOf('picture'), 'longer\ntext');
});

test('a frame of another site is placed from outside: the page sees no listener added, and a text in it is found', async (t) => {
  const server = createServer((req, res) => {
    const port = (server.address() as AddressInfo).port;
    const inner = (host: string, path: string) =>
      `<iframe src="http://${host}:${port}${path}" style="width:320px;height:120px;border:10px solid #999"></iframe>`;
    res.setHeader('content-type', 'text/html');
    if (req.url === '/deep') res.end('<p id="s" style="margin:20px">card 4111</p>');
    else if (req.url === '/mid') res.end(`<p>pay here</p>${inner('127.0.0.1', '/deep')}`);
    else
      res.end(`<script>
        window.heard = 0;
        const own = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function (...a) { window.heard++; return own.apply(this, a); };
      </script><h1>Shop</h1><div style="height:30px"></div>
      ${inner('localhost', '/mid').replace('height:120px', 'height:260px')}`);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const browser = await launch(['--site-per-process']);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  const deep = page.frames().find((f) => f.url().endsWith('/deep'))!;
  await deep.locator('#s').waitFor();
  const file = await new BrowserDriver(page).snapshot();
  assert.match(file.html, /pay here/, 'the frame is laid in');
  const shown = await boxesShowing(page, (text) => text.includes('4111'));
  assert.equal(shown.length, 1);
  assert.equal(await page.evaluate(() => (window as unknown as { heard: number }).heard), 0);
  // Two borders and two frames down, the box is where the text is drawn: its ink is inside, none beside it.
  const picture = decodePng(await shot(page));
  const ink = (x0: number, x1: number, y0: number, y1: number) => {
    let n = 0;
    for (let y = Math.round(y0); y < y1; y++)
      for (let x = Math.round(x0); x < x1; x++) if (picture.data[(y * picture.width + x) * 4] < 120) n++;
    return n;
  };
  const { x, y, width, height } = shown[0];
  assert.ok(ink(x, x + width, y, y + height) > 40, JSON.stringify(shown));
  assert.equal(ink(x - 15, x - 1, y, y + height) + ink(x, x + width, y - 12, y - 1), 0);
});
