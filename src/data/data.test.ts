import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  currentScope,
  data,
  flow,
  parsePath,
  RUN_DATA_ENV,
  resetScopes,
  Scope,
  step,
  withScope,
} from './index.ts';

test('paths', () => {
  assert.deepEqual(parsePath('customer.address.city'), ['customer', 'address', 'city']);
  assert.deepEqual(parsePath('orders[0].id'), ['orders', 0, 'id']);
  assert.deepEqual(parsePath('orders[-1].id'), ['orders', -1, 'id']);
  assert.deepEqual(parsePath('m["a b"]'), ['m', 'a b']);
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

test('child step sees parent values; parent does not see child values', async () => {
  await withScope('test', 't', async () => {
    data.set('a', 1);
    await step('outer', async () => {
      data.set('b', 2);
      await step('inner', async () => {
        assert.equal(data.get('a'), 1);
        assert.equal(data.get('b'), 2);
        data.set('c', 3);
        data.set('a', 10); // shadows only inside inner
        assert.equal(data.get('a'), 10);
      });
      assert.equal(data.has('c'), false);
      assert.equal(data.get('a'), 1);
    });
    assert.equal(data.has('b'), false);
  });
});

test('flows are sealed: defaults, an explicit map, and the caller only through parent', async () => {
  const add = flow(
    'add',
    async ({ x, step: by, parent }) => {
      data.set('tmp', x);
      // The caller's "base" does not leak in; it is reachable on purpose.
      assert.equal(data.has('base'), false);
      assert.equal(data.get('x'), x);
      return (x as number) + (by as number) + (parent.get('base') as number);
    },
    { defaults: { step: 1 } },
  );
  await withScope('test', 't', async () => {
    data.set('base', 5);
    assert.equal(await add({ x: 2 }), 8);
    assert.equal(await add({ x: 2, step: 10 }), 17);
    assert.equal(data.has('tmp'), false);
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
  const greet = flow('greet', async ({ who, parent, ...rest }) => [who, Object.keys(rest)], {
    defaults: { who: 'Ada' },
  });
  assert.deepEqual(await greet(new PlainStep()), ['Ada', []]);
  // A map with such names in it is a map.
  assert.deepEqual(await greet({ who: 'Bob', attach: 'a.pdf', skip: true }), ['Bob', ['attach', 'skip']]);
});

test('inside a sealed flow, the test is the one it runs in: a save to the test reaches it', async () => {
  const note = flow('note', async () => {
    // The caller's values stay sealed; the test is reached on purpose.
    assert.equal(data.has('base'), false);
    currentScope().find('test')!.set('noted', 'yes');
  });
  await withScope('test', 't', async () => {
    data.set('base', 5);
    await note();
    assert.equal(data.get('noted'), 'yes');
  });
  // Run as if nested, the flow's scope hangs from its caller, so the test is found the plain way.
  const nested = flow('nested', async () => currentScope().find('test')?.name);
  await withScope('test', 'u', async () => {
    assert.equal(await nested({}, undefined, { asIfNested: true }), 'u');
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
    assert.throws(() => data.run.set('x', 1), /read-only/);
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
  const { finishedStep } = await import('./layers.ts');
  await withScope('test', 'timings', async () => {
    await step(
      'Login',
      async () => {
        const running = finishedStep('Login')!;
        assert.equal(running.$status, 'running');
        assert.equal(running.$endedAt, null);
        assert.equal(running.$since, null);
        await new Promise((r) => setTimeout(r, 30));
        assert.ok((running.$took as number) >= 25, 'took grows while it runs');
      },
      { name: 'Login' },
    );
    const done = finishedStep('Login')!;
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
    assert.equal(finishedStep('Login')!.$runs, 2);
  });
});

test("a named step's values belong to the test that ran it and end with it", async () => {
  // Principle 15: every test starts clean. A later test on the same worker never reads an earlier
  // test's values.
  const { finishStep, finishedStep, finishedSteps, resetLayers } = await import('./layers.ts');
  const { resolve } = await import('../template/index.ts');
  resetLayers();
  try {
    // Run outside any test (a worker-level hook): every test on the worker can read it.
    finishStep('pbWorkerHook', { ready: true });
    await withScope('test', 'the first test', async () => {
      finishStep('pbPlaceOrder', { id: 'A-1001' });
      assert.equal(resolve('{{pbPlaceOrder.id}}'), 'A-1001', 'readable in the test that ran it');
      await withScope('step', 'a step inside it', async () => {
        assert.equal(finishedStep('pbPlaceOrder')!.id, 'A-1001', 'and from the steps nested in that test');
      });
      assert.equal(finishedStep('pbWorkerHook')!.ready, true);
      assert.deepEqual(finishedSteps().sort(), ['pbPlaceOrder', 'pbWorkerHook']);
    });
    await withScope('test', 'a later test on the same worker', async () => {
      assert.equal(finishedStep('pbPlaceOrder'), undefined, 'a later test does not see it');
      assert.equal(currentScope().has('pbPlaceOrder.id'), false);
      assert.equal(finishedStep('pbWorkerHook')!.ready, true, 'what ran outside any test stays readable');
      finishStep('pbPlaceOrder', { id: 'B-2002' });
      assert.equal(
        resolve('{{pbPlaceOrder.id}}'),
        'B-2002',
        'the same name is its own record in its own test',
      );
    });
    assert.equal(finishedStep('pbPlaceOrder'), undefined, 'and it is not left on the worker');
  } finally {
    resetLayers();
  }
});

test('a flow input that still holds unfilled templates fills them when read in the flow', async () => {
  const { resolve } = await import('../template/index.ts');
  await withScope('test', 'holes', async () => {
    const greet = flow('Greet', async () => {
      data.set('who', 'Ada'); // filled in the flow
      return resolve('{{line}}');
    });
    const out = await greet({ line: 'Hi {{who}}' }, undefined, { holes: ['{{who}}'] });
    assert.equal(out, 'Hi Ada');
    const plain = flow('Plain', async () => resolve('{{line}}'));
    // Braces that came in as data (no holes given) stay text.
    assert.equal(await plain({ line: 'Hi {{who}}' }), 'Hi {{who}}');
  });
});
