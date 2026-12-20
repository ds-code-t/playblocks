# The checks of the held list, run

Research for Dan, 2026-12-18 (chat research-checks-1218): the 25 checks listed in `docs/review/2026-12-18-held-calls.md`, run on main at `9eb21200`. Nothing was changed but this file. The calls themselves are held, not locked.

How: lines through `grammar.read`; data and flows through the library in a scratch test (and, for flows, a real Playwright run in a scratch project outside the repo); page checks with `runSentence` on a small page in Chrome; the rest by reading the code. The probes stay outside the repo; each row says what it ran, so a build chat can turn it into a test.

## The short answer

- **Six things behave differently from what the grammar's own definitions say, or from what was held**, and two of them are bugs today: `the` and `any` in an action, `them` after an `ensure`, a keyed flow's saves, a save `to the test` inside a flow, and a run's `as`.
- **The joined variant form still reads in the grammar itself**, and 16 forms the grammar refuses are still read by the describe module's reader.
- **Most of the new forms held in the talk do not read yet**: a possessive, a thing passed to a flow, `plus`, `before` and `after` on dates, a keyed group named in a save, a slot's kind asked in a condition. They are build work, as expected.
- **Several held calls are already true**: history by index, the count words, `exactly` against `the only`, quote marks staying inside a value, `every` failing on none, a variant converting through its parent.

## What is wrong or drifted today

| # | Found | Run | Held call it touches |
| --- | --- | --- | --- |
| 19 | **`the` takes the first when two fit**, and passes, although its definition says "exactly one must be found". `click the "Save" Button` with two Save buttons clicked the first. | page, two `Save` buttons | 49 (held: the first; so the definition is what is wrong) |
| 19 | **`any` acts on one, not all.** `click any "Save" Button` clicked only the first, although its definition says an action is done to each one there is. `click any 2nd "Save" Button` clicked the first, not the second. | page | 49 (held: all there are, none is fine) |
| 17 | **`them` after an `ensure` has nothing to refer to.** `ensure at least 2 checked Checkboxes, then click them` fails ("it has nothing to refer to"), with the state in front or as a claim. | page | 51 |
| 2 | **Inside a flow, `save … to the test` stays in the flow**, without a word. | real Playwright run | 16; a bug |
| 3 | **`run "Checkout" as "checkout"` reads, but the run refuses it after the flow has already run** ("as names a thing, and run has none"). | real Playwright run | 16 |
| 4 | **A flow's and a named step's values keep only the last.** Run twice, `{{Checkout.total}}` and `{{Checkout.total[]}}` give only the second run's value: `finishStep` merges a run's values over the last (`src/data/layers.ts`). The same for a named step group. | real run; library | 16, 84 |
| 25 | **The joined variant form still reads in the grammar**: `click the searchable_Dropdown` reads. Ten source files read or write it: `src/backbone/engine.ts`, `src/steps/bind.ts`, `src/steps/lexrun.ts`, `src/steps/upgrade.ts`, the describe reader, `src/element-types/categories.ts`, `src/snapshot/wordsfirst.ts`, and the tests `src/steps/core.test.ts`, `src/steps/pagetypes.e2e.ts`, `src/steps/upgrade.test.ts`. | search; `grammar.read` | 54 |
| 24 | **16 forms the old reader reads and the grammar refuses**: `the second Link`, `the tenth Row`, `all Buttons`, `exactly 2 Buttons` (in an action), `inside`, `within`, `next to`, `under`, `following`, `preceding`, `where the query is "css=…"`, `the item of …`, curly quotes, `@checkout.save` with no article, `the Dropdown with the Selection "France"`, `near "Email"`. Both read `the Links that are not displayed` and `the Link after "Billing"`; both refuse `the parent group of …` and `the parent Section of …`. | `parseDescription` against `grammar.read` | 56 |

## What does not read yet (build work)

