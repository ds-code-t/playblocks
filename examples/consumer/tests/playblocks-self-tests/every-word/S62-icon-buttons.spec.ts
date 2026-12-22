// Buttons a person names by their picture: each is found by its icon alone, and pressing it says which
// one it was. Then the icons that show a state, each beside the words it belongs to.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Icons" Page');
});

test('the buttons that go somewhere', async () => {
  await pb('click the Hamburger Button, then ensure the "pressed menu" Text is visible');
  await pb('click the Back Button, then ensure the "pressed back" Text is visible');
  await pb('click the Home Button, then ensure the "pressed home" Text is visible');
  await pb('click the Settings Button, then ensure the "pressed settings" Text is visible');
});

test('the buttons that tell or help', async () => {
  await pb('click the Notifications Button, then ensure the "pressed bell" Text is visible');
  await pb('click the User Menu, then ensure the "pressed user" Text is visible');
  await pb('click the Help Button, then ensure the "pressed help" Text is visible');
  await pb('click the Info Button, then ensure the "pressed info" Text is visible');
});

test('the buttons that look for things', async () => {
  await pb('click the Search Button, then ensure the "pressed search" Text is visible');
  await pb('click the Filter Button, then ensure the "pressed filter" Text is visible');
  await pb('click the Sort Button, then ensure the "pressed sort" Text is visible');
  await pb('click the Refresh Button, then ensure the "pressed refresh" Text is visible');
});

test('the buttons that change a list', async () => {
  await pb('click the Add Button, then ensure the "pressed add" Text is visible');
  await pb('click the Remove Button, then ensure the "pressed remove" Text is visible');
  await pb('click the Edit Button, then ensure the "pressed edit" Text is visible');
  await pb('click the Delete Button, then ensure the "pressed delete" Text is visible');
});

test('the buttons that take a file or hand it on', async () => {
  await pb('click the Copy Button, then ensure the "pressed copy" Text is visible');
  await pb('click the Download Button, then ensure the "pressed download" Text is visible');
  await pb('click the Upload Button, then ensure the "pressed upload" Text is visible');
  await pb('click the Share Button, then ensure the "pressed share" Text is visible');
  await pb('click the Print Button, then ensure the "pressed print" Text is visible');
});

test('the buttons beside a field, and those that mark a favourite', async () => {
  await pb('click the Calendar Button, then ensure the "pressed calendar" Text is visible');
  await pb('click the Show Password Button, then ensure the "pressed eye" Text is visible');
  await pb('click the Favourite Button, then ensure the "pressed star" Text is visible');
  await pb('click the Like Button, then ensure the "pressed heart" Text is visible');
});

test('the buttons of a player and of a window', async () => {
  await pb('click the Play Button, then ensure the "pressed play" Text is visible');
  await pb('click the Pause Button, then ensure the "pressed pause" Text is visible');
  await pb('click the Stop Button, then ensure the "pressed stop" Text is visible');
  await pb('click the Maximize Button, then ensure the "pressed maximize" Text is visible');
  await pb('click the Minimize Button, then ensure the "pressed minimize" Text is visible');
  await pb('click the Dismiss Button, then ensure the "pressed dismiss" Text is visible');
});

test('a button with no words on it, named by its label', async () => {
  await pb('click the "Panel" Icon Button, then ensure the "pressed panel" Text is visible');
  await expect(pb('click the "Files" Icon Button', { timeout: 500 })).rejects.toThrow(/no Icon Button is called "Files"/);
});

test('the same button in every row is told by its row', async () => {
  await pb('click the More Button in the Row containing "Receipt"');
  await pb('ensure the "pressed more of Receipt" Text is visible');
  await expect(pb('click the More Button', { timeout: 500 })).rejects.toThrow(/2 elements match More Button/);
});

test('icons that show a state, and a picture of a person', async () => {
  await pb('ensure the Warning Icon in the List Item containing "Stock" is displayed');
  await pb('ensure the Error Icon in the List Item containing "Card" is displayed');
  await pb('ensure the Success Icon in the List Item containing "Address" is displayed');
  await pb('ensure the Info Icon in the List Item containing "Delivery" is displayed');
  await pb('hover over the Help Icon in the List Item containing "Tax", then ensure the "tax help" Text is visible');
  await pb('ensure exactly 5 Icons in the "States" List are displayed');
  await pb('ensure the "Ada" Avatar is displayed');
});

test('an icon that shows a state is told by its name in an icon library', async () => {
  await pb('ensure the Warning Icon in the "Library" List is displayed');
  await expect(pb('ensure the Error Icon in the "Library" List is displayed', { timeout: 500 })).rejects.toThrow(
    /Error Icon/,
  );
});

test('a button with no words and no label is named by its icon', async () => {
  await pb('click the "truck" Icon Button, then ensure the "pressed truck" Text is visible');
  await pb('click the "content copy" Icon Button, then ensure the "pressed copy" Text is visible');
  await expect(pb('click the "lorry" Icon Button', { timeout: 500 })).rejects.toThrow(/no Icon Button is called "lorry"/);
});
