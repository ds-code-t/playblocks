# Step 5cz: the second pass

Chat `pass-5ea-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cz (a row with no markup, questions about a name, cut names, loops over a name however it is written, what `check` knows of names) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `1db13c08` (steps 6d-6, 6d-4 and 6b-9 in it), on Linux with the installed Chrome, Node 22.24, two cores. The cases of findings 1 to 5 were run again at `c2379e9e` (steps 6a.8, 6c-8, 6c-10, 5cu and 5bp in it) and stand. "Older" means that the tree before the step (`edaebbdf~1`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the seven files pass, and `ledplace.e2e.ts`. Of 37 put-backs for what the line names, 34 fail their guard; three go unnoticed (finding 8) |
| (2) rows with no markup | where the row is told, a press lands in it and a check is right, on a page and a session. **It is not told in many an ordinary list, and then a check that a thing is not in the row holds with the thing there (findings 1 to 4)** |
| (3) questions about a name | nobody's, over and let go, in 27 ways to write one: stopped on either side of a claim, in `if`, `until`, `pb.test` and a save, but in a function that answers for none and with a layer, which the step left. **Not in the words a thing is found by (finding 5)** |
| (4) cut names | holds: 133 cut names of 22 real pages in 18 wordings, and 18 kinds of element with two cuts each, now and in the past. No check of the page holds with the text there |
| (5) loops and counts | right, however the name is written, in the test, in the run and in a group with a name. **Not a place in what a group keeps (finding 6)** |
| (6) `check` | tells 13 of 16 slips, the other three as the calls say. **It asks about names that are given (finding 7)** |

The line cannot be struck yet. **Findings 1 to 5 are urgent: each passes wrongly.** 1 and 2 are new with the step, 3 to 5 older. They were sent to the lead as they were found, and 1 to 7 are step 5er.

Mends of 1 to 5 were tried together in a scratch copy, some 130 lines in five files, and are told with each. What passes with them is at the end.

## How often it goes wrong

33 lists drawn with the parts of real libraries (react-window, react-virtuoso, react-virtualized, Ant Design, MUI, Mantine, PrimeReact, Blueprint, Vuetify, Element Plus, Bootstrap), none of which marks a row. Each person has an Open and a Delete. What `every Button in the Row containing "Di"` finds, with four people and with one:

| Beside the list | Before the step: 4, 1 | Now: 4 | Now: 1 | With the mends: 4 | With the mends: 1 |
| --- | --- | --- | --- | --- | --- |
| nothing | 24 right, 7 nothing, 2 a part | 26 right, **7 nothing** | 20 right, **11 nothing**, 2 a part | 33 right | 20 right, 5 ask, 6 nothing, 2 a part |
| a `<header>` that says `Signed in as Di [Log out]` | 33 wrong | 26 right, **7 nothing** | 20 right, **11 nothing**, 2 a part | 33 right | 20 right, 5 ask, 6 nothing, 2 a part |
| the same in plain boxes | 33 wrong | 26 ask, **7 wrong** | 22 ask, **11 wrong** | 33 ask | 27 ask, 6 wrong |
| a table of two rows that says other words | 24 right, 7 nothing, 2 a part | 26 right, **7 nothing** | **33 nothing** | 33 right | 1 right, 26 ask, 6 nothing |

"Nothing" is a check that holds: `ensure no "Delete" Button in the Row containing "Di" exists` passes with Delete in the row. "Wrong" is a press on Log out that passes.

On 600 random pages (11 ways to draw a list, 7 ways to write a name in it): right 199 before, 286 now, 349 with the mends; wrong 330, 49 and 15; nothing 71, **148** and 27; the rest ask.

## Findings, most important first

### 1. Urgent, new: a row is the nearest box that has something beside the word

```html
<div style="display:flex">                              <!-- one of three -->
  <div><div><span>Di</span> <span>Admin</span></div>
       <div><span>di@x.org</span> <span>Paris</span></div></div>
  <button>Open</button> <button>Delete</button></div>
