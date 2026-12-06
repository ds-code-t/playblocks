# Judgment calls, night of 2026-12-05

Dan asked (02:23 to 02:27) for everything locked to be finished overnight. He also asked that Grok's reports be checked and their conclusions built, and that each call be listed here for review in the morning. Each entry says what was decided, why, and how to undo it.

## From the Casita PC round (`docs/review/casita-2026-12-05.md`)

1. **MSAA roles for bare Windows Forms panes.** UI Automation's client-side providers fail to register on Casita PC, and the error used to be swallowed. Bare panes now take their type from MSAA (`oleacc`, `accRole`) when they have a window handle. The window class is the next fallback. Grok showed MSAA tells check boxes (44), radio buttons (45) and push buttons (43) apart there. Not yet confirmed on Casita: it needs another Grok run of spec 45.
2. **The documented provider registration first.** The helper now tries `ClientSettings.RegisterClientSideProviders(...ClientSideProviderDescriptionTable)` before the assembly-name call. Each tree reports whether the providers loaded (`providers` in the dump; the snapshot's source note).
3. **Cached patterns.** The one-request cache now adds the patterns themselves, so selected tab and list items are marked again, as with the walk.
4. **Same-row labels win.** A label on the same row, to the left, now beats a text above a control further down. This fixes the "Colour" combo box, a regression from "one label names one control". Labels found by position score at most 0.99; 1 stays for explicit labels.
5. **Not done:**
   - The Status label: the Test App's `Status` is its Windows Forms control name, which only the providers or a cross-process `WM_GETCONTROLNAME` read can give.
   - The tab pages.
   - The `paint~` match that picks 8 buttons: likely a DPI mismatch between UI Automation rectangles and the window picture, to be measured on Casita.
   - The `type` step that dropped characters in a fresh Notepad.

## From the zero-matches investigation (`docs/research/zero-matches.md`, `zero-matches-grok.md`)

6. **`every` and `all` need at least one element.** This applies to checks and to actions (`click every Button` with none is an error). Before, `every` passed on zero, and `click every` did nothing. Both reports agree. A page that has not drawn yet can no longer pass `every`. The error says how to write "none is fine": `ensure no X is not ...`. This reverses part of the 2026-12-04 15:36 lock ("every has no minimum"). To undo it, restore `ok === n` in `runQuantifiedCheck` and remove the zero check in the action path.
7. **Left for Dan:**
   - Case 6: does a plural after `any` mean two? Both reports say English reads "any buttons" as one or more. Dan said two at 02:13, and the grammar today treats the plural as agreement only.
   - The `if any` wording: the comma form clashes with the phrase splitter.
   - `no X` passing at once on a page that has not drawn.

## From the unfilled-templates investigation (`docs/research/unfilled-templates-grok.md`)

8. **Grok's design, steps 1 to 3, built.**
   - A missing reference inside text stays as written. It is noted from the parse (`takeHoles`), never found by scanning for braces.
   - Typing, filling, selecting, navigating and service-call requests fail on unfilled templates and name them.
   - The new setting `unresolved` is `error` by default; `allow` switches the check off per block.
9. **Steps 4 to 6 built later the same night:** saved text keeps its unfilled list and is resolved again when read; flow inputs carry it (a template that appears verbatim in an input value is taken to be that value's). **Not built yet:**
   - The "is fully resolved" phrase.
   - The read-but-never-checked hint.
   - Open for Dan: the same-name collision, and braces in data-tree payloads.

## Other calls tonight

10. **Retention is applied by a worker, not by the reporter.** The reporter runs in Playwright's main process and cannot read the master block, so the first worker of each launch prunes. `records pin` keeps a launch.
11. **Mac probe.** GitHub's Mac runner is already trusted for Accessibility. The Mac driver ran on a real Mac for the first time, and two helper gaps were found (Calculator's buttons have no names; typed text is not read back). Both fixed and confirmed on the runner: buttons with only an identifier are named from it in words ("Seven", "All Clear"), and the helper reads AX attributes itself when System Events leaves them out or empty.

12. **Health probes allow unfilled templates.** `checkServices` sends read-only calls without values, so a call like `getPrice` with `{{item}}` goes out as written instead of failing the probe (found by CI after the unfilled-templates change).
13. **A document's children go after it.** Once the provider table loaded on CI, Notepad's document got scroll-bar children, and markup inside a `<textarea>` became its typed text. Its children are now written after it.

## From the composite deep test (`docs/review/composite-deep-test-2026-12-05.md`)

14. **A modal dialog comes first.** Anything outside an open modal dialog is reachable only after closing it, wherever it is, not only where the dialog covers it. Undo: drop `#modalLevels` in `src/snapshot/snapshot.ts`.
15. **Names from content are spaced by block.** A table row reads "Ann Delete", as browsers name it, not "AnnDelete". Node text follows the same rule. Names stay matched exactly, so `in the "Bob" Row` still does not find the row "Bob Delete": use `in the row containing "Bob"`. Whether a row should also answer to its first cell or row header is left for Dan.
16. **Lookalikes are told apart by their row.** A fingerprint keeps the text of the row, list item or card around an element that has lookalikes on the page. Another row's "Delete" no longer counts as the element; when the row is gone, the element is reported gone. A row whose text changes completely (a rename) also reports it gone. Undo: drop `context` in `src/snapshot/identity.ts`.
17. **The frozen snapshot.** Frozen pages keep boxes, the window size and the scroll, and the snapshot commands read a `.page.gz` as a snapshot. Boxes are left out of the change hash. Picture mode's outline marker was renamed to `data-pb-outline` so it does not clash.

## From the Casita retest (`docs/review/casita-retest-2026-12-05.md`, Grok)

18. **A label's caption is its text.** A Windows Forms label named "Status" by its accessible name keeps that name and takes its window text (`WM_GETTEXT`) as its text, so `has text` and `save` see "Saved Ada (agreed) Green". To confirm on Casita (spec 45).
19. **Selected state from the live element.** The cache still dropped `selected: true` on the selected tab and radio, so for those kinds the helper asks the live element when the cache says not selected (one call each).
20. **URIs open through Explorer.** `ms-settings:` and other protocol links start `explorer.exe` with the link, and the window is found as for any app that hands its start on.
21. **Plain `type` is read back.** With no element named, typing goes to the focused element and is read back and retyped as with a named element, when that element has a value. To confirm on Casita (7 of 10 runs dropped letters).
22. **DPI trial, off by default.** `PLAYBLOCKS_DPI_AWARE=1` makes the helper per-monitor DPI aware. Grok should run the `paint~` probe on Casita with and without it; if it fixes the 7-to-10 matches, it becomes the default.
23. **Clock race.** `set the clock to` starts the clock a second early, then pauses at the time, so a slow machine never asks to "fast-forward to the past" (Windows CI).
24. **Not done:** the foreground failure while Settings or Explorer is in front (not every time); Windows 11 Notepad keeps tabs and processes after `close the App` (its session restore).

## From the Casita retest 2 (`docs/review/casita-retest2-2026-12-05.md`, Grok)

25. **Classic dialog boxes are dialogs.** A `#32770` window inside the app (a message box) reads as a dialog; the app's own top window never does, since answering it would close the app. Desktop dialogs are not marked modal: on the desktop a reveal step would answer the dialog by itself (Escape), which a test should do on purpose.
26. **Disabled means wait, then fail.** A desktop click, typing or other input on a disabled element waits for it to be enabled (the step's wait time) and then fails with "is disabled", as Playwright does on a page. Before, the click went to the disabled form behind a message box and the step passed.
27. **URIs and an app already open.** After opening a URI, the window that comes to the front is taken. A window that was already in front is not, so nothing is attached by mistake.
28. **`paint~` with 7 matches at 100% scale.** Not a DPI cause. Not fixed: the next retest should save the window picture the query scored (`composite-dump --desktop`) and run the query on that dump with `--explain`, to see each button's paint share. One guess to check first: the picture was taken while another window (Settings) was in front.

## From the Casita retest 3 (`docs/review/casita-retest3-2026-12-05.md`, Grok; Dan's request 09:30)

29. **Picture operands on the desktop.** A desktop step writes its target as `X AND (paint~...)`, as the page path does, so the picture is scored (Grok's three-line fix, done with ordinals, `every` and checks too). Test from Grok's saved Test App tree and picture.
30. **Foreground in three tiers.** The usual call four times, then with a tap of Alt (Grok: works with Settings in front), then once a minimize and restore. The Alt tap goes to the window in front, which may enter its menu mode for a moment.
31. **A Store app already in front.** After opening a link, if nothing changed in front for 2 s and the window in front is a Store app frame (`ApplicationFrameWindow`), it is taken. A desktop program in front (a terminal, an editor) never is.
32. **"the next Dialog" answers one already open;** "the Dialog" (no "next") answers the one open now and fails when none shows.
33. **Grid cells.** A UI Automation `Custom` element whose type word is "row" or "cell" reads as a row or cell; a cell named like "Item Row 0" is named by its value. Spec 45 now checks `the "Tea" Cell` on a real desktop: unconfirmed until Grok's retest, since the CI runner shows no controls.
34. **Notepad's restored tabs** are documented, not cleared: deleting another program's state is not PlayBlocks' place. **Reviewed with Dan (17:48):** agreed, and a test cleans up only its own work: it opens its own tab, checks the tab holds what it typed, and closes that tab without saving, leaving other tabs alone (test 45).
35. **Deep test items closed:** agent sessions record canvas text; frozen pages keep hit tests. Left for Dan: rows answering to their first cell, and lookalikes in renamed rows (gaps G31). The publish block stays a question (G26).
