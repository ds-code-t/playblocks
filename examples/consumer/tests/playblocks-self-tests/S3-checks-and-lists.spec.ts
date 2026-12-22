// Checks: the quote style picks how text compares; explicit lists apply to every item (or any).
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('compare modes from the quote style', async ({ page }) => {
  void page;
  await pb('navigate to the "Home" Page');
  data.set('hw', 'Hello   World');
  // "..." normal: spaces cleaned up, case kept.
  await pb('ensure "{{hw}}" is "Hello World"');
  // '...' ignores case.
  await pb('ensure "{{hw}}" loosely equals "hello world"');
  // `...` is exact: nothing cleaned up, so this check would fail.
  await pb('verify "{{hw}}" does not literally equal "Hello World"');
  // Two texts compare as texts; `numerically` reads both as numbers, and a margin does too.
  await pb('ensure "12.50" does not equal "12.5"');
  await pb('ensure "12.50" numerically equals "12.5"');
  await pb('ensure "12.54" equals "12.5" within \'0.05\'');
  // The same styles work on a page element's text.
  await pb('ensure the "Hello World" Text is visible');
});

test('a value read as a type is compared and converted as one, or refused', async () => {
  // The type says what makes two the same, however each is written.
  await pb('ensure "(602) 555-0143" phone equals "602-555-0143"');
  await pb('ensure "2 weeks" duration is "14 days"');
  data.set('shipped', '2026-12-01');
  await pb('ensure "{{shipped}}" date is before "2026-12-24"');
  await pb('ensure "$1,234.50" is greater than 10');
  // Converting writes the value the type's own way.
  await pb('save "rgb(250, 2, 2)" color-name as "paint"');
  expect(String(resolve('{{paint}}'))).toBe('red');
  // A value that is not of the type stops the step, saying why.
  await expect(pb('save "2026-02-30" date as "never"')).rejects.toThrow(/no calendar has month 2, day 30/);
  await expect(pb('save "12 items" number as "never"')).rejects.toThrow(/cannot be read as number/);
});
