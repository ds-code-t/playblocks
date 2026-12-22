# The judgment calls of the runner, checked on main

Chat `research-calls-runner-1221`, 2026-12-21. It reviews the calls listed in `docs/open-items.md` for phase 6b (steps 1 to 5), frame reads, a still page's read, the run timeline, and steps 1c, 2e and 2f, each against main, `AGENTS.md`, `docs/principles.md`, the locks and the held calls. It changes nothing but this page.

Main at `847c723`, on Linux with the installed Chrome, Node 22.24, two cores. In progress: this first version holds the questionable calls found so far; the line for each call follows.

## Questionable, most doubtful first

1. **6b step 4, "Finding by words": `in` and `near` have a second reading "left for a later pass".** It is more than two words, and the two readings disagree. With a button at the top right and one at the left lower down, `ensure the "Far" Button is above the "Base" Button` holds, and `ensure the "Far" Button above the "Base" Button is visible` finds nothing; `right of` does the same. The check (`relate` in `src/steps/lexrun.ts`) compares edges; the filter (`matchDescription` in `src/snapshot/query.ts`) also wants the two in one column or row. This is against the principle that checks and filters go through one predicate, and principle 25. No step of the plan takes it. Recommend: one function for the place words, read by both, in a step of its own or with 3m, which already works on `before` and `after` in `relate`.
2. **6b step 2, `enter` with no thing types "where the focus is".** When nothing has the focus, `enter "zz"` passes and types nowhere (on a page with one empty text box, before any click and after a click on a button). A test that lost its focus passes. Recommend: `enter` with no thing fails when what has the focus takes no text, and says so; `press` stays as it is.
3. **6b step 4, "The frame's ids": a text box with a list of suggestions is a Combobox and no Textbox.** A person sees a text box, writes `enter "O" into the "City" Textbox`, and is told `no Textbox is called "City"`, naming another field. Built-in definitions are named by what a person sees, never by the markup behind them. Recommend: Textbox takes it too.
4. **6b step 4, the table's rules: `empty` and `filled` do not read a field's value on a list with nothing chosen.** A list that takes several, nothing chosen, is `blank` and `filled` at once, and `is empty` fails: the rule falls back on the text of its options (`src/element-types/states.ts`). Recommend: the value decides whenever the element has one, as `blank` does.
5. **6b step 2, `get` from elements is refused on a live session.** On a browser session, `get every Button` says it needs a browser page, "because the step runs in an app". The page is there. Held call 4: an agent may get a different shape, never a different answer. Step 6b-3 rewrites `get`; recommend it says there that a session's page is a page.

## Overtaken, to delete

- **6b step 4, "the table's two rules agree on a page".** There is one rule: `src/element-types/states.ts` holds the frame's rule alone since a page finds in the frame, so nothing is left to agree and the one difference it keeps (an element with no size) is gone: `is visible` fails with `no size`, `is hidden` holds.
