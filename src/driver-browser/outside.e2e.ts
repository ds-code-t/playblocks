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
import { outline, outlineLines, queryOne, type Recipe, RECIPES, Snapshot } from '../snapshot/index.ts';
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

test('a frame with a border and padding: both readers lay its document inside them and mark one focused element', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 600, height: 400 } });
  await page.setContent(`<body style="margin:0"><input id="top" aria-label="Top">
    <iframe style="position:absolute;left:40px;top:60px;width:300px;height:100px;border:7px solid #999;padding:5px 1px 2px 11px"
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
  const { x, y } = (await page.frameLocator('iframe').locator('button').boundingBox())!;
  assert.deepEqual(outsideRead, { inside: [78, 82], focused: ['input'] });
  assert.deepEqual([x, y], outsideRead.inside, 'where Playwright finds it');
  assert.deepEqual(inPage, outsideRead);
});

/** The markup of a read, a line for each tag, its refs numbered as they come: two reads of one page compare. */
function markupOf(html: string): string[] {
  const seen = new Map<string, string>();
  for (const m of html.matchAll(/ data-pb-id="([^"]+)"/g)) seen.set(m[1], `#${seen.size}`);
  return html
    .replace(
      / (data-pb-(?:id|cover|taker|flat|frame|hover-by|canvas|scope))="([^"]+)"/g,
      (_m, a, ref) => ` ${a}="${seen.get(ref) ?? ref}"`,
    )
    .replace(/ data-pb-wrote="[^"]+"/g, (mark) => mark.replace(/\bn\d+/g, (ref) => seen.get(ref) ?? ref))
    .split(/(?=<)/);
}

