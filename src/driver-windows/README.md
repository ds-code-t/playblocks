# driver-windows

Windows UI Automation driver behind the shared driver interface. `new WindowsDriver(backend, { app } | { window } | { pid })`.

- The UI Automation tree is converted into canonical markup (`uiaToMarkup`): control types become tags/roles, AutomationId becomes `automationid`, states become attributes, rectangles become `data-pb-box` relative to the window, scroll patterns become scroll data, and each node carries its native path in `data-pb-path`. Children of collapsed items are hidden behind an `aria-expanded="false"` controller, so reveal expands them.
- Backends: `PowerShellUiaBackend` (Windows) and `RecordedUiaBackend` (fixtures, any OS). Set `PLAYBLOCKS_UIA_FIXTURE=<file>` to use a recording. `PowerShellUiaBackend` takes an injectable `spawn`, so its lifecycle is tested on any OS with a fake helper.
- Verified on a real Windows 11 PC (docs/regression/hcr.md, section 3b, rounds 1 to 5). Attended checks still open: listed in hcr.md.

## Input (human tier)

- Mouse at element centers and the wheel go through `SendInput`. Input goes to the session's window only: the helper brings it to the front first and refuses a point that another program's window covers.
- `type` sends real key presses in the window's keyboard layout (Shift held across shifted runs, Caps Lock respected); characters with no key (CJK, emoji) go as Unicode packets one at a time.
- `type` on an element with a readable value is checked: text goes in chunks of user-perceived characters (grapheme clusters, so an emoji is never split and one Backspace removes one), starting at 64 and growing to 256 after three clean chunks. After each chunk the driver waits for the app to catch up (a time budget from the measured rate), then compares; on a mismatch only the characters after the first wrong one are removed and the rest is typed smaller and slower. Text that still does not arrive is an `E_STATE` error saying how much did. A call whose client went away stops between chunks.
- `paste` puts the text on the clipboard, presses Ctrl+V, puts the person's clipboard back and reads the field back. Use it for long text: real key presses top out near 65 characters a second in Notepad.
- `fill` uses the Value pattern (control tier).
- An elevated (administrator) window drops input from a non-elevated helper: the helper says so (`E_STATE`) instead of reporting ok.

## Lifecycle

- One long-lived PowerShell helper per session, JSON lines over stdio, script in `%LOCALAPPDATA%\playblocks\uia`.
- Every request has a time limit (30 s; 120 s for `attach` and `tree`; longer for long text). A request that does not answer stops the helper and fails with `E_TIMEOUT` naming the command.
- When the helper stops after a window was attached, the session is dead: every call fails with `E_STATE` ("start the session again"). A new helper is never started silently, because it would have no window to guard input with.
- A spawn failure or a broken pipe is a `PbError` (`E_UNSUPPORTED` when powershell.exe cannot start, `E_IO` otherwise), never an uncaught exception.
- `session stop` closes a window the session launched (`--app`) and leaves a window it attached to (`--window`, `--pid`) open. A stuck helper is killed after 2 s.
