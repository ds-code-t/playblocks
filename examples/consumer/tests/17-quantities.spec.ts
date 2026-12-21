// How many: element types answer to their aliases and declared plurals; `a` takes the first match
// in reading order, and `the` is the one meant.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('one name for a type, its aliases and declared plurals; a takes the first that fits, the the one meant', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('ensure a Radio Button is checked');
  await pb('ensure Radio Buttons are visible');
  await pb('click a Tab');
  await pb('ensure the 1st Tab is selected');
  // `the` is the one meant: where several fit, the step stops and says how many.
  await expect(pb('click the Tab', { timeout: 500 })).rejects.toThrow(/elements match Tab/);
});
