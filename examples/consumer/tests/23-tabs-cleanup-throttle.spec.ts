// Tabs by position and address, cleanup registered from inside a step, and throttling a
// rate-limited service across workers (Phase 52, from pickleball's list).
import { expect } from '@playwright/test';
import { afterTest, data, flow, pb, test, throttle } from 'playblocks';

const cleaned: string[] = [];
flow('Delete the order', async ({ id }) => {
  cleaned.push(String(id));
});

test('tabs: the Nth tab, and a tab found by its address', async ({ page, context }) => {
  await page.goto('data:text/html,<title>First</title><p>one</p>');
  const second = await context.newPage();
  await second.goto('data:text/html,<title>Second</title><p>two</p>');
  await pb('switch to the 2nd Tab, then ensure the "two" Text is visible');
  await pb('switch to the 1st Tab, then ensure the "one" Text is visible');
  await pb('switch to the "two" Tab, then ensure the "two" Text is visible');
});

test.describe.serial('cleanup when the test ends', () => {
  test('registered from a step and from code', async () => {
    await pb('save "A-9" as "order"');
    await pb('when the test ends, run "Delete the order" with "{{ {"id": order} }}"');
    afterTest('note it', () => {
      data.set('x', 1);
      cleaned.push('code');
    });
    expect(cleaned).toEqual([]);
  });
  test('ran after the test before', async () => {
    // Last registered first.
    expect(cleaned).toEqual(['code', 'A-9']);
  });
});

test('throttle keeps calls with one key apart', async () => {
  await throttle('demo-api', 0);
  const t0 = Date.now();
  await throttle('demo-api', '300 ms');
  await throttle('demo-api', '300 ms');
  expect(Date.now() - t0).toBeGreaterThanOrEqual(290);
});
