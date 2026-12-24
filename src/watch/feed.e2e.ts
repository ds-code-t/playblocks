// The change feed, proved by running: a page that watches its own world runs a real test (enter a
// text, click, check a text, and checks about the past) with the watch stream on, and finds nothing
// of the feed: no name or symbol on its window, no mark on its root element, its own observer and
// the browser's own functions (the canvas's drawing calls too) as they were, and not one call into
// its world while the feed's observer notes its changes and the person's input.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { boxesShowing } from '../driver-browser/index.ts';
import { feedOf, Watch } from './index.ts';
// Hands the feed the masking it is made for.
import '../steps/index.ts';
import { addSecret, dropMasks, maskText } from '../template/index.ts';

/**
 * The order desk. Its first script wraps the calls a script in its world would make to read it,
 * keeps an observer of its own, and counts both; `__look()` says what its world holds.
 */
const DESK = `<!doctype html><html><head><title>Desk</title><script>
(() => {
  const calls = {};
  const wrap = (owner, name) => {
    const own = owner[name];
    owner[name] = function (...a) { calls[name] = (calls[name] || 0) + 1; return own.apply(this, a); };
  };
  for (const name of ['getAttribute', 'hasAttribute', 'closest', 'matches', 'querySelectorAll', 'getBoundingClientRect', 'getClientRects', 'checkVisibility'])
    wrap(Element.prototype, name);
  wrap(Document.prototype, 'querySelectorAll');
  wrap(Document.prototype, 'elementFromPoint');
  wrap(window, 'getComputedStyle');
  wrap(EventTarget.prototype, 'addEventListener');
  wrap(EventTarget.prototype, 'dispatchEvent');
  let records = 0;
  new MutationObserver((l) => { records += l.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const native = (f) => typeof f === 'function' && /\\[native code\\]/.test(Function.prototype.toString.call(f));
  window.__calls = () => { const now = { ...calls }; for (const k of Object.keys(calls)) delete calls[k]; return now; };
  window.__look = () => ({
    names: Object.getOwnPropertyNames(window).sort(),
    symbols: Object.getOwnPropertySymbols(window).map(String).sort(),
    root: [...Object.getOwnPropertyNames(document.documentElement), ...Object.getOwnPropertySymbols(document.documentElement).map(String), ...document.documentElement.getAttributeNames()],
    notNative: ['MutationObserver', 'PerformanceObserver', 'ResizeObserver', 'IntersectionObserver', 'Event', 'ProgressEvent', 'queueMicrotask', 'setTimeout']
      .filter((n) => !native(window[n]))
      .concat(['observe', 'disconnect', 'takeRecords'].filter((n) => !native(MutationObserver.prototype[n])))
      .concat(['removeEventListener'].filter((n) => !native(EventTarget.prototype[n])))
      .concat(['fillText', 'strokeText', 'clearRect'].filter((n) => !native(CanvasRenderingContext2D.prototype[n]))),
    records,
  });
})();
</script></head><body>
<h1>Order desk</h1>
<label>Name <input id="name"></label>
<button id="save" onclick="save()">Save</button>
<p id="hello"></p>
<p id="note" aria-selected="false">quiet</p>
<script>
function save() {
  document.getElementById('hello').textContent = 'Hello ' + document.getElementById('name').value;
  const toast = document.createElement('p');
  toast.textContent = 'Saved';
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 400);
}
// What the page does by itself while no step runs.
function busy() {
  const note = document.getElementById('note');
  note.textContent = 'busy';
  note.setAttribute('aria-selected', 'true');
  const row = document.createElement('p');
  row.textContent = 'A late row';
  document.body.appendChild(row);
}
</script></body></html>`;

