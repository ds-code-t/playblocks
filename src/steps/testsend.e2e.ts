// What a test leaves for its end runs while its pages are open: its background runs, `afterTest(…)` and
// `run "…" when the test ends`, whoever opened the page and however the test ended. A failure keeps its
// page as it was then, before the next of them touches it, and one that fails stops none of the rest.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { type RunRecord, readLog } from '../records/index.ts';

const SPEC = `import { afterTest, flow, inBackground, pb, test as base, waitFor } from 'playblocks';

const html = '<title>Shop</title><button onclick="n.textContent = +n.textContent.slice(6) + 1; n.textContent = \\'Added \\' + n.textContent; console.log(n.textContent)">Add</button><p id="n">Added 0</p>';
const add = () => pb('click the "Add" Button');
const nope = () => pb('click the "Nope" Button', { timeout: 300 });
flow('Put back', add);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
flow('Slow add', async () => {
  await wait(300);
  await add();
});
const test = base.extend<{ shop: string }>({
  shop: async ({ page }, use) => {
    await page.setContent(html);
    await use('open');
  },
});

test('in code', async ({ page }) => {
  await page.setContent(html);
  afterTest('put back', add);
});
test('in a sentence', async ({ page }) => {
  await page.setContent(html);
  await pb('run "Put back" when the test ends');
});
test('in the background', async ({ page }) => {
  await page.setContent(html);
  await pb('run "Slow add" in the background');
});
test('a context alone', async ({ context }) => {
  const page = await context.newPage();
  await page.setContent(html);
  await pb('ensure the "Added 0" Text is visible', { page });
  afterTest('put back', () => pb('click the "Add" Button', { page }));
});
test('a fixture of its own', async ({ shop }) => {
  void shop;
  afterTest('put back', add);
});
test('ended early', async ({ page }) => {
  await page.setContent(html);
  afterTest('put back', add);
  await pb('pass the test');
  await add();
});
test('failed', async ({ page }) => {
  await page.setContent(html);
  await add();
  afterTest('put back', add);
  await nope();
});
test('cut off', async ({ page }) => {
  test.setTimeout(3000);
  await page.setContent(html);
  afterTest('put back', add);
  await new Promise(() => undefined);
});
test('one of them fails', async ({ page }) => {
  await page.setContent(html);
  afterTest('the last', add);
  afterTest('fails', async () => {
    afterTest('left by another', add);
    await nope();
  });
  afterTest('the first', add);
});
test('two of them fail', async ({ page }) => {
  await page.setContent(html);
  inBackground('Look', nope);
  afterTest('look again', () => pb('click the "Gone" Button', { timeout: 300 }));
});
test.describe('with a hook', () => {
  test.afterEach(add);
  test('failed before a hook', async ({ page }) => {
    await page.setContent(html);
    await nope();
  });
});
test('without cleanup', async ({ page }) => {
  await page.setContent(html);
  afterTest('put back', add);
  await pb('pass the test without cleanup');
});
test('softly, then for good', async ({ page }) => {
  await page.setContent(html);
  afterTest('put back', add);
  await pb('verify the "Gone" Button is visible', { timeout: 300 });
  await add();
  await nope();
});
test('one name twice', async ({ page }) => {
  await page.setContent(html);
  inBackground('Look', nope);
  await pb('wait for the "Look" Step that is failed');
  inBackground('Look', add);
});
// A test that asks for no page is ended once, with nothing after it that would wait for what it left.
const opened = () =>
  pb('open a new Browser, then navigate to "data:text/html,' + encodeURIComponent(html) + '"');
test('a run from a cleanup', async () => {
  await opened();
  afterTest('starts one', () => {
    inBackground('Late', async () => {
      await wait(500);
      afterTest('left by the run', () => pb('run "Slow add" in the background'));
      await add();
    });
  });
  await pb('pass the test');
});
test('one of its runs fails', async () => {
  await opened();
  afterTest('starts two', () => {
    inBackground('Late', async () => {
      await wait(300);
      throw new Error('out of stock');
    });
    inBackground('Later', async () => {
      await wait(50);
      await waitFor('Late');
    });
  });
});
test('a run longer than its test may take', async () => {
  test.setTimeout(2500);
  inBackground('Upload', () => wait(6000));
  inBackground('Quick', () => wait(100));
  await wait(200);
});
test('a run a cleanup leaves has that long again', async () => {
  test.setTimeout(2500);
  await wait(2000);
  afterTest('starts one', () => inBackground('Late', () => wait(1200)));
});
test('the next one', async ({ page }) => {
  await page.setContent(html);
  await add();
  await wait(900);
});
`;

const NOPE = 'click the "Nope" Button: no Button is called "Nope"';

