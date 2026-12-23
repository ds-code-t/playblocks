import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  currentScope,
  data,
  flow,
  parsePath,
  RUN_DATA_ENV,
  resetScopes,
  runNames,
  runOf,
  Scope,
  step,
  withScope,
} from './index.ts';

test('paths', () => {
  assert.deepEqual(parsePath('customer.address.city'), ['customer', 'address', 'city']);
  assert.deepEqual(parsePath('orders[0].id'), ['orders', 0, 'id']);
  assert.deepEqual(parsePath('orders[-1].id'), ['orders', -1, 'id']);
  assert.deepEqual(parsePath('m["a b"]'), ['m', 'a b']);
  assert.deepEqual(parsePath('`v1.2`.id[0]'), ['v1.2', 'id', 0]);
  assert.deepEqual(parsePath('a`b.c'), ['a`b', 'c']);
  assert.throws(() => parsePath('a..b'), /bad path/);
});

test('innermost-first lookup with paths', () => {
  const run = new Scope('run', 'run', undefined, { env: 'qa', user: { name: 'run' } });
  const t = run.child('test', 't');
  t.set('user', { name: 'Ava', orders: [{ id: 1 }, { id: 2 }] });
  assert.equal(t.get('user.name'), 'Ava');
  assert.equal(t.get('user.orders[-1].id'), 2);
  assert.equal(t.get('env'), 'qa');
  assert.equal(run.get('user.name'), 'run');
  assert.equal(t.has('user.orders[5]'), false);
  assert.deepEqual(Object.keys(t.all()).sort(), ['env', 'user']);
});

test('a step sees what is saved around it; its own values end with it, and a plain save goes to the test', async () => {
  await withScope('test', 't', async () => {
    data.set('a', 1);
    await step('outer', async () => {
      data.set('b', 2);
      data.step.set('mine', 'outer');
      await step('inner', async () => {
        assert.equal(data.get('a'), 1);
        assert.equal(data.get('b'), 2);
        assert.equal(data.get('mine'), 'outer');
        data.step.set('a', 10); // hides the test's for this step alone
        assert.equal(data.get('a'), 10);
      });
      assert.equal(data.get('a'), 1);
    });
    assert.equal(data.get('b'), 2);
    assert.equal(data.has('mine'), false);
  });
});

test('a flow is given its inputs by name, reads what the test saved, and saves where its caller does', async () => {
  const add = flow(
    'add',
    { inputs: { x: { kind: 'number' }, by: { kind: 'number', default: 1 } } },
    async ({ x, by }) => {
      data.set('tmp', x);
      // A group of its caller's is not in reach; what the test saved is.
      assert.equal(data.has('near'), false);
      assert.equal(data.get('x'), x);
      return (x as number) + (by as number) + data.require<number>('base');
    },
  );
  await withScope('test', 't', async () => {
    data.set('base', 5);
    await step('a group', async () => {
      data.step.set('near', 'here');
      assert.equal(await add({ x: 2 }), 8);
      assert.equal(await add({ x: 2, by: 10 }), 17);
      assert.equal(await add({ x: 2, by: undefined }), 8, 'an input given nothing takes its default');
    });
    assert.deepEqual(currentScope().map.all('tmp'), [2, 2, 2], 'each run adds to the name in the test');
    assert.equal(data.has('x'), false, 'an input ends with its run');
    assert.equal(add.flowName, 'add');
    await assert.rejects(() => add(3 as never), /map of named values/);
  });
});

test("a flow as the body of a plain step takes Playwright's own object for that step for no values", async () => {
  // As Playwright's is: a class, whose test and steps point back at one another.
  class PlainStep {
    around: unknown = this;
    skip = () => undefined;
    async attach() {}
  }
  const inputs = {
    who: { kind: 'text', default: 'Ada' },
    attach: { kind: 'text', default: '' },
    skip: { kind: 'data', default: false },
  };
  const greet = flow('greet', async ({ who, attach, skip }) => [who, attach, skip], { inputs });
  assert.deepEqual(await greet(new PlainStep()), ['Ada', '', false]);
  // A map with such names in it is a map.
  assert.deepEqual(await greet({ who: 'Bob', attach: 'a.pdf', skip: true }), ['Bob', 'a.pdf', true]);
});

test('inside a flow, the test is the one it runs in: a save to the test reaches it, past a key and isolation', async () => {
  const note = flow('note', async () => currentScope().find('test')!.set('noted', 'yes'));
  for (const call of [{}, { as: 'kept' }, { isolated: true }, { context: true }])
    await withScope('test', 't', async () => {
      await note({}, call);
      assert.equal(data.get('noted'), 'yes', JSON.stringify(call));
    });
});

test('require gives candidates', () => {
  withScope('test', 't', () => {
    data.set('known', 1);
    assert.throws(
      () => data.require('unknown'),
      (e: { code: string; candidates: string[] }) => {
        assert.equal(e.code, 'E_NOT_FOUND');
        assert.ok(e.candidates.includes('known'));
        return true;
      },
    );
  });
});

