// Required dropdowns check their options: at least these, in any order,
// or exactly these, in this order; the quotes decide the match mode, as everywhere.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('a dropdown has the options', async ({ page }) => {
  await page.setContent(
    '<label>Color <select><option>Red</option><option>Blue</option><option>  Light   Green </option></select></label>',
  );
  await pb(`ensure the "Color" Dropdown's options contain "Blue" and "Red"`);
  await pb(`ensure the "Color" Dropdown's options equal "Red" and "Blue" and "Light Green"`);
  await pb(`ensure the "Color" Dropdown's options are "Red" and "Blue" and "Light Green"`);
  await pb(`ensure the "Color" Dropdown's options contain "Purple" or "Red"`);
  await pb(`ensure the "Color" Dropdown's options contain none of ("Purple" and "Pink")`);
  await pb(`ensure the "Color" Dropdown's options loosely contain "red" and "light green"`);
  await pb(`ensure the "Color" Dropdown's options do not contain "Purple"`);
  await expect(
    pb(`ensure the "Color" Dropdown's options equal "Blue" and "Red" and "Light Green"`, {
      profile: { waitTime: 300 },
    }),
  ).rejects.toThrow(/they are "Red", "Blue", "Light Green"/);
  await expect(
    pb(`ensure the "Color" Dropdown's options contain "red" and "blue"`, { profile: { waitTime: 300 } }),
  ).rejects.toThrow(/they are "Red", "Blue", "Light Green"/);
});

test('there is no audit step: audits are a setting on blocks', async ({ page }) => {
  await page.setContent('<p>x</p>');
  await expect(pb('audit the page for "accessibility"')).rejects.toThrow(/cannot read "audit the page/);
});
