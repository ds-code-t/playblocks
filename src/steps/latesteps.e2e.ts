// What a test left running without waiting for it does not act once the test is over: each step, phrase,
// background run and cleanup it would begin then is refused, by the place it was called from, one that fails
// by then says so, and nothing of it reaches the test that runs by that time, nor that test's record.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { type RunRecord, readLog } from '../records/index.ts';

const SPEC = `import { writeFileSync } from 'node:fs';
import { afterTest, expect, flow, inBackground, lock, pb, step, test, walk, works } from 'playblocks';

const html = '<title>Shop</title><button onclick="n.textContent = +n.textContent.slice(6) + 1; n.textContent = \\'Added \\' + n.textContent">Add</button><p id="n">Added 0</p>';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const add = () => pb('click the "Add" Button');
const slow = flow('Slow add', async () => {
  await wait(500);
  await add();
});
const told: Record<string, string> = {};
/** Started and not waited for: what became of it is told here. */
const leave = (what: string, run: () => Promise<unknown>) =>
  void run().then(
    () => (told[what] = 'ran'),
    (e: Error) => (told[what] = e.message),
  );
const fail = () => { throw new Error('the code is hunter2'); };
const later = (then: () => unknown) => () => step('mine', async () => (await wait(500), await then()));

test('leaves work running', async () => {
  leave('a line', () => pb('wait for "0.5 seconds", then click the "Add" Button'));
  leave('a flow', slow);
  leave('a step', later(add));
  leave('a secret', later(() => pb('enter "hunter2" into the "Password" Textbox')));
  leave('a try', later(() => pb('try to click the "Add" Button')));
  leave('a check', later(() => pb.test('the "Add" Button is visible')));
  leave('a run', later(() => inBackground('Look', add)));
  leave('a cleanup', later(() => afterTest('put back', add)));
  // A block that is no step of its own is its test's all the same.
  leave('in a lock', () => lock({ key: 'late-in' }, async () => (await wait(500), await add())));
  leave('in a walk', () => walk(async () => (await wait(500), await add())));
  leave('in works', () => works(async () => (await wait(500), await add())));
  leave('a lock', later(() => lock({ key: 'late' }, add)));
  leave('a walk', later(() => walk(async () => { told.walk = 'began'; })));
  leave('a lock that waits', async () => {
    void lock({ key: 'late-turn' }, () => wait(700));
    await lock({ key: 'late-turn' }, () => (told.turn = 'came'));
  });
  leave('a failure in a lock', () => lock({ key: 'late-fails' }, async () => (await wait(500), fail())));
  leave('a failure in a walk', () => walk(async () => (await wait(500), fail())));
  inBackground('Leaves one', async () =>
    leave('left by a run', async () => (await wait(500), await add())),
  );
  afterTest('leaves one too', () => leave('left by a cleanup', async () => (await wait(500), await add())));
});
test('the next one', async ({ page }) => {
  await page.setContent(html);
  await add();
  await wait(1200);
  await expect(page.locator('#n')).toHaveText('Added 1');
  writeFileSync('told.json', JSON.stringify(told));
});
test('leaves a line nobody hears of', async () => {
  void pb('wait for "0.5 seconds", then click the "Add" Button');
});
test('the one after it', async ({ page }) => {
  await page.setContent(html);
  await wait(1200);
});
test('leaves a verify under way', async ({ browser }) => {
  const page = await browser.newPage();
  await page.setContent(html);
  void pb('click the "Add" Button, then verify the "Nope" Button is visible', { page, timeout: 3000 });
  await expect(page.locator('#n')).toHaveText('Added 1');
  await wait(1500);
});
test('the third', () => wait(4000));
test('leaves a line at its very end', async ({ browser }) => {
  void pb('try click the "Nope" Button', { page: await browser.newPage(), timeout: 300 });
});
test('the last one', () => wait(1500));
`;

