// Phase 51: a sandbox run. A change kept in the sandbox is tested on the project's files, the
// project is untouched, and the run's records join the project's results, naming the sandbox.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { createSandbox, diffSandbox, runSandbox, writeSandboxFile } from './index.ts';

test('a sandbox run tests the change without touching the project', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'a.spec.ts': "import { test, expect } from 'playblocks';\ntest('a', () => { expect(1).toBe(2); });\n",
  });
  createSandbox(dir, 'fix-a', { owner: 'agent' });
  writeSandboxFile(
    dir,
    'fix-a',
    'a.spec.ts',
    "import { test, expect } from 'playblocks';\ntest('a', () => { expect(1).toBe(1); });\n",
  );
  const r = await runSandbox(dir, 'fix-a');
  assert.equal(r.passed, 1);
  assert.match(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), /toBe\(2\)/);
  assert.deepEqual(
    diffSandbox(dir, 'fix-a').map((c) => c.change),
    ['update'],
  );
  const launches = readdirSync(join(dir, 'playblocks-results')).filter((x) => !x.startsWith('.'));
  assert.ok(
    launches.some(
      (l) =>
        existsSync(join(dir, 'playblocks-results', l, 'launch.json')) &&
        JSON.parse(readFileSync(join(dir, 'playblocks-results', l, 'launch.json'), 'utf8')).sandbox ===
          'fix-a',
    ),
  );
});
