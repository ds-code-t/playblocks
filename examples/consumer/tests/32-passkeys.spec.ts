// Passkeys without hardware (Dan, 2026-12-03, locked): a virtual passkey device in the browser
// (Chromium), its passkeys saved and used again in another browser.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('create a passkey, save it, and sign in with it in a fresh browser', async () => {
  await pb('navigate to the "Passkeys" Page, then add a passkey device to the browser');
  await pb('click the "Create a passkey" Button, then ensure the "passkey created" Text is visible');
  await pb('save the passkeys as "keys" to the test');
  expect((resolve('{{keys}}') as unknown[]).length).toBe(1);
  // A new browser starts with no passkeys: signing in works once the saved ones are used.
  await pb('open a new Browser as "Fresh", then navigate to the "Passkeys" Page');
  await pb('use the passkeys "{{keys}}"');
  await pb('click the "Sign in with a passkey" Button, then ensure the "signed in" Text is visible');
});