test('both readers give the same markup, the same text as drawn and the same levels', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const driver = new BrowserDriver(page);
  const read = async (recipe: Recipe) => {
    const file = await driver.snapshot(recipe);
    const snap = new Snapshot(file);
    return {
      markup: markupOf(file.html),
      nodes: snap.nodes.map((n) => [n.tag, n.name, n.text, n.level, snap.heldValue(n)]),
      sheets: driver.lastSheets.length,
      frames: file.frames?.map((f) => [Math.round(f.offset.x), Math.round(f.offset.y)]),
    };
  };
  const both = async (what: string) => {
    const outside = await read(RECIPES.step);
    assert.equal(driver.lastBase?.base, 'domsnapshot');
    const inPage = await read({ ...RECIPES.step, base: 'walker' });
    assert.equal(driver.lastBase?.base, 'walker');
    assert.deepEqual(inPage, outside, what);
    return outside;
  };
  // The kept page: labels, shadow roots open and closed, a frame, covers, a hover rule, the top layer,
  // links over two lines, a mark and a star the style draws, a secret, the focus in a shadow root.
  await page.goto(pathToFileURL(join(import.meta.dirname, 'fixtures', 'reader.html')).href);
  await page.waitForSelector('html[data-ready]');
  await both('the kept page');

  // What it has not: lists, case, columns, a picture behind a text, blends, a frame in a frame.
  await page.setContent(`<title>More</title><style>
      .kg::after { content: " " attr(data-unit) } .icon::before { content: "\\2605" / "Star" }
      .up, .up input { text-transform: uppercase } .title { text-transform: capitalize }
      .town::placeholder, #none::placeholder { text-transform: uppercase } .up .town::placeholder { text-transform: capitalize }
      .drop::first-letter { font-size: 2em; text-transform: uppercase } .narrow { width: 90px }
      .lead { width: 220px; font: 16px monospace } .lead::first-line { text-transform: uppercase } .two { columns: 2; width: 300px }
      .dark { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='8' height='8' fill='%23224466'/%3E%3C/svg%3E"); color: #fff }
      .blend { mix-blend-mode: multiply; background: #ff0; color: #808 }
    </style>
    <ul><li>Apple</li><li style="list-style:square">Pear</li></ul>
    <ol start="4"><li>Four</li><li value="9">Nine</li></ol><ol reversed><li>Two</li><li>One</li></ol>
    <div class="up"><input placeholder="find a shop"><input type="submit" value="place order"><i hidden>not yet</i></div>
    <input class="town" placeholder="find a town"><textarea class="town" placeholder="any notes"></textarea>
    <p class="up"><input class="town" placeholder="near the sea"></p>
    <p class="title">one two-three don't</p><p class="drop">read as drawn</p>
    <p class="up">pay now stra&szlig;e</p><p class="narrow">hello wide  world
      of <a href="#a">things that wrap</a></p>
    <p class="lead">it was <b>a cold</b> night, and <a href="#d">the stra&szlig;e went on for</a> miles</p>
    <div class="lead"><p>one in the other goes the same way</p><p>and only the first</p></div>
    <p class="lead"><span style="display:inline-block">apart</span> is not</p>
    <div class="two">Lorem ipsum <a href="#b">dolor sit amet consectetur adipiscing elit sed</a> eiusmod tempor incididunt ut labore</div>
    <p><span class="icon">Fav</span> <span class="kg" data-unit="kg">12</span></p>
    <p class="dark">On a picture</p><p class="blend">Blend</p><p style="border-left:4px solid #c81e1e">Could not save</p>
    <pre>a
  b</pre><p style="transform:scale(.5);transform-origin:0 0">Small print</p>
    <div style="display:contents">Loose <b>words</b></div><div style="visibility:hidden">gone <b style="visibility:visible">back</b></div>
    <details open><summary>Open</summary>Inside</details><div style="content-visibility:hidden"><p>Never</p></div>
    <select multiple size="2"><option selected>C</option><option selected>D</option></select><input type="password" value="hunter22">
    <input type="checkbox" id="partly" aria-label="All">
    <iframe style="width:320px;height:130px;border:7px solid #999" srcdoc="<p>In a frame</p><iframe srcdoc='<button>Deep</button>' style='width:200px;height:50px;border:0'></iframe>"></iframe>
    <dialog><p>Sure?</p><button>Yes</button></dialog>`);
  await page.frameLocator('iframe').frameLocator('iframe').locator('button').waitFor();
  await page.locator('#partly').evaluate((e) => ((e as HTMLInputElement).indeterminate = true));
  const { markup, frames } = await both('the page with the rest');
  assert.equal(frames?.length, 2);
  assert.ok(markup.some((l) => l.includes('data-pb-border="200,30,30"')));
  assert.ok(markup.some((l) => l.includes('data-pb-marker="9. "')));
  assert.ok(markup.some((l) => l.includes('data-pb-checked="mixed"')));
  for (const words of [
    'data-pb-words="FIND A SHOP"',
    'data-pb-words="FIND A TOWN"',
    'data-pb-words="ANY NOTES"',
    'data-pb-words="Near The Sea"',
    'NOT YET',
    "One Two-Three Don't",
    // The first line of a block, over what stands in it and no further.
    'A COLD',
    'and only the first',
    ' IS NOT',
  ])
    assert.ok(
      markup.some((l) => l.includes(words)),
      words,
    );
  // A ref of a frame in a frame names its element there.
  const deep = new Snapshot(await driver.snapshot({ ...RECIPES.step, base: 'walker' }));
  const ref = queryOne(deep, 'the "Deep" Button').ref;
  assert.match(ref, /^f\d+f\d+n\d+$/);
  assert.equal(await (await driver.handle(ref)).textContent(), 'Deep');

  // Text drawn on a canvas is read only where it is asked for.
  await page.setContent('<canvas width="200" height="40" style="width:100px"></canvas>');
  await page.evaluate(() => {
    const note = { text: 'Total 12', x: 20, y: 10, w: 60, h: 12 };
    Object.defineProperty(window, Symbol.for('playblocks.canvas'), {
      value: new WeakMap([[document.querySelector('canvas')!, [note]]]),
    });
  });
  for (const canvasText of [false, true]) {
    const [outside, inPage] = [
      await driver.snapshot(RECIPES.step, { canvasText }),
      await driver.snapshot({ ...RECIPES.step, base: 'walker' }, { canvasText }),
    ].map((f) => markupOf(f.html.replace(/data-pb-id="[^"]*c0"/, '')));
    assert.deepEqual(inPage, outside);
    assert.equal(outside.join('').includes('Total 12'), canvasText);
  }
});

/** Layouts where the page's order alone says wrongly what lies over what, or what a box cuts off. */
const words = 'Some words of a paragraph that go on for a while and wrap onto the next line. ';
const sheet = 'position:absolute;inset:0';
const LAYOUTS: Record<string, string> = {
  'a button floated beside a heading': `<button style="float:right">New</button><h2>Orders</h2><p>${words}</p>`,
  'floats in a float, and a list floated with no end': `<div style="float:left;width:300px"><button style="float:right">In</button><h4>Head</h4></div>
    <ul style="padding:0">${'<li style="float:left"><a href="#" style="display:block">Tab</a></li>'.repeat(3)}</ul><h2>Other</h2><p>${words}</p>`,
  'terms and labels floated before what they name': `<dl><dt style="float:left;width:90px">Owner</dt><dd style="margin:0">Ada</dd></dl>
    <label style="float:left;width:90px">Name</label><div><input></div>`,
  'a float in the page of a shadow root, and in a line': `<div id="host"></div><h2>Words</h2><h3>Head <span>in <button style="float:right">Go</button></span></h3>
    <p style="margin-top:-15px">Pulled up</p><script>host.attachShadow({ mode: 'open' }).innerHTML = '<button style="float:right">Shadow</button>'</script>`,
  'a cell over several rows': `<table>${'<tr><td rowspan="5" style="vertical-align:bottom"><button>Go</button> <a href="#">link</a> text<div role="img" style="height:6px"></div></td><td>a</td></tr>'}${'<tr style="background:#eee" role="row"><td>b</td></tr>'.repeat(4)}</table>`,
  'rows with room between them': `<table style="border-spacing:20px">${'<tr role="row"><td>a</td><td>b</td></tr>'.repeat(2)}</table>`,
  'a ground behind a card, and one behind the page': `<div style="position:fixed;inset:0;z-index:-1"><i>far</i></div><h1>Hello</h1>
    <div style="position:relative;z-index:0"><div style="${sheet};z-index:-1"><b style="position:relative">back</b></div><h2>Front</h2><button>Go</button><div style="overflow:hidden"><a href="#">Cut</a></div></div>`,
  'fields and what is pulled over their end': `<input style="width:200px"><button style="margin-left:-45px">Go</button><select style="width:90px"><option>a</select><button style="margin-left:-60px">Go</button>
    <div style="overflow:hidden;height:50px" role="note">A <button>b</button></div><div style="margin-top:-45px;height:50px" role="note">B</div>`,
  'the order of a grid and of a flex box': `<div style="display:grid"><button style="grid-area:1/1;order:1">One</button><button style="grid-area:1/1">Two</button></div>
    <div style="display:flex"><button style="order:2;margin-left:-20px">A</button><button>B</button><div style="display:contents"><button style="margin-left:-20px">C</button></div></div>`,
  'a link round a block beside a float': `<button style="float:right">Edit</button><a href="#"><div style="height:50px">Card <b>body</b></div></a><a href="#">Before <div>Card</div> after</a>`,
  'what is placed outside the box it is written in': `<div style="overflow:hidden;height:30px" role="note">Bar <div style="position:absolute;top:60px"><a href="#">Item</a></div><div style="position:fixed;top:120px"><button>Fixed</button></div></div>`,
  'what is placed in a box that cuts it off': `<div style="position:relative;overflow:hidden;height:30px" role="note">Bar <div style="position:absolute;top:60px"><a href="#">Item</a></div></div>
    <div style="transform:translate(0);overflow:hidden;height:30px" role="note">Moved <div style="position:fixed;top:90px"><button>Fixed</button></div></div><p>${words}</p>`,
  'one really over another': `<div style="position:relative;width:300px"><button>Under</button><h2>Title</h2><div style="${sheet};background:#cfc" role="note">Sheet</div></div>
    <header style="position:fixed;top:0;left:0;right:0;height:40px;background:#333" role="banner"><a href="#">Home</a></header>`,
  'a clear link over a card, one its style stretches, and a dimmed card': `<style>.c{position:relative;width:300px}.over{position:absolute;inset:0}.far::after,.dim::after{content:"";position:absolute;inset:0}.dim::after{background:rgba(255,255,255,.7)}</style>
    <div class="c"><h3>Card</h3><p>Words</p><a class="over" href="#a"></a></div><div class="c"><h3>Next</h3><a class="far" href="#b">Read</a></div><div class="c dim"><h3>Loading</h3><button>Buy</button></div>`,
  'controls their own style draws: a dot, a switch, a box, one with its colour behind its words, one that tints itself': `<style>.own{position:relative;z-index:0}.own::after{content:"";position:absolute;inset:0;background:#06c}.under::after{z-index:-1}.tint::after{background:rgba(0,0,0,.3)}.s{display:inline-block;width:40px;height:20px}</style>
    <button class="own" aria-label="Dot" style="width:20px;height:20px"></button> <button class="own s" role="switch" aria-label="Wifi"></button> <input type="checkbox" class="own" style="appearance:none;width:18px;height:18px" aria-label="Agree">
    <button class="own under">Save</button> <button class="own under"><b>Send</b></button> <button class="own tint"><b>More</b></button> <button aria-label="Star"><i class="own s"></i></button> <section class="own s" role="region" aria-label="Map"></section>`,
  'a panel over the words of what is wider than it, and a picture under a scrim': `<h1>Title</h1><h2><a href="#t">Linked</a></h2><p>Free</p><div style="${sheet};width:200px;height:110px;background:#cfc" role="note">Panel</div>
    <div style="position:relative"><img alt="Hero" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='80'%3E%3Crect width='300' height='80' fill='teal'/%3E%3C/svg%3E"><div style="${sheet};background:rgba(0,0,0,.4)"></div></div>`,
  'a page that does not scroll sideways, with a drawer beside it and a sheet under it': `<style>body{overflow-x:hidden}</style><p>Here</p><div style="position:absolute;left:900px;top:10px">Beside</div><div style="height:900px"></div><p>Low</p>
    <div style="position:fixed;left:0;top:520px;width:300px;height:200px;background:#eee">Filters</div>`,
  'a chat with its newest line below, and a row that reads from right to left, scrolled and not': `${[0, 1].map((k) => `<div class="s${k}" style="height:90px;width:300px;overflow:auto;display:flex;flex-direction:column-reverse">${'<p>Line</p>'.repeat(12)}</div><div dir="rtl" class="s${k}" style="width:300px;overflow:auto;white-space:nowrap">${'<button style="width:80px">Cell</button>'.repeat(12)}</div>`).join('')}
    <img src="data:," alt="" onerror="for (const e of document.querySelectorAll('.s1')) e.scrollBy(-100, -100)">`,
  'a page that does not scroll': `<style>body{overflow:hidden}</style><p>Here</p><div style="height:900px"></div><p>Low</p>`,
  'a body that scrolls in a page that does not': `<style>html{overflow:hidden;height:100%}body{overflow:auto;height:100%;margin:0}</style><p>Here</p><div style="height:900px"></div><p>Low</p>`,
  'a frame that scrolls and one that does not': `${['', 'scrolling="no"'].map((no) => `<iframe ${no} width="300" height="90" srcdoc="<button style='float:right'>F</button><h2>Frame</h2><div style='height:300px'></div><button>Deep</button>"></iframe>`).join('')}`,
};

test('both readers say the same of what lies over what and what is in sight, whatever the layout', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
  const driver = new BrowserDriver(page);
  const told = async (recipe: Recipe) => {
    const snap = new Snapshot(await driver.snapshot(recipe));
    return snap.nodes.map((n) => {
      // What a person does first, on which element by its place: each reader numbers its refs its own way.
      const steps = n.reveal?.map((r) => `${r.action} ${snap.byRef.get(r.target)?.order ?? r.target}`);
      return `${n.tag} "${n.text}": ${n.level} ${steps?.join(', ') ?? ''}`;
    });
  };
  for (const [name, html] of Object.entries(LAYOUTS)) {
    await page.setContent(`<!doctype html><body>${html}</body>`);
    for (const f of page.frames()) await f.waitForLoadState();
    const outside = await told(RECIPES.step);
    assert.equal(driver.lastBase?.base, 'domsnapshot');
    assert.deepEqual(outside, await told({ ...RECIPES.step, base: 'walker' }), name);
  }
});

