// The one rule for what is done on several things in turn: who is waited for, who is given up and when, and
// what stops the line.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { PbError } from '../registry/index.ts';
import type { SNode } from '../snapshot/index.ts';
import type { StepAction } from './grammar.ts';
import { type LexPlace, lexPhrase } from './lexrun.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { inTurn, Turns } from './turns.ts';

type There = { node: SNode };
const node = (name: string): SNode => ({ ref: name, name, text: name }) as SNode;

/**
 * A page whose things stand in the look a turn is in as `how` tells: by letter there, `.` gone, `h` hidden; the
 * last goes on. `press` sets what the looks after it see, and `wait` how long one is waited for.
 */
function page(names: string, wait = 20_000) {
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
    async stands(n) {
      const is = how(n, look);
      return is === 'hidden' ? 'hidden' : is ? { node: node(n) } : 'gone';
    },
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
      return `${typeof at === 'string' ? at : at.node.name} ${looks}`;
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
  assert.match(await p.at('B'), /^gone/);
  assert.ok(Date.now() - from >= 400, 'the whole time');
  p.press((n) => n === 'A', 20_000);
  assert.equal(await p.at('C'), 'gone 1');
  assert.equal(await p.at('D'), 'gone 1');
  // Back all the same, it has its turn.
  p.press(() => true);
  assert.equal(await p.at('D'), 'D 1');
});

test('after one that did not come back, the next is given up once those beside it stand, and not before', async () => {
  const p = page('ABCDEF');
  p.press((n) => n !== 'B', 200);
  await p.at('B');
  // The whole list goes for a moment: D is waited for.
  p.press((n, look) => n !== 'B' && look > 2, 20_000);
  assert.equal(await p.at('D'), 'D 4');
  // It comes back one by one, each a while after the one before: E is waited for.
  p.press((n, look) => n !== 'B' && 'ABCDEF'.indexOf(n) < 2 + look / 3);
  assert.equal(await p.at('E'), 'E 8');
  // D is gone by itself: three looks say so.
  p.press((n) => n !== 'B' && n !== 'D');
  assert.equal(await p.at('D'), 'gone 3');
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
      assert.equal(await buttons.at('Y'), goes ? 'gone 3' : 'Y 6');
    });
  }
});

test('a line leaves out one that is gone, and stops at one out of sight or not told from those there', async () => {
  const turn = async (how: (n: string) => boolean | 'hidden', now?: string) => {
    const p = page('ABA', 0);
    p.press(how);
    const found = [node('A'), node('B'), node('A')];
    const goes = { what: 'repeat: item', level: 'warn', found } as const;
    return inTurn(
      p.turns,
      1,
      now === undefined ? goes : { ...goes, now: async () => [...now].map(node) },
    ).then(
      (x) => (x ? x.node.name : 'left out'),
      (e) => (e as Error).message,
    );
  };
  assert.equal(await turn(() => true, 'ABA'), 'B');
  assert.equal(await turn((n) => n !== 'B', 'A'), 'left out');
  // Another came, and the others are told: it is not this one.
  assert.equal(await turn((n) => n !== 'B', 'AX'), 'left out');
  // One called as it was is none of the others.
  assert.match(await turn((n) => n !== 'B', 'AB'), /cannot be told apart/);
  // None is told: the page drew them all again, and nothing says which they are.
  assert.equal(
    await turn(() => false, 'XYZ'),
    'repeat: item 2 of 3 cannot be told apart since the page changed',
  );
  assert.equal(await turn(() => false, ''), 'left out');
  assert.equal(await turn(() => false), 'left out');
  assert.equal(await turn((n) => n !== 'B' || 'hidden', 'A'), 'repeat: item 2 of 3 is out of sight');
});

test('a phrase that acts waits for the thing it looks in, which the page took away as it began', async () => {
  const click = (away: number, timeout: number) => {
    let looks = 0;
    const did: string[] = [];
    const place = {
      ev: {
        async targets() {
          if (looks++ < away) throw new PbError('E_STALE_REF', 'it was removed');
          return { items: [{ node: { node: node('Pick') } }] };
        },
      },
      kit: { timeout, gave: () => undefined },
      on: async (_: StepAction, n: There) => did.push(n.node.name),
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
});

test('in an app whose list goes for a moment at each press, each has its turn', async () => {
  const file = join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json');
  for (const line of [
    'for every Row, click the "Open" Button in it',
    'in every Row, click the "Open" Button',
    'click every "Open" Button',
  ]) {
    const app = RecordedUiaBackend.fromFile(file);
    const tree = app.tree.bind(app);
    const clicks = () => app.calls.filter((c) => c.fn === 'click');
    let [seen, away] = [0, 0];
    app.tree = async () => {
      const now = await tree();
      if (clicks().length > seen) [seen, away] = [clicks().length, 3];
      const listed = (n: typeof now): boolean => /^(Row \d|Open)$/.test(n.name ?? '');
      const rid = (n: typeof now): typeof now => ({
        ...n,
        children: (n.children ?? []).filter((x) => !listed(x)).map(rid),
      });
      return away-- > 0 ? rid(now) : now;
    };
    const h = driverHost(await new WindowsDriver(app, { app: 'orders.exe' }).attach());
    await runOnDriver(h, line, { timeout: 20_000 });
    assert.deepEqual(
      clicks().map((c) => c.args.slice(0, 2).join()),
      ['270,372', '270,402', '270,432'],
      line,
    );
  }
});
