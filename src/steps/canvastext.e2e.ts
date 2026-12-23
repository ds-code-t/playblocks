// Canvas text is switched on where a test needs it: off, a page that looks at its own world finds
// its drawing calls as the browser made them and nothing of PlayBlocks, a Text drawn on a canvas is
// not found and the failure says why it may be; on (a block's setting, at the level page), the
// drawing calls are wrapped and the Text is found and clicked; below page, it is refused.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CHART = `<!doctype html><html><body><canvas id="c" width="300" height="60"></canvas><p id="out">none</p><script>
const g = document.getElementById('c').getContext('2d');
g.font = '20px sans-serif';
g.fillText('Q3', 20, 40);
const said = (e) => { document.getElementById('out').textContent = [e.shiftKey && 'shift', e.ctrlKey && 'control', e.type === 'dblclick' ? 'double-clicked' : 'clicked'].filter(Boolean).join(' '); };
for (const t of ['click', 'dblclick']) document.getElementById('c').addEventListener(t, said);
window.__wrapped = () => ['fillText', 'strokeText', 'clearRect'].filter((n) => !/\\[native code\\]/.test(Function.prototype.toString.call(CanvasRenderingContext2D.prototype[n])));
window.__symbols = () => Object.getOwnPropertySymbols(window).map(String);
</script></body></html>`;

const SPEC = `import { writeFileSync } from 'node:fs';
import { pb, profile, test, trackedValues } from 'playblocks';

const CHART = ${JSON.stringify(CHART)};
const look = async (page) => ({ wrapped: await page.evaluate('__wrapped()'), symbols: await page.evaluate('__symbols()') });
const seen = {};

test.afterAll(() => writeFileSync('seen.json', JSON.stringify(seen)));

test('off', async ({ page }) => {
  await page.route('https://chart.test/', (r) => r.fulfill({ contentType: 'text/html', body: CHART }));
  await page.goto('https://chart.test/');
  seen.off = await look(page);
  await pb('click the "Q3" Text', { timeout: 800 }).catch((e) => { seen.offError = e.message; });
});

test('on', async ({ page }) => {
  profile({ canvasText: true, level: 'page' });
  await page.route('https://chart.test/', (r) => r.fulfill({ contentType: 'text/html', body: CHART }));
  await pb('log "canvas text from here"');
  await page.goto('https://chart.test/');
  seen.on = await look(page);
  await pb('click the "Q3" Text, then ensure the "clicked" Text is visible');
  // A key held with the press is held on the canvas too, and let go after it.
  await pb('shift-click the "Q3" Text, then ensure the "shift clicked" Text is visible');
  await pb('control-click the "Q3" Text, then ensure the "control clicked" Text is visible');
  await pb('double-click the "Q3" Text, then ensure the "double-clicked" Text is visible');
  // What holds the canvas says it.
  await pb('ensure the Page contains "Q3 double-clicked"');
  // Named as anything on the page is: what it keeps is the text drawn.
  await pb('ensure the "Q3" Text is visible as "q", then track "{{q}}" under "drawn"');
  seen.named = trackedValues('drawn').map((v) => v.value);
});

test('below page', async ({ page }) => {
  profile({ canvasText: true, level: 'isolated' });
  await page.route('https://chart.test/', (r) => r.fulfill({ contentType: 'text/html', body: CHART }));
  await page.goto('https://chart.test/');
  await pb('log "nothing"').catch((e) => { seen.belowError = e.message; });
  seen.below = await look(page);
});
`;

test('canvas text: nothing in the page when off, the wrap only where it is switched on, refused below page', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'chart.spec.ts': SPEC,
  });
  await runTests(dir, {});
  const seen = JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8'));
  assert.deepEqual(seen.off, { wrapped: [], symbols: [] }, 'off: nothing of canvas text in the page');
  assert.match(
    seen.offError,
    /Possible cause: the text may be drawn on a canvas, and canvas text is off here \(canvasText: true/,
  );
  assert.deepEqual(
    seen.on.wrapped,
    ['fillText', 'strokeText', 'clearRect'],
    'on: the drawing calls are wrapped',
  );
  assert.deepEqual(seen.on.symbols, ['Symbol(playblocks.canvas)']);
  assert.deepEqual(seen.named, ['Q3']);
  assert.match(
    seen.belowError,
    /needs the level page, and the level in force here is isolated \(level\.steps, from test "below page"\)/,
  );
  assert.deepEqual(seen.below, { wrapped: [], symbols: [] }, 'refused: nothing entered the page');
});