test('words a style draws over a button hide it, behind it or let through they do not, and a clear sheet hides nothing', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
  const button = async (drawn: string) => {
    await page.setContent(`<style>.card::after { position: absolute; left: 0; top: 0; font-size: 60px; ${drawn} }</style>
      <div class="card" style="position:relative;width:200px"><button>Buy</button></div>`);
    return queryOne(new Snapshot(await new BrowserDriver(page).snapshot()), 'every Button').level;
  };
  assert.equal(await button('content: "SOLD"'), 'reachable');
  assert.equal(await button('content: "SOLD"; z-index: -1'), 'visible');
  assert.equal(await button('content: "SOLD"; pointer-events: none'), 'visible');
  assert.equal(await button('content: ""; inset: 0'), 'visible');
  // A sheet with no words hides as much as its colour does, and one the pointer goes through is looked through too.
  const sheet = 'content: ""; inset: 0; background:';
  assert.equal(await button(`${sheet} rgba(255, 255, 255, 0.7)`), 'reachable');
  assert.equal(await button(`${sheet} rgba(0, 0, 0, 0.08)`), 'visible');
  assert.equal(
    await button(`${sheet} linear-gradient(rgba(255, 255, 255, 0.15), rgba(0, 0, 0, 0))`),
    'visible',
  );
  assert.equal(await button(`${sheet} rgba(255, 255, 255, 0.7); pointer-events: none`), 'visible');
  assert.equal(await button(`${sheet} #fff; pointer-events: none`), 'reachable');
});

