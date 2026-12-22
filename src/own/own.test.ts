// PlayBlocks' own cost: a moment counts once whatever ran in it, a part's time is its own, and each
// phrase pays for what it caused. The clock is the test's, so the numbers are exact.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Account,
  beginTest,
  climbOf,
  costText,
  costsNow,
  counted,
  endTest,
  middle,
  openSession,
  own,
  profileEnds,
  profileStarts,
  runCost,
  runCostText,
} from './index.ts';
import { heapText, sizeText, timeText } from './cost.ts';
import { heapSoFar, stretchEnds } from './heap.ts';
import { fromRoot } from './profile.ts';

/** Time as the test says it, and a wait until it is a given moment. */
function clock(t: { mock: { method: (o: object, name: string, fn: () => unknown) => unknown } }) {
  let now = 0;
  const waiting: { at: number; go: () => void }[] = [];
  t.mock.method(performance, 'now', () => now);
  return {
    until: (at: number) => new Promise<void>((go) => waiting.push({ at, go })),
    async to(at: number) {
      while (now < at) {
        now++;
        for (const w of waiting.splice(0)) w.at <= now ? w.go() : waiting.push(w);
        for (let i = 0; i < 10; i++) await Promise.resolve();
      }
    },
  };
}

test('a moment counts once, and an inner piece takes its time from the outer one', async (t) => {
  beginTest();
  const c = clock(t);
  let account!: Account;
  const phrase = counted(async (a) => {
    account = a;
    await own('find', async () => {
      await c.until(10);
      await own('read', () => c.until(40));
      // A piece of its own part beside it changes nothing.
      own('find', () => 'again');
      await c.until(50);
    });
    // The app's own time: nothing of PlayBlocks' runs.
    await c.until(80);
    await Promise.all([own('picture', () => c.until(100)), own('watch', () => c.until(90))]);
  });
  await c.to(100);
  await phrase;
  assert.deepEqual(account.cost(), {
    ms: 70,
    parts: { read: 30, find: 20, picture: 20, watch: 10 },
    calls: 0,
  });
  const end = endTest();
  assert.equal(end.test.ms, 0);
  assert.equal(end.all, 70);
});

test('everything inside a whole piece is its own, and a failure ends the piece', async (t) => {
  beginTest();
  const c = clock(t);
  const bell = own('bell', () => own('read', () => c.until(15)), true);
  await c.to(15);
  await bell;
  const failed = own('hold', async () => {
    await c.until(20);
    throw new Error('gone');
  });
  failed.catch(() => {});
  await c.to(25);
  await assert.rejects(failed, /gone/);
  assert.throws(() =>
    own('tree', () => {
      throw new Error('no tree');
    }),
  );
  await c.to(60);
  assert.deepEqual(endTest().test, { ms: 20, parts: { bell: 15, hold: 5 }, calls: 0 });
});

test('two phrases at once each pay for their own work, and for what goes on after their entry', async (t) => {
  beginTest();
  const c = clock(t);
  const told: Record<string, unknown> = {};
  const phrase = (name: string, part: 'read' | 'tree', from: number, to: number) =>
    counted(async (a) => {
      await c.until(from);
      await own(part, () => c.until(to));
      // The bell listens on after the phrase; what it does then is the phrase's still.
      void own('bell', () => c.until(to + 30));
      told[name] = a.told();
    });
  const both = Promise.all([phrase('first', 'read', 10, 30), phrase('second', 'tree', 15, 40)]);
  await c.to(40);
  await both;
  assert.deepEqual(told.first, { n: 1, ms: 20, parts: { read: 20 }, calls: 0 });
  assert.deepEqual(told.second, { n: 2, ms: 25, parts: { tree: 25 }, calls: 0 });
  await c.to(100);
  const end = endTest();
  assert.deepEqual(end.late, [
    { n: 1, ms: 50, parts: { bell: 30, read: 20 }, calls: 0 },
    { n: 2, ms: 55, parts: { bell: 30, tree: 25 }, calls: 0 },
  ]);
  // The two overlap: the test's own time counts each moment once, theirs each of their own.
  assert.equal(end.all, 60);
  beginTest();
  assert.deepEqual([endTest().late, endTest().all], [[], 0]);
});

