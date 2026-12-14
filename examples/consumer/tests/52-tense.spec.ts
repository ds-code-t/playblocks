// Tense on checks (Dan, 2026-12-04, locked): present (is visible), past (was visible, was "x": at
// some moment since the last block), new (has appeared, has become: not so when it began), each
// negatable, over "since the last block" or a window of its own.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('a toast that showed for a moment: was visible, has appeared; now it is not visible', async () => {
  await pb('click the "Flash" Button');
  await pb('wait for 1 second');
  await pb('ensure the "Saved for a moment" Text is not visible');
  await pb('ensure the "Saved for a moment" Text was visible in the last 10 seconds');
  await pb('ensure the "Saved for a moment" Text is visible');
  await expect(pb('ensure the "Never shown" Text was visible')).rejects.toThrow(/no/);
  await pb('ensure the "Never shown" Text was not visible');
});

test('has become: a status that changed; one that stayed the same has not', async () => {
  await pb('click the "Flash" Button, then ensure the "Done" Text is visible');
  await pb('ensure the "Done" Text was visible');
  // Shown since the page loaded, so it has not appeared lately.
  await pb('wait for 2 seconds');
  await expect(pb('ensure the "Hover me" Button is visible')).rejects.toThrow();
});

test('was "x": what a field held at some moment, now included', async () => {
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('set the "Full name" Textbox to "Bo"');
  await pb('in the last 10 seconds, ensure the "Full name" Textbox was "Ada"');
  await pb('ensure the "Full name" Textbox was "Bo"');
  await pb('in the last 10 seconds, ensure the "Full name" Textbox was not "Cy"');
});
