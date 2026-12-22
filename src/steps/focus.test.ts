// Where the steps are goes with the steps that run one after the other: what runs beside them, or in the
// background, never moves them, and where nothing says which of two places a line follows, it is asked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page, TestInfo } from '@playwright/test';
import type { App } from './apps.ts';
import {
  appOfFocus,
  beginAt,
  browserOf,
  closing,
  type Focus,
  focusHere,
  focusLeft,
  goTo,
  ownStrand,
  tabIn,
  unsureSaid,
  withApp,
  withBrowser,
  withTab,
} from './focus.ts';
import type { Session } from './session.ts';

const tab = () => ({ isClosed: () => false }) as unknown as Page;
const browser = (name: string): Session => {
  const [one, two] = [tab(), tab()];
  return { key: name, name, pages: [one, two], first: one } as unknown as Session;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A test of its own, in the "Own" Browser, with "Alice" beside it. */
function begin() {
  const ti = {} as TestInfo;
  const own = browser('Own');
  const alice = browser('Alice');
  const orders = { name: 'Orders' } as App;
  goTo(ti, withBrowser(focusHere(ti), own));
  const line = (go?: Session | App, ms = 0) =>
    ownStrand(ti, async () => {
      await wait(ms);
      if (go) goTo(ti, 'pages' in go ? withBrowser(focusHere(ti), go) : withApp(focusHere(ti), go));
      return at(ti);
    });
  return { ti, own, alice, orders, line };
}
/** Where the steps are, by name: `Alice`, `Own > Orders`, `Own 2` for its second tab, `?` for one of two. */
function at(ti: TestInfo): string {
  const f = focusHere(ti);
  const s = browserOf(f);
  if (!s) return '?';
  const t = tabIn(f, s);
  const nth = t ? s.pages.indexOf(t) + 1 : '?';
  const app = appOfFocus(f);
  return `${s.name}${nth === 1 ? '' : ` ${nth}`}${app ? ` > ${app.name}` : ''}`;
}

test('steps one after the other are where the one before went', async () => {
  const { ti, own, alice, orders, line } = begin();
  await line(alice);
  assert.equal(at(ti), 'Alice');
  await line();
  assert.equal(at(ti), 'Alice');
  await ownStrand(ti, async () => {
    await line(own);
    assert.equal(at(ti), 'Own');
  });
  assert.equal(at(ti), 'Own', 'a step is where the steps in it went');
  await line(orders);
  assert.equal(at(ti), 'Own > Orders');
  await line(own);
  assert.equal(at(ti), 'Own');
  // What closes leaves the one before it.
  await line(alice);
  alice.closed = true;
  assert.equal(at(ti), 'Own');
});

test('a tab that closes leaves the one gone to before it in front, the first of its browser too', async () => {
  const { ti, own, line } = begin();
  let open = true;
  const third = { isClosed: () => !open } as unknown as Page;
  own.pages.push(third);
  const to = (p: Page) => ownStrand(ti, async () => goTo(ti, withTab(focusHere(ti), own, p)));
  // The first tab gone to by its name is where the steps are already.
  await to(own.pages[0]);
  await to(third);
  assert.equal(at(ti), 'Own 3');
  open = false;
  own.pages.pop();
  assert.equal(at(ti), 'Own');
  assert.equal(await line(), 'Own');
});

test('steps that run at once each keep the place they began in, and move by their own words', async () => {
  const { ti, own, alice, line } = begin();
  const seen: Record<string, string[]> = { a: [], b: [], c: [] };
  const run = (into: string[], go?: () => Focus) =>
    ownStrand(ti, async () => {
      if (go) await ownStrand(ti, () => goTo(ti, go()));
      for (let i = 0; i < 4; i++) {
        into.push(await line(undefined, 2));
        await wait(1);
      }
    });
  await Promise.all([
    run(seen.a, () => withBrowser(focusHere(ti), alice)),
    run(seen.b),
    run(seen.c, () => withTab(focusHere(ti), own, own.pages[1])),
  ]);
  assert.deepEqual([...new Set(seen.a)], ['Alice']);
  assert.deepEqual([...new Set(seen.b)], ['Own']);
  assert.deepEqual([...new Set(seen.c)], ['Own 2']);
});

test('a run in the background begins where the steps are, and moves nobody', async () => {
  const { ti, alice, line } = begin();
  let done!: Promise<string>;
  await ownStrand(ti, async () => {
    goTo(ti, withBrowser(focusHere(ti), alice));
    done = ownStrand(
      ti,
      async () => {
        const first = await line(undefined, 5);
        await line({ name: 'Orders' } as App);
        return `${first}, ${at(ti)}`;
      },
      { background: true },
    );
    beginAt(ti, focusHere(ti)); // it was led there, and is back after it
  });
  assert.equal(at(ti), 'Own');
  assert.equal(await line(undefined, 10), 'Own');
  assert.equal(await done, 'Alice, Alice > Orders');
  assert.equal(at(ti), 'Own');
});

test('a page given that closes leaves the steps nowhere, until their own words lead elsewhere', async () => {
  const { ti, own, alice, line } = begin();
  let open = true;
  const close = async () => void (open = false);
  const page = { isClosed: () => !open } as unknown as Page;
  alice.pages.push(page);
  const place = { ...withTab(withBrowser(focusHere(ti), alice), alice, page), given: page };
  await ownStrand(
    ti,
    async () => {
      assert.equal(await line(), 'Alice 3');
      await close();
      assert.equal(await line(), '?', 'nor has a line in them another');
      const why = unsureSaid(focusHere(ti), [own, alice])?.message;
      assert.equal(why, 'the page this step was given is closed');
      await line(own);
      assert.equal(at(ti), 'Own');
    },
    { at: place },
  );
  open = true;
  await ownStrand(
    ti,
    async () => {
      await closing(ti, close);
      assert.equal(at(ti), 'Alice', 'closed by the steps themselves, it leaves the one before it');
    },
    { at: place },
  );
});

test('a step given its place has no part in where the others are, unless it goes on from there', async () => {
  const { ti, own, alice, line } = begin();
  const bob = browser('Bob');
  const given = (s: Session, go?: Session) =>
    ownStrand(
      ti,
      async () => {
        await wait(3);
        if (go) goTo(ti, withBrowser(focusHere(ti), go));
        await wait(3);
        return at(ti);
      },
      { at: withTab(withBrowser(focusHere(ti), s), s, s.pages[1]) },
    );
  assert.deepEqual(await Promise.all([given(own), given(alice), line(undefined, 1)]), [
    'Own 2',
    'Alice 2',
    'Own',
  ]);
  assert.equal(at(ti), 'Own');
  // An opener beside a line given a page: that one keeps its page, and the test is where the opener went.
  assert.deepEqual(await Promise.all([given(own, bob), given(alice)]), ['Bob', 'Alice 2']);
  assert.equal(at(ti), 'Bob');
});

test('where one of the lines that run at once goes elsewhere, the others are asked to say where they are', async () => {
  const { ti, own, alice, orders, line } = begin();
  const why = () => unsureSaid(focusHere(ti), [own, alice]);
  // Where all of them end in one place, there is nothing to ask.
  await Promise.all([line(undefined, 3), line(undefined, 1)]);
  assert.equal(at(ti), 'Own');
  await Promise.all([line(alice, 3), line(alice, 1)]);
  assert.equal(at(ti), 'Alice');
  await line(own);

  await Promise.all([line(alice, 1), line(undefined, 3)]);
  assert.equal(at(ti), '?');
  assert.equal(await line(), '?');
  assert.match(why()!.message, /this line could be in the "Alice" Browser or the "Own" Browser/);
  assert.equal(appOfFocus(focusHere(ti)), undefined);
  // One that says where it goes settles it, the place it would have been in too.
  await line(alice);
  assert.equal(at(ti), 'Alice');
  assert.equal(why(), undefined);
  await line(own);

  await Promise.all([line(orders, 1), line(undefined, 3)]);
  assert.match(why()!.message, /the "Orders" App or the "Own" Browser/);
  await line(own);

  // The same of two tabs of one browser: the browser is known, its tab is not.
  const second = () => withTab(focusHere(ti), own, own.pages[1]);
  await Promise.all([ownStrand(ti, () => goTo(ti, second())), line(undefined, 2)]);
  assert.equal(at(ti), 'Own ?');
  assert.match(why()!.message, /the 2nd Tab or the 1st Tab/);
  await line(alice);
  assert.equal(at(ti), 'Alice');
  assert.equal(await line(own), 'Own ?');
  await ownStrand(ti, () => goTo(ti, second()));
  assert.equal(at(ti), 'Own 2');
  // The tab of a browser that one of them alone was in is where that one left it.
  const bob = browser('Bob');
  const inBob = () => withTab(withBrowser(focusHere(ti), bob), bob, bob.pages[1]);
  await Promise.all([ownStrand(ti, () => goTo(ti, inBob())), line(undefined, 2)]);
  assert.equal(at(ti), '?');
  assert.equal(await line(bob), 'Bob 2');
});

test('functions at once: once one goes elsewhere no line of them guesses', async () => {
  const { alice, line } = begin();
  const seen: string[][] = [[], []];
  const [into, beside] = seen;
  await Promise.all([
    (async () => {
      await line(alice, 12);
      for (let i = 0; i < 5; i++) into.push(await line(undefined, 7));
    })(),
    (async () => {
      for (let i = 0; i < 5; i++) beside.push(await line(undefined, 5));
    })(),
  ]);
  assert.deepEqual([...new Set(into)], ['?']);
  assert.deepEqual([...new Set(beside)], ['Own', '?']);
});

test('a test stopped in a line was where that line was', async () => {
  const { ti, alice, line } = begin();
  void line(alice).then(() => undefined);
  const stuck = ownStrand(ti, async () => {
    goTo(ti, withBrowser(focusHere(ti), alice));
    await wait(20);
  });
  assert.equal(browserOf(focusLeft(ti)), alice);
  await stuck;
});
