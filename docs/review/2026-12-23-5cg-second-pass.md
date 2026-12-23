# Step 5cg: the second pass

Chat `pass-5dw-1223`, 2026-12-23. This chat built none of what it checks. It proves the two lines of step 5cg (several things kept together under one name; the lines of a file loaded while a test runs) under "Second pass" in `docs/open-items.md`, by running the program as the lines say (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `1d4112b7` (step 5cg's `559028ae` its last change of code), on Linux with the installed Chrome, Node 22.24, two cores. Findings 1 to 8 were run again at `29d3b475` (6a.8's first part, 5cz, 6c-10's first part, 5cq and 5dj in it) and stand. "New" means that the step brought it, "older" that the tree before the step (`438ecc96`; `b935ec0e` for the lines), built and run beside it, does the same. Every line was run in a test and on a live session, and both say the same unless a finding tells otherwise. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows; the app is the demo's recorded Notepad.

## The answer in short

| Point of the lines | Result |
| --- | --- |
| The guards and the 16 put-backs | the four files pass. 15 put-backs fail their guard, each for its own reason. **The frames counted from the message's first line are noticed by none** (small points) |
| (2) sets, groups, groups in groups, lists kept whole, by every loop, filter, check, condition, wait, relation and save | some 350 lines: a set, a group and a list are gone through, looked in and handed on as things, in an app too. **Not so: findings 3, 4, 6 and 7** |
| (2) pages that draw their rows anew, sort them, take some away | right where the page does it at once: 114 lines over kept rows, none wrong. **Where the list is away for a moment, lines leave rows out and pass: findings 1 and 2** |
| (3) rows with tables of their own | as the step's call says; what that costs a writer is finding 10 |
| (4) a thousand rows kept | `click … in {{rows}}` takes 2 to 3 s, `… in the Table` 0.2 to 0.6 s. **`in {{rows}}, click …` takes nine minutes: finding 5** |
| (5) a name saved twice | as the step's calls say: the last save is the place, a loop goes over all |
| Lines: ten kinds of place, two kinds of project, Playwright 1.50, 1.65 and 1.66, with a cold and a warm cache | every step, every step and check of Playwright's own, and every error outside a flow says its line: 2,400 places, none wrong. **Two file names are wrong (findings 8 and 9), and a `throw` in a flow is told nowhere (finding 9)** |
| Lines: a project that writes stacks itself | set before PlayBlocks is imported, the lines stay right in what is loaded later; set after, they are the compiled ones, as before the step |

The first line cannot be struck yet; the second can once 8 is mended. **To fix first: 1, then 2 and 3: each passes a test that did not do, or did not check, what its line says.** Mends of 1 to 5, 8 and half of 9 were tried together: nothing of these is left, and the guards, their neighbours and the unit tests of `src/steps`, `lexicon`, `data` and `select` pass with them.

## Findings, most important first

### 1. A loop, and `every`, do the first and pass where the list reloads at each press (older)

A page whose list goes away for a moment after each press, and comes back with the same rows, as one that loads it again does. Six rows; how many of 120 runs did what the line says, on both trees, with the list away for 60, 120 and 1000 ms:

| Line | Right |
| --- | --- |
| `for every Row, click the "Pick" Button in it` | 0 of 24 |
| `in every Row, click the "Pick" Button` | 0 of 24 |
| `click every "Pick" Button` | 0 of 24 |
| `for every Button, click it` | 0 of 24 |
| `for all of {{z}}, click the "Pick" Button in it` | 0 of 24 |
| `click the 1st to last "Pick" Buttons` | 24 of 24 |

In 113 of the 120 the first row alone was pressed, in the others two or three, and **every one passed**. The log says `repeat: item 2 is gone; skipped`, and nothing else tells it.

The cause: a loop on a page (`forEachItem` in `src/steps/run.ts`), one on a session (`eachMember` in `src/steps/ondriver.ts`) and `every` (`each` in `src/steps/finder.ts`) look for each once, at its turn, and pass over one that is not there. `them` does not: `eachOfThem` in `src/steps/them.ts` waits for one that is gone at its turn, and once one did not come back, not for the next.

Tried: that rule of `them` as one function, asked by all three (some 40 lines). Then all 108 runs are right, and so are the 114 lines over kept rows on pages that reload. It costs a line one wait, where a press took away more than itself.

It goes against a listed call (`one gone with nothing like it left is skipped with a line in the run log`), so it wants a look by Dan: my recommendation is the rule of `them` for all.

### 2. Kept rows are asked for one after the other, so a page that draws its list between two of them loses some (new)

After `save every Row as "rows"`, the list is drawn anew, away for 50 or 300 ms, and a loop over `{{rows}}` begins. Those looked for before the rows came back count as gone. `for every Row in {{rows}}, click the "Pick" Button in it`, `for all of {{rows}}, …` and `for every Button in {{rows}}, …` left out one to three of four rows in 38 of 60 runs at `559028ae` and in 21 of 60 at `29d3b475`, and passed. Before the step `for all of {{rows}}` in a test was right in all of its 20 runs.

And with the list away for 150 ms or more, every time:

```
save (the "Cy" Row and the "Ada" Row) as "two"
click every "Pick" Button in {{two}}        presses Cy's alone, and passes
in {{two}}, click every "Pick" Button       the same
```

The causes: `listMembers` in `src/steps/lexrun.ts`, `allOf` in `src/lexicon/evaluate.ts` and `thoseThere` in `src/steps/named.ts` ask for each in a look of its own; and `thoseThere`, where none is there, waits for the first and gives that one alone.

Tried: where some are there and some gone, all are looked for again after 200 ms, until two looks say the same; and once the first has come, the others are looked for again (some 30 lines, one function for the three). Then of 200 runs none passes wrongly. It costs 0.2 s, only where one is gone.

### 3. `all of`, `none of` and `any of` a name ask its last save alone, and pass (older)

```
for every Row, save its label as "names"
ensure none of {{names}} is "Ada"           holds, with Ada there
ensure all of {{names}} contains "Di"       holds, over Ada, Bob, Cy and Di

save (the "Cy" Row and the "Ada" Row) as "two"
ensure all of {{two}} contains "Ada"        holds; Cy's does not
if all of {{two}} contains "Ada", …         takes its branch
```

`ensure any of {{two}} contains "Cy"` and `ensure exactly 2 of {{two}} are visible` fail, wrongly. The same with a list kept whole, or a given one, is right, and so is `for all of {{names}}`, which goes over every save.

The cause: `counted` in `src/lexicon/evaluate.ts` takes the items of a name that holds a list; of one that was saved several times it takes the value, which is the last.

Tried: it asks for all that was saved, as a loop does (`savedEach`; eight lines). Then each line above says what it should. In an action (`click all of {{two}}`, `click every "Pick" Button in all of {{two}}`) the last alone is still pressed: that is beside finding 6 of `docs/review/2026-12-23-6a7-second-pass.md`, step 6a.8's.

### 4. Where not each of what a name keeps is a thing, the last alone is meant, and nothing says so (older)

| Kept | Line | What happens |
| --- | --- | --- |
| `save (the "Cy" Row and "hello" and the "Ada" Row) as "mix"` | `click every "Pick" Button in {{mix}}` | presses Ada's alone, passes |
| the same | `ensure the "Cy" Row is not in {{mix}}` | **holds** |
| `save ({{a}} and {{b}}) as "ab"`, two kept rows | `click every "Pick" Button in {{ab}}` | presses the second's alone: the names are kept as their texts |
| `run "Keeps" as "k"`, whose flow saves two rows as `kept` | `click every "Pick" Button in {{k.kept}}` | presses the last's alone; `for every Row in {{k.kept}}` stops |

The cause: `namedTogether` in `src/steps/named.ts` and `allOf` give nothing where one of them is no thing, and the line goes on with the name by itself. A key's name (`k.kept`) is not one that `underName` reads; 5dv has the same of one thing.

Tried for the first two: the line stops, `{{mix}} keeps several, and not each of them is a thing on the page` (six lines). My recommendation for the third: a group of names keeps the things, as `save (it and the "Di" Row)` does.

### 5. `in {{rows}}, …` over many kept rows takes minutes (new)

| Rows kept | `click the 3rd "Pick" Button in {{rows}}` | `in {{rows}}, click the 3rd "Pick" Button` |
| --- | --- | --- |
| 100 | 0.4 s | 8 s |
| 200 | 0.6 s | 28 s |
| 300 | 0.6 s | 57 s |
| 1000 | 2.2 s | **533 s** |

The cause: `mayBe` in `src/select/eval.ts` hands on `n.src`, which for a held element is worked out when it is read: what a message would call it, its type among them. So each row's type is worked out for a message that nobody writes, some 75 ms each, by every line that looks in several held places.

Tried: `n.thing === undefined ? n.src : ''` there, as `run` beside it has it. One line, and 200 rows take 1.6 s. With it, `contextsOf` in `src/steps/contexts.ts` asks the page again for the first alone of those it holds already (ten lines): 0.6 s, and 3 s for a thousand. A guard: two hundred rows kept, and the line in under 5 s.

### 6. `insert` puts a thing's words into a name, not the thing (older, and against the step's call)

The step's call says that `insert (the "Bo" Row) into {{rows}}` puts one more to those kept there. It puts the text `Bo Pick`. After it the name keeps no things alone, so finding 4 follows:

```
save (the "Cy" Row and the "Ada" Row) as "two"
insert (the "Bob" Row) into {{two}}
click every "Pick" Button in {{two}}                        presses Bob's alone, and passes
for every Row in {{two}}, click the "Pick" Button in it     "in" does not compare values
```

The same for `insert {{two[0]}} into {{two}}` and into a list kept whole. `insert (every Row containing "Bob") into {{two}}` puts one entry that is a list. The guard of the step (`save.test.ts`) inserts a text.

The cause: `insert` is bound with a slot for a value (`keptSlot` in `src/steps/bind.ts`), where `save` reads its object as the evaluator does. Not tried.

### 7. Handed on by its name alone, a set is its last (the step's call; for review)

By itself `{{rows}}` is the last, as the step's first call says. That reaches further than `click {{rows}}`:

| Line, after `save (the "Cy" Row and the "Ada" Row) as "two"` | Done on |
| --- | --- |
| `run "Press" passing "rows" set to {{two}}`, an input of the kind `Row` | Ada |
| `'(press in ({{two}}))'`, a custom step | Ada |
| `save {{two}} as "again"` | Ada's words |
| `click every "Pick" Button of {{two}}`, where `in {{two}}` is each | Ada |
| `run "Press" passing "rows" set to {{$all(two)}}` | both |
| `'(press in (every Row in {{two}}))'` | both |

Each passes, and the guide says that a flow is handed `"rows" set to every Row` as each of them, so a writer who keeps the rows first gets one. And a name that a phrase gives to several keeps one of them (older): after `hover over every Row as "z"` it is the last, after `ensure every Row is visible as "z"` the first, where `get every Row as "z"` keeps all.

My recommendation: what one save kept together is handed on together (an input, a slot, `of`, a phrase's `as`), and by itself stays the last where one thing alone can stand.

### 8. In a compiled file with a source map of its own, a step says the compiled file and the source's line (new)

A shared package of a project, compiled to `shared/dist/say.js` with `say.js.map` beside it, imported by a test. Its step stands on line 4 of `say.js` and on line 12 of `shared/src/say.ts`. The step is told as `shared/dist/say.js:12`, a file of seven lines; before the step, in a project of modules, as `say.js:4`, which is right.

The cause: Playwright's own map leads through the file's, so what `findOrigin` gives in `src/data/aswritten.ts` is a place in another file, whose name `asWritten` leaves out.

Tried: the file is told too (`shared/src/say.ts:12`), in both kinds of project (six lines).

### 9. What a report cannot show: a profile's body, and a `throw` in a flow (older)

- In a project of modules, a check of Playwright's own and an error in the root profile's body stand at `profiles/default/profile.ts?v=1798043659872.668:21`. There is no such file: the HTML report shows no code, and the record's `loc` changes each time the file is written. The time is `importFile`'s (`src/registry/lazy.ts`). Tried: `aswritten.ts` leaves it out of every stack (two lines); then the report shows the code.
- A `throw` between the steps of a flow, an app's flow, a custom step or a template function is told at the test's line alone. Neither the message, the stack, the record nor `records.errors` says `flows/pay.ts:23`, since the step around it takes the error's stack for its own. A step or a check that fails there has a row of its own, with the right line. A custom step's error names the line its definition begins on (`say-it.ts:14`, for a `throw` on 25). My recommendation: where a body throws, its place is added to the message, as a failed step's is.

### 10. `every Row in {{rows}}` is more than the rows kept, where a row holds rows (the step's call; for review)

The call is listed, and holds as written: any Row that stands in one of them counts. What it comes to:

- Two orders kept, each opened over a table of two items: `for every Row in {{two}}` makes six passes, where `{{two}}'s count` is 2 and `for all of {{two}}` makes two.
- In Notepad, `save (the "File" Menu Item and the "Edit" Menu Item) as "two"`: once File is open, `for every Menu Item in {{two}}, click it` goes through six, Exit among them.

The guide gives this loop as the way to go through what was kept, and a flow with an input of rows has no other (`for all of` is not named there). My recommendation: where the name keeps things of the type asked for, those alone are meant, and what stands in them is `every Row in every Row in {{two}}` or a relation of its own. Else the guide names `for all of {{rows}}` first.

### 11. A project that is no module runs no test with a root profile below Playwright 1.61 (older)

The open item says that a flow's file and a definition's code cannot run on 1.50. It is every version up to 1.60 (tried: 1.50, 1.52, 1.55, 1.58, 1.59, 1.60; 1.61 is right), and it is every test: `profiles/default/profile.ts` is loaded for each, so all of them stop with `Cannot use import statement outside a module`. `package.json` takes `@playwright/test` from 1.50 on. Either such a file goes through `require`, or the package says 1.61.

## Small points

- **Checks find no `Data` in a list of texts** (older): with `names` holding `a` and `b`, `ensure no Data in {{names}} is "a"` **holds** and `ensure any Data in {{names}} is "a"` says that no Data was found, saved as several or kept whole, where `get Data in {{names}}` and a loop find both. `Data Rows` are right. It passes a check wrongly, so it wants a step with finding 3.
- `save every Row kept constant as "s"` keeps the last and drops the others without a word (older). `kept single` says so by its name.
- A set kept by its places (`save every Row`) is not waited for: with the list away for 150 ms, `click every "Pick" Button in {{rows}}` stops at once with `{{rows[0]}} is there no more`, whatever the time it has; so does one thing kept as `the 1st Row` (older). A loop over it waits.
- `not in {{two}}, click every "Pick" Button` stops where both are gone, and `click every "Pick" Button not in {{two}}` presses the others.
- A flow that gives two things back (`get (the "Cy" Row and the "Ada" Row)`) run `as "g"`: `click every "Pick" Button in {{g}}` and `for every Row in {{g}}` stop, and a custom step that says `gives: 'Row'` is refused for giving two, where an input of that kind takes them.
- **Guards.** `aswritten.e2e.ts` passes where the frames are counted from the line after the message's first (`from = 1`), since its one stack has a message of one line: a message of two wants a line there. Of 15 put-backs of my own, four of the step's lines are noticed by none: `q.kind === 'it'` in `lexRead`, `item.relation` in `anchorsOf`, `togetherIn` in `keptIn`, and `isAnyThing` in `allOf`. `namedSeen` is a matter of time alone. Nothing guards a list drawn anew with a gap (findings 1 and 2) nor the time (5).

## What was run

- `keptlists.e2e.ts`, `customstep.e2e.ts`, `named.e2e.ts` and `aswritten.e2e.ts` as they are, and with each of the 16 put-backs the lines name, then with 15 of my own.
- Some 350 lines in a test and on a session, on a page of four rows, each beside the tree before the step: what keeps the things (a set, a group, a group in a group, a value among them, names, one kept whole, given, inserted, kept single, constant and the last two), and the line over them (loops, filters, checks, conditions, waits, relations, contexts, saves, gets).
- 35 tests in a project of its own: flows and custom steps handed a set, a group, a name and a list; a flow and a group with a key; the run and the test; the past; two tabs. The recorded Notepad with its menu shut and open. A page of rows with tables in them, 30 lines.
- Pages that draw, sort and drop their rows at each press, at once and with a gap: 228 lines over kept rows, 120 runs of plain loops and of `every`, 200 runs of a list drawn anew as the line begins; all again with the mends.
- 50 to 1000 kept rows, timed, and a profile of where the time goes.
- A project with a flow, an app's flow, a custom step, a template function, the root profile's body, a file and an `.mts` the test imports, a hook and a helper three imports deep, each with a step, a step and a check of Playwright's own and a `throw`: of the type `module` and `commonjs`, on Playwright 1.50, 1.65.2 and 1.66.1, each run twice. A stack costs what it did, 0.1 ms at no depth and 0.8 to 1 ms at 150 calls, in a file of 6,000 functions.
