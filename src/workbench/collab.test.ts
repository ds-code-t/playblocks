// What the person reads when a live step fails (round 8, R8-19d).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PbError } from '../registry/index.ts';
import { shortError } from './collab.ts';

test("a live step's error is the reason, without Playwright's call log", () => {
  const pw = new Error(
    [
      'locator.click: Timeout 5000ms exceeded.',
      'Call log:',
      "  - waiting for getByRole('button', { name: 'Nope' })",
      '    - locator resolved to 0 elements',
    ].join('\n'),
  );
  assert.equal(shortError(pw), 'locator.click: Timeout 5000ms exceeded.');
  const pb = new PbError('E_NOT_FOUND', 'nothing matches the "Nope" Button', { fix: 'did you mean "Go"?' });
  assert.equal(shortError(pb), 'nothing matches the "Nope" Button (did you mean "Go"?)');
});
