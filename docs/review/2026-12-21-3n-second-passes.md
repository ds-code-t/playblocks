# Step 3n: the second passes of steps 2e, 3d and 3g

Chat `pass-3n-1221`, 2026-12-21. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for step 3g, step 3d and step 2e (one master for each fact; what a line tells), by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `5f0af42a` (steps 3d and 3g built), on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 8 was run again on main at `57f848a6`, whose newest code is `2e5b67e4`, and holds there. Each put-back was made in a scratch copy, run, and taken out again. Tests, sessions and Workbench windows on pages of this chat's own ran in scratch projects made as `freshProject` makes one.

Nothing ran on Windows. The lines that name a desktop app ran in a `pb` test on a window of this chat's own, read by the Windows driver from a recorded tree (`PLAYBLOCKS_UIA_FIXTURE`): that shows where a line looks and what it says, not real input.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 3g, a double-quoted reference | Not clean. On a page, (1), (4) and (5) hold. (2) fails in a desktop app's window (finding 1) and for a margin (finding 9). (3) holds for a reference that stands alone, not for one among other words (finding 4) |
| Step 3d, a failed run as an agent reaches it | Not clean. (2) holds. (1) holds for the calls it names, not for a clip or an older launch (finding 6). (3) holds only where the text gets an element of its own (finding 5) |
| Step 2e, one master for each fact | Not clean: a setting's default is told a second time by hand (finding 10), and step 3f's findings 9 and 10 stand |
| Step 2e, what a line tells | Not clean. (2) and (4) hold, and (3) does for the lines it names. (1) holds for a word that needs no tag (finding 7). (5) fails (finding 8) |

The e2e files the lines name pass, each run alone: `lexicon` 10, `failedrun` 1, `livesession` 1, `selection` 2; so do `evidence` 1 and `trialefficiency` 1, which step 3d touched.


## Findings, most important first

### 1. In a test, most checks of a desktop app look at the web page

Every line the lexicon's evaluator reads looks at the browser's page, whatever app is in focus, and also under `in the "Orders" App, …`. With a page whose Name box holds `Bo` and an app whose Name box holds `Ada`, the app in focus:

- `ensure the "Name" Textbox value is "Bo"` passes, and `… value is "Ada"` fails; `ensure the "Name" Textbox is "Ada"`, which the finder reads, passes.
- `save the 1st Cell money as "s"` saves the page's `$99`, not the app's `$12.50`.
- `in the "Orders" App, ensure exactly 1 Cell equaling "$12.50" is visible` finds none.

With no browser open, the same lines fail with `Invalid value used as weak map key`: 20 of the 49 lines tried. It reaches a part of a thing (`value`, `money`, `error`, `identifier`), `equaling`, `any of` and `none of`, a count with a filter, and a save, a `get` or a click by such a description. So line (2) of step 3g cannot hold in an app's window. It was so before step 3g too (run on its parent commit).

The cause, in `src/steps/run.ts`: `runAction` hands a line with a reading (`a.lex`) to `runLex` before it asks `actsInApp`, and `lexEvaluator` finds with `finderFor(ctx)`, the page's. Step 5b touches `actsInApp`; this is beside it.

### 2. A save of an element the evaluator finds keeps nothing, and says ok

- **In a test:** `save the Cell equaling "$12.50" as "s"`, `save the "Name" Textbox containing "Ada" as "s"` and `save the Textbox with an error containing "taken" as "s"` pass, and `{{s}}` is empty. `save the Cell containing "$7"`, which the finder reads, keeps the text. The cause: `runLexOperand` (`src/steps/run.ts`) takes `.loc` of what was found, and what the evaluator finds is an element of the frame, which has none. `get` and `return` go the same way.
- **On a live session**, no save, log or `get` of a value read as something works: `save "2026-03-01" date as "s"`, `save the "Name" Textbox value as "s"` and `save the 1st Cell money as "s"` answer ok with `"s": ""`; `log the "Name" Textbox value` logs an empty text; `get the Cell equaling "$12.50"` fails with `Cannot read properties of undefined (reading 'from')`; `click the Button with an identifier containing "Save"` fails with `"it" has nothing to refer to`. The driver's `phrase` (`src/steps/ondriver.ts`) knows a reading only when it is a check.