const SPEC = `import { writeFileSync } from 'node:fs';
import { pb, test } from 'playblocks';

const DESK = ${JSON.stringify(DESK)};

test('the desk', async ({ page, browser }) => {
  await page.route('https://desk.test/', (r) => r.fulfill({ contentType: 'text/html', body: DESK }));
  await page.goto('https://desk.test/');
  await pb('enter "Ada" into the "Name" Textbox');
  await pb('click the "Save" Button');
  await pb('ensure the "Saved" Text was visible');
  await pb('ensure the "Hello Ada" Text is visible');
  // No step runs now: the page changes by itself and a person clicks and types. Whatever calls
  // into the page's world from here on is an observer's.
  const steps = await page.evaluate('__calls()');
  await page.evaluate('setTimeout(busy, 50)');
  await page.mouse.click(60, 60);
  await page.locator('#name').focus();
  await page.keyboard.type('Bo');
  await page.waitForTimeout(700);
  const idle = await page.evaluate('__calls()');
  const look = await page.evaluate('__look()');
  // The past is asked after the page changed by itself, too.
  await pb('ensure the "A late row" Text was visible in the last 10 seconds');
  // The same page in the same browser with nothing of PlayBlocks on it.
  const plain = await (await browser.newContext()).newPage();
  await plain.route('https://desk.test/', (r) => r.fulfill({ contentType: 'text/html', body: DESK }));
  await plain.goto('https://desk.test/');
  const twin = await plain.evaluate('__look()');
  writeFileSync('seen.json', JSON.stringify({ steps, idle, look, twin }));
});
`;

interface Look {
  names: string[];
  symbols: string[];
  root: string[];
  notNative: string[];
  records: number;
}

test('a page that watches its own world sees nothing of the change feed', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'desk.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const seen = JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8')) as {
    steps: Record<string, number>;
    idle: Record<string, number>;
    look: Look;
    twin: Look;
  };
  const added = (now: string[], plain: string[]) => now.filter((n) => !plain.includes(n));
  assert.deepEqual(added(seen.look.names, seen.twin.names), [], 'no name on the window');
  // Canvas text is off by default: nothing of it either.
  assert.deepEqual(added(seen.look.symbols, seen.twin.symbols), [], 'no symbol on the window');
  assert.deepEqual(seen.look.root, seen.twin.root, 'no mark on the root element');
  assert.deepEqual(seen.look.notNative, [], "the browser's own observers and timers are untouched");
  assert.ok(seen.look.records > 0, "the page's own observer still gets its records");
  // While no step ran, the page changed and a person clicked and typed: not one call in its world.
  assert.deepEqual(seen.idle, {}, 'no call into the page while the feed notes its changes');
  // The watch stream got all of it, through the feed.
  const results = readdirSync(join(dir, 'test-results'), { recursive: true }).map(String);
  const rows = readFileSync(
    join(dir, 'test-results', results.find((f) => f.endsWith('watch.ndjson'))!),
    'utf8',
  )
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { kind: string; sub?: string; target?: string; chars?: number });
  const has = (what: string, pred: (r: (typeof rows)[number]) => boolean) => assert.ok(rows.some(pred), what);
  has('the click on Save', (r) => r.kind === 'input' && r.sub === 'click' && /Save/.test(r.target ?? ''));
  has('the typing, summarised', (r) => r.kind === 'input' && r.sub === 'type' && (r.chars ?? 0) >= 2);
  has('a page change', (r) => r.kind === 'dom' && r.sub === 'mutation');
  t.diagnostic(`calls into the page's world during the steps: ${JSON.stringify(seen.steps)}`);
});

