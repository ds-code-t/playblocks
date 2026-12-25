// Part 2. Five failing Notepad clicks. Timeout 1000 ms, as in the round 4 command.
// No settle of our own. Close the window even when the click fails.
import { pb, test } from 'playblocks';

for (const n of [1, 2, 3, 4, 5]) {
  test(`click Nothing here in Notepad (${n})`, async () => {
    await pb('open the "Notepad" App');
    try {
      await pb('click the "Nothing here" Button', { timeout: 1000 });
    } finally {
      await pb('close the App').catch(() => {});
    }
  });
}
