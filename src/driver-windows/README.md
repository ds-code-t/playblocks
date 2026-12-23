# driver-windows

Windows UI Automation driver behind the shared driver interface. `new WindowsDriver(backend, { app } | { window } | { pid })`.

- The UI Automation tree is converted into canonical markup (`uiaToMarkup`): control types become tags/roles, AutomationId becomes `automationid`, states become attributes, rectangles become `data-pb-box` relative to the window, scroll patterns become scroll data, and each node carries its native path in `data-pb-path`. Each element's ref comes from its runtime id (`RuntimeRefs`, one per driver): the same element keeps its ref from one snapshot to the next while it lives, and a gone element's number is never given again. A backend whose ids are places in the tree rather than live elements (the Mac and Linux helpers; `liveIds` says which) gives every element a new number in each snapshot. A value past 500 characters is cut in the markup and held whole for the step that read the window (`ConvertResult.held`), so a check, a save and `wait` read all of it. A password box says nothing of what stands in it, so a check or a save of its value stops with `cannot tell`, and a gesture into it goes on. Children of collapsed items are hidden behind an `aria-expanded="false"` controller, so reveal expands them.
- Backends: `WinHelperBackend` (Windows: the Windows helper program, `src/win-helper`) and `RecordedUiaBackend` (fixtures, any OS). Set `PLAYBLOCKS_UIA_FIXTURE=<file>` to use a recording. `WinHelperBackend` takes an injectable `spawn`, so its lifecycle is tested on any OS with a fake helper. `ocrFile` reads words and boxes from a PNG with the Windows OCR engine (the same engine as a screen rectangle). `shots.text` is that read. `end()` stops a helper that was started for the file and never attached to a window. A machine that is not Windows gets `E_UNSUPPORTED`.
- Verified on a real Windows 11 PC (docs/regression/hcr.md, section 3b). The attended checks are listed there.

## Input (human tier)

- Mouse at element centers and the wheel go through `SendInput`. Input goes to the session's window only: the helper brings it to the front first and refuses a point that another program's window covers.
- `type` sends real key presses in the window's keyboard layout (Shift held across shifted runs, Caps Lock respected); characters with no key (CJK, emoji) go as Unicode packets one at a time.
- `type` on an element with a readable value is checked: text goes in chunks of user-perceived characters (grapheme clusters, so an emoji is never split and one Backspace removes one), starting at 64 and growing to 256 after three clean chunks. After each chunk the driver waits for the app to catch up (a time budget from the measured rate), then compares; on a mismatch only the characters after the first wrong one are removed and the rest is typed smaller and slower. Text that still does not arrive is an `E_STATE` error saying how much did. A call whose client went away stops between chunks.
- `paste` puts the text on the clipboard, presses Ctrl+V, puts the person's clipboard back and reads the field back. Use it for long text: real key presses top out near 65 characters a second in Notepad.
- `fill` uses the Value pattern (control tier).
- An elevated (administrator) window drops input from a non-elevated helper: the helper says so (`E_STATE`) instead of reporting ok.
- Bringing the window to the front: the usual call first, then with a tap of Alt (Windows gives the front only to a process that had the last input), then once a minimize and restore. With a Store app such as Settings in front, the plain call never works.
- A disabled element waits for the step's wait time to be enabled, then fails with "is disabled". A classic dialog box (`#32770`, a message box) in the app reads as a dialog: `accept the Dialog` (or `dismiss`) answers the one open now, or the one the phrase before it opens (`click the "Delete" Button, then accept the Dialog`), waiting up to the dialog wait setting.

## The overlay over an app

- `driver.overlay(items)` draws highlights, borders, arrows, labels, badges, comments, checklists and question cards over the app, lined up with elements of the latest snapshot (boxes measured from the window). The helper's overlay is a see-through window (one colour is the transparency key), always on top, that lets every click through and never takes the focus; it runs its own message loop on its own thread and follows the window every 100 ms, hidden while the app is minimized. An empty list takes it away; `close` takes it away too.
- The Workbench uses it only when a desktop session guides through the overlay (`guide.mode overlay`, or the `desktopGuide` setting); the separate chat window is the default, and answers to question cards always come from the chat window. A moving or animating app can leave it lagging; an app running as administrator may sit above it. The Mac and Linux helpers draw none yet (`E_UNSUPPORTED`). Checked on Windows attended.
- Ordinals on a desktop (`the 2nd ...`, `the last ...`, `every ...`) count the drawn boxes in reading order, not the tree's order (`src/steps/ondriver.ts`).

## Apps that keep their own state

- **Windows 11 Notepad restores its last session.** Unsaved tabs come back the next time it opens, even after `close the App` ends its process: Notepad keeps them in its own state folder (`%LOCALAPPDATA%\Packages\Microsoft.WindowsNotepad_8wekyb3d8bbwe\LocalState\TabState`). PlayBlocks does not delete another program's files. A test cleans up only what it made: it opens its own tab (`press "Control+N"`), checks the tab holds exactly what it typed, then closes that tab without saving (`press "Control+W", then click the "Don't save" Button`). Tabs that were already there are left alone (`examples/consumer/tests/playblocks-self-tests/S45-windows-apps.spec.ts`). On a dedicated test machine, "Open content from previous session" can also be turned off in Notepad's settings.
- Opening a link (`open the "ms-settings:" App`) takes the window that comes to the front; when the app was open and already in front, its Store app frame is taken.

## Lifecycle

- One long-lived Windows helper per session (`playblocks-win.exe`, started directly: no PowerShell, no script, no compiler), JSON lines over stdio.
- Every request has a time limit (30 s; 120 s for `attach` and `tree`; longer for long text). A request that does not answer stops the helper and fails with `E_TIMEOUT` naming the command.
- When the helper stops after a window was attached, the session is dead: every call fails with `E_STATE` ("start the session again"). A new helper is never started silently, because it would have no window to guard input with.
- A spawn failure or a broken pipe is a `PbError` (`E_UNSUPPORTED` when the helper is missing or a security policy will not let it start, saying which; `E_IO` otherwise), never an uncaught exception.
- `session stop` closes a window the session launched (`--app`) and leaves a window it attached to (`--window`, `--pid`) open. A stuck helper is killed after 2 s.
