# Research: pickleball's special steps, as ideas for PlayBlocks

Dan's assignment (voice, 2026-12-02 22:39 and 22:42): look at pickleball's reusable and special steps (repetition, waits, chains of waits, chaining and conditionals, lists of elements, running tests together) as ideas only, and propose decoupled Blockly blocks in business language. Source: pickleball branch `3.0.0` at `7f2abc0`, its docs (`nested-steps.md`, `dynamic-steps.md`, `block-conditionals.md`, `log-and-assert-steps.md`, `component-scenarios.md`, `reserved-element-names.md`). No code was copied.

Each section says what pickleball had, what PlayBlocks already covers (after Phases 31 to 34), and what is proposed. Everything proposed is open for the final pass; nothing here is built.

## 1. Repetition

**Pickleball.** A block `until` (the parent step ends in `:`) runs its children until the condition is true, checking before each pass, 400 ms between passes. An inline `until` loops the rest of the line. `RETRY:` runs one step again until it passes. `3 times` repeats one action and stops at the first failure. Two reserved names read the loop's state: `Step Repetition` (the pass number) and `Step Duration` (time since the loop started), so `until the Step Repetition is greater than 3` runs three times, and `until the "Done" Button is displayed, or the Step Repetition is greater than 3` combines a condition with a cap. Every loop has ceilings (`pkb_stepRepeatMaxCount`, default 100; `pkb_stepMaxTime`, default 60 minutes); hitting one fails hard and the message names the setting.

**PlayBlocks today.** `press "Tab" 3 times`. The Workbench's loop block writes plain JavaScript `for` and `while`. `works(fn)` and "try to" give true or false.

**Proposed.** One C-shaped repeat block, with a "how" dropdown that changes the sentence:

| Block reads | Code |
| --- | --- |
| repeat **3 times** | `await repeat({ times: 3 }, async ({ pass }) => { ... })` |
| repeat **until** ⟨condition⟩ (check first) | `await repeat({ until: () => isTrue(...) }, ...)` |
| **do**, then repeat until ⟨condition⟩ (do first) | `await repeat({ until: ..., checkFirst: false }, ...)` |
| repeat **while** ⟨condition⟩ | `await repeat({ while: ... }, ...)` |
| **retry** until it works | `await repeat({ until: 'it works' }, ...)` |

- The condition slot is the same "true when" slot as the if block (is true, has a value, has no value, it works), so "until the Done Button is visible" is a check phrase with "works".
- `{{repeat.pass}}` and `{{repeat.time}}` replace Step Repetition and Step Duration (the innermost repeat; a nested repeat has its own).
- Ceilings with the same shape as pickleball's: at most 100 passes and the test's timeout by default, set per block in its settings ("at most N times", "for at most 2 minutes"); hitting one fails with a message that names the limit. The pause between passes is a setting (default 0.5 s).
- Whether hitting the limit fails is the block's "if it fails" setting, like any step: stop (default), soft, or ignore (then the block gives back false).
- A one-line form stays for single actions: `press "Tab" 3 times` today; propose `, 3 times` on any action phrase (`click the "Next" Button 3 times`).

## 2. Waits

**Pickleball.** `wait the "Submit" Button` polls until present; `wait Loading` until no loading element is displayed. `Loading` is a built-in, overridable category that searches every frame and open shadow root and counts only displayed nodes. A time on a wait is a soft limit: `wait the "Submit" Button, or 2 minutes` goes on without failing when the time passes. The run-wide time cap always fails hard.

**PlayBlocks today.** `wait 2 seconds`, `wait for the "Report" Link`, `wait for the "Loading" Text to disappear`, `wait up to 2 minutes for ...` (fails at the limit), `wait for loading to finish`, and now `try to wait up to 2 minutes for ...` (goes on, gives back false).

