// Steps that run at once, or in the background: each goes on in the browser, the tab or the app it began in,
// and moves by its own words alone. The page each presses counts, so a step in the wrong one is seen there.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { pageAfter, pageBefore, pagesOf } from '../record-tools/index.ts';
import { listRecords, readLog, resultsDir } from '../records/index.ts';
import { loadSnapshot } from '../snapshot/index.ts';

const AT_ONCE = `import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { flow, inBackground, pb, resolve, step, test, waitFor } from 'playblocks';

const html = (name: string) => \`<title>\${name}</title><h1>\${name}</h1><output>0</output>
  <button onclick="const o = document.querySelector('output'); o.textContent = +o.textContent + 1">Save</button>\`;
const url = (name: string) => \`data:text/html,\${encodeURIComponent(html(name))}\`;
const count = async (p: Page) => Number(await p.locator('output').textContent());
const SAVE = 'click the "Save" Button';
const three = async (line = SAVE) => { for (let i = 0; i < 3; i++) await pb(line); };

flow('Three', () => three());
flow('Three in Alice', () => three(\`in the "Alice" Browser, \${SAVE}\`));
flow('Three in the tab', () => three(\`in the 2nd Tab, \${SAVE}\`));
flow('Goes to Alice', async () => { await pb('switch to the "Alice" Browser'); await three(); });
flow('Goes to the tab', async () => { await pb('switch to the 2nd Tab'); await three(); });
flow('Goes to the app', async () => {
  await pb('switch to the "Orders" App');
  for (let i = 0; i < 3; i++) await pb('ensure the "Bread" Text is visible');
});
const given = flow('Given a page', () => three());

let tabby: Page;
let alice: Page;
/** The test's own browser in focus, its 1st of two tabs in front; "Alice" beside it, the "Orders" App open behind. */
test.beforeEach(async ({ page, context }) => {
  await page.goto(url('Main'));
  tabby = await context.newPage();
  await tabby.goto(url('Tabby'));
  await pb(\`open a new Browser as "Alice", then navigate to "\${url('Alice')}"\`);
  await pb('open the "Orders" App, then switch to the 1st Browser, then switch to the 1st Tab');
  alice = context.browser()!.contexts().flatMap((c) => c.pages()).find((p) => p.url() === url('Alice'))!;
});

/** What runs, and how often each page is pressed: the test's own, its 2nd tab, Alice's. */
const CASES: [string, () => Promise<unknown>, [number, number, number]][] = [
  ['a browser in front of a run in the background', () => pb('in the "Alice" Browser, run "Three" in the background'), [0, 0, 3]],
  ['that beside lines of the test', async () => { await pb('in the "Alice" Browser, run "Three" in the background'); await three(); }, [3, 0, 3]],
  ['lines in a browser, in the background', async () => { await pb('run "Three in Alice" in the background'); await three(); }, [3, 0, 3]],
  ['the same in code', () => Promise.all([pb('run "Three in Alice"'), three()]), [3, 0, 3]],
  ['a flow that goes to a browser, in the background', async () => { await pb('run "Goes to Alice" in the background'); await three(); await waitFor('Goes to Alice'); await pb(SAVE); }, [4, 0, 3]],
  ['the same from code', async () => {
    inBackground('Steps', async () => { await pb('switch to the "Alice" Browser'); await three(); });
    await three();
    await waitFor('Steps');
    await pb(SAVE);
  }, [4, 0, 3]],
  ['a tab in front of a run in the background', async () => { await pb('in the 2nd Tab, run "Three" in the background'); await three(); }, [3, 3, 0]],
  ['lines in a tab, in the background', async () => { await pb('run "Three in the tab" in the background'); await three(); }, [3, 3, 0]],
  ['a flow that goes to a tab, in the background', async () => { await pb('run "Goes to the tab" in the background'); await three(); await waitFor('Goes to the tab'); await pb(SAVE); }, [4, 3, 0]],
  ['a flow that goes to an app, in the background', async () => { await pb('run "Goes to the app" in the background'); await three(); }, [3, 0, 0]],
  ['steps of their own at once, one in each', () => Promise.all([
    step('Alice', async () => { await pb('switch to the "Alice" Browser'); await three(); }),
    step('the tab', async () => { await pb('switch to the 2nd Tab'); await three(); }),
    step('own', () => three()),
  ]), [3, 3, 3]],
  ['a flow that is given a page', () => given({ page: alice }), [0, 0, 3]],
  ['the steps under a line that is given a page', () => pb('in the Default Context:', { page: alice }, () => three()), [0, 0, 3]],
  ['a line goes on where the flow it ran went', async () => { await pb(\`run "Goes to the tab", then \${SAVE}\`); await pb(SAVE); }, [0, 5, 0]],
];
for (const [name, run, pressed] of CASES)
  test(name, async ({ page }) => {
    await run();
    for (const ran of ['Three', 'Three in Alice', 'Three in the tab', 'Goes to the app']) await waitFor(ran).catch(() => undefined);
    expect([await count(page), await count(tabby), await count(alice)]).toEqual(pressed);
  });

test('$BROWSER is the one its own steps are in', async ({ page }) => {
  const seen: Record<string, unknown[]> = { alice: [], own: [] };
  const look = async (into: unknown[], name: string, ms: number) => {
    for (let i = 0; i < 6; i++) {
      await pb(\`save "{{$BROWSER.name}}" as "\${name}"\`, async () => void into.push(resolve(\`{{\${name}}}\`)));
      await page.waitForTimeout(ms);
    }
  };
  await Promise.all([
    step('Alice', async () => { await pb('switch to the "Alice" Browser'); await look(seen.alice, 'a', 30); }),
    step('own', () => look(seen.own, 'o', 37)),
  ]);
  expect(seen).toEqual({ alice: Array(6).fill('Alice'), own: Array(6).fill('main') });
});

test('lines side by side in code, one of which goes elsewhere: the next says where it is', async ({ page }) => {
  // Where none of them goes elsewhere there is nothing to say.
  await Promise.all([pb(SAVE), pb('in the "Alice" Browser, log "there"'), pb('log "here"')]);
  await pb(SAVE);
  await Promise.all([pb('switch to the "Alice" Browser'), pb('wait for 1 second')]);
  await expect(pb(SAVE)).rejects.toThrow(/this line could be in the "Alice" Browser or the 1st Browser[^]*in a step of their own/);
  await pb('log "a line that needs no browser runs"');
  await pb(\`in the "Alice" Browser, \${SAVE}\`);
  await pb(\`switch to the 1st Browser, then \${SAVE}\`);
  await pb(SAVE);
  await Promise.all([pb('switch to the 2nd Tab'), pb('wait for 1 second')]);
  await expect(pb(SAVE)).rejects.toThrow(/could be in the 2nd Tab or the 1st Tab/);
  await pb(\`switch to the 1st Tab, then \${SAVE}\`);
  expect([await count(page), await count(tabby), await count(alice)]).toEqual([5, 0, 1]);
});
`;

