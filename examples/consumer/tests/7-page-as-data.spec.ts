// The page as data: a snapshot of the page's elements, queried with the same JSONata.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('read values off the page with {{page: ...}}', async () => {
  await pb('navigate to the "Home" Page');
  // The names of every checked checkbox (kept as one list), and a count of the table's rows.
  await pb('save "{{page: elements[role=\\"checkbox\\" and checked].name}}" as "notify" as one entry');
  expect(resolve('{{notify}}')).toEqual(['Email', 'Post']);
  await pb('save "{{page: $count(elements[role=\\"row\\"])}}" as "rows"');
  expect(resolve('{{rows}}')).toBe(3);
  // The element query language still picks what a step acts on; both read the same snapshot.
  await pb('ensure the number of Rows in the "Orders" Table is 3');
});
