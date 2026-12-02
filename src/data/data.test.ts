import assert from 'node:assert/strict';
import { test } from 'node:test';
import { component, data, parsePath, RUN_DATA_ENV, resetScopes, Scope, step, withScope } from './index.ts';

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

test('components run in their own scope and return values', async () => {
  const add = component('add', async (x: number) => {
    data.set('tmp', x);
    return x + (data.get<number>('base') ?? 0);
  });
  await withScope('test', 't', async () => {
    data.set('base', 5);
    assert.equal(await add(2), 7);
    assert.equal(data.has('tmp'), false);
    assert.equal(add.componentName, 'add');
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
