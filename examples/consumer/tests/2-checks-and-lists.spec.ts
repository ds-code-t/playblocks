// Lists in a check: all of (...) and any of (...) apply the check to every item, or to any.
import { pb, test } from 'playblocks';

test('explicit lists: all of (...) and any of (...)', async () => {
  await pb('navigate to the "Home" Page');
  await pb('ensure all of (the "Save" Button and the "Cancel" Button) are visible');
  await pb('ensure any of (the "Delete" Button and the "Save" Button) are visible');
});
