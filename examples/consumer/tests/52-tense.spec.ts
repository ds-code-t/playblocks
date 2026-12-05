// Tense on checks (Dan, 2026-12-04, locked): present (is visible), past (was visible, had value: at
// some moment since the last block), new (has appeared, has become: not so when it began), each
// negatable, over "since the last block" or a window of its own.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('a toast that showed for a moment: was visible, has appeared; now it is not visible', async () => {
  await pb('click the "Flash" Button');
  await pb('wait 1 second');
  await pb('ensure the "Saved for a moment" Text is not visible');
  await pb('ensure the "Saved for a moment" Text was visible in the last 10 seconds');
  await pb('ensure the "Saved for a moment" Text has appeared in the last 10 seconds');
  await expect(pb('ensure the "Never shown" Text was visible')).rejects.toThrow(/no/);
  await pb('ensure the "Never shown" Text was not visible');
});

test('has become: a status that changed; one that stayed the same has not', async () => {
  await pb('click the "Flash" Button, then ensure the "Done" Text has appeared');
  await pb('ensure the "Done" Text was visible');
  // Shown since the page loaded, so it has not appeared lately.
  await pb('wait 2 seconds');
  await expect(pb('ensure the "Hover me" Button has appeared in the last 1 second')).rejects.toThrow();
});

test('had value: what a field held at some moment, now included', async () => {
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('overwrite the "Full name" Textbox with "Bo"');
  await pb('ensure the "Full name" Textbox had value "Ada" in the last 10 seconds');
  await pb('ensure the "Full name" Textbox had value "Bo"');
  await pb('ensure the "Full name" Textbox did not have value "Cy" in the last 10 seconds');
});
