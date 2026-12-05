// Locks and throttling (Dan, 2026-12-04, locked): one lock block, keyed by ordinary logic. Tests
// that work out the same key share one pool, here and in every other worker and run on the machine.
import { expect } from '@playwright/test';
import { data, lock, pb, test } from 'playblocks';

test('a lock keyed by the machine and the page: two slots, a gap between entries', async () => {
  await pb('navigate to the "Kitchen" Page');
  // The key is ordinary logic: the machine where the browser runs, and the host of the page.
  await pb('save "{{$MACHINE.name}}" as "machine", then save "{{$BROWSER.tab.url}}" as "here"');
  const key = `portal:${data.get('machine')}:${new URL(String(data.get('here'))).host}`;
  expect(key).toMatch(/^portal:.+:127\.0\.0\.1:\d+$/);
  const t0 = Date.now();
  const entered: number[] = [];
  await Promise.all(
    [1, 2, 3].map(() =>
      lock({ key, slots: 2, gap: 100 }, async ({ enteredAt }) => {
        entered.push(enteredAt - t0);
      }),
    ),
  );
  entered.sort((a, b) => a - b);
  // The gap is kept between entries, and each block is told when it entered (R12-3).
  expect(entered[1] - entered[0]).toBeGreaterThanOrEqual(100);
  expect(entered[2] - entered[1]).toBeGreaterThanOrEqual(100);
  // Woken when the gap ends, not polled: not much more than the gap either.
  expect(entered[2] - entered[0]).toBeLessThan(600);
});
