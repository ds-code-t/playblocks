// A test built from flows: each step runs a named flow from the flows folder (flows/contact.ts,
// flows/orders.ts), passing it the values it needs. The flows are the reusable parts; the test only
// says what happens in which order.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('a contact form filled from flows, then an order viewed', async () => {
  await pb('run "Open the kitchen"');
  await pb('run "Fill the contact" passing {{({"name": "Ada", "email": "ada@example.com"})}}', { name: 'who' });
  expect(resolve('{{who}}')).toBe('Ada');
  await pb('run "Choose the order" passing {{({"size": "Large"})}}', { name: 'order' });
  expect(resolve('{{order}}')).toEqual({ size: 'Large', quantity: '1' });
  await pb('run "Submit the contact" passing {{({"name": "Ada"})}}');
  await pb('run "View an order" passing {{({"order": "A-2"})}}');
  await pb('run "Open the details"');
});

test('one flow made of flows: the whole form at once', async () => {
  await pb('run "Contact us" passing {{({"name": "Grace", "size": "Small"})}}', { name: 'done' });
  expect(resolve('{{done}}')).toEqual({ name: 'Grace', size: 'Small', quantity: '1' });
});