test('steps that run at once keep the browser, the tab and the app they are in', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2, fullyParallel: true, timeout: 60_000 });\n",
    'tests/atonce.spec.ts': AT_ONCE,
  });
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [16, 0, 0], JSON.stringify(s.failures, null, 1));
});

const LEFT = `import { pb, test } from 'playblocks';
const html = (name: string) => \`<title>\${name}</title><h1>The page of \${name}</h1><button>Add</button><input placeholder="Card">\`;
const url = (name: string) => \`data:text/html,\${encodeURIComponent(html(name))}\`;

test('a step in another browser fails, and one on the test\\'s own page runs after it', async ({ page }) => {
  await page.goto(url('Main'));
  await pb(\`open a new Browser as "Alice", then navigate to "\${url('Alice')}", then switch to the 1st Browser\`);
  await pb('enter "4" into the "Card" Textbox');
  let failed: unknown;
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 }).catch((e) => (failed = e));
  await pb('click the "Add" Button');
  await pb('in the "Alice" Browser, click the "Add" Button');
  throw failed;
});
`;

test("the page a step in another browser left is that browser's", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/left.spec.ts': LEFT,
  });
  await runTests(dir, {}).catch(() => undefined);
  const results = resultsDir(dir);
  const [run] = listRecords(results);
  const pages = pagesOf(results, run);
  const st = (words: RegExp) => [...pages.steps].find(([, e]) => words.test(e.msg))![0];
  const title = (p?: { file: string }) => p && loadSnapshot(p.file, dir).file.meta?.title;
  const nope = st(/"Nope"/);
  assert.equal(title(pageAfter(pages, nope)), 'Alice');
  assert.equal(title(pageAfter(pages, st(/^enter "4"/))), 'Main');
  assert.equal(title(pageBefore(pages, st(/^click the "Add"/))), 'Main');
  assert.notEqual(title(pageBefore(pages, nope)), 'Main');
  // What a look at the run tells of it.
  const cli = async (...argv: string[]) =>
    JSON.stringify(await main(argv, { out: () => {}, cwd: dir, env: {} }));
  assert.match(
    await cli('shots.at', run.id, '--step', String(nope)),
    /text on the page kept at[^"]*The page of Alice/,
  );
  assert.match(await cli('glance', '--run', run.id), /page of Alice/);
});

const OPTIONS = `import { pb, test } from 'playblocks';
const said = (n: number, more = '') => async () => { for (let i = 0; i < n; i++) await pb(\`log "line \${i}\${more}"\`); };
test('whenever', async () => {
  await pb('whenever a step ends, log "end once" once', said(4));
  await pb('whenever a step starts, log "start once" once', said(4));
  await pb('whenever a phrase ends, log "phrase once" once', said(4));
  await pb('whenever a phrase starts, log "spaced" spaced by 1 hour', said(4));
  await pb('whenever a step ends, log "late" delayed by 1 hour', said(4));
  await pb('whenever a step ends, log "each"', said(4));
});
`;

test("a whenever line on a step's or a phrase's moment keeps its options", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/options.spec.ts': OPTIONS,
  });
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0, JSON.stringify(s.failures));
  const log = readLog(join(resultsDir(dir), listRecords(resultsDir(dir))[0].id)).filter((e) => e.k === 'log');
  const times = (words: string) => log.filter((e) => e.msg === words).length;
  assert.deepEqual(
    ['end once', 'start once', 'phrase once', 'spaced', 'late', 'each'].map(times),
    [1, 1, 1, 1, 0, 4],
  );
});
