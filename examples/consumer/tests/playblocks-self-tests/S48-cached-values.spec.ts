// Cached values: a named value worked out by its definition (a GUID, say) is cached as the
// definition says: once per pass of the nearest loop, per test, or for a time. The step reads it as
// {{name}}; the definition, not the step, says when it is worked out again.
import { expect } from '@playwright/test';
import { cache, data, defineValue, generate, pb, repeat, resolve, test, valueMap } from 'playblocks';

defineValue('passId', cache.oncePerPass(generate.guid()));
defineValue('orderId', cache.oncePerTest(generate.guid()));
defineValue('freshId', cache.forTime(1, generate.guid()));

test('once per pass: the same value all through a pass, a new one each pass', async () => {
  const seen: string[] = [];
  await repeat(3, async () => {
    seen.push(String(resolve('{{passId}}')));
    seen.push(String(resolve('{{passId}}')));
  });
  expect(seen[0]).toBe(seen[1]);
  expect(seen[2]).toBe(seen[3]);
  expect(new Set([seen[0], seen[2], seen[4]]).size).toBe(3);
});

test('once per pass of a loop written in a line, whatever the loop goes by', async () => {
  data.set('orders', [{ id: 'A' }, { id: 'B' }, { id: 'C' }]);
  for (const loop of ['3 times:', 'for every Data Row in {{orders}}:', 'until "{{$loop}}" is "4":']) {
    const seen: string[] = [];
    await pb(loop, async () => {
      seen.push(String(resolve('{{passId}}')));
      await pb('save "{{passId}}" as "again"');
      expect(resolve('{{again}}')).toBe(seen.at(-1));
    });
    expect(seen.length).toBe(3);
    expect(new Set(seen).size).toBe(3);
  }
});

test('once per test: the same value all through the test; for a time: a new one once it is older', async () => {
  await pb('save "{{orderId}}" to the test as "order"');
  const first = data.get('order');
  await pb('save "{{orderId}}" to the test as "order"');
  expect(data.get('order')).toBe(first);
  const a = resolve('{{freshId}}');
  await new Promise((r) => setTimeout(r, 20));
  expect(resolve('{{freshId}}')).not.toBe(a);
});

test('the value map: each saved value with its fixed id, when and where it was saved, and its attributes', async () => {
  await pb('save "{{orderId}}" to the test as "ticket"');
  await pb('save "s3cr3t-value" kept secret as "pin"');
  const mine = valueMap().find((place) => place.in === 'test')!.values;
  const ticket = mine.find((e) => e.key === 'ticket')!;
  const pin = mine.find((e) => e.key === 'pin')!;
  expect(ticket.id).toMatch(/^v[0-9a-f]{8}$/);
  expect(ticket.saves[0].test).toBe('the value map: each saved value with its fixed id, when and where it was saved, and its attributes');
  expect(Date.parse(ticket.saves[0].at)).toBeGreaterThan(0);
  expect(pin.value).toBe('******');
  // Where it was saved from is the sentence, with the secret masked in it too.
  expect(pin.saves[0].from).not.toContain('s3cr3t-value');
  expect(JSON.stringify(valueMap())).not.toContain('s3cr3t-value');
  expect(pin.attrs).toEqual(['masked in logs', 'masked in screenshots']);
});