```

| Line | Before the step | Now |
| --- | --- | --- |
| `click the "Delete" Button in the Row containing "Di"` | pressed | nothing matches |
| `ensure no "Delete" Button in the Row containing "Di" exists` | fails, rightly | **holds** |
| `click every Button in the Row containing "Di"`, with `Signed in as Di [Log out]` in plain boxes above | presses Log out | **presses Log out, and passes** |

The two lines of text are a list by themselves (the words stand in the same place in both), and the badge stands beside the name, so the row is that one line of text. It is the same in a grid whose cells stand in one box, where the name's cell holds a picture, a badge or a second word: the cell is the row. So in MUI (a Paper with two lines), Ant Design (Flex), Bootstrap (a list group with two lines) and react-window (a grid with a picture).

The cause: the loop of `linesOn` in `src/snapshot/lines.ts` stops at the first box that `beside` takes. Tried, some 30 lines: where something stands beside the box in the grid's own line, the line is the grid's; and a box further out that is in a list too is the row where something in it stands beside what holds the inner one. A menu beside the list stays out of it, as its guard has it.

### 2. Urgent, new: with any table on the page, a line that is in no list is no row, and nothing says so

`<table><tr><td>Mon</td><td>8</td></tr></table>` anywhere, a calendar say, and beside it a list of boxes

- that has one row, or
- whose rows differ in front of the name (`New` on some of them), or
- that is drawn in columns.

`ensure no "Delete" Button in the Row containing "Di" exists` **holds** with Delete in the row, where it failed before the step.

It is as the call says: a line by itself is a Row only where the page marks none (`!anyRow` in `linesFor`, `src/snapshot/query.ts`). But a check is told nothing of it. Tried, some 35 lines: where nothing is found in such a row, and one of what is asked for stands at the height of the words and in no marked row, header, menu or foot, the step stops: `whether Button "Delete" is in Row ~"Di" cannot be told`. The price, **a call for Dan**: a table with no Di in it, under `Signed in as Di [Log out]` in plain boxes, stops `ensure no Button in the Row containing "Di" is visible` too, where it holds now (a line of `plainrows.e2e.ts`). `no "Delete" Button` still holds there. A list of one row and such a header look alike, so I recommend the stop.

### 3. Urgent, older: rows whose words stand another way

Each time `ensure no "Delete" Button in the Row containing "…" exists` holds with Delete in the row.

| The list | Tried |
| --- | --- |
| the words in pieces: `<b>Di</b> Smith`, a match marked by a search (`<mark>Di</mark>ana`), asked as `"Di Smith"` | an element whose parts are pieces of a text says all of it. Right then |
| cards whose words are centred (`align-items: center`, `text-align: center`): the names begin at another place in each | under one another by their left edges, middles or right edges. Right then |
| cards side by side, with no other over or under them | a box beside this one that says words where it has its own is the next card. Right then |
| a table elsewhere that says the words too (`Di signed in`), also with `in the "People" Section, …` in front of the line. With `… in the "People" Section` behind the row it is right | the stop of finding 2 is asked there too. It stops then |
| one card by itself, its buttons under the words | nothing tried. It is told nowhere, and holds still |

### 4. Urgent, older: a row asked for in other words

The same three rows as a table and as boxes. The table fails each of these, rightly; over the boxes each **holds**, on a page and a session:

| Line | With the mends |
| --- | --- |
| `ensure no Text in the Row containing "Di" is "Active"`, `equals`, `none of the Texts …`; `contains "Active"` fails, rightly | fails, rightly |
| `ensure no Row contains "Di"`, `none of the Rows contain`, `starts with` | stops |
| `ensure no "Open" Button in any Row containing "Di" exists` | stops |
| `… in the Row containing "Di" containing "Active"`, `… containing ("Di" or "Cy")`, `… in a Row not containing "Zed"` | stops |
| `ensure no Row is "…"`, `ensure the Page has no Row containing "Di"` | holds still |
| `… in the Row containing "Di Active"`, the words of two cells | holds still |
| `… in the Row with a checked Checkbox`, `… in the Row below the Row containing "Di"`, `no "Open" Button of the Row containing "Di"` | holds still |

The first is how a person checks a status. `for any Row containing "Di", click the "Open" Button in it` presses nothing, and passes. That `ensure no Row containing "Di" exists` stops is right; with any table on the page it holds again, as the call says (`anyRow` in `unmarkedRow`).

The cause of the first and the third to fifth: `whole` in `src/steps/lexrun.ts` gives up where a filter is one the finder does not take (`describeThing` gives nothing), and the row is then looked for by itself. Tried: the thing is found by its row alone and the other filters are asked of each; where the row itself is said with more than its words, and the page marks none, the step stops. The second goes by `claim` in `src/steps/checks.ts`: a claim of words that no Row has is asked as `the Row containing …` is.

### 5. Urgent, older: a misspelt name, or one that is over, in the words a thing is found by

`ordr` is nobody's, or was given with `as` on a line that is over.

| Line | |
| --- | --- |
| `ensure no Row contains "Order {{ordr}}"` | stops |
| `ensure no "Order {{ordr}}" Button exists` | **holds** |
| `ensure no Row containing "Order {{ordr}}" exists`, `no Text containing …` | **holds** |
| `ensure no Button in the Row containing "Order {{ordr}}" exists` | **holds** |
| `ensure no "Order {{ordr}}" Match in the Page` | **holds** |
| `if no "Order {{ordr}}" Button exists, …`, `pb.test`, for a name that is over too | **goes on, `true`** |

A name alone in the quotes (`no "{{ordr}}" Button`) stops. The call says that a name nothing saved stops a check among other words too, on either side; the thing's own words are a third place. `check` asks about each of these lines.

Tried, some 8 lines: `claim` in `src/steps/checks.ts` asks the names in the words of the thing and of what it is placed by, and `namesAsked` in `lexrun.ts` those of its name and filters. Each stops then, but for the `Match`, whose words neither reads.

### 6. Older: a place in what a group keeps is the last of it alone, and the line passes

`step('Pay', …, { name: 'pay' })` keeps three Rows as `rows`.

| Line | In the test (`{{rows}}`) | In the group (`{{pay.rows}}`) |
| --- | --- | --- |
| `for {{…}} as "r", click the "Pick" Button in {{r}}`, and its count | all three | all three |
| `click every "Pick" Button in {{…}}` | all three | **the last, and passes** |
| `click the "Pick" Button in {{…}}` | asks which of three | **the last, and passes** |
| `for every Row in {{…}}, …`, `ensure every Row in {{…}} is visible` | right | stops, for a wrong reason (`"in" does not compare values`) |

`underName` in `src/steps/named.ts` reads one name and no path. It belongs to what the step left (a thing kept at a path is looked for by its words). No mend was tried.

### 7. `check` asks about names that are given

| What gives the name, or asks for it | |
| --- | --- |
| `wait for "{{run: later}}"`, `{{run: later}} has a value`, `{{test: later}} has no value`, `{{(later)}} has a value` | new: the line asks whether it is there. **The demo project has one** (`S18-suites-and-background.spec.ts`, line 49). Without the layer it is known. `namesChecked` in `src/steps/namecheck.ts` takes the name by `pathHead`, `namesAsked` by `namesOf` |
| `given "z" is every zip-code in …`, then `{{z}}` | older: a name of the test. **The demo project has one** (`tests/21-building-values.spec.ts`, line 69), and `check` says that the name is over |
| a script with another ending: `.tsx`, `.cts`, `.cjs`; a folder shared beside the project; one more than six deep | older (`sourceFiles` in `src/workbench/source.ts`) |
| keys of a JSON file that a fixture saves one by one; a name put together in code outside a step (`` data.set(`row-${n}`, …) ``, `'row-' + n`) | older for a plain name, new for one in backticks |

Three slips go unsaid, as the calls have it: a name saved inside a group and asked outside it (`{{total}}`), a part that is not there (`{{pay.totl}}`), and one that a comment says (`// The total of the order`, `{{order}}`). My recommendation for the last: comments are no code.

