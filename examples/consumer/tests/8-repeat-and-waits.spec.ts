// A wait that ends on time, and the chained joiner.
import { pb, test } from 'playblocks';

test('a wait with "or N seconds" ends on either and never fails', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('wait for the "Never shown" Text or 1 second, then save it as "seen"');
  await pb('ensure "{{seen}}" is "false"');
  await pb('wait for the "Kitchen sink" Heading or 5 seconds, then save it as "seen"');
  await pb('ensure "{{seen}}" is "true"');
  // A limit with `or` ends the repeat quietly. The safety limit, with no `or`, still throws.
  await pb(`until the "Never shown" Text is visible, or the Step's duration is greater than 1 second then wait for 1 second`);
});

test('the chained joiner runs the next phrase at once and keeps focus', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('click the "Full name" Textbox; enter "Grace"; press "End"');
  await pb('ensure the "Full name" Textbox is "Grace"');
});
