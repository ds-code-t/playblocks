// The frozen-page check as a sentence (Dan, 2026-12-03, locked): explicit, compared by meaning;
// the first run saves the page. Steps nested under it run when it holds.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('check the frozen page, then the steps under it', async ({ page }) => {
  await page.setContent('<h1>Receipt</h1><p>Total paid</p><button>Download receipt</button>');
  await pb('check the frozen page "Receipt 39" at least 70% alike', async () => {
    await pb('save "checked" as "state" to the test');
  });
  expect(resolve('{{state}}')).toBe('checked');
  // A page that lost most of what it meant fails the check.
  await page.setContent('<h1>Error</h1>');
  await expect(pb('check the frozen page "Receipt 39" at least 90% alike')).rejects.toThrow(/alike to the frozen page/);
});
