// Commas (Dan, 2026-12-03, locked): a comma ends a phrase, and a phrase with no verb of its own
// carries the verb before it. Two checks run together with "and" and no comma is an error that
// says where the comma goes.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('the verb carries over after a comma', async ({ page }) => {
  await page.setContent(
    '<label><input type="checkbox" checked> Terms</label> <button>Pay</button> <button onclick="this.textContent=\'B done\'">B</button>',
  );
  await pb('ensure the "Terms" Checkbox is checked, then ensure the "Pay" Button is enabled');
  await pb('click the "B" Button, then ensure the "B done" Button is visible, then ensure the "Pay" Button is visible');
  await expect(pb('ensure the "Pay" Button is visible, then ensure the "Nope" Button is visible', { settings: { waitTime: 300 } })).rejects.toThrow();
});

test('a missing comma is an error with the fix', async () => {
  await expect(pb('ensure the "Terms" Checkbox is checked and the "Pay" Button is enabled')).rejects.toThrow(
    // The grammar names the word, and offers the line with the comma as the fix.
    /"and" cannot stand here/,
  );
});