test('what an element is drawn with by its own style never covers it, but for a sheet over its own words', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
  const told = async (drawn: string, words = '', more = '', tag = 'button', which = 'after') => {
    await page.setContent(`<style>#e { position: relative; min-width: 20px; min-height: 20px; ${more} }
      #e::${which} { content: ""; position: absolute; inset: 0; ${drawn} }</style><${tag} id="e" aria-label="It">${words}</${tag}>`);
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const n = snap.nodes.find((x) => x.el.id === 'e')!;
    return n.cover === n.ref ? 'covered by itself' : n.level;
  };
  const blue = 'background: #06c';
  // With no words, its drawing is all there is of it: before it or after it, a colour or a picture.
  for (const which of ['before', 'after']) {
    assert.equal(await told(blue, '', '', 'button', which), 'visible', which);
    assert.equal(await told(`${blue}; pointer-events: none`, '', '', 'button', which), 'visible', which);
  }
  assert.equal(await told('background: linear-gradient(#06c, #039)', '', '', 'div role="slider"'), 'visible');
  assert.equal(await told('position: static; display: block; height: 20px; background: #06c'), 'visible');
  // Words over their own ground, in the button or in what it holds.
  const ground = 'z-index: 0; background: none';
  for (const words of ['Save', '<span>Save</span>'])
    assert.equal(await told(`${blue}; z-index: -1`, words, ground), 'visible', words);
  // A control's colour while the mouse is over it, and the words of an icon button, in no colour.
  for (const words of ['Save', '<span>Save</span>'])
    assert.equal(await told('background: rgba(0, 0, 0, 0.3)', words), 'visible', words);
  assert.equal(await told(blue, 'Close', 'color: transparent'), 'visible');
  // Words its style draws over its words are its own too.
  assert.equal(await told('content: "Save"', 'Save'), 'visible');
  // Nothing of its words shows; and a text dimmed while it loads is no control.
  for (const words of ['Save', '<span>Save</span>'])
    assert.equal(await told(blue, words), 'covered by itself', words);
  const said = outlineLines(new Snapshot(await new BrowserDriver(page).snapshot()), { mode: 'human' }).join(
    '\n',
  );
  assert.match(said, /button "Save".* ~its words are drawn over/, said);
  assert.equal(await told('background: rgba(255, 255, 255, 0.7)', 'Total', '', 'p'), 'covered by itself');
});

