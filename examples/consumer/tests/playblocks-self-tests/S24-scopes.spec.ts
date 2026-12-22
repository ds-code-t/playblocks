// Scoped data in a real parallel run: a plain save goes to the test and one to a step ends with it, flows
// keep theirs inside, run values are read-only, and workers and tests never share what they saved.
import { expect } from '@playwright/test';
import { data as dataHandle, flow, resolve, step, test } from 'playblocks';

const addItem = flow(
  'add item',
  async ({ name }) => {
    dataHandle.set('scratch', name);
    return String(name).toUpperCase();
  },
  { box: true },
);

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

test('flows keep their values inside', async ({ data }) => {
  expect(await addItem({ name: 'pen' })).toBe('PEN');
  expect(data.has('scratch')).toBe(false);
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