test('what a test left running does nothing in the next, and says so', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'late.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, process.env));
  const results = join(dir, 'playblocks-results');
  const launch = readdirSync(results).find((d) => existsSync(join(results, d, 'launch.json')))!;
  const runs: Record<string, { status: string; errors: string[]; log: string[] }> = {};
  for (const d of readdirSync(join(results, launch))) {
    const run = join(results, launch, d);
    if (!existsSync(join(run, 'record.json'))) continue;
    const record = JSON.parse(readFileSync(join(run, 'record.json'), 'utf8')) as RunRecord;
    const entries = readLog(run);
    runs[record.test.title] = {
      status: record.status,
      errors: entries.filter((e) => e.k === 'error').map((e) => e.msg),
      log: entries.filter((e) => ['step', 'phrase'].includes(e.k)).map((e) => `${e.k} ${e.msg}`),
    };
  }
  const line = (words: string) => SPEC.split('\n').findIndex((l) => l.includes(words)) + 1;
  const refused = (what: string, words: string, of = 'leaves work running') =>
    `${what} at late.spec.ts:${line(words)} did not run: its test "${of}" was over`;
  const late = (what: string, words: string) =>
    `${what} at late.spec.ts:${line(words)} failed too late: its test "leaves work running" was over`;
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'told.json'), 'utf8')), {
    // A line nothing awaits has only its test for a place.
    'a line': refused('the rest of the step', "test('leaves work"),
    'a flow': refused('the step', 'const add ='),
    'a step': refused('the step', 'const add ='),
    'a secret': refused('the step', "leave('a secret'"),
    'a try': refused('the step', "leave('a try'"),
    'a check': refused('the check', "leave('a check'"),
    'a run': refused('the background run "Look"', "leave('a run'"),
    'a cleanup': refused('the cleanup "put back"', "leave('a cleanup'"),
    'in a lock': refused('the step', 'const add ='),
    'in a walk': refused('the step', 'const add ='),
    'in works': refused('the step', 'const add ='),
    'a lock': refused('the lock block', "leave('a lock',"),
    'a walk': refused('the walk block', "leave('a walk',"),
    'a lock that waits': refused('the lock block', "await lock({ key: 'late-turn' }"),
    'a failure in a lock': late('the lock block', "leave('a failure in a lock'"),
    'a failure in a walk': late('the walk block', "leave('a failure in a walk'"),
    'left by a run': refused('the step', 'const add ='),
    'left by a cleanup': refused('the step', 'const add ='),
  });
  // Its own steps alone are in the next test's record.
  assert.deepEqual(runs['the next one'], {
    status: 'passed',
    errors: [],
    log: ['step click the "Add" Button', 'phrase click the "Add" Button'],
  });
  // Nobody waited for the line, so nobody could be told but the test that ran by then.
  assert.deepEqual(runs['the one after it'], {
    status: 'failed',
    errors: [
      `PbError: ${refused('the rest of the step', "test('leaves a line", 'leaves a line nobody hears of')}`,
    ],
    log: [],
  });
  // What fails by then is told as left over too, whatever word stands in front of it, never as the next test's own.
  const told = (words: string, became: string) =>
    `PbError: the step at late.spec.ts:${line(words)} ${became}: its test "${words}" was over`;
  const after = (title: string) => [runs[title]?.status, runs[title]?.errors];
  assert.deepEqual(after('the third'), ['failed', [told('leaves a verify under way', 'failed too late')]]);
  assert.deepEqual(after('the last one'), ['failed', [told('leaves a line at its very end', 'did not run')]]);
});

test('a worker holds a lock for all its tests, and what it does at its end stands behind the lock', async (t) => {
  const account = (inside: string, behind: string) => ({
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'shop.spec.ts': `import { appendFileSync } from 'node:fs';
import { lock, pb, test as base } from 'playblocks';
const out = async (page) => { await pb('click the "Log out" Button', { page }); appendFileSync('out.txt', 'out'); };
const test = base.extend<object, { account: string }>({
  account: [async ({ browser }, use) => {
    const page = await browser.newPage();
    await page.setContent('<button>Log out</button>');
    await lock({ key: 'account' }, async () => { await use('ada'); ${inside} });
    ${behind}
  }, { scope: 'worker' }],
});
test('one', async ({ account }) => { if (account !== 'ada') throw new Error(account); });
test('two', async ({ account }) => { if (account !== 'ada') throw new Error(account); });
`,
  });
  const dir = freshProject(t, account('', 'await out(page);'));
  assert.equal((await runTests(dir, {}, process.env)).passed, 2);
  assert.equal(readFileSync(join(dir, 'out.txt'), 'utf8'), 'out');
  await assert.rejects(runTests(freshProject(t, account('await out(page);', '')), {}, process.env), {
    message: /its test "one" was over; 0 failed, 2 passed/,
    possibleCause: /it stands after `use` in a block of a fixture that lives as long as its worker/,
  });
});

test('what is refused while no test runs is told as that, with the test Playwright skips for it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'a.spec.ts': `import { lock, pb, test } from 'playblocks';
test('ok', async () => {});
test('left', async () => {
  void lock({ key: 'late-gap' }, async () => {
    await new Promise((r) => setTimeout(r, 80));
    await pb('click the "Add" Button');
  });
});
`,
    // The next file takes its time to load, and no test runs meanwhile.
    'b.spec.mts': `import { test } from 'playblocks';
await new Promise((r) => setTimeout(r, 900));
test('next', async () => {});
`,
  });
  await assert.rejects(runTests(dir, {}, process.env), {
    message:
      'what a test left running stopped between two tests: PbError: the step at a.spec.ts:6 did not run: its test "left" was over; 0 failed, 2 passed, 1 did not run',
  });
});
