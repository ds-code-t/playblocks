// Repeat over any list (Dan, 2026-12-03, locked): elements, a saved list, a key, or what a get
// reads. "every" needs at least one item; "any" allows none. A colon makes the current item the
// context. Each pass has {{$current}} (the item) and {{$loop}} (its place, from 1).
import { expect } from '@playwright/test';
import { data, pb, repeat, resolve, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('a sentence: the rest of it runs once per row, and the colon scopes it to the row', async () => {
  const seen: string[] = [];
  // The header row has no View button, so the first pass is skipped with an inline if.
  await pb(
    'repeat for every Row in the "Orders" Table: if {{$loop > 1}}, click the "View" Button, then save "{{$loop}}" as "last"',
  );
  expect(resolve('{{last}}')).toBe(4);
  await pb('ensure the "viewing A-3" Text is visible');
  // In code, the same loop with the row as context.
  await repeat({ forEvery: 'Row in the "Orders" Table', context: true }, async ({ pass }) => {
    if (pass === 1) return;
    await pb('click the "View" Button');
    seen.push(String(resolve('{{$current.text}}')).split(/\s+/)[0]);
  });
  expect(seen).toEqual(['A-1', 'A-2', 'A-3']);
});

test('a saved list: current item and loop count, without changing the context', async () => {
  data.set('orders', [
    { id: 'O-1', total: 5 },
    { id: 'O-2', total: 7 },
  ]);
  const ids: unknown[] = [];
  const n = await repeat({ forAny: '{{orders}}' }, () => {
    ids.push(resolve('{{$current.id}}'), resolve('{{$loop}}'));
  });
  expect(n).toBe(2);
  expect(ids).toEqual(['O-1', 1, 'O-2', 2]);
  // Without the colon, the item's properties are not saved by name.
  await pb('repeat for any orders, save "{{$current.total}}" as "t"');
  expect(resolve('{{t}}')).toBe(7);
  expect(resolve('{{id}}')).toBeNull();
  // With the colon (context), they are.
  await pb('repeat for any orders: save "{{id}}" as "lastId"');
  expect(resolve('{{lastId}}')).toBe('O-2');
});

test('what a get reads: a property from a value', async () => {
  data.set('response', { orders: [{ id: 'X' }, { id: 'Y' }] });
  const got: unknown[] = [];
  await repeat({ forEvery: 'the "id" property from "{{response}}"' }, () => {
    got.push(resolve('{{$current}}'));
  });
  expect(got).toEqual(['X', 'Y']);
});

test('every needs at least one item; any allows none', async () => {
  data.set('none', []);
  expect(await repeat({ forAny: '{{none}}' }, () => {})).toBe(0);
  await pb('repeat for any {{none}}, click the "Missing" Button');
  await expect(repeat({ forEvery: '{{none}}' }, () => {})).rejects.toThrow(/nothing to repeat for/);
  await expect(pb('repeat for every {{none}}, click the "Missing" Button')).rejects.toThrow(
    /nothing to repeat for/,
  );
});

test('one repeat per sentence, and it needs a phrase after it', async () => {
  await expect(pb('repeat for any {{none}}')).rejects.toThrow(/no phrase after it/);
  await expect(pb('repeat for any {{a}}, repeat for any {{b}}, click the "X" Button')).rejects.toThrow(
    /one "repeat" per sentence/,
  );
});
