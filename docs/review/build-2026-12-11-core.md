# Build: the grammar held on 2026-12-11, into the core of PlayBlocks

Started 2026-12-11 21:00 (chat `build-sandbox-1211`, then `build-core-1211`).

**Build finished 2026-12-12 00:39: everything in the list below is built, with targeted tests only (Dan, 00:29); the broad test run waits for Dan's word.** **Started again 2026-12-11 23:34 (chat `build-core2-1211`).** Dan, voice, 23:33: "you do your recommended approach for this current build, whatever you think is best, and you list them as judgment calls, okay, for everything. I want you to fully build everything up, so that PlayBlocks is fully caught up with all the decisions we made in the sandbox and elsewhere." His open questions stay open for the next build. **Earlier:** stopped 2026-12-11 23:06 at Dan's request, with everything pushed. Not finished: items 9 and 10 of the order below are not started, and item 8 has the open ends listed under slice 8.** **Read this first.** Of the 57 held sentences in the two `held-2026-12-11.test.ts` files (`src/lexicon`, `src/steps`), the core read 31 when this build started and 26 were marked todo; after slice 1 it reads 41, after slice 2, 43, after slice 3, 45, after `labelled`, 47, after a unit after a number, 48 (53 of 62 with the five sentences added for `is`), after the failure-mode slot, 58 of 62, after `run test` / `run flow`, 60 of 62 (the two left are `has a value`, which waits for Dan). The list at the end of this file says which slice builds each, and is kept current as slices land. Batches 29 to 37 (gaps G178 to G186, "the sandbox first, the application after") are in the same state: the core's grammar module (`src/lexicon`) is at batch 28.

**Why now.** Dan, typed, 2026-12-11 20:33: "I can't review it right now. If it looks good to you then just keep going". Dan, typed, 20:58: "As long as the underlying math and logic of the grammar is good, then we can tweak the cosmetics of the blocks later. I want to prioritize integrating everything we decided into the core of PlayBlocks."

**Status of what is built here.** One part is locked: the definition of `is` and a kind of value after a comparison word (Dan, voice, 2026-12-11 23:08; `docs/design.md`, the entry "`is`, defined"). Nothing else is locked. It is built from the holds in `docs/design.md` (2026-12-11) and from the locked batches 29 to 37, for Dan's review afterwards. Where a hold left a choice open, Claude's call is listed under "Calls" below.

## What is left, in order (written 2026-12-12 00:00; the build goes on)

1. ~~`as` after anything~~ built 2026-12-12 00:11 (slice 11 below).
2. ~~The sandbox brought in line~~ built 2026-12-12 00:34 (slice 13 below).
3. ~~From investigation 6~~ built 2026-12-12 00:27 (slice 12 below), with what is left of large values listed there.
4. ~~The Workbench follows the lexicon~~ built 2026-12-12 00:39 (slice 14 below); block cosmetics after Dan's review.
5. **Not in this build:** the written form of `do not` as a slot; dropping the part word `name`; nesting by dropping.

## How much to test (Dan, typed, 2026-12-11 21:43; and 2026-12-12 00:26: "Why are you testing Linux?" Only the Windows CI result is read; the short Chrome runs here are on the build machine, which happens to be Linux)

**From 2026-12-12 00:29 (Dan, typed):** "Let's do just very targeted testing on functionalities effected by the changes you make. I want faster itteration of updates and builds. Once we are done, I'll explicitly tell you to do broader testing". So for each change: the type check and lint (seconds), the test files of the area touched, and a Chrome page line only where the change is about a page. Not run until Dan says: the whole unit suite (`npm run check`), the example project, the other page suites, and reading CI. What this leaves open: a break outside the area touched is found only at the broader run.


"Don't worry about broad testing. Targeted test on chrome and Windows is fine." So for this build: each slice gets its own unit tests and a targeted test on a real page in Chrome (`CHR=/usr/bin/google-chrome node --test src/steps/lexicon.e2e.ts` runs here), `npm run check` passes, and the Windows job on CI is looked at for the same tests. The other browsers and the desktop jobs are not chased.

## How the work is measured

`src/lexicon/held-2026-12-11.test.ts` (targets, checks, loop heads) and `src/steps/held-2026-12-11.test.ts` (whole sentences) hold one line per held sentence, each read by the core's own readers (`actionQuery`, `parseCheck`, `parseLoopHead`, `parseSentence`). A sentence the core does not read yet is marked `todo` with its slice. A slice is done when its marks are off, its own tests pass, and the type check, the lint and the whole unit suite pass. The sandbox's `checks/locked.mjs` holds the same sentences as blocks.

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

## Slice 1, the how-many words: what the core does today, and the one table

**Found 2026-12-11 21:05, by reading `src/lexicon/evaluate.ts`:**