test('every call through a DevTools session is counted on the phrase that makes it', async () => {
  beginTest();
  const sent: string[] = [];
  const session = { send: async (method: string) => void sent.push(method) };
  const page = { context: () => ({ newCDPSession: async () => session }) };
  const cdp = await openSession(page as never);
  await cdp.send('Page.enable');
  const calls = await counted(async (a) => {
    await Promise.all([cdp.send('DOM.enable'), cdp.send('DOM.disable')]);
    return a.cost().calls;
  });
  assert.equal(calls, 2);
  assert.equal(endTest().test.calls, 1);
  assert.deepEqual(sent, ['Page.enable', 'DOM.enable', 'DOM.disable']);
});

test('a phrase past the budget says so, later work included, and names the page where it is another', async (t) => {
  beginTest();
  const c = clock(t);
  const phrase = (page: string | undefined, until: number) =>
    counted(async (a) => {
      await own('tree', () => c.until(until));
      return a.told({ budget: 50, page });
    });
  const first = phrase('http://shop/orders', 40);
  await c.to(40);
  const { n: _1, ...one } = await first;
  assert.deepEqual(one, { ms: 40, parts: { tree: 40 }, calls: 0, page: 'http://shop/orders' });
  const second = phrase('http://shop/orders', 100);
  await c.to(100);
  assert.deepEqual(await second, { n: 2, ms: 60, parts: { tree: 60 }, calls: 0, over: 50 });
  // A phrase with no page of its own (a wait, a log line) is on the page the one before it was on.
  assert.deepEqual(
    counted((a) => a.told({})),
    { n: 3, ms: 0, parts: {}, calls: 0 },
  );
  assert.deepEqual(
    costsNow().phrases.map((p) => p.page),
    ['http://shop/orders', 'http://shop/orders', 'http://shop/orders'],
  );
});

test('memory is told by stretches: a test, or 50 phrases of a long one, and the rise before it', async () => {
  const MB = 1_000_000;
  const stretch = (mb: number) => {
    beginTest();
    stretchEnds(mb * MB);
    return heapSoFar();
  };
  stretch(90);
  stretch(66);
  assert.deepEqual(stretch(77), { heap: [77 * MB], before: [66 * MB] });
  stretch(120);
  assert.deepEqual(climbOf(stretch(140)), {
    lows: [66, 77, 120, 140].map((n) => n * MB),
    bytes: 74 * MB,
  });
  // A test just started has no stretch of its own yet: asked live, the rise so far stands.
  beginTest();
  assert.equal(climbOf(costsNow()).bytes, 74 * MB);
  // It came down: nothing climbs any more.
  assert.deepEqual(climbOf(stretch(70)).bytes, 0);
  // The fiftieth phrase ends a stretch, whether a collection ran in it or not.
  beginTest();
  for (let i = 0; i < 49; i++) counted((a) => a.told());
  stretchEnds(80 * MB);
  counted((a) => a.told());
  assert.deepEqual(costsNow().heap, [80 * MB]);
  assert.deepEqual(endTest().heap, [80 * MB]);
  assert.equal('heap' in (beginTest(), endTest()), false, 'no collection ran: nothing is said');
});

