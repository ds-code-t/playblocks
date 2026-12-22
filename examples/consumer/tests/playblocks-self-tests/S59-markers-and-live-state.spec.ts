// Markers and live state: error, warning and info markers attached
// to a field are checkable; plain words (value, checked, filled) mean what a person sees now; the
// HTML attribute is named explicitly, under the hood, and allowed in human mode.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const FORM = `
  <form>
    <div><label for="e">Email</label><input id="e" aria-errormessage="em" aria-invalid="true">
      <span id="em">Email is required</span></div>
    <div><label for="p">Password</label><input id="p" aria-describedby="ph">
      <small id="ph" class="hint">At least 8 letters</small></div>
    <div><label for="n">Nickname</label><input id="n" value="Old">
      <div class="warning-text">Looks short</div></div>
    <div><label for="c">City</label><input id="c"></div>
    <label><input type="checkbox" checked> Terms</label>
  </form>`;

test('markers attached to a field', async ({ page }) => {
  await page.setContent(FORM);
  await pb(`ensure the "Email" Textbox's error is "Email is required"`);
  await pb(`ensure the "Password" Textbox's info contains "8 letters"`);
  await pb(`ensure the "Nickname" Textbox's warning is not empty`);
  await pb(`ensure the "City" Textbox's error is empty`);
  await expect(pb(`ensure the "City" Textbox's error is not empty`, { timeout: 500 })).rejects.toThrow(/it is empty/);
});

test('live state versus the HTML attribute', async ({ page }) => {
  await page.setContent(FORM);
  await pb('set the "Nickname" Textbox to "New"');
  await pb('click the "Terms" Checkbox');
  await pb('ensure the "Nickname" Textbox is "New"');
  await pb(`ensure the "Nickname" Textbox's "value" attribute is "Old"`);
  await pb('ensure the "Terms" Checkbox is unchecked');
  await pb(`ensure the "Terms" Checkbox's "checked" attribute exists`);
  await pb('enter "Paris" into the "City" Textbox');
  await pb('ensure the 1st filled Textbox is "New"');
  await pb('ensure an empty Textbox is ""');
});
