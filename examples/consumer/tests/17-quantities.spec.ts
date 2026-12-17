// How many: element types answer to their aliases and declared plurals; with no position, the
// first match in reading order.
import { pb, test } from 'playblocks';

test('one name for a type, its aliases and declared plurals; the first match when there are several', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('ensure the Radio Button is checked');
  await pb('ensure Radio Buttons are visible');
  await pb('click the Tab');
  await pb('ensure the Tab is selected');
});