test('light words are seen on what is drawn under them, whatever it is, and not on their own colour', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
  const driver = new BrowserDriver(page);
  const over = 'color:#fff;position:absolute;left:10px;top:10px;margin:0';
  const card = (under: string, more = '') =>
    `${more}<div style="position:relative;height:80px">${under}<h2 id="x" style="${over}">Sail</h2></div>`;
  const box = (colour: string) => `<div style="position:absolute;inset:0;background:${colour}"></div>`;
  const photo = `<img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='80'%3E%3Crect width='300' height='80' fill='navy'/%3E%3C/svg%3E">`;
  const drawn = (colour: string) =>
    `<style>#x{color:#fff;position:relative;z-index:0;background:none;border:0}#x::before{content:"";position:absolute;inset:0;background:${colour};z-index:-1}</style><button id="x">Save</button>`;
  const far = '<div style="height:2000px"></div>';
  const shaped = (under: string) =>
    `<h2 id="x" style="background:${under};background-clip:text;color:transparent">Sail</h2>`;
  const seen = {
    "the button's own ::before": drawn('#06c'),
    'its own ::before over its own white box': drawn('#06c').replace('background:none', 'background:#fff'),
    'a gradient of its own':
      '<button id="x" style="color:#fff;background:linear-gradient(#06c,#039)">Save</button>',
    'a gradient behind the page':
      '<style>body{background:linear-gradient(#024,#036)}</style><p id="x" style="color:#fff">Sail</p>',
    'a photo': card(photo),
    'a photo under a tint': card(photo + box('rgba(0,0,0,.3)')),
    'an SVG': card('<svg width="300" height="80"><rect width="300" height="80" fill="navy"/></svg>'),
    'a canvas': card('<canvas width="300" height="80"></canvas>'),
    'a box beside them': card(box('navy')),
    'a box beside them, below the window': card(box('navy'), far),
    'its own ::before, below the window': far + drawn('#06c'),
    'a gradient cut to their shape': shaped('linear-gradient(#024, #036)'),
    'a black one, in a word of it': shaped('#000')
      .replace('Sail', '<b id="x">Sail</b>')
      .replace('id="x"', ''),
    'their own line alone':
      '<body style="background:#000"><p id="x" style="color:transparent;-webkit-text-stroke:1px #fff">Sail</p>',
    'their shadow alone': '<p id="x" style="color:transparent;text-shadow:0 0 2px #000">Sail</p>',
    // The button shows, though its words do not.
    'a spinner in their place':
      '<style>#x{color:transparent;border:0;background:none;position:relative}#x::after{content:"";position:absolute;width:9px;height:9px;border:2px solid #333}</style><button id="x">Save</button>',
    'a grey bar in their place': '<p id="x" style="color:transparent;background:#ccc">Sail</p>',
    'a drawing, whose words take no colour':
      '<svg width="90" height="30"><text id="x" y="20" style="color:transparent">Sail</text></svg>',
  };
  const trap = '<p id="x" style="color:#fff">Trap</p>';
  const unseen = {
    'the page': trap,
    'a dark page, on a white box': `<style>html{background:navy}body{background:#fff}</style>${trap}`,
    'a white box beside them': card(box('navy') + box('#fff')),
    'a white ::before of its own': drawn('#fff'),
    'the page, with a dark box over them': `${trap}<div style="position:absolute;left:0;top:300px;width:300px;height:50px;background:navy"></div>`,
    'the page, in no colour': trap.replace('#fff', 'transparent'),
    'the page, in next to none': trap.replace('#fff', 'oklch(0.5 0.1 200 / 0.03)'),
    'the page, with no fill': trap.replace('#fff', '#000;-webkit-text-fill-color:transparent'),
    'nothing cut to their shape': shaped('none'),
    'their own white box on a dark one': `<div style="background:navy;padding:20px">${trap.replace('#fff', '#fff;background:#fff')}</div>`,
  };
  for (const recipe of [RECIPES.step, { ...RECIPES.step, base: 'walker' as const }]) {
    const told = async (html: string) => {
      await page.setContent(`<!doctype html><body>${html}</body>`);
      const n = new Snapshot(await driver.snapshot(recipe)).nodes.find((x) => x.el.id === 'x')!;
      return n.why ?? n.level;
    };
    for (const [on, html] of Object.entries(seen))
      assert.equal(await told(html), on.includes('below') ? 'reachable' : 'visible', `on ${on}`);
    for (const [on, html] of Object.entries(unseen)) assert.equal(await told(html), 'no ink', `on ${on}`);
  }
});

