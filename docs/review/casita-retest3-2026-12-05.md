# Casita retest 3, 2026-12-05

Run on the Casita PC (Windows 11, 100% scale, one screen), 5:50 to 6:08 AM MST.
Main was at 626e170 ("message boxes are dialogs; disabled elements wait then fail; URIs take the window brought to the front").
`npm ci` and the build passed. I read AGENTS.md and judgment calls 25 to 28.
I skimmed 3e89de6 (the one condition block, `attempt()`). It touches no Windows file, so I did not test it.
The old Settings window (pid 40012) stayed open the whole time. I closed every app I opened and deleted my scratch files.

## Short answer

- **Fixed:** message boxes are dialogs. Disabled elements wait, then fail clearly. URI launch works when Settings is open and something else is in front. notepad.e2e.ts passes.
- **Still broken:** the picture operand (7 matches). Spec 45 therefore still fails, one step before Lists. I found the cause and a small fix that makes all of spec 45 pass (below).
- **Still broken:** foreground with Settings in front (8 of 8 runs fail). I found two ways that work.
- **Still broken:** `open the App "ms-settings:"` when Settings is already open and already in front (15 s, then fails).
- **Not a PlayBlocks bug:** unsaved Notepad tabs come back after `close the App`. That is Notepad's own session restore.

## Item by item

| # | Item | Result | Evidence |
|---|---|---|---|
| 1a | Spec 45, `dismiss the next Dialog` and `accept the next Dialog` on Confirm | **fixed** | `dismiss the next Dialog, then click the "Delete" Button` 249 ms, Status "Kept". `accept the next Dialog, ...` 234 ms, Status "Deleted". Notepad and Calculator tests pass too. |
| 1b | Spec 45, whole Test App test | **still broken** | Fails at the picture step (item 6), so Lists, Orders and Banana are not reached in the stock run. With the patch in item 6 the whole test passes: 17 steps, 4.2 s, including Lists, Orders and Banana. |
| 2 | Disabled element waits, then fails | **fixed** | Clicked Delete (Confirm opens). Then `click the "Save" Button` waited 5.3 s and failed with `the "Save" Button is disabled`. The error is clear. The click on Delete did not hang (131 ms). |
| 3a | ms-settings:, Settings open, another window in front | **fixed** | Attached in 1.6 s. Found as "the window that came to the front" in 1.0 s. Title "Settings", 113 nodes. Same twice. |
| 3b | ms-settings:, Settings open and already in front | **still broken** | Fails after 15.6 s: "ms-settings: started but showed no window in 15 s". 3 of 3. Judgment 27 says a window already in front is not taken, so this follows from the design. But it is a common case: the user has Settings open and looking at it. |
| 3c | ms-settings:, Settings not open | **not tested** | I kept the old Settings window (pid 40012) open on purpose. |
| 4 | Foreground with Settings in front | **still broken** | 8 of 8 runs fail: 5 on the Test App, 3 on Notepad. Error: "Windows did not bring the session's window to the front (process 40012 has it); click the window once and retry". The open step passes. The first typing or click step fails. |
| 5 | `close the App` leaves an unsaved Notepad tab | **not PlayBlocks** | See below. |
| 6 | Picture operand | **still broken, cause found** | 7 matches in the stock run (same as before). See below. |
| 7 | notepad.e2e.ts | **pass** | 2 of 2 tests, 55.9 s. |

## Picture operand: cause and fix

Judgment 28 guessed that Settings was in front when the picture was taken. That is not it.

I saved the Test App's tree and window picture twice: once with a clean foreground and once with Settings in front. The two pictures look the same. I ran the query on the saved snapshot with `--explain`:

- `role=button AND paint~#d32f2f>40%` gives **1 match, Danger**. Danger scores 0.882. Save, Delete, Minimize, Maximize and Close score 0.
- `Button where "paint~#d32f2f>40%"` (the way the step writes it) gives **7 matches**, and the explain line says `[description]`. The paint part is never scored.

So the picture scoring works. The step never reaches it. Two reasons, both in the step path:

