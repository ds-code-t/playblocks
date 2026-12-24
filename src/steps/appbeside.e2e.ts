// What a run keeps beside a line says the place it was of, where a page is open behind an app: a step that a
// time limit runs, a condition, a line of the test that leads elsewhere at a phrase's end or start, a picture of
// what appeared, what the page does as a thing kept of it is pressed. The app is a recorded window (a tree of UI Automation), whose confirmation opens at its first
// press, so this runs on every machine.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { type Entry, readLog } from '../records/index.ts';
import type { Envelope } from '../registry/index.ts';
import { readFrame } from '../snapshot/index.ts';

const PAGE = `<title>Web</title><h1>Web</h1><label>Name <input value="Bo"></label>
  <button>Two</button> <button>Cancel</button>`;

/** Each condition, asked with the app in focus or the page, and the tab or app its answer was read in. */
const ASKED: [from: 'app' | 'page', condition: string, tab: string][] = [
  ['app', 'if the "Paid" Checkbox is checked', 'a1'],
  ['app', 'if the "Two" Button in the 1st Browser is visible', 't1'],
  ['app', 'if "{{flag}}" is "x"', 'a1'],
  ['app', 'if able to click the "Nope" Button', 'a1'],
  ['page', 'if the "Two" Button is visible', 't1'],
  ['page', 'if the "Name" Textbox in the "Orders" App is "Zed"', 'a1'],
  ['page', 'if {{save}} is visible', 'a1'],
  ['page', 'if the "Other" Heading in the 2nd Tab exists', 't2'],
  ['page', 'if "{{flag}}" is "x"', 't1'],
  ['page', 'if able to click the "Nope" Button in the "Orders" App', 'a1'],
];

/** Lines whose failure a word in them answers for, and a time limit's stop is none. */
const SOFT = [
  'verify the "Cancel" Button is visible',
  'try click the "Cancel" Button',
  'click the "Nope" Button or click the "Cancel" Button',
];

