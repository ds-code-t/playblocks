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
