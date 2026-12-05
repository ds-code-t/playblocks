// Remember (Dan, 2026-12-04, locked): a block that works out a value (a GUID, say) works it out
// once and reuses it while inside the chosen block (a loop, the parent step, or the test), and
// works it out fresh the next time that block starts. An optional maximum age renews it.
import { expect } from '@playwright/test';
import { data, pb, repeat, resolve, test, valueMap } from 'playblocks';

const make = () => pb('save "{{$uuid()}}" as "id" to the test', { remember: { within: 'loop' } });

test('within the loop: one ID for every pass, a new one when the loop runs again', async () => {
  const seen: string[] = [];
  for (const _round of [1, 2])
    await repeat(3, async () => {
      await make();
      seen.push(String(resolve('{{id}}')));
    });
  expect(new Set(seen.slice(0, 3)).size).toBe(1);
  expect(new Set(seen.slice(3)).size).toBe(1);
  expect(seen[0]).not.toBe(seen[3]);
});

test('within the test: the same value all through the test; a maximum age renews it', async () => {
  const once = () => pb('save "{{$uuid()}}" as "order" to the test', { remember: { within: 'test' } });
  await once();
  const first = data.get('order');
  await once();
  expect(data.get('order')).toBe(first);
  const young = () =>
    pb('save "{{$uuid()}}" as "fresh" to the test', { remember: { within: 'test', maxAge: 1 }, name: 'fresh' });
  await young();
  const a = data.get('fresh');
  await new Promise((r) => setTimeout(r, 20));
  await young();
  expect(data.get('fresh')).not.toBe(a);
});

test('within the loop, outside any loop, is an error that says so', async () => {
  await expect(make()).rejects.toThrow(/this step is in no loop/);
});

test('the value map: each saved value with its fixed id, when and where it was saved, and its attributes', async () => {
  await pb('save "{{$uuid()}}" as "ticket" to the test', { remember: { within: 'test' }, name: 'make ticket' });
  await pb('save "s3cr3t-value" as "pin" as a secret');
  await pb('save "{{$uuid()}}" as "ticket" to the test', { remember: { within: 'test' }, name: 'make ticket' });
  const { test: mine } = valueMap();
  const ticket = mine.find((e) => e.key === 'ticket')!;
  const pin = mine.find((e) => e.key === 'pin')!;
  expect(ticket.id).toMatch(/^v\d+$/);
  expect(ticket.attrs).toContain('remembered');
  expect(ticket.test).toBe('the value map: each saved value with its fixed id, when and where it was saved, and its attributes');
  expect(Date.parse(ticket.at)).toBeGreaterThan(0);
  expect(pin.value).toBe('******');
  // Where it was saved from is the sentence, with the secret masked in it too (R12-7).
  expect(pin.from).not.toContain('s3cr3t-value');
  expect(JSON.stringify(valueMap())).not.toContain('s3cr3t-value');
  expect(pin.attrs).toEqual(['masked in logs', 'masked in screenshots']);
});
