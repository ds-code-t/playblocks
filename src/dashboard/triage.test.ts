import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testSource } from './triage.ts';

test("a test's own code is found by its title, brackets and strings included", () => {
  const spec = `import { test, pb } from 'playblocks';
test('pay', async () => {
  await pb('click the "Pay (now)" Button');
  if (x) { y(')'); }
});
test("other", async () => {});
`;
  assert.equal(
    testSource(spec, 'pay'),
    `test('pay', async () => {\n  await pb('click the "Pay (now)" Button');\n  if (x) { y(')'); }\n})`,
  );
  assert.equal(testSource(spec, 'other'), 'test("other", async () => {})');
  assert.equal(testSource(spec, 'missing'), undefined);
});
