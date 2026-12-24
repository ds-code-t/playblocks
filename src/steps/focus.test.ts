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
  dialogsOver,
  endDialogs,
  type Focus,
  focusHere,
  focusLeft,
  goTo,
  inPage,
  ownStrand,
  tabIn,
  unsureSaid,
  withApp,
  withBrowser,
  withTab,
} from './focus.ts';
import type { Session } from './session.ts';

const tab = () => {
  let open = true;
  return { isClosed: () => !open, close: () => void (open = false) } as unknown as Page & { close(): void };
};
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

test('a run in the background that ends before the steps around it leaves them where they went', async () => {
  const { ti, own, alice, orders, line } = begin();
  const elsewhere = () => ownStrand(ti, () => line(alice).then(() => wait(20)), { background: true });
  const run = elsewhere();
  await wait(5);
  assert.equal(browserOf(focusLeft(ti)), own, 'where the test is stopped is where its own steps are');
  // Nothing runs beside them: where they go is sure.
  assert.equal(await line(orders), 'Own > Orders');
  assert.equal(at(ti), 'Own > Orders');
  await run;
  assert.equal(at(ti), 'Own > Orders');
  await elsewhere();
  assert.equal(at(ti), 'Own > Orders');
});

test('a page given that closes leaves the steps nowhere, until their own words lead elsewhere', async () => {
  const { ti, own, alice, line } = begin();
  let open = true;
  const close = async () => void (open = false);
  const page = { isClosed: () => !open } as unknown as Page;
  alice.pages.push(page);
  const place = inPage(focusHere(ti), alice, page);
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
  // A browser that one of them alone was in is in the tab that one left it in, or still in its first.
  const bob = browser('Bob');
  const inBob = () => withTab(withBrowser(focusHere(ti), bob), bob, bob.pages[1]);
  await Promise.all([ownStrand(ti, () => goTo(ti, inBob())), line(undefined, 2)]);
  assert.equal(at(ti), '?');
  assert.equal(await line(bob), 'Bob ?');
  assert.match(
    unsureSaid(focusHere(ti), [own, alice, bob])!.message,
    /in the 2nd Tab or the 1st Tab|in the 1st Tab or the 2nd Tab/,
  );
});

test('a page given to steps that go to another tab beside a line is none those around were in', async () => {
  const { ti, own, alice, line } = begin();
  const third = tab();
  alice.pages.push(third);
  await Promise.all([
    ownStrand(ti, () => goTo(ti, withTab(focusHere(ti), alice, alice.pages[1])), {
      at: inPage(focusHere(ti), alice, third),
    }),
    line(undefined, 2),
  ]);
  assert.equal(await line(alice), 'Alice ?');
  assert.match(
    unsureSaid(focusHere(ti), [own, alice])!.message,
    /in the 2nd Tab or the 1st Tab|in the 1st Tab or the 2nd Tab/,
  );
});

test('what was in doubt before is no move of steps that are given their place', async () => {
  const { ti, own, alice, line } = begin();
  const bob = browser('Bob');
  await Promise.all([
    ownStrand(ti, () => goTo(ti, withTab(focusHere(ti), own, own.pages[1]))),
    line(undefined, 2),
  ]);
  assert.equal(at(ti), 'Own ?');
  /** A line that goes to a browser which has closed by its end. */
  const there = async (ms: number) => {
    const s = browser('Gone');
    await line(s, ms);
    s.closed = true;
  };
  await Promise.all([
    line(bob),
    ownStrand(ti, () => Promise.all([there(1), there(2)]), {
      at: inPage(focusHere(ti), alice, alice.pages[1]),
    }),
  ]);
  assert.equal(at(ti), 'Bob', 'the steps given their place went nowhere');
});