test("a run's log is summed up when somebody asks: by step, in all, and each kept file once", () => {
  const cost = (ms: number, parts: object, calls: number, more = {}) => ({
    own: { ms, parts, calls, ...more },
  });
  const c = runCost([
    {
      id: 1,
      k: 'test',
      ms: 22_000,
      msg: 'pays',
      d: { ...cost(100, { write: 60 }, 4), all: 3100, heap: [66e6, 77e6] },
    },
    { id: 2, k: 'step', p: 1, st: 1, ms: 900, msg: 'open the shop' },
    { id: 3, k: 'step', p: 2, st: 2, ms: 800, msg: 'click the "Pay" Button' },
    { id: 4, k: 'frame', p: 3, st: 2, msg: 'page', ref: ['frame:a'], d: { bytes: 900_000 } },
    {
      id: 5,
      k: 'phrase',
      p: 3,
      st: 2,
      t: 5,
      msg: 'a',
      d: cost(1009, { tree: 420, read: 310, find: 90 }, 40, { over: 800, page: 'http://shop/' }),
    },
    { id: 6, k: 'phrase', p: 3, st: 2, t: 9, msg: 'b', d: cost(91, { read: 80 }, 24) },
    { id: 7, k: 'shot', p: 3, st: 2, msg: 'after: a', ref: ['img:b'], d: { bytes: 4_000_000 } },
    { id: 8, k: 'shot', p: 3, st: 2, msg: 'after: b', ref: ['img:b'], d: { bytes: 4_000_000, same: true } },
  ]);
  assert.equal(runCostText(c), '3.1 s of 22.0 s · kept 4.9 MB · memory 66 to 77 MB');
  assert.equal(c.calls, 68);
  assert.deepEqual(c.steps, [
    {
      st: 2,
      title: 'click the "Pay" Button',
      took: 800,
      ms: 1100,
      parts: { tree: 420, read: 390, find: 90 },
      calls: 64,
    },
  ]);
  assert.equal(
    costText({ ...c.steps[0], ms: 1009 }),
    '1,009 ms of its own work: the tree 420, reading 390; 64 calls',
  );
  assert.equal(costText({ ms: 1, parts: {}, calls: 1 }), '1 ms of its own work; 1 call');
  assert.deepEqual(
    c.phrases.map((p) => p.page),
    ['http://shop/', 'http://shop/'],
  );
  // A log with no phrase and no cost says nothing.
  assert.equal(runCostText(runCost([{ id: 1, k: 'test', msg: 'x', ms: 5 }])), '');
  assert.deepEqual([timeText(999), timeText(1240)], ['999 ms', '1.2 s']);
  assert.deepEqual([sizeText(12_400), sizeText(4_940_000)], ['12 kB', '4.9 MB']);
  assert.deepEqual([heapText([66e6]), heapText([66e6, 90e6]), heapText([])], ['66 MB', '66 to 90 MB', '']);
  assert.deepEqual([middle([]), middle([5, 1, 3]), middle([1, 2])], [undefined, 3, 2]);
});

test('a profile holds functions, files from the root and numbers, and no text of the test', async () => {
  const password = ['tr0ub', 'adour', '&3'].join('');
  assert.equal(await profileEnds(process.cwd(), (s) => s), undefined, 'nothing asked for one');
  await profileStarts();
  await profileStarts();
  const kept: string[] = [];
  const until = Date.now() + 60;
  while (Date.now() < until) kept.push(`${password}${kept.length}`.repeat(20));
  const files = (await profileEnds(process.cwd(), (s) => s.replaceAll('until', '***')))!;
  assert.deepEqual(Object.keys(files), ['own.cpuprofile', 'own.heapprofile']);
  for (const text of Object.values(files)) {
    assert.ok(!text.includes(password), 'a text in memory');
    assert.ok(
      !text.includes(JSON.stringify(realpathSync(process.cwd())).slice(1, -1)),
      "the project's place",
    );
  }
  assert.ok(JSON.parse(files['own.cpuprofile']).samples.length > 0);
  const urls = new Set<string>();
  JSON.parse(files['own.cpuprofile'], (k, v) => (k === 'url' ? urls.add(v) && v : v));
  assert.ok(
    [...urls].some((u) => u === 'src/own/own.test.ts'),
    [...urls].join('\n'),
  );
  assert.ok(kept.length);
  assert.equal(await profileEnds(process.cwd(), (s) => s), undefined, 'it ended');
});

test('a file in a profile is named from the project, or from PlayBlocks, never by where it stands', () => {
  const at = (...p: string[]) => join(process.cwd(), ...p);
  assert.ok(existsSync(at('src/own/own.ts')));
  assert.equal(fromRoot(at('tests', 'a.spec.ts'), process.cwd()), 'tests/a.spec.ts');
  assert.equal(fromRoot(at('src/own/own.ts'), at('elsewhere')), 'playblocks/src/own/own.ts');
  assert.equal(fromRoot('node:internal/process', '/x'), 'node:internal/process');
  assert.equal(fromRoot('data:text/javascript,let a = "secret"', '/x'), 'data:');
  if (process.platform !== 'win32')
    assert.equal(
      fromRoot('file:///opt/x/node_modules/yaml/dist/a.js', '/work'),
      'node_modules/yaml/dist/a.js',
    );
});
