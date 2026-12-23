// The body of a profile's file runs at the start of every test the profile is in force for, the root
// profile's and a named one's, whatever the project's package.json says a file of it is: a module, a script
// or neither, and where there is none. What a body sets and the whenever lines it holds are in force.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { pb, profile, resolve, settingsWithSources, test } from 'playblocks';

const inForce = () => settingsWithSources().settings;
const OPEN = 'data:text/html,' + encodeURIComponent('<button onclick="alert(\\'Order kept\\')">Keep</button>');

test('the root profile alone', async ({ page }) => {
  expect(inForce().phrasePause).toBe(44);
  await page.goto(OPEN);
  await pb('click the "Keep" Button');
  expect(resolve('{{ended}}')).toContain('click the "Keep" Button');
  await expect(pb('ensure "Ada" is "ada"', { timeout: 0 })).rejects.toThrow('expected "Ada" to be "ada"');
  await expect(pb('ensure the Dialog is "order kept"', { timeout: 0 })).rejects.toThrow('Order kept');
});

test('a named profile over it', async ({ page }) => {
  profile('Shop');
  await page.goto(OPEN);
  await pb('click the "Keep" Button');
  expect(inForce().phrasePause).toBe(44);
  expect(resolve('{{started}}')).toBe('in the shop');
  await pb('ensure "Ada" is "ada", then ensure the Dialog is "order kept"');
});
`;
const FILES = {
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
  'profiles/default/profile.ts': `import { pb, profile } from 'playblocks';

export default profile({}, async ({ system }) => {
  if (system.os) profile({ phrasePause: 44 });
  await pb('whenever a step ends, save "{{$HOOK.sentence}}" to the test as "ended"');
});
`,
  'profiles/Shop/profile.ts': `import { pb, profile } from 'playblocks';

export default profile({}, async () => {
  profile({ comparison: 'loosely' });
  await pb('whenever a step starts, save "in the shop" to the test as "started"');
});
`,
  'tests/body.spec.ts': SPEC,
};

for (const [kind, pkg] of [
  ['that is a module', '{ "type": "module" }\n'],
  ['that is not one', '{ "type": "commonjs" }\n'],
  ['that does not say', '{}\n'],
  ['with no package.json', undefined],
])
  test(`the body of the root profile and of a named one runs in a project ${kind}`, async (t) => {
    const dir = freshProject(t, { ...FILES, ...(pkg ? { 'package.json': pkg } : {}) });
    const { failures, passed } = await runTests(dir, {});
    assert.deepEqual({ failures, passed }, { failures: [], passed: 2 });
  });

test('a body of a file that gives no profile of PlayBlocks stops the test, and is not left out', async (t) => {
  const dir = freshProject(t, {
    ...FILES,
    'profiles/default/profile.ts':
      'const profile = (header: object, body: () => void) => ({ header, body });\nexport default profile({}, () => {});\n',
  });
  await assert.rejects(
    runTests(dir, {}),
    /2 failed, 0 passed: .*profiles\/default\/profile\.ts has a body, and no profile came of running the file/,
  );
});