test('what lines side by side in a step leave open is open for the steps around it, whichever ends first', async () => {
  const deep: [string, (ti: TestInfo, fn: () => Promise<unknown>) => Promise<unknown>][] = [
    ['nothing', (_, fn) => fn()],
    ['a step', (ti, fn) => ownStrand(ti, fn)],
    ['a step in a step', (ti, fn) => ownStrand(ti, () => ownStrand(ti, fn))],
  ];
  for (const [round, inside] of deep)
    for (const [goes, stays] of [
      [1, 4],
      [4, 1],
    ]) {
      const said = `${round}, ${goes < stays ? 'the one that goes' : 'the other'} first`;
      const { ti, own, alice, orders, line } = begin();
      const second = async () => {
        await wait(goes);
        goTo(ti, withTab(focusHere(ti), own, own.pages[1]));
      };
      for (const to of [alice, orders]) {
        await inside(ti, () => Promise.all([line(to, goes), line(undefined, stays)]));
        assert.equal(at(ti), '?', said);
        const why = unsureSaid(focusHere(ti), [own, alice])!.message;
        assert.match(why, new RegExp(`"${to.name}" (Browser|App)`), said);
        assert.match(why, /the "Own" Browser/, said);
        await line(own);
      }
      await inside(ti, () => Promise.all([ownStrand(ti, second), line(undefined, stays)]));
      assert.equal(at(ti), 'Own ?', said);
      // A step that says where settles it, and one in it does.
      await inside(ti, () => ownStrand(ti, () => goTo(ti, withTab(focusHere(ti), own, own.pages[0]))));
      assert.equal(at(ti), 'Own', said);
    }
});

test('what is left open in another place is open there, and nowhere else', async () => {
  const { ti, alice, line } = begin();
  await ownStrand(ti, async () => {
    beginAt(ti, withBrowser(focusHere(ti), alice)); // led there, as by `in the "Alice" Browser:`
    await Promise.all([
      ownStrand(ti, () => goTo(ti, withTab(focusHere(ti), alice, alice.pages[1]))),
      line(undefined, 2),
    ]);
    assert.equal(at(ti), 'Alice ?');
  });
  assert.equal(at(ti), 'Own');
  assert.equal(await line(alice), 'Alice ?');
});

test('a place that closes is none the next line could be in, whenever it closes', async () => {
  const { ti, own, alice, orders, line } = begin();
  const bob = browser('Bob');
  const shut = (s: Session | App) => ownStrand(ti, () => void (s.closed = true));
  const third = tab();
  const shutTab = () => {
    third.close();
    own.pages.splice(2);
  };
  // Opened and closed by one of two steps at once.
  await Promise.all([
    ownStrand(ti, async () => {
      own.pages.push(third);
      await ownStrand(ti, () => goTo(ti, withTab(focusHere(ti), own, third)));
      shutTab();
      await line(bob);
      await shut(bob);
    }),
    ownStrand(ti, () => line(undefined, 5)),
  ]);
  assert.equal(at(ti), 'Own');
  // Closed after both have ended.
  await Promise.all([line(alice), line(undefined, 2)]);
  assert.equal(at(ti), '?');
  await shut(alice);
  assert.equal(at(ti), 'Own');
  await Promise.all([line(orders), line(undefined, 2)]);
  await shut(orders);
  assert.equal(at(ti), 'Own');
});

test('what one of two went to before it shows once the place both went to closes', async () => {
  const { ti, own, alice, orders, line } = begin();
  const bob = browser('Bob');
  await Promise.all([line(alice), line(undefined, 2)]);
  assert.equal(await line(bob), 'Bob');
  bob.closed = true;
  assert.equal(at(ti), '?');
  await line(own);
  const carol = browser('Carol');
  await Promise.all([ownStrand(ti, () => line(carol).then(() => line(orders))), line(orders, 2)]);
  // Both are in the app: only which browser is behind it cannot be told.
  assert.equal(appOfFocus(focusHere(ti)), orders);
  assert.match(
    unsureSaid(focusHere(ti), [own, alice, carol])!.message,
    /in the "Own" Browser or the "Carol" Browser|in the "Carol" Browser or the "Own" Browser/,
  );
});

test('steps led elsewhere that open a browser there and close it leave the others where they were', async () => {
  const { ti, alice, line } = begin();
  const bob = browser('Bob');
  await ownStrand(ti, async () => {
    beginAt(ti, withBrowser(focusHere(ti), alice));
    await line(bob);
    bob.closed = true;
    assert.equal(at(ti), 'Alice');
  });
  assert.equal(at(ti), 'Own');
});

test('a browser nobody went to is in its first tab, once that closes in its last', () => {
  const { ti, alice } = begin();
  const [one, two] = alice.pages;
  assert.equal(tabIn(focusHere(ti), alice), one);
  (one as ReturnType<typeof tab>).close();
  alice.pages = [two];
  assert.equal(tabIn(focusHere(ti), alice), two);
});

