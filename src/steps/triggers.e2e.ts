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

const SPEC = `import { writeFileSync } from 'node:fs';
import { pb, test, trackedValues } from 'playblocks';

const PAGE = ${JSON.stringify(PAGE)};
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
});
