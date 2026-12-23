import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineValue, onDefinitionUse, undefineValue, withScope } from '../data/index.ts';
import { resolve, resolveAsync } from '../template/index.ts';
import './index.ts';
import { withWorkedOut } from './workedout.ts';

/** Do something in a test where these are the project's values, and no other. */
const having = (values: Record<string, unknown>, run: () => Promise<void>) =>
  withScope('test', 'worked out', async () => {
    for (const [name, v] of Object.entries(values)) defineValue(name, v);
    try {
      await run();
    } finally {
      for (const name of Object.keys(values)) undefineValue(name);
    }
  });
const read = (text: string) => withWorkedOut(text, async () => resolve(text));

test('a value that a plain function hands on from an async one is waited for where nothing else waits', async () => {
  let made = 0;
  await having({ order: () => Promise.resolve({ id: `O-${++made}` }) }, async () => {
    assert.equal(await read('{{order.id}} {{order.id}}'), 'O-1 O-1', 'one value for all that reads together');
    assert.equal(await read('{{order.id}}'), 'O-2');
  });
});

test('what was asked ahead is read once, in turn, and what nobody read is let go', async () => {
  let n = 0;
  const next = () => ++n;
  let told = 0;
  onDefinitionUse(({ name }) => {
    if (name === 'next') told++;
  });
  await having({ next, order: () => Promise.resolve('O') }, async () => {
    assert.equal(await read('{{next}}{{(next & order)}}'), '12O');
    assert.equal(await read('{{next}}'), 3);
    assert.equal(told, 3, 'each use is told once');
  });
  await having({ next, order: () => Promise.resolve('O') }, async () => {
    // Asked, and not read: a line that stops before it comes to it.
    await withWorkedOut('{{next}} {{order}}', async () => undefined);
    assert.equal(resolve('{{next}}'), 5);
  });
});

test('a place that is not come to is not asked, and what is wrong is told by what reads it', async () => {
  let asked = 0;
  const never = () => {
    asked++;
    throw new Error('it is asked');
  };
  await having({ never, order: () => Promise.reject(new Error('the service is down')) }, async () => {
    assert.equal(await read('{{(false ? never : "ok")}}'), 'ok');
    assert.equal(asked, 0);
    await withWorkedOut('{{never}}', async () => assert.throws(() => resolve('{{never}}'), /it is asked/));
    await assert.rejects(read('{{order}}'), /the service is down/);
  });
});

test('a value held for a phrase is not kept over by what waits for another in it', async () => {
  let made = 0;
  await having({ order: async () => ++made, other: async () => 'x' }, async () => {
    await withWorkedOut('{{order}}', async () => {
      assert.equal(await resolveAsync('{{order}} {{other}}'), '1 x');
    });
    assert.equal(await read('{{order}}'), 2);
  });
});
