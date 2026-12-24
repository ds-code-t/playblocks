// The run timeline's density and its links: every record states the density it was kept at; a
// request started by the page's markup is linked to the element whose address it is, in the frame of
// that moment, at every density; at the density dense a request a script sent says who started it
// (the step's input, or the background) with its async stack: the input its own browser was given last,
// also once the step that gave it is over, but not while another runs there.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE = `<!doctype html><body>
<button id="show">Show</button> <button id="save">Save</button> <button id="later">Later</button>
<p id="msg"></p>
<script>
document.getElementById('show').onclick = () => {
  const i = document.createElement('img');
  i.src = '/pic.png';
  i.alt = 'Picture';
  document.body.append(i);
  setInterval(function pollTimer() { fetch('/poll'); }, 250);
};
document.getElementById('save').onclick = function onSaveClick() {
  setTimeout(() => fetch('/save').then(() => (document.getElementById('msg').textContent = 'Saved')), 200);
};
document.getElementById('later').onclick = function onLaterClick() {
  setTimeout(() => fetch('/later'), 600);
};
</script></body>`;

/** A page that asks again by itself in three ways, with a button that asks nothing and a search that waits until one has typed. */
const POLLS = `<!doctype html><body>
<button>Nothing</button> <label>Search <input id="q"></label>
<script>
(function poll() { fetch('/status'); setTimeout(poll, 300); })();
(function ask() { fetch('/slow').then(() => ask()); })();
(async function loop() { for (;;) { await fetch('/loop'); await new Promise((r) => setTimeout(r, 300)); } })();
let timer, last;
const late = () => {
  if (Date.now() - last >= 200) { timer = undefined; fetch('/search?q=' + document.getElementById('q').value); }
  else timer = setTimeout(late, 50);
};
document.getElementById('q').oninput = function typed() { last = Date.now(); timer ??= setTimeout(late, 50); };
</script></body>`;

/** A list that loads more as it is scrolled to its end, and one that is asked for as its last item comes into view. */
const SCROLLS = `<!doctype html><body>
<ul id="a" aria-label="Orders" style="height:80px;overflow:auto">${'<li>Order</li>'.repeat(40)}<li>Oldest order</li></ul>
<div style="height:2000px"></div><p id="end">The end</p>
<script>
document.getElementById('a').onscroll = function onListScroll() { fetch('/more-orders'); };
new IntersectionObserver(function onEndSeen(all) { if (all.some((x) => x.isIntersecting)) fetch('/more-news'); }).observe(document.getElementById('end'));
</script></body>`;

const SPEC = `import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pb, profile, test } from 'playblocks';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const server = createServer((req, res) => {
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(${JSON.stringify(PAGE)});
  if (req.url === '/polls') return res.writeHead(200, { 'content-type': 'text/html' }).end(${JSON.stringify(POLLS)});
  if (req.url === '/scrolls') return res.writeHead(200, { 'content-type': 'text/html' }).end(${JSON.stringify(SCROLLS)});
  if (req.url === '/slow') return void setTimeout(() => res.end('ok'), 300);
  if (req.url === '/pic.png') return res.writeHead(200, { 'content-type': 'image/png' }).end(PNG);
  res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
});
const ready = new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
test.afterAll(() => server.close());

const walk = async (page: import('@playwright/test').Page) => {
  await ready;
  await page.goto('http://127.0.0.1:' + (server.address() as AddressInfo).port + '/');
  await pb('click the "Show" Button');
  await pb('click the "Save" Button');
  await page.waitForTimeout(700);
  await pb('ensure the "Saved" Text is visible');
};

test('plain', async ({ page }) => {
  await walk(page);
});

test('dense', async ({ page }) => {
  profile({ timeline: 'dense' });
  await walk(page);
});

test('polls', async ({ page }) => {
  profile({ timeline: 'dense' });
  await ready;
  await page.goto('http://127.0.0.1:' + (server.address() as AddressInfo).port + '/polls');
  // Its loop is told by its third round, sent with no input since the second.
  await page.waitForTimeout(1500);
  await pb('click the "Nothing" Button');
  await page.waitForTimeout(1500);
  await pb('enter "Ada Lane" into the "Search" Textbox');
  await page.waitForTimeout(700);
});

test('scrolls', async ({ page }) => {
  profile({ timeline: 'dense' });
  await ready;
  await page.goto('http://127.0.0.1:' + (server.address() as AddressInfo).port + '/scrolls');
  await page.waitForTimeout(500);
  await pb('scroll to the "Oldest order" List Item');
  await page.waitForTimeout(500);
  await pb('scroll to the "The end" Text');
  await page.waitForTimeout(500);
});

