# Grok prompt: one reliable way to bring a window to the front (Casita, 2026-12-05)

Given to Dan to send to Grok for the Casita PC. Background: judgment calls 30 and 31 in `judgment-calls-2026-12-05.md`, and the Casita retests 1 to 3 (`docs/review/casita-retest*-2026-12-05.md`).

```
GROK: FIND ONE RELIABLE WAY TO BRING A WINDOW TO THE FRONT ON WINDOWS (CASITA PC)

WHY
PlayBlocks (github.com/ds-code-t/playblocks, main) drives desktop apps on Windows. Before it types or clicks in an app, it brings the app's window to the front. Windows often refuses SetForegroundWindow unless the calling process received the last input. On Casita, the plain call failed 8 of 8 times with the Settings app in front. Today the Windows helper (src/driver-windows/powershell.ts, "Front") escalates through three tiers: the plain call up to four times, then an Alt tap (keybd_event) before the call, then minimize and restore. Dan wants ONE method that works every time, with the reason known, and no ladder of retries with side effects.

This is an investigation, not a regression run. Use PlayBlocks' helper or plain PowerShell/C# directly, whatever is clearest. Do not change PlayBlocks' code; report back.

STEP 1: FIND THE CAUSE
- Reproduce the failure: open Notepad (the target), then put each of these in front in turn: Settings (ms-settings:), File Explorer, a Store app (Calculator), a classic Win32 app (Paint or a second Notepad), a browser, and PowerShell itself.
- For each failure record:
  - which process had the foreground before (GetForegroundWindow, its process);
  - the time since the last input (GetLastInputInfo);
  - whether that input came from the local keyboard and mouse, from a remote session (RDP, or your own remote control of the machine), or from synthetic input;
  - the foreground lock timeout (SystemParametersInfo SPI_GETFOREGROUNDLOCKTIMEOUT, read only);
  - whether LockSetForegroundWindow is in effect;
  - the session type (console or RDP, session id);
  - whether a remote-control tool is attached.
- Repeat with nobody touching the machine, and after a real local click into the PlayBlocks host's own window. Does the failure need someone else's input to happen?

STEP 2: TEST EACH METHOD ON ITS OWN
Run every method in every "in front" case above, 50 times each, starting from the same state every time. Methods:
 a) SetForegroundWindow alone
 b) AllowSetForegroundWindow(ASFW_ANY) from the helper, then SetForegroundWindow
 c) AttachThreadInput to the foreground window's thread, SetForegroundWindow, detach
 d) a synthetic Alt tap (SendInput, not keybd_event) then SetForegroundWindow
 e) ShowWindow minimize then restore
 f) SwitchToThisWindow
 g) SetWindowPos HWND_TOPMOST then HWND_NOTOPMOST, plus SetForegroundWindow
 h) UI Automation: WindowPattern / SetFocus() on the window element
 i) a real synthetic mouse click on the target window's title bar (SendInput)
 j) anything else you find that is documented and does not change system settings
Do NOT change system-wide settings (such as the foreground lock timeout) except in a clearly labelled separate test, restored afterwards. Report them only as information.

FOR EACH METHOD AND CASE, RECORD
- the success rate out of 50: the target is the foreground window, and keyboard input goes to it (type one character into Notepad and read it back);
- time taken;
- side effects: a menu bar opened in the previous window (Alt), taskbar flashing, a window moving or changing size, a minimize animation, focus changes that were not wanted, the previous app reacting;
- whether it works from a background process with no window, as the helper runs.

STEP 3: RECOMMEND ONE METHOD
- The single method with the best success and the fewest side effects, and the exact code.
- Is it reliable in every case (100% over 50)? If not, which cases still fail, and why?
- Whether a test can make it reliable by its own design, for example by having the helper's own input be the last input.
- What to log when it fails, so the error says why.

RULES
- Plain English, short sentences.
- Exact code and exact output for every result, with the Windows version and build.
- Mark anything you did not run as NOT RUN. Never present a guess as a result.
- Leave the machine as you found it.

RETURN
docs/review/casita-foreground-2026-12.md, as a pull request to ds-code-t/playblocks (or pasted back if a pull request isn't possible). Do not push to main.
```
