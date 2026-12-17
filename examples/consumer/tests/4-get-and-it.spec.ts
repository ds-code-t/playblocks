// Get: frozen copies of elements, with their text and attributes from that moment.
import { pb, test } from 'playblocks';

test('get elements: frozen copies with their text and attributes from that moment', async () => {
  await pb('navigate to the "Home" Page');
  await pb('get every Row in the "Orders" Table as "rows"');
  await pb('ensure {{$count(rows)}} is 3');
  await pb('ensure "{{rows[1].text}}" contains "A-1"');
});
