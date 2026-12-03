// States and attributes: every state a check can test, and attributes read off the page.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('enabled, disabled, read-only, editable, required, empty', async () => {
  await pb('ensure the "Locked code" Textbox is disabled');
  await pb('ensure the "Full name" Textbox is enabled');
  await pb('ensure the "Archive" Button is disabled');
  await pb('ensure the "Account id" Textbox is read-only, then ensure the "Account id" Textbox has value "A-77"');
  await pb('ensure the "Full name" Textbox is editable');
  await pb('ensure the "Postcode" Textbox is required');
  await pb('ensure the "Empty box" Textbox is empty');
  await pb('enter "x" into the "Empty box" Textbox');
  await pb('ensure the "Empty box" Textbox is not empty');
});

test('visible, hidden, expanded, collapsed, selected, focused', async () => {
  await pb('ensure the "Invisible note" Text is hidden');
  await pb('ensure the "More details" Button is collapsed');
  await pb('click the "More details" Button');
  await pb('ensure the "More details" Button is expanded, then ensure the "Extra details" Text is visible');
  await pb('ensure the "Basic" Option is selected');
  await pb('ensure the "Pro" Option is not selected');
  await pb('click the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox is focused');
});

test('attributes: read through the page as data, and saved with get', async () => {
  // {{page: ...}} reads the page's elements as data: each has its name, role and attributes.
  await pb('save "{{page: elements[name=\\"Top\\"].attributes.title}}" as "topTitle"');
  expect(resolve('{{topTitle}}')).toBe('Back to the top');
  // get collects frozen copies with every attribute, read like any data.
  await pb('get the "Top" Link as "topLink"');
  expect(resolve('{{topLink.attributes.class}}')).toBe('link small');
  expect(resolve('{{topLink.attributes.data-kind}}')).toBe('nav');
  await pb('get the "Postcode" Textbox as "post"');
  expect(resolve('{{post.attributes.placeholder}}')).toBe('e.g. 85001');
});
