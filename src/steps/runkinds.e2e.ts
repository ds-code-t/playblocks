// run test "…" and run flow "…" in a real project (held by Dan on 2026-12-11 15:20, not locked):
// the kind is said, so only that kind is run; a written name finds the one test with that title.
// The same project holds the raw phrase's test (held 09:56), to start Playwright once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const KINDS = `import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('run flow: a flow by name or by path, and nothing else', async () => {
  await pb('run flow "Greet" passing {{({"who": "Ada"})}}', { name: 'a' });
  expect(resolve('{{a}}')).toBe('Hello Ada!');
  await pb('run flow "flows/greet.ts > Greet" passing {{({"who": "Bo"})}}', { name: 'b' });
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
  await pb('run test "saves what it was given" passing {{({"given": "by name"})}}', { name: 'n' });
  expect(resolve('{{n}}')).toEqual({ echo: 'by name' });
  await pb('run test "tests/target.spec.ts > saves what it was given" passing {{({"given": "by path"})}}', {
    name: 'p',
  });
  expect(resolve('{{p}}')).toEqual({ echo: 'by path' });
  await expect(pb('run test "Greet"')).rejects.toThrow(/no test called "Greet"/);
  await expect(pb('run test "flows/greet.ts > Greet"')).rejects.toThrow(/is a flow, not a test/);
  await expect(pb('run test "twice"')).rejects.toThrow(/2 tests are called "twice"/);
  await expect(pb('run test "saves what it was given" using the "admin" Profile')).rejects.toThrow(
    /a set of defaults belongs to a flow/,
  );
});

test('they are ordinary steps: the failure-mode slot, and use as a condition', async () => {
  // try: the failure is ignored.
  await pb('try run flow "Nowhere"');
  await pb('if run flow "Greet" passing {{({"who": "Cy"})}} then save "yes" as "ran"');
  expect(resolve('{{ran}}')).toBe('yes');
  await pb('if able to run flow "Nowhere" then save "yes" as "missing"');
  expect(resolve('{{missing}}')).toBeNull();
});

// The raw phrase (held 2026-12-11 09:56): text whose templates are filled first and only then read as
// grammar. The core had it already, as the dynamic step (2026-12-02) and as bare templates filled in
// when the step does not read (batch 17). Its templates may supply the verb, and a failure-mode word.
test('a raw phrase is read once its templates are filled, a failure-mode word included', async () => {
  await pb('save "run flow" as "how"');
  await pb('{{how}} "Greet"', { dynamic: true, name: 'd' });
  expect(resolve('{{d}}')).toBe('Hello World!');
  await pb('save "try run flow" as "how"');
  expect(await pb('{{how}} "Nowhere"', { dynamic: true })).toBe(false);
  expect(await pb('{{how}} "Greet"', { dynamic: true })).toBe(true);
  // A bare template that leaves the step unreadable is filled in before the step is read (batch 17),
  // so the same holds without the option.
  expect(await pb('{{how}} "Nowhere"')).toBe(false);
  expect(await pb('{{how}} "Greet"')).toBe(true);
});

// as "d" after anything (held 2026-12-11 09:36): the name is there for the steps nested under the
// step, and gone when the step ends.
test('as names what a step found, for the steps nested under it', async ({ page }) => {
  await page.setContent('<button onclick="this.textContent = \\'Done\\'">Add</button><button>Other</button>');
  await pb('wait for the "Add" Button as "b":', async () => {
    await pb('click {{b}}');
  });
  await pb('ensure the "Done" Button is visible');
  expect(resolve('{{b}}')).toBeNull();
  await pb('hover over the "Other" Button as "o", click {{o}}');
});
`;

test('run test and run flow in a project: only the kind said is run; a raw phrase is read late', {
  timeout: 280_000,
}, async (t) => {
  const twice = "import { test } from 'playblocks';\ntest('twice', async () => {});\n";
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ testDir: 'tests', workers: 1 });\n",
    'flows/greet.ts':
      "import { flow } from 'playblocks';\nexport const greet = flow('Greet', async ({ who }) => 'Hello ' + who + '!', { defaults: { who: 'World' } });\n",
    'tests/target.spec.ts':
      "import { pb, test } from 'playblocks';\ntest('saves what it was given', async () => {\n  await pb(`save \"{{$default(given, 'nothing')}}\" as \"echo\"`);\n});\n",
    'tests/dup-a.spec.ts': twice,
    'tests/dup-b.spec.ts': twice,
    'tests/kinds.spec.ts': KINDS,
  });
  const s = await runTests(dir, { files: ['tests/kinds.spec.ts'] }, { ...process.env });
  assert.equal(s.failed, 0);
  assert.equal(s.passed, 5);
});