test('the stamp tells every change from outside, and exactly with the observer', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const html = `<style>#menu ul { display: none } #menu:hover ul { display: block }</style>
    <input id="a"><input id="c" type="checkbox"><p id="p" aria-selected="false">text</p>
    <div id="menu">Menu<ul><li>Open</li></ul></div><select id="s"><option>One</option><option>Two</option></select>
    <div id="list" style="height:50px;overflow:auto"><p style="height:300px">long</p></div>
    <div id="open"></div><div id="closed"></div><x-late></x-late><div style="height:3000px"></div>
    <script>
      document.getElementById('open').attachShadow({ mode: 'open' }).innerHTML = '<p>inside</p><input type="checkbox">';
      window.__closed = document.getElementById('closed').attachShadow({ mode: 'closed' });
      window.__closed.innerHTML = '<p>inside</p>';
    </script>`;
  const changes: [string, (page: import('@playwright/test').Page) => Promise<unknown>, boolean][] = [
    ['a text change', (p) => p.evaluate(() => (document.getElementById('p')!.textContent = 'new')), true],
    ['a new node', (p) => p.evaluate(() => document.body.append(document.createElement('p'))), true],
    ['typing', (p) => p.locator('#a').pressSequentially('ab'), true],
    ['a tick', (p) => p.locator('#c').click(), true],
    [
      'a box ticked partly by a script',
      (p) => p.evaluate(() => ((document.getElementById('c') as HTMLInputElement).indeterminate = true)),
      false,
    ],
    [
      'a box ticked partly inside an open shadow root',
      (p) =>
        p.evaluate(
          () => (document.getElementById('open')!.shadowRoot!.querySelector('input')!.indeterminate = true),
        ),
      false,
    ],
    [
      'a list scrolled by a script',
      (p) => p.evaluate(() => (document.getElementById('list')!.scrollTop = 40)),
      false,
    ],
    [
      'a definition that comes for a component that waits for it',
      (p) => p.evaluate(() => customElements.define('x-late', class extends HTMLElement {})),
      false,
    ],
    ['a menu opened by hover', (p) => p.locator('#menu').hover(), true],
    ['an option chosen', (p) => p.locator('#s').selectOption('Two'), true],
    [
      'a change inside an open shadow root',
      (p) =>
        p.evaluate(
          () => (document.getElementById('open')!.shadowRoot!.firstElementChild!.textContent = 'new'),
        ),
      true,
    ],
    [
      'a change inside a closed shadow root',
      (p) =>
        p.evaluate(
          () =>
            ((window as unknown as { __closed: ShadowRoot }).__closed.firstElementChild!.textContent = 'new'),
        ),
      true,
    ],
    [
      'a value set by a script',
      (p) => p.evaluate(() => ((document.getElementById('a') as HTMLInputElement).value = 'z')),
      true,
    ],
    ['a scroll', (p) => p.mouse.wheel(0, 300), true],
    ['a window resized', (p) => p.setViewportSize({ width: 900, height: 500 }), true],
    ['the address', (p) => p.evaluate(() => (location.hash = 'there')), true],
    // Nothing draws this attribute, so no counter of Chrome's moves: only the observer tells it.
    [
      'an attribute nothing draws',
      (p) => p.evaluate(() => document.getElementById('p')!.setAttribute('aria-selected', 'true')),
      false,
    ],
    [
      'an attribute nothing draws inside an open shadow root',
      (p) =>
        p.evaluate(() =>
          document
            .getElementById('open')!
            .shadowRoot!.firstElementChild!.setAttribute('aria-selected', 'true'),
        ),
      false,
    ],
  ];
  for (const observed of [false, true]) {
    const page = await browser.newPage();
    await page.route('https://desk.test/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://desk.test/');
    const feed = feedOf(page);
    if (observed) await feed.keep('log');
    await page.waitForTimeout(200);
    const still = await feed.stamp();
    assert.ok(still, 'a stamp');
    await page.waitForTimeout(200);
    assert.deepEqual(await feed.stamp(), still, 'a page left alone keeps its stamp');
    for (const [name, change, fromOutside] of changes) {
      const before = await feed.stamp();
      await change(page);
      await page.waitForTimeout(150);
      const after = await feed.stamp();
      const told = before?.any !== after?.any;
      assert.equal(
        told,
        observed || fromOutside,
        `${name}, ${observed ? 'with the observer' : 'from outside'}`,
      );
    }
    // A pointer that moved leaves the content as it was; a change of the document does not.
    if (observed) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.mouse.move(5, 5);
      const before = await feed.stamp();
      await page.locator('#menu').hover();
      await page.locator('#a').focus();
      await page.waitForTimeout(150);
      const moved = await feed.stamp();
      assert.notEqual(moved?.any, before?.any);
      assert.equal(moved?.content, before?.content);
      await page.evaluate(() => document.body.append('more'));
      assert.notEqual((await feed.stamp())?.content, before?.content);
    }
    // One read, timed.
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) await feed.stamp();
    t.diagnostic(
      `one stamp ${observed ? 'with the observer' : 'from outside'}: ${((performance.now() - t0) / 50).toFixed(2)} ms`,
    );
    await page.close();
  }
});

