// Part 3.2. Wrong case in double quotes fails after the step timeout. Single quotes ignore case.
import { pb, test } from 'playblocks';

test('hover Text Editor in double quotes', async () => {
  await pb('open the "Notepad" App');
  try {
    await pb('hover over the "Text Editor" Textbox');
  } finally {
    await pb('close the App').catch(() => {});
  }
});

test('hover Text Editor in single quotes', async () => {
  await pb('open the "Notepad" App');
  await pb("hover over the 'Text Editor' Textbox");
  await pb('close the App');
});
