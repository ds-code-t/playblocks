// Saving: a name keeps its history, and the key-name pill's dropdown picks how a save goes in.
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('history: a plain read gives the latest; a list adds each item', async () => {
  data.set('two', [1, 2]);
  await pb('save "{{two}}" as "nums"');
  await pb('save "3" as "nums"');
  expect(resolve('{{nums}}')).toBe('3');
  expect(resolve('{{$all(nums)}}')).toEqual([1, 2, '3']);
  expect(resolve('{{$first(nums)}}')).toBe(1);
  expect(resolve('{{$count(nums)}}')).toBe(3);
  // "as one entry" keeps a list whole.
  await pb('save "{{two}}" as "pair" as one entry');
  expect(resolve('{{pair}}')).toEqual([1, 2]);
});

test('single, constant and rules on a name', async () => {
  // A single value is replaced by every save; it never grows into a list.
  await pb('save "a" as "mode" as a single value');
  await pb('save "b" as "mode"');
  expect(resolve('{{$all(mode)}}')).toEqual(['b']);
  // A constant can't change afterwards: a later save is an error naming where it was set.
  await pb('save "prod" as "env" as a constant');
  await expect(pb('save "dev" as "env"')).rejects.toThrow(/constant/);
  // Filter rules skip what doesn't fit (and the run log says why), without failing.
  data.set('mixed', ['1', 'x', '2']);
  await pb('save "{{mixed}}" as "digits" keeping numbers only');
  expect(resolve('{{$all(digits)}}')).toEqual(['1', '2']);
});

test('insert, overwrite, and writing into every match', async () => {
  data.set('blank', { names: [] });
  await pb('save "{{blank}}" as "order"');
  // insert adds one item to a list at any path.
  await pb('insert "Ada" into "order.names"');
  await pb('insert "Bo" into "order.names"');
  expect(resolve('{{order.names}}')).toEqual(['Ada', 'Bo']);
  // overwrite replaces a name's whole history with one entry.
  await pb('save "1" as "count"');
  await pb('save "2" as "count"');
  await pb('overwrite "count" with "9"');
  expect(resolve('{{$all(count)}}')).toEqual(['9']);
  // set ... writes into every match of a query, all or nothing.
  data.set('team', [
    { name: 'A', role: 'admin', status: 'new' },
    { name: 'B', role: 'viewer', status: 'new' },
    { name: 'C', role: 'admin', status: 'new' },
  ]);
  await pb('save "{{team}}" as "people" as one entry');
  await pb('set "people[role=\\"admin\\"].status" to "active"');
  expect(resolve('{{people.status}}')).toEqual(['active', 'new', 'active']);
});

test('saving to the run: one store for every test and worker in this run', async () => {
  await pb('save "R-1" as "sharedOrder" to the run');
  expect(resolve('{{run:sharedOrder}}')).toBe('R-1');
});

test('the run store is read in a later test', async () => {
  // Saved by the test above; the store is cleared when the next run starts.
  expect(resolve('{{run:sharedOrder}}')).toBe('R-1');
});
