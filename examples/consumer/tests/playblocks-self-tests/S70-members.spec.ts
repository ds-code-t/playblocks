// Members: the parts that a thing or a value names, read with a possessive (`the "Email" Textbox's
// label`, `"{{due}}" date's month`), with `its` and `their` for what the lines before are about, and
// with `whose` to find a thing by one. A value type right after a thing converts it and takes no possessive.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

const PAGE = `
  <title>Team</title>
  <form>
    <div><label for="name">Name</label><input id="name" value="Ada"></div>
    <div><input id="phone" aria-label="Phone" placeholder="Digits only"></div>
    <div><input id="search" placeholder="Search"></div>
    <div><label for="zip">Zip</label><input id="zip" value="1000" aria-invalid="true" aria-errormessage="zip-error">
      <span id="zip-error">Five digits, please</span></div>
    <div><label><input type="checkbox" checked> Terms</label></div>
    <div><label for="colour">Colour</label>
      <select id="colour"><option>Red</option><option selected>Blue</option><option>Green</option></select></div>
    <button type="button" id="save-all">Save all</button>
    <a href="/help">Help</a>
  </form>
  <table aria-label="People">
    <tr><th>Who</th><th>Since</th></tr>
    <tr><td>Ada</td><td>2026-12-24</td></tr>
    <tr><td>Bo</td><td>2025-01-31</td></tr>
  </table>`;

test('the members of a thing on the page', async ({ page }) => {
  await page.setContent(PAGE);
  // A label is the one tied to it, then its name for screen readers, then its placeholder.
  await pb(`ensure the "Name" Textbox's label is "Name"`);
  await pb(`ensure the "Digits only" Textbox's label is "Phone"`);
  await pb(`ensure the "Search" Textbox's label is "Search"`);
  await pb(`ensure the "Zip" Textbox's error is "Five digits, please"`);
  await pb(`ensure the "Name" Textbox's error is empty`);
  await pb(`ensure the "Colour" Dropdown's options are "Red" and "Blue" and "Green"`);
  await pb(`ensure the "Colour" Dropdown's options contain "Green"`);
  await pb(`ensure the "Help" Link's "href" attribute is "/help"`);
  await pb(`ensure the Buttons' labels contain "Save all"`);
  // A set of things has a count.
  await pb(`ensure the Rows' count in the "People" Table is 3`);
  await expect(pb(`ensure the "Name" Textbox's label is "Phone"`, { timeout: 500 })).rejects.toThrow(/"Name"/);
  // A type has the members it names, and no others: the line is refused before it runs.
  await expect(pb(`ensure the "Name" Textbox's options contain "Red"`)).rejects.toThrow(/no member options/);
});

test('its and their read a member of what the lines before are about', async ({ page }) => {
  await page.setContent(PAGE);
  await pb(`click the "Name" Textbox, then ensure its label is "Name"`);
  await pb(`ensure the Textboxes are visible, then ensure their count is 4`);
});

test('whose finds a thing by a member', async ({ page }) => {
  await page.setContent(PAGE);
  await pb(`set the Textbox whose label is "Name" to "Bo"`);
  await expect(page.locator('#name')).toHaveValue('Bo');
  await pb(`ensure exactly 1 Textbox whose error is not empty is visible`);
  await pb(`ensure the Textbox whose error contains "Five" is "1000"`);
  await pb(`click the Button whose name starts with "Save"`);
});

test('a value is what is in the field now, else the words drawn', async ({ page }) => {
  await page.setContent(PAGE);
  await pb(`set the "Name" Textbox to "Grace", then save the "Name" Textbox as "name"`);
  expect(resolve('{{name}}')).toBe('Grace');
  await pb(`save the "Terms" Checkbox as "terms"`);
  expect(resolve('{{terms}}')).toBe(true);
  await pb(`save the "Colour" Dropdown as "colour"`);
  expect(resolve('{{colour}}')).toBe('Blue');
  await pb(`save the "Colour" Dropdown's options as "colours"`);
  expect(resolve('{{$all(colours)}}')).toEqual(['Red', 'Blue', 'Green']);
  await pb(`save the "Save all" Button as "button"`);
  expect(resolve('{{button}}')).toBe('Save all');
  // A conversion turns the whole into a value, right after its noun.
  await pb(`ensure the 2nd Cell date in the Row containing "Ada" is after "2026-01-01" date`);
});

test("the Page's title and address, alone or by name", async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PLAYBLOCKS_DEMO_PORT}/index.html`);
  await pb(`save the title as "title"`);
  expect(resolve('{{title}}')).toBe(await page.title());
  await pb(`ensure the Page's title is "{{title}}"`);
  await pb(`ensure the url contains "index"`);
  await pb(`ensure the Page's url ends with "index.html"`);
});

test('the parts of a date, a time and an amount', async () => {
  await pb('set "due" to "2026-12-24"');
  await pb(`ensure "{{due}}" date's year is 2026`);
  await pb(`ensure "{{due}}" date's month is 12`);
  await pb(`ensure "{{due}}" date's day is 24`);
  await pb(`ensure "9:30 PM" time's hours is 21`);
  await pb(`ensure "9:30 PM" time's minutes is 30`);
  await pb(`ensure "21:05:10" time's seconds is 10`);
  await pb(`ensure "EUR 40" money's amount is 40`);
  await pb(`ensure "EUR 40" money's currency is "EUR"`);
});

test('the parts of a colour, an address on the web, a mail address and a path', async () => {
  await pb(`ensure "white" color's red is 255`);
  await pb(`ensure "white" color's green is 255`);
  await pb(`ensure "white" color's blue is 255`);
  await pb(`ensure "white" color's alpha is 1`);
  await pb(`ensure "white" color's hex is "#ffffff"`);
  await pb(`ensure "https://example.com/help?page=2" url's scheme is "https"`);
  await pb(`ensure "https://example.com/help?page=2" url's host is "example.com"`);
  await pb(`ensure "https://example.com/help?page=2" url's path is "/help"`);
  await pb(`ensure "https://example.com/help?page=2" url's query is "page=2"`);
  await pb(`ensure "ada@example.com" email's user is "ada"`);
  await pb(`ensure "ada@example.com" email's domain is "example.com"`);
  await pb(`ensure "uploads/report.pdf" path's kind is "relative"`);
  await pb(`ensure "uploads/report.pdf" path's folder is "uploads"`);
  await pb(`ensure "uploads/report.pdf" path's name is "report.pdf"`);
  await pb(`ensure "uploads/report.pdf" path's extension is "pdf"`);
});

test('the parts of a phone number and a postal address', async () => {
  await pb(`ensure "(602) 555-0143" phone's area-code is "602"`);
  await pb(`ensure "(602) 555-0143" phone's exchange is "555"`);
  await pb(`ensure "(602) 555-0143" phone's line is "0143"`);
  await pb(`ensure "10001-1234" zip-code's zip is "10001"`);
  await pb(`ensure "10001-1234" zip-code's plus-four is "1234"`);
  await pb(`ensure "10001" zip-code's state is "NY"`);
  await pb('set "home" to "200 W Washington St, Phoenix, AZ 85003"');
  await pb(`ensure "{{home}}" address's number is "200"`);
  await pb(`ensure "{{home}}" address's street is "W Washington St"`);
  await pb(`ensure "{{home}}" address's city is "Phoenix"`);
  await pb(`save "{{home}}" address's zip as "zip"`);
  expect(resolve('{{zip}}')).toBe('85003');
});
