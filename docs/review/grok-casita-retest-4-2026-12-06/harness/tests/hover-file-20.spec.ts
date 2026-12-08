// Part 3. Open Notepad fresh 20 times, then hover File at once. No settle of our own.
import { pb, test } from 'playblocks';

for (let n = 1; n <= 20; n++) {
  test(`open Notepad then hover File (${n})`, async () => {
    await pb('open the "Notepad" App');
    try {
      await pb('hover over the "File" Menu item');
    } finally {
      await pb('close the App').catch(() => {});
    }
  });
}
