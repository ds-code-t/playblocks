// Required dropdowns check their options (Dan, 2026-12-03, locked): at least these, in any order,
// or exactly these, in this order; the quotes decide the match mode, as everywhere.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('a dropdown has the options', async ({ page }) => {
  await page.setContent(
    '<label>Color <select><option>Red</option><option>Blue</option><option>  Light   Green </option></select></label>',
  );
  await pb('ensure the "Color" Dropdown has the options ("Blue", and "Red")');
  await pb('ensure the "Color" Dropdown has exactly the options ("Red", "Blue", and "Light Green")');
  await pb("ensure the \"Color\" Dropdown has the options ('red', and 'light green')");
  await pb('ensure the "Color" Dropdown does not have the options "Purple"');
  await expect(
    pb('ensure the "Color" Dropdown has exactly the options ("Blue", "Red", and "Light Green")', {
      settings: { waitTime: 300 },
    }),
  ).rejects.toThrow(/it has \["Red","Blue","  Light   Green "\]|it has/);
  await expect(
    pb('ensure the "Color" Dropdown has the options ("red", and "blue")', { settings: { waitTime: 300 } }),
  ).rejects.toThrow(/does not have the options/);
});

test('there is no audit step: audits are a setting on blocks (Phase 58)', async ({ page }) => {
  await page.setContent('<p>x</p>');
  await expect(pb('audit the page for "accessibility"')).rejects.toThrow(/no "audit the page" step/);
});
