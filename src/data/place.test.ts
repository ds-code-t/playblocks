// Where a save goes: one test for each place a line can name, for a plain save in each kind of block, and
// for what `set`, `insert` and `forget` work on.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  changeValue,
  currentScope,
  data,
  gather,
  getWorkerScope,
  mapNamed,
  onSave,
  resetScopes,
  RUN_DATA_ENV,
  runMap,
  runNames,
  runOf,
  saveToRun,
  savePlain,
  saveValue,
  Scope,
  step,
  withScope,
} from './index.ts';

const inTest = (fn: () => unknown) => withScope('test', 'a test', async () => fn());

/** The run's map in a folder of the test's own. */
function ownRun(t: { after(fn: () => void): void }): void {
  const before = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = join(tempDir(t, 'pb-place-'), 'results');
  t.after(() => {
    if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = before;
  });
}

test('a plain save goes past the groups around it to the test, or stays in the nearest group with a name', async () => {
  await inTest(async () => {
    await step('a group', async () => {
      await step('a group in it', async () => data.set('id', 'A-1'));
      assert.equal(data.get('id'), 'A-1');
    });
    assert.equal(data.get('id'), 'A-1');
    await step(
      'a named group',
      async () => {
        await step('a group in it', async () => data.set('id', 'B-2'));
        assert.equal(data.get('id'), 'B-2', 'read in the group, it is its own');
      },
      { name: 'order' },
    );
    assert.equal(data.get('id'), 'A-1', 'the test keeps its own');
    assert.equal(data.get('order.id'), 'B-2');
  });
});

test('a map with a key is in the root it runs in, so two runs of one step never mix what is in them', async () => {
  const checkout = (name: string, id: string) =>
    step('checkout', () => step('pay', async () => data.set('id', id), { name: 'pay' }), { name });
  await inTest(async () => {
    await checkout('first', 'P-1');
    await checkout('second', 'P-2');
    assert.equal(data.get('first.pay.id'), 'P-1');
    assert.equal(data.get('second.pay.id'), 'P-2');
    assert.equal(data.has('pay'), false);
    // A question about a run is asked by its name, wherever in the test it ran.
    assert.equal(runOf('pay')!.$status, 'passed');
    assert.deepEqual(runNames(), ['first', 'second', 'pay']);
  });
});

test('a place that is named: the step, the test, the run, and the map of a step', async (t) => {
  ownRun(t);
  await inTest(async () => {
    await step('order', async () => data.set('id', 'A'), { name: 'order' });
    await step(
      'a named group',
      async () => {
        data.step.set('mine', 1);
        currentScope().find('test')!.set('ours', 2);
        saveToRun('all', 3);
        savePlain(currentScope(), 'order.id', 'B');
        assert.equal(data.get('mine'), 1);
      },
      { name: 'group' },
    );
    assert.equal(data.get('ours'), 2);
    assert.equal(data.get('all'), 3);
    assert.equal(data.get('order.id'), 'B', 'saved under the address it is read by');
    assert.equal(data.get('order.id[0]'), 'A', 'as an entry of its own');
    assert.equal(data.has('group.order'), false);
  });
  assert.equal(data.get('all'), 3);
});

test('a path into a saved object changes that part where the object is; one nothing has is made', async () => {
  await inTest(async () => {
    data.set('order', { status: 'new', lines: [1] });
    await step('a named group', async () => data.set('order.status', 'paid'), { name: 'group' });
    assert.deepEqual(data.get('order'), { status: 'paid', lines: [1] });
    data.set('person.name', 'Ada');
    assert.deepEqual(data.get('person'), { name: 'Ada' });
  });
});

