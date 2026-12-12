# Build: the grammar held on 2026-12-11, into the core of PlayBlocks

Started 2026-12-11 21:55 (chat `build-sandbox-1211`).

**Not finished. Read this first.** Of the 57 held sentences in `src/lexicon/held-2026-12-11.test.ts`, the core read 31 when this build started and 26 were marked todo. The list at the end of this file says which slice builds each, and is kept current as slices land. Batches 29 to 37 (gaps G178 to G186, "the sandbox first, the application after") are in the same state: the core's grammar module (`src/lexicon`) is at batch 28.

**Why now.** Dan, typed, 2026-12-11 20:33: "I can't review it right now. If it looks good to you then just keep going". Dan, typed, 20:58: "As long as the underlying math and logic of the grammar is good, then we can tweak the cosmetics of the blocks later. I want to prioritize integrating everything we decided into the core of PlayBlocks."

**Status of what is built here.** Nothing is locked. It is built from the holds in `docs/design.md` (2026-12-11) and from the locked batches 29 to 37, for Dan's review afterwards. Where a hold left a choice open, Claude's call is listed under "Calls" below.

## How the work is measured

`src/lexicon/held-2026-12-11.test.ts` holds one line per held sentence, each read by the core's own readers (`actionQuery`, `parseCheck`, `parseLoopHead`, `parseSentence`). A sentence the core does not read yet is marked `todo` with its slice. A slice is done when its marks are off, its own tests pass, and the type check, the lint and the whole unit suite pass. The sandbox's `checks/locked.mjs` holds the same sentences as blocks.

## Order of the work: the logic first

1. **The how-many words, as one table.** `some` where a word tests; `the only`; a count and `the only` after `for`; then the evaluator reading one definition per word (how a test tallies, what an action takes, what happens on nothing) in place of its separate branches for `every`, `any` and `no`.
2. **The word in front of a group:** `none of`, `2 of`, `at least 2 of`.
3. **`is`:** `is the …` (the same found element); `is a …` as a filter.
4. **`labelled`** in the lexicon reader (the older sentence reader has it); **`has a value`** as a claim and a filter.
5. **A unit after a number** in a comparison (`less than 2 hours`): units as variants of `duration`.
6. **The failure-mode slot:** `try` as a check's verb, `verify` / `try` in front of an action, `if verified`, `if able to`, and both after `else if`.
7. **`run test`, `run flow`** as ordinary steps; **the raw phrase**.
8. **What a comparison word reads** (17:35): the two matchers (`src/describe/match.ts`, `src/lexicon/evaluate.ts`) brought to one rule: the value, with the name and `labelled` reading the label.
9. **From investigation 6:** large values as files (held 17:58); an owner for the mask store and the compiled-expression cache; a bound on the save history.
10. **The Workbench** follows the lexicon once the above is in; block cosmetics after that (Dan, 20:58).

Not in this build until Dan settles them: `as` after anything (it collides with a line's own `as`), the text form of `do not` as a slot, and nesting by dropping (all three explained in `sandbox/grammar/README.md`).

## Built so far

- **A named step's values end with the test that ran it** (Dan, 18:03): `src/data/layers.ts`, a test in `src/data/data.test.ts`. Pushed 21:40.

## Calls

(none yet in the core; the sandbox's fifteen are in `sandbox/grammar/README.md`)

## Checks run

- 2026-12-11 21:40, after the named-step fix: type check clean; lint clean on the changed files; 679 unit tests pass. The end-to-end tests were not run in this workspace (no Playwright browsers); CI runs them.
