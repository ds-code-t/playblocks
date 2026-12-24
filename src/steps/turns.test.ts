// The one rule for what is done on several things in turn: who is waited for, who is given up and when, and
// what stops the line.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { PbError } from '../registry/index.ts';
import type { Snapshot, SNode } from '../snapshot/index.ts';
import type { DriverHost } from './finder.ts';
import type { StepAction } from './grammar.ts';
import type { HeldNode } from './held.ts';
import { lexFound, type LexPlace, lexPhrase } from './lexrun.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { heldTurns, inTurn, Turns } from './turns.ts';

type There = { name: string };

/**
 * A page whose things stand in the look a turn is in as `how` tells: by letter there, `.` gone, `h` hidden; the
 * last goes on. `press` sets what the looks after it see, and `wait` how long one is waited for. `may`: those
 * that something there may be, under other words.
 */
function page(names: string, wait = 20_000, may: (n: string, last: boolean) => boolean = () => false) {
  const all = [...names];
  let how = (_: string, _look: number) => true as boolean | 'hidden';
  let look = 0;
  let looks = 0;
  const turns = new Turns<string, There>(all, {
    get timeout() {
      return wait;
    },
    async look(again) {
      looks++;
      if (again) look++;
    },
    stands(n) {
      const is = how(n, look);
      return is === 'hidden' ? 'hidden' : is ? { name: n } : 'gone';
    },
    mayStand: async (k, last) => may(all[k]!, last),
  });
  return {
    turns,
    /** What stands from here on, by how many looks are over since. */
    press(next: typeof how, waits = wait) {
      how = next;
      wait = waits;
      look = 0;
      looks = 0;
    },
    /** One at its turn: its name, or how it is away, and how many looks that took. */
    async at(n: string): Promise<string> {
      looks = 0;
      const at = await turns.at(all.indexOf(n));
      return `${typeof at === 'string' ? at : at.name} ${looks}`;
    },
    /** Each in turn, and what its press does; one that has another turn is told so. */
    async through(press: (n: string) => void, first?: number): Promise<string> {
      const did: string[] = [];
      for await (const k of turns.order(first)) {
        const n = all[k]!;
        const at = await turns.at(k);
        did.push(typeof at === 'object' ? n : `${n} ${at}`);
        if (typeof at === 'object') turns.during(() => press(n));
      }
      return did.join(', ');
    },
  };
}

test('one that is away at its turn is waited for, and so is the next, however often the list goes', async () => {
  const p = page('ABC');
  assert.equal(await p.at('A'), 'A 1');
  for (const n of ['B', 'C']) {
    p.press((_, look) => look > 3);
    assert.equal(await p.at(n), `${n} 5`);
  }
});

test('one that stays away has a whole wait; those gone by its end are waited for no more', async () => {
  const p = page('ABCD', 400);
  p.press((n) => n === 'A');
  const from = Date.now();
  assert.match(await p.at('B'), /^later/);
  assert.ok(Date.now() - from >= 400, 'the whole time');
  p.press((n) => n === 'A', 20_000);
  assert.equal(await p.at('C'), 'later 1');
  assert.equal(await p.at('D'), 'later 1');
  // Back all the same, it has its turn.
  p.press(() => true);
  assert.equal(await p.at('D'), 'D 1');
});

test('after one that did not come back, the next lets the others go first once those beside it stand, and not before', async () => {
  const p = page('ABCDEF');
  p.press((n) => n !== 'B', 200);
  await p.at('B');
  // The whole list goes for a moment: D is waited for.
  p.press((n, look) => n !== 'B' && look > 2, 20_000);
  assert.equal(await p.at('D'), 'D 4');
  // It comes back one by one, each a while after the one before: E is waited for.
  p.press((n, look) => n !== 'B' && 'ABCDEF'.indexOf(n) < 2 + look / 3);
  assert.equal(await p.at('E'), 'E 8');
  // D is away by itself: three looks say so.
  p.press((n) => n !== 'B' && n !== 'D');
  assert.equal(await p.at('D'), 'later 3');
  // Out of sight is not away: it is waited for.
  p.press((n, look) => (n === 'D' && look < 6 ? 'hidden' : n !== 'B'));
  assert.equal(await p.at('D'), 'D 7');
});

