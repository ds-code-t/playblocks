// What the outside reader takes from DevTools alone: a text area's typed value (in DOMSnapshot's
// reply) and the focused element (DevTools' own `:focus` matching). Neither runs a script in the page.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { queryOne, type Recipe, RECIPES, Snapshot } from '../snapshot/index.ts';
import { BrowserDriver } from './index.ts';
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