### 8. What the guards miss

Of the line's own, these three fail nothing, on the step's own tree too:

- `lines.test.ts` where boxes of any height are one list (the page of that test is told by its columns);
- `ledplace.e2e.ts` where `textsOf` reads the place of a thing kept in another browser;
- `nothingkept.e2e.ts` where `namesAsked` of `lexrun.ts` leaves out the names among the words of a value (a claim of two values is asked in `checks.ts`).

Of 24 beside them 12 go unnoticed. With these five a line does otherwise: a word at any place across is the next line's (`EDGE` in `inList`); a row's states are not asked, so `the selected Row containing "Di"` is any (`linesFor`); `the Row containing "Di" in the "People" Section` finds nothing on a page with a table (`'anywhere'` there); a menu's buttons at the height of a line are in it (`!round(n.el)`); and `{{k}}'s count` of one text stops (`savedCount`). Each would be a line in a guard there is, and so would findings 1 to 5.

### 9. Small points

- **A browser file is red on main:** `src/steps/pagetypes.e2e.ts`, its 4th test (`Toggle Box #1 (checked) is false, not "Wifi"`), since step 5ca's `d14de876`; green on its parent. Step 5dh has it.
- **In a function, a name with letters of another alphabet needs its backticks, and nothing says so:** three texts saved as `zurück`, and `ensure {{$count($all(zurück))}} is 1` holds. `my-rows` gives 0 there. ``{{$count($all(`zurück`))}}`` is 3 (older).
- **`set "kept" to {{d}}`** passes once the line that gave `d` is over, where `save {{d}} as "kept"` stops.
- **`pb.test` and `for {{d}}:`** with a name that is over say why in the error's cause and not in its message, so a test's report says only that `{{d}}` found nothing.
- **The check of a login or of a reused step** may ask about any name, as `pb.test` may: with `check: 'ensure {{nobody}} does not exist'` a login is taken for done, whatever the page shows. It is a check, so I would stop it as a line.
- **One name, two answers:** texts saved one by one as `page.rows`: `for {{page.rows}}` stops (`it holds one value`), ``for {{`page`.rows}}`` goes through the last alone.
- **A cut text against a saved value** (`ensure {{whole}} is not "Trains stand…"`) is not asked, only one against the page.
- **The lines a refusal names** (`could be any of 2 lines`) are cut at 80 letters with no `…`, so a step that takes such a text is not told that it is cut.
- **A list on a page with no table, asked with no words** (`the 1st Row`, `any Row`, `no Row exists`), is not there, as the call says.
- **What it costs,** on a list of 3,000 rows in boxes: one row 0.24 s, where it took 0.18; where half the lines say the words 0.5 for 0.25, where all do 0.9 for 0.3. The finder alone, the best of two looks.

