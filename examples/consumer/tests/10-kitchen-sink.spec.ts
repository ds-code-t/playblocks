// The kitchen sink: every kind of control the step language works with, on one page
// (site/kitchen.html). Each test reads like the steps a person would take.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

// Two tests for the form (R12-6: one long test on Windows came near its 30 s limit).
test('form controls: text, email, numbers, text areas', async () => {
  await pb('enter "Ada Lovelace" into the "Full name" Textbox');
  await pb('enter "ada@example.com" into the "Email" Textbox');
  await pb('enter "{{secret:alicePassword}}" into the "Password" Textbox');
  await pb('overwrite the "Quantity" Spinbutton with "3"');
  await pb('ensure the "Quantity" Spinbutton has value "3"');
  await pb('enter "Leave it at the door" into the "Notes" Textbox');
  await pb('ensure the "Notes" Textbox has value "Leave it at the door"');
});

test('form controls: selects, radios, checkboxes, switches, and sending the form', async () => {
  await pb('enter "Ada Lovelace" into the "Full name" Textbox');
  await pb('select "Large" from the "Size" Dropdown');
  await pb('ensure the "Size" Dropdown has value "Large"');
  await pb('select "Cheese", "Basil" from the "Toppings" Listbox');
  await pb('check the "Express" Radio');
  await pb('ensure the "Express" Radio is checked, then ensure the "Standard" Radio is unchecked');
  await pb('check the "Gift wrap" Checkbox');
  // Human mode names what a person sees (Dan, 2026-12-06): the switch shows "Dark"; its hidden
  // name "Dark mode" is for screen readers and full mode.
  await pb('click the "Dark" Switch');
  await pb('ensure the "Dark" Switch is checked');
  await pb('click the "Submit" Button');
  await pb('ensure the "submitted Ada Lovelace" Text is visible');
});

test('uploads, rich text, and a custom dropdown', async ({}, testInfo) => {
  mkdirSync(testInfo.outputDir, { recursive: true });
  const file = join(testInfo.outputDir, 'note.txt');
  writeFileSync(file, 'hello');
  await pb(`attach "${file.replace(/\\/g, '/')}" to the "Upload" Button`);
  await pb('ensure the "file: note.txt" Text is visible');
  await pb('click the "Rich text" Textbox, then type "Bold words"');
  await pb('ensure the "Rich text" Textbox has text "Bold words"');
  await pb('select "Pear" from the "Fruit" Combobox');
  await pb('ensure the "Fruit" Combobox has text "Pear"');
});

test('tables: a row by its text, positions, counts', async () => {
  await pb('ensure the number of Rows in the "Orders" Table is 4');
  await pb('click the "View" Button near "A-2"');
  await pb('ensure the "viewing A-2" Text is visible');
  await pb('click the last "View" Button in the "Orders" Table');
  await pb('ensure the "viewing A-3" Text is visible');
  // A Cell is called by its column header; the cells that show a word are found by what they hold.
  await pb('save the number of Cells with the text "open" as "openCount"');
  await pb('ensure "{{openCount}}" equals 2');
});

test('dialogs: alerts, confirms, and a modal', async () => {
  await pb('click the "Alert me" Button');
  await pb('ensure the Dialog says "Saved!"');
  await pb('click the "Confirm me" Button and accept the Dialog');
  await pb('ensure the "yes" Text is visible');
  await pb('click the "Open modal" Button');
  await pb('ensure the "Settings" Dialog is visible');
  await pb('click the "Close settings" Button');
  await pb('ensure the "modal closed" Text is visible');
});

test('frames and shadow DOM', async () => {
  await pb('in the "Payment" Frame, enter "4242" into the "Card" Textbox, then click the "Pay" Button');
  await pb('in the "Payment" Frame, ensure the "paid" Text is visible');
  // Inside a custom element's own (open) shadow root.
  await pb('click the "Count" Button, then click the "Count" Button');
  await pb('ensure the "count 2" Text is visible');
});

test('tabs on the page and browser tabs', async () => {
  await pb('click the "Billing" Tab');
  await pb('ensure the "Billing panel" Text is visible, then ensure the "Profile panel" Text is hidden');
  await pb('click the "Open second page" Link, then switch to the new Tab');
  await pb('ensure the title is "Second page"');
  await pb('close the Tab');
  await pb('ensure the title is "Kitchen sink"');
});

test('loading, drag and drop, hover', async () => {
  await pb('click the "Load report" Button');
  await pb('wait for loading to finish');
  await pb('ensure the "report ready" Text is visible');
  await pb('drag the "Card A" Text to the "Done" Region');
  await pb('ensure the "Done" Region has text "dropped"');
  await pb('hover over the "Hover me" Button');
  await pb('ensure the "Tooltip shown" Text is visible');
  expect(true).toBe(true);
});
