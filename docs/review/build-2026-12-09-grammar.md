# Build 2026-12-09: the step grammar and runner (G161, G166 to G177)

Built by a background builder under the board claim `build-2026-12-09` (chat `planning-1206b`), from `docs/research/lexicon.md` (sections 1 to 7), `docs/research/quantifiers-worked-examples.md`, `docs/design.md` batches 15 and 17 to 28, and the up-front calls in `docs/review/judgment-calls-2026-12-09.md`. The data side (G162 to G165, named elements' storage) is `build-2026-12-09-data.md`.

## Not built, or built in part (read first)

- **The Workbench's Blockly blocks (judgment call 7): not built.** The step blocks in `src/workbench/site/blocks.js` are built from the older phrase schema (one target description plus `expect`); a claim slot that pops in and out, and text that changes with position, need the block model the sandbox has (`sandbox/grammar/index.html`), which is item 17's session. A step in the locked grammar opens as the Workbench opens any sentence its blocks cannot draw (the read-only sentence block); not checked in a browser.
- **G166, lexicon table rows not covered:** row 2's Workbench parts (inheritance shown greyed in place, "create a variant", the variant dropdown listing types that build on one: row 1's Workbench part too); row 3's comparison modifiers as definable flows in a dropdown and the shipped ignoring-case modifier (the older quote modes, `'x'` any case, still work: single quotes as slots are the data builder's); row 7's verb and quantifier definition maps (the quantifiers' meaning is code in `src/lexicon/evaluate.ts`, overridable only by replacing the adapter; `defineWord` covers states, value types and coupling words); row 8 (name sources into the default profile), row 9 (the `Custom *` fallback for unknown types), row 10 (prefix lists into profiles, the consonant-pair pattern), row 11 (Close Button and Dismiss Button types), row 12 (the page-script pattern test), row 14's `them` refusal and the Workbench's hover, row 15 (the built-in profile tree) and row 16's data elements (`Data Table`, `Data Row`, `Data Cell` with `of`). Rows 13 and 17 to 19 are the data builder's.
- **G167, `of` for belonging:** the evaluator asks the adapter for `of`; the page adapter answers it as `in` for every type (the fallback the lock names). No type defines its own belonging yet (the Label of a Textbox, the Header of a Column).
- **G169, the dictionary in the save check:** forms are filled in and guesses marked `unsure` in `src/lexicon/forms.ts`, and the spell check is a hint; storing the forms in each saved definition, showing them greyed, and the save check marking guesses unsure are not built. Autocomplete from the word list is not wired into the Workbench.
- **G173:** the claim slot is built in the parser (typed text) and the runner; not in the blocks (above).
- **G175, `it` reach:** checked as a hint over a flat list of steps (`it-reach`: `it` under a subjectless colon header); not yet run over a spec file's real nesting.
- **G176, the position pill** in the blocks: not built (above). `before`, `after` and `between` are in the word list with filter and claim forms.
- **G177:** `drag` with a locked-grammar query on both sides is not read (one side may be locked, the other the older description). `repeat Rows count times` reads its count through the lexicon; `{{n}} times` through the template resolver.
- **P1 to P10:** see the table; P3 (a missing object is a save-time error) and P8 (actors' `-s` forms through the dictionary) are as already built, not changed.

## What was built

| Gap | What | Where | Commit |
| --- | --- | --- | --- |
| G166 to G177 | a new library module `lexicon`: word forms from a compact dictionary, the word list (states with `empty` and `blank`, coupling words with filter and claim forms, `every`/`any`/`no`, count words, value types with `times` and `key`), `defineWord` with a clash check | `src/lexicon/forms.ts`, `src/lexicon/words.ts` | e313706 |
| G167, G168, G172 to G176 | the Queries parser and writer: names before types, counts with the five count words, `#n` picks, ordinals and ranges with `from last` and `to`, every Nth, front states, `-ing` filters on the nearest thing, `and` climbing back, in-chain `every`/`any`/`no` with their test, value types reading their left side, the `of` wrapper (`count of`, `matches of /x/ in`), `it`/`them`, negation, `between`; normalising typed text with hints | `src/lexicon/query.ts` | e313706 |
| G173 | the claim slot: the last state or coupling word at the subject's own level pops out in a check; `exists` when none; `that is <state>` after a pick; claims agree with their subject | `parseCheck`, `popClaim`, `writeCheck` in `src/lexicon/query.ts` | e313706 |
| G170, G171, G174 | the evaluator over any source (an adapter): the two questions in order, `every` failing on an empty set by the setting, `any` silent, `no` true; actions' targets with no-action; per-member ordinals; counts after filters; every Nth restarting in a range; reversed ranges warned | `src/lexicon/evaluate.ts` | e313706 |
| G175, G177 | sentence forms: loop heads, `or` limits, `wait until`, no-action detection, one quantified slot, the `it` reach check, the normaliser's table | `src/lexicon/steps.ts` | e313706 |
| G161 | type names: plurals from the dictionary, an underscore a space, a lowercase type name refused, `variant_Type` still read with a hint | `src/describe/categories.ts`, `src/describe/parse.ts` | a1c19cf |
| G170 to G177 | the step parser reads `for every|any|no X [as "name"]`, `repeat N times`, `repeat until|while … [or limits]`, `… N times`, `wait until …`, `do not …`, and sends phrases with locked-only words to the lexicon; one quantified slot per step; Loading's own `wait for` (a `waitFor` field on types) | `src/steps/grammar.ts`, `src/describe/catalog.ts` | ad96a25 |
| G170 to G177 | the runner: loops with nested steps under a colon, `as` names through the data side's named elements, `wait until` and `repeat until|while` with the `checkGap` setting, limits ending quietly, the `emptyEvery` setting (also for the older `every`), the no-action label (an event and a test annotation), the page adapter over the runner's own locate and state checks, `it` in a nested step reaching the colon header's subject | `src/steps/run.ts`, `src/steps/lexrun.ts`, `src/steps/settings.ts` | ad96a25, this commit |
| G169, G175 | hints: `locked-form` (with a rewrite fix), `spelling`, `it-reach`; the normaliser's hints in the detailed run log | `src/steps/hints.ts`, `src/steps/run.ts` | bf06e58 |
| G177 | the phrase table lists the new forms | `src/steps/grammar.ts` | f6d8af6 |

Tests: `src/lexicon/lexicon.test.ts` (51, the worked table and the chain table of `quantifiers-worked-examples.md` on a plain tree, the typed-text pass), `src/steps/lexgrammar.test.ts`, `src/steps/lexicon.e2e.ts` (a real page: in-chain quantifiers, counts, picks, ranges, every Nth, per-member ordinals, wrappers as checks, the empty-set setting, no-action, `repeat`, `N times`, `wait until`, `for every … as "name"`).

### The provisional fill-ins (lexicon section 7), each marked `// provisional P<n>` where code changed

| P | As built |
| --- | --- |
| P1, P2 | the parser's existing phrase splitting: `and` + a verb starts a phrase, `and` + a coupling word climbs back inside a query (`src/lexicon/query.ts`) |
| P3 | unchanged: a verb with no object is refused as before, keyboard verbs act on focus |
| P4 | unchanged: `ensure` hard, `verify` soft; the lexicon's checks follow it (`runLex`) |
| P5 | the lexicon's actions wait for their members as the older actions do (the step's wait time), then each member runs through the runner's own verb (Playwright's actionability checks) |
| P6, P7 | not changed in code (the verb shape is the existing schema) |
| P8 | unchanged (actors as built) |
| P9 | `if`, `else if`, `else`, `try` as built; `if` takes a locked claim through the same parser |
| P10 | `if {{x}} exists` added as the explicit form; a bare `if {{x}}` still works (a locked 2026-12-03 form), not refused |

