// Tense on checks (held 21:21): two tenses, is and was. `has appeared` and `has become` are gone.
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

test('was visible: a status that changed, and one that was already there', async () => {
  await pb('click the "Flash" Button, then ensure the "Done" Text is visible');
  await pb('ensure the "Done" Text was visible');
  // Shown since the page loaded. Both tenses hold: it is visible, and it was.
  await pb('wait for 2 seconds');
  await pb('ensure the "Hover me" Button is visible');
  await pb('ensure the "Hover me" Button was visible');
});

test('was "x": what a field held at some moment, now included', async () => {
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('set the "Full name" Textbox to "Bo"');
  await pb('in the last 10 seconds, ensure the "Full name" Textbox was "Ada"');
  await pb('ensure the "Full name" Textbox was "Bo"');
  await pb('in the last 10 seconds, ensure the "Full name" Textbox was not "Cy"');
});