**Proposed.**
- **Loading as a category**, like Button: spinners, progress bars, `aria-busy="true"`, `role="progressbar"`, `[data-loading]`, and what the project adds in `categories/`; displayed nodes only, every frame. Then `wait for every Loading to disappear` and `wait for loading to finish` read the same thing, and a project overrides it in one place.
- **A soft limit in words:** `wait up to 2 minutes for the "Report" Link, then go on` (the same as setting the wait's "if it fails" to ignore, which already works).
- **Chains of waits ("until this or that"):** `wait for any of (the "Done" Text, the "Error" Text)` races them (today `any of` tries items one after another). The phrase gives back the one that appeared, so the next block can branch: `if it is the "Error" Text`. `wait for all of (...)` waits for every one.
- **Waiting for a value**, not an element: `wait until "{{order.status}}" equals "shipped"` (re-reads the value each pass; with a `step:` reference it re-runs the step, which covers polling a service).

## 3. Chaining and conditionals between phrases

**Pickleball.** Inline conditions (`, if the "Submit" Button is enabled, click the "Submit" Button`, then `else if`, `else`); nested children whose parent ends in `:` (passes the condition and the page context) or `?` (passes only the condition); block `IF:` / `ELSE-IF:` / `ELSE:` with phrase or expression conditions; flags such as `ALWAYS RUN`, `RUN IF SCENARIO FAILED`, `IGNORE FAILURES`, `LOG FAILURES BUT CONTINUE SCENARIO`; a semicolon chains phrases without the normal wait between them; "natural-language inheritance" carries an action across a list (`click the "A" Button, the "B" Checkbox, and the "C" Button`).

**PlayBlocks today.** Joiners (`, then`, `and`); `it` (the element, or now the full result of the phrase before); the if block with "true when"; `always`, `onFailure`, `onSoftFailure`, `onHardFailure`, `onPass`, `walk`; "if it fails" on every step; the log container; explicit `all of (...)` and `any of (...)` instead of inheritance (Dan, 2026-12-02: no implicit carrying forward). Playwright's auto-waiting makes the semicolon's "no wait between" unnecessary.

**Proposed.**
- One inline form for the common case, an optional element: `if the "Cookie" Banner is visible, click its "Accept" Button` (a phrase-level if; `otherwise` for the else). Anything longer stays an if block.
- A context row on the if block: "inside the ⟨element⟩" so the steps inside look only there (pickleball's `:` passing the page context).
- "Else if" as a second condition row on the if block (today the code form works and opens as nested ifs).

## 4. Lists of elements

**Pickleball.** Inheritance lists (`ensure the "A" Checkbox, the "B" Button and the "C" Button are displayed`), `every 2`, positions, counts.

**PlayBlocks today.** `all of (...)` and `any of (...)` for actions and checks, `every`, positions, `the number of Rows ... is at least 2`, and `get` (several things at once, each saved under its own name; frozen copies of elements).

**Proposed.**
- `none of (...)` (`ensure none of (the "Error" Text, the "Warning" Text) is visible`).
- "Which of them": `get which of (the "Email", the "SMS", the "Post" Checkbox) are checked as "channels"` gives back the ones that pass, by name.
- Several element lists in one get: `get every Row in the "Orders" Table as "rows", every Link in the "Nav" as "links"` (a key per item).
- In blocks, a list is one pill holding element pills, with an "all of / any of / none of" dropdown on it.

## 5. Running tests together

**Pickleball.** A `RUN` table: each row runs a scenario, component scenario or service call (`RunType`), picked by feature, name regex, tags, order and limit; `RunIf` gates a row; `RunKey` saves what it returned; `RunBackground` decides whether the called feature's background runs. `SCENARIO:` and `COMPONENT:` run one synchronously. Start and end markers run only part of a component.

**PlayBlocks today.** Suites (each test on its own, under one launch); flows and components (steps inside one test, with return values); named steps with `reuse: 'run'` (the first test runs it, the others wait for it and restore what it left); the run store (`to the run`) shared by every worker; `eachRow` (a test per row).

**Proposed.**
- **Suites run together or in order:** a suite setting "at the same time" (Playwright workers, the default) or "one after another" (one worker, in the listed order).
- **One waits for another:** a suite (or a test) can say "after ⟨suite or test⟩"; PlayBlocks writes Playwright project dependencies, so the dependent tests start only when those pass (Playwright's own setup-project mechanism; nothing new at run time). A "when it fails: skip the ones after / run them anyway" setting.
- **Waiting on a value another test saves:** `wait until "{{run:orderReady}}" has a value` (polls the run store, with the same limits as any wait). This covers "test B waits for test A to reach a point" without coupling the tests.
- **Several things at the same time inside one test:** a "together" C-block with lanes (`await together(async () => { ...Alice... }, async () => { ...Bob... })`), each lane in its own user's browser; the block ends when every lane ends, and fails if any lane fails (or by each lane's "if it fails").
- **A table of flows to run** (pickleball's RUN table, without the column vocabulary): a "run each row" block whose rows name a flow and its inputs, with a "run if" column (a "true when" pill) and a "save as" column.

## Questions for the final pass

1. Repeat: one block with a "how" dropdown (as above), or separate blocks for times, until and retry?
2. Should hitting a repeat or wait limit fail by default (pickleball: yes, hard), or give back false?
3. Loading as a category: which signals count by default (aria-busy, progressbar, data-loading, class names like `spinner`)?
4. "Any of" waits race the items; should "any of" actions (click whichever is there) also race, rather than trying in order?
5. Inline `if ..., click ...` in sentences, or keep every condition a block?
6. Running tests in order or after another: suite settings (data file) only, or also a per-test "after" in code?
7. The "together" block: lanes per user only, or any steps?