An agent that tries its line on a session, as the guide says, is told ok and gets nothing.

### 3. `in every Row containing "…"` is refused with a line nobody wrote

`in every Row containing "$7", click the Button` fails in a test: `cannot read "get every Row ~"$7"": "~" cannot stand here`. So do `in every "Ada" Row, …`, `in every Row with a Cell containing "$7", …` and `in every Row starting with "$7", …`; `in every Row, …` and `for every Row containing "$7", …` work, and a live session runs all of them. `hints` and `check` find nothing wrong with the line.

The cause: `eachContext` in `src/steps/run.ts` writes the set out with `targetLabel`, whose own comment says it is never a line of the grammar, and `forEachItem` reads it back with `parseSentence`. Since `6c1d1971`. It goes against "parse before resolve" and the one reader; the set's reading is at hand, as `repeatEach` uses it.

### 4. A reference that finds nothing still acts when other words stand beside it

Alone, in double quotes, in single quotes or bare, a reference that finds nothing is refused by name in every claim, filter and name the grammar reads (85 lines). With a word beside it the text is taken as written, braces and all. With nothing saved as `gone`:

- `click the Button in the Row not containing "Order {{gone}}"` clicks the Button of every Row.
- `ensure no Row containing "Order {{gone}}" exists`, `ensure the "Save {{gone}}" Button is not visible`, `ensure the title does not contain "Order {{gone}}"` and `if the 1st Cell does not contain "Order {{gone}}" then …` hold.

Of 19 such lines, 18 hold or act. The setting `unresolved` does not reach them: with `warn` the log has no warning, and with `error` they pass too, where `enter "Order {{gone}}" into …` is refused. Either `foundNothing` is asked of each reference in the text, or a comparison and a name are uses under `unresolved`.

The same question for the left side of a check (`ensure "{{gone}}" does not contain "x"` holds) is in `docs/review/2026-12-21-calls-grammar.md`.

### 5. The bell misses a message written into a line that is already there

Line (3) of step 3d, on 19 shapes of a late message, each at least twice, with the same answer every time:

| The message | A picture row names it |
| --- | --- |
| In an empty element that takes no room, a toast, an element made visible (6 shapes) | Yes |
| In a line kept free for it (`height`, `min-height`, a non-breaking space, a border), `role="alert"` too (10 shapes) | No |
| In place of another text (`Checking your card` becomes `Card was refused by the bank`), `role="status"` too (3 shapes) | No |

Text size and colour change nothing: 16 px black is missed as 12 px red is. Form libraries keep that line free so the page does not jump, so this is the usual shape of a form's error. The words are then in no row of `runs window` and not in `records open`; only the page kept at the failure holds them.

The cause: `appearedIn` (`src/steps/bell.ts`) calls an element new when its ref was not shown before, and an empty line with a height counts as shown. The judgment call says "new text anywhere in the part of the window that changed", and its list of what is missed does not name this. Comparing the element's words with those it had closes it.

### 6. A pointer that leads to another run

- **A clip of the wrong attempt.** On a test that fails and passes on its retry, `clip.make r82af` (the failed attempt) and `clip.make r82af.1` make the same clip, of the retry, and the first says it is of `r82af`. `findRun` in `src/steps/clips.ts` is a second reader of a run's pointer beside `runOf`: it drops the retry and takes the newest, and of two tests that share a pointer it takes one without a word.
- **An older launch.** `runs summary --launch <older>` lists `FAIL r82af`, and `runs summary --run r82af` answers `PASSED`: the pointer leads to the newest run of the test. `nameOf` (`src/record-tools/store.ts`) gives a name that leads to that very run, and only `runs window` uses it.
- **Read, not run:** `src/steps/reportportal.ts` and `src/dashboard/similar.ts` name a retried run without its retry.
- **The guard** finds the text `test_id.slice(0,` and its three siblings. `test_id.substring(0, 4)`, or the id handed on under another name, passes `npm run check:boundaries`.