test('one that was away has another turn once the rest are done, and one wait does for all of them', async () => {
  // B goes for good, and D is away for longer than those beside it take to stand.
  const p = page('ABCDEF', 300);
  assert.equal(
    await p.through((n) => p.press((x, look) => x !== 'B' && !(n === 'C' && x === 'D' && look < 9))),
    'A, B later, C, D later, E, F, D, B gone',
  );
  // C and E go for good after it: a whole wait for the first of them, a look for the others.
  const q = page('ABCDEF', 300);
  const gone = new Set<string>();
  const from = Date.now();
  assert.equal(
    await q.through((n) => {
      if (n !== 'F') gone.add(String.fromCharCode(n.charCodeAt(0) + 1));
      q.press((x) => !gone.has(x));
    }),
    'A, B later, C, D later, E, F later, D gone, F gone, B gone',
  );
  assert.ok(Date.now() - from < 2000, 'not one for each');
  // Back by then, one that had its whole wait is done all the same.
  const r = page('ABC', 200);
  assert.equal(await r.through((n) => r.press((x) => x !== 'B' || n === 'C')), 'A, B later, C, B');
  // So many of them alone.
  const s = page('ABCD', 200);
  assert.equal(await s.through(() => s.press((x) => x !== 'B'), 2), 'A, B later, B gone');
});

test('where one stands that may be it, it is not put off, and stops the line; one waited for is asked of once', async () => {
  const may: string[] = [];
  const p = page('ABCDE', 300, (n) => may.includes(n));
  p.press((n) => n !== 'B');
  assert.match(await p.at('B'), /^later/);
  // A row that says something else while it loads itself anew.
  may.push('D');
  p.press((n, look) => n !== 'B' && (n !== 'D' || look > 8), 20_000);
  assert.equal(await p.at('D'), 'D 10');
  p.press((n) => n !== 'B' && n !== 'D', 300);
  assert.match(await p.at('D'), /^strange/);
  // What stands there once the rest are done was asked of B at its turn; of D, which was put off, it was not.
  const q = page('ABCDE', 200, (_, last) => last);
  assert.equal(
    await q.through((n) => q.press((x) => x !== 'B' && (n === 'A' || x !== 'D'))),
    'A, B later, C, D later, E, D strange, B gone',
  );
});

test('that all of them are gone is told, those done included; one that is out of sight is there', async () => {
  const p = page('ABCD', 200);
  assert.equal(
    await p.through(() => p.press(() => false)),
    'A, B all gone, C later, D later, C gone, D gone',
  );
  const q = page('ABC', 200);
  assert.equal(
    await q.through(() => q.press((n) => n === 'A' && 'hidden')),
    'A, B later, C later, B gone, C gone',
  );
  // None was done: whoever goes through them says that.
  const r = page('AB', 200);
  r.press(() => false);
  assert.equal(await r.through(() => {}), 'A later, B later, A gone, B gone');
});

test('what stands in one that went is given up with it; in one that stands it is waited for', async () => {
  for (const goes of [true, false]) {
    const rows = page('RST');
    rows.press((n) => n !== 'R', 200);
    await rows.at('R');
    rows.press((n) => n !== 'R' && !(goes && n === 'S'));
    // The turn of S, which its first button took away or left empty.
    await rows.turns.at(1, true);
    await rows.turns.during(async () => {
      const buttons = page('XY');
      buttons.press((n, look) => !goes && n === 'Y' && look > 4);
      assert.equal(await buttons.at('Y'), goes ? 'with its place 3' : 'Y 6');
    });
  }
});

test('all that stands in the last row goes with it, and with rows still to come that went too the list is away', async () => {
  for (const [names, row] of [
    ['RS', 1],
    ['RST', 1],
  ] as const) {
    const rows = page(names, 200);
    for (let k = 0; k <= row; k++) rows.turns.during(() => {});
    await rows.turns.at(row);
    rows.press(() => false);
    await rows.turns.during(async () => {
      const buttons = page('XY', 200);
      buttons.turns.during(() => buttons.press(() => false));
      assert.match(await buttons.at('Y'), names === 'RS' ? /^later/ : /^all gone/);
    });
  }
});

