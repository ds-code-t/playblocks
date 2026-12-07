# Build 2026-12-07: batch 8, seeing the page (G123 to G126)

**Locked and not built (read first):**

- **G123, batch 5's sub-composites:** not built (see `build-2026-12-07-batch-5.md`). The step-down is removed; giant pages are read by the viewport walker (DevTools' node count over `huge`, 30,000) and steps find words first on the live page, so nothing needed the sub-composites to pass the big-page tests.
- **G126, no stopgap removed:** measured, batch 5's words-first locator makes none of CS 65 to 69 unnecessary (below). They stay; this is the build's finding, not an omission.

## What was built

- **G123 (CS 45):** no step-down to a lighter recipe. A capture or a find over the recipe's budget is said once per page in the run log and nothing else changes; `LIGHTER` is gone from the snapshot module. Where: `src/steps/capture.ts`, `src/snapshot/recipes.ts`.
- **G124 (CS 50, 51):** the 4 px "too small to read" floor and the "stands out enough" contrast floor were already ordinary inherited settings (`visibility.text`, `visibility.ink`, beside `opacity`), used by the snapshot. The live checks now use them too: `is visible`, `is displayed`, `is invisible` and their negations ask, after the browser's own visibility, whether a person could see and read it (opacity down the tree, text drawn at the floor or larger after zoom and scaling, contrast with the colour behind it; a background picture counts as standing out). The answer is the same in human and full mode. Where: `readableBy` and `checkState` in `src/steps/run.ts`. Test: `states.e2e.ts`.
- **G125 (CS 54, 55):** each reveal kind was already an inherited setting (scrolling on, opening off). Now turning an opening kind on shows a warning on the settings block (the Workbench's settings panel); each time a step opens something by itself the run log says so (`opened by itself (reveal: expand on): click the "More"`, browser and desktop); a step that still fails after opening something says it tried (`PlayBlocks opened it by itself first (...), and the step still failed`). Where: `src/steps/run.ts` (`autoOpened`), `src/steps/ondriver.ts`, `src/workbench/site/app.js`. Tests: `reveal.e2e.ts`, `settings44.e2e.ts`.
- **G126 (CS 65 to 70):** kept, with the reasons below. CS 70: no test in this repository expects the W27 panel (Grok's extra page) to show; nothing to correct.

## Judgment calls (what, why, how to undo)

1. **Visible reads the floors on the element's own text only.** An element with no text of its own (an icon button, an image) is judged by the browser's visibility and its opacity alone; one readable text node is enough. Contrast uses the WCAG ratio against the first solid background up the tree (white when none), as the snapshot's ink check does in spirit; semi-transparent text colour is not blended. Undo: `readableBy`.
2. **The positive check keeps Playwright's own wait and message first** (`toBeVisible`), then waits for readability with its own message ("visible, but too faint or too small for a person to read"); negative and `invisible` checks poll the combined rule.
3. **The warning shows whenever an opening kind is on for the block**, whether set there or inherited, so a block below the master block shows it too.
4. **The run-log lines for opening by itself are warnings**, since the locked note calls auto-opening unreliable; a scroll into view is not logged (it is on by default and harmless).
5. **The stopgaps (CS 65 to 69) stay.** The profile of the words-first find on 20,000 rows (`scripts/wordsfirst-measure.ts`, batch 5) is about 1.3 to 1.7 s per resolution, a little more than the engine without the routes; a step resolves its element several times, so holding the element found once (65) matters more, not less. Finding counted toward the budget (66) is the only sign a page is big. Filters on candidates (67) and labels read from the labels' side (68) are what keep each resolution near a second. The frozen page reuse (69) has nothing to do with finding.

Tests: `npm run check` passes; e2e `states`, `reveal`, `settings44`, `markers`, `explain`, `capture`, `bigpage`, `wordsfirst`, `runlevel` pass.
