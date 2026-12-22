// Tabs by position and address, cleanup registered from inside a step, and throttling a rate-limited
// service across workers (from pickleball's list).
import { expect } from '@playwright/test';
import { afterTest, data, flow, pb, test, throttle } from 'playblocks';

const cleaned: string[] = [];
flow('Delete the order', { inputs: { id: { kind: 'text' } } }, async ({ id }) => {
  cleaned.push(String(id));
});
flow('Empty the basket', () => pb('click the "Empty the basket" Button'));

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
    await pb('run "Delete the order" when the test ends passing "id" set to "{{order}}"');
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
  test('on its page, which is still open', async ({ page }) => {
    await page.setContent('<button onclick="console.log(\'emptied\')">Empty the basket</button>');
    page.on('console', (m) => cleaned.push(m.text()));
    await pb('run "Empty the basket" when the test ends');
  });
  test('pressed the button of the test before', () => {
    expect(cleaned.at(-1)).toBe('emptied');
  });
});

test('throttle keeps calls with one key apart', async () => {
  await throttle('demo-api', 0);
  const t0 = Date.now();
  await throttle('demo-api', '300 ms');
  await throttle('demo-api', '300 ms');
  expect(Date.now() - t0).toBeGreaterThanOrEqual(290);
});