test('a document written in place keeps its feed: the log, the input and the stamp', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const feed = feedOf(page);
  const rows: { kind: string; sub?: string }[] = [];
  feed.onRow((r) => rows.push(r));
  await feed.keep('log');
  await feed.keep('input');
  await page.goto('data:text/html,<p>first</p>');
  const start = Date.now() - 1000;
  await page.setContent('<button id="b">Go</button><input id="pin" autocomplete="one-time-code">');
  await page.evaluate(() => {
    const p = document.createElement('p');
    p.textContent = 'Saved';
    document.body.append(p);
    setTimeout(() => p.remove(), 100);
  });
  await page.click('#b');
  await page.locator('#pin').pressSequentially('4321');
  await page.waitForTimeout(400);
  const log = await feed.changes(start);
  assert.ok(
    log.some((e) => e.text === 'Saved' && e.kind === 'appear'),
    JSON.stringify(log),
  );
  // A secret field's value is never kept.
  assert.ok(!JSON.stringify(log).includes('4321'), JSON.stringify(log));
  assert.ok(
    log.some((e) => e.value === '[redacted]'),
    JSON.stringify(log),
  );
  assert.ok(
    rows.some((r) => r.kind === 'input' && r.sub === 'click'),
    JSON.stringify(rows),
  );
  // The stamp tells a new document apart; what the one before kept is told still.
  const before = await feed.stamp();
  await page.goto('data:text/html,<p>second</p>');
  assert.notEqual((await feed.stamp())?.any, before?.any);
  assert.ok((await feed.changes(start)).some((e) => e.text === 'Saved'));
  assert.ok((await feed.changes(Date.now() - 60_000)).every((e) => !JSON.stringify(e).includes('4321')));
});

test('a part of a known secret in an element is masked whatever elements the rest of it stands in', async (t) => {
  const browser = await chromium.launch({ channel: detectBrowsers()[0]?.channel });
  t.after(() => browser.close());
  t.after(dropMasks);
  const page = await browser.newPage();
  const feed = feedOf(page);
  await feed.keep('log');
  await page.goto('data:text/html,<main></main>');
  addSecret('Qzkvw Xjbqp Vfgxz');
  addSecret('Kv7Cut-9xYz');
  const told = async (html: string) => {
    const since = Date.now();
    await page.evaluate((markup) => {
      document.querySelector('main')!.innerHTML = markup;
    }, html);
    await page.waitForTimeout(20);
    return (await feed.changes(since)).filter((e) => e.kind === 'appear').map((e) => e.text);
  };
  for (const [html, want] of [
    // One inside another, the words round the innermost in three of them.
    ['Your Qzk<b>vw <i>Xjbqp <u>Vfg</u></i>x</b>z key', ['******', '******', '******']],
    ['<a>go to <b>K<i>v7<u>Cu</u></i>t</b>-9x</a>Yz', ['go to ******', '******', '******', '******']],
    // After other words, behind a script and white space, and on lines of their own.
    ['<b>Qzkvw</b><script>1</script>\n\n  <i>Xjb</i>qp <u>Vfgxz</u>', ['******', '******', '******']],
    ['<p>Qzkvw</p><p>Xj<b>bqp</b></p><p>Vfgxz</p>', ['******', '******', '******', '******']],
    // What a part of it is like, in other words.
    ['<b>Qzk</b> <i>vw</i> <u>Xjbqp</u>', ['Qzk', 'vw', 'Xjbqp']],
  ] as const)
    assert.deepEqual(await told(html), want, html);
});

test('a frame that comes to another site again is counted exactly, its scroll too', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(req.url === '/' ? '<iframe></iframe>' : '<p>words</p><div style="height:3000px"></div>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    await browser.close();
    server.close();
  });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  const feed = feedOf(page);
  await feed.keep('count');
  for (const [i, host] of ['localhost', '127.0.0.1', 'localhost', 'other.localhost'].entries()) {
    await page.locator('iframe').evaluate((f, src) => {
      (f as HTMLIFrameElement).src = src;
    }, `http://${host}:${port}/${i}`);
    await page.frameLocator('iframe').getByText('words').waitFor();
    await page.waitForTimeout(300);
    const before = await feed.stamp();
    assert.equal(before?.exact, true, `${host}, ${i}`);
    await page.frames()[1].evaluate(() => scrollTo(0, 500));
    await page.waitForTimeout(100);
    assert.notEqual((await feed.stamp())?.any, before?.any, `a scroll on ${host}, ${i}`);
  }
});

