import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret, maskText, secretTyped, typed, withoutTyped } from './index.ts';

test("while a secret is typed, a page's words that tell how it begins are not kept", async () => {
  addSecret('ZQ7x-Vault9');
  assert.equal(await typed('plain words', async (secret) => secret), false);
  assert.equal(withoutTyped('typed ZQ7'), 'typed ZQ7', 'nothing is typed: a text stays');
  const told = await typed('ZQ7x-Vault9', async (secret) => {
    assert.ok(secret && secretTyped());
    // One letter or two standing alone, three or more anywhere.
    for (const t of ['typed Z', 'ZQ', 'typed ZQ7', 'asZQ7x-V.', '{"q":"ZQ"}'])
      assert.equal(withoutTyped(t), '[redacted]', t);
    // One letter inside a word is no beginning, and the whole of it is the mask's.
    for (const t of ['a Zebra', 'Password too short', 'typed ZQ7x-Vault9', ''])
      assert.equal(withoutTyped(t), t, t);
    assert.equal(maskText(withoutTyped('typed ZQ7x-Vault9')), 'typed ******');
    // An address keeps the place it goes to; a list and a map are walked.
    assert.equal(withoutTyped('https://shop.test/find?q=ZQ7'), 'https://shop.test/find?[redacted]');
    assert.equal(withoutTyped('https://shop.test/ZQ7?x=1'), '[redacted]');
    assert.deepEqual(withoutTyped({ a: ['b', 'ZQ7'], n: 7 }), { a: ['b', '[redacted]'], n: 7 });
    return withoutTyped('ZQ7x');
  });
  assert.equal(told, '[redacted]');
  // The page answers the last key a moment after it.
  assert.equal(withoutTyped('late ZQ7x'), '[redacted]');
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(secretTyped(), false);
  assert.equal(withoutTyped('late ZQ7x'), 'late ZQ7x');
});

test('a secret typed after other words, and one an address writes in its own way', async () => {
  addSecret('p&ss word1');
  await typed('user-p&ss word1', async () => {
    assert.equal(withoutTyped('user-p'), '[redacted]');
    assert.equal(withoutTyped('user-'), 'user-');
    assert.equal(withoutTyped('/find?q=p%26ss%20w'), '[redacted]');
  });
});
