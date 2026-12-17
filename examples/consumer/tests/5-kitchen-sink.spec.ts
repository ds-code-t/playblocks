// The kitchen sink: every kind of control the step language works with, on one page
// (site/kitchen.html). Each test reads like the steps a person would take.
import { pb, test } from 'playblocks';

// Two tests for the form (R12-6: one long test on Windows came near its 30 s limit).
test('form controls: text, email, numbers, text areas', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada Lovelace" into the "Full name" Textbox');
  await pb('enter "ada@example.com" into the "Email" Textbox');
  await pb('enter "{{secret:alicePassword}}" into the "Password" Textbox');
  await pb('set the "Quantity" Spinbutton to "3"');
  await pb('ensure the "Quantity" Spinbutton is "3"');
  await pb('enter "Leave it at the door" into the "Notes" Textbox');
  await pb('ensure the "Notes" Textbox is "Leave it at the door"');
});

test('form controls: selects, radios, checkboxes, switches, and sending the form', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada Lovelace" into the "Full name" Textbox');
  await pb('select "Large" from the "Size" Dropdown');
  await pb('ensure the "Size" Dropdown is "Large"');
  await pb('select "Cheese" and "Basil" from the "Toppings" Listbox');
  await pb('click the "Express" Radio');
  await pb('ensure the "Express" Radio is checked, then ensure the "Standard" Radio is unchecked');
  await pb('click the "Gift wrap" Checkbox');
  // Human mode names what a person sees: the switch shows "Dark"; its hidden
  // name "Dark mode" is for screen readers and full mode.
  await pb('click the "Dark" Switch');
  await pb('ensure the "Dark" Switch is checked');
  await pb('click the "Submit" Button');
  await pb('ensure the "submitted Ada Lovelace" Text is visible');
});

test('tables: a row by its text, positions, counts', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('ensure the Rows count in the "Orders" Table is 4');
  await pb('click the "View" Button near the "A-2" Element');
  await pb('ensure the "viewing A-2" Text is visible');
  await pb('click the last "View" Button in the "Orders" Table');
  await pb('ensure the "viewing A-3" Text is visible');
  // A Cell is called by its column header; the cells that show a word are found by what they hold.
  await pb('save (the Cells with a text equaling "open") count as "openCount"');
  await pb('ensure "{{openCount}}" equals 2');
});

test('dialogs: alerts, confirms, and a modal', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('click the "Alert me" Button');
  await pb('ensure the Dialog is "Saved!"');
  await pb('click the "Confirm me" Button and accept the Dialog');
  await pb('ensure the "yes" Text is visible');
  await pb('click the "Open modal" Button');
  await pb('ensure the "Settings" Dialog is visible');
  await pb('click the "Close settings" Button');
  await pb('ensure the "modal closed" Text is visible');
});

test('frames and shadow DOM', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('in the "Payment" Frame, enter "4242" into the "Card" Textbox, then click the "Pay" Button');
  await pb('in the "Payment" Frame, ensure the "paid" Text is visible');
  // Inside a custom element's own (open) shadow root.
  await pb('click the "Count" Button, then click the "Count" Button');
  await pb('ensure the "count 2" Text is visible');
});

test('tabs on the page and browser tabs', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('click the "Billing" Tab');
  await pb('ensure the "Billing panel" Text is visible, then ensure the "Profile panel" Text is hidden');
  await pb('click the "Open second page" Link, then switch to the new Tab');
  await pb('ensure the title is "Second page"');
  await pb('close the Tab');
  await pb('ensure the title is "Kitchen sink"');
});
