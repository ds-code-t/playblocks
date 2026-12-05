# Casita PC retest, 2026-12-05 (about 04:25 to 04:40 MST)

Machine: DESKTOP-TUUEDJG, Windows 11 (build 26100). Retest of the items in `docs/review/casita-2026-12-05.md` after Claude's later commits, including f5b3b98 (MSAA roles and provider registration). Main at the start of the run was b0b253b (04:13 MST). `npm ci` and `npm run build` passed. I played the human. Nobody else was using the PC. Settings was already open (not mine) and stayed that way.

## Short version

- Notepad desktop test: pass.
- Consumer spec 45: Notepad and Calculator pass. The Test App test still fails, now at the Status label: it is found, but its text is "Status", not "Saved Ada (agreed) Green".
- R14-5 (real types): **fixed.** The helper prints `providers loaded`. Check boxes, radio buttons, combo boxes, tabs, sliders and buttons have their real types.
- R16-1 (check box and radio read as Button): **fixed.** `"I agree" Checkbox` and `"Small" Radio` are found. `"I agree" Button` and `"Small" Button` are not.
- Colour combo box regression: **fixed.**
- Lists tab, Orders table and Banana option: **fixed**, once you are on the Lists tab. Spec 45 does not get that far because it fails on Status first.
- Picture operand still matches many buttons, not just Danger.
- Plain `type` still drops characters: 7 of 10 clean runs were wrong.
- The cache request still leaves out `selected: true` on the selected tab or radio.
- `composite-dump --desktop ms-settings:` still fails the same way.

## Checks

| Item | Result | What I saw |
|---|---|---|
| Pull, `npm ci`, `npm run build` | pass | Clean on b0b253b. |
| `notepad.e2e.ts` (2 tests) | pass | 2 of 2 in 52 s. |
| Spec 45, all three apps | **fail** (2 of 3 pass) | Notepad and Calculator pass. The Test App gets through the check box, Colour combo, I agree, Green and Save, then fails: `expected the "Status" Text to be text "Saved Ada (agreed) Green", but it has text "Status" and is visible`. |
| R14-5: real types and names | **fixed** | Dump: `providers loaded`. Types in the tree: CheckBox "I agree", RadioButton "Small"/"Large", ComboBox "Colour", TabItem "Form"/"Lists", Edit "Full name", Text "Status", Button Save/Delete/Danger, Slider "Volume", Table "Orders" (after the Lists tab is shown). |
| R16-1: check box and radio vs Button | **fixed** | `"I agree" Checkbox` and `"Small" Radio` are visible. `"I agree" Button` and `"Small" Button` match nothing. |
| Colour combo box | **fixed** | `"Colour" Combobox` is visible. `select "Green" in the "Colour" Combobox` works. |
| Status label | **still broken** | The control is found as `"Status" Text`, but its text is always "Status" (the AccessibleName). After Save, after Keep, after Delete and after Danger, `has text` still sees "Status". A click of the "Danger" Button by name works; the Status check still cannot see "Danger clicked". |
| Lists tab / Orders / Banana | **fixed** | On a fresh app: `switch to the "Lists" Tab`, then Orders, Left, Banana, drag Banana to Right, all pass. The tree after the click shows List Left (Apple, Banana, Cherry), List Right, Tree, and Table Orders. |
| Picture operand, 8 vs 1 | **still broken** | `click the Button where "paint~#d32f2f>40%"`: 10 matches in the long probe, 7 in a short one. `click the "Danger" Button` by name works. |
| Plain `type` character drops | **still broken** | See the table below. |
| Foreground when another app holds focus | **still broken**, not every time | See below. |
| Cache missing `selected` | **still broken** for `selected: true` | Cache now stores some `selected: false`. It still omits `selected: true` (Form tab and Small radio in the Test App, History tab in Calculator, Fonts tab in File Explorer). The walk has those flags. |
| `composite-dump --desktop ms-settings:` | **still broken** | Same error: "This command cannot be run completely because the system cannot find all the information required." The helper still starts the program with `Start-Process -FilePath`. |
| C10 / corpus OCR (optional) | works on these dumps | Test App: OCR 28 words. Calculator: 9. Notepad: 16, `154 ms (cache), providers loaded`. I did not force a reduced tree, so the reduced-tree OCR fallback was not exercised on its own. |