test('two browsers', async ({ page }) => {
  profile({ timeline: 'dense' });
  await ready;
  const shop = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/';
  await page.goto(shop);
  await pb('click the "Later" Button');
  await pb('wait for 1 second');
  await pb('open a new Browser as "Alice"');
  await pb('navigate to "' + shop + '", then switch to the 1st Browser');
  await pb('click the "Save" Button');
  const alice = page.context().browser()!.contexts().at(-1)!.pages()[0];
  await alice.evaluate(() => void setTimeout(function aliceTimer() { fetch('/alice'); }, 20));
  await page.waitForTimeout(700);
});
`;

/** A run's records by test title, with their log entries. */
function records(
  dir: string,
): Map<string, { record: Record<string, unknown>; log: Record<string, unknown>[] }> {
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const out = new Map<string, { record: Record<string, unknown>; log: Record<string, unknown>[] }>();
  for (const d of readdirSync(join(res, launch))) {
    const f = join(res, launch, d, 'record.json');
    if (!existsSync(f)) continue;
    const record = JSON.parse(readFileSync(f, 'utf8'));
    const log = readFileSync(join(res, launch, d, 'log.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    out.set((record.test as { title: string }).title, { record, log });
  }
  return out;
}

test('a record states its density; requests link to their element at every density, and to who started them at dense', {
  timeout: 300_000,
}, async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  const run = await runTests(dir, {});
  const recs = records(dir);
  assert.equal(recs.size, 5, JSON.stringify(run).slice(0, 400));
  // A plain run is onFailure.
  const plain = recs.get('plain')!;
  const dense = recs.get('dense')!;
  assert.equal(plain.record.timeline, 'onFailure');
  assert.equal(dense.record.timeline, 'dense');
  for (const r of [plain, dense]) {
    assert.equal(r.record.status, 'passed', JSON.stringify(r.record.errors));
    const net = r.log.filter((e) => e.k === 'net');
    const pic = net.find((e) => /pic\.png/.test(String(e.msg)) && (e.d as { el?: string } | undefined)?.el);
    assert.ok(pic, JSON.stringify(net.slice(0, 8)));
    assert.equal((pic.d as { attr: string }).attr, 'src');
  }
  // Who started a request: only at dense, from its async stack.
  type Caused = { msg: string; d: { cause: string; stack: string[] } };
  const causedIn = (title: string) =>
    recs.get(title)!.log.filter((e) => (e.d as { cause?: string } | undefined)?.cause) as unknown as Caused[];
  /** The first request with a function in its stack. */
  const from = (title: string, fn: string) => {
    const one = causedIn(title).find((e) => e.d.stack.some((l) => l.includes(fn)));
    assert.ok(one, `${fn}: ${JSON.stringify(causedIn(title).slice(0, 6))}`);
    return one.d;
  };
  assert.deepEqual(causedIn('plain'), []);
  const save = from('dense', 'onSaveClick');
  assert.equal(save.cause, 'step');
  assert.ok(
    save.stack.some((l) => /^setTimeout /.test(l)),
    save.stack.join(' | '),
  );
  // A timer that repeats is the page's own from its second round on: a library sets a wait that way too.
  const timer = causedIn('dense').filter((e) => e.d.stack.some((l) => l.includes('pollTimer')));
  assert.ok(
    timer.length > 2 && timer.slice(1).every((e) => e.d.cause === 'background'),
    JSON.stringify(timer),
  );
  // A page that asks again by itself does so after a click that asks nothing too; what one types is the step's.
  const polls = causedIn('polls').map(({ d }) => `${d.stack[0]!.split(' ')[0]} ${d.cause}`);
  for (const fn of ['poll', 'ask', 'loop']) {
    assert.ok(polls.filter((x) => x === `${fn} background`).length > 3, polls.join(', '));
    assert.ok(!polls.includes(`${fn} step`), polls.join(', '));
  }
  assert.deepEqual(
    polls.filter((x) => /^late/.test(x)),
    ['late step'],
  );
  // What a list loads as it is scrolled, by its event or as an item of it comes into view.
  for (const fn of ['onListScroll', 'onEndSeen']) assert.equal(from('scrolls', fn).cause, 'step', fn);
  // The step that runs by then is not what sent it.
  assert.equal(from('two browsers', 'onLaterClick').cause, 'background');
  // Nor is an input what another browser's page sends.
  assert.equal(from('two browsers', 'onSaveClick').cause, 'step');
  assert.equal(from('two browsers', 'aliceTimer').cause, 'background');
});
