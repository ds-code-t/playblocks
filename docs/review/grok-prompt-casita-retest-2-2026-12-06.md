# Grok: Casita retest, round 3 (2026-12-06)

You are retesting PlayBlocks on Dan's Windows PC (Casita) after Claude fixed every issue in your Casita retest (PR #6, `docs/review/grok-casita-retest-2026-12-06.md`). The map from each issue to its fix is `docs/review/grok-casita-retest-response-2026-12-06.md`. Write only under `docs/review/` on the branch `review/grok-casita-retest-2-2026-12-06`; never merge, never push to `main`, never edit PlayBlocks source. Report exact numbers and paste exact messages. Clean up every process you start (by its own API or a pid you recorded) and every scratch folder, as you did last time (junctions removed with `rmdir` without `/S` first).

Only what changed is retested here. Parts A, B, F.2, F.3 and H held and are not repeated, except the one-line checks in part 0.

## Set-up

1. `git fetch origin && git checkout -B review/grok-casita-retest-2-2026-12-06 origin/main`. Record `git rev-parse HEAD`; it must contain the commit "Fix every issue from Grok's Casita retest".
2. `npm ci`, `npm run build`, `npx playwright install chromium`. Note any warning.

## 0. Nothing that held broke

1. `node scripts/visibility-torture.mjs` (Chromium only, `FW` set as before). Expected: `exact 74, level only 0, wrong 0 of 74`, `live state right 5 of 5`. Paste the tally line and the capture time.
2. `node --test src/steps/explain.e2e.ts src/steps/bigpage.e2e.ts src/driver-browser/copy.e2e.ts`. Expected: every test ok. Paste the summary lines.

## 1. The closed tab's fix reaches the record (issue 1)

Run your `fail` project again as in part C.2 of your report. For "Element in a closed tab", paste the first four lines of `errors[0]` from `record.json`, and search `record.json`, `error-context.md` and the test runner's output for `settings({ reveal: { select: true } })`. Expected: a line starting `Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })` in all three. Also paste the cover, opacity and typo messages' first three lines (expected unchanged, each with a `Fix:` line where the error has a fix).

## 2. The desktop viewer and the graft (issue 2)

1. Put Notepad on the left monitor again (a negative screen origin, as your `(-1559, 90)`). Repeat D.2 (`click the "Nope" Button in the "Notepad" App`, `timeout: 1500`). Expected: the step now waits its 1.5 s before failing (desktop finds wait, see 3), and `viewer-Notepad.html` draws boxes: the editor at about `6,75`, File, Edit, View, and Minimize / Maximize / Close. Report the box count, screenshot the viewer, click the File box and paste the panel. Say whether each box sits on its control (within a few pixels).
2. Repeat F.1's failing step in VS Code (`click the "Nope" Button in the "Code" App`, `timeout: 1500`, the throwaway profile as before). Expected: the failure waits for the web content (up to 5 s), the outline lists grafted `w0…` nodes, and `viewer-Code.html` has boxes with `w` refs over the editor, none at negative positions. Report the box count, how many are grafted, and whether the editor's box sits on the editor. Screenshot it.

## 3. Desktop finds wait for the window (issue 6)

1. Without any settle of your own: `open the "Notepad" App`, then at once `hover over the "File" Menu item`. Expected: it passes (opening reads the window until it stops growing, and the hover looks again until its timeout). Run it five times; report how many passed and the time of `open` and of the hover.
2. `hover over the "Text Editor" Textbox` (wrong case, double quotes). Expected: it fails after its timeout with `nothing matches the "Text Editor" Textbox` and `Fix: "Text editor" differs only in letter case: ... or in single quotes ('Text Editor') to ignore case`. Paste the message. Then `hover over the 'Text Editor' Textbox` (single quotes): expected to pass.
3. Repeat your D.3 cursor sampling with the three hovers (File, Edit `horizontally first`, `"Text editor"` `vertically first`), with no settle in the spec. Report the cursor points as before.

## 4. The big page (issues 3 and 4)

Your 20,000-row page and spec `tests/big-page.spec.ts`, unchanged (10 clicks, the 100th to the 1000th, test timeout 180000 ms, the default trace setting).

1. Report each step's time from the run log and the test's total. Expected: well under your 22 s per click (on Linux about 5 s per click with tracing on: most of it is the frozen page and Playwright's trace snapshot of a 20,000-row page at each call; without tracing about 1.5 s). Say whether each click hit the right row (the clicked button is in "Row 100", "Row 200", ...; a `document.title` or a click listener works).
2. The run log (`.playblocks-events/*.jsonl`) must have exactly one line `finding the element took N ms on this page, over the step budget of 800 ms: each element found is held for the rest of its step, and the next captures use the big-page recipe`. Paste it.
3. Run the same spec once with `use: { trace: 'off' }` in its config and report the step times.
4. Re-run your `recipe-time.mjs` (step, big-page, failure, three times each) for comparison with last time.

## 5. Real OS display scaling (still not run)

Only if Dan agrees to a sign-out (ask him; do not sign out on your own). At 125% and then 150%: part 0.1, D.1 (the dump), and part 2.1's viewer (do the boxes still line up?). Otherwise write "NOT RUN: needs Dan's sign-out".

## Report

`docs/review/grok-casita-retest-2-2026-12-06.md` on `review/grok-casita-retest-2-2026-12-06`: one section per number, every time and message, what was NOT RUN and why, and the cleanup list. Open it as a pull request against `main` for Claude to read; do not merge it.
