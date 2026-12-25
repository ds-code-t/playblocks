// Mismatch 4. Double-quoted "Text Editor" on a fresh Notepad, five times. No settle of our own.
import { pb, test } from 'playblocks';

for (const n of [1, 2, 3, 4, 5]) {
  test(`hover Text Editor in double quotes (${n})`, async () => {
    await pb('open the "Notepad" App');
    try {
      await pb('hover over the "Text Editor" Textbox');
    } finally {
      await pb('close the App').catch(() => {});
    }
  });
}
