// Obscured content: closed shadow roots are seen through DevTools,
// and steps act inside them as a person would. Chromium only.
import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';

test('a widget behind a closed shadow root: type, click, a root inside a root', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'DevTools reaches closed roots in Chromium only');
  await pb('navigate to the "Closed" Page');
  await pb('enter "4242" into the "Card number" Textbox, then click the "Pay now" Button');
  await pb('ensure the "Paid with 4242" Text is visible');
  await pb('click the "Read the terms" Link');
  await pb('ensure the "Terms read" Text is visible');
  // A closed root is no way around a wrong name: still not found.
  await expect(pb('click the "Pay later" Button', { timeout: 1500 })).rejects.toThrow();
});

test('text drawn on a canvas: found, read and clicked where it is drawn', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'the same notes work elsewhere, but this demo runs in Chromium');
  // Canvas text is off by default: this test says it may note what the page draws, which takes a
  // script in the page's own world (the level page).
  profile({ canvasText: true, intrusiveness: { steps: 'page' } });
  await pb('navigate to the "Closed" Page');
  await pb('ensure the "Total 42" Text is visible');
  await pb('click the "Refresh" Text');
  await pb('ensure the "Refreshed" Text is visible');
  await pb('click the "Total 42" Text');
  await pb('ensure the "Total clicked" Text is visible');
});