### Status label

The Test App label is `Name = "Status"`, `AccessibleName = "Status"`, `Text = "Ready"` (then "Saved Ada (agreed) Green", and so on). With providers loaded, UI Automation's name is "Status". The dump has no separate value for the caption. `has text` therefore compares against "Status". Spec 45 stops here, so Lists and the picture operand never run in that test, even though they can be checked on their own.

### Plain `type`

`notepad.e2e.ts` still passes: `act type` reads the field back. The step `type "hello from PlayBlocks"` does not check the text, so spec 45 still passes.

On a clean Notepad (empty field, no restored tab), 10 runs:

| Run | Text in the field |
|---|---|
| 1, 2, 6 | `hello from PlayBlocks` (exact) |
| 3, 4, 5, 7 | `hello om PlayBlocks` (the "fr" is missing) |
| 8, 9, 10 | `hello frPlayBlocks` (the "om " is missing) |

3 of 10 exact, 7 of 10 wrong. Both misses are in the word "from".

A related new finding: `close the App` does not fully close Windows 11 Notepad. Processes and unsaved tabs are left behind, and the next open restores the old text. The first type batch in this retest appended to a restored tab, which hid the drops. The 10-run table above is after those leftover test tabs were removed (older Notepad `.bak` drafts on the machine were left alone).

### Foreground

The same error as before still appears: "Windows did not bring the session's window to the front (process … has it); click the window once and retry." In this session it failed against Settings (process 40012) while clicking the Lists tab, and against Explorer (process 32328) during a type run. When I put Settings in front on purpose and ran the type step five times, four passed and one failed with a different helper error, cut off at `Cannot convert argument "hw`. It is not fixed, and it is not every time. After a failure, a click on the taskbar lets the next run go through.

## Cache vs walk, `selected` only

Same method as this morning: one cache dump and one walk dump of the same kind of window.

- Test App: the walk has Form `selected=true` and Small `selected=true`. The cache has neither.
- Calculator: the walk has the History tab `selected=true`. The cache does not.
- File Explorer on Fonts: the walk has the Fonts tab `selected=true`. The cache does not (18 selected flags vs 19).

`selected: false` on other items is present in the cache now, which it was not this morning.

## Metrics

After replacing `desktop-winforms.uia.json` with this run's providers-loaded dump (30 nodes, no personal data), `node scripts/composite-metrics.ts` and its unit test both pass. The real Test App case is now 5/0/0 (Save, Full name, Colour, I agree, Small), which is what `cases.json` already asked for.

```
real-winforms       yes     30   0.2ms  0.3ms          5/0/0        25/0/0
total queries { right: 59, wrong: 2, missed: 2 } refind { right: 295, wrong: 0, missed: 0 }
```

The two known wrongs (shop "Far away", synthetic winforms "Full name") and the two real-notepad-ci misses are unchanged.

## Corpus

Updated `src/snapshot/corpus/desktop-winforms.uia.json` with the providers-loaded capture (`180 ms`, cache, 30 nodes). The old file was the all-Pane dump from this morning, now out of date. No personal data. I did not add Settings or File Explorer Home.

## What to send Claude

1. The Test App Status label: find it by "Status", but `has text` must read the visible caption ("Ready", "Saved Ada (agreed) Green"), not the AccessibleName. This is what still fails spec 45.
2. Plain `type` still drops characters in "from" on a fresh Notepad (7 of 10 runs). The e2e path is fine; the step does not check the text.
3. The cache request still omits `selected: true` (tabs and the selected radio).
4. The picture operand `Button where "paint~#d32f2f>40%"` still matches many buttons (7 to 10), not Danger alone.
5. `ms-settings:` still cannot be opened: `Start-Process -FilePath` does not start a URI.
6. Foreground: the "click the window once and retry" failure still happens when Settings or Explorer is in front, but not on every try. `close the App` also leaves Windows 11 Notepad tabs and processes behind.
