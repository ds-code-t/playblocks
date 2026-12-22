// The browser's properties: emulation with the ordinary set phrase,
// properties fixed when a browser opens, and storage, read back through {{$BROWSER...}}.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('screen size, colour scheme and location are set on an open browser', async ({ page }) => {
  await pb('navigate to the "Account" Page');
  await pb(`set the Browser's "Screen size" setting to "375x812"`);
  expect(page.viewportSize()).toEqual({ width: 375, height: 812 });
  await pb('ensure "{{$BROWSER.properties.`Screen size`}}" is "375x812"');
  await pb(`set the Browser's "Colour scheme" setting to "dark"`);
  expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true);
  await pb(`set the Browser's "Location" setting to "33.45, -112.07"`);
  await expect(pb(`set the Browser's "Time zone" setting to "Asia/Tokyo"`)).rejects.toThrow(/fixed when a browser opens/);
});

test('properties given when a browser opens are fixed', async () => {
  await pb('navigate to the "Account" Page');
  await pb('open a new Browser having "Device" set to "iPhone 13" and "Time zone" set to "Asia/Tokyo" as "Tokyo"');
  await pb('navigate to the "Account" Page');
  await pb('ensure "{{$BROWSER.fixed[0]}}" is "Device"');
  const tz = await pb('ensure "x" is "x"').then(() => resolve('{{$BROWSER.properties.`Time zone`}}'));
  expect(tz).toBe('Asia/Tokyo');
  await pb('ensure "{{$BROWSER.properties.`Screen size`}}" is "390x664"');
});

test('cookies, local and session storage', async () => {
  await pb('navigate to the "Account" Page');
  await pb(`set the Browser's "token" cookie to "abc"`);
  await pb(`save the Browser's "token" cookie as "t"`);
  expect(resolve('{{t}}')).toBe('abc');
  await pb(`set the Browser's "cart" local-storage to {{({"items": 2})}}`);
  await pb('ensure "{{$BROWSER.localStorage.cart}}" is "{\\"items\\":2}"');
  await pb(`set the Browser's "step" session-storage to "3", then ensure "{{$BROWSER.sessionStorage.step}}" is "3"`);
  await pb('ensure "{{$BROWSER.cookies.token}}" is "abc"');
  await pb(`clear the Browser's cookies, then clear the Browser's local-storage`);
  await pb(`ensure the Browser's "token" cookie does not exist`);
  await expect(pb(`save the Browser's "token" cookie as "gone"`)).rejects.toThrow(/not there to save/);
  // A name clears that one alone.
  await pb(`set the Browser's "a" session-storage to "1", then set the Browser's "b" session-storage to "2"`);
  await pb(`clear the Browser's "a" session-storage`);
  await pb(`ensure the Browser's "a" session-storage does not exist`);
  await pb(`ensure the Browser's "b" session-storage is "2"`);
});
