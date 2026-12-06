// Markers and live state (Dan, 2026-12-06 01:47, call 19): error, warning and info markers attached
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
  await pb('ensure the "Email" Textbox has an error "is required"');
  await pb('ensure the "Password" Textbox has info "8 letters"');
  await pb('ensure the "Nickname" Textbox has a warning');
  await pb('ensure the "City" Textbox has no error');
  await expect(pb('ensure the "City" Textbox has an error', { timeout: 500 })).rejects.toThrow(/has no error/);
});

test('live state versus the HTML attribute', async ({ page }) => {
  await page.setContent(FORM);
  await pb('overwrite the "Nickname" Textbox with "New"');
  await pb('click the "Terms" Checkbox');
  await pb('ensure the "Nickname" Textbox has value "New"');
  await pb('ensure the "Nickname" Textbox has the value attribute "Old"');
  await pb('ensure the "Terms" Checkbox is unchecked');
  await pb('ensure the "Terms" Checkbox has the checked attribute');
  await pb('enter "Paris" into the "City" Textbox');
  await pb('ensure the 1st filled Textbox has value "New"');
  await pb('ensure the empty Textbox has value ""');
});
