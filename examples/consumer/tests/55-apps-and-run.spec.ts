// Apps as folders and the one run block (Dan, voice, 2026-12-04 14:00 to 14:18, locked): an app's
// values (typed in, or worked out by its values flow) are reached by its name; logging in runs its
// own flow; a call kept as data runs like a flow.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('an app folder: values by key, worked out per environment, and its own log in flow', async () => {
  await pb('save "{{Portal.account}}" as "who"');
  expect(resolve('{{who}}')).toBe('qa-user');
  expect(String(resolve('{{Portal.url}}'))).toMatch(/\/login\.html$/);
  await pb('log in to the "Portal" App');
  await pb('ensure the url contains "account"');
});

test('the run block runs a call kept as data, by its path', async () => {
  await pb('run "data/calls/getPrice.yaml" passing {{({"item": "pen"})}}', { name: 'price' });
  expect(resolve('{{price}}')).toBeTruthy();
});
