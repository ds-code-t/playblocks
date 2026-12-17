// Sentence forms the coverage map (docs/regression/coverage.md, Phase 62) found with no test of
// their own: going back, pasting, closing a browser, and "verify ... contains".
import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';

test('go back to the page before', async ({ page }) => {
  await pb('navigate to the "Home" Page, then navigate to the "Kitchen" Page');
  await pb('go back');
  expect(page.url()).not.toContain('kitchen');
  await pb('go forward, then ensure the "Kitchen sink" Heading is visible');
});

test('settings: the chained pause, how long a condition looks, how long live objects are kept', async () => {
  await pb('navigate to the "Kitchen" Page');
  profile({ chainedPause: 1200, conditionLook: 100, liveCache: 0 });
  let t0 = Date.now();
  await pb('click the "More details" Button; click the "More details" Button');
  expect(Date.now() - t0).toBeGreaterThanOrEqual(1200);
  // A condition that is false is known after the short look, not after the full wait.
  t0 = Date.now();
  await pb('if the "Nope" Button is visible, click it');
  expect(Date.now() - t0).toBeLessThan(3000);
  // Kept for 0 ms: a browser opened in between shows at once.
  await pb('ensure "{{$count($BROWSERS)}}" is "1", then open a new Browser, then ensure "{{$count($BROWSERS)}}" is "2"');
});
