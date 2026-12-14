// Repeat, waits that end on time, combined element pills and the chained joiner (Dan,
// 2026-12-03, locked).
import { expect } from '@playwright/test';
import { data, pb, repeat, resolve, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('repeat a number of times: each pass has its counter, from 1', async () => {
  const seen: number[] = [];
  const n = await repeat(3, async () => {
    seen.push(resolve('{{pass}}') as number);
  });
  expect(n).toBe(3);
  expect(seen).toEqual([1, 2, 3]);
});

test('a number counts down: 0 runs nothing at the top and once at the bottom', async () => {
  expect(await repeat(0, () => {})).toBe(0);
  expect(await repeat({ times: 0, check: 'bottom' }, () => {})).toBe(1);
  expect(await repeat({ times: 2, check: 'bottom' }, () => {})).toBe(2);
  // A number can come from a reference.
  await pb('save "4" as "rounds"');
  expect(await repeat('{{rounds}}', () => {})).toBe(4);
});

test('while and until: a value, a function, or a check phrase', async () => {
  let n = 0;
  expect(await repeat({ while: () => n < 3 }, () => void n++)).toBe(3);
  // Until the details show: one click opens them.
  const passes = await repeat({ until: 'the "Extra details" Text is visible', max: 5 }, () =>
    pb('click the "More details" Button'),
  );
  expect(passes).toBe(1);
  await pb('save "no" as "done"');
  expect(
    await repeat({ until: '{{done}}', check: 'bottom' }, async ({ pass }) => {
      if (pass === 2) await pb('save "yes" as "done"');
    }),
  ).toBe(2);
});

test('nested repeats each have their own counter', async () => {
  const pairs: string[] = [];
  await repeat({ times: 2, counter: 'row' }, () =>
    repeat({ times: 2, counter: 'col' }, () => {
      pairs.push(`${data.get('row')}.${data.get('col')}`);
    }),
  );
  expect(pairs).toEqual(['1.1', '1.2', '2.1', '2.2']);
});

test('running out always throws: the safety limit', async () => {
  await expect(repeat({ while: '{{true}}', max: 3 }, () => {})).rejects.toThrow(/ran out: 3 passes/);
  await expect(repeat({ while: () => 1, maxTime: '300 ms' }, () => new Promise((r) => setTimeout(r, 120)))).rejects.toThrow(
    /out of time/,
  );
});

test('a wait with "or N seconds" ends on either and never fails', async () => {
  await pb('wait for the "Never shown" Text or 1 second, then save it as "seen"');
  expect(resolve('{{seen}}')).toBe(false);
  await pb('wait for the "Kitchen sink" Heading or 5 seconds, then save it as "seen"');
  expect(resolve('{{seen}}')).toBe(true);
  // A limit with `or` ends the repeat quietly (locked, batch 28). The safety limit, with no `or`, still throws.
  await pb('until the "Never shown" Text is visible, or the Step duration is greater than 1 second then wait for 1 second');
});

test('or: the first element that is ready; and: each in order', async () => {
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('click the "Never shown" Button or the "Submit" Button');
  await pb('ensure the "submitted Ada" Text is visible');
  await pb('click the "Gift wrap" Checkbox and the "Express" Radio');
  await pb('ensure the "Gift wrap" Checkbox and the "Express" Radio is checked');
  await pb('wait for the "Never shown" Text or the "submitted Ada" Text');
  await pb('ensure the "Never shown" Text or the "Kitchen sink" Heading is visible');
  await expect(pb('ensure the "Never shown" Text or the "Also never" Text is visible', { timeout: 500 })).rejects.toThrow(
    /none of the 2 items passed/,
  );
});

test('the chained joiner runs the next phrase at once and keeps focus', async () => {
  await pb('click the "Full name" Textbox; enter "Grace"; press "End"');
  await pb('ensure the "Full name" Textbox is "Grace"');
});
