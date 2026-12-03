// Screen blocks (Phase 53): steps written against a picture of the page. The first run records the
// picture and the elements each step acts on (screens/<name>/); later runs check that every step
// still acts on the same element, and, by the look setting, where it is and how the page looks.
import { rmSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, screen, test } from 'playblocks';

const FORM = (swap = false) => `
<h1>Open account</h1>
<label>Account number <input id="acct"></label>
<label>Branch <select id="branch"><option>Mesa</option><option>Tempe</option></select></label>
${swap ? '<button id="cancel">Open</button><button id="open">Cancel</button>' : '<button id="open">Open</button><button id="cancel">Cancel</button>'}`;

const fill = () =>
  screen(
    'Open account',
    async () => {
      await pb('enter "10442" into the "Account number" Textbox');
      await pb('select "Tempe" from the "Branch" Dropdown');
      await pb('click the "Open" Button');
    },
    { look: 'layout' },
  );

test.describe.serial('a screen block', () => {
  test.beforeAll(() => rmSync('screens/Open-account', { recursive: true, force: true }));

  test('the first run records the picture and the elements', async ({ page }) => {
    await page.setContent(FORM());
    expect(await fill()).toBe(true);
  });

  test('a later run checks the steps still act on the same elements', async ({ page }) => {
    await page.setContent(FORM());
    expect(await fill()).toBe(true);
  });

  test('a step that now finds a different element fails, naming both', async ({ page }) => {
    await page.setContent(FORM(true));
    await expect(fill()).rejects.toThrow(/now finds <button #cancel> "Open", not the <button #open> "Open"/);
  });

  test('an element that moved too far fails with "layout"', async ({ page }) => {
    await page.setContent(FORM().replace('<h1>', '<div style="height:300px"></div><h1>'));
    await expect(fill()).rejects.toThrow(/moved \d+ px/);
  });
});
