// Every kind of thing a step can name that the other tests do not: fields, tables, trees, panels,
// messages. Each is found as a person would name it, and a check that must not hold says so.
import { expect } from '@playwright/test';
import { pb, registerCategory, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  void page;
  await pb('navigate to the "Element types" Page');
});

test('fields: a Textarea, a Searchbox, a Password Box, a Toggle', async ({ page }) => {
  await pb('enter "Ring twice" into the "Notes" Textarea, then ensure the "Notes" Textarea is "Ring twice"');
  await pb('enter "shoes" into the Searchbox, then ensure the "Find" Searchbox is "shoes"');
  await pb('enter "pa55" into the Password Box');
  expect(await page.locator('#secret').inputValue()).toBe('pa55');
  await pb('ensure the "Dark mode" Toggle is unchecked');
  await pb('click the "Dark mode" Toggle, then ensure it is checked');
});

test('fields: every Input of a form, the Active Element, a Field by its label, the Submit Button', async () => {
  await pb('ensure every Input in the "Delivery" Form is enabled');
  await expect(pb('ensure no Input in the "Delivery" Form is enabled', { timeout: 500 })).rejects.toThrow();
  await pb('click the "Email address" Textbox, then ensure the Active Element is the "Email address" Textbox');
  await expect(pb('ensure the Active Element is the "Notes" Textarea', { timeout: 500 })).rejects.toThrow();
  await pb('enter "ada@example.com" into the "Email address" Field');
  await pb('ensure the "Email address" Field is "ada@example.com"');
  await pb('ensure the Label of the "Secret" Textbox contains "Secret"');
  await pb('click the Submit Button, then ensure the "order sent" Text is visible');
});

test('controls: a Toolbar, a Menu, an Expander, a pressed and an unpressed Button', async () => {
  await pb('ensure the "Bold" Button is unpressed');
  await pb('in the Toolbar, click the "Bold" Button');
  await pb('ensure the "Bold" Button is pressed, then ensure the "Italic" Button is unpressed');
  await expect(pb('ensure the "Bold" Button is unpressed', { timeout: 500 })).rejects.toThrow(/is not unpressed/);
  await pb('in the "File" Menu, click the "Open" Menu Item');
  await pb('ensure the "file opened" Text is visible');
  await pb('click the "Details" Expander, then ensure the "Details" Expander is expanded');
});

test('links: a Navigation, a Pagination', async () => {
  await pb('in the "Main" Navigation, click the "Orders" Link, then ensure the url ends with "#orders"');
  await pb('click the "Next" Link in the Pagination, then ensure the url ends with "#next"');
});

test('parts that open and close: a Tree Item, an Expandable Section by its Expandable Header', async () => {
  await pb('ensure the "Folders" Tree contains "Pictures"');
  await pb('in the Tree, expand the "Documents" Tree Item, then ensure the "Documents" Tree Item is expanded');
  await pb('expand the "Returns" Expandable Section, then ensure the "Returns" Expandable Section is expanded');
  await pb('click the "Returns" Expandable Header, then ensure the "Returns" Expandable Section is collapsed');
});

test('the panel of a tab: a Tabpanel', async () => {
  await pb('ensure the "Billing" Tabpanel contains "Invoices"');
  await expect(pb('ensure the "Billing" Tabpanel contains "Usage"', { timeout: 500 })).rejects.toThrow(
    /Invoices are here/,
  );
});

test('tables: a Grid, its Header Row, a Row Header, a Column', async () => {
  await pb('ensure the "Prices" Grid contains "Q2"');
  await pb('ensure the Cell in the 2nd Row of the Grid is "10"');
  await pb('ensure the Header Row of the "Prices" Grid contains "Quarter"');
  await pb('ensure the Header Row of the "Prices" Grid does not contain "10"');
  await pb('ensure the "May" Row Header exists');
  await expect(pb('ensure the "June" Row Header exists', { timeout: 500 })).rejects.toThrow();
  await pb('ensure the "Days" Column Header is displayed');
  await pb('ensure every Cell in the "Days" Column is greater than 27');
  await expect(pb('ensure every Cell in the "Days" Column is greater than 30', { timeout: 500 })).rejects.toThrow();
});

test('tables: what filters and sorts them', async ({ page }) => {
  await pb('enter "Q2" into the Header Filter');
  expect(await page.locator('#filter').inputValue()).toBe('Q2');
  await pb('click the Sort Control, then ensure the "sorted by price" Text is visible');
});

test('bars with no words on them: a Progressbar and a Slider hold their number', async () => {
  await pb('ensure the "Upload" Progressbar is "60", then ensure the "Upload" Progressbar is greater than 50');
  await expect(pb('ensure the "Upload" Progressbar is "61"', { timeout: 500 })).rejects.toThrow(/is "60", not "61"/);
  await pb('ensure the "Volume" Slider is "20"');
});