- The core knows `every`, `any` and `no` (batch 25). It has no `some` and no `the only`.
- A count on a subject or a target is read and then not used: `click 3 Buttons` acts on every Button, and `3 Rows are checked` asks that every Row is checked. A count only counts inside `with` and `contains` (`a Row with 3 Cells`). Batch 31's rule for a count in an action (the first three, failing on fewer) is not in the core.
- The meaning of each word is spread over four places in the evaluator (a relation's object, a position inside a quantifier, a check, an action), each with its own branches for `every`, `any` and `no`.

**The table (one row per word, in `src/lexicon/quantity.ts`; the same rows as `QUANT` in the sandbox).** For each word: its shape (wraps what it counts, or stands in front with a number), the noun's number after it, where it is offered (a test, an action), what a back reference says after it, and two functions that are its whole meaning:

| Word | As a test: holds when | As an action or a loop: takes |
| --- | --- | --- |
| `every` | there is at least one and each passes (on nothing: the `emptyEvery` setting; fail by default) | each one; on nothing it fails (the same setting) |
| `some` | at least one passes | not offered (a typed `some` there is refused with a hint to `any`) |
| `any` | not offered (a typed `any` there is read as `some`, with a hint) | each one that exists; on nothing, nothing happens |
| `no` | none passes | nothing ("no action") |
| a bare count `3` | exactly 3 pass | the first 3; fails on fewer |
| `at least 3` | 3 or more pass | all of them; fails on fewer than 3 |
| `at most 3` | 3 or fewer pass | the first 3 at most; none is fine |
| `more than 3` | more than 3 pass | all of them; fails on 3 or fewer |
| `fewer than 3` | fewer than 3 pass | the first 2 at most; none is fine |
| `the only 3` | there are exactly 3 and each passes | each one; fails unless there are exactly 3 |

In a relation's object with no test of its own (`a Row with 3 Cells`) every member counts as passing, so "exactly 3 pass" is "has exactly 3", which is what the core does there today. A loop takes what an action takes (`for 3 Buttons:`).

**Steps of this slice:** (a) the table and `some` / `the only` in the reader and the writer; (b) the evaluator's check, relation object and action reading the table; (c) a count and `the only` after `for`, in the loop-head reader and the loop runner; (d) the todo marks off in `held-2026-12-11.test.ts`.

## Built so far


- **A named step's values end with the test that ran it** (Dan, 18:03): `src/data/layers.ts`, a test in `src/data/data.test.ts`. Pushed 20:57.
- **Slice 1, the how-many words, built 21:05 to 21:20.** `src/lexicon/quantity.ts` is the one table (ten rows). The reader and writer know `some` and `the only`; a check, both kinds of relation and an action read the table in place of their own branches; a loop takes any how-many word an action takes, and the four places that spelled out `for every|any|no` now read one pattern built from the table (`LOOP_START`). Five tests in `src/lexicon/lexicon.test.ts` ("one table: …"). Ten todo marks came off: 41 of the 57 held sentences are read, 16 are left.
  - **What changed for existing tests:** a count on a subject or a target is now used (calls 1 and 2). `click 3 Buttons` takes the first three and fails on fewer, where it used to act on every Button; `3 Rows are checked` asks that exactly three are checked, where it used to ask that every Row is.
  - **Targeted test in Chrome, 2026-12-11 21:47** (`src/steps/lexicon.e2e.ts`, a third test on a real page): `some`, counts and `the only` as checks; a count, `the only` and `at most` as actions; counted loops. It found two things the unit tests could not, both fixed: `click some Buttons` was refused when read but not when run (the refusal is now where the action is carried out, from the table); and a loop whose set starts with a count was not found on the page (the loop now takes what the action would, through the same function).
  - **Not done in this slice:** a project's own definition of a count word (the definition map takes the wrapping words only, as before); the Workbench's drop-downs.

- **Slice 2, the word in front of a list, built 2026-12-11 21:48 to 21:52** (held 10:54). `none of "A" "B"`, `2 of "A" "B" "C"`, `at least 2 of …` (and `at most`, `more than`, `fewer than`) in front of a list of values, as a claim's object and as a filter's. A list now tallies through the same table as everything else: the joiner `and` is the row `every`, `or` is the row `some`, and a word in front names its row outright (`listHolds` in `src/lexicon/evaluate.ts`). One unit test and five lines in the Chrome real-page test. 43 of the 57 held sentences are read; 14 are left.
  - **Not in this slice:** a how-many word in front of a list of things (`none of the Row and the Cell`); the older `none of the Rows`, read as `no Rows` with a hint, is unchanged.
- **Slice 3, `is`, built 2026-12-11 21:53 to 21:58** (held 10:06, 10:49).
  - `is` with a value is a comparison word of its own: `the Status is "Open"` is kept as written and means what `equals` means, and a project can define `is` apart from `equals` (a coupling definition named `is`). **This changes a locked rule:** batch 17 read `is "x"` as `equals "x"` with a hint; the test that held that now holds the new rule.
  - `is the …`: the same element as the first one the description finds (`the Active Element is the 2nd checked Row`, `… is not the 1st Row`).
  - `is a <Type>` as a filter: `the Element starting with "A" and that is a Row`; `that is not a Row`.
  - One unit test and seven lines in the Chrome real-page test. 45 of the 57 held sentences are read; 12 are left.
  - **Not in this slice:** `Element` as the general type on a real page was not tried (the unit tests' fake page has no general type); the claim slot does not pop `is the …` in and out (it stays a claim).
- **Slice 4, first half: `labelled`, built 2026-12-11 21:59 to 22:02** (held 11:22). A relation word that reads the label: `the Textbox labelled "Name"`, `… is labelled "Name"`, `not labelled`, a list after it, and the spelling `labeled`. It asks the label the way the name in front of a type does, through the same search, so the two can never differ. One unit test and five lines in the Chrome real-page test. 47 of the 57 held sentences are read; 10 are left.
  - **Found while testing in Chrome, older than this build and not fixed here:** on a bare page, a Checkbox named only by an `aria-label` is not found by its name (`ensure the "b2" Checkbox is not checked` says it is checked; a Button by its name is found). `labelled` gives the same answer as the name in front, as it should, so the fault is in how that name is matched.
  - **`has a value` is not built yet.** The hold (15:08) says a container has a value only when something inside does and that a control "always does"; what that means for an empty Textbox needs one line from Dan before it goes into the page reader.
- **`is`, as Dan defined it at 22:06 and 22:09, built 22:08 to 22:15.**
  - `is a <type>` asks what the owner itself is: an element is of an element type (`the Cell is a Textbox`), a value of a value type (`{{n}} is a number`, `the Cell content is a number`, `… is not an integer`). `the Cell is a number` is false, and `Cell that is a number` finds nothing: a Cell is a Cell.
  - A comparison word takes a kind of value: `the Cell contains a number` (some part of what it holds), `equals a number` (the whole of it), `starts with a number`, `ends with a number`, `contains a number or a date`, `does not contain a number`; as a filter too (`the Cell containing a number`). A part is a word of the text, or two words together (`5 seconds`), with the signs and punctuation around it left off, so `$1,234.50 total` contains a number.
  - One rule per value type says what counts as one (`isOfValueType` in `src/lexicon/evaluate.ts`): number, float, integer, count, times, text, date, duration, color, regex. It is strict about the whole value: `12 items` is not a number. A value type with no rule (`label`, `key` …) says it cannot be asked.
  - One unit test and seven lines in the Chrome real-page test.
  - **Not done:** `boolean` is not a value type in the core (the sandbox has it); a project's own value types have no rule to recognise them yet (that is the value-type model, investigations 4 and 8); the sandbox has neither form yet.
- **Slice 5, a unit after a number, built 2026-12-11 22:18 to 22:26** (held 09:30). The units of a duration are variants of the type: `milliseconds`, `seconds`, `minutes`, `hours`, `days`, and their singulars (`DURATION_UNITS` in `src/lexicon/words.ts`, one row per unit). `the Cell duration is less than 2 hours`, `… equals 5400 seconds`, `{{t}} minutes is less than 1 hour`. A duration's plain form is milliseconds; text is a number and a unit (`90 minutes`, `1.5 h`). One unit test and four lines in the Chrome real-page test. 48 of the 57 first held sentences are read (53 of 62 with the five added for `is`); 9 are left.
  - **Two faults found by this slice and fixed:** a type word was not applied before a filter that compares a value (`the Cell duration less than 2 hours` compared the raw text; batch 31's "a type word applies before the filters"), and on a real page a Button read as a value gave an empty text, because a Button has an empty value property (it now gives its text, as the 17:35 hold has it for a plain element).
  - **Not in this slice:** units for other types (the plan's pass over every value type); `wait 2 days` in the older sentence reader.
- **Slice 6, the failure-mode slot, built 2026-12-11 22:27 to 22:38** (held 09:44). `ensure`, `verify` and `try` are one family and differ only in what a failure does. Nothing new runs underneath: the slot is the step's "if it fails" (stop, soft, ignore; locked 2026-12-02) written as one word, through one reader (`failureSlot` in `src/steps/grammar.ts`) that `pb()`, `runSentence()` and the step reader all use.
  - **In front of a step:** `verify click the "Save" Button` (a failure is recorded as a soft failure and the test goes on), `try click the "Dismiss" Button` (a failure is ignored; the step gives back true or false), and the same in front of the actor. `try the Toast is hidden` is the check with its failure ignored. `ensure <claim>` and `verify <claim>` are the checks they always were.
  - **Inside a condition:** `if able to click the "Close" Button then …` (the step is tried; a failure gives false and is not recorded) and `if verified the Dialog is visible then …` (a condition that does not hold gives false and is also recorded as a soft failure). Both read after `else if`, and both are written back with their words.
  - **A step that cannot be read is refused, not tried and ignored:** `try clik the "Save" Button` fails as any unreadable step does.
  - **The Workbench:** an edit in the blocks keeps the word typed in front of the step (`withFailureSlot`). The blocks do not show the slot yet (item 10).
  - **Tests:** `src/steps/failureslot.test.ts` (4), a fourth test in the Chrome real-page test, and the five held sentences read.
- **Slice 7a, `run test` and `run flow`, built 2026-12-11 22:39 to 22:43** (held 15:20). PlayBlocks already had one run step (`run "Greet"`, locked 2026-12-03): a plain name is a flow in the flows folder or a named step, and a path reaches a flow, a test or a call anywhere. The two held steps are that step with the kind of thing said, so nothing new runs underneath.
  - **`run flow "login"`** runs a flow and nothing else: a named step with that name, or a path that leads to a test, is refused (`"tests/pay.spec.ts > Pay by card" is a test, not a flow`).
  - **`run test "checkout as a guest"`** runs a test and nothing else. A path says which file, as before. A written name is the test's title, and it has to name one test of the project (letter case aside): no such test, or two with the same title, is refused, and the answer gives the path form that says which. The test runs as its own separate run and gives back what it saved, as a test run by path always did.
  - **Ordinary steps:** the failure-mode slot (`try run flow "login"`, `verify run test "smoke"`), use as a condition (`if run flow "login" then …`, `if able to run test "smoke" then …`), `when the test ends, run flow "…"`, `in the background`, a map after `with`, and nested steps are the run step's own and all read.
  - **Tests:** `src/steps/runkinds.test.ts` (4) and `src/steps/runkinds.e2e.ts`, which builds a real project (a flows folder and four spec files) and runs it with the built package; it passes in Chrome here.
- **Slice 7b, the raw phrase, looked at and finished 2026-12-11 22:44 to 22:48** (held 09:56). The core already runs it, in two ways, so nothing new was needed to run one: a step marked dynamic (`pb('{{verb}} the "Save" Button', { dynamic: true })`, 2026-12-02) fills its templates first and is read only then; and a bare template that leaves a step unreadable is filled in before the step is read (batch 17), with no mark at all.
  - **Built:** a failure-mode word that a template supplies now counts in both. With `how` saved as `try run flow`, `{{how}} "Nowhere"` gives back false instead of stopping the test.
  - **Left for the Workbench (item 10):** the block that holds the text as it is, and its warning outline. Today the Workbench leaves a dynamic step's grammar unchecked, which is the same idea without the outline.
  - **For Dan:** the hold calls the raw phrase the writer's choice ("opt-in"), and batch 17's filling needs no choice: a step that does not read and has a bare template is filled and read again by itself. The two can live together (the mark is what tells the editor not to check the text), or the mark can be made necessary. Nothing was changed here.
  - **Tests:** a fourth test in the real project of `src/steps/runkinds.e2e.ts`.
- **Slice 8, what a comparison word reads, built 2026-12-11 22:50 to 23:06** (held 17:35). Every comparison word reads what the element holds; only the name in front of a type and `labelled` read the label. On a field called "Name" with Ada Lovelace typed in it, `equals`, `is`, `contains`, `starts with`, `ends with` and `matches` all compare with Ada Lovelace, and `contains "Name"` fails.
  - **Measured first:** a probe of 30 sentences on a real page in Chrome agreed with the hold on 15. The lexicon's evaluator already had the one rule; the older reader did not.
  - **The older check** (`ensure the "Name" Textbox contains "Ada"`) compared the element's text, which for an input is nothing, for a text area is what the page first drew, and for a dropdown is every option. A field is now read for what it holds.
  - **The older finder** (`overwrite the Textbox containing "ada@" with …`) took the words as part of the name. On a type whose elements hold a value of their own, they are now compared with what is typed or chosen (a new page-engine operand, `held`). Which types those are is said in one place, `holdsValue` in `src/describe/categories.ts`: a type with `content: value`, or with the role of a text box, search box, number box, combo box, list box or slider. On every other type what an element holds is its text, found exactly as before.
  - **A dropdown holds the option chosen, by its words** (`Large`), not by its code (`l`), in both readers.
  - **The part named:** `the Textbox label matching /Name|Email/` now reads the label (a filter after a type word compared the wrong part). A state only elements have is asked of the elements (`… label matching /Name|Email/ is visible`); `empty` and `blank` stay with the value read. A label wrapped round its control is read without the control's own words.
  - **`matches` right before a value is the claim** (`the "Name" Textbox matches /^Ada/` was not read: `matches` was taken as a type word).
  - **Behaviour change:** `the Textbox containing "Email"` no longer finds the box labelled Email. That is `the "Email" Textbox`, `the Textbox labelled "Email"`, or with a pattern `the Textbox label matching /Email/`. No test, example or guide page in the repo used the old meaning.
  - **Open ends:** (a) a field that is not on the page yet when the check starts is still compared by its text; (b) `ensure the Dialog contains "…"` in the older reader reads the last browser message box, untouched; (c) the two matchers still tidy text differently (Unicode forms, line breaks; investigation 3), untouched; (d) the desktop adapter was not looked at; (e) a Checkbox is unchanged (its words are its label).
  - **Tests:** `src/lexicon/holds.test.ts` (4), `src/steps/holds.test.ts` (1), and a fifth test in the Chrome real-page test (36 lines).
- **Slice 9, `has a value`, built 2026-12-11 23:35 to 23:40** (held 15:08; Dan, 23:33: "Empty text box does not have a value", which changes the 15:08 line that a control always counts). `has a value` / `has no value` / `does not have a value` as a claim, `that has a value` / `that has no value` as a filter. A value: unset, null and empty text are no value; 0, false and spaces are. A field: something is typed or chosen in it. Anything else: it shows text, or a field inside it has a value. All 62 held sentences are now read by the core.
- **Slice 10, the identifier and the label as parts; `labelled` out; a Cell called by its column header; built 2026-12-11 23:41 to 23:57** (held 23:11 to 23:32).
  - **`with the <part> …`** as a filter and **`has the <part> …`** as a claim, in the lexicon's reader, writer and evaluator: `the Textbox with the label "Name"`, `with the label containing "Nam"`, `with the label "name" ignoring case`, `with the label matching /Name|Email/`, `not with the label "Email"`, `ensure the "Size" Dropdown has the label "Size"`. The parts are identifier, label, text, value and content; any comparison word and modifier fits; with no comparison word the part equals.
  - **The identifier** is what the type is found by. `the Button with the identifier "Save"` makes the very search `the "Save" Button` makes, and a comparison word or `ignoring case` goes to the finder's own name match (`with the identifier containing "av"`, `with the identifier "save" ignoring case`), so a type's definition of what it is found by is the one place that decides.
  - **The older reader** reads `with the label …` and `with the identifier …` too (`overwrite the Textbox with the label "Notes" with "done"`), and writes them back as typed.
  - **`labelled` is out** of the lexicon's word list, its evaluator and the tests.
  - **A Cell is called by its column header** (`src/describe/catalog.ts`; a new route, "on it without a header"): `the "Amount" Cell in the Row containing "Bread"` is the cell under Amount; `the "Apple" Cell` no longer finds the cell showing Apple, which is `the Cell containing "Apple"` or `the Cell with the text "Apple"`. A comparison word on a Cell reads its own text. A Cell with no header above it still answers to its own words.
  - **Fixed on the way:** in the lexicon's path a header-named Cell was never found inside a Row (`the "Amount" Cell in the … Row equals "12"` found nothing, since the header is outside the Row).
  - **One example changed:** `examples/consumer/tests/10-kitchen-sink.spec.ts` counted `"open" Cells`; it now counts `Cells with the text "open"`.
  - **Open ends:** the desktop (Windows) snapshot still finds a cell by its own text; `the "Bread" Row` in a plain table is not found by its first cell (as before tonight; a Row is called by its label column); in the lexicon, `with the identifier` and `with the label` are both built, but the older reader has one text and reads both words as what the type is found by.
  - **Tests:** `src/lexicon/lexicon.test.ts` (the test that was `labelled`), `src/lexicon/holds.test.ts`, `src/steps/holds.test.ts`, 26 new lines in the Chrome real-page test, three more held sentences.
- **Slice 11, `as` after anything, built 2026-12-12 00:03 to 00:11** (held 09:36). `as "d"` at the end of any phrase writes what the phrase found into the step's map: `hover the "Save" Button as "b", click {{b}}` (the rest of the line), and `wait for the "Add" Button as "b":` with steps nested under it. The name is gone when the step ends (checked in the real project). The storing side is the one a loop's `as` already used.
  - **Which thing is named:** the nearest one before the name. `click the Link in the Row containing "Bo" as "r"` names the Row that Link is in; `hover (the Link in the Row containing "Ada") as "l"` names the Link.
  - **Fixed on the way:** a named element could not be the place a relation looks in (`click the Link in {{r}}` found nothing; only `in {{r}}, click the Link` worked). It is now that same element, as the hold's own example needs (`click the "OK" Button in {{d}}`).
  - **Not built:** `as` in the middle of a phrase (`ensure the Row as "r" is visible`, `hover the Link as "l" in the Row as "r"`); in the older reader, the nearest thing after a relation other than `in` or `containing` (refused with a message that says how to write it).
  - **Tests:** `src/steps/nameas.test.ts` (5), a sixth test in the Chrome real-page test, a fifth test in the real project of `src/steps/runkinds.e2e.ts`.
- **Slice 12, investigation 6's items, built 2026-12-12 00:14 to 00:27.**
  - **The mask store has an owner.** A masked text belongs to the test that was running when it was masked, and leaves memory when that test ends. One masked outside any test, masked again by another test, or inside a value saved for the worker or the run, stays for the run (`src/template/tagged.ts`; dropped in `src/steps/fixture.ts` beside the other mask list).
  - **The compiled-expression cache is bounded** at 500, and keeps what was used lately (`src/template/query.ts`).
  - **Large values as files** (held 17:45 to 17:58), `src/data/large.ts`: a value that is binary, or text or parsed data over 1 MB, is written once to a file named by the fingerprint of its content, and a small reference is kept in its place. The files are in the results folder beside the run store (`.run-store/values/`) and are cleared with it when the next run starts. Same content, one file.
    - **Where it applies now:** every earlier entry of a name's save history (this is the bound on the save history: 200 saves of a 1 MB text keep one in memory, not 200), and every value in the run store's file (the file each worker re-reads stays small, and a binary value saved to the run now comes back as it was).
    - **Not built:** the latest value of a name saved inside a test is still held in memory as it is; the step record, the log and a ReportPortal upload do not point at these files yet; nothing is sent by fingerprint from a remote machine (a run map held by another machine keeps its values inline); the limit is read from `PLAYBLOCKS_LARGE_VALUE_BYTES` or set in code, not yet a setting in the settings blocks.
  - **Tests:** `src/template/owners.test.ts` (2), `src/data/large.test.ts` (5).
- **Slice 13, the sandbox brought in line with the core, built 2026-12-12 00:31 to 00:34.** The previous page is kept as `sandbox/grammar/v11.html`.
  - `labelled` is out; `with the label` / `has the label` and `with the identifier` / `has the identifier` are in, as relation rows.
  - A kind of value stands alone after `is a` (`verify {{total}} is a number`) and as the object of a comparison word (`the Cell contains a number`, `click the Cell containing a number`), with its article.
  - `any` after `in` and `of`: the place to look in carries the line's position, so `click the Cell in any Row` is allowed in an action; every other relation's object, and `count of`, still tests. This settles call 4 the way the core already reads it.
  - The Reading panel says an empty Textbox has no value.
  - **Checks run (targeted):** `locked.mjs` 113 of 113; `legalall.mjs` no failures; `menus.mjs` none refused-but-offered; `uniq.mjs` object and claim, 0 real collisions.
- **Slice 14, the Workbench following the lexicon, built 2026-12-12 00:38 to 00:39.**
  - The rows know the new pieces: `has a value` / `has no value`, `with the label …` / `has the label …`, `with the identifier …` with any comparison word, `is "x"` as its own word, `is the …`, `that is a Row`. Each is offered in the drop-downs, labelled in its filter and claim forms, keeps an editable object field, and is written back as typed (`src/workbench/site/lexrows.js`).
  - A phrase that names a part (`with the label`, `has the identifier`) is read by the lexicon, so it opens as editable rows.
  - **Removed:** the normaliser's old hint that pointed `is "x"` at `equals "x"` (`is` with a value is its own word, locked 23:08).
  - A spec using every held form opens as blocks with no step unreadable and no stray hint, and saves back byte for byte; an edited step keeps its `verify` / `try` word (`withFailureSlot`, slice 6).
  - **Open ends:** `ensure the Status is "Open"` is read by the older reader and opens as a phrase kept as typed, not as rows; the `verify` / `try` word stays in the sentence text and is not lifted into the step's "if it fails" setting as `softly` / `try to` are; block cosmetics.
  - **Tests (targeted):** `src/workbench/lexrows.test.ts` (6), `src/workbench/held1211.test.ts` (2), and a fifth test in `src/workbench/lexrows.e2e.ts` (Chrome).
- **CI for slice 1, read 2026-12-11 21:48:** on Windows and on Linux the end-to-end job fails the same two Firefox tests as before this build and nothing else; every Chrome test passes on Windows.

## Calls

1. A count as a test tallies the members that pass (`3 Rows are checked`: exactly 3 are checked), not the members there are. "There are exactly 3 and all are checked" is `the only 3 Rows are checked`. Today the core ignores the count there.
2. Count words in an action follow the one rule in the table above (the sandbox's call 2).
3. A typed `any` in a test is read as `some` with a hint, as a typed `all` is read as `every` today; a typed `some` in an action is refused, since "at least one of them" does not say which.
4. `any` inside a relation's object is left as the core has it (batch 26: `the 2nd Cell in any Row` is each Row that has one). The sandbox refuses `any` there, treating the inside of a relation as a test. The two have to be brought together: either the sandbox allows `any` after `in` / `of`, or the core's form becomes `some`.
5. The older spellings stay beside the new ones, since they are locked (2026-12-02) and the new ones are only held: `softly click …` and `verify click …` do the same thing, and so do `try to click …` and `try click …`. For Dan: keep both, or have the older ones read with a hint that points at the new word.
6. `if able to <step>` is the condition PlayBlocks already had (`if click the "Close" Button then …`: true when the step works), now with its words; the bare form still reads.
7. `if ensure …` is not read: `ensure` stops the test on a failure, so the condition could never be false.
8. When the Workbench writes back a step it took `softly` / `try to` off, it writes the older spelling, as before; a step typed with `verify` / `try` keeps the word it was typed with.
9. `run "…"` without the word stays as it is (locked 2026-12-03) and takes either kind; with the word, only that kind is run.
10. A written name for a test is its title, and it must name exactly one test in the project. Two tests with the same title in different files are refused rather than the first one found being run.
11. `run test "…" with "admin"` is refused: plain text after `with` names a flow's set of defaults, and a test has none. A map of named values (`with {{buyer}}`) is given to the test as before.
12. `run flow` with a path to a call kept as data (`calls/login.yaml`) still runs the call, as `run "calls/login.yaml"` does (2026-12-04: the one run block runs a call like a flow).
13. `as` after a run step (`run flow "login" as "session"`) is not built: it waits with `as` after anything. The step's result is saved as before (`… and save it as "session"`, or the step's name).
14. In the older check a field is a text input, a text area or a dropdown. A checkbox, a radio button and the button kinds of input are not fields.
15. A dropdown holds its chosen option by the words a person sees; several chosen options are joined with a comma and a space.
16. The older finder applies the rule only to types that hold a value of their own (the list is in slice 8). The behaviour change is listed there.
17. A type word with a state only elements have asks the elements; with `empty` or `blank` it asks the value read.
18. `matches` followed directly by a value is the claim, never the type word.
19. `has a value` on something that is not a field: true when it shows any text, or when a field inside it has a value (so a Row holding one filled Textbox has a value, and a Row of empty Textboxes does not).
20. `with the <part>` with no comparison word: the identifier is matched exactly as the text in front of a type is; any other part must equal the value.
21. The parts `with the …` takes are identifier, label, text, value and content. `name` was left as it is (not dropped, not added here).
22. A Cell with no column header answers to its own words (Dan's open question for after this build; his own first answer at 23:31).
23. A type is treated as "called by something other than what it holds" when it holds a value of its own or is called by its column header. On those types a comparison word with no part named reads what the element holds.
24. The older reader's `named`, `labeled`, `labelled`, `called` after a type (`the Button labelled "Save"`, read past as filler words since long before tonight) were left alone: they are not the lexicon's `labelled`.
25. `as` names the nearest thing before it, and parentheses name the whole thing (the rule held at 16:17 for filters, used for names).
26. `as` is read at the end of a phrase, also before a colon. A phrase with an `as` of its own (`save … as`, `get … as`, a loop) keeps it: `save the Row as "r"` still saves the Row's value for the flow, not the element.
27. A phrase that names what it found may end in a colon and head nested steps (`wait for the Dialog as "d":`); without a name the colon rule is unchanged.
28. A masked text that a second test masks again, or that is saved for the worker or the run, becomes the run's and stays until the run ends.
29. The compiled-expression cache keeps 500.
30. Large values: the files live in the results folder beside the run store, not in the launch's own folder beside the step pictures, because the launch folder is the reporter's and the workers do not know it; both are cleared when the next run starts.
31. Large values went into the save history and the run store first, the two places the investigation measured growth, and the latest value of a name was left in memory: every path that changes a saved value in place reads it there.
32. In the sandbox the inside of `in` and `of` carries the line's position (an action may say `in any Row`), and the inside of every other relation tests. Two words in one list, so a new relation is a test unless it is added there.
33. In the sandbox a kind of value is allowed alone after `is a` and after the five comparison words, and nowhere else (`in a number` is refused).
34. In the Workbench a step typed with `verify` / `try` in front keeps the word in its sentence; it is not turned into the step's setting and written back as `softly` / `try to`.
35. The hint `is "x"` → `equals "x"` is removed, following the lock of `is` (23:08).

The sandbox's fifteen calls are in `sandbox/grammar/README.md`.

## Checks run

- 2026-12-12 00:39, after slices 13 and 14 (targeted, Dan 00:29): sandbox `locked.mjs` 113/113, `legalall`, `menus`, `uniq` object and claim 0 real collisions; type check; `lexrows.test.ts`, `held1211.test.ts`, `lexicon.test.ts`, `spec.test.ts`, the held-sentence tests and `nameas.test.ts` pass; in Chrome `lexrows.e2e.ts` (5) and the two comparison tests of `lexicon.e2e.ts` pass. Not run: the whole unit suite, the example project, CI.
- 2026-12-12 00:27, after slice 12: `npm run check` passes; `lexicon.e2e.ts` (6) passes in Chrome here; of the example project, the specs for saving, scopes, saving rules, secrets and suites pass (21 passed, 4 skipped), and earlier the kitchen sink (8) and eleven specs that use the forms changed tonight (66 passed; one, `53-quantities`, failed once in the batch of eleven on "ensure all Tabs are visible" and passed alone, 5 of 5).
- 2026-12-12 00:11, after slice 11: `npm run check` passes; `lexicon.e2e.ts` (6) passes in Chrome here; the real project of `runkinds.e2e.ts` passes (5 tests in it).
- 2026-12-12 00:02: CI for the slice 8 push (`367ec2d`), Windows: 199 pass, 2 fail, the two Firefox tests known from before this build. The runs for slices 9 and 10 were still queued.
- 2026-12-11 23:57, after slices 9 and 10: `npm run check` passes; in Chrome here `lexicon.e2e.ts` (5), `round2.e2e.ts` (8), `batch14.e2e.ts` (2), `every`, `inert` and the four Chrome tests of `wordsfirst.e2e.ts` pass. The consumer example project was not run here.
- 2026-12-11 23:06, after slice 8: `npm run check` passes; in Chrome here the five tests of `src/steps/lexicon.e2e.ts`, `every.e2e.ts`, `inert.e2e.ts`, the eight of `round2.e2e.ts` and the four Chrome tests of `wordsfirst.e2e.ts` pass (its two Firefox tests fail as before this build; Firefox is not installed here). CI for tonight's later pushes was not read.
- 2026-12-11 22:48, after the raw phrase: the real-project test `src/steps/runkinds.e2e.ts` passes here (Chrome), four tests in the project.
- 2026-12-11 22:43, after `run test` / `run flow`: the unit tests and the real-project test `src/steps/runkinds.e2e.ts` pass here (Chrome); `npm run check` run before the push.
- 2026-12-11 22:38, after slice 6: `npm run check` passes; the four tests of `src/steps/lexicon.e2e.ts` pass in Chrome here.
- 2026-12-11 22:26, after slice 5: `npm run check` passes; `src/steps/lexicon.e2e.ts`, `inert.e2e.ts`, `round2.e2e.ts` and the Chrome tests of `wordsfirst.e2e.ts` pass in Chrome here (its two Firefox tests fail here as on CI, with and without this work).
- 2026-12-11 22:15, after `is` as defined: `npm run check` passes; `src/steps/lexicon.e2e.ts` passes in Chrome here.
- 2026-12-11 22:02, after `labelled`: `npm run check` passes; `src/steps/lexicon.e2e.ts` passes in Chrome here.
- 2026-12-11 21:58, after slice 3: `npm run check` passes; `src/steps/lexicon.e2e.ts` passes in Chrome here.
- 2026-12-11 21:52, after slice 2: `npm run check` passes; the three tests of `src/steps/lexicon.e2e.ts` pass in Chrome here.
- 2026-12-11 21:47: the three tests of `src/steps/lexicon.e2e.ts` and `src/steps/every.e2e.ts` pass in Chrome here; `npm run check` passes.
- 2026-12-11 21:22: `npm run check` (type check, lint, module boundaries, licences, the unit suite) passes. The first push of the held-sentence test broke the boundary rule (a test in `lexicon` imported the step reader); the whole sentences now live in `src/steps`. CI was already failing before this build on the end-to-end and desktop jobs (every push of 2026-12-11, the notes-only ones included); that is not from this work and is not looked into here.
- 2026-12-11 21:18, after slice 1: type check clean; lint clean on `src/lexicon`; the whole unit suite passes (the 16 held sentences not read yet show as todo, not as failures). End-to-end tests: CI.
- 2026-12-11 20:57, after the named-step fix: type check clean; lint clean on the changed files; 679 unit tests pass. The end-to-end tests were not run in this workspace (no Playwright browsers); CI runs them.
