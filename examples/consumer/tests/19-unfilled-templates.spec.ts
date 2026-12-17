// Unfilled templates: a block can allow a missing reference to be sent as written.
import { pb, test } from 'playblocks';

test('a block can allow it', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Hi {{nobody2}}" into the "Full name" Textbox', { profile: { unresolved: 'allow' } });
  await pb('ensure the "Full name" Textbox is "Hi {{nobody2}}"', { profile: { unresolved: 'allow' } });
});