| # | Line | Result | Held call |
| --- | --- | --- | --- |
| 7 | `run "Checkout" passing the "Ada" Row` | refused at `"Ada"`; passing a map reads | 18 |
| 8 | a flow's typed inputs | none: a flow has defaults and named sets of defaults only (`FlowOptions` in `src/data/context.ts`) | 18 |
| 9 | `ensure the Buttons' labels contain "Save"`, `the "Email" Textbox's label` | refused: "a single quote is never closed". An apostrophe inside double quotes is fine (`save "Dan's order" as "note"` reads) | 32 |
| 1 | `save "5" to the createOrder step as "id"` | refused ("createOrder is not a known word") | 84 |
| — | `if the target is a Row: click it` | refused ("target") | 87 |
| 15 | `ensure "{{due}}" date plus 3 days is after "{{deadline}}" date` | refused ("plus") | 46 |
| 15 | dates compared with `before` | refused at run: "before does not compare values"; dates compare with `less than` today; `earlier` is no word | 45 |
| 12 | a save keeps its value type | no: `save "Dec 18, 2026" date as "d"` stores the plain text, read back as a string | 42 |
| 14 | `{{$date(…)}}`, `{{$money(…)}}` | no such functions | 28 |
| 22 | users in a profile | no: users load from `actors.yaml`/`actors.json` and the `users` data folder (`src/steps/session.ts`) | 85 |

## What already holds

| # | Found | Held call |
| --- | --- | --- |
| 1 | `to the step` inside a group is seen by the rest of that group; `to the parent` reaches past it. A plain save inside a group stays in the group (today's default); a nested group sees its parent's values. A save with a colon holding steps does not read (`save … as "own": ensure …` is refused at `ensure`). | 13, 84 (the "line itself" meaning of `to the step` is new) |
| 1 | A named step group's values are reached by its name (`{{makeOrder.id}}`), and a save `to the test` inside it reaches the test. A step name that is also a data key is an error naming both. | 84 |
| 5 | `passing the current context` lets a flow see the caller's group values and the test's | 15 |
| 6 | History: `{{h}}` the latest, `{{h[0]}}` the first, `{{h[-1]}}` the last, `{{h[]}}` all; `{{h#1}}` gives nothing | 13 |
| 16 | `ensure at least 3 Checkboxes` passes with three, with or without `exist`; `at least 4` fails, saying "it holds for 3 of 3" | 50, 51 |
| 18 | `ensure exactly 2 Toasts are displayed` passes with three toasts, one hidden; `ensure the only 2 Toasts are displayed` fails ("holds for 2 of 3") | 49, 50 |
| 19 | `the only 2 "Save" Buttons` clicks both; `the only "Save" Button` with two fails and says why; `every`, `every 2nd`, `the last`, `the 2nd` do what they say | 49 |
| 20 | `click every "Delete" Button` with none fails ("there is nothing to click"); `any` with none passes; `the` with none fails | 49 |
| 21 | Quote marks in a value stay characters: `enter "Hi {{nm}}" into the "Note" Textbox`, with `nm` holding `Ada" and click the "Save`, typed exactly that and clicked nothing; an escaped quote in a literal is typed as a quote | 26 |
| 11 | A variant reads its own writing into its parent's plain form and leaves the rest to its parent, so siblings convert through the parent (`src/lexicon/valuetypes.ts`). One level is written down; a deeper path is not tested | 33, 35 |
| 13 | Value parts (`VALUE_PARTS`, `src/lexicon/valueparts.ts`) and element type parts (`TYPE_PARTS`, `src/element-types/typeparts.ts`) are two tables with no shared code | 32 |
| — | The master profile is already TypeScript (`profiles/default/profile.ts`, a `profile(...)` call the Workbench shows as the root block); a profile folder's definitions are JSON files | 86 |
| — | `save "62704" zip-code as "zip"` reads (a shipped value type after a quoted value) | 33 |

## Not run

- **23**, the value-type cases: build work, a test each when the conversion path is built.
- **10**, a project's own value type after a quoted value: needs a project definition; the shipped form reads (above).

## For the calls

- **49**: the held meaning of `the` matches what the runner does; its definition is what drifted. `any` is the opposite: its definition matches the held meaning and the runner drifted. Both are the same fault, a word's meaning written once in its definition and again in the runner, which the one runner (67) ends.
- **16 and 84**: the "last value only" of a keyed flow and a named step is one line, the merge in `finishStep`; a keyed map with history is that record kept as a map of its own.
