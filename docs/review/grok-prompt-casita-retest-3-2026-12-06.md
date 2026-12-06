# Grok: Casita retest, round 4 (2026-12-06)

You are retesting six fixes on Dan's Windows PC (Casita), from `main` at the commit named in the coordinator's message. Do not edit PlayBlocks' source. Work in a branch `review/grok-casita-retest-4-2026-12-06`, write your report at `docs/review/grok-casita-retest-4-2026-12-06.md` with raw output under `docs/review/grok-casita-retest-4-2026-12-06/`, and open a pull request (do not merge it).

Set-up: `npm ci`, `npm run build`, `npx playwright install chromium`. Run every part at 100% display scaling first. Then, only with Dan's permission to sign out, repeat parts 5 and 6 at 125% and at 150% (Settings, Display, Scale), and set it back to 100% at the end.

For each check give: the command, the exit code, the time, the expected result, what you got, and "matches" or "MISMATCH". Quote raw output; do not summarise numbers you did not measure.

## 1. The fix line reaches the CLI's own output

The fail project from round 3 (`tests/explain.spec.ts`, the six tests of `src/steps/explain.e2e.ts`). Run `node dist/cli/bin.js test explain.spec.ts` with stdout to a file (not a terminal).

- Expected: the JSON envelope's `err.msg`, for "element in a closed tab", contains `Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })`.
- Also expected: "typo in a name" still shows its `Did you mean` line.

## 2. A failing Notepad step no longer waits 5 s for web content

`npx playblocks step 'click the "Nothing here" Button' --app notepad.exe --timeout 1000` (or the round 3 harness). Five runs.

- Expected: each fails in about 1.5 s (round 3: 6.9 s). The failure's capture does not wait for a graft (Notepad's DevTools port answers with no page, or does not answer within about 1 s).
- Control: an Electron app (VS Code, as in round 2) still grafts its web content into the failure's snapshot.

## 3. Fresh Notepad opens find the File menu

Open Notepad fresh 20 times (`open the "Notepad" App`, then `hover over the "File" Menuitem`), closing it each time.

- Expected: 20 of 20 find the File menu (round 3: 1 of 5 kept a tree of only the tab strip for the whole 5 s).
- When it happens, the run log says the window was read again (`the window was replaced: reading the program's main window again`). Quote that line if it appears.

## 4. Held finds say so

The big-page test of round 3 (`src/steps/bigpage.e2e.ts`, or the 20,000-row page). Read the run log.

- Expected: one line per page saying finds are held for the rest of each step (`finding an element on this page took N ms: each element found is held for the rest of its step`), even when the finds stay under the 800 ms budget. The over-budget line appears only when a find goes over the budget.

## 5. The desktop snapshot says its scale (100%, 125%, 150%)

`npx playblocks session start --app notepad.exe`, then `npx playblocks snapshot` and open the JSON.

- Expected (the default helper, `PLAYBLOCKS_DPI_AWARE` not set): `frame.scale` is 1, 1.25 and 1.5 at the three scalings; `meta.dpi` is 96, 120 and 144; `meta.dpiAware` says how the boxes were measured (`unaware` or `system` here); `frame.screen` gives the visible screen's work area (no taskbar) in the same pixels as the boxes.
- With `PLAYBLOCKS_DPI_AWARE=1` once at 150%: `meta.dpiAware` is `per-monitor` and `frame.scale` is 1 (the boxes are then in real pixels).

## 6. The window picture matches the boxes (100%, 125%, 150%)

On the same session: `npx playblocks screenshot` and `npx playblocks snapshot viewer <snapshot.json>`.

- Expected: the picture is the window itself (PrintWindow with full content), in the same pixels as the boxes: menu labels, the tab title and the status bar show their text (round 3 at 125% and 150%: flat pixels), the system icon sits where its box is.
- Move the window so it runs past the bottom of the screen. Expected: no black or taskbar rows in the picture; boxes below the screen's edge are marked off-screen in the viewer (dashed, with "off screen" in their details).
- Say for each scaling whether every box you checked lines up with its pixels (check at least: File, Edit, View, the tab title, the text area, the status bar).
