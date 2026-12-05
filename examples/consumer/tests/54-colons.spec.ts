// Colons and periods (Dan, voice, 2026-12-04 13:48 to 13:55, locked): a colon passes what the phrase
// before it found as the element context of what follows, the rest of the sentence or the steps
// nested under it. Periods mean nothing; a stray one at the end is left out.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page.');
});

test('a colon mid-sentence: the rest of the sentence acts inside what was found', async () => {
  await pb('in the 3rd Row: click the "View" Button');
  await pb('ensure the "viewing A-2" Text is visible');
});

test('a colon at the end: the nested steps act inside it', async () => {
  await pb('in the 2nd Row:', async () => {
    await pb('click the "View" Button');
  });
  await pb('ensure the "viewing A-1" Text is visible');
});

test('a step that runs a flow takes no colon; a colon after a plain action is an error', async () => {
  await expect(pb('run "Greet":')).rejects.toThrow(/takes no colon/);
  await expect(pb('click the "View" Button:')).rejects.toThrow(/a colon goes after a phrase that finds something/);
});

test('a named selector that is a small flow, found by its key', async () => {
  await pb('in the 4th Row: click the @kitchen.viewButton');
  await pb('ensure the "viewing A-3" Text is visible');
});
