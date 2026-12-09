// Batch 16 (G164): a service request leaves PlayBlocks with tagged literals unwrapped.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveRequest } from './index.ts';

test('G164: a request leaves with [~raw: …~] as written and [~mask: …~] as its secret', () => {
  const req = resolveRequest(
    { url: 'http://x/[~raw: {{id}}~]', body: { pw: '[~mask: Q-77-z~]' } } as never,
    {},
  );
  assert.equal((req as { url: string }).url, 'http://x/{{id}}');
  assert.deepEqual((req as { body: unknown }).body, { pw: 'Q-77-z' });
});
