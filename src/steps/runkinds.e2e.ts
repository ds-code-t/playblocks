// run test "…" and run flow "…" in a real project (held by Dan on 2026-12-11 15:20, not locked):
// the kind is said, so only that kind is run; a written name finds the one test with that title.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const KINDS = `import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('run flow: a flow by name or by path, and nothing else', async () => {
  await pb('run flow "Greet" with {{({"who": "Ada"})}}', { name: 'a' });
  expect(resolve('{{a}}')).toBe('Hello Ada!');
  await pb('run flow "flows/greet.ts > Greet" with {{({"who": "Bo"})}}', { name: 'b' });
  expect(resolve('{{b}}')).toBe('Hello Bo!');
  // A named step is not a flow: run "Saver" runs it, run flow "Saver" does not.
  await pb('save "1" as "x"', { name: 'Saver' });
  await pb('run "Saver"');
  await expect(pb('run flow "Saver"')).rejects.toThrow(/no flow called "Saver"/);
  await expect(pb('run flow "tests/target.spec.ts > saves what it was given"')).rejects.toThrow(
    /is a test, not a flow/,
  );
});

test('run test: the one test with that title, or a path; only a test', async () => {
  test.setTimeout(150_000);
  await pb('run test "saves what it was given" with {{({"given": "by name"})}}', { name: 'n' });
  expect(resolve('{{n}}')).toEqual({ echo: 'by name' });
  await pb('run test "tests/target.spec.ts > saves what it was given" with {{({"given": "by path"})}}', {
    name: 'p',
  });
  expect(resolve('{{p}}')).toEqual({ echo: 'by path' });
  await expect(pb('run test "Greet"')).rejects.toThrow(/no test called "Greet"/);
  await expect(pb('run test "flows/greet.ts > Greet"')).rejects.toThrow(/is a flow, not a test/);
  await expect(pb('run test "twice"')).rejects.toThrow(/2 tests are called "twice"/);
  await expect(pb('run test "saves what it was given" with "admin"')).rejects.toThrow(
    /a set of defaults belongs to a flow/,
  );
});

test('they are ordinary steps: the failure-mode slot, and use as a condition', async () => {
  // try: the failure is ignored.
  await pb('try run flow "Nowhere"');
  await pb('if run flow "Greet" with {{({"who": "Cy"})}} then save "yes" as "ran"');
  expect(resolve('{{ran}}')).toBe('yes');
  await pb('if able to run flow "Nowhere" then save "yes" as "missing"');
  expect(resolve('{{missing}}')).toBeNull();
});
`;

test('run test and run flow in a project: only the kind said is run', { timeout: 280_000 }, async (t) => {
  const twice = "import { test } from 'playblocks';\ntest('twice', async () => {});\n";
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ testDir: 'tests', workers: 1 });\n",
    'flows/greet.ts':
      "import { flow } from 'playblocks';\nexport const greet = flow('Greet', async ({ who }) => 'Hello ' + who + '!');\n",
    'tests/target.spec.ts':
      "import { pb, test } from 'playblocks';\ntest('saves what it was given', async () => {\n  await pb(`save \"{{$default(given, 'nothing')}}\" as \"echo\"`);\n});\n",
    'tests/dup-a.spec.ts': twice,
    'tests/dup-b.spec.ts': twice,
    'tests/kinds.spec.ts': KINDS,
  });
  const s = await runTests(dir, { files: ['tests/kinds.spec.ts'] }, { ...process.env });
  assert.equal(s.failed, 0);
  assert.equal(s.passed, 3);
});
