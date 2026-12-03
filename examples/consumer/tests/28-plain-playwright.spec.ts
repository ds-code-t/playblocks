// A plain Playwright test (Playwright's own test, not PlayBlocks') that uses pb() with an explicit
// page, then hands the page to pb() for the rest of the test.
import { expect, test } from '@playwright/test';
import { pb, usePage } from 'playblocks';

test('plain Playwright test using pb with an explicit page', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PLAYBLOCKS_DEMO_PORT}/vocab.html`);
  await pb('click the "Save" Button', { page });
  usePage(page);
  await pb('ensure the "saved" Text is visible');
  await expect(page.locator('#out')).toHaveText('saved');
});
