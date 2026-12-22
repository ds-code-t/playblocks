// Values read as what they are: money with its sign or code, sizes, lengths, shares, colours, dates,
// times, and the kinds a text can hold. Each amount is compared in more than one unit, and a check
// that must not hold says so.
import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  void page;
  await pb('navigate to the "Values" Page');
});

test('money in dollars and in cents, exactly and about', async () => {
  await pb('ensure the "Total" Cell money is about 12 dollars');
  await expect(pb('ensure the "Total" Cell money is about 10 dollars', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the "Fee" Cell money equals 50 cents');
});

test('money by its sign, and by its code before or after it', async () => {
  await pb('ensure the "Total" Cell dollar-sign equals "$12.50"');
  await pb('ensure the "Tax" Cell euro-sign equals "€3.20"');
  await pb('ensure the "Tax" Cell money equals "3.20 EUR"');
  await pb('ensure the "Rent" Cell pound-sign equals "£900"');
  await pb('ensure the "Fare" Cell yen-sign equals "¥1500"');
  await pb('ensure the "Meal" Cell amount-code equals "40 EUR"');
  await pb('ensure the "Pay" Cell code-amount equals "USD 75"');
});

test('two currencies are never compared', async () => {
  await expect(pb('ensure the "Tax" Cell money equals "$3.20"', { timeout: 500 })).rejects.toThrow(
    /\$ and EUR cannot be compared/,
  );
});

test('numbers: a whole one and one with a decimal point', async () => {
  await pb('ensure the "Quantity" Cell integer equals 7');
  await pb('ensure the "Rate" Cell number equals "0.25"');
  await pb('ensure the "Quantity" Cell number is less than 8');
  await expect(pb('ensure the "Quantity" Cell number is less than 7', { timeout: 500 })).rejects.toThrow(/0 of 1/);
});

test('sizes in thousands: up to a terabyte', async () => {
  await pb('ensure the "Note" Cell size is at least 512 bytes');
  await pb('ensure the "Photo" Cell size is less than 900 kilobytes');
  await expect(pb('ensure the "Photo" Cell size is less than 800 kilobytes', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
  await pb('ensure the "Film" Cell size is less than 2 megabytes');
  await pb('ensure the "Backup" Cell size is at least 1 gigabyte');
  await pb('ensure the "Archive" Cell size is less than 2 terabytes');
});

test('sizes in 1024s: up to a gibibyte', async () => {
  await pb('ensure the "Block" Cell size equals 4 kibibytes, then ensure the "Block" Cell size equals 4096 bytes');
  await pb('ensure the "Chunk" Cell size is at least 2 mebibytes');
  await pb('ensure the "Volume" Cell size equals 1 gibibyte');
});

test('lengths: every unit is the same number of pixels everywhere', async () => {
  await pb('ensure the "Width" Cell length equals 320 pixels');
  await pb('ensure the "Font" Cell length equals 12 points, then ensure the "Font" Cell length equals 16 pixels');
  await pb('ensure the "Margin" Cell length equals 5 millimeters');
  await pb('ensure the "Gutter" Cell length equals 1 centimeter');
  await pb('ensure the "Page" Cell length equals 1 inch, then ensure the "Page" Cell length equals 96 pixels');
  await expect(pb('ensure the "Page" Cell length equals 90 pixels', { timeout: 500 })).rejects.toThrow(/0 of 1/);
});

test('shares, in percent', async () => {
  await pb('ensure the "Progress" Cell percentage is at least 50 percent');
  await expect(pb('ensure the "Progress" Cell percentage is at least 70 percent', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
});

test('colours: one colour in every way of writing it', async () => {
  await pb('ensure the "Ink" Cell color equals "red", then ensure the "Ink" Cell hex equals "#ff0000"');
  await pb('ensure the "Paper" Cell rgb equals "white"');
  await pb('ensure the "Edge" Cell hsl equals "blue"');
  await pb('ensure the "Glow" Cell color-name equals "teal"');
  await expect(pb('ensure the "Glow" Cell color equals "red"', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('save the "Edge" Cell rgb as "rgb", then save the "Ink" Cell hsl as "hsl"');
  expect(String(data.get('rgb'))).toBe('rgb(0, 0, 255)');
  expect(String(data.get('hsl'))).toBe('hsl(0, 100%, 50%)');
  // It keeps its type and its parts.
  await pb('ensure {{rgb.blue}} is 255');
  await pb('save the "Ink" Cell color-name as "named"');
  expect(String(data.get('named'))).toBe('red');
});

test('dates and times of day', async () => {
  await pb('ensure the 1st "Born" Cell date equals "2026-12-10"');
  await pb('ensure the 1st "Born" Cell date is before "2026-12-25"');
  await expect(pb('ensure the 2nd "Born" Cell date equals "2026-12-10"', { timeout: 500 })).rejects.toThrow(
    /"soon" cannot be read as date/,
  );
  await pb('ensure the 1st "Wakes" Cell time equals "07:05"');
  await pb('ensure the 1st "Wakes" Cell time is before "9:00"');
  await pb('ensure the 1st "Wakes" Cell minute-time equals "7:05 AM"');
});

test('kinds of text: an email and a ZIP code, and not what only looks like one', async () => {
  await pb('ensure the 1st "Email" Cell contains an email');
  await expect(pb('ensure the 2nd "Email" Cell contains an email', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the 1st "Zip" Cell contains a zip-code');
  await expect(pb('ensure the 2nd "Zip" Cell contains a zip-code', { timeout: 500 })).rejects.toThrow(/0 of 1/);
});

test('kinds of text: an address and one that only looks it, a uuid', async () => {
  await pb('ensure the 1st "Lives" Cell contains an address');
  await expect(pb('ensure the 2nd "Lives" Cell contains an address', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the 2nd "Lives" Cell contains a loose-address');
  await pb('ensure the 1st "Token" Cell contains a uuid');
  await expect(pb('ensure the 2nd "Token" Cell contains a uuid', { timeout: 500 })).rejects.toThrow(/0 of 1/);
});

test('kinds of text: a path, a pattern', async () => {
  await pb('ensure the 1st "File" Cell path equals "photos/ada.png"');
  await pb('ensure the 1st "Order" Cell equals /R-\\d+/');
  await expect(pb('ensure the 2nd "Order" Cell equals /R-\\d+/', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the 1st "Order" Cell contains a regex');
});

test('what a field holds as it is, and as it reads; an element kept and read again', async ({ page }) => {
  await pb('save the "Notes" Textarea content as "content"');
  expect(data.get('content')).toBe('two spaces');
  // Kept raw, it comes back where it is used, spaces and all.
  await pb('save the "Notes" Textarea raw as "raw", then clear the "Notes" Textarea');
  await pb('enter {{raw}} into the "Notes" Textarea');
  expect(await page.locator('#notes').inputValue()).toBe('  two  spaces ');
  await pb('save the 1st "Order" Cell as "order", then ensure {{order}} contains "R-1042"');
  await pb('save "7" integer as "count", then save "0.5" number as "half"');
  expect(data.get('count')).toBe(7);
  expect(data.get('half')).toBe(0.5);
  await pb(`ensure the "Notes" Textarea's "id" attribute is "notes"`);
});

test('a saved value: true or false, what counts as either, read as a kind, its plain form', async () => {
  data.set('done', true);
  data.set('token', 'abc');
  data.set('problem', '');
  await pb('ensure "{{done}}" is true, then ensure "{{token}}" is truthy, then ensure "{{problem}}" is falsy');
  await expect(pb('ensure "{{token}}" is falsy')).rejects.toThrow();
  await expect(pb('ensure "{{problem}}" is truthy')).rejects.toThrow();
  await pb('ensure the 1st "Member" Cell boolean is true');
  data.set('saved', '7');
  await pb('ensure "{{saved}}" number is less than 8, then ensure {{saved}} number equals 7');
  await expect(pb('ensure "{{saved}}" number is less than 7')).rejects.toThrow();
  await pb('log the "saved" key, then save {{saved}} resolve as "plain"');
  expect(data.get('plain')).toBe('7');
});

test('how two texts are compared: precisely, by letters and digits only', async () => {
  await pb('ensure the 1st "Code" Cell alphanumerically equals "AB 12c"');
  await pb('ensure the 1st "Code" Cell precisely equals "Ab-12 c"');
  await expect(pb('ensure the 1st "Code" Cell precisely equals "ab-12 c"', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
});

test('how two texts are ordered: as in a dictionary, by length', async () => {
  await pb('ensure the 1st "Name" Cell is alphabetically greater than "Ab"');
  await expect(pb('ensure the 1st "Name" Cell is alphabetically greater than "Bo"', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
  await pb('ensure the 1st "Name" Cell is longer than 5, then ensure the 2nd "Name" Cell is shorter than 3');
  await expect(pb('ensure the 2nd "Name" Cell is longer than 5', { timeout: 500 })).rejects.toThrow(/0 of 1/);
});

test('a date over two lines of a narrow cell is still one date', async ({ page }) => {
  await page.locator('[aria-label="People"] td').nth(1).evaluate((td) => {
    td.innerHTML = `<div style="width: 60px; white-space: normal">${td.textContent}</div>`;
  });
  await pb('ensure the 1st "Born" Cell is "2026-12-10"', { timeout: 1000 });
});

test('a number between two others', async () => {
  await pb('ensure the "Quantity" Cell number is between 5 and 10', { timeout: 1000 });
});

test('a date before another', async () => {
  await pb('ensure the 1st "Born" Cell date is before "2026-12-25"', { timeout: 1000 });
});

test('numerically, both sides are read as numbers', async () => {
  await pb('ensure the "Quantity" Cell numerically equals "7.00"', { timeout: 1000 });
});

test('a text in lowercase', async () => {
  await pb('ensure the 1st "Code" Cell lowercase is "ab-12 c"', { timeout: 1000 });
});

test('a text in uppercase', async () => {
  await pb('ensure the 1st "Code" Cell uppercase is "AB-12 C"', { timeout: 1000 });
});

test('a date written other ways, a span of the calendar and an amount in weeks', async () => {
  await pb('save the 1st "Born" Cell iso-date as "iso", then save the 1st "Born" Cell epoch-seconds as "seconds"');
  await pb('save the 1st "Born" Cell epoch-milliseconds as "milliseconds"');
  expect(String(data.get('iso'))).toBe('2026-12-10');
  await pb('ensure {{iso.month}} is 12');
  expect(Number(data.get('seconds')) * 1000).toBe(Date.UTC(2026, 11, 10));
  expect(Number(data.get('milliseconds'))).toBe(Date.UTC(2026, 11, 10));
  await pb('save "2 months" calendar-span as "span", then ensure "14 days" duration equals 2 weeks');
  expect(String(data.get('span'))).toBe('2 months');
  await expect(pb('save "2 lemons" calendar-span as "span"')).rejects.toThrow(/cannot be read as calendar-span/);
  await expect(pb('ensure "15 days" duration equals 2 weeks')).rejects.toThrow();
});

test('a date within months and years of another', async () => {
  await pb('ensure the 1st "Born" Cell date equals "2027-01-10" within 1 month');
  await expect(pb('ensure the 1st "Born" Cell date equals "2027-01-11" within 1 month', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
  await pb('ensure the 1st "Born" Cell date equals "2024-12-10" within 2 years');
  await expect(pb('ensure the 1st "Born" Cell date equals "2024-12-09" within 2 years', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
});

test('keys and values: read from JSON, YAML or XML text', async () => {
  data.set('json', '{"id": 7, "lines": ["a", "b"]}');
  data.set('yaml', 'id: 7\nlines: [a, b]');
  data.set('xml', '<order id="7"><line>a</line></order>');
  await pb('save {{json}} json as "order", then save {{json}} structure as "held"');
  expect(data.get('order')).toEqual({ id: 7, lines: ['a', 'b'] });
  expect(data.get('held')).toEqual({ id: 7, lines: ['a', 'b'] });
  await pb('save {{yaml}} yaml as "order"');
  expect(data.get('order')).toEqual({ id: 7, lines: ['a', 'b'] });
  await pb('save {{xml}} xml as "order"');
  expect(data.get('order')).toEqual({ order: { '@id': '7', line: 'a' } });
  await expect(pb('save {{yaml}} json as "order"')).rejects.toThrow(/cannot be read as json/);
});

test('how two texts are compared: tidily, as nothing more is said', async () => {
  await pb('ensure "Ab-12   c" tidily equals "Ab-12 c", then ensure "Ab-12   c" equals "Ab-12 c"');
  await expect(pb('ensure "02134" tidily equals "2134"')).rejects.toThrow();
});

test('the key a value was saved under', async () => {
  data.set('saved', '7');
  await pb('save "8" as "other", then save the "saved" key as "its key"');
  expect(data.get('its key')).toBe('saved');
});

test('the data kept under a name', async () => {
  await pb('save the "users" data as "people"');
  expect(data.get('people')).toHaveProperty('alice');
  await pb('ensure the "users" data contains "alice"');
});

test('the words that describe a thing', async () => {
  await pb(`save the "Notes" Textarea's description as "described"`);
  expect(data.get('described')).toContain('Textarea');
});
