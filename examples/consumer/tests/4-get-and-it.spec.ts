// Get and it: a get reads what it names and keeps nothing. What a phrase read, or the thing it was on,
// is `it` for the phrase after it; a name after `as` reaches the rest of the line.
import { pb, test } from 'playblocks';

test('get reads a value, and the phrase after it uses it', async () => {
  await pb('navigate to the "Home" Page');
  await pb('get the 2nd Cell in the "Orders" Table, then enter it into the "Notes" Textarea');
  await pb('ensure the "Notes" Textarea is "shipped"');
  await pb('get the "Notes" Textarea\'s label, then enter it into the "Name" Textbox');
  await pb('ensure the "Name" Textbox is "Notes"');
});

test('it is the thing the phrase before was on, and what that says is its value', async () => {
  await pb('navigate to the "Home" Page');
  await pb('enter "Ada" into the "Name" Textbox, then enter it into the "Notes" Textarea');
  await pb('ensure the "Notes" Textarea is "Ada"');
  await pb('click the "Save" Button, then set "pressed" to it');
  await pb('ensure "{{pressed}}" is "Save"');
});

test('a name after as reaches the rest of the line; save keeps for later lines', async () => {
  await pb('navigate to the "Home" Page');
  await pb('get the 1st Cell in the "Orders" Table as "id", then click the "Save" Button, then enter {{id}} into the "Name" Textbox');
  await pb('ensure the "Name" Textbox is "A-1"');
  await pb('save every Row in the "Orders" Table as "rows"');
  await pb('ensure "{{$count(rows)}}" is 3');
  await pb('ensure "{{rows[1].text}}" contains "A-1"');
});
