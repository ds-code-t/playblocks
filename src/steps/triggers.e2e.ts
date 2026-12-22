// The whenever rows that look at the page (a page load, a page change, a signal) look at it from
// outside and in the frame the steps read: a page that watches its own world sees nothing of them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** The page counts what reads it in its own world: its texts, its start and its elements. */
const PAGE = `<!doctype html><html><head><title>Basket</title><script>
window.__reads = [];
const watch = (on, name) => {
  const own = Object.getOwnPropertyDescriptor(on, name);
  Object.defineProperty(on, name, { ...own, get() { window.__reads.push(name); return own.get.call(this); } });
};
watch(HTMLElement.prototype, 'innerText');
watch(Performance.prototype, 'timeOrigin');
watch(Document.prototype, 'title');
const all = Element.prototype.getElementsByTagName;
Element.prototype.getElementsByTagName = function (n) { window.__reads.push('getElementsByTagName'); return all.call(this, n); };
</script></head><body>
<p id="n">3 items</p>
<button onclick="document.getElementById('n').textContent = '4 items'">Add</button>
<button onclick="document.body.append('Page not found')">Break</button>
<button>Nothing</button>
</body></html>`;

/** A page that logs, asks a server that fails, draws an icon, says a word, in a frame too, and goes blank, each at a button. */
const SHOP = `<!doctype html><html><body><main><button>Nothing</button>
<button onclick="console.log('price')">Log</button><button onclick="fetch('/stock').catch(() => 0)">Ask</button>
<button onclick="p.innerHTML = '<svg width=16 height=16><circle cx=8 cy=8 r=8 fill=#d32f2f /><path d=M4,4L12,12M12,4L4,12 stroke=white stroke-width=2 /></svg>'">Cross</button>
<button onclick="p.textContent = 'Stock is low'">Low</button>
<button onclick="const f = document.createElement('iframe'); p.after(f); f.contentDocument.body.textContent = 'Sold out'">Frame</button>
<button onclick="document.body.innerHTML = ''">Empty</button><p id="p"></p></main></body></html>`;

/** One signal of each kind, and three of the same text that differ in where they count. */
const SIGNALS = {
  'new-price': { about: 'x', on: { log: { source: 'console', text: '"price"' } } },
  refused: { about: 'x', on: { log: { source: 'net', status: '>=500' } } },
  told: { about: 'x', on: { log: { kind: 'log', text: '"told"' } } },
  empty: { about: 'x', on: { blank: 0.99995 } },
  cross: { about: 'x', on: { image: { builtin: 'error-icon' } } },
  'low-here': { about: 'x', on: { text: ["'stock is low'"] }, where: { url: '/basket' } },
  'low-there': { about: 'x', on: { text: ["'stock is low'"] }, where: { url: '/orders' } },
  framed: { about: 'x', on: { text: ["'sold out'"] } },
  'low-now': { about: 'x', on: { text: ["'stock is low'"] }, where: { step: '"Low"' } },
};

const SPEC = `import { writeFileSync } from 'node:fs';
import { pb, test, trackedValues } from 'playblocks';

const PAGE = ${JSON.stringify(PAGE)};
const SHOP = ${JSON.stringify(SHOP)};
const SIGNALS = ${JSON.stringify(Object.keys(SIGNALS))};
const count = (key) => trackedValues(key).length;

test('triggers', async ({ page }) => {
  await page.route('https://basket.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const seen = {};
  await pb('whenever the page loads, track "x" under "load"');
  await pb('whenever the page changes, track "x" under "change"');
  await pb('whenever the "page-not-found" signal shows, track "x" under "signal"', async () => {
    await pb('navigate to "https://basket.test/"');
    seen.loaded = count('load');
    await pb('click the "Nothing" Button');
    seen.still = [count('load'), count('change'), count('signal')];
    // As long as before, and other words: a change all the same.
    await pb('click the "Add" Button');
    seen.changed = [count('load'), count('change'), count('signal')];
    await pb('click the "Break" Button');
    seen.broken = [count('load'), count('change'), count('signal')];
    seen.reads = await page.evaluate('window.__reads');
    await pb('reload the page');
    seen.reloaded = count('load');
  });
  writeFileSync('seen.json', JSON.stringify(seen));
});

test('signals', async ({ page }) => {
  await page.route('https://basket.test/**', (r) =>
    r.fulfill(r.request().url().endsWith('/stock') ? { status: 503 } : { contentType: 'text/html', body: SHOP }));
  const names = SIGNALS;
  const seen = {};
  const step = async (line) => {
    const before = names.map(count);
    await pb(line);
    seen[line] = names.filter((n, i) => count(n) > before[i]);
  };
  for (const n of names) await pb('whenever the "' + n + '" signal shows, track "x" under "' + n + '"');
  await pb('whenever the "nobody-knows" signal shows, track "x" under "nobody"', async () => {
    for (const line of [
      'navigate to "https://basket.test/basket"', 'click the "Nothing" Button', 'click the "Log" Button',
      'click the "Nothing" Button in the Main', 'click the "Ask" Button', 'log "I told you"', 'click the "Cross" Button',
      'click the "Low" Button', 'click the 1st "Nothing" Button',
      'click the "Frame" Button', 'click the "Empty" Button',
    ]) await step(line);
  });
  writeFileSync('signals.json', JSON.stringify(seen));
});

test('phrases', async ({ page }) => {
  await page.setContent(PAGE);
  const told = '{{$HOOK.index}} of {{$HOOK.count}}: {{$HOOK.phrase}}';
  await pb('whenever a phrase starts, track "' + told + '" under "starts"');
  await pb('whenever a phrase ends, track "' + told + '" under "ends"', async () => {
    await pb('click the "Nothing" Button and click the "Add" Button');
  });
  const all = (key) => trackedValues(key).map((t) => t.value);
  writeFileSync('phrases.json', JSON.stringify({ starts: all('starts'), ends: all('ends') }));
});
`;

test('a page load, a page change, a signal and each phrase fire their rows, and the page sees no read', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'profiles/default/profile.ts': `import { profile } from 'playblocks';\nexport default profile({ signals: ${JSON.stringify(SIGNALS)} });\n`,
    'triggers.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const seen = JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8'));
  const { still, changed, broken } = seen as Record<string, number[]>;
  assert.equal(seen.loaded, 1);
  assert.deepEqual(changed, [1, still[1] + 1, 0], 'a text of the same length is a change');
  assert.deepEqual(broken, [1, changed[1] + 1, 1], 'the signal is seen');
  assert.equal(seen.reloaded, 2);
  assert.deepEqual(seen.reads, [], 'nothing was read in the page');
  const phrases = JSON.parse(readFileSync(join(dir, 'phrases.json'), 'utf8'));
  const each = ['1 of 2: click the "Nothing" Button', '2 of 2: click the "Add" Button'];
  assert.deepEqual(phrases, { starts: each, ends: each });
  // Every kind a signal is told by: a log's line (once for each), a text where it counts, a picture, a blank screen.
  const signals = JSON.parse(readFileSync(join(dir, 'signals.json'), 'utf8')) as Record<string, string[]>;
  assert.deepEqual(Object.values(signals), [
    [],
    [],
    ['new-price'],
    [],
    ['refused'],
    ['told'],
    ['cross'],
    ['low-here', 'low-now'],
    ['low-here'],
    ['low-here', 'framed'],
    ['empty'],
  ]);
});
