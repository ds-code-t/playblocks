# Casita PC retest 2, 2026-12-05 (about 05:19 to 05:30 MST)

Machine: DESKTOP-TUUEDJG, Windows 11 (build 26100). Main was b4afd74 (05:07 MST). `npm ci` and `npm run build` passed. Screen is 1920×1080 at 100% scale (96 DPI). Settings was already open (not mine) and stayed that way. I played the human.

This retest covers the still-broken items from `docs/review/casita-retest-2026-12-05.md`, Claude's fixes in 60a282c and a8cd83b, and the Windows items in `docs/review/judgment-calls-2026-12-05.md` (18 to 24) and `docs/review/composite-deep-test-2026-12-05.md`.

## Short version

- `notepad.e2e.ts`: pass, 2 of 2.
- Spec 45: Notepad and Calculator pass. The Test App still fails, but later than before. `has text "Saved Ada (agreed) Green"` now passes. It fails on `has text "Kept"` because `dismiss the next Dialog, then click the "Delete" Button` leaves the Confirm dialog open.
- Plain `type`: **fixed.** 10 of 10 clean runs were exact.
- Cache `selected: true`: **fixed.** Cache and walk trees match, including the selected tab and radio.
- Picture operand: **still broken**, 7 matches both with and without `PLAYBLOCKS_DPI_AWARE=1`. This PC is not a scaled screen.
- `ms-settings:`: **still broken**, but a different error. Explorer starts it now; the helper then finds no window in 15 s (Settings was already open; the program name it looks for is empty).
- Foreground: **still broken**, not every time. It failed twice mid-session; five later tries with Settings in front all passed.
- `close the App`: the Notepad process goes away, but the unsaved tab comes back on the next open.

## Checks

| Item | Result | What I saw |
|---|---|---|
| Pull, `npm ci`, `npm run build` | pass | On b4afd74. |
| `notepad.e2e.ts` | pass | 2 of 2 in 49 s. |
| Spec 45 Status `has text` after Save (judgment 18) | **fixed** | `click the "Save" Button, then ensure the "Status" Text has text "Saved Ada (agreed) Green"` passed. The dump has `winText=Saved Ada (agreed) Green` on the Status label. |
| Spec 45 full, including Lists | **still fail** | After the Save check, `dismiss the next Dialog, then click the "Delete" Button` reports success (about 5 s), but the Confirm dialog is still open. The next step fails: `expected the "Status" Text to be text "Kept", but it has text "Saved Ada (agreed) Green" and is visible, disabled`. Lists never run in this test. |
| Lists / Orders / Banana on their own | still work | On a fresh app, switch to Lists, Orders, Banana, and the drag all pass (same as the last retest). |
| Picture operand, default (judgment 22) | **still broken** | `click the Button where "paint~#d32f2f>40%"`: 7 elements match. Status stays "Ready". `click the "Danger" Button` by name was not retried this round; it worked last time. |
| Picture operand, `PLAYBLOCKS_DPI_AWARE=1` | **still broken**, no change | Same 7 matches. The screen is 100% scale, so this trial switch had nothing to correct here. It should be tried on a scaled screen before it becomes the default. |
| Plain `type`, 10 clean runs (judgment 21) | **fixed** | Each run started from an empty field. All 10 were exactly `hello from PlayBlocks`. The type step in spec 45 also passed (about 1.7 s, the checked path). |
| Cache `selected: true` (judgment 19) | **fixed** | Test App cache and walk both have Form `selected=true` and Small `selected=true` (7 flags, no difference). Calculator both have the History tab `selected=true` (2 flags, no difference). |
| `composite-dump --desktop ms-settings:` (judgment 20) | **still broken** | New error: `ms-settings: started but showed no window in 15 s (looked for: its main window, a new window of , a new named window, an open window of )`. The old `Start-Process -FilePath` failure is gone. Settings was already open. The name it looks for is empty (`GetFileNameWithoutExtension` of the URI). |
| Foreground (judgment 24) | **still broken**, not every time | Twice in this session, `switch to the "Lists" Tab` failed with "Windows did not bring the session's window to the front (process 40012 has it)" (Settings). Five later type runs with Settings clicked to the front all passed. A taskbar click still clears it. |
| `close the App` leaving Notepad tabs (judgment 24) | **still broken** (tabs) | After close, no Notepad process was left (0). A second test that opened Notepad again found `VALUE=[hello from PlayBlocks]` already in the field. Windows 11 session restore still brings the unsaved tab back. |
| fbd284b, modal must be closed first | **not in effect on this desktop dialog** | The Test App's Confirm box (`#32770`, name "Confirm", OK and Cancel, "Delete it?") is a Window, not a Dialog, so `the "Confirm" Dialog` matches nothing. `dismiss the next Dialog` waits, finds no `dialog`, and returns without sending Escape. While it is open, `the "Save" Button is visible` and `click the "Save" Button` report success, but the form is disabled and Status does not change. `click the "Cancel" Button` does close it, and Status then becomes "Kept". |
| 38ed65e, lookalikes by row/list item | **not really exercised** | The Orders table is found. `"Tea" Cell` and `"Coffee" Cell` match nothing: the grid cells come out as Custom ("Item Row 0"), not as cells named Tea or Coffee. Banana in the list still works. There is no `row that contains` category in the step language. |
| C6 per-node pixels and C7 desktop events | not done | Still listed as needing a real desktop to tune. I did not run a separate pixels or events pass. |

## Dialog failure, in short

The Status caption fix works. Spec 45 now dies on the confirm dialog:

1. `dismiss the next Dialog` looks up `dialog` in the tree.
2. The MessageBox is a child Window named "Confirm", class `#32770`, not type Dialog.
3. The wait (about 3 s) finds nothing, leaves the box open, and the step still succeeds.
4. Status is read on the disabled owner window and still says "Saved Ada (agreed) Green".

Clicking Cancel by name works around it.

## What to send Claude

1. Treat a WinForms/`#32770` MessageBox as a dialog so `dismiss the next Dialog` finds it and closes it. Spec 45's Test App test depends on this. While it is open, clicks on the disabled owner should not report success, and `has text` on Status should not be reading a disabled copy behind the box (fbd284b's idea, but the modal flag is not set here).
2. The `paint~` operand still matches 7 buttons on a 100% scale screen, with or without `PLAYBLOCKS_DPI_AWARE=1`. The DPI trial is the wrong fix on this machine; the cause is elsewhere. Try the switch on a scaled screen before making it the default.
3. `ms-settings:` now starts through Explorer, but attach still fails in 15 s when Settings is already open, and the looked-for program name is empty.
4. Foreground failures still happen when Settings is in front, not on every try.
5. `close the App` no longer left a Notepad process running, but the unsaved tab is restored on the next open.
