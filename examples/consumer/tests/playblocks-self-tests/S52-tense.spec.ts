// Tense on checks: two tenses, is and was. `has appeared` and `has become` are gone.
// A flash is `was visible`. What is on the page now is `is visible`. Each is negatable, over the
// last phrase or a window of its own (`in the last 10 seconds`).
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('a toast that showed for a moment was visible, and now it is not', async () => {
  await pb('click the "Flash" Button');
  await pb('wait for 1 second');
  await pb('ensure the "Saved for a moment" Text is not visible');
  await pb('ensure the "Saved for a moment" Text was visible in the last 10 seconds');
  await expect(pb('ensure the "Never shown" Text was visible')).rejects.toThrow(/no/);
  await pb('ensure the "Never shown" Text was not visible');
});