test('one left out with its row stops the line where it is back by the end, but where any will do', async () => {
  const through = async (back: boolean, any = false) => {
    const rows = page('RST', 600);
    let over = false;
    for await (const k of rows.turns.order()) {
      if (typeof (await rows.turns.at(k)) !== 'object') continue;
      await rows.turns.during(async () => {
        const buttons = page('XY', 600);
        await buttons.at('X');
        // The first button of R takes R away for good, that of S takes S away, maybe for a while.
        if (k < 2) rows.press((n) => n > 'RS'[k]!);
        buttons.press((_, look) => k === 2 || (k === 1 && over && look > 5));
        await inTurn(buttons.turns, 1, { what: 'button', any });
      });
      over = back && k === 2;
    }
  };
  await assert.rejects(through(true), /button 2 of 2 came back once the line was past it/);
  await through(false);
  await through(true, true);
});

/** A frame of a list, its rows by their words, and a row held: one with `?` is told in no frame. */
const frame = (rows: string): Snapshot =>
  ({
    nodes: rows.split(',').flatMap((name) => (name ? [{ ref: name, name, text: name }] : [])),
  }) as unknown as Snapshot;
const row = (words: string): HeldNode =>
  ({
    words: words.replace('?', ''),
    in: (snap: Snapshot) => snap.nodes.filter((n) => n.name === words),
    hides: (snap: Snapshot) => snap.nodes.some((n) => n.name === `hidden ${words}`),
  }) as unknown as HeldNode;

/**
 * A line over the rows held: those it was done on, and how it ended. `then`: the list once so many were done (the
 * last goes on), and `named` what their words name in the frame after that.
 */
async function line(
  held: string,
  then: string[],
  { named = (now: string) => now, any = false, wait = 0 } = {},
) {
  const did: string[] = [];
  const now = () => (did.length ? then[Math.min(did.length, then.length) - 1]! : held);
  const h = { driver: {} } as unknown as DriverHost;
  h.snap = async () => {
    h.last = frame(now());
    return h.last;
  };
  const turns = heldTurns(h, held.split(',').map(row), wait, async () => {
    const snap = frame(named(now()));
    return snap.nodes.map((node) => ({ snap, node }));
  });
  try {
    for await (const k of turns.order()) {
      const at = await inTurn(turns, k, { what: 'item', any });
      if (at) turns.during(() => did.push(at.node.name));
    }
  } catch (e) {
    did.push((e as Error).message);
  }
  return did.join(' | ');
}

test('a line leaves out one that is gone, and stops at one out of sight or not told from those there', async () => {
  const untold = 'cannot be told apart since the page changed';
  assert.equal(await line('A,B,C', ['A,B,C']), 'A | B | C');
  assert.equal(await line('A,B,C', ['A,C']), 'A | C');
  assert.equal(await line('A,B,C', ['A,hidden B,C']), 'A | item 2 of 3 is out of sight');
  // Another came, on top or at the end: it is not this one. One that stands between those beside it may be.
  assert.equal(await line('A,B,C', ['X,A,C']), 'A | C');
  assert.equal(await line('A,B,C', ['A,C,X']), 'A | C');
  assert.equal(await line('A,B,C', ['A,X,C']), `A | item 2 of 3 ${untold}`);
  assert.equal(await line('A,B,C', ['A,B,X']), `A | B | item 3 of 3 ${untold}`);
  // The one before is called otherwise as well: a list that marks the next one in its words.
  assert.equal(await line('Next: A,B,C', ['A,Next: B,C']), `Next: A | item 2 of 3 ${untold}`);
  // One called as it was may be it, wherever it stands.
  assert.equal(await line('A,B?,C', ['A,C,B']), `A | item 2 of 3 ${untold}`);
  // None is told: the page drew them all again, and nothing says which they are.
  assert.equal(await line('A,B,C', ['X,Y,Z']), `A | item 2 of 3 ${untold}`);
  // They are held against one another in one frame, whatever the last look saw.
  assert.equal(await line('A,B,C', ['A,C'], { named: () => 'A,B,C' }), 'A | C');
});

test('a list that is gone whole stops a line, and not one that takes whatever is there', async () => {
  assert.equal(await line('A,B,C', ['']), 'A | item 2 of 3 is gone, and every other with it: 1 done');
  assert.equal(
    await line('A,B,C', ['B,C', '']),
    'A | B | item 3 of 3 is gone, and every other with it: 2 done',
  );
  assert.equal(await line('A,B,C', [''], { any: true }), 'A');
  // Each leaves as it is done.
  assert.equal(await line('A,B,C', ['B,C', 'C', '']), 'A | B | C');
});

