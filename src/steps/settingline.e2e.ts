// A setting changed by a line, in a running test: where it goes and until when it holds, a pin, `clear`, a
// line not reached, hooks, flows, a flow in the background, the phrase after it on the same line, a trigger;
// what the run's log says of each, the density its record states, and a signal switched off for a block.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { ops } from '../record-tools/index.ts';
import type { Entry, Hit } from '../records/index.ts';
import type { OpContext } from '../registry/index.ts';

const CONFIG =
  "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, timeout: 30_000 });\n";

const SPEC = `import { expect, flow, pb, profile, test } from 'playblocks';

const PAGE = '<section aria-label="Orders"><h1>Orders</h1><button onclick="setTimeout(() => out.textContent = \\'Ready\\', 1500)">Build</button><p id="out">waiting</p></section>';
const wait = () => pb('get the "waitTime" setting');
const inFlow = flow('Slow', async () => {
  await pb('set the "waitTime" setting to 50');
  expect(await wait()).toBe(50);
});
flow('Behind', async () => {
  await pb('wait for "200 milliseconds" duration');
  await pb('set the "waitTime" setting to 60');
  await pb('save the "waitTime" setting to the run as "behind"');
});

test.beforeEach(async ({ page }, info) => {
  await page.setContent(PAGE);
  if (info.title.startsWith('each')) await pb('set the "waitTime" setting to 70');
});

test('from the next phrase on', async () => {
  profile({ waitTime: 300 });
  await expect(pb('click the "Build" Button, then ensure the "Ready" Text is visible')).rejects.toThrow();
  await pb('ensure the "Ready" Text is visible', { timeout: 5000 });
  await pb('click the "Build" Button');
  // The same line waits by it: the step began with 300.
  await pb('set the "waitTime" setting to 10 seconds, then click the "Build" Button, then wait for the "Ready" Text');
});

test('the nearest block that sets it, else the test', async () => {
  profile({ waitTime: 5000 });
  await pb('in the "Orders" Section:', async () => {
    await pb('set the "waitTime" setting to 100');
  });
  expect(await wait()).toBe(100);
  await pb('in the "Orders" Section:', { profile: { waitTime: 200 } }, async () => {
    await pb('set the "waitTime" setting to {{short}}', { with: { short: '3 seconds' } });
    expect(await wait()).toBe(3000);
  });
  expect(await wait()).toBe(100);
  await inFlow();
  await pb('run "Slow"');
  await pb('run "Behind" in the background as "behind"');
  await pb('wait for "{{run: behind}}" or 5 seconds');
  expect(await wait()).toBe(100);
  await pb('if "{{(1 = 2)}}", set the "waitTime" setting to 1');
  expect(await wait()).toBe(100);
  await pb('clear the "waitTime" setting');
  expect(await wait()).toBe(5000);
  await pb('clear the "waitTime" setting');
});

test('each: a beforeEach line is of its test', async () => {
  expect(await wait()).toBe(70);
});
test('the next test starts clean', async () => {
  await expect(wait()).rejects.toThrow('is not set here');
});

test('a pin holds', async () => {
  profile({ waitTime: 5000, pin: 'waitTime' });
  await pb('set the "waitTime" setting to 1');
  expect(await wait()).toBe(5000);
});

test('the level, and what it is not', async () => {
  await pb('set the "level" setting to "outside"');
  await expect(pb('click the "Build" Button')).rejects.toThrow(/level\\.steps, from line \\d+ of line\\.spec\\.ts/);
  await pb('set the "level" setting to "page", then click the "Build" Button');
  await expect(pb('set the "level" setting to "{{nope}}"')).rejects.toThrow('finds nothing');
  await expect(pb('set the "runOn" setting to "lab"')).rejects.toThrow('a line does not set this setting');
  expect(await pb('get the "level" setting')).toBe('page');
});

test('kept from a line on', async () => {
  profile({ timeline: 'light' });
  await pb('click the "Build" Button');
  await pb('set the "timeline" setting to "dense"');
  await pb('click the "Build" Button');
});

test('quiet for a stretch', async ({ page }) => {
  profile({ timeline: 'light', signalScan: { passed: 'end' } });
  const say = (text) => page.evaluate((t) => { document.body.innerHTML = '<section aria-label="Orders"><h1>' + t + '</h1><button>Go</button></section>'; }, text);
  await pb('in the "Orders" Section:', { profile: { signals: { 'something-went-wrong': 'off' } } }, async () => {
    await say('Something went wrong');
    await pb('click the "Go" Button');
  });
  await say('Fine');
  await pb('click the "Go" Button');
  await pb('set the "signals.page-not-found" setting to "off"');
  await say('Page not found');
  await pb('click the "Go" Button');
});

test('heard again', async ({ page }) => {
  profile({ timeline: 'light', signalScan: { passed: 'end' } });
  await pb('set the "signals.something-went-wrong" setting to "off"');
  await page.setContent('<h1>Something went wrong</h1><button>Go</button>');
  await pb('click the "Go" Button');
  await pb('clear the "signals.something-went-wrong" setting');
  await pb('click the "Go" Button');
});

test('a trigger sets one', async () => {
  // Under what any phrase that reads the page costs.
  profile({ composite: { recipe: 'step', budgetMs: 1 } });
  await pb('whenever the "playblocks-slow" signal shows, set the "timeline.ownProfile" setting to "true" once', async () => {
    await pb('click the "Build" Button');
    await pb('ensure the "Build" Button is visible');
  });
});
`;

