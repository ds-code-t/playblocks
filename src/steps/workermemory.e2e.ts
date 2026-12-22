// What a worker keeps of the tests it has run: nothing of their pages. A step holds the element it found
// for the ones after it, and by the element hang its page, the page's last frame, its feed and its test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const TESTS = 13;

const SPEC = `import { pb, test } from 'playblocks';
import { writeFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

setFlagsFromString('--expose_gc');
const gc = runInNewContext('gc');
const collected = async () => {
  for (let i = 0; i < 4; i++) {
    gc();
    await new Promise((r) => setTimeout(r, 10));
  }
};
const html = '<title>Shop</title><h1>Shop</h1><button onclick="out.textContent = \\'done\\'">Go</button><p id="out">waiting</p>'
  + '<a href="about:blank" target="_blank">Other</a><label>Name <input></label><iframe srcdoc="<button>Inside</button>"></iframe><table>'
  + Array.from({ length: 200 }, (_, i) => '<tr><td>Row ' + i + '</td><td><button>Open ' + i + '</button></td></tr>').join('') + '</table>';

// What the steps of a test hold elements for: input, a name, a check of many, another tab, a frame.
const ways = [
  ['click the "Go" Button', 'ensure the "done" Text is visible'],
  ['click the "Name" Textbox as "field", then enter "Ada" into {{field}}'],
  ['ensure every Button is visible, then ensure it is visible'],
  ['click the "Other" Link', 'switch to the 1st Tab', 'click the "Go" Button'],
  ['click the "Inside" Button', 'click the "Open 3" Button'],
];

const told = { pages: [], tests: [], mb: [] };
for (let i = 0; i < ${TESTS}; i++)
  test('test ' + i, async ({ page }, info) => {
    await collected();
    told.mb.push(process.memoryUsage().heapUsed / 1e6);
    const alive = (refs) => refs.filter((r) => r.deref()).length;
    if (i === ${TESTS - 1})
      writeFileSync('kept.json', JSON.stringify({ pages: alive(told.pages), tests: alive(told.tests), mb: told.mb }));
    told.pages.push(new WeakRef(page));
    told.tests.push(new WeakRef(info));
    await page.setContent(html);
    for (const line of ways[i % ways.length]) await pb(line);
  });
`;

test('a worker lets a page go with its test, whatever its steps held', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'many.spec.ts': SPEC,
  });
  const r = await runTests(dir, {}, process.env);
  assert.equal(r.passed, TESTS, JSON.stringify(r));
  const { pages, tests, mb } = JSON.parse(readFileSync(join(dir, 'kept.json'), 'utf8'));
  // The runner itself may still hold the test before.
  assert.ok(pages <= 1, `${pages} pages of ${TESTS - 1} tests are still in memory`);
  assert.ok(tests <= 1, `${tests} of ${TESTS - 1} tests are still in memory`);
  // Each way has run once by the sixth test: from there on a test leaves nothing behind.
  const grown = mb.at(-1) - mb[5];
  assert.ok(grown < 8, `the worker holds ${grown.toFixed(1)} MB more after ${TESTS - 6} tests more: ${mb}`);
});
