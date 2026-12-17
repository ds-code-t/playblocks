// Tense on checks: is and was. A flash is `was visible`; what is on the page now is `is visible`.
// Each is negatable, over the last phrase or a window of its own (`in the last 10 seconds`).
import { pb, test } from 'playblocks';

test('was visible: a status that changed, and one that was already there', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('click the "Flash" Button, then ensure the "Done" Text is visible');
  await pb('ensure the "Done" Text was visible');
  // Shown since the page loaded. Both tenses hold: it is visible, and it was.
  await pb('wait for 2 seconds');
  await pb('ensure the "Hover me" Button is visible');
  await pb('ensure the "Hover me" Button was visible');
});

test('was "x": what a field held at some moment, now included', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('set the "Full name" Textbox to "Bo"');
  await pb('in the last 10 seconds, ensure the "Full name" Textbox was "Ada"');
  await pb('ensure the "Full name" Textbox was "Bo"');
  await pb('in the last 10 seconds, ensure the "Full name" Textbox was not "Cy"');
});
