// Colons and periods: a colon passes what the phrase
// before it found as the element context of what follows, the rest of the sentence or the steps
// nested under it; after a phrase an inline if guards, it stretches that condition over the nested
// steps. Periods mean nothing; a stray one at the end is left out.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page.');
});

test('a step that runs a flow takes no colon; a colon after a plain action is an error', async () => {
  await expect(pb('run "Greet":')).rejects.toThrow(/takes no colon/);
  await expect(pb('click the "View" Button:')).rejects.toThrow(/a colon goes after a phrase that finds something/);
});
