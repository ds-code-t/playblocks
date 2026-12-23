import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LastUsed } from './index.ts';

test('the ones used last are kept, and any other is made again', () => {
  const made: string[] = [];
  const kept = new LastUsed<string>(2);
  const get = (key: string) => kept.get(key, () => (made.push(key), `${key}!`));
  for (const key of ['a', 'b', 'a', 'c', 'a', 'b']) assert.equal(get(key), `${key}!`);
  // `b` was used longest ago when `c` came, so it is made again; `a` never is.
  assert.deepEqual(made, ['a', 'b', 'c', 'b']);
  assert.equal(kept.size, 2);
  // One that cannot be made is not kept.
  assert.throws(() =>
    kept.get('d', () => {
      throw new Error('no');
    }),
  );
  assert.equal(kept.size, 2);
});
