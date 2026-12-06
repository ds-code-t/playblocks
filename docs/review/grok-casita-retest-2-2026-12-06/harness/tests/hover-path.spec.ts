// Part 3.3. Three hovers, no settle. The cursor sampler runs outside this file.
import { pb, test } from 'playblocks';

test('File, Edit horizontally first, Text editor vertically first', async () => {
  await pb('open the "Notepad" App');
  await pb('hover over the "File" Menu item');
  await pb('hover over the "Edit" Menu item horizontally first');
  await pb('hover over the "Text editor" Textbox vertically first');
  await pb('close the App');
});
