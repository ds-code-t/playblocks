// The temp folder's cleanup runs after the cleanups a test registers once the folder exists, so a
// test's own `host stop` or browser close runs while its folder is still there.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from './testkit.ts';

test('a temp folder is removed after every cleanup registered after it, in order', async (t) => {
  let dir = '';
  const seen: string[] = [];
  await t.test('inner', (inner) => {
    dir = tempDir(inner, 'pb-testkit-');
    writeFileSync(join(dir, 'f.txt'), 'x');
    inner.after(() => {
      seen.push(`first ${existsSync(join(dir, 'f.txt'))}`);
    });
    inner.after(() => {
      seen.push(`second ${existsSync(join(dir, 'f.txt'))}`);
    });
  });
  assert.deepEqual(seen, ['first true', 'second true']);
  assert.ok(!existsSync(dir), 'the folder is gone once the test has ended');
});
