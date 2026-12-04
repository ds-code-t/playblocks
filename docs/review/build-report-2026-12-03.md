# PlayBlocks build report, 3 December 2026

**Status: done.** Everything locked in the review on 3 December is built and on main. The last
commit is e4285ae.

## Verified

- The project check (types, lint, module boundaries, licences, unit tests) passes.
- The demo project passes all 183 of its tests.
- The Workbench end-to-end tests pass, 53 of 53.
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

## Not done yet (known gaps)

- Marking a dropdown as required "with these options" only checks that the dropdown is visible.
- A Lighthouse audit around a step would need a new package (Apache-2.0 licence, so allowed). Adding it needs your approval.
- The timing test hasn't been run on your Windows PC yet. The delay you noticed is likely start-up on your PC, the 0.4 seconds each command-line call spends starting Node, or the agent's own thinking time between calls. Connecting the agent over MCP avoids the Node start-up.

## No open issues

Nothing is failing and nothing is waiting on you. Every judgment call I made is listed in
`docs/review/build-2026-12-03.md`.

## Suggested next step

Run the same timed walkthrough on your PC, to find where the delay you noticed comes from.