test('a change inside a cross-site frame moves the stamp, from outside and with the observer', async (t) => {
  const { createServer } = await import('node:http');
  const serve = (html: string) =>
    new Promise<{ close: () => void; port: number }>((resolve) => {
      const server = createServer((_q, r) => {
        r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        r.end(html);
      });
      server.listen(0, '127.0.0.1', () =>
        resolve({ close: () => server.close(), port: (server.address() as { port: number }).port }),
      );
    });
  const child = await serve('<!doctype html><p id="t">first</p>');
  // 127.0.0.1 and localhost are different sites, so the frame runs in a process of its own.
  const parent = await serve(
    `<!doctype html><p>Parent</p><iframe src="http://localhost:${child.port}/"></iframe>`,
  );
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    await browser.close();
    child.close();
    parent.close();
  });
  for (const observed of [false, true]) {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${parent.port}/`);
    const frame = page.frames().find((f) => f.url().includes(`localhost:${child.port}`));
    assert.ok(frame, 'the cross-site frame loaded');
    const feed = feedOf(page);
    if (observed) await feed.keep('log');
    await page.waitForTimeout(200);
    const before = await feed.stamp();
    await frame.evaluate(() => {
      document.getElementById('t')!.textContent = 'second, and longer';
    });
    await page.waitForTimeout(150);
    const after = await feed.stamp();
    const how = observed ? 'with the observer' : 'from outside';
    assert.notEqual(after?.any, before?.any, `the frame's change moves the stamp, ${how}`);
    assert.notEqual(after?.content, before?.content, `the frame's change moves the content, ${how}`);
    await page.waitForTimeout(200);
    const still = await feed.stamp();
    await page.waitForTimeout(200);
    assert.deepEqual(await feed.stamp(), still, `a page left alone keeps its stamp, ${how}`);
    await page.close();
  }
});

test('a page that shows a typed secret long after its last letter is seen to repeat it', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<label>Code <input></label><p>nothing</p><script>
    const show = (v) => { document.querySelector('p').textContent = 'later ' + v; };
    document.querySelector('input').oninput = (e) => { const v = e.target.value; setTimeout(() => show(v), 2200); };
  </script>`);
  const feed = feedOf(page);
  await feed.keep('log');
  const owner = {};
  addSecret('ZQ7x-Vault9', { owner });
  t.after(() => dropMasks(owner));
  const from = Date.now();
  await page.locator('input').focus();
  await feed.whileTyping('ZQ7x-Vault9', async (secret) => {
    assert.ok(secret);
    for (const c of 'ZQ7x-Vault9') {
      await page.keyboard.press(c);
      await page.waitForTimeout(30);
    }
  });
  await page.waitForTimeout(1500);
  assert.equal(maskText('later ZQ7x'), 'later ZQ7x', 'nothing says yet that it is repeated');
  await page.waitForTimeout(1500);
  assert.equal(maskText('later ZQ7x'), 'later ******');
  const texts = (await feed.changes(from)).map((e) => e.text);
  assert.ok(texts.includes('later ******'), JSON.stringify(texts));
  assert.deepEqual(
    texts.filter((text) => /ZQ7/.test(text)),
    [],
  );
});

test('what shows once its animation is over, or at another size of the window, is in the log', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>
      @keyframes away { from, to { opacity: 0 } } .last { animation: away .3s }
      .small { display: none } @media (max-width: 700px) { .small { display: block } }
    </style><h1>Desk</h1><p class="small">Small screen</p>`);
  const feed = feedOf(page);
  await feed.keep('log');
  await page.waitForTimeout(200);
  const from = Date.now();
  await page.evaluate(async () => {
    const p = document.createElement('p');
    p.className = 'last';
    p.textContent = 'At last';
    document.body.append(p);
    await new Promise((r) => setTimeout(r, 600));
    p.remove();
  });
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: 600, height });
  await page.waitForTimeout(200);
  await page.setViewportSize({ width, height });
  const texts = (await feed.changes(from)).map((e) => e.text);
  assert.deepEqual([texts.includes('At last'), texts.includes('Small screen')], [true, true], String(texts));
});