const HOOK = `import { pb, test } from 'playblocks';
test.beforeAll(async () => { await pb('set the "waitTime" setting to 1'); });
test('never runs', async () => {});
`;

const lines = <T>(file: string): T[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

/** The folder of each test's record, by its title. */
function runs(dir: string): Map<string, string> {
  const res = join(dir, 'playblocks-results');
  const out = new Map<string, string>();
  for (const l of readdirSync(res).filter((x) => !x.startsWith('.') && x !== 'exports'))
    for (const d of readdirSync(join(res, l))) {
      const f = join(res, l, d, 'record.json');
      if (existsSync(f)) out.set(JSON.parse(readFileSync(f, 'utf8')).test.title, join(res, l, d));
    }
  return out;
}

test('a line sets a setting from there on, where the block that sets it is, and the log says so', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 'line.spec.ts': SPEC });
  await runTests(dir, {});
  const all = runs(dir);
  const said = (title: string) =>
    lines<Entry>(join(all.get(title)!, 'log.jsonl'))
      .filter((e) => e.k === 'setting' || / stays /.test(e.msg))
      .map((e) => e.msg.replace(/line \d+ of/g, 'line N of'));
  const at = 'line N of line.spec.ts';
  assert.deepEqual(said('the nearest block that sets it, else the test'), [
    'waitTime unset → 5000, in the test',
    'waitTime 5000 (from test "the nearest block that sets it, else the test") → 100, to the end of the test',
    `waitTime 100 (from ${at}) → 200, in the step "in the "Orders" Section:"`,
    'waitTime 200 (from step "in the "Orders" Section:") → 3000, to the end of the step "in the "Orders" Section:"',
    `waitTime 100 (from ${at}) → 50, to the end of the flow "Slow"`,
    `waitTime 100 (from ${at}) → 50, to the end of the flow "Slow"`,
    `waitTime 100 (from ${at}) → 60, to the end of the flow "Behind"`,
    `waitTime 100 (from ${at}) → 5000, as the blocks have it`,
    'waitTime stays 5000: no line set it here',
  ]);
  assert.ok(said('a pin holds').includes('waitTime stays 5000: it is pinned by the test "a pin holds"'));

  // The record states the density the test started with; what a passing test kept deep is from the line on.
  const kept = all.get('kept from a line on')!;
  assert.equal(JSON.parse(readFileSync(join(kept, 'record.json'), 'utf8')).timeline, 'light');
  assert.ok(existsSync(join(kept, 'deep.jsonl.gz')), 'the deep log of a passing test, from the line on');
  assert.ok(
    said('kept from a line on').some((m) => /^timeline light .* → dense, to the end of the test$/.test(m)),
  );

  // A signal a block or a line switched off is left out there, and looked for before and after.
  const hits = (title: string) => {
    const file = join(all.get(title)!, 'signals.jsonl');
    return existsSync(file) ? lines<Hit>(file).map((h) => h.sig) : [];
  };
  assert.deepEqual(hits('quiet for a stretch'), []);
  assert.deepEqual(hits('heard again'), ['something-went-wrong']);

  // The trigger's line turned the profile on.
  assert.ok(existsSync(join(all.get('a trigger sets one')!, 'own.cpuprofile')));

  // The tool that sums up a run's own cost names what a line changed.
  const op = ops.find((o) => o.name === 'runs.own')!;
  const defaults = Object.fromEntries(Object.entries(op.params ?? {}).map(([k, p]) => [k, p.default]));
  const { id } = JSON.parse(readFileSync(join(kept, 'record.json'), 'utf8'));
  const own = (await op.run({ ...defaults, run: id } as never, { cwd: dir } as OpContext)) as string[];
  assert.ok(
    own.some((l) => /^set by step \d+: timeline light .* → dense/.test(l)),
    own.join('\n'),
  );
});

test('before the first test there is none to set it for', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 'hook.spec.ts': HOOK });
  await assert.rejects(runTests(dir, {}), /a line in beforeAll has no test to change a setting for/);
});
