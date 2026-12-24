// How a phrase that acts goes through `them`: who is waited for, who is left out, and what stops it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PbError } from '../registry/index.ts';
import type { StepAction } from './grammar.ts';
import { eachOfThem, type Stands } from './them.ts';

const CLICK = { word: 'click', target: { it: true } } as StepAction;

/**
 * Go through some things, each told by how it stands in each look (the last goes on): `.` gone, `h` hidden, `#` with
 * something over it, `2` gone where two may be it; which were acted on, and in which look.
 */
async function through(them: Record<string, string>, timeout = 1000, did: string[] = []) {
  let look = -1;
  const on = await eachOfThem(
    CLICK,
    Object.keys(them),
    {
      timeout,
      async look() {
        look++;
      },
      async stands(name): Promise<Stands<string>> {
        const how = them[name]!;
        const now = how[Math.min(look, how.length - 1)];
        if (now === '.' || now === '2') return 'gone';
        if (now === 'h') return 'hidden';
        return now === '#'
          ? { at: name, key: name, covered: new PbError('E_TIMEOUT', `${name} is covered`) }
          : { at: name, key: now };
      },
      mayBe: async (name) => (them[name]![Math.min(look, them[name]!.length - 1)] === '2' ? 2 : 0),
    },
    async (name) => did.push(name),
  );
  return { on: on.join(' '), did: did.join(' '), looks: look + 1 };
}

test('each that is there is acted on in turn, one named twice once, and one that has left is left out', async () => {
  assert.deepEqual(await through({ A: 'a', B: 'b', C: 'c' }), { on: 'A B C', did: 'A B C', looks: 3 });
  assert.deepEqual(await through({ A: 'a', B: 'a', C: 'c' }), { on: 'A C', did: 'A C', looks: 2 });
  // With one there, those that are gone are not waited for, but looked for a few times more.
  assert.deepEqual(await through({ A: '.', B: 'b', C: '.' }), { on: 'B', did: 'B', looks: 3 });
});

test('one that is out of sight is waited for, and so are all while none is there', async () => {
  assert.deepEqual(await through({ A: 'hha', B: 'b' }), { on: 'A B', did: 'A B', looks: 4 });
  assert.deepEqual(await through({ A: '..a', B: '..b' }), { on: 'A B', did: 'A B', looks: 4 });
  await assert.rejects(through({ A: 'h', B: 'b', C: 'h' }, 250), /click: 2 of them are out of sight/);
  await assert.rejects(through({ A: '.', B: '.' }, 250), /click: it was removed/);
  // Drawn again while they were looked at one by one: the first were not there yet, the last was.
  assert.deepEqual(await through({ A: '.a', B: '.b', C: 'c' }), { on: 'A B C', did: 'A B C', looks: 4 });
  assert.deepEqual(await through({ A: '..a', B: '..b', C: '.c' }), { on: 'A B C', did: 'A B C', looks: 5 });
  // Drawn one after the other, slower than they are looked at.
  assert.deepEqual(await through({ A: 'a', B: '..b', C: '....c' }), { on: 'A B C', did: 'A B C', looks: 7 });
});

test('one that goes by its turn is waited for; once one did not come back, the next that is gone is not', async () => {
  // Drawn again after the first was acted on.
  assert.deepEqual(await through({ A: 'a', B: 'b..b' }), { on: 'A B', did: 'A B', looks: 4 });
  const from = Date.now();
  assert.equal((await through({ A: 'a', B: 'b.', C: 'c.', D: 'd.', E: 'e' }, 400)).did, 'A E');
  assert.ok(Date.now() - from < 1000, 'the time is given once, not for each');
  await assert.rejects(through({ A: 'a', B: 'bh' }, 250), /1 of them is out of sight/);
  // Where none of the others is there either, the page may be drawing them all: they are waited for.
  const drawn = { A: 'aaaaa..a', B: 'b.', C: 'cccccc.c', D: 'dddddd..d' };
  assert.equal((await through(drawn, 350)).did, 'A C D');
  const all = Date.now();
  assert.equal((await through({ A: 'a.', B: 'b.', C: 'c.', D: 'd.' }, 400)).did, 'A');
  assert.ok(Date.now() - all < 1000, 'where all are gone for good, too');
});

test('one under a cover, or not told from others like it, is waited for, and stops it before any is acted on', async () => {
  const did: string[] = [];
  assert.deepEqual(await through({ A: 'a', B: '##b' }), { on: 'A B', did: 'A B', looks: 4 });
  assert.deepEqual(await through({ A: 'a', B: '22b' }), { on: 'A B', did: 'A B', looks: 4 });
  await assert.rejects(through({ A: 'a', B: '#' }, 250, did), /B is covered/);
  await assert.rejects(through({ A: 'a', B: '2' }, 250, did), /it could be any of 2 elements/);
  assert.deepEqual(did, []);
  // By its turn too.
  assert.equal((await through({ A: 'a', B: 'b##b' })).did, 'A B');
  await assert.rejects(through({ A: 'a', B: 'b#' }, 250, did), /B is covered/);
  await assert.rejects(through({ A: 'a', B: 'b2' }, 250, did), /it could be any of 2 elements/);
  assert.deepEqual(did, ['A', 'A']);
});
