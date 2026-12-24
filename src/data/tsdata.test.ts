import assert from 'node:assert/strict';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { resetTree, treeNames, treeValue } from './index.ts';

test('TypeScript data files: the default export is the value, else the named exports', (t) => {
  const dir = tempDir(t, 'pb-tsdata-');
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  writeFileSync(
    join(dir, 'data', 'plans.ts'),
    "interface Plan { name: string; seats: number }\nconst plans: Plan[] = [{ name: 'Team', seats: 5 }];\nexport default plans;\n",
  );
  writeFileSync(
    join(dir, 'data', 'users', 'carol.ts'),
    "export const name: string = 'Carol';\nexport const role = 'admin';\n",
  );
  writeFileSync(join(dir, 'data', 'limits.yaml'), 'max: 3\n');
  resetTree();
  t.after(() => resetTree());
  assert.deepEqual(treeNames(dir), ['limits', 'plans', 'users']);
  assert.deepEqual(treeValue('plans', dir), [{ name: 'Team', seats: 5 }]);
  assert.deepEqual(treeValue('users', dir), { carol: { name: 'Carol', role: 'admin' } });
});

test('a data file, or one it imports, changed while a tool runs is read as it is now', (t) => {
  const dir = tempDir(t, 'pb-tsdata-');
  mkdirSync(join(dir, 'data'));
  mkdirSync(join(dir, 'help'));
  let at = 1_700_000_000;
  const write = (name: string, text: string) => {
    writeFileSync(join(dir, name), text);
    at += 10;
    utimesSync(join(dir, name), at, at);
  };
  write('tsconfig.json', '{ "compilerOptions": { "paths": { "@help/*": ["./help/*"] } } }');
  write('help/rate.ts', 'export const rate: number = 1;\n');
  write('data/prices.ts', "import { rate } from '@help/rate';\nexport default { rate, tax: 1 };\n");
  write('data/shops.js', 'module.exports = { count: 1 };\n');
  resetTree();
  t.after(() => resetTree());
  const first = treeValue('prices', dir);
  assert.deepEqual(first, { rate: 1, tax: 1 });
  assert.equal(treeValue('prices', dir), first);
  assert.deepEqual(treeValue('shops', dir), { count: 1 });
  write('data/prices.ts', "import { rate } from '@help/rate';\nexport default { rate, tax: 2 };\n");
  write('data/shops.js', 'module.exports = { count: 2 };\n');
  assert.deepEqual(treeValue('prices', dir), { rate: 1, tax: 2 });
  assert.deepEqual(treeValue('shops', dir), { count: 2 });
  write('help/rate.ts', 'export const rate: number = 2;\n');
  assert.deepEqual(treeValue('prices', dir), { rate: 2, tax: 2 });
});