### 7. A misspelt type is not asked about where the word needs a tag

`click the "Go" Chekbox` gets "is it `Checkbox`?", with the line mended. These do not, in `hints`, in the Workbench and in a test's failure:

- `enter "a" into the "Name" Texbox`: `"enter" needs the tag typeable, which the Texbox type does not carry`
- `select "Red" from the "C" Dropdwon`, `ensure the "x" Chekbox is checked`, `expand the "x" Grop`, `drag the "A" Itme to …`: the same, each with its tag

The message speaks of a Texbox type as if there were one. Most lines of a form are of this kind. `grammar.read` tells it right (`"Texbox" is not a known name`, and the mended line), so the suggestion is there to take. On a live session, `click the "Go" Buton` fails with `the name may be misspelt: the page has "Two"`, about the name, which is right.

### 8. Selected steps do not look alike in the Workbench

Line (5) of "what a line tells", measured in Blocks and in Reading alike:

- Of two steps selected with Shift+click, the first has a blue outline of 4 px and the other an orange one of 3 px: `g.sb-s.blocklySelected` sets its colour with `!important`, so the step clicked last always stands apart.
- A step with a hint, or one with the under-the-hood look, keeps its own thin outline (2 px, light blue or amber) when it is selected, and does not look selected at all. When the agent highlights it, it is dashed, in that thin line. `.pb-hinted` and `.pb-hood-step` use `!important` too.

The judgment call says that "no style of the blocks can cover them"; these three do (`src/workbench/site/style.css`). `src/workbench/selection.e2e.ts` checks a width of at least 3 px on two plain steps in Blocks, no colour and not Reading. A step with a misspelt type also gets the under-the-hood look, which says something it does not do.

### 9. Three answers that name nothing a person wrote

- `ensure the 1st Cell money is "$12.50" within "{{tol}}"` fails with `Cannot read properties of undefined (reading 'cur')`, whatever `tol` holds. The margin in double quotes is not filled (`compareOpts` in `src/lexicon/evaluate.ts` hands it on as text). Bare, `within {{tol}}` works.
- `select "Pink" from the "Color" Dropdown`, and `select "{{gone}}" …`, fail with `locator.selectOption: Timeout 250ms exceeded.`; "did not find some options" stands deep in the call log. The step should say which options the list has, as the check of its options does.
- A live session has a rule of truth of its own (`truth` in `src/steps/ondriver.ts`): `ensure "off" is true` fails and `if "off" is true then click …` clicks. The same for `null` and `0.0`. In a test the two agree everywhere.

### 10. A setting's default is told twice

About twenty rows of `src/settings/table.ts` tell their default by hand in their explanation ("fail (the default), warn, or silent"); a few take it from the value. With `emptyEvery`'s default changed to `warn` in its row, `docs/reference/settings.md` still says "fail (the default)" after `npm run backbone`, and every test of the settings, the backbone, the records and the Workbench's tables passes. The page has no column for the default, so nothing shows the true one. The rows know their default: the page and the hover can say it, and the explanations need not.

`autoScroll` and `cleanUp` have no default in their row at all: it is `=== false` in `src/steps/run.ts` and `src/steps/seen.ts`, and constants in `src/records/cleanup.ts`. `settings.show` lists neither setting.

### 11. What step 3f found and no step holds

Findings 8 to 13 of `docs/review/2026-12-21-3f-second-passes.md` are in no step of the plan and in no line under "Bugs": `xref` drops what a description says; the settings shown are not always those in force; guards that are not there; texts that describe what is gone. Two of them were run again here and stand: `bench: 'off'` on the root profile is listed beside `bench.after` 5 from the launch (finding 9), and a row's default written by hand, or the first view's two options written by hand, passes every check (finding 10).

### 12. Small points

