// Settings for a block of steps: the normal joiner drops focus after a text field, the chained
// joiner keeps it; a setting given by a reference, and read by one.
import { pb, profile, test } from 'playblocks';

test('focus: the normal joiner drops it after a text field, the chained joiner keeps it', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada" into the "Full name" Textbox, then ensure the "Full name" Textbox is not focused');
  await pb('enter "Ada" into the "Full name" Textbox; ensure the "Full name" Textbox is focused');
  await pb('enter "Bo" into the "Full name" Textbox, then ensure the "Full name" Textbox is focused', {
    profile: { focus: { normal: 'never' } },
  });
});

test('a setting may be given by a reference, and a step may read the setting in force', async () => {
  await pb('save "4 seconds" as "patience"');
  // Filled once, when the block that sets it starts, and read as what the setting takes.
  profile({ waitTime: '{{patience}}' });
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "{{settings: waitTime}}" into the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox is "4000"');
  // A block inside may build on the one above it.
  await pb('ensure "{{settings: waitTime}}" is "8000"', {
    profile: { waitTime: '{{settings: (waitTime * 2)}}' },
  });
  await pb('ensure "{{settings: level}}" is "isolated"');
});
