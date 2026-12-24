// A walk block goes through its steps to the first that fails, lists the rest as skipped and fails with that one. Each
// has a failure of its own: one a hook opens after a test's has failed (to log out) does its steps, and fails for
// nothing but them, while the groups in it still know how the test went.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { writeFileSync } from 'node:fs';
import { onFailure, onPass, pb, test, walk, works } from 'playblocks';

const told: Record<string, unknown> = {};
const said = (run: Promise<unknown>) => run.then(() => 'passed', (e: Error) => e.message.split('\\n')[0]);
/** What a block of its own does and says once the test's has failed. */
const cleanup = async (where: string) => {
  const did: unknown[] = [];
  const how = await said(walk(async () => {
    did.push(await pb('get "logged out"'));
    did.push(await works(async () => { await pb('ensure 1 is 1'); }));
    await onFailure(async () => did.push(await pb('get "it failed"')));
    await onPass(async () => did.push('it passed'));
  }));
  told[where] = [...did, how];
};
test.afterAll(async () => {
  await cleanup('after all');
  writeFileSync('told.json', JSON.stringify(told));
});
test.afterEach(() => cleanup('after each'));
test('fails in its block', async () => {
  await walk(async () => {
    await walk(async () => { await pb('ensure 1 is 2'); });
    told.skipped = (await pb('get "never"')) ?? 'skipped';
  });
});
`;

test('each walk block has a failure of its own', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'walk.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, process.env), /1 failed, 0 passed: [^;]*expected "1" to be "2"/);
  const cleaned = ['logged out', true, 'it failed', 'passed'];
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'told.json'), 'utf8')), {
    skipped: 'skipped',
    'after each': cleaned,
    'after all': cleaned,
  });
});