- `with an identifier containing "Open" in the 2nd Row` is refused (`"is a identifier" cannot be asked`); the same words with the Row first work. `every Textbox with an error` is refused the same way, where `that has an error` works.
- A `pb` line of two lines whose second is misspelt: `records open` cuts the reason at the line break, so the step says `cannot read "click the "Save" Button` and not what is wrong.
- The signal `blank-screen` rings on a page with a heading, a field, a button and a text (98% of one colour), and `runs cause` then gives it as the signal of a failure it has nothing to do with.
- `runs summary --launch … --status passed` heads its list `4 tests, 0 failed; 12 failures, 4 passed`.
- A type made with `registerCategory` in the project's `blocks/` and named close to a shipped one is asked about as misspelt: `hints` does not load the folder. One from a selector file is not.
- An empty list `is empty` and is not `blank`; an empty map is neither.


## Each line, as run

### Step 3g, a double-quoted reference

- (1) `withData` returns 12 hooks. Each taken out alone fails `npx tsc --noEmit -p .`, naming it.
- (2) On a page, 53 lines and 8 saves with a reference do what they do with its value written out: `money`, `date`, `number`, a count, a name, a filter, a list, a title, an address, an attribute, a condition. The margin does not (finding 9). In an app's window: finding 1; a typed save, a truth and a name work there.
- (3) Finding 4.
- (4) 21 values (true, false, `no`, `off`, `yes`, 0, 1, `"0"`, blank, white space, lists, maps, null, nothing saved) in 16 forms, a field's value and a Data Cell: `ensure` and `if` agree on every one in a test. A live session: finding 9.
- (5) Six ways a page marks an error (`aria-errormessage`, two of them, `aria-describedby`, a role, Bootstrap's class, a hidden one) on a Textbox, a Dropdown and a Checkbox: a check, a filter, a condition and a save read the error's words; a field with none gives an empty text, and one that holds another's error words is not found by them.
- The guards: with the refusal of nothing found, the refusal of an empty name, `truth`, the reading of `error` or the words round a reference taken out, `data.test.ts` or `lexicon.e2e.ts` fails each time.

### Step 3d, a failed run as an agent reaches it

- (1) Two tests of one title in two `describe` blocks: two records, and `records open` and `runs summary --run` open each by its own pointer. With two projects, two repeats and a retry, 16 records of 16 are kept. 27 operations that take a run take its pointer. The rest: finding 6.
- (2) As written, and the same through `run`, `batch` and `shots.get`.
- (3) Finding 5. Where the row is there, its picture shows the text.
- By search: none of the names, no picture file nobody writes. `findRun` is left (finding 6).
- The guards: the pointer put back into `src/dashboard/similar.ts` fails the boundary check; the folder named by the file's half, the bell told against the newest read, and `--as` given back to the command line each fail their test.
- Beyond the line: ten tests that fail in different ways (a covered element, a time-out, a plain `expect`, a throw before any step, an error of the page), and every call the replies about them name, followed to the end: none of about 150 is refused.

### Step 2e, one master for each fact

- (1) `parse` gives `ensure` with `ifItFails` `soft`; the definition with `accepts` is refused and lists the parts.
- (2) `noiseCells`, `cellColour` and `budgetMs` changed in `src/records` show in `settings.show` and, after `npm run backbone`, in `docs/reference/settings.md`.
- (3) It cannot be done as written: a test cannot set `bench` (step 3f, finding 12). From the launch: finding 11.
- By search: none of the names.
- The guards: a Workbench value taken off its row, a list of the first view's choices, a stray part let through and a tag that lists its words each fail their test. The two that are missing: finding 11.

### Step 2e, what a line tells

- (1) Fourteen lines with a misspelt type and a word that needs no tag, for a place, a loop, a condition, a save and a wait: each is asked about, with the line mended. The Workbench shows the same text on the block. `Red Button`, `Card` and a type of a selector file get none. Over the 728 step lines of the demo it says nothing. The rest: finding 7.
- (2) A misspelt verb in the test, a hook, a nested step, the middle of a line, after `verify` and `try`, with no page, and in a caught step: the record's failed step is that line, with why.
- (3) `livesession.e2e.ts` passes, and its lines through `npx playblocks step` act and refuse the same way. What a soft failure answers is known (step 5b).
- (4) `audit the page` is refused; `upgrade.check` in a new project names no change.
- (5) Finding 8. A highlighted step is dashed in both views.