test('one given its place that goes elsewhere is asked about, whichever ends first; one that comes back is not', async () => {
  for (const [goes, stays] of [
    [1, 6],
    [6, 1],
  ]) {
    const { ti, own, alice, line } = begin();
    const bob = browser('Bob');
    const given = (fn: () => Promise<unknown>) =>
      ownStrand(ti, fn, { at: inPage(focusHere(ti), own, own.pages[1]) });
    await Promise.all([given(() => line(alice, goes)), line(undefined, stays)]);
    assert.equal(at(ti), '?');
    await line(own);
    // Two that are given theirs, and both go on elsewhere.
    await Promise.all([given(() => line(alice, goes)), given(() => line(bob, stays))]);
    assert.equal(at(ti), '?');
    await line(own);
    const back = async () => {
      await line(bob, goes);
      bob.closed = true;
    };
    await Promise.all([given(back), line(alice, stays)]);
    assert.equal(at(ti), 'Alice');
  }
});

test('where the page one of two was given closes, the next line could be nowhere, and is asked', async () => {
  const { ti, own, alice, line } = begin();
  const page = tab();
  alice.pages.push(page);
  await ownStrand(
    ti,
    async () => {
      await Promise.all([line(own), line(undefined, 2)]);
      page.close();
      assert.equal(at(ti), '?');
      assert.match(
        unsureSaid(focusHere(ti), [own, alice])!.message,
        /the "Own" Browser or the page it was given, which is closed/,
      );
    },
    { at: inPage(focusHere(ti), alice, page) },
  );
  // Those around it were in the browser that the other went to.
  assert.equal(at(ti), 'Own');
});

test('a page given is theirs until a step led to another tab of its browser goes on from there', async () => {
  const { ti, alice } = begin();
  const page = tab();
  alice.pages.push(page);
  /** Steps led to her first tab that go to one of hers, or stay. */
  const led = (to?: Page) =>
    ownStrand(ti, () => {
      beginAt(ti, withTab(withBrowser(focusHere(ti), alice), alice, alice.pages[0]));
      if (to) goTo(ti, withTab(focusHere(ti), alice, to));
    });
  for (const [to, then] of [
    [undefined, '?'],
    [alice.pages[0], '?'],
    [alice.pages[1], 'Alice 2'],
  ] as const)
    await ownStrand(
      ti,
      async () => {
        await led(to);
        assert.equal(at(ti), to === alice.pages[1] ? 'Alice 2' : 'Alice 3');
        page.isClosed = () => true;
        assert.equal(at(ti), then);
        page.isClosed = () => false;
      },
      { at: inPage(focusHere(ti), alice, page) },
    );
});

test('a page given that a step in the steps closes leaves them where they were before', async () => {
  const { ti, alice } = begin();
  const page = tab();
  alice.pages.push(page);
  await ownStrand(ti, async () => {
    beginAt(ti, inPage(focusHere(ti), alice, page));
    await ownStrand(ti, () => closing(ti, async () => page.close()));
    alice.pages.pop();
    assert.equal(at(ti), 'Alice');
  });
  assert.equal(at(ti), 'Own');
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

test('a dialog is over for the steps that did something since, and those around them, not for what stands beside a line', async () => {
  const { ti, own, alice } = begin();
  const over = () => [dialogsOver(ti, own), dialogsOver(ti, alice)];
  const ends = (n: number, how?: Parameters<typeof ownStrand>[2]) =>
    ownStrand(ti, () => ownStrand(ti, () => endDialogs(ti, own, n)), how);
  await ends(2);
  assert.deepEqual(over(), [2, 0], 'of each browser by itself');
  await ends(1);
  assert.deepEqual(over(), [2, 0], 'what is over stays so');
  await ends(3, { background: true });
  await ends(3, { aside: true });
  assert.deepEqual(over(), [2, 0]);
  await ownStrand(
    ti,
    async () => {
      assert.deepEqual(over(), [2, 0], 'it begins with what is over around it');
      await ends(4);
      assert.deepEqual(over(), [4, 0]);
    },
    { aside: true },
  );
  assert.deepEqual(over(), [2, 0]);
  await ends(3, { at: inPage(focusHere(ti), own, own.first) });
  assert.deepEqual(over(), [3, 0], 'steps that are given their page too');
});
