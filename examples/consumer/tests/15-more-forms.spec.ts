// Pasting a long text, closing a browser the test opened, and "verify ... contains".
import { pb, test } from 'playblocks';

test('paste a long text the way a person does', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('paste "a long text, pasted at once" into the "Notes" Textbox');
  await pb('ensure the "Notes" Textbox is "a long text, pasted at once"');
});

test('close a browser the test opened; focus goes back to the one before', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('open a new Browser as "Second", then navigate to the "Home" Page');
  await pb('ensure "{{$count($BROWSERS)}}" is "2"');
  await pb('close the Browser');
  await pb('ensure "{{$count($BROWSERS)}}" is "1", then ensure the "Kitchen sink" Heading is visible');
});

test('verify an element contains a text', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada Lovelace" into the "Full name" Textbox, then click the "Submit" Button');
  await pb('verify the "Kitchen sink" Heading contains "Kitchen"');
});
