# PlayBlocks build report, 3 December 2026

**Status: done.** Everything locked on 3 December, the evening items included, is built and on
main, and CI passes on Linux and Windows.

## Verified

- The project check (types, lint, module boundaries, licences, unit tests) passes.
- The demo project passes all 186 of its tests.
- The Workbench end-to-end tests pass, 54 of 54, and the audit test passes on Linux and Windows.
- The other end-to-end tests pass: 18 passed and 4 skipped. The skipped ones only run on Windows.
- CI on GitHub passed for every commit, the last one included.

## What was built, in order

1. **A new look for the Workbench.** Graphite and amber instead of white.
2. **Picture mode and the Run view.**
   - Picture mode shows the saved page of each step, with numbered markers.
   - Clicking an element adds a step for it.
   - Right-click offers "Mark as required" and "Check this page here".
   - The flip-book plays the steps one after another.
   - The Run view shows one run, view only: the saved page beside what the run saw, with a way to accept a changed page as the new saved one.
3. **Reserved objects.**
   - `$SYSTEM`: facts about the machine and the run.
   - `$BROWSERS` and `$BROWSER`: the open browsers, live.
   - A project can add its own with `defineConstant` and `defineLive`.
4. **Saving rules.**
   - "if" after an action: `click … if visible`, `save … if non-blank`.
   - Key rules throw an error unless set to ignore.
   - Keep N with roll, ignore or error when full: `keeping the last 3`, `keeping the first 3`, `keeping 3 at most`.
   - Secret keys (`as a secret`): masked in logs, run records, frozen pages and the network watcher.
5. **Commas.** After a comma, a phrase with no verb of its own uses the verb before it. Two phrases joined by "and" without a comma give an error that shows the fix.
6. **Lists and conditions.**
   - Lists in parentheses: `(A, B, or C)`.
   - Chains of checks, and `not`.
   - A phrase can be a condition: it is true if it works.
   - Context lists, `not in`, and under, above and near.
7. **The end step.**
   - It ends this flow, a named block or the test.
   - It can end as passed, failed or soft failed, return a value, and skip cleanup.
   - A failed step's record says why: not found, not visible, not enabled, covered or timed out.
   - `ensure` and `verify` blocks wrap other steps.
8. **Folding.**
   - Steps dropped onto a pill fold into it; several steps become one group.
   - A step pill dragged out onto the board becomes blocks again.
9. **Field suggestions.** When you reach into a named step's pill, the Workbench suggests its fields from the schema and from past runs, with sample values.
10. **The browser's properties.**
    - Settable at any time: screen size, colour scheme, location and more.
    - Device, time zone and language can only be given when a browser opens.
    - Cookies, local storage and session storage can be set, saved and cleared.
11. **Profiles.**
    - A panel lists the Playwright projects in the config.
    - You pick the ones Workbench runs use.
    - Your own settings (show the browser, base URL, pace) are never committed.
12. **The frozen-page check as a step.** Steps nested under it run only when it holds.
13. **Agents and responsiveness.**
    - **Tool list:** agents now see 43 common tools plus one tool that runs any operation by name, about 4,400 tokens instead of 13,500.
    - **Agent guide:** a guide for agents working in a project, which can be written into that project's AGENTS.md.
    - **Watch stream:** browser warnings such as blocked cross-site requests now appear in it.
    - **`vitals`:** a new tool for page-speed numbers.
    - **Blinking cursor:** walkthroughs show one where to type.
    - **Timing test:** a test times each hand-off between the agent and the person. Each took under 0.15 seconds in the cloud.

14. **The value-style dictionary** (asked for by voice at 18:16). A pill's outline and a small
    mark now show where its value comes from and whether it can change: external reference ↗,
    run constant ◆, constant ◇, fixed at opening 🔒, live ∿, secret •••. A legend sits under
    References. Setting a browser property that is fixed at opening is flagged on its block.

15. **Match modes, the same everywhere** (evening build). Values, element names, desktop labels
    and dropdown options all follow the quotes: "x" normal (whitespace tidied, case kept), 'x' any
    case, `x` exact, ~x~ letters only. Line breaks only count when the expected text has one.
    Element names in double quotes now match case.
16. **Dropdown options.** `ensure the "Color" Dropdown has [exactly] the options (...)`; in
    picture mode, "Mark as required" on a dropdown opens a small editor of its options.
17. **Lighthouse audits.** The `audit` tool for agents (MCP, command line, API), an "Audit page"
    button in the Workbench (scores, main metrics, what to fix first, the full report), and a
    temporary `audit the page` step that runs only in sandbox runs and is never saved. axe-core's
    MPL-2.0 licence is allowed as a named exception, as you approved.

## Not done yet (known gaps)

- The timing test hasn't been run on your PC yet. On a Windows CI machine every hand-off took under 0.1 s (start-up about 2 s, once 15 s cold). The delay you noticed is likely start-up on your PC, the 0.4 seconds each command-line call spends starting Node, or the agent's own thinking time between calls. Connecting the agent over MCP avoids the Node start-up.

## No open issues

Nothing is failing and nothing is waiting on you. Every judgment call I made is listed in
`docs/review/build-2026-12-03.md`.

## Suggested next step

Run the same timed walkthrough on your PC, to find where the delay you noticed comes from.
