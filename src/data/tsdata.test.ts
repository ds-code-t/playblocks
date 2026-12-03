import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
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
