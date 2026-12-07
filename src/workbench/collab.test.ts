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
  const pb = new PbError('E_NOT_FOUND', 'nothing matches the "Nope" Button', {
    possibleCause: 'the page has "Go", close to it but not the same',
  });
  assert.equal(
    shortError(pb),
    'nothing matches the "Nope" Button (possible cause: the page has "Go", close to it but not the same)',
  );
});

test('a page is its origin and path: query and hash changes are the same page (R10-2)', async () => {
  const { pageKey } = await import('./collab.ts');
  const a = 'http://127.0.0.1:8765/r10.html';
  for (const u of [`${a}?tab=3`, `${a}#x`, `${a}?x=1#y`]) assert.equal(pageKey(u), pageKey(a), u);
  assert.notEqual(pageKey('http://127.0.0.1:8765/next.html'), pageKey(a));
  assert.notEqual(pageKey('http://localhost:8765/r10.html'), pageKey(a));
  assert.equal(pageKey('about:blank'), 'about:blank');
});
