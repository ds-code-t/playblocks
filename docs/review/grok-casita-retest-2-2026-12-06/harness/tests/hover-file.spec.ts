// Part 3.1. No settle of our own: open, then hover File at once. Five separate tests.
import { pb, test } from 'playblocks';

for (const n of [1, 2, 3, 4, 5]) {
  test(`open Notepad then hover File (${n})`, async () => {
    await pb('open the "Notepad" App');
    await pb('hover over the "File" Menu item');
    await pb('close the App');
  });
}
