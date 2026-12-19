// The kitchen sink: every kind of control the step language works with, on one page
// (site/kitchen.html). Each test reads like the steps a person would take.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('uploads, rich text, and a custom dropdown', async ({}, testInfo) => {
  mkdirSync(testInfo.outputDir, { recursive: true });
  const file = join(testInfo.outputDir, 'note.txt');
  writeFileSync(file, 'hello');
  await pb(`attach "${file.replace(/\\/g, '/')}" to the "Upload" File Upload`);
  await pb('ensure the "file: note.txt" Text is visible');
  await pb('click the "Rich text" Textbox, then enter "Bold words"');
  await pb('ensure the "Rich text" Textbox is "Bold words"');
  await pb('select "Pear" from the "Fruit" Combobox');
  await pb('ensure the "Fruit" Combobox is "Pear"');
});

test('loading, drag and drop, hover', async () => {
  await pb('click the "Load report" Button');
  await pb('wait for the Loading');
  await pb('ensure the "report ready" Text is visible');
  await pb('drag the "Card A" Drag Handle to the "Done" Region');
  await pb('ensure the "Done" Region is "dropped"');
  await pb('hover over the "Hover me" Button');
  await pb('ensure the "Tooltip shown" Text is visible');
  expect(true).toBe(true);
});
