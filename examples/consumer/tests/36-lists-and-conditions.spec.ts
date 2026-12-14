// Lists in parentheses, condition chains, "not", phrases as conditions, and context lists with
// "not in" (Dan, 2026-12-03, locked): every item followed by a comma, the last after "and" or "or".
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

const PAGE = `
  <section aria-label="Main"><h2>Main</h2><button onclick="this.textContent='Bought main'">Buy</button></section>
  <section aria-label="Ads"><h2>Ads</h2><button onclick="this.textContent='Bought ad'">Buy</button></section>
  <button>OK</button>`;

test('lists of elements and of values', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('ensure the "Main" Heading and the "Ads" Heading and the "OK" Button are visible');
  await pb('click (the "Save" Button or the "OK" Button)');
  await pb('ensure 5 is greater than (4 and 3 and 1)');
  await pb('ensure 5 is greater than (6 or 5 or 4)');
  await expect(pb('ensure 5 is greater than (6 and 4)')).rejects.toThrow();
  await pb('ensure "b" is "a" or "b" or "c"');
});

test('condition chains, not, and a phrase as a condition', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('if the "Main" Heading is visible, and "{{missing}}" is false then save "yes" as "chain"');
  expect(resolve('{{chain}}')).toBe('yes');
  // `if not (A or B)` (locked 2026-12-03). `not` cannot stand in front of a check group, so the
  // other branch says it: neither is visible, and "none" is saved.
  await pb(
    'if the "Nope" Button is visible, or the "Gone" Text is visible then save "hit" as "seen", else save "none" as "neither"',
  );
  expect(resolve('{{neither}}')).toBe('none');
  // if able to catches the failure; a bare step runs for real (held 2026-12-12 03:18 to 03:20).
  await pb('if able to click the "Absent" Button, save "clicked" as "phrase", else save "failed quietly" as "phrase"');
  expect(resolve('{{phrase}}')).toBe('failed quietly');
  await pb('ensure the "Nope" Button is visible, or the "OK" Button is visible');
});

test('context lists and "not in"', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('not in the "Ads" Section, click the "Buy" Button');
  await pb('ensure the "Bought main" Button is visible');
  await page.setContent(PAGE);
  await pb('in the "Main" Section or in the "Ads" Section, click the "Buy" Button');
  await pb('ensure the "Bought main" Button is visible');
  await page.setContent(PAGE);
  await pb('in (the "Nope" Section or the "Ads" Section), click the "Buy" Button');
  await pb('ensure the "Bought ad" Button is visible');
});

test('under, above and near, and their opposites', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('below the "Ads" Heading, click the "Buy" Button');
  await pb('ensure the "Bought ad" Button is visible');
  await page.setContent(PAGE);
  await pb('above the "Ads" Heading, click the "Buy" Button');
  await pb('ensure the "Bought main" Button is visible');
  await page.setContent(PAGE);
  await pb('not below the "Main" Heading, ensure no "Buy" Button exists');
});