test('set, insert and forget work on the value a read finds, where it is', async (t) => {
  ownRun(t);
  await inTest(async () => {
    data.set('count', 1);
    data.set('list', { items: ['a'] });
    saveToRun('shared', 's1');
    await step(
      'a named group',
      async () => {
        const here = currentScope();
        changeValue(here, 'count', 9, { how: 'overwrite' });
        changeValue(here, 'list.items', 'b', { how: 'insert' });
        changeValue(here, 'shared', 's2', { how: 'overwrite' });
        changeValue(here, 'fresh', 'made', { how: 'overwrite' });
      },
      { name: 'group' },
    );
    assert.equal(data.get('count'), 9);
    assert.deepEqual(currentScope().map.all('count'), [9], 'its history goes');
    assert.deepEqual(data.get('list.items'), ['a', 'b']);
    assert.deepEqual(runMap().all('shared'), ['s2'], 'a value of the run is changed for the run');
    assert.equal(data.get('group.fresh'), 'made', 'one that nothing has is made as a plain save makes it');
    await step('a group', async () => {
      assert.equal(data.forget('count'), true);
      assert.equal(data.forget('group.fresh'), true);
      assert.equal(data.forget('shared'), true);
      assert.equal(data.forget('nothing'), false);
    });
    for (const gone of ['count', 'group.fresh', 'shared']) assert.equal(data.has(gone), false, gone);
    assert.equal(data.get('group.$status'), 'passed');
  });
});

test('a name that is given stands over what is saved under it, for set, insert and forget as for a read', async () => {
  const how = { overwrite: { how: 'overwrite' }, insert: { how: 'insert' } } as const;
  await inTest(async () => {
    /** What is read after a change of a name given in a step, and what the test has under it then. */
    const after = async (given: unknown, change: (here: Scope) => void, read = 'x') => {
      data.forget('x');
      data.set('x', { p: 'a' });
      let now: unknown;
      const told: string[] = [];
      onSave((e) => void told.push(e.key));
      await step(
        'a step',
        async () => {
          change(currentScope());
          now = data.get(read);
        },
        { defines: { x: given } },
      );
      return [now, data.get('x'), told];
    };
    const ours = { p: 'a' };
    assert.deepEqual(await after('G', (s) => changeValue(s, 'x', 'S', how.overwrite)), ['S', ours, ['x']]);
    assert.deepEqual(await after('G', (s) => changeValue(s, 'x', 'S', how.insert), 'x[0]'), [
      'G',
      ours,
      ['x'],
    ]);
    const part = await after(
      () => ({ p: 'G' }),
      (s) => changeValue(s, 'x.p', 'S', how.overwrite),
    );
    assert.deepEqual(part, [{ p: 'S' }, ours, ['x.p']]);
    // A list it gives is one value, which an item goes into, and is nobody else's.
    const own = ['a', 'b'];
    const into = await after(
      () => own,
      (s) => changeValue(s, 'x', 'c', how.insert),
    );
    assert.deepEqual(
      [into[0], own],
      [
        ['a', 'b', 'c'],
        ['a', 'b'],
      ],
    );
    let forgot: boolean[] = [];
    const twice = await after('G', (s) => (forgot = [data.forget('x.p'), data.forget('x')]) && s);
    assert.deepEqual([twice[0], forgot], [ours, [false, true]], 'the name goes, and what is saved is read');
    // What is refused leaves the name as it was given.
    const cannot = (s: Scope) => {
      const rules = { mark: { rules: ['numbers' as const] } };
      assert.throws(() => changeValue(s, 'x', 'S', { ...how.overwrite, ...rules }), /numbers values only/);
    };
    assert.deepEqual(await after('G', cannot), ['G', ours, []]);
  });
});

test('one name is one thing: a step and a value never share it, and the refusal names both', async () => {
  await inTest(async () => {
    await step('place an order', async () => data.set('id', 1), { name: 'order' });
    assert.throws(() => data.set('order', 'O-1'), /"order" is the name of a step \(place an order\)/);
    await step('count', async () => data.set('total', 5));
    await assert.rejects(
      step('add up', async () => {}, { name: 'total' }),
      /"total" is a value saved in "count", so no step is given that name \(add up\)/,
    );
  });
});