## What passes with the mends

All 907 unit tests of `src/snapshot`, `src/steps`, `src/lexicon`, `src/element-types` and `src/template` but the one that holds the call of finding 2 (`lines.test.ts`, a header over a table), and on Chrome `plainrows` (but for the same line), `nothingkept`, `cutname`, `ledplace`, `ownwords`, `groups`, `them`, `named`, `held`, `states`, `relations`, `narrowed`, `otherplace`, `severalthings`, `joiners` and `drawnlist`. The last ten lines (the claim on a Row, and the names in a thing's words, in `checks.ts`) came after most of this; with them the unit tests of `src/steps` and `src/snapshot`, `plainrows`, `nothingkept`, `cutname` and `drawnlist` ran again. `examples` and `pagetypes` fail with and without them (steps 5dh and 5ca). They were not rebased on what landed after `1db13c08`.

## What was run

- (1) The eight files once; 37 put-backs for what the line names, 24 beside them. What each failed with was read.
- (2) 33 lists of real libraries with four and one people and four surroundings, 264 pages, and 600 random ones, each on three trees, asked of the finder; some 230 whole lines on a page and a session, 42 of them on the same rows as a table.
- (3) 27 ways to write a name in 26 questions, on a page and a session; 36 questions of six names in a test, over and nobody's; the check of a login and of a reused step.
- (4) Pages that Mozilla's Readability keeps for its tests, without their scripts: 70 names on a page and 63 on a session, in 20 wordings, two of them asking for the thing. One of the 63 is what an outline guesses for a button with no name; no step finds it by that, cut or whole, so there each check holds.
- (5) 15 loops, counts and places over ten names, in the test, the run and a group, of things and of texts.
- (6) A small project whose names come from 20 places, with 16 slips; and the demo project, where it asks four times: twice about a name that a spec leaves unsaved on purpose, and about the two of finding 7.
