// The data model in a real run: the key catalog, lookup layers, history, named steps, the run
// step, and run records that keep every resolved value and save.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { test, pb, data, flow, resolve, step } from 'playblocks';

const signIn = flow('Sign in', { inputs: { name: { kind: 'text' } }, kind: 'service', tags: ['auth'] }, async ({ name }) => {
  await pb('enter "{{name}}" into the "Name" Textbox');
  data.set('signedIn', name);
});

test('catalog, layers, history, named steps, run step', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label><p id="o">Order O-77</p>');
  // The files layer: users.yaml in a sub-folder is the key "users".
  expect(resolve('{{users.admin.name}}')).toBe('Ada');
  expect(data.get('users.admin.role')).toBe('owner');
  // A loop saves several times: the latest is read, every entry is kept.
  for (const id of ['A1', 'B2', 'C3']) await pb('save "' + id + '" as "orderId"');
  expect(resolve('{{orderId}}')).toBe('C3');
  expect(resolve('{{$all(orderId)}}')).toEqual(['A1', 'B2', 'C3']);
  // A named step: what it saved is reachable by name once it finished.
  await pb('save the "Order O-77" Text as "id"', { name: 'createOrder' });
  expect(resolve('{{createOrder.id}}')).toBe('Order O-77');
  await step('make data', async () => {
    data.set('local', 1);
  }, { name: 'maker' });
  expect(resolve('{{maker.local}}')).toBe(1);
  // The run step runs a flow by name with a map of values, then comes back; its key reads what it saved.
  await pb('run "Sign in" passing "{{users.admin}}" as "session"');
  await pb('ensure the "Name" Textbox is "Ada"');
  expect(resolve('{{session.signedIn}}')).toBe('Ada');
  // Named selectors and categories from a selectors file.
  await pb('ensure the @ui.nameBox is visible');
  await pb('click the @ui.nameBox');
  await pb('set the @ui.nameBox to "Ada"');
  await pb('ensure the @ui.nameBox is "Ada"');
  await pb('ensure the "Name" Entry is "Ada"');
  // Pinned layers.
  expect(resolve('{{data:users.admin.name}}')).toBe('Ada');
  void signIn;
});
`;

test('the data model runs in a plain Playwright run and is recorded', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'data/users.yaml': 'admin:\n  name: Ada\n  role: owner\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'dm.spec.ts': SPEC,
  });
  defineIn(dir, 'named selector', 'ui.nameBox', { query: 'css=#n' });
  defineIn(dir, 'element type', 'Entry', { query: 'role=textbox' });
  const s = await runTests(dir, {}).catch((e) => {
    const rep = JSON.parse(readFileSync(join(dir, '.playblocks', 'last-run.json'), 'utf8'));
    console.log(JSON.stringify(rep.errors ?? rep, null, 1).slice(0, 2000));
    throw e;
  });
  assert.equal(s.failed, 0);
  const results = join(dir, 'playblocks-results');
  const launch = readdirSync(results).find((d) => !d.startsWith('.'))!;
  const rec = readdirSync(join(results, launch)).find((d) => d.startsWith('catalog'))!;
  const r = JSON.parse(readFileSync(join(results, launch, rec, 'record.json'), 'utf8'));
  const events = r.events as { type: string; [k: string]: unknown }[];
  const resolved = events.find((e) => e.type === 'resolve' && e.ref === 'users.admin.name');
  assert.deepEqual(resolved?.layers, ['data']);
  assert.ok(events.some((e) => e.type === 'save' && e.key === 'orderId' && e.value === 'B2'));
  assert.ok(
    events.some((e) => e.type === 'step' && e.kind === 'service' && (e.tags as string[])?.includes('auth')),
  );
});