1. `runOnDriver` writes the target back as words: `Button where "paint~#d32f2f>40%"`. In `locateOn`, `hasPicture()` is false for that text, because the `paint~` follows a quote mark and the check wants a space or `(` before it. So no window picture is taken.
2. Even with the picture, the description engine ignores a `where "..."` clause. (I tried changing only the regex in `pagequery.ts`. It still gave 7.)

The page path does this right in `run.ts`: it builds `Button AND (paint~...)`. The desktop path needs the same.

A fix that works (not committed, tried on Casita, reverted afterwards). In `src/steps/ondriver.ts`, in `words()`:

```diff
-    const d = formatDescription({ ...t, every: false });
+    const pic = !!t.where && hasPicture(t.where);
+    const rest = pic ? formatDescription({ ...t, where: undefined, every: false }) : '';
+    const d = pic ? (rest ? `${rest} AND (${t.where})` : (t.where as string)) : formatDescription({ ...t, every: false });
```

With only that change, the full spec 45 passed twice: Notepad, Calculator and the Test App (picture step 254 ms, then Lists, Orders table, Banana drag). Claude should do this properly and add a test.

Saved for Claude: `docs/review/casita-retest3/desktop-testapp.json` (tree) and `desktop-testapp.png` (window picture). Both are from the Test App, which holds no personal data. The picture has thin strips of the desktop behind the window at the left and right edges.

## Foreground with Settings in front: what works

Settings is a Store app (ApplicationFrameHost). `PbInput.Front` joins the input thread and calls `SetForegroundWindow`. That does not work against it. I tried six ways on a Test App window with Settings in front:

| Way | Got the front? |
|---|---|
| Current code (AttachThreadInput + BringWindowToTop + SetForegroundWindow) | no |
| `SwitchToThisWindow` | no |
| `AllowSetForegroundWindow(-1)` then `SetForegroundWindow` | no |
| Tap the Alt key, then `SetForegroundWindow` | **yes** |
| Minimize then restore the target, then `SetForegroundWindow` | **yes** |
| Alt tap + AttachThreadInput | **yes** |

Alt tap is the classic trick. One risk: Alt can open a menu bar in the app that has focus. A minimize and restore flickers the window. Claude should pick one and retry the Front loop with it.

## Notepad tab after `close the App`

I ran: open Notepad, `type "retest3 unsaved marker"`, `close the App`. The step passed and no Notepad process was left. Then I started Notepad by hand. It opened with the title `*retest3 unsaved marker - Notepad`. The unsaved text came back.

Notepad wrote a small state file (a `.bin` in its TabState folder) when it closed. I deleted that file and started Notepad again. It opened as "Untitled - Notepad".

So this is Windows 11 Notepad restoring its previous session. PlayBlocks does nothing to cause it, and cannot undo it by closing the window in the usual way. Ways around it: clean the Notepad state before a run (what I did), or turn off "Open content from previous session" in Notepad's settings on test machines. Tests that type into Notepad should expect old tabs on a machine that has run before. This matches judgment 24 ("not done").

## New

1. **An open dialog cannot be answered by `dismiss the next Dialog`.** The word "next" means it waits for the next step's action. When I used it with a dialog already open, it passed in 4 ms and did nothing, and the dialog stayed up. That is by design, but it left the Test App stuck on Confirm with no step to close it. A plain `dismiss the Dialog` (or "the next" answering one that is already open) would help.
2. **A one-off error in `open the App "ms-settings:"`.** Twice in a row, right after I killed a hung helper, it failed in 0.8 s with `Cannot convert argument "hwnd", with value: "", for "FromHandle" to type "System.IntPtr"`. The next runs gave the normal 15 s message. I could not repeat it. The new foreground code calls `FromHandle($fg)` inside a `try`, so it may be another `FromHandle` call. Worth a look.
3. **My own test script hung** when it did not close the window or call `process.exit`. The PowerShell helper keeps node alive. Not a product bug (I did not close Settings on purpose), but `close` on an attached window we did not launch is the only thing that ends the helper.

## Still open (not retested this round)

C6 and C7 were not run. Orders cell exposure was not looked at again beyond the passing `ensure the "Orders" Table is visible`.

## Cleanup

Removed from Casita: my scratch scripts and dumps, the staging folder, and the scratch spec. The checkout is clean at 626e170. The Settings window (pid 40012) is still open. Notepad `.bak` drafts were not touched.