## Judgment calls (what, why, how to undo)

1. **A new module, `lexicon`, holds the grammar's core,** separate from the older parser in `src/steps/grammar.ts` and `src/describe/parse.ts`. The older parser keeps reading every sentence it read before; a phrase goes to the lexicon when the older parser cannot read it or when it holds a word only the locked grammar has (`#2`, `every 2nd`, `from last`, a range, `with every|any|no`, a count word, `equaling`, `count of`, `matches of`, `X count`, `in every|any`). Why: every existing test and project keeps its meaning overnight (judgment call 5), and the core is tested on plain trees (principle 21). Undo: route every phrase through the lexicon (`LOCKED_ONLY` and `parseActionLex` in `src/steps/grammar.ts`) once the older forms are retired.
2. **`the X` in a check passes when one member passes; a plural or a count when all do (and at least one).** With that rule, popping the last filter into the claim (batch 24) never changes what an older check meant: `verify the Row containing "Done"` holds exactly when some Row contains Done, popped or not. Undo: `Evaluator.check`.
3. **The page adapter acts through the runner's own verbs:** each member found by the lexicon is handed to the existing action as `it`, and states are asked through `ensure it is <state>`, so a state or a verb means the same in both grammars. Undo: `lexEvaluator` and `runLex` in `src/steps/run.ts`.
4. **`for` is always a context phrase:** its member scopes the rest of the sentence and is `it` there, colon or not (batch 28 says `for` and `repeat` are context phrases like `in the Row`). The older `repeat for every X, …` without a colon did not scope; written now as `for every X, …`, it does. Undo: `context: true` in `parseSealed`.
5. **`repeat` with no limit** uses the repeat block's safety limits (1000 passes, 10 minutes) as its default, and running out fails; `wait until` with no limit uses the step's wait time and fails. A named limit ends either quietly with true or false. Undo: `runLoop`, `waitUntil` in `src/steps/run.ts`.
6. **Type names: the capital rule only checks the first letter** (`Menu item` reads, `menu item` is refused), since the catalog's own names are matched without case. Undo: the check in `parseHead` (`src/describe/parse.ts`).
7. **A bare state after a noun** in a typed query is read as a filter with a hint (`… that is checked` after a pick, in front elsewhere) rather than refused; after a counted type it is refused (batch 26). Undo: `filters` in `src/lexicon/query.ts`.
8. **An in-chain quantifier's test is a bare state right after its type** (`Row with every Cell checked`); a filter form after it stays a filter of its own set. Undo: `thing` in `src/lexicon/query.ts`.
9. **`all`, `none of` and `that` are read and written back as `every`, `no` and nothing,** with hints; `without` as `not with`; `whose` is refused with the rewrite in the message (no meaning to keep). Undo: the parser's hint branches and the normaliser's table (`src/lexicon/steps.ts`).
10. **The no-action label** is a `noAction` event in the run log plus a Playwright annotation `no action` on the test, so the report shows it without words in the step title. Undo: `noActionLabel` in `src/steps/run.ts`.
11. **`near`** on the page means centres within 200 px; `above`, `below`, `left of`, `right of` compare boxes; `before` and `after` are page order, containment not counting. Undo: `pageAdapter` in `src/steps/lexrun.ts`.
12. **The `as` name of an element member** is stored through the data builder's `nameLocator` (description, trusted key, snapshot); a data member is saved as a value. A project can replace the store with `setNamedElementStore`. Undo: `namedStore` in `src/steps/run.ts`.
13. **Changed tests (deliberate):** `describe.test.ts` (`the "Go" menu item` now refused, `Menu item` reads), `windows.test.ts` and `ondriver.ts` (`dialog` queried as `Dialog`), `snapshot.test.ts` and `windows.test.ts` (`in the row` as `in the Row`), `hints.test.ts` and `ui2026.e2e.ts` (`repeat for every` written `for every`; the hint kinds list grows), `grammar.test.ts` (a loop example has two phrases).

## Findings while testing

- `runSentence` (used by tools and e2e tests) had no session, so the focus check reset `it` and the scope between phrases of a loop: it now takes the page's session when the page is the one in focus.
- The older hint `repeat-without-count` still says an empty `every` passes without doing anything; since batch 21, `every` fails on an empty set by default (and did in the runner already). The message is the coordinator's to reword.
- Pre-existing, not from this build: `npm run check:boundaries` fails on `src/steps/batch10b.e2e.ts` importing internals; `reach.e2e.ts` needs `dist/` (run after `npm run build`).
