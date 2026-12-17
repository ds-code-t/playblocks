// Settings for a block of steps: the normal joiner drops focus after a text field, the chained
// joiner keeps it.
import { pb, test } from 'playblocks';

test('focus: the normal joiner drops it after a text field, the chained joiner keeps it', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada" into the "Full name" Textbox, then ensure the "Full name" Textbox is not focused');
  await pb('enter "Ada" into the "Full name" Textbox; ensure the "Full name" Textbox is focused');
  await pb('enter "Bo" into the "Full name" Textbox, then ensure the "Full name" Textbox is focused', {
    profile: { focus: { normal: 'never' } },
  });
});
