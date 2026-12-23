// What a worker keeps of the tests it has run: nothing of their pages. A step holds the element it found
// for the ones after it, and by the element hang its page, the page's last frame, its feed and its test. And
// what a step loads as it is first needed is loaded from outside the tests: Node keeps where that was asked.
// Nor of the last one that had a page, where the tests after it have none.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** Each way twice, and two tests with no page to look back: the runner itself may still hold the test before. */
const WAYS = 16;
const TESTS = 2 * WAYS;

const SPEC = `import { call, flow, pb, test } from 'playblocks';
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
  + '<a href="about:blank" target="_blank">Other</a><label>Name <input></label><label>Day <input type="date"></label><iframe srcdoc="<button>Inside</button>"></iframe><table>'
  + Array.from({ length: 200 }, (_, i) => '<tr><td>Row ' + i + '</td><td><button>Open ' + i + '</button></td></tr>').join('') + '</table>';

flow('Look', () => pb('ensure the "Shop" Heading is visible'));

// What the steps of a test hold elements for: input, a name, a check of many, another tab, a frame. And what
// loads a part of PlayBlocks as it is first needed.
const ways = [
  ['click the "Go" Button', 'ensure the "done" Text is visible'],
  ['click the "Name" Textbox as "field", then enter "Ada" into {{field}}'],
  ['ensure every Button is visible, then ensure it is visible'],
  ['click the "Other" Link', 'switch to the 1st Tab', 'click the "Go" Button'],
  ['click the "Inside" Button', 'click the "Open 3" Button'],
  ['run "Look" in the background', 'click the "Go" Button'],
  ['run "Look"', 'save the "Shop" Heading as "title"', 'for every Row containing "Row 19", ensure it is visible'],
  ['take a screenshot'],
  ['try the "Nope" Heading is visible', 'try click the "Nope" Button'],
  ['set the "Day" Textbox to "2027-01-02"'],
  ['open a new Browser as "Other"', 'in the "Other" Browser, navigate to "about:blank"'],
  ['whenever the page loads, log "loaded"', 'log "x"'],
  ['save "1.5" number as "n"', 'ensure {{n}} is greater than 1'],
  ['ensure the "Shop" Heading was visible', 'ensure the title is "Shop"'],
  [() => call({ name: 'one', protocol: 'sqlite', sql: 'SELECT 1' })],
  ['save "s3cret-value-77" kept secret as "key", then enter {{key}} into the "Name" Textbox'],
];

const told = { pages: [], tests: [], mb: [] };
for (let i = 0; i < ${TESTS}; i++)
  test('test ' + i, async ({ page }, info) => {
    await collected();
    told.mb.push(process.memoryUsage().heapUsed / 1e6);
    told.pages.push(new WeakRef(page));
    told.tests.push(new WeakRef(info));
    await page.setContent(html);
    for (const line of ways[i % ways.length]) await (typeof line === 'string' ? pb(line, { timeout: 2000 }) : line());
  });
test('one with no page', () => {});
test('and one that looks back', async () => {
  // A wait of the last test that nobody waits for any more is over by then.
  await new Promise((r) => setTimeout(r, 1500));
  await collected();
  const alive = (refs) => refs.flatMap((r, i) => (r.deref() ? [i] : []));
  told.mb.push(process.memoryUsage().heapUsed / 1e6);
  writeFileSync('kept.json', JSON.stringify({ pages: alive(told.pages), tests: alive(told.tests), mb: told.mb }));
});
`;

test('a worker lets a page go with its test, whatever its steps held', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'many.spec.ts': SPEC,
  });
  const r = await runTests(dir, {}, process.env);
  assert.equal(r.passed, TESTS + 2, JSON.stringify(r));
  const { pages, tests, mb } = JSON.parse(readFileSync(join(dir, 'kept.json'), 'utf8'));
  // By their place: each way is told by its first and its second time.
  assert.deepEqual(pages, [], 'pages still in memory');
  assert.deepEqual(tests, [], 'tests still in memory');
  // Once each way has run, a test leaves nothing behind.
  const grown = mb.at(-1) - mb[WAYS];
  assert.ok(grown < 8, `the worker holds ${grown.toFixed(1)} MB more after ${WAYS} tests more: ${mb}`);
});