test('tables: the title of a row written as a header cell is a Row Header', async () => {
  await pb('ensure the "Q1" Row Header exists, then ensure the "Quarter" Column Header exists');
  await expect(pb('ensure the "Q1" Column Header exists', { timeout: 500 })).rejects.toThrow(/nothing matches it/);
  await expect(pb('ensure the "Quarter" Row Header exists', { timeout: 500 })).rejects.toThrow(/nothing matches it/);
});

test('tables: a Column by its title, a button or not, and every Cell of one', async () => {
  await pb('ensure the 1st "Price" Column is "10", then ensure the 2nd "Price" Column is "20"');
  await pb('ensure every Cell of the "Days" Column is greater than 27');
  await expect(pb('ensure every Cell of the "Days" Column is greater than 30', { timeout: 500 })).rejects.toThrow(
    /1 of 2/,
  );
});

test("tables: what sorts and filters a column is called by the column's title", async ({ page }) => {
  await pb('click the "Price" Sort Control, then ensure the "sorted by price" Text is visible');
  await expect(pb('click the "Quarter" Sort Control', { timeout: 500 })).rejects.toThrow(/no Sort Control is called/);
  await pb('enter "Q2" into the "Quarter" Header Filter');
  expect(await page.locator('#filter').inputValue()).toBe('Q2');
});

test('boxes: a Card, a List Item, an Image, a Progressbar that says its number', async () => {
  await pb('in the Card containing "Blue Hat", click the "Buy" Button');
  await pb('ensure the "added hat" Text is visible');
  await pb('ensure the 3rd List Item in the "Basket" List contains "Eggs"');
  await pb('ensure the "Logo" Image is displayed');
  await pb('ensure the "Backup" Progressbar is "40%"');
});

test('messages: one of each kind, and each only its own', async () => {
  await pb('ensure the 1st Error Banner contains "Payment declined"');
  await pb('ensure the Warning Banner contains "expires"');
  await pb('ensure the Info Banner contains "maintenance"');
  await pb('ensure the Success Banner contains "Saved"');
  await expect(pb('ensure the Success Banner contains "declined"', { timeout: 500 })).rejects.toThrow(
    /Saved your address/,
  );
});

test('messages beside a field: an Error, an Info, a Warning; and an Alert', async () => {
  await pb('ensure the Alert contains "Session ends in 1 minute"');
  await pb('ensure the Error near the "Email address" Textbox contains "required"');
  await pb('ensure the Info near the "New password" Textbox contains "8 characters"');
  await pb('ensure the Warning near the "Offer" Text contains "expires soon"');
});

test('what shows for a moment: a Tooltip, a Toast', async () => {
  await pb('ensure no Tooltip is displayed');
  await pb('hover over the "VAT" Button, then ensure the Tooltip contains "VAT included"');
  await pb('ensure no Toast is displayed');
  await pb('click the "Copy the code" Button, then ensure the Toast contains "Copied"');
});

test('what stays until it is closed: a Popup, a Window', async () => {
  await pb('click the "Ask me" Button, then ensure the "Confirm" Popup contains "Delete the order?"');
  await pb('ensure the "Confirm" Window is displayed');
  await pb('click the Close Button in the "Confirm" Dialog, then ensure no "Confirm" Popup is displayed');
});

test("a project's own types: a Header, a Footer, a Record, an Address, a Price, a Status", async () => {
  registerCategory('Header', { query: 'css=header' });
  registerCategory('Footer', { query: 'css=footer' });
  registerCategory('Record', { query: 'css=.record' });
  registerCategory('Address', { query: 'css=.record address' });
  registerCategory('Price', { query: 'css=.record .price' });
  registerCategory('Status', { query: 'css=.record .status' });
  await pb('ensure the Header contains "Shop", then ensure the Footer contains "Contact"');
  await pb('ensure the Address contains "Main Street"');
  await pb('ensure the Price is "$40", then ensure the Status is "Shipped"');
  await expect(pb('ensure the Status is "Lost"', { timeout: 500 })).rejects.toThrow(/Shipped/);
  await pb('click the "Order" Record, then ensure the "order opened" Text is visible');
});

test('a date entered into a Date Box is the date it holds, however it is written', async ({ page }) => {
  await pb('enter "2026-12-24" into the "Delivery" Date Box');
  expect(await page.locator('#when').inputValue()).toBe('2026-12-24');
  await pb('set the "Delivery" Date Box to "13/01/2027", then ensure the "Delivery" Date Box is "2027-01-13"');
  await pb('clear the "Delivery" Date Box');
  expect(await page.locator('#when').inputValue()).toBe('');
  await expect(pb('enter "next week" into the "Delivery" Date Box')).rejects.toThrow(/cannot be read as date/);
});

test('a Slider is set to a number', async ({ page }) => {
  await pb('set the "Volume" Slider to "80"');
  expect(await page.locator('#volume').inputValue()).toBe('80');
  await expect(pb('set the "Volume" Slider to "500"')).rejects.toThrow(/the slider/);
});
