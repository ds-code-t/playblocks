# Grok: Casita retest after the composite check (2026-12-06)

You are retesting PlayBlocks on Dan's Windows PC (Casita) after Claude fixed every issue in your composite check (PR #5, `docs/review/grok-composite-check-2026-12.md`). Write only under `docs/review/` on a review branch (`review/grok-casita-retest-2026-12-06`); never merge, never push to `main`, never edit PlayBlocks source. Report exact numbers and paste exact messages. Clean up every process you start (by its own API or a pid you recorded) and every scratch folder.

## Set-up

1. `git fetch origin && git checkout -B review/grok-casita-retest-2026-12-06 origin/main`. Record the commit (`git rev-parse HEAD`); it must contain the commit "Fix every issue from Grok's composite check".
2. `npm ci`, then `npm run build`. Note any warning.
3. `npx playwright install chromium firefox webkit`.
4. Frameworks for the torture page, as before: `npm i --prefix C:\pb\gcc\scratch\fw react@18 react-dom@18 vue@3 @angular/core@19 @angular/common@19 @angular/compiler@19 @angular/platform-browser@19 rxjs tslib bootstrap@5`, and `set FW=C:\pb\gcc\scratch\fw\node_modules` (PowerShell: `$env:FW=...`).

## A. The torture page, unmodified script (issue 1 and 2)

Run, each engine separately: `node scripts/visibility-torture.mjs` with `ENGINE` unset, then `ENGINE=firefox`, then `ENGINE=webkit`.

Expected on each: no crash (the EISDIR fix), `exact 74, level only 0, wrong 0 of 74`, `live state right 5 of 5`, and every reveal visible except the plain covers and native lists (`n/a`). The new rows V80 to V91 are your W cases. V83 is `zoom: 0`, which every engine computes as `zoom: 1` (measured: `getComputedStyle(el).zoom` is `1`, the box is full size), so its expectation is now visible; your W14 expected hidden. Report each engine's tally line, its capture time, and any row that is not `exact`.

## B. Your extra page again (issue 2)

Run your own `docs/review/grok-composite-check-2026-12/visibility-torture-variants.mjs` on your `extra/index.html` with the three engines, as in part 2 of your report. Expected: W01, W02, W10 (`open`, and the reveal makes it visible), W12 (`hidden`, "outside the clipping box"), W22 ("no ink (the same colour as the image behind it)"), W24, W25 ("too small to read"), W27 (`tab`, and the reveal makes it visible) all right. W14 is visible (see A). Report the table.

## C. Failures explain themselves (issue 3 and 4)

1. Run `node --test src/steps/explain.e2e.ts` (it is your `fail` project, as a regression). Expected: `ok 1`.
2. Then run your own `fail` project again exactly as in part 3 of your report (with the junction to `@playwright/test`). For each test, paste the first three lines of the failure message from the run record and the evidence lines in `diagnosis.md`. Expected:
   - Element under a cover: a line `The composite: n3 (button "Covered") is covered by n4 (div): a person would wait for it to go, or close it first`, and `diagnosis.md` has an `n3 (button "Covered")` evidence line.
   - Element in a closed tab: fails at once (well under its 2500 ms), saying `a person would first click the "Two" Tab`, with a fix naming `settings({ reveal: { select: true } })`. Also run it once with that setting added to the test: the click then lands (the test fails only on your forced `has text "nope"`).
   - Opacity 0.01: the click is refused: `the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it`.
   - Cross-origin iframe: search every file under the project's `playblocks-results` and `test-results` (error-context.md included) for `hunter22` and `parent-secret`. Expected: no hits. Report the count of files searched.
   - Every failure's `diagnosis/` now also has `viewer.html`: open one in Chrome, take a screenshot, and say whether the boxes sit on the elements.

## D. Desktop (issue 5, call 12's desktop half, not run before)

1. `node scripts/composite-dump.ts --desktop notepad.exe --name notepad --out C:\pb\gcc\scratch\desktop`. Expected: no OCR crash (the line says a count, "not available here", or a failure message), and a second file `desktop-notepad.snapshot.json`. Load it with `new Snapshot(JSON.parse(...))` and run `evidence()` on the text editor and the File item; paste both. Loading the raw `.uia.json` must now fail with "this is a raw desktop tree, not a snapshot" and a fix.
2. A failing desktop step, for the viewer: a spec with `await pb('open the "Notepad" App')` (or the app folder form your earlier runs used) and then `await pb('click the "Nope" Button in the "Notepad" App', { timeout: 1500 })`. Expected: the test's `diagnosis/` has `viewer-Notepad.html`. Open it in Chrome: the window picture with boxes over the editor, the menu items and the title bar buttons. Say whether the boxes line up with the controls (within a few pixels), and paste what the side panel shows after clicking the File box.
3. Mouse paths on the desktop: in Notepad, `hover over the "File" Menu item`, then `hover over the "Edit" Menu item horizontally first`, then `hover over the "Text Editor" Textbox vertically first`. Watch or record the cursor; say whether each move went along the row first, then down (or down first). No assertion in PlayBlocks; your eyes or a screen recording.

## E. Real OS display scaling (not run before)

Only if Dan agrees to a sign-out (ask him; do not sign out on your own). At 125% and then 150% Windows scaling: repeat A for chromium only, D.1, and D.2's viewer (do the boxes still line up?). If Dan does not agree, write "NOT RUN: needs Dan's sign-out" and move on.

## F. Electron (VS Code) and the copy in the same engine (call 13)

1. Repeat your VS Code graft check (part 5): `spacesOf`, `mapBox` for a grafted node. Then make a desktop step fail inside VS Code (`click the "Nope" Button in the "Code" App`) and open the `viewer-*.html`: do the grafted web nodes' boxes sit on the editor?
2. `node --test src/driver-browser/copy.e2e.ts`. Expected: 3 tests ok (the copy records `data-pb-engine`, `data-pb-version`, `data-pb-viewport`; other sizes; one component).
3. Open one of C's `diagnosis/copy.html` files in Chrome and read the `<html>` element's `data-pb-engine` and `data-pb-version`.

## G. Recipes and budgets (some timings not run before)

On your 20,000-row page (`recipe-time.mjs`), add `RECIPES.step`, `RECIPES['big-page']` and `RECIPES.failure`, and time each three times. Then run a spec with 10 steps on that page (`click the 100th "Go" Button` and so on) and read the run log: after the first capture over the step budget (800 ms) there must be one line "the page's capture took N ms, over the step budget of 800 ms: the next steps use the big-page recipe". Report the times and whether the line appeared.

## H. Agents on Windows

`playblocks session start <your extra page URL>`, then `variants`, `variants --try`, `resize 600 900`, `device phone`, `device desktop`, `snapshot viewer <a saved snapshot>`; paste each answer's first lines.

## Report

`docs/review/grok-casita-retest-2026-12-06.md`: one section per letter, every number, every message, what was NOT RUN and why, and the cleanup list.
