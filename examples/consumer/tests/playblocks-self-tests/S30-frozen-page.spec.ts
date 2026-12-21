// The kept page: each element action keeps the page it acts on as a frame of the run record (the
// page's tree, with the style sheets and pictures a drawing of it needs, read from outside), never in
// the project. checkPage compares the page now with a Frozen Page saved in the project, by meaning.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { checkPage, pb, test } from 'playblocks';

test('each element action keeps the page it acts on, values and all', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('click the "More details" Button');
  // The pages go to the run record when the attempt ends, the page before the click with what was
  // typed (the demo's own check reads them there, src/config/consumer.e2e.ts). A run writes nothing
  // into the project.
  expect(existsSync(join('frozen', 'tests'))).toBe(false);
});

test('check the frozen page: alike by meaning, with a closeness', async ({ page }) => {
  await pb('navigate to the "Kitchen" Page');
  // The first check saves the page under its name; later checks compare with it.
  await checkPage('kitchen', { closeness: 0.9 });
  await checkPage('kitchen', { closeness: 0.9 });
  // Take a few controls away: a strict check fails and says what is missing; a loose one passes.
  await page.evaluate(() => {
    for (const b of Array.from(document.querySelectorAll('button')).slice(0, 6)) b.remove();
  });
  await expect(checkPage('kitchen', { closeness: 0.99 })).rejects.toThrow(/% alike .*missing: .*button "Submit"/);
  await checkPage('kitchen', { closeness: 0.5 }, async () => {
    // Steps inside run after the check, on the assumption it makes.
    await pb('ensure the "Full name" Textbox is visible');
  });
  expect(existsSync(join('frozen', 'kitchen', 'frames'))).toBe(true);
});
