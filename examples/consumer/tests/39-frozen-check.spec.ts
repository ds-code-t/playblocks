// The frozen-page check as a sentence (Dan, 2026-12-03, locked): explicit, compared by meaning;
// the first run saves the page. Steps nested under it run when it holds.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('check the frozen page, then the steps under it', async ({ page }) => {
  await page.setContent('<h1>Receipt</h1><p>Total paid</p><button>Download receipt</button>');
  await pb('ensure the "Receipt 39" Frozen Page likeness is at least 70', async () => {
    await pb('save "checked" to the test as "state"');
  });
  expect(resolve('{{state}}')).toBe('checked');
  // A page that lost most of what it meant fails the check.
  await page.setContent('<h1>Error</h1>');
  await expect(pb('ensure the "Receipt 39" Frozen Page likeness is at least 90')).rejects.toThrow(/alike to the frozen page/);
});