test('one put off that did not come back is asked for once the rest are done, between others that stand', async () => {
  // B goes for good, and D does by the time C is done.
  const put = (end: string) => line('A,B,C,D,E', ['A,C,D,E', 'A,C,E', end], { wait: 250 });
  assert.equal(await put('A,C,E'), 'A | C | E');
  assert.equal(await put('A,C,D,E'), 'A | C | E | D');
  assert.equal(await put('A,C,X,E'), 'A | C | E | item 4 of 5 cannot be told apart since the page changed');
  // The rest have left, and what is there by itself (`No orders`) says nothing of it.
  assert.equal(await put('X'), 'A | C | E');
});

test('a phrase that acts waits for the thing it looks in, which the page took away as it began', async () => {
  const click = (away: number, timeout: number) => {
    let looks = 0;
    const did: string[] = [];
    const place = {
      ev: {
        async targets() {
          if (looks++ < away) throw new PbError('E_STALE_REF', 'it was removed');
          return { items: [{ node: { node: { name: 'Pick' } } }] };
        },
      },
      kit: { timeout, gave: () => undefined },
      on: async (_: StepAction, n: { node: SNode }) => did.push(n.node.name),
      it: () => undefined,
      asNow: () => () => {},
    } as unknown as LexPlace;
    const query = { kind: 'thing', type: 'Button', filters: [] };
    return lexPhrase({ word: 'click', lex: { query } } as unknown as StepAction, place).then(() =>
      did.join(),
    );
  };
  assert.equal(await click(2, 2000), 'Pick');
  await assert.rejects(click(9, 300), /it was removed/);
  // What only looks there does not wait for it.
  let looks = 0;
  const ev = {
    async targets() {
      looks++;
      throw new PbError('E_STALE_REF', 'it was removed');
    },
  } as unknown as LexPlace['ev'];
  const query = { kind: 'thing', type: 'Button', filters: [] };
  await assert.rejects(
    lexFound({ word: 'in', lex: { query } } as unknown as StepAction, ev, 2000),
    /removed/,
  );
  assert.equal(looks, 1);
});

/** The app of a list of three orders, whose rows are away in the looks `gone` tells: how many presses there were by then. */
async function orders(gone: (presses: number, look: number) => boolean) {
  const file = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json');
  const app = RecordedUiaBackend.fromFile(file);
  const tree = app.tree.bind(app);
  const clicks = () => app.calls.filter((c) => c.fn === 'click').map((c) => c.args.slice(0, 2).join());
  let [presses, look] = [0, 0];
  app.tree = async () => {
    const now = await tree();
    if (clicks().length > presses) [presses, look] = [clicks().length, 0];
    const listed = (n: typeof now): boolean => /^(Row \d|Open)$/.test(n.name ?? '');
    const rid = (n: typeof now): typeof now => ({
      ...n,
      children: (n.children ?? []).filter((x) => !listed(x)).map(rid),
    });
    return gone(presses, look++) ? rid(now) : now;
  };
  return { h: driverHost(await new WindowsDriver(app, { app: 'orders.exe' }).attach()), clicks };
}
const EACH_ORDER = [
  'for every Row, click the "Open" Button in it',
  'in every Row, click the "Open" Button',
  'click every "Open" Button',
];

test('in an app whose list goes for a moment at each press, each has its turn', async () => {
  for (const line of EACH_ORDER) {
    const { h, clicks } = await orders((presses, look) => presses > 0 && look < 3);
    await runOnDriver(h, line, { timeout: 20_000 });
    assert.deepEqual(clicks(), ['270,372', '270,402', '270,432'], line);
  }
});

test('a line that found some and did none fails, and so does one whose list went for good', async () => {
  const none = await orders((_, look) => look > 0);
  await assert.rejects(
    runOnDriver(none.h, EACH_ORDER[0]!, { timeout: 250 }),
    /each of the 3 found was gone by its turn/,
  );
  assert.deepEqual(none.clicks(), []);
  for (const line of EACH_ORDER) {
    const { h, clicks } = await orders((presses) => presses > 0);
    await assert.rejects(
      runOnDriver(h, line, { timeout: 250 }),
      /2 of 3 is gone, and every other with it: 1 done/,
    );
    assert.equal(clicks().length, 1);
    const any = await orders((presses) => presses > 0);
    await runOnDriver(any.h, line.replace('every', 'any'), { timeout: 250 });
    assert.equal(any.clicks().length, 1);
  }
});
