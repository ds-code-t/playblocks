// One mouse and one keyboard: who gives input has them till it is done, whoever comes meanwhile waits its turn, and
// what belongs together is not taken apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inLine, inOneGo, withHands } from './hands.ts';

const sleep = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/** A page, and what was given to it, each input with its two halves. */
function page() {
  const said: string[] = [];
  const on = {};
  const give = (name: string, button?: 'down' | 'up') =>
    withHands(
      on,
      async ({ waited }) => {
        said.push(`${name}<`);
        await sleep();
        said.push(`${name}>`);
        return waited;
      },
      button,
    );
  /** Whose inputs they were, one after the other, each whole. */
  const order = () => {
    for (let i = 0; i < said.length; i += 2) assert.equal(said[i]!.slice(0, -1), said[i + 1]!.slice(0, -1));
    return said.filter((_, i) => i % 2 === 0).map((x) => x.slice(0, -1));
  };
  return { on, give, order };
}

test('inputs at once are given one after the other, in the order they came, each told whether it waited', async () => {
  const { give, order } = page();
  assert.deepEqual(await Promise.all([give('a'), give('b'), give('c')]), [false, true, true]);
  assert.deepEqual(order(), ['a', 'b', 'c']);
  assert.equal(await give('d'), false, 'nobody has the hands once all are done');
  // Another page has a mouse of its own, and one that fails lets go.
  const other = page();
  const long = withHands(other.on, () => sleep(50));
  assert.equal(await give('e'), false);
  await long;
  await assert.rejects(
    withHands(other.on, () => Promise.reject(new Error('no'))),
    /no/,
  );
  assert.equal(await other.give('f'), false);
});

test('an input of several parts stands together from its first part on, and takes nothing before that', async () => {
  const { give, order } = page();
  const typed = (who: string) =>
    inOneGo(async () => {
      await give(`${who}1`);
      await sleep();
      // A part of a part, and one in it.
      await inOneGo(() => give(`${who}2`));
    });
  await Promise.all([typed('a'), typed('b'), give('c')]);
  assert.deepEqual(order(), ['a1', 'a2', 'b1', 'b2', 'c']);

  // What has not given any yet keeps nobody waiting: it may be the other that it waits for.
  let ready = false;
  await Promise.all([
    inOneGo(async () => {
      while (!ready) await sleep();
      await give('late');
    }),
    give('early').then(() => {
      ready = true;
    }),
  ]);
  assert.deepEqual(order().slice(-2), ['early', 'late']);
});

test('what is in one input at once takes turns too, and nothing waits for itself', async () => {
  const { on, give, order } = page();
  await Promise.all([inOneGo(() => Promise.all([give('a'), give('b')])), give('c')]);
  assert.deepEqual(order(), ['a', 'b', 'c']);
  assert.equal(await withHands(on, () => withHands(on, async ({ waited }) => waited)), false);
});

test('a line lets others in between two phrases, but where the next goes on from the one before', async () => {
  const { give, order } = page();
  const line = (who: string, goesOn: boolean[]) =>
    inLine(async (begins) => {
      for (const [i, yes] of goesOn.entries()) {
        begins(yes, !!goesOn[i + 1]);
        await give(`${who}${i + 1}`);
        await sleep(1);
      }
    });
  await Promise.all([line('a', [false, true, false]), line('b', [false, true])]);
  assert.deepEqual(order(), ['a1', 'a2', 'b1', 'b2', 'a3']);
  assert.equal(await give('c'), false, 'a line that is over has let go');
});

test('a line that holds the button down has the hands till it is up, or till the line is over', async () => {
  const { give, order } = page();
  /** A phrase of a line that begins on its own; one of two parts moves the mouse first. */
  const phrase = async (name: string, button?: 'down' | 'up') =>
    inOneGo(async () => {
      if (button) await give(`${name} to`);
      await give(name, button);
    });
  const drags = (...all: [name: string, button?: 'down' | 'up'][]) =>
    inLine(async (begins) => {
      for (const [name, button] of all) {
        begins(false, false);
        await phrase(name, button);
        await sleep(1);
      }
    });
  await Promise.all([drags(['press', 'down'], ['move'], ['release', 'up'], ['after']), give('x'), give('y')]);
  assert.deepEqual(order(), ['press to', 'press', 'move', 'release to', 'release', 'x', 'y', 'after']);

  // Pressed in a part of the line and let go in another, it is the line's all the while.
  const nested = page();
  const part = (name: string, button?: 'down' | 'up') =>
    inLine(async (begins) => {
      begins(false, false);
      await nested.give(name, button);
    });
  await Promise.all([
    inLine(async (begins) => {
      begins(false, false);
      await part('press', 'down');
      await sleep();
      await part('move');
      await part('release', 'up');
      await sleep(20);
      await part('after');
    }),
    nested.give('x'),
  ]);
  assert.deepEqual(nested.order(), ['press', 'move', 'release', 'x', 'after']);

  // One that never lets it up keeps nobody out once it is over, nor does what it left running.
  await drags(['press', 'down']);
  assert.equal(await give('z'), false);
  let left: Promise<unknown> | undefined;
  await inLine(async (begins) => {
    begins(false, true);
    left = sleep(20).then(() => give('stray'));
  });
  await left;
  assert.equal(await give('last'), false);
});

test('one that cannot begin gives the hands back, with the parts still to come', async () => {
  const { on, give, order } = page();
  let ready = false;
  let seen = 0;
  /** A part that needs the other to be done before it: it looks, and gives the hands back while that one waits. */
  const needy = async () => {
    for (;;) {
      const did = await withHands(on, async (hands) => {
        for (; !ready; await sleep()) {
          if (!hands.wanted()) continue;
          seen++;
          hands.none();
          return false;
        }
        return true;
      });
      if (did) return;
      await sleep();
    }
  };
  await Promise.all([
    inLine(async (begins) => {
      begins(false, true);
      await inOneGo(async () => {
        await needy();
        await give('a1');
        // With one part given, nobody gets in before the last.
        assert.equal(await withHands(on, async (hands) => hands.wanted()), false);
        await give('a2');
      });
      begins(true, false);
      await give('a3');
    }),
    sleep(20).then(async () => {
      await give('b');
      ready = true;
    }),
    sleep(30).then(() => give('c')),
  ]);
  assert.equal(seen, 1);
  assert.deepEqual(order()[0], 'b');
  assert.deepEqual(
    order().filter((x) => x !== 'c'),
    ['b', 'a1', 'a2', 'a3'],
  );
  assert.equal(await give('d'), false);
});