test('what a test leaves for its end runs on its pages, and a failure keeps the page it was on', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'end.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, process.env));
  const results = join(dir, 'playblocks-results');
  const launch = readdirSync(results).find((d) => existsSync(join(results, d, 'launch.json')))!;
  const runs: Record<string, unknown> = {};
  const noted: string[] = [];
  for (const d of readdirSync(join(results, launch))) {
    const run = join(results, launch, d);
    if (!existsSync(join(run, 'record.json'))) continue;
    const record = JSON.parse(readFileSync(join(run, 'record.json'), 'utf8')) as RunRecord;
    const entries = readLog(run);
    const kept = join(run, 'diagnosis', 'snapshot.json');
    // What the test left in cookies and storage, which its own page alone can tell.
    if (entries.some((e) => /^state at end/.test(e.msg))) noted.push(record.test.title);
    const titleOf = (st?: number) => (st ? record.steps[st - 1].title : 'no step');
    runs[record.test.title] = {
      ended: record.steps.filter((s) => s.title.startsWith('after the test: ')).map((s) => s.title.slice(16)),
      added: entries.filter((e) => e.k === 'console').map((e) => Number(/Added (\d+)/.exec(e.msg)?.[1])),
      errors: entries
        .filter((e) => e.k === 'error')
        .map((e) => `${titleOf(e.st)} | ${e.msg.replace(/^\w*Error: /, '')}`),
      page: existsSync(kept) ? /Added \d+/.exec(readFileSync(kept, 'utf8'))?.[0] : undefined,
      told: record.attachments
        .filter((a) => a.name === 'diagnosis.md')
        .map((a) => /^last steps: (.*)$/m.exec(readFileSync(join(run, a.file!), 'utf8'))?.[1] ?? ''),
    };
  }
  const passed = { errors: [], page: undefined, told: [] };
  assert.deepEqual(runs, {
    'in code': { ended: ['put back'], added: [1], ...passed },
    'in a sentence': { ended: ['Put back'], added: [1], ...passed },
    'in the background': { ended: [], added: [1], ...passed },
    'a context alone': { ended: ['put back'], added: [1], ...passed },
    'a fixture of its own': { ended: ['put back'], added: [1], ...passed },
    'ended early': { ended: ['put back'], added: [1], ...passed },
    failed: {
      ended: ['put back'],
      added: [1, 2],
      errors: [`click the "Nope" Button | ${NOPE}`],
      page: 'Added 1',
      told: ['"click the "Add" Button" -> "click the "Nope" Button"'],
    },
    'cut off': {
      ended: ['put back'],
      added: [1],
      errors: ['no step | Test timeout of 3000ms exceeded.'],
      page: 'Added 0',
      told: [''],
    },
    'one of them fails': {
      ended: ['the first', 'fails', 'left by another', 'the last'],
      added: [1, 2, 3],
      errors: [`click the "Nope" Button | cleanup failed: fails: ${NOPE}`],
      page: 'Added 1',
      told: ['"click the "Add" Button" -> "after the test: fails" -> "click the "Nope" Button"'],
    },
    'two of them fail': {
      ended: ['look again'],
      added: [],
      errors: [
        `click the "Nope" Button | "Look" failed in the background: ${NOPE}`,
        `click the "Gone" Button | cleanup failed: look again: ${NOPE.replaceAll('Nope', 'Gone')}`,
      ],
      page: 'Added 0',
      told: ['"click the "Nope" Button"'],
    },
    'failed before a hook': {
      ended: [],
      added: [1],
      errors: [`click the "Nope" Button | ${NOPE}`],
      page: 'Added 0',
      told: ['"click the "Nope" Button"'],
    },
    'without cleanup': {
      ended: ['put back (skipped: ended without cleanup)'],
      added: [],
      ...passed,
    },
    'softly, then for good': {
      ended: ['put back'],
      added: [1, 2],
      errors: [
        'verify the "Gone" Button is visible | Button "Gone" is not visible',
        `click the "Nope" Button | ${NOPE}`,
      ],
      page: 'Added 0',
      told: [
        '"verify the "Gone" Button is visible" -> "click the "Add" Button" -> "click the "Nope" Button"',
      ],
    },
    'one name twice': {
      ended: [],
      added: [1],
      errors: [`click the "Nope" Button | "Look" failed in the background: ${NOPE}`],
      page: 'Added 0',
      told: ['"click the "Nope" Button" -> "wait for the "Look" Step that is failed"'],
    },
    'a run from a cleanup': { ended: ['starts one', 'left by the run'], added: [1, 2], ...passed },
    'one of its runs fails': {
      ended: ['starts two'],
      added: [],
      errors: ['no step | "Later" failed in the background: "Late" failed in the background: out of stock'],
      page: 'Added 0',
      told: ['"after the test: starts two"'],
    },
    'a run longer than its test may take': {
      ended: [],
      added: [],
      errors: [
        'no step | "Upload" was still running in the background when the time of its test was over (2500 ms)',
      ],
      page: undefined,
      told: [''],
    },
    'a run a cleanup leaves has that long again': { ended: ['starts one'], added: [], ...passed },
    'the next one': { ended: [], added: [1], ...passed },
  });
  assert.deepEqual(
    Object.keys(runs)
      .filter((title) => !noted.includes(title))
      .sort(),
    [
      'a context alone',
      'a run a cleanup leaves has that long again',
      'a run from a cleanup',
      'a run longer than its test may take',
      'one of its runs fails',
    ],
    'only a test with no page of its own does not say what it left in cookies and storage',
  );
});
