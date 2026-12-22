// PlayBlocks' own cost: a moment counts once whatever ran in it, a part's time is its own, and each
// phrase pays for what it caused. The clock is the test's, so the numbers are exact.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Account, beginTest, counted, lateCosts, openSession, own, testCost } from './index.ts';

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
  assert.equal(testCost().ms, 0);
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
  assert.deepEqual(testCost(), { ms: 20, parts: { bell: 15, hold: 5 }, calls: 0 });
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
  assert.deepEqual(lateCosts(), [
    { n: 1, ms: 50, parts: { bell: 30, read: 20 }, calls: 0 },
    { n: 2, ms: 55, parts: { bell: 30, tree: 25 }, calls: 0 },
  ]);
  beginTest();
  assert.deepEqual(lateCosts(), []);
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
  assert.equal(testCost().calls, 1);
  assert.deepEqual(sent, ['Page.enable', 'DOM.enable', 'DOM.disable']);
});
