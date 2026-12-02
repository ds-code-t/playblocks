import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

test('scoped data in a real parallel Playwright run', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({ globalSetup: './setup.ts', workers: 2, fullyParallel: true });
`,
    'setup.ts': `import { runData } from 'playblocks';
export default async () => { runData.set('env', 'qa'); runData.set('user', { name: 'Ava' }); };
`,
    'scopes.spec.ts': `import { test, expect, step, component, data, resolve } from 'playblocks';

const addItem = component('add item', async (name: string) => {
  data.set('scratch', name);
  return name.toUpperCase();
}, { box: true });

test('nested step visibility', async ({ data }) => {
  data.set('a', 1);
  await step('outer', async () => {
    data.set('b', 2);
    await step('inner', async () => {
      expect(data.get('a')).toBe(1);
      expect(data.get('b')).toBe(2);
      data.set('c', 3);
    });
    expect(data.has('c')).toBe(false);
  });
  expect(data.has('b')).toBe(false);
});

test('components keep their values inside', async ({ data }) => {
  expect(await addItem('pen')).toBe('PEN');
  expect(data.has('scratch')).toBe(false);
});

test('run values are readable and read-only', async ({ data }) => {
  expect(data.get('env')).toBe('qa');
  expect(data.get('user.name')).toBe('Ava');
  expect(() => data.run.set('env', 'prod')).toThrow(/read-only/);
});

test('templates read scopes and the running config', async ({ data }) => {
  data.set('order', { id: 'A1' });
  expect(resolve('{{user.name}} ordered {{order.id}}')).toBe('Ava ordered A1');
  expect(resolve('{{config:use.headless}}')).toBe(true);
});

for (let i = 0; i < 4; i++) {
  test('worker and test isolation ' + i, async ({ data }, info) => {
    if (!data.worker.values.has('w')) data.worker.set('w', info.workerIndex);
    expect(data.get('w')).toBe(info.workerIndex);
    expect(data.has('leak')).toBe(false);
    data.set('leak', i);
    await new Promise((r) => setTimeout(r, 50));
  });
}
`,
  });
  const s = await runTests(dir, {});
  assert.equal(s.passed, 8);
});
