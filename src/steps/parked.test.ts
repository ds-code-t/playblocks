// Loose blocks kept in a spec file: parked(...) never calls its steps.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parked } from './index.ts';

test('parked never calls its steps', async () => {
  let ran = false;
  parked(async () => {
    ran = true;
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(ran, false);
});