test('a constant stays, whoever saves to it, and its error says so', async () => {
  await inTest(async () => {
    saveValue(currentScope(), 'env', 'prod', { mark: { constant: true } });
    await step('a group', async () => assert.throws(() => data.set('env', 'dev'), /constant/));
    assert.equal(data.get('env'), 'prod');
  });
});

test('a save says where it went: the address it is read by, and the map it is in', async () => {
  const told: string[] = [];
  onSave((e) => told.push(`${e.key} to ${e.map.kind}`));
  await inTest(async () => {
    data.set('a', 1);
    await step(
      'checkout',
      async () => {
        data.set('total', 5);
        data.set('sum.net', 4);
        data.step.set('b', 2);
      },
      { name: 'checkout' },
    );
    getWorkerScope().set('w', 3);
  });
  assert.deepEqual(told, [
    'a to test',
    'checkout.total to test',
    'checkout.sum.net to test',
    'checkout.b to test',
    'w to worker',
  ]);
});

test('the run: what it starts with is read-only once workers run, and anything else is saved to its map', (t) => {
  ownRun(t);
  const was = { idx: process.env.TEST_WORKER_INDEX, raw: process.env[RUN_DATA_ENV] };
  t.after(() => {
    for (const [k, v] of [
      ['TEST_WORKER_INDEX', was.idx],
      [RUN_DATA_ENV, was.raw],
    ] as const)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    resetScopes();
  });
  delete process.env.TEST_WORKER_INDEX;
  delete process.env[RUN_DATA_ENV];
  resetScopes();
  data.run.set('env', 'qa');
  process.env.TEST_WORKER_INDEX = '0';
  resetScopes();
  assert.throws(() => data.run.set('env', 'prod'), /read-only/);
  assert.throws(() => changeValue(currentScope(), 'env', 'prod'), /read-only/);
  data.run.set('token', 'T-1');
  assert.equal(data.run.get('token'), 'T-1');
  assert.equal(data.get('token'), 'T-1');
  assert.deepEqual(runMap().names(), ['token']);
});

test('what a step with an ID saves is read by the ID too, and goes where it would without one', async () => {
  await inTest(async () => {
    await step('make', async () => data.set('id', 'A-1'), { id: 's7f3k2' });
    assert.equal(data.get('id'), 'A-1');
    assert.equal(data.get('#s7f3k2.id'), 'A-1');
  });
});

test('what a step saved to the run and set again is in its map as it stands', async (t) => {
  ownRun(t);
  await inTest(async () => {
    const own = [mapNamed('let')];
    gather({ own }, () => {
      saveToRun('x', '5');
      changeValue(currentScope(), 'x', '6', { how: 'overwrite' });
      saveToRun('y', '1');
      saveToRun('y', '2');
      saveToRun('z', '1');
      data.forget('z');
    });
    assert.deepEqual([own[0]!.all('x'), own[0]!.all('y'), own[0]!.has('z')], [['6'], ['1', '2'], false]);
  });
});

test('a step that is skipped has nothing of what an older run of it gave', async () => {
  await inTest(async () => {
    const go = (skip: boolean) => step('pay', async () => data.set('id', 'P-1'), { name: 'pay', skip });
    await go(false);
    await go(true);
    assert.equal(data.get('pay.$status'), 'skipped');
    assert.equal(data.has('pay.$passed'), false);
    assert.equal(data.get('pay.$runs'), 1);
    assert.equal(data.get('pay.id'), 'P-1', 'what it saved then stays saved');
  });
});

test('a scope by itself keeps its own values and is read through', () => {
  const run = new Scope('run', 'run', undefined, { env: 'qa' });
  const own = new Scope('test', 't', run);
  own.set('env', 'dev');
  assert.equal(own.get('env'), 'dev');
  assert.equal(run.get('env'), 'qa');
});
