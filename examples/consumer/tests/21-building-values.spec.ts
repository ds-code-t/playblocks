// Values built from others (plus, minus), found in a text, and made anew (replace).
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('plus and minus add what the kind of the left side takes', async () => {
  await pb('save "2026-12-12" date as "shipped"');
  await pb('save "2026-12-16" date as "deadline"');
  await pb('ensure {{shipped}} plus 3 days is before {{deadline}}');
  await pb('ensure {{shipped}} is {{deadline}} minus 4 days');
  await pb('ensure "$40" money plus "$2.50" money is "$42.50"');
  // What comes of it is of the same kind, and keeps its parts.
  await pb(`set "deadline" to '{{deadline}}' plus 1 month`);
  await pb(`ensure {{deadline}}'s month is 1`);
  // A number says no unit, so a date takes none.
  await expect(pb('log {{shipped}} plus 3')).rejects.toThrow(/"3" is not added to a date/);
});

test('what is read off a thing takes an amount, and is one', async ({ page }) => {
  await page.setContent(`<table>
    <tr><th>Name</th><th>Price</th><th>Tax</th><th>Total</th><th>Start</th><th>Due</th></tr>
    <tr><td>Ada</td><td>$40.00</td><td>$2.50</td><td>$42.50</td><td>2026-12-01</td><td>2026-12-04</td></tr>
  </table><label>Count <input value="1"></label>`);
  await pb('ensure the "Total" Cell money is the "Price" Cell money plus the "Tax" Cell money');
  await pb('ensure the "Start" Cell date plus 3 days is "2026-12-04"');
  // One that is described further goes in parentheses.
  await pb('ensure (the "Due" Cell date in the Row containing "Ada") minus 3 days is the "Start" Cell date');
  await pb('set the "Count" Textbox to the "Count" Textbox number plus 1');
  await pb('ensure the "Count" Textbox is 2');
  await pb('save the first number in the Row containing "Ada" as "price"');
});

test('a kind of value is found in a text: which one, how many, each of them', async () => {
  data.set('address', '200 W Washington St, Phoenix, AZ 85003, or 350 5th Ave, New York, NY 10001');
  await pb('save the first zip-code in "{{address}}" as "zip"');
  expect(String(resolve('{{zip}}'))).toBe('85003');
  await pb('save every zip-code in "{{address}}" as "zips"');
  expect((resolve('{{$all(zips)}}') as unknown[]).map(String)).toEqual(['85003', '10001']);
  await pb('ensure exactly 2 zip-codes in "{{address}}"');
  await pb('ensure "10001" is the last zip-code in "{{address}}"');
  await pb('ensure no email in "{{address}}"');
  // `the` names one, and here there are two.
  await expect(pb('save the zip-code in "{{address}}" as "one"')).rejects.toThrow(/2 were found/);
  await pb('for every zip-code in "{{address}}" as "z", log {{z}}');
});

test('replace gives a new value, and the one it looks in stays as it is', async () => {
  data.set('note', 'Ship to 85003 by 13/10/2026, not to 10001.');
  await pb('replace every zip-code in "{{note}}" with "XXXXX" as "masked"');
  expect(resolve('{{masked}}')).toBe('Ship to XXXXX by 13/10/2026, not to XXXXX.');
  await pb('replace the date in "{{note}}" with iso-date as "sorted"');
  expect(resolve('{{sorted}}')).toBe('Ship to 85003 by 2026-10-13, not to 10001.');
  await pb('replace the first /ship to/i Match in "{{note}}" with "Send to" as "worded"');
  expect(resolve('{{worded}}')).toBe('Send to 85003 by 13/10/2026, not to 10001.');
  expect(resolve('{{note}}')).toContain('Ship to 85003');
  // What is said of each stands after the text: the others stay.
  data.set('order', '3 apples, 12 pears and 40 plums');
  await pb(
    'replace every number in "{{order}}" that is greater than 9 and that is less than 20 with "a dozen" as "said"',
  );
  expect(resolve('{{said}}')).toBe('3 apples, a dozen pears and 40 plums');
});

test('several values under one name are a list, given or set', async () => {
  data.set('address', 'Phoenix, AZ 85003, or New York, NY 10001');
  await pb('set "zips" to every zip-code in "{{address}}"');
  await pb('insert "60601" into "zips"');
  expect((resolve('{{zips}}') as unknown[]).map(String)).toEqual(['85003', '10001', '60601']);
  await pb('given "z" is every zip-code in "{{address}}"');
  await pb('for all of {{z}} as "one", save {{one}} as "each"');
  expect((resolve('{{$all(each)}}') as unknown[]).map(String)).toEqual(['85003', '10001']);
});
