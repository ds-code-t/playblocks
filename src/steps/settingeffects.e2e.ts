// What a setting changed by a line does to the run around it: a signal switched off says so on the line that
// switches it, a failure recording that has begun stops, step pictures switched on again are kept, an action
// on `every` of nothing goes on, a run left for the end goes by the settings its line had; and what a failure
// says of a line that sets one.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import type { Entry } from '../records/index.ts';

const SPEC = `import { expect, flow, pb, profile, test } from 'playblocks';

flow('Tidy', async () => { await pb('click the "Go" Button'); });

test.beforeEach(async ({ page }) => page.setContent('<button>Go</button>'));

test('quiet', async () => {
  await pb('set the "signals.playblocks-slow" setting to "off"');
});
for (const [title, line] of [['kept', 'click the "Go" Button'], ['light', 'set the "timeline" setting to "light"']])
  test(title, async () => {
    await pb('click the "Go" Button');
    await pb(line);
    throw new Error('broken');
  });
test('pictures', async ({ page }) => {
  await page.setContent('<h1>Another page</h1><button>Go</button>');
  profile({ timeline: { keepPictures: false } });
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
  await pb('set the "timeline.keepPictures" setting to "true"');
  await pb('click the "Go" Button');
  await pb('click the "Go" Button');
});
test('tidy', async () => {
  await pb('run "Tidy" when the test ends');
  await pb('set the "level" setting to "outside"');
});
test('none', async () => {
  profile({ waitTime: 300 });
  await expect(pb('click every "Nope" Button')).rejects.toThrow(/there is nothing to click/);
  await pb('set the "emptyEvery" setting to "warn"');
  await pb('click every "Nope" Button');
  await pb('set the "emptyEvery" setting to "silent"');
  await pb('click every "Nope" Button');
  await expect(pb('set the "waitTime" setting to the "Go" Button text')).rejects.toThrow(
    /"waitTime" in line \\d+ of effects.spec.ts is a number of ms; it is given "Go"/,
  );
  await expect(pb('set the "waitTime" setting to {{who}}', { with: { who: 'Ada' } })).rejects.toThrow(
    /\\{\\{who\\}\\} gave "Ada"/,
  );
});
`;

test('a line that changes a setting changes what the run does by it from there on', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, timeout: 30_000 });\n",
    'effects.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}), /2 failed, 4 passed/);
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => !x.startsWith('.') && x !== 'exports')!;
  const record = (title: string) => {
    const name = readdirSync(join(res, launch)).find((x) => x.startsWith(`${title}-`))!;
    return join(res, launch, name);
  };
  const log = (title: string): Entry[] =>
    readFileSync(join(record(title), 'log.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));

  const [line] = log('quiet').filter((e) => e.k === 'phrase');
  assert.deepEqual((line!.d as { off?: string[] }).off, ['playblocks-slow']);

  const trace = (title: string) => existsSync(join(record(title), 'diagnosis', 'perf-trace.json.gz'));
  assert.deepEqual([trace('kept'), trace('light')], [true, false], "Chrome's trace");

  // The page looks the same all along: from the line on, the picture is there.
  const shots = log('pictures').filter((e) => e.k === 'shot');
  const kept = readdirSync(join(res, launch, 'shots')).map((f) => `img:${f.replace(/\.\w+$/, '')}`);
  assert.deepEqual(
    shots.slice(2).map((e) => kept.includes(e.ref?.[0] ?? '')),
    [true, true],
  );
  assert.equal(shots[0]!.ref?.length, 0, 'the first step');

  assert.deepEqual(
    log('none')
      .filter((e) => /none was found/.test(e.msg))
      .map((e) => e.msg),
    ['every Button "Nope": none was found'],
  );
});
