// A live reserved object is one for all, unless it says what it goes with: then each has its own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineBuiltIn, refreshReserved, staleReserved } from './index.ts';
import { reservedValues } from './reserved.ts';

test('a live value that goes with something is worked out and read for each', async () => {
  const [own, alice] = [{ name: 'Own' }, { name: 'Alice' }];
  let here = own;
  let asked = 0;
  defineBuiltIn('HERE', 'live', async () => `${here.name} ${++asked}`, {
    about: 'Where this test is.',
    example: 'name',
    of: () => here,
  });
  const read = () => reservedValues('$HERE').HERE;
  await refreshReserved('$HERE', 60_000);
  here = alice;
  // Never worked out for this one: what was last known is read, as before a first look.
  assert.equal(read(), 'Own 1');
  await refreshReserved('$HERE', 60_000);
  assert.equal(read(), 'Alice 2');
  here = own;
  assert.equal(read(), 'Own 1');
  await refreshReserved('$HERE', 60_000);
  assert.equal(read(), 'Own 1', 'young enough to be kept');
  // Old before its time: it is read until it is worked out again, each for itself.
  staleReserved(['HERE']);
  assert.equal(read(), 'Own 1');
  await refreshReserved('$HERE', 60_000);
  assert.equal(read(), 'Own 3');
  here = alice;
  assert.equal(read(), 'Alice 2');
});