const SPEC = `import { inBackground, pb, test, walk } from 'playblocks';
const web = (page) => page.setContent(${JSON.stringify(PAGE)});
test('limits', async ({ page }) => {
  await web(page);
  await pb('open the "Orders" App');
  await pb('whenever a step takes over 1 second, click the "Cancel" Button', async () => {
    await pb('wait for 1500 milliseconds, then click the "Save" Button');
  });
  await pb('whenever the test takes over 1 second, click the "Remove" Button', async () => {
    await pb('wait for 100 milliseconds, then click the "Save" Button');
  });
  await pb('switch to the 1st Browser');
  await pb('whenever a step takes over 1 second, click the "Two" Button', async () => {
    await pb('in the "Orders" App, wait for 1500 milliseconds, then click the "Save" Button');
  });
});
${['app', 'page']
  .map(
    (where) => `test('limits over a soft line, in the ${where}', async ({ page }) => {
  await web(page);
  await pb('open the "Orders" App');
  ${where === 'app' ? '' : `await pb('switch to the 1st Browser');`}
  for (const line of ${JSON.stringify(SOFT)})
    await pb('whenever the test takes over 100 milliseconds, click the "Cancel" Button', async () => {
      await pb(line);
      await pb('click the "Nope" Button');
    });
  for (const line of ${JSON.stringify(SOFT)})
    await pb('whenever a step takes over 100 milliseconds, click the "Cancel" Button', async () => {
      await pb('wait for 200 milliseconds, then ' + line);
    });
  await walk(async () => {
    await pb('whenever the test takes over 100 milliseconds, click the "Cancel" Button', async () => {
      await pb('click the "Nope" Button');
    });
    await pb('log "goes on"');
  });
});`,
  )
  .join('\n')}
test('a limit over a run in the background', async ({ page }) => {
  await web(page);
  await pb('whenever the test takes over 100 milliseconds, log "late"', async () => {
    inBackground('beside', () => pb('click the "Two" Button'), { ifItFails: 'ignore' });
    await new Promise((done) => setTimeout(done, 500));
  });
  await pb('log "goes on"');
});
test('a kept thing, from an app', async ({ page }) => {
  await page.setContent(\`<button onclick="console.error('pressed Two')">Two</button>\`);
  await pb('save the "Two" Button as "two"');
  await pb('open the "Orders" App');
  await pb('click {{two}}');
  await pb('click the "Cancel" Button');
});
test('conditions', async ({ page, context }) => {
  await web(page);
  await (await context.newPage()).setContent('<h1>Other</h1>');
  await pb('switch to the 1st Tab');
  await pb('save "y" as "flag"');
  await pb('save the "Save" Button in the "Orders" App as "save"');
  for (const [from, condition] of ${JSON.stringify(ASKED)}) {
    await pb(from === 'app' ? 'switch to the "Orders" App' : 'switch to the 1st Browser');
    await pb(condition + ' then log "yes", else log "no"', { timeout: 300 });
  }
});
test('led elsewhere', async ({ page, context }) => {
  await web(page);
  await pb('open the "Orders" App');
  await pb('open the "Stock" App');
  await pb('switch to the 1st Browser');
  await pb('whenever a phrase ends, switch to the "Orders" App', async () => {
    await pb('click the "Two" Button');
  });
  await pb('whenever a phrase starts, switch to the "Stock" App', async () => {
    await pb('click the "Save" Button');
  });
});
test('led elsewhere, from a phrase that fails', async ({ page }) => {
  await web(page);
  await pb('open the "Orders" App');
  await pb('switch to the 1st Browser');
  // The line that leads the test away goes first, and the one round it asks where the phrase was.
  await pb('whenever a phrase ends, save the title as "after"', async () => {
    await pb('whenever a phrase ends, switch to the "Orders" App', async () => {
      await pb('try click the "Nope" Button', { timeout: 200 });
    });
  });
  await pb('ensure "{{after}}" is "Web"');
});
test('hooks', async ({ page, context }) => {
  await web(page);
  const other = await context.newPage();
  await other.setContent('<title>Other</title><button>There</button>');
  await pb('switch to the 1st Tab');
  await pb('switch to the 2nd Tab');
  await pb('save the "There" Button as "there"');
  await pb('switch to the 1st Tab');
  await pb('whenever a step ends, save the title as "at"', async () => {
    await pb('click the "Save" Button in the "Orders" App');
  });
  await pb('ensure "{{at}}" is "Web"');
  // A timer that is due as a phrase ends runs its line where that phrase was done.
  await pb('whenever every 1 millisecond, save the title as "due" once', async () => {
    await pb('click the "Two" Button, then click the "Save" Button in the "Orders" App');
  });
  await pb('ensure "{{due}}" is "Orders"');
  await pb('click {{there}}');
  await pb('whenever a phrase ends, save the 1st Button text as "first"', async () => {
    await pb('in the "Lines" Group in the "Orders" App:', async () => {
      await pb('click the "Remove" Button');
      await pb('ensure "{{first}}" is "Edit"');
    });
  });
});
test('fails', async ({ page }) => {
  await web(page);
  await pb('open the "Orders" App');
  await pb('click the "Save" Button');
  await pb('take a screenshot of the "Lines" Group');
  await pb('click the "Nope" Button', { timeout: 300 });
});
`;