test('a submit or reset button the page gives no value reads as what the browser draws on it, in its own language', async (t) => {
  const inputs = `<input type="submit" id="a"><input type="reset" id="b" aria-label="Clear"><input type="submit" id="c" value="">
    <iframe srcdoc="<input type='submit' id='d' style='text-transform:uppercase'>"></iframe>`;
  const read = async (lang: string, recipe: Recipe) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
      args: [`--lang=${lang}`],
      // Linux takes the language from here.
      env: { ...(process.env as Record<string, string>), LANGUAGE: lang },
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(inputs);
    await page.frameLocator('iframe').locator('input').waitFor();
    const { html } = await new BrowserDriver(page).snapshot(recipe);
    return [...html.matchAll(/ id="(\w)"[^>]*? data-pb-shown="([^"]*)"/g)].map((m) =>
      m.slice(1, 3).join(' '),
    );
  };
  const english = ['a Submit', 'b Reset', 'c ', 'd SUBMIT'];
  assert.deepEqual(await read('en-US', RECIPES.step), english);
  assert.deepEqual(await read('en-US', { ...RECIPES.step, base: 'walker' }), english);
  assert.deepEqual(await read('de-DE', RECIPES.step), ['a Senden', 'b Zurücksetzen', 'c ', 'd SENDEN']);
});

