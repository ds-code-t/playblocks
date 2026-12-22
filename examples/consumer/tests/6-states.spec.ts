// States and attributes: every state a check can test, and attributes read off the page.
import { pb, test } from 'playblocks';

test('enabled, disabled, read-only, editable, required, empty', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('ensure the "Locked code" Textbox is disabled');
  await pb('ensure the "Full name" Textbox is enabled');
  await pb('ensure the "Archive" Button is disabled');
  await pb('ensure the "Account id" Textbox is not editable, then ensure the "Account id" Textbox is "A-77"');
  await pb('ensure the "Full name" Textbox is editable');
  await pb('ensure the "Postcode" Textbox is required');
  await pb('ensure the "Empty box" Textbox is empty');
  await pb('enter "x" into the "Empty box" Textbox');
  await pb('ensure the "Empty box" Textbox is not empty');
});

test('visible, hidden, expanded, collapsed, selected, focused', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('ensure the "Invisible note" Text is hidden');
  await pb('ensure the "More details" Button is collapsed');
  await pb('click the "More details" Button');
  await pb('ensure the "More details" Button is expanded, then ensure the "Extra details" Text is visible');
  await pb('ensure the "Basic" Option is selected');
  await pb('ensure the "Pro" Option is not selected');
  await pb('click the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox is focused');
});

test('attributes: read through the page as data, and off an element that was saved', async () => {
  await pb('navigate to the "Kitchen" Page');
  // {{page: ...}} reads the page's elements as data: each has its name, role and attributes.
  await pb('save "{{page: elements[name=\\"Top\\"].attributes.title}}" as "topTitle"');
  await pb('ensure "{{topTitle}}" is "Back to the top"');
  // A saved element keeps every attribute it had, read by its name.
  await pb('save the "Top" Link as "topLink"');
  await pb('ensure "{{topLink.attribute.class}}" is "link small"');
  await pb('ensure "{{topLink.attribute.data-kind}}" is "nav"');
  await pb('save the "Postcode" Textbox as "post"');
  await pb('ensure "{{post.attribute.placeholder}}" is "e.g. 85001"');
});
