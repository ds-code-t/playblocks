// repeat over what a get reads: values read out of data are the runner's get, as the grammar binds
// `get`, and the loop's title keeps the description's own how-many word.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data } from '../data/index.ts';
import { repeat } from './index.ts';

test("repeat for every value a get reads out of data, titled with the description's own word", async () => {
  data.set('response', { orders: [{ id: 'X' }, { id: 'Y' }] });
  const got: unknown[] = [];
  const n = await repeat({ forEvery: `every '**.id' Data in "{{response}}"` }, ({ item }) => {
    got.push(item);
  });
  assert.equal(n, 2);
  assert.deepEqual(got, ['X', 'Y']);
  data.set('response', { orders: [] });
  await assert.rejects(
    repeat({ forEvery: `every '**.id' Data in "{{response}}"` }, () => {}),
    /^PbError: repeat for every '\*\*\.id' Data in "\{\{response\}\}": there is nothing to repeat for/,
  );
});
