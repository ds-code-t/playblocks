// How many (Dan, voice, 2026-12-04 15:36 to 16:07, locked): a plural means more than one, every and
// all are the same, any is at least one, no is none, exactly N is that many; lists are any of /
// all of / none of, each item keeping its own quantity. With no position, the first match in
// reading order. Element types answer to their aliases and declared plurals.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('checks on several elements: plural, every / all, any, no, exactly', async () => {
  await pb('ensure Tabs are visible');
  await pb('ensure all Tabs are visible');
  await pb('ensure every Tab is visible');
  await pb('ensure exactly 2 Radios are visible');
  await pb('ensure any Radio is checked');
  await pb('ensure exactly 1 Radio is checked');
  await pb('ensure no Tabs are disabled');
  await expect(pb('ensure exactly 3 Radios are visible', { timeout: 500 })).rejects.toThrow(/holds for 2 of 2/);
  // A plural means more than one: there is one checkbox named "Gift".
  await expect(pb('ensure Checkboxes are visible', { timeout: 500 })).rejects.toThrow(/holds for 1 of 1/);
});

test('actions on several elements: any does nothing when there is none; a plural needs two', async () => {
  await pb('click any Button where the query is "css=#nothing-here"');
  await pb('click every Checkbox');
  await pb('ensure the Checkbox is checked');
  await expect(pb('click Checkboxes', { timeout: 500 })).rejects.toThrow(/means more than one; 1 found/);
});

test('every and all need at least one element, in checks and actions (2026-12-05)', async () => {
  // A page that has none (or has not drawn them yet) never passes "every".
  await expect(pb('ensure every Button where the query is "css=#nothing-here" is visible', { timeout: 500 })).rejects.toThrow(
    /was found, and every needs at least one/,
  );
  await expect(pb('click every Button where the query is "css=#nothing-here"', { timeout: 500 })).rejects.toThrow(
    /there is nothing to click/,
  );
  // "None is fine" is said with no.
  await pb('ensure no Button where the query is "css=#nothing-here" is visible');
});

test('lists: any of, all of, none of, each item with its own quantity', async () => {
  await pb('ensure any of (the "Nope" Link, Tabs) are visible');
  await pb('ensure all of (the "Hover me" Button, Radios) are visible');
  await pb('ensure none of (the "Nope" Link, the "Missing" Button) are visible');
  await expect(pb('ensure none of (the "Hover me" Button) are visible')).rejects.toThrow(/holds for/);
});

test('one name for a type, its aliases and declared plurals; the first match when there are several', async () => {
  await pb('ensure the Radio button is checked');
  await pb('ensure Radio buttons are visible');
  await pb('click the Tab');
  await pb('ensure the Tab is selected');
});
