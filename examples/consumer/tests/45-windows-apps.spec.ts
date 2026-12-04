// Real Windows apps as contexts (Phase 61): Notepad and Calculator as they come with Windows,
// branching on the Windows version, and a small Windows Forms app (winapp/TestApp.cs) for the
// control types they lack. Runs only on Windows; the CI's Windows machine runs it unattended.
//
// The CI runner has no interactive desktop (PLAYBLOCKS_NO_DESKTOP=1): typed text does not show up
// in the controls there, so the checks that need it run only on a real desktop.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { version } from 'node:os';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const windows = process.platform === 'win32';
const desktop = process.env.PLAYBLOCKS_NO_DESKTOP !== '1';
const server = /server/i.test(version());

test.describe.configure({ mode: 'serial' });
test.skip(!windows, 'desktop apps run on Windows (Mac and Linux are in the plan)');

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

test('Notepad: open it, find its menu, read $APP, close it', async () => {
  await pb('open the "Notepad" App');
  await pb('ensure "{{$APP.program}}" is "notepad.exe", then ensure "{{$APP.launched}}" is "true"');
  await pb('ensure "{{$APP.title}}" contains "Notepad"');
  if (desktop) {
    // Windows 11's Notepad has tabs and a "Text editor"; classic Notepad has an Edit control.
    await pb('type "hello from PlayBlocks"');
    await pb('ensure "{{$APP.title}}" contains "Notepad"');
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
  // The CI runner's session has no screen: the controls are there but not shown, so they exist
  // rather than being visible.
  const shown = desktop ? 'is visible' : 'exists';
  try {
    await pb(`ensure the "Save" Button ${shown}, then ensure the "I agree" Checkbox ${shown}`);
  } catch (e) {
    // Show what the app's tree held (the CI runner's session gives UI Automation a reduced tree).
    const att = test.info().attachments.find((a) => a.name === 'app: Test App (outline)');
    const outline = att?.path ? readFileSync(att.path, 'utf8') : String(att?.body ?? 'no outline');
    throw new Error(`${(e as Error).message} | ${outline.replace(/\n/g, ' | ').slice(0, 1500)}`);
  }
  await pb(`ensure the "Lists" Tab ${shown}`);
  if (desktop) {
    await pb('enter "Ada" into the "Full name" Textbox, then check the "I agree" Checkbox');
    await pb('select "Green" in the "Colour" Combobox');
    await pb('click the "Save" Button, then ensure the "Status" Text has text "Saved Ada (agreed) Green"');
    // A modal dialog is a window inside the app's tree: accepted with Enter, dismissed with Escape.
    await pb('dismiss the next Dialog, then click the "Delete" Button');
    await pb('ensure the "Status" Text has text "Kept"');
    await pb('accept the next Dialog, then click the "Delete" Button');
    await pb('ensure the "Status" Text has text "Deleted"');
    // Picture operands score crops of the app's window, as they do of a page.
    await pb('click the Button where "paint~#d32f2f>40%", then ensure the "Status" Text has text "Danger clicked"');
    // Tabs inside the app.
    await pb('switch to the "Lists" Tab');
    await pb('ensure the "Orders" Table is visible');
    await pb('drag the "Banana" Option to the "Right" Listbox');
    await pb('in the "Right" Listbox, ensure the "Banana" Option is visible');
  }
  await pb('close the App');
  expect(true).toBe(true);
});