test('what a closed details holds stays out of sight after a script of the page measured it, and no read measures it', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<details><summary>History</summary><p>Since <button>Undo</button></p>loose words</details>
    <div style="content-visibility:hidden"><p>Kept for later</p></div><p>After</p>`);
  const driver = new BrowserDriver(page);
  const read = async (recipe: Recipe = RECIPES.step) => {
    const file = await driver.snapshot(recipe);
    const nodes = new Snapshot(file).nodes.map((n) => [n.tag, n.text, n.level]);
    return { nodes, markup: markupOf(file.html) };
  };
  const first = await read();
  assert.deepEqual(
    first.nodes.filter(([tag]) => tag === 'button').map(([, , level]) => level),
    ['reachable'],
  );
  assert.deepEqual(await read({ ...RECIPES.step, base: 'walker' }), first);
  assert.deepEqual(await read(), first, 'the read in the page measured nothing there');
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('p, button')) el.getBoundingClientRect();
  });
  assert.deepEqual(await read(), first);
  assert.deepEqual(await read({ ...RECIPES.step, base: 'walker' }), first);
});

test('a page under print emulation is read from outside, as it would be printed', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>.paper { display: none }
      @media print { .paper { display: block } .screen { display: none } button { width: 333px } }</style>
    <p class="paper">Printed by Ada</p><p class="screen">Menu</p><button>Go</button>`);
  const driver = new BrowserDriver(page);
  const read = async () => {
    const snap = new Snapshot(await driver.snapshot());
    assert.equal(driver.lastBase?.base, 'domsnapshot');
    const shown = snap.nodes.filter((n) => n.tag === 'p' && n.level === 'visible').map((n) => n.text);
    return { shown, wide: Math.round(queryOne(snap, 'the "Go" Button').box!.w) };
  };
  const { wide } = await read();
  assert.ok(wide < 100);
  await page.emulateMedia({ media: 'print' });
  assert.deepEqual(await read(), { shown: ['Printed by Ada'], wide: 333 });
  await page.emulateMedia({ media: null });
  assert.deepEqual(await read(), { shown: ['Menu'], wide });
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
    <div id="size">Read <span style="display:inline-block;transform:scale(0)">flat</span> <span style="font-size:0">tiny</span></div>
    <label>Password <input id="pw" type="password"></label>
    <textarea id="long"></textarea>`);
  await page.fill('#pw', 's3cret-word');
  const long = 'word '.repeat(124);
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
  assert.equal(byId('size').text, 'Read');
  // The markup holds the letters a person reads, so what is kept reads the same.
  assert.match(file.html, />SAVE {3}NOW</);
  // A password's value: held for the step, masked in the kept frame, nowhere in what is written.
  const pw = byId('pw');
  assert.equal(pw.value, '******');
  assert.equal(snap.heldValue(pw), 's3cret-word');
  assert.ok(!JSON.stringify(file).includes('s3cret'), 'the written file holds no password');
  // A long value: held in full, cut in the kept frame, which says so with the full length.
  const ta = byId('long');
  assert.equal(snap.heldValue(ta), long);
  assert.equal(ta.value, long.slice(0, 499));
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
    // A line break of the page's source is a blank, on one line and at the end of a column.
    source: '<div style="width:500px">One\n   two   three\n   <b>four</b>\n   <i>five</i></div>',
    // One that the page keeps is one.
    kept: '<pre style="width:500px">Line one\nLine two</pre>',
    keptapart: '<pre style="width:500px"><b>one</b>\n<i>two</i>\nthree</pre>',
    keptwrap: '<p style="white-space:pre-wrap">one two three\nfour</p>',
    line: '<p style="white-space:pre-line;width:500px">one   two\n   three</p>',
    columns: '<div style="columns:2;column-gap:10px;width:200px;height:20px"><b>alphabet</b> betas</div>',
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
  // A box of its own beside a text on its line is another thing to read; what only touches is not.
  await page.setContent(`<style>.row { width: 300px; position: relative }</style>
    <div class="row" id="float"><b style="float:left">9</b>Items in it</div>
    <div class="row" id="right"><b style="float:right">9</b>Items in it</div>
    <div class="row" id="badge">Mail<b style="position:absolute">3</b></div>
    <div class="row" id="price" style="display:flex"><span>$</span><span>12</span><span>.99</span></div>
    <div class="row" id="turned" style="display:flex;flex-direction:row-reverse;gap:9px"><i>one</i><i>two</i></div>`);
  const file2 = await new BrowserDriver(page).snapshot();
  const snap2 = new Snapshot(file2);
  const beside = Object.fromEntries(
    snap2.nodes.flatMap((n) => {
      const id = n.el.getAttribute('id');
      return id ? [[id, n.text]] : [];
    }),
  );
  assert.deepEqual(beside, {
    float: '9 Items in it',
    right: '9 Items in it',
    badge: 'Mail 3',
    price: '$12.99',
    turned: 'one two',
  });
});

test('a page just read and the file kept of it give each element one fingerprint', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>.up { text-transform: uppercase }</style>
    <p class="up">shipping address</p><p>one<br>two</p><p>Shown <span style="display:none">hidden</span></p>
    <label>Colour <select><option>red</option><option>blue</option></select></label>
    <input class="up" placeholder="find a shop"><button class="up">pay now</button>
    <table><tr><td class="up">new orders</td><td>12</td></tr></table>`);
  const file = await new BrowserDriver(page).snapshot();
  const live = new Snapshot(file);
  const kept = new Snapshot(JSON.parse(JSON.stringify(file)));
  const outlineOf = (s: Snapshot) => outlineLines(s);
  assert.ok(outlineOf(live).length > 8);
  assert.deepEqual(outlineOf(live), outlineOf(kept));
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
  const { boxes: shown } = await boxesShowing(page, { holds: (text) => text.includes('4111') });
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
