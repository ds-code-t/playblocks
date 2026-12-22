// Required dropdowns check their options: at least these, in any order,
// or exactly these, in this order; the quotes decide the match mode, as everywhere.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('a dropdown has the options', async ({ page }) => {
  await page.setContent(
    '<label>Color <select><option>Red</option><option>Blue</option><option>  Light   Green </option></select></label>',
  );
  await pb('ensure the "Color" Dropdown options contain "Blue" and "Red"');
  await pb('ensure the "Color" Dropdown options equal "Red" and "Blue" and "Light Green"');
  await pb('ensure the "Color" Dropdown options are "Red" and "Blue" and "Light Green"');
  await pb('ensure the "Color" Dropdown options contain "Purple" or "Red"');
  await pb('ensure the "Color" Dropdown options contain none of ("Purple" and "Pink")');
  await pb('ensure the "Color" Dropdown options loosely contain "red" and "light green"');
  await pb('ensure the "Color" Dropdown options do not contain "Purple"');
  await expect(
    pb('ensure the "Color" Dropdown options equal "Blue" and "Red" and "Light Green"', {
      profile: { waitTime: 300 },
    }),
  ).rejects.toThrow(/it has \["Red","Blue","  Light   Green "\]|it has/);
  await expect(
    pb('ensure the "Color" Dropdown options contain "red" and "blue"', { profile: { waitTime: 300 } }),
  ).rejects.toThrow(/does not have the options/);
});

test('there is no audit step: audits are a setting on blocks', async ({ page }) => {
  await page.setContent('<p>x</p>');
  await expect(pb('audit the page for "accessibility"')).rejects.toThrow(/cannot read "audit the page/);
});
