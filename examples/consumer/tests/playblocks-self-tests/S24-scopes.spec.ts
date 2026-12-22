// Scoped data in a real parallel run: a plain save goes to the test and one to a step ends with it, a flow
// with a key keeps its own, run values are read-only, and workers and tests never share what they saved.
import { expect } from '@playwright/test';
import { data as dataHandle, flow, resolve, step, test } from 'playblocks';

const addItem = flow('add item', { inputs: { name: { kind: 'text' } }, box: true }, async ({ name }) => {
  dataHandle.set('scratch', name);
  return String(name).toUpperCase();
});

test('nested step visibility', async ({ data }) => {
  data.set('a', 1);
  await step('outer', async () => {
    data.set('b', 2);
    data.step.set('mine', 'outer');
    await step('inner', async () => {
      expect(data.get('a')).toBe(1);
      expect(data.get('mine')).toBe('outer');
      data.step.set('c', 3);
    });
    expect(data.has('c')).toBe(false);
  });
  expect(data.has('mine')).toBe(false);
  expect(data.get('b')).toBe(2);
});

test("a flow saves to the test, or under the key its run is given; its inputs are its own", async ({ data }) => {
  expect(await addItem({ name: 'pen' }, { as: 'item' })).toBe('PEN');
  expect(data.has('scratch')).toBe(false);
  expect(data.get('item.scratch')).toBe('pen');
  expect(await addItem({ name: 'ink' })).toBe('INK');
  expect(data.get('scratch')).toBe('ink');
  expect(data.has('name')).toBe(false);
});

test('run values are readable and read-only', async ({ data }) => {
  expect(data.get('runEnv')).toBe('qa');
  expect(data.get('runUser.name')).toBe('Ava');
  expect(() => data.run.set('runEnv', 'prod')).toThrow(/read-only/);
});

test('templates read scopes and the running config', async ({ data }) => {
  data.set('order', { id: 'A1' });
  expect(resolve('{{runUser.name}} ordered {{order.id}}')).toBe('Ava ordered A1');
  expect(resolve('{{config:use.headless}}')).toBe(true);
});

for (let i = 0; i < 4; i++) {
  test(`worker and test isolation ${i}`, async ({ data }, info) => {
    if (!data.worker.has('w')) data.worker.set('w', info.workerIndex);
    expect(data.get('w')).toBe(info.workerIndex);
    expect(data.has('leak')).toBe(false);
    data.set('leak', i);
    await new Promise((r) => setTimeout(r, 50));
  });
}