test('run values: writable in the main process, read-only in workers', () => {
  const saved = { idx: process.env.TEST_WORKER_INDEX, raw: process.env[RUN_DATA_ENV] };
  try {
    delete process.env.TEST_WORKER_INDEX;
    delete process.env[RUN_DATA_ENV];
    resetScopes();
    data.run.set('baseUser', 'ava');
    assert.equal(JSON.parse(process.env[RUN_DATA_ENV]!).baseUser, 'ava');
    process.env.TEST_WORKER_INDEX = '0';
    resetScopes();
    assert.equal(data.run.get('baseUser'), 'ava');
    assert.throws(() => data.run.set('baseUser', 'bo'), /read-only/);
    data.worker.set('w', 1);
    assert.equal(data.get('w'), 1);
  } finally {
    if (saved.idx === undefined) delete process.env.TEST_WORKER_INDEX;
    else process.env.TEST_WORKER_INDEX = saved.idx;
    if (saved.raw === undefined) delete process.env[RUN_DATA_ENV];
    else process.env[RUN_DATA_ENV] = saved.raw;
    resetScopes();
  }
});

test('block timings: a named step keeps when it started and ended; took and since are worked out when read', async () => {
  await withScope('test', 'timings', async () => {
    await step(
      'Login',
      async () => {
        const running = runOf('Login')!;
        assert.equal(running.$status, 'running');
        assert.equal(running.$endedAt, null);
        assert.equal(running.$since, null);
        await new Promise((r) => setTimeout(r, 30));
        assert.ok((running.$took as number) >= 25, 'took grows while it runs');
      },
      { name: 'Login' },
    );
    const done = runOf('Login')!;
    assert.equal(done.$runs, 1);
    assert.ok(typeof done.$startedAt === 'number' && typeof done.$endedAt === 'number');
    const took = done.$took as number;
    assert.ok(took >= 25);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(done.$took, took, 'fixed once it ended');
    assert.ok((done.$since as number) >= 15, 'since it ended, worked out now');
    const { resolve } = await import('../template/index.ts');
    assert.equal(typeof resolve('{{Login.$took}}'), 'number', 'readable by any block');
    assert.equal(typeof resolve('{{Login.$since}}'), 'number');
    await step('Login', async () => {}, { name: 'Login' });
    assert.equal(runOf('Login')!.$runs, 2);
  });
});

test("a named step's values belong to the test that ran it and end with it", async () => {
  // Principle 15: every test starts clean. A later test on the same worker never reads an earlier
  // test's values.
  const { resolve } = await import('../template/index.ts');
  const order = (id: string) => step('order', async () => data.set('id', id), { name: 'pbPlaceOrder' });
  resetScopes();
  try {
    // Run outside any test (a worker-level hook): every test on the worker can read it.
    await step('hook', async () => data.set('ready', true), { name: 'pbWorkerHook' });
    await withScope('test', 'the first test', async () => {
      await order('A-1001');
      assert.equal(resolve('{{pbPlaceOrder.id}}'), 'A-1001', 'readable in the test that ran it');
      await withScope('step', 'a step inside it', async () => {
        assert.equal(runOf('pbPlaceOrder')!.id, 'A-1001', 'and from the steps nested in that test');
      });
      assert.equal(runOf('pbWorkerHook')!.ready, true);
      assert.deepEqual(runNames().sort(), ['pbPlaceOrder', 'pbWorkerHook']);
    });
    await withScope('test', 'a later test on the same worker', async () => {
      assert.equal(runOf('pbPlaceOrder'), undefined, 'a later test does not see it');
      assert.equal(currentScope().has('pbPlaceOrder.id'), false);
      assert.equal(runOf('pbWorkerHook')!.ready, true, 'what ran outside any test stays readable');
      await order('B-2002');
      assert.equal(resolve('{{pbPlaceOrder.id}}'), 'B-2002', 'the same name is its own in its own test');
    });
    assert.equal(runOf('pbPlaceOrder'), undefined, 'and it is not left on the worker');
  } finally {
    resetScopes();
  }
});

test('a flow input that still holds unfilled templates fills them when read in the flow', async () => {
  const { resolve } = await import('../template/index.ts');
  await withScope('test', 'holes', async () => {
    const inputs = { line: { kind: 'text' } };
    const greet = flow('Greet', { inputs }, async () => {
      data.step.set('who', 'Ada'); // filled in the flow
      return resolve('{{line}}');
    });
    const out = await greet({ line: 'Hi {{who}}' });
    assert.equal(out, 'Hi Ada');
    const plain = flow('Plain', { inputs }, async () => resolve('{{line}}'));
    // What nothing fills stays as it is written.
    assert.equal(await plain({ line: 'Hi {{who}}' }), 'Hi {{who}}');
  });
});
