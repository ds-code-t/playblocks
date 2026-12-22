// PlayBlocks' own cost, as a run says it: a slow phrase flags its page once, after the test and live,
// a trigger on it turns on the profile of PlayBlocks' own process, which holds functions and no text
// of the test, and the tools for agents sum the run up.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { ops } from '../record-tools/index.ts';
import type { Entry, Hit } from '../records/index.ts';
import type { OpContext } from '../registry/index.ts';

const SECRET = ['Wq9', 'tulip', '-Forty2'].join('');

const SPEC = `import { flow, pb, profile, test, trackedValues } from 'playblocks';
import { writeFileSync } from 'node:fs';

const page = (name) => '<!doctype html><title>' + name + '</title><h1>' + name + '</h1><label>Pin <input type="text"></label>'
  + '<button onclick="out.textContent = \\'done\\'">Go</button><p id="out">waiting</p><table>'
  + Array.from({ length: 100 }, (_, i) => '<tr><td>Row ' + i + '</td></tr>').join('') + '</table>';
const shop = (p) => p.route('https://shop.test/**', (r) =>
  r.fulfill({ contentType: 'text/html', body: page(new URL(r.request().url()).pathname) }));
// Under what any phrase that reads the page costs, so each page is flagged on any machine.
const tight = { composite: { recipe: 'step', budgetMs: 1 } };

flow('Profile it', async () => {
  profile({ timeline: { ownProfile: true } });
  await pb('log "profiling"');
});

test('slow on two pages', async ({ page }) => {
  await shop(page);
  profile(tight);
  await pb('whenever the "playblocks-slow" signal shows, run "Profile it" once', async () => {
    await pb('whenever the "playblocks-slow" signal shows, track "x" under "slow"', async () => {
      await page.goto('https://shop.test/orders?q=1');
      await pb('enter "{{secret:PIN}}" into the "Pin" Textbox');
      await pb('click the "Go" Button');
      const orders = trackedValues('slow').length;
      await page.goto('https://shop.test/pay');
      await pb('click the "Go" Button');
      await pb('ensure the "done" Text is visible');
      writeFileSync('seen.json', JSON.stringify([orders, trackedValues('slow').length]));
    });
  });
});

test('quick', async ({ page }) => {
  await shop(page);
  profile({ composite: { recipe: 'step', budgetMs: 600_000 } });
  await page.goto('https://shop.test/orders');
  await pb('click the "Go" Button');
});

test('switched off', async ({ page }) => {
  await shop(page);
  profile({ ...tight, signals: { 'playblocks-slow': 'off' } });
  await page.goto('https://shop.test/orders');
  await pb('click the "Go" Button');
});
`;

const lines = <T>(file: string): T[] =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));

test('a slow phrase flags its page once, and what a trigger on it profiles holds no text of the test', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'own.spec.ts': SPEC,
  });
  await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_PIN: SECRET });
  const left = filesLeft(dir);
  const run = (name: string) =>
    dirname(left.find(([p]) => p.includes(name) && p.endsWith('record.json'))![0]);
  const [slow, quick, off] = ['slow-on-two-pages', 'quick', 'switched-off'].map((n) => join(dir, run(n)));

  // After the test: a page once, whatever it was asked for, though every phrase on it is past the budget.
  const log = lines<Entry>(join(slow, 'log.jsonl'));
  const pages = lines<Hit>(join(slow, 'signals.jsonl')).map((h) => {
    assert.equal(h.sig, 'playblocks-slow');
    assert.match(h.m, /^[\d,]+ ms of its own work: .+ \d+.*; \d+ calls?$/);
    const e = log.find((x) => `e${x.id}` === h.at)!;
    assert.equal(e.k, 'phrase');
    return (e.d as { own: { page?: string; over?: number } }).own;
  });
  assert.deepEqual(
    pages.map((p) => [p.page, p.over]),
    [
      ['https://shop.test/orders', 1],
      ['https://shop.test/pay', 1],
    ],
  );
  // Live, at the end of a step: the same two, each once.
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8')), [1, 2]);
  for (const other of [quick, off]) assert.equal(existsSync(join(other, 'signals.jsonl')), false, other);
  // A run that says how the test went names no sign of its own cost.
  const record = JSON.parse(readFileSync(join(slow, 'record.json'), 'utf8'));
  assert.equal(record.summary.first, undefined);

  // The profile stands in the run's folder, from the moment the trigger asked for it; the others have none.
  for (const name of ['own.cpuprofile', 'own.heapprofile']) {
    assert.ok(record.attachments.some((a: { file?: string }) => a.file === name));
    const text = readFileSync(join(slow, name), 'utf8');
    assert.ok(JSON.parse(text), name);
    assert.ok(!text.includes(dir), `${name} says where the project stands`);
    assert.equal(existsSync(join(quick, name)), false);
  }
  assert.match(readFileSync(join(slow, 'own.cpuprofile'), 'utf8'), /"functionName":"\w+/);
  for (const [p, text] of filesLeft(dir)) assert.ok(!text.includes(SECRET), `${p} holds the secret`);

  // The tools: each step's own time, the largest parts, and the sum, never past what the test took.
  const ask = (name: string, input: object) => {
    const op = ops.find((o) => o.name === name)!;
    const defaults = Object.fromEntries(Object.entries(op.params ?? {}).map(([k, p]) => [k, p.default]));
    return op.run({ ...defaults, ...input } as never, { cwd: dir } as OpContext) as Promise<string[]>;
  };
  const said = await ask('runs.own', { run: record.id, tok: 2000 });
  assert.match(said[0], /slow on two pages: [\d.]+ m?s of [\d.]+ s · kept [\d.]+ [kM]B.* · \d+ calls$/);
  const step = said.find((l) => l.includes('enter "{{secret:PIN}}"'));
  assert.match(step ?? '', /^step \d+ [\d.]+ m?s, own [\d.]+ m?s \(.+ \d+.*; \d+ calls\): /);
  const { all, own } = log[0].d as { all: number; own: { ms: number } };
  assert.ok(all > own.ms && all <= log[0].ms!, `${all} ms of its own in a test of ${log[0].ms} ms`);
  assert.equal(
    (await ask('runs.own', { run: record.id, over: 600_000 })).filter((l) => l.startsWith('step')).length,
    0,
  );
  const trend = await ask('runs.trend', { test: record.test.id });
  assert.match(trend[0], new RegExp(`${basename(slow)} passed \\d+ms own:${all}ms script:`));
  // A later scan finds nothing the test's end did not.
  assert.match((await ask('signals.scan', {}))[0], /^0 new hits/);
});
