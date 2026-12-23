// Desktop apps are contexts exactly like browsers. Here the app is a recorded Notepad
// (fixtures/notepad.uia.json), so this runs on every machine; S45-windows-apps.spec.ts drives the real
// Notepad and Calculator on Windows.
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(() => {
  process.env.PLAYBLOCKS_UIA_FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'notepad.uia.json');
});
test.afterEach(() => {
  delete process.env.PLAYBLOCKS_UIA_FIXTURE;
});

test('open an app, act in it, read $APPS, and go back to the browser', async ({ page }) => {
  await pb('navigate to the "Kitchen" Page');
  await pb('open the "Notepad" App');
  // From here phrases act in the app, through its accessibility tree.
  await pb('enter "hello" into the "Text Editor" Textbox, then ensure the "Text Editor" Textbox is "hello"');
  await pb('ensure "{{$APP.name}}" is "Notepad", then ensure "{{$APP.title}}" ends with "Untitled - Notepad"');
  await pb('ensure "{{$count($APPS)}}" is "1", then ensure "{{$APP.owner}}" is "me"');
  await pb('save the "Text Editor" Textbox as "typed"');
  await pb('ensure "{{typed}}" is "hello"');
  // Switching to a browser puts the browser back in focus; the app stays open.
  await pb('switch to the 1st Browser');
  await pb('ensure the "More details" Button is visible');
  expect(page.url()).toContain('kitchen');
  // "in the ... App," acts in the app for the rest of the sentence only.
  await pb('in the "Notepad" App, click the "File" Menu Item, then ensure the "Exit" Menu Item is visible');
  await pb('ensure the "More details" Button is visible');
  // One phrase in the app, at the end.
  await pb('in the "Notepad" App, click the "File" Menu Item');
  await pb('in the "Notepad" App, ensure the "Exit" Menu Item is visible');
  // The desktop (the taskbar) is an app too; here it is the same recording.
  await pb('switch to the Root Context');
  await pb('ensure "{{$APP.desktop}}" is "true", then ensure "{{$APP.launched}}" is "false"');
  await pb('switch to the "Notepad" App, then close the App');
  await pb('ensure "{{$count($APPS)}}" is "1"');
});

test('a web app is navigated to; opening it as a desktop app says so', async () => {
  await expect(pb('open the "Shop" App')).rejects.toThrow(/web app/);
});

test('a phrase that fails in an app keeps a picture of its window', async ({}, testInfo) => {
  await pb('open the "Notepad" App');
  await expect(pb('click the "Nope" Button')).rejects.toThrow(/Nope/);
  // The window itself, every element in it, goes into the run record as the test ends.
  const names = testInfo.attachments.map((a) => a.name);
  expect(names).toContain('failed: Notepad: the window at the failure');
});
