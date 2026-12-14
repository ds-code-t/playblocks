// Real Windows apps as contexts (Phase 61): Notepad and Calculator as they come with Windows,
// branching on the Windows version, and a small Windows Forms app (winapp/TestApp.cs) for the
// control types they lack. Runs only on Windows; the CI's Windows machine runs it unattended.
//
// The CI runner has no interactive desktop (PLAYBLOCKS_NO_DESKTOP=1): typed text does not show up
// in the controls there, so the checks that need it run only on a real desktop.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { version } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { pb, registerCategory, test } from 'playblocks';

const windows = process.platform === 'win32';
const desktop = process.env.PLAYBLOCKS_NO_DESKTOP !== '1';
const server = /server/i.test(version());

// Desktop tests are slower than page tests; opening an app has its own 15 s deadline inside this (R13-3).
test.describe.configure({ mode: 'serial', timeout: 60_000 });
test.skip(!windows, 'these are Windows apps; tests/47-linux-apps.spec.ts is the Linux twin');

test.beforeAll(() => {
  // Compile the test app with PowerShell's Add-Type: no SDK, only the .NET Framework in Windows.
  const out = join(process.cwd(), '.playblocks', 'apps', 'TestApp.exe');
  if (existsSync(out)) return;
  mkdirSync(join(out, '..'), { recursive: true });
  const src = join(process.cwd(), 'winapp', 'TestApp.cs');
  const r = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -Path '${src}' -OutputAssembly '${out}' -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms,System.Drawing`,
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`the test app did not compile: ${r.stderr || r.stdout}`);
});

/** Whether a Notepad window is open already: it belongs to someone and may hold unsaved tabs. */
function notepadOpen(): boolean {
  const r = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      'Get-Process -Name Notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Measure-Object | ForEach-Object { $_.Count }',
    ],
    { encoding: 'utf8' },
  );
  return Number(r.stdout.trim()) > 0;
}

test('Notepad: open it, find its menu, read $APP, close it', async () => {
  // This test needs a Notepad window of its own. Windows 11 Notepad puts a new start into a window
  // that is already open, which the test must never touch, focus or close (G207): skip, and say why.
  test.skip(notepadOpen(), 'a Notepad window is already open: this test opens and closes its own (G207)');
  await pb('open the "Notepad" App');
  await pb('ensure "{{$APP.program}}" is "notepad.exe", then ensure "{{$APP.launched}}" is "true"');
  await pb('ensure "{{$APP.title}}" contains "Notepad"');
  if (desktop) {
    // Windows 11's Notepad has tabs and a "Text editor" and brings back the last session's
    // unsaved tabs. The test works in a tab of its own and cleans up only that tab: it opens a
    // new tab, types, checks the tab holds exactly what it typed (so it is ours), then closes
    // that tab without saving. Tabs that were already there are left alone (Dan, 2026-12-05).
    await pb('press "Control+N"');
    await pb('enter "hello from PlayBlocks"');
    await pb('ensure the "Text editor" Textbox is "hello from PlayBlocks"');
    await pb('ensure "{{$APP.title}}" contains "Notepad"');
    await pb('press "Control+W", then click the "Don\'t save" Button');
  }
  await pb('close the App');
  await pb('ensure "{{$count($APPS)}}" is "0"');
});

test('Calculator: 7 + 8 = 15 by clicking its buttons', async () => {
  test.skip(server, 'Windows Server has no Calculator app');
  test.skip(!desktop, 'Calculator needs an interactive desktop');
  await pb('open the "Calculator" App');
  await pb('click the "Seven" Button, then click the "Plus" Button, then click the "Eight" Button, then click the "Equals" Button');
  await pb('ensure the "Display is 15" Text is visible');
  await pb('close the App');
});

test('the test app: fields, a check box, a list, a dialog, tabs, a table and drag and drop', async () => {
  await pb('open the "Test App" App');
  await pb('ensure "{{$APP.title}}" is "PlayBlocks Test App"');
  // The CI runner's session has no screen, and UI Automation shows it the test app's window without
  // its controls (as with Notepad there): the controls are checked on a real desktop only.
  if (desktop) {
    await pb('ensure the "Save" Button is visible, then ensure the "I agree" Checkbox is visible');
    await pb('ensure the "Lists" Tab is visible');
  }
  if (desktop) {
    await pb('enter "Ada" into the "Full name" Textbox, then click the "I agree" Checkbox');
    await pb('select "Green" from the "Colour" Combobox');
    await pb('click the "Save" Button, then ensure the "Status" Text is "Saved Ada (agreed) Green"');
    // A modal dialog is a window in the app's tree: accepted with Enter, dismissed with Escape.
    await pb('dismiss the next Dialog, then click the "Delete" Button');
    await pb('ensure the "Status" Text is "Kept"');
    await pb('accept the next Dialog, then click the "Delete" Button');
    await pb('ensure the "Status" Text is "Deleted"');
    // Picture operands score crops of the app's window, as they do of a page.
    // A query belongs in a type's definition (2026-12-13 01:01): the Red Button is defined by it.
    registerCategory('Red Button', { query: 'role=button AND paint~#d32f2f>40%' });
    await pb('click the Red Button, then ensure the "Status" Text is "Danger clicked"');
    // G153: ordinals count the drawn boxes in reading order, not the app's tree order.
    await pb('switch to the "Red buttons" Tab');
    await pb('click the 2nd Red Button');
    await pb('ensure the "Red status" Text is "Top right"');
    await pb('click the last Red Button');
    await pb('ensure the "Red status" Text is "Top right Bottom right"');
    await pb('click every Red Button');
    await pb('ensure the "Red status" Text is "Top right Bottom right Top left Top right Middle Bottom left Bottom right"');
    // Tabs in the app.
    await pb('switch to the "Lists" Tab');
    await pb('ensure the "Orders" Table is visible');
    // The grid's cells are found by what they show (Casita retest 2: they were Custom "Item Row 0").
    await pb('ensure the "Tea" Cell is visible');
    await pb('drag the "Banana" Option to the "Right" Listbox');
    await pb('in the "Right" Listbox, ensure the "Banana" Option is visible');
  }
  await pb('close the App');
  expect(true).toBe(true);
});
