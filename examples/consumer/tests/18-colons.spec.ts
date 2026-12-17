// Colons: a colon passes what the phrase before it found as the context of what follows, the rest
// of the sentence or the steps nested under it; after an inline if it stretches the condition over
// the nested steps.
import { pb, test } from 'playblocks';

test('a colon mid-sentence: the rest of the sentence acts inside what was found', async () => {
  await pb('navigate to the "Kitchen" Page.');
  await pb('in the 3rd Row: click the "View" Button');
  await pb('ensure the "viewing A-2" Text is visible');
});

test('a colon at the end: the nested steps act inside it', async () => {
  await pb('navigate to the "Kitchen" Page.');
  await pb('in the 2nd Row:', async () => {
    await pb('click the "View" Button');
  });
  await pb('ensure the "viewing A-1" Text is visible');
});

test('a named selector that is a small flow, found by its key', async () => {
  await pb('navigate to the "Kitchen" Page.');
  await pb('in the 4th Row: click the @kitchen.viewButton');
  await pb('ensure the "viewing A-3" Text is visible');
});

test('a colon after an inline if: the nested steps stand under the same condition', async () => {
  await pb('navigate to the "Kitchen" Page.');
  await pb('save "Pro" as "plan", then save "none" as "seen"');
  await pb('if "{{plan}}" equals "Basic" then save "b" as "picked":', async () => {
    await pb('save "basic ran" to the test as "seen"');
  });
  await pb('ensure "{{seen}}" is "none"');
  await pb('if "{{plan}}" equals "Pro" then save "p" as "picked":', async () => {
    await pb('save "pro ran" to the test as "seen"');
  });
  await pb('ensure "{{seen}}" is "pro ran"');
});
