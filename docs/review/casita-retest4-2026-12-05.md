# Casita retest 4, 2026-12-05

Run on the Casita PC (Windows 11, 100% scale, one screen), 9:56 to 10:15 AM MST.
Main was at 45ea3f7. `npm ci` and the build passed.
I read AGENTS.md, gaps G26 to G36 and judgment calls 29 to 35 first.

## Short answer

- **Fixed:** picture operand in the stock step. Foreground with Settings in front (10 of 10). `ms-settings:` with Settings already in front, minimized, or closed. Open dialogs are answered. notepad.e2e.ts.
- **Still broken:** the `the "Tea" Cell` step in spec 45. So the stock Test App run still fails, one step after Orders. I found why (below).
- **Still broken:** `ms-settings:` when Settings is open behind a desktop program. It fails after 15 s.
- **The CI timing check passes on Casita:** "first step shown on the page" took 154 ms (CI had 3942 ms).

## Full `npm run test:e2e` on Casita

It ran 7 minutes. 122 tests: 117 pass, 4 skipped, 1 fail.

- The one failure is "the demo consumer project passes, through the public package only". It fails only because spec 45 fails on the Tea Cell step.
- `scripts/check-leaks.ts` did not run, because it follows the failed step.
- **The timing assertion passes.** The hand-offs line reads: walkthrough call 31 ms, first step shown on the page **154 ms**, click to next step 79 ms, typed and blur to next step 66 ms, last click 37 ms, chat to page 15 ms, ask 11 ms, question shown 2 ms. Casita is a quiet machine, so this says the 3942 ms on the CI runner was a slow or busy machine, not a hang in the code. It does not prove the CI bound is safe.
- notepad.e2e.ts passed inside this run (both tests: typed text exact, Caps Lock put back). Item 6 done.

## Item by item

| # | Item | Result | Evidence |
|---|---|---|---|
| 1a | Spec 45, picture step | **fixed** | `click the Button where "paint~#d32f2f>40%"` 273 ms, Status "Danger clicked". Same with `PLAYBLOCKS_DPI_AWARE=1` (250 ms). |
| 1b | Spec 45, `Tea` Cell | **still broken** | `ensure the "Tea" Cell is visible`: "nothing matches it" after 5.3 s. See below. |
| 1c | Lists, Orders table, Banana | **fixed** | In a copy of spec 45 without the Tea line, the whole Test App test passed (5.0 s), with `switch to the "Lists" Tab`, the Orders table and the Banana drag. The stock spec never reaches Banana, because the Tea step fails first. Notepad and Calculator tests pass. |
| 2 | Foreground, Settings in front | **fixed** | 5 of 5 Test App runs and 5 of 5 Notepad runs passed (last time 8 of 8 failed). Settings was put in front before each run. |
| 3a | `open the App "ms-settings:"`, Settings open and in front | **fixed** | 3 of 3. Found as "the Store app already in front" in 2.0 s. Attach 2.7 s, 113 nodes. |
| 3b | Settings open, minimized | **fixed** | Found as "the window that came to the front", 1.0 s. |
| 3c | Settings open, taskbar in front | **fixed** | Same, 1.1 s. |
| 3d | Settings open, **a desktop program in front** (the Test App) | **still broken** | 2 of 2 fail after 15.7 s: "started but showed no window in 15 s". See below. |
| 3e | Settings closed | **fixed** | Found in 1.1 s as "the window that came to the front". The tree had only 14 nodes. I took the snapshot right after the window appeared. Settings may still have been loading. |
| 4 | Confirm already open | **fixed** | `click Delete`, then `dismiss the next Dialog` (223 ms): Status "Kept". `accept the Dialog` (224 ms): Status "Deleted". With no dialog open, `dismiss the Dialog` fails after 5.4 s with "no dialog is open to dismiss". Save while Confirm is open still fails with `the "Save" Button is disabled` after 5.3 s. |
| 5 | Picture operand, `PLAYBLOCKS_DPI_AWARE=1` | **works, but 100% only** | Passes. Casita is at 100% scale, so this says nothing about scaled screens (G29 stays open). |
| 6 | notepad.e2e.ts | **pass** | Inside the full e2e run. |
| 7 | G26 to G36 | nothing quick | G26, G31, G33 to G36 need Dan or are for later. G32 (C6, C7) needs tuning on a desktop, not a quick check. G28 (Notepad tabs): unchanged, I did not retest it. |

## Tea Cell: why nothing matches

I dumped the Orders table from the real window after `switch to the "Lists" Tab`. Raw tree (saved in `docs/review/casita-retest4/testapp-orders-raw-tree.txt`):

```
Table "Orders"
  Custom "Top Row"  value "Top Row"
    Header "Top Left Header Cell"
    Header "Id"
    Header "Item"
  Custom "Row 0"  value "1;Tea"
    Header "Row 0"
    Custom "Id Row 0"    value "1"
    Custom "Item Row 0"  value "Tea"
  Custom "Row 1"  value "2;Coffee"
    Header "Row 1"
    Custom "Id Row 1"    value "2"
    Custom "Item Row 1"  value "Coffee"
```

Every Custom element has an **empty** localized type (`local=""`). The a48b63f change reads "row" and "cell" from the localized type word of a Custom element: `LOCAL_TYPES[(n.localType ?? '').toLowerCase()]`. That word is empty here, so nothing becomes a Cell. The markup still shows them as plain panes named "Item Row 0".

What the tree does tell us:

- A Custom named `Row <n>` with a value like `1;Tea` is a row.
- A Custom named `<Column> Row <n>` with a value is a cell, and its value (`Tea`) is its text.
- `Top Row` is the header row. Its children are Headers.

Suggested fix: decide the type from the name pattern (`/\bRow \d+$/`) when the type word is empty, and keep the type word as the first choice. Use this tree as the test fixture. (The MSAA role is not in the dump; I did not look at it.)

## `ms-settings:` behind a desktop program

Rule 31 takes a Store app that is in front. Rule 27 takes a window that comes to the front. Neither covers Settings open behind another program.

I put the Test App in front with Settings open behind it, then ran the step. Windows kept the Test App in front. Settings did not come forward, so PlayBlocks saw no change and gave up after 15 s.

I also watched the foreground by hand. When a different process had put the Test App in front, Settings never came forward in 6 s. When the same process put it in front and then launched `ms-settings:`, Settings came forward within 2.5 s. So Windows may only allow the switch when the launching process holds the foreground right. I tried this once, so treat it as a lead and not as proof. A fix to try: take the front with the Alt tap (as the foreground tiers do) just before launching the URI.

## New

1. The Tea Cell failure above. It is the only red step in the stock run, and it also fails the "demo consumer project" e2e test.
2. `ms-settings:` behind a desktop program (3d). A user can easily hit this.

## Cleanup

Removed from Casita: my scratch folder, the staging folder, and the scratch specs. The checkout is clean at 45ea3f7.
I closed the Settings window once to test the closed case, then reopened it. It is open again. Its host process is the same (pid 40012); its settings process is new.
No Notepad or Test App windows are left. Notepad `.bak` drafts were not touched.
