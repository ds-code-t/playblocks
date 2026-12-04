// The browser's properties (Dan, 2026-12-03, locked): emulation with the ordinary set phrase,
// properties fixed when a browser opens, and storage, read back through {{$BROWSER...}}.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('screen size, colour scheme and location are set on an open browser', async ({ page }) => {
  await pb('navigate to the "Account" Page');
  await pb('set the browser\'s "Screen size" to "375x812"');
  expect(page.viewportSize()).toEqual({ width: 375, height: 812 });
  await pb('ensure "{{$BROWSER.properties.`Screen size`}}" is "375x812"');
  await pb('set the browser\'s "Colour scheme" to "dark"');
  expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true);
  await pb('set the browser\'s "Location" to "33.45, -112.07"');
  await expect(pb('set the browser\'s "Time zone" to "Asia/Tokyo"')).rejects.toThrow(/fixed when a browser opens/);
});

test('properties given when a browser opens are fixed', async () => {
  await pb('navigate to the "Account" Page');
  await pb('open a new Browser as "Tokyo" with "Device" "iPhone 13" and "Time zone" "Asia/Tokyo"');
  await pb('navigate to the "Account" Page');
  await pb('ensure "{{$BROWSER.fixed[0]}}" is "Device"');
  const tz = await pb('ensure "x" is "x"').then(() => resolve('{{$BROWSER.properties.`Time zone`}}'));
  expect(tz).toBe('Asia/Tokyo');
  await pb('ensure "{{$BROWSER.properties.`Screen size`}}" is "390x664"');
});

test('cookies, local and session storage', async () => {
  await pb('navigate to the "Account" Page');
  await pb('set the browser\'s "token" cookie to "abc"');
  await pb('save the browser\'s "token" cookie as "t"');
  expect(resolve('{{t}}')).toBe('abc');
  await pb('set the browser\'s "cart" local storage to "{{ {\\"items\\": 2} }}"');
  await pb('ensure "{{$BROWSER.localStorage.cart}}" is "{\\"items\\":2}"');
  await pb('set the browser\'s "step" session storage to "3", then ensure "{{$BROWSER.sessionStorage.step}}" is "3"');
  await pb('ensure "{{$BROWSER.cookies.token}}" is "abc"');
  await pb('clear the browser\'s cookies, then clear the browser\'s local storage');
  await pb('save the browser\'s "token" cookie as "gone"');
  expect(resolve('{{gone}}') ?? undefined).toBeUndefined();
});