test('what a run keeps beside a line is of the place it was done in', async (t) => {
  const orders = JSON.parse(
    readFileSync(join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json'), 'utf8'),
  );
  const dialog = {
    type: 'Window',
    runtimeId: '7.90',
    name: 'Saved',
    rect: [200, 200, 300, 120],
    children: [{ type: 'Text', runtimeId: '7.91', name: 'All is kept', rect: [220, 240, 200, 20] }],
  };
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'beside.spec.ts': SPEC,
  });
  const window = join(dir, 'window.uia.json');
  writeFileSync(
    window,
    JSON.stringify({ states: [orders, { ...orders, children: [...orders.children, dialog] }] }),
  );
  const env = { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window };
  await assert.rejects(runTests(dir, {}, env), /1 failed, 9 passed/);
  const cli = async (...argv: string[]): Promise<string[]> => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as string[];
  };
  const results = join(dir, 'playblocks-results');
  const records = (await cli('records', 'list')) as unknown as { id: string; title: string }[];
  const run = (title: string) => records.find((x) => x.title === title)!.id;
  const log = (title: string) => readLog(join(results, run(title)));
  const tabOf = (e: Entry) => (e.d as { tab?: string } | undefined)?.tab;
  const phrases = (title: string, of: RegExp) =>
    log(title)
      .filter((e) => e.k === 'phrase' && of.test(e.msg))
      .map((e) => [e.msg, tabOf(e)]);

  // The step of a time limit runs where the steps are: in the app in focus, though a page is behind it.
  assert.deepEqual(phrases('limits', /^click/), [
    ['click the "Cancel" Button', 'a1'],
    // Over a block, that step runs too, and the test goes on.
    ['click the "Remove" Button', 'a1'],
    ['click the "Two" Button', 't1'],
  ]);

  // No word on the line answers for the limit's stop: its step runs, once for each block, and the test goes on.
  for (const [where, tab] of [
    ['app', 'a1'],
    ['page', 't1'],
  ]) {
    const title = `limits over a soft line, in the ${where}`;
    assert.deepEqual(
      phrases(title, /^click/),
      Array.from({ length: 2 * SOFT.length + 1 }, () => ['click the "Cancel" Button', tab]),
    );
    assert.ok(log(title).some((e) => e.k === 'step' && e.msg === 'log "goes on"'));
    assert.deepEqual(
      log(title).filter((e) => /trying the next/.test(e.msg)),
      [],
    );
  }

  // Of one beside the block that is a failure of its own, as its word has it, and nobody else's.
  assert.deepEqual(phrases('a limit over a run in the background', /^click/), []);

  // What the page says as a thing kept of it is pressed is of that step, though an app is in focus over it.
  const kept = log('a kept thing, from an app');
  const press = kept.find((e) => e.k === 'phrase' && /^click \{\{two\}\}/.test(e.msg))!;
  assert.deepEqual(
    kept.filter((e) => /pressed Two/.test(e.msg)).map((e) => e.st),
    [press.st],
  );
  assert.deepEqual(
    phrases('a kept thing, from an app', /^click/).map(([, tab]) => tab),
    ['t1', 'a1'],
  );

  // A condition is of where it was asked.
  const asked = phrases('conditions', /^if /);
  assert.deepEqual(
    asked,
    ASKED.map(([, condition, tab]) => [condition, tab]),
  );

  // A phrase is where it was done, not where its own whenever line went; and its window is of its own app.
  const led = log('led elsewhere');
  const [two, save] = ['click the "Two" Button', 'click the "Save" Button'].map(
    (msg) => led.find((e) => e.k === 'phrase' && e.msg === msg)!,
  );
  assert.deepEqual([tabOf(two!), tabOf(save!)], ['t1', 'a2']);
  assert.deepEqual(led.filter((e) => e.k === 'frame' && e.st === save!.st).map(tabOf), ['a2']);

  // So is its picture.
  assert.deepEqual(
    led.filter((e) => e.k === 'shot' && e.msg === 'after: click the "Two" Button').map(tabOf),
    ['t1'],
  );

  const hooks = log('hooks');
  const there = hooks.find((e) => e.k === 'phrase' && /^click \{\{there\}\}/.test(e.msg))!;
  assert.deepEqual(
    hooks.filter((e) => e.st === there.st && /^(phrase|frame|shot)$/.test(e.k)).map((e) => [e.k, tabOf(e)]),
    [
      ['frame', 't2'],
      ['shot', 't2'],
      ['phrase', 't2'],
    ],
  );

  // The flip book as text names the tab or the app of each picture where there are several.
  const told = async (title: string) =>
    (await cli('shots.timeline', run(title))).filter((line) => /^ *step /.test(line));
  const tabs = log('hooks')
    .filter((e) => e.k === 'shot')
    .map(tabOf);
  assert.ok(new Set(tabs).size === 3, String(tabs));
  for (const line of await told('hooks')) assert.match(line, / in (?:t1|t2|a1): /);
  const alone = await told('fails');
  assert.ok(alone.length > 0);
  for (const line of alone) assert.doesNotMatch(line, / in a1/);

  // What appeared in the app and what failed there are pictures of it, and each picture the log names opens.
  const shots = log('fails').filter((e) => e.k === 'shot');
  const named = (of: RegExp) => shots.filter((e) => of.test(e.msg)).map(tabOf);
  assert.deepEqual(named(/^appeared: .*Saved/), ['a1']);
  assert.deepEqual(named(/^failed: Orders: the window at the failure/), ['a1']);
  for (const e of shots) await cli('shots.get', e.ref![0]!);
  assert.ok(shots.some((e) => /^screenshot: /.test(e.msg)));
  const frames = log('fails').filter((e) => e.k === 'frame' && tabOf(e) === 'a1');
  for (const e of frames)
    assert.equal(
      readFrame(join(results, dirname(run('fails')), 'frames', `${e.ref![0]!.slice(6)}.json.gz`)).kind,
      'desktop',
    );
});
