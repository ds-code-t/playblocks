// One mouse and one keyboard: who gives input has them till it is done, whoever comes meanwhile waits its turn, and
// what belongs together is not taken apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asOne, inLine, inOneGo, inputsSoFar, lineHere, onTakenOver, withHands } from './hands.ts';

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
    inLine(async ({ begins }) => {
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
    inLine(async ({ begins }) => {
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
    inLine(async ({ begins }) => {
      begins(false, false);
      await nested.give(name, button);
    });
  await Promise.all([
    inLine(async ({ begins }) => {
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
  await inLine(async ({ begins }) => {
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
    inLine(async ({ begins }) => {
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

test('the line right around a press has the button, and hands it on where it ends with the button down', async () => {
  const { give, order } = page();
  const line = (...all: [name: string, button?: 'down' | 'up'][]) =>
    inLine(async ({ begins }) => {
      for (const [name, button] of all) {
        begins(false, false);
        await give(name, button);
        await sleep(2);
      }
    });
  // In one line around them both, the other has its turn once the button is up.
  await inLine(() => Promise.all([line(['press', 'down'], ['move'], ['release', 'up']), line(['x'])]));
  assert.deepEqual(order(), ['press', 'move', 'release', 'x']);

  // It ends with the button down: the line around it has it, and what waits in that one waits for no end of it.
  const nested = page();
  const part = (name: string, button?: 'down' | 'up') =>
    inLine(async ({ begins }) => {
      begins(false, false);
      await nested.give(name, button);
    });
  await Promise.all([
    inLine(async () => {
      const others = sleep(2).then(() => part('inside'));
      await part('press', 'down');
      await others;
      await part('release', 'up');
      await sleep(20);
      await part('after');
    }),
    sleep(1).then(() => nested.give('outside')),
  ]);
  assert.deepEqual(nested.order(), ['press', 'inside', 'release', 'outside', 'after']);

  // Where another in that line waits as the button comes up, those outside have their turn after that one.
  const more = page();
  const piece = (name: string, button?: 'down' | 'up') => inLine(() => more.give(name, button));
  await Promise.all([
    inLine(async () => {
      await piece('press', 'down');
      await sleep(2);
      await Promise.all([piece('release', 'up'), piece('inside')]);
      await sleep(20);
      await piece('after');
    }),
    sleep(1).then(() => more.give('outside')),
  ]);
  assert.deepEqual(more.order(), ['press', 'release', 'inside', 'outside', 'after']);
});

test('steps that go together hold the button as one, and those apart are in no line that began them', async () => {
  const { give, order } = page();
  let run: Promise<unknown> | undefined;
  await Promise.all([
    inLine(async ({ begins }) => {
      begins(false, true);
      run = asOne(
        async () => {
          await give('b1', 'down');
          await sleep(10);
          await give('b2', 'up');
        },
        { apart: true },
      );
      await give('a1');
      await sleep(10);
      begins(true, false);
      await give('a2');
    }),
    sleep(2).then(() => give('x')),
  ]);
  await run;
  assert.deepEqual(order(), ['b1', 'b2', 'a1', 'a2', 'x']);
});

test('a line whose next input is on another page lets go of the one before', async () => {
  const [one, two] = [page(), page()];
  const line = (first: typeof one, second: typeof one, name: string) =>
    inLine(async ({ begins }) => {
      begins(false, true);
      await first.give(name);
      await sleep();
      begins(true, false);
      await second.give(name);
    });
  const began = Date.now();
  await Promise.all([line(one, two, 'a'), line(two, one, 'b')]);
  assert.ok(Date.now() - began < 1000, 'at once, not after a while');
  assert.deepEqual(
    [one.order(), two.order()],
    [
      ['a', 'b'],
      ['b', 'a'],
    ],
  );
});

test('a line that lets go keeps nobody waiting till its next input', async () => {
  const { give, order } = page();
  await Promise.all([
    inLine(async ({ begins, letsGo }) => {
      await inLine(async (inner) => {
        begins(false, true);
        await give('a1');
        await sleep(20);
        inner.letsGo();
        await sleep(20);
        begins(true, false);
        await give('a2');
      });
      letsGo();
    }),
    sleep(2).then(() => give('b')),
  ]);
  assert.deepEqual(order(), ['a1', 'b', 'a2']);
});

test('a line that lets go while its own input waits its turn lets no two in at once', async () => {
  const { on, give, order } = page();
  await Promise.all([
    withHands(on, () => sleep(20)),
    inLine(async ({ begins, letsGo }) => {
      begins(false, true);
      const input = give('a');
      await sleep(2);
      letsGo();
      await input;
      await sleep(20);
    }),
    sleep(4).then(() => give('b')),
  ]);
  assert.deepEqual(order(), ['a', 'b']);
});

test('a phrase that goes on, and waits for what another line brings, lets that one in after a while', async () => {
  const { give, order } = page();
  let shown = false;
  await Promise.all([
    inLine(async ({ begins }) => {
      begins(false, true);
      await give('start');
      begins(true, true);
      while (!shown) await sleep();
      await give('go');
      begins(true, false);
      await give('on');
    }),
    give('show').then(() => {
      shown = true;
      return give('x');
    }),
  ]);
  assert.deepEqual(order(), ['start', 'show', 'x', 'go', 'on']);
});

test('a line is told what it had where another gave input since, noted as that one took over', async (t) => {
  const { on, give } = page();
  let focus = 'nothing';
  let freed = 0;
  onTakenOver(async () => {
    const had = focus;
    return { focus: async () => Boolean((focus = had)), free: () => void freed++ };
  });
  t.after(() => onTakenOver(async () => undefined));
  const left = () => withHands(on, async (hands) => hands.left());
  await Promise.all([
    inLine(async ({ begins }) => {
      begins(false, false);
      await withHands(on, async () => void (focus = 'a'));
      // Its page moves the focus on by itself.
      focus = 'a2';
      await sleep(20);
      begins(false, false);
      // A line in it gave nothing yet: it goes on from this one.
      const had = await inLine(() => left());
      await had!.focus();
      assert.equal(focus, 'a2');
      assert.equal(freed, 1);
      assert.equal(await left(), undefined, 'its own is the last now');
    }),
    sleep(2).then(() => inLine(() => withHands(on, async () => void (focus = 'b')))),
  ]);
  assert.equal(await inLine(left), undefined, 'one that gave nothing has left nothing');
  // What is noted for a line and the one around it stays till neither asks for it.
  await inLine(async () => {
    await inLine(async () => {
      await give('in both');
      await asOne(() => give('beside'), { apart: true });
    });
    assert.equal(freed, 1);
  });
  assert.equal(freed, 2);
  // One that gave nothing after all took nothing over, and a line that is over is told nothing.
  await inLine(async () => {
    await give('c');
    await asOne(() => withHands(on, async (hands) => hands.none()), { apart: true });
    assert.equal(await left(), undefined);
  });

  // On a desktop nothing tells what has the focus.
  onTakenOver(async () => undefined);
  await inLine(async () => {
    await withHands('desk', async () => {});
    await asOne(() => withHands('desk', async () => {}), { apart: true });
    assert.equal(await withHands('desk', async (hands) => hands.left()!.focus()), false);
  });
});

test('who has the hands on a page, and who gave the last input there, is told of each line', async () => {
  const { on, give } = page();
  const other = {};
  const since = inputsSoFar();
  await inLine(async () => {
    const line = lineHere()!;
    assert.deepEqual([line.hasHands(), line.gave() > since], [false, false]);
    await inLine(async () => {
      const inner = lineHere()!;
      assert.deepEqual([inner.isIn(line), line.isIn(inner)], [true, false]);
      const beside = asOne(() => sleep(1).then(() => lineHere()!.hasHands(on)), { apart: true });
      await inOneGo(async () => {
        await give('a');
        assert.deepEqual(
          [inner.hasHands(on), line.hasHands(on), line.hasHands(other), line.hasHands()],
          [true, true, false, true],
        );
        assert.equal(await beside, false);
      });
      assert.deepEqual([inner.hasHands(on), inner.gave(on) > since, inner.gave(other)], [false, true, 0]);
    });
    assert.equal(line.gave(on), inputsSoFar());
  });
  // Of two in a line that keeps them, the one that gives has them.
  await inLine(async ({ begins }) => {
    begins(false, true);
    const has = inLine(() =>
      withHands(on, async () => {
        await sleep(20);
        return lineHere()!.hasHands(on);
      }),
    );
    const other = inLine(() => sleep(10).then(() => lineHere()!.hasHands(on)));
    assert.deepEqual([await has, await other], [true, false]);
  });
  assert.equal(lineHere(), undefined);
});