test('what fades in, and what a frame that fades in tells, is in the log though nothing asked meanwhile', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>
      @keyframes in { from { opacity: 0 } } .toast { animation: in .1s }
      #popup { opacity: 0; transition: opacity .1s } #popup.open { opacity: 1 }
    </style>
    <div id="popup"><iframe srcdoc="<p>Waiting</p>"></iframe></div>`);
  const feed = feedOf(page);
  await feed.keep('log');
  await page.waitForTimeout(200);
  const from = Date.now();
  await page.evaluate(async () => {
    const tell = (doc: Document, text: string) => {
      const p = doc.createElement('p');
      p.className = 'toast';
      p.textContent = text;
      doc.body.append(p);
      return p;
    };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const frame = document.querySelector('iframe')!.contentDocument!;
    const popup = document.getElementById('popup')!;
    tell(document, 'Saved');
    const unseen = tell(frame, 'Out of sight');
    await wait(300);
    document.querySelector('.toast')!.remove();
    unseen.remove();
    popup.className = 'open';
    await wait(200);
    const told = tell(frame, 'Hello');
    await wait(200);
    told.remove();
    popup.remove();
  });
  const texts = (await feed.changes(from)).map((e) => e.text);
  for (const text of ['Saved', 'Hello', 'Waiting']) assert.ok(texts.includes(text), `${text}: ${texts}`);
  assert.ok(!texts.includes('Out of sight'), String(texts));
});

test('a value that a script sets, what a style writes of an element, and what is in a closed shadow root are in the log', async (t) => {
  const browser = await chromium.launch({ channel: detectBrowsers()[0]?.channel });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const feed = feedOf(page);
  await feed.keep('log');
  await page.setContent(`<style>#s::before { content: "Key " attr(data-key) } #s::after { content: "!" }</style>
    <input id="f" value="One"><p id="s" data-key="A-1" data-n="1">is it</p><p id="n" data-n="1">Plain</p><div id="h"></div>
    <script>window.r = h.attachShadow({ mode: 'closed' }); r.innerHTML = '<p>Inside</p><input value="In">'</script>`);
  const { closed } = await boxesShowing(page, { holds: () => false });
  assert.equal(await feed.newRoots({ open: true, closed }), true);
  const since = Date.now();
  assert.deepEqual(await feed.changes(since), [], 'what stood in the root did not appear then');
  const before = await feed.stamp();
  await page.evaluate(() => {
    const { f, s, n, r } = window as unknown as Record<string, HTMLInputElement>;
    f!.value = 'Two';
    s!.dataset.key = 'B-2';
    n!.dataset.n = '2';
    r!.querySelector('p')!.textContent = 'New inside';
    r!.querySelector('input')!.value = 'Set';
  });
  const told = (await feed.changes(since)).map(({ kind, text, value }) => [kind, value ?? text]);
  assert.deepEqual(told.sort(), [
    ['change', 'Key B-2is it!'],
    ['change', 'New inside'],
    ['change', 'Set'],
    ['change', 'Two'],
  ]);
  assert.ok(before!.exact && (await feed.stamp())!.any !== before!.any);
  // How the page stood has it too, in the element that holds the root.
  const past = (await feed.past(since))!;
  const [first, last] = [past.moments(since)[0]!, past.moments(since).at(-1)!];
  const html = (at: number) => past.at(at);
  assert.match(html(first), /<div[^>]*id="h"[^>]*><p[^>]*>Inside<\/p>/);
  assert.match(html(last), /<div[^>]*id="h"[^>]*><p[^>]*>New inside<\/p>/);
});

test('a node that is away and shown for a moment is told where it stood then', async (t) => {
  const browser = await chromium.launch({ channel: detectBrowsers()[0]?.channel });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const feed = feedOf(page);
  await feed.keep('log');
  await page.setContent(
    `<style id="s">.k { display: none }</style><body style="margin:0"><p class="k" style="position:absolute;left:40px;top:60px;margin:0">Kv7-key</p>`,
  );
  const { boxes, nodes } = await boxesShowing(page, { holds: (text) => text.includes('Kv7') });
  assert.deepEqual([boxes, nodes.map((n) => n.away)], [[], [true]]);
  assert.deepEqual(await feed.trails(nodes, Date.now()), [undefined], 'it is looked at from now on');
  const at = Date.now();
  const frames = (n: number) =>
    page.evaluate(async (many) => {
      for (let i = 0; i < many; i++) await new Promise((done) => requestAnimationFrame(done));
    }, n);
  await frames(3);
  assert.deepEqual((await feed.trails(nodes, at))[0]!.round, undefined);
  await page.evaluate('s.disabled = true');
  await frames(3);
  await page.evaluate('s.disabled = false');
  await frames(3);
  const [left, top] = (await feed.trails(nodes, at))[0]!.round!;
  assert.deepEqual([left, top], [40, 60]);
  assert.deepEqual((await feed.trails(nodes, Date.now()))[0]!.round, undefined, 'and is away again');
});

test('a page that writes a typed secret another way and goes at once tells what it made of it first', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://desk.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<input><p>nothing</p>' }),
  );
  await page.goto('https://desk.test/');
  const feed = feedOf(page);
  await feed.keep('log');
  const owner = {};
  addSecret('ZQ7x-Vault9', { owner });
  t.after(() => dropMasks(owner));
  await page.locator('input').focus();
  await feed.whileTyping('ZQ7x-Vault9', () => page.keyboard.type('ZQ7x-Vault9'));
  await page.waitForTimeout(1500);
  const from = Date.now();
  await page.evaluate(() => {
    const field = document.querySelector('input')!;
    field.value = field.value.toUpperCase();
    document.querySelector('p')!.textContent = `Paid with ${field.value}`;
    location.href = '/gone';
  });
  await page.waitForURL('**/gone');
  const texts = (await feed.changes(from)).map((e) => e.text);
  assert.ok(texts.includes('Paid with ******'), JSON.stringify(texts));
  assert.ok(!/ZQ7/i.test(JSON.stringify(texts)), JSON.stringify(texts));
});

test('a kept answer of a server that repeats a typed secret holds none of it, whole or begun', async (t) => {
  const server = createServer((req, res) => {
    if (req.url === '/') {
      res.setHeader('content-type', 'text/html');
      return res.end(`<input><label>Pass <input type="password" value="kestrel &amp; moon"></label><p>Hi kestrel &amp; moon</p>
        <button type="submit" name="reset-password">Reset</button><label>API key <textarea>AB-19-key</textarea></label><script>
        const f = document.querySelector('input'), known = { key: 'AB-19-key' };
        f.oninput = () => fetch('/find?q=' + encodeURIComponent(f.value));
      </script>`);
    }
    const q = new URL(req.url!, 'http://x').searchParams.get('q');
    res.setHeader('content-type', 'application/json');
    res.setHeader('x-for', String(q));
    res.end(JSON.stringify({ found: `rows for ${q}`, n: 3 }));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const bodyDir = tempDir(t, 'pb-bodies-');
  const watch = new Watch({ bodyDir });
  await watch.attach(page);
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  const owner = {};
  addSecret('ZQ7x-Vault9', { owner });
  t.after(() => dropMasks(owner));
  await page.locator('input').first().focus();
  await feedOf(page).whileTyping('ZQ7x-Vault9', () => page.keyboard.type('ZQ7x-Vault9'));
  await page.waitForTimeout(800);
  const kept = readdirSync(bodyDir).map((f) => readFileSync(join(bodyDir, f), 'utf8'));
  assert.ok(
    kept.some((text) => text.includes('rows for ******')),
    JSON.stringify(kept),
  );
  assert.deepEqual(
    kept.filter((text) => /ZQ/.test(text)),
    [],
  );
  // Nor what the server wrote into the page's own secret fields, wherever that answer says it.
  assert.deepEqual(
    kept.filter((text) => /kestrel|AB-19/.test(text)),
    [],
  );
  assert.ok(kept.some((text) => /value="\[redacted\]"[\s\S]*reset-password/.test(text)));
});
