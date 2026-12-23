# Step 5bm: the second pass

Chat `pass-5by-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5bm (a failure on no page, whose a tab's rows are, titles in a table of their own, several things of one phrase) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `dc0a91b9`, on Linux with the installed Chrome, Node 22.24, two cores. The main cases of findings 1 to 3 and of 5 were run again at `15708850` (steps 6b-6, 6d-1b and 6c-4 in it) and stand. "Older" means that the tree before the step (`e8583a06`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy; the mends of findings 1, 2 and 3 were tried one after the other in one copy, in which the guards named with them pass. The app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the 29 put-backs | hold: each fails one, for its own reason. One beside them goes unnoticed (small points) |
| (2) grids of the real libraries, scrolled to three places | Ant Design with no scrollbar in sight, Kendo (a row opened too), DataTables, Element Plus and Arco: right in 120 lines each, but for a title behind a column that stays and the title of a total. Not clean: Ant Design where the browser shows scrollbars, Kendo with fields to filter by, DevExtreme, Syncfusion, bootstrap-table (finding 1) |
| (3) phrases on two and three things at random, against a model | 1,040 phrases (press, `enter`, `set`; `and`, `or`, one in the other; things that come late, and that go as they are pressed), on a page and on a session: 7 differ, and the two never differ from each other. Alone or in a phrase, a number of things is not waited for (finding 2). Beside the model: `the "A" Buttons` next to a number (finding 5) |
| (4) failed runs in which nothing says where the step was | 33 failing tests. Right in the plain cases: one line that fails on no page, or in an app. Not clean: after a soft one the tools name the wrong step, and a tab that closes under its step (finding 3) |

Beside the line: the Default Context was asked 22 lines under eight ways into a row (`in`, `for`, a Row in a Section, a colon in a colon, a step, a flow): all right.

The line cannot be struck yet: part 2 waits on 1, part 3 on 2, part 4 on 3.

To fix first: 1, where a check passes over 30 cells and says that there are none, and does so only in a window that a person can see. Mends of 1, 2 and most of 3 were tried and are below.

## Findings, most important first

### 1. Where a head holds more than its titles, no title names a cell, and "no such cell" holds (older)

`ensure no "Town" Cell exists`, over 30 rows with a Town:

| Grid | Scrollbars hidden (headless) | Scrollbars shown |
| --- | --- | --- |
| Ant Design 5, `scroll={{ x, y }}` | fails, as it should | **holds** |
| DevExtreme 26, Syncfusion 36, bootstrap-table 1.28 | **holds** | **holds** |
| Kendo 9 with `filterable` | fails, for the wrong cell: `1 of 1` | the same |
| Kendo, DataTables 3, Element Plus 2, Arco 2 | fails, as it should | fails, as it should |

Of 120 lines on each (a cell by its title in three ways, their number, `is in the "Town" Column`, a cell's title, a press on a title) 76 to 92 are wrong. Ant Design is the one to mend first: Playwright hides the scrollbars of a headless browser alone, so the same test is right in a run with no window and wrong in the window a person watches on Windows (76 of 120, a page and a session alike). The scrollbars were shown here by leaving out Chrome's `--hide-scrollbars`; no run was made in a real window.

The cause, in `rowsOf` and `beside` of `src/snapshot/columns.ts`: a table is a head only where every cell in it is a title and it has as many columns as the rows.

| Library | What else stands there |
| --- | --- |
| Ant Design | one more title, with no words, over the scrollbar: 10 columns against 9 |
| Kendo | a row of fields to filter by, in `td` |
| Syncfusion | an empty row that is not drawn |
| DevExtreme | an empty row that is not drawn, among the rows; and an element round the table of the rows that says it is a grid, counted as one more table |
| bootstrap-table | the rows' own table holds the titles once more at their full height, behind the head |

Tried: cells that are not drawn are left out; so are the cells of a `thead` that are no titles; a last title with no words may be one column more; an element that only says that the table in it is a grid is none itself; titles said again in the same words are no titles of their own. Then Ant Design and its two others (a column that stays; a row opened with a sum), DevExtreme and Kendo with its fields have 0 wrong of 120 but for the title behind the column that stays, Syncfusion 4 (its last title counts as out of reach; the cause was not looked for), and the 156 unit tests of `src/snapshot` and `pages.test.ts`, `headapart.e2e.ts` and `several.e2e.ts` pass. bootstrap-table has 14 left: both titles are then found, the one behind too, and a press on one asks which.

A guard wants the head with one more empty title, one with a row of fields, and one with rows that are not drawn; and one of them in a browser that shows its scrollbars.

### 2. A number of things that is not there yet is refused at once, where everything else is waited for (older alone; new in a phrase)

Two buttons come 1.5 s after the page:

| Line | What it does |
| --- | --- |
| `click every "A" Button`, `click the 1st "A" Button`, `wait for 2 "A" Buttons` | waits, and is right |
| `click 2 "A" Buttons`, `set 2 "T" Textboxes to "x"`, `enter "x" into 2 of the "T" Textboxes` | **fails at once**: `2 Button: 0 found, and it needs 2` |
| `click the 1st "B" Button and 2 "A" Buttons`, where the press on B brings them | **presses B, then fails at once** |
| `click no "B" Button and every "A" Button` | **fails at once**: `every Button: none was found`, though `every "A" Button` alone waits |

On a page and on a session. The cause: `waitedTargets` in `src/steps/lexrun.ts` looks again only where nothing was found; fewer than the line says, and none of `every`, are thrown by `targets` in `src/lexicon/evaluate.ts` as an error. The call says that each is taken as it says itself, so each has to be waited for as it is alone.

Tried: `waitedTargets` takes `E_NOT_FOUND` as not there yet until the time is up. Then all of these are right, `click 5 "A" Buttons` fails with its own words when the time is up, and the unit tests of the lexicon and `several.e2e.ts` pass.

### 3. After a soft failure the tools say of the wrong step that it was on no page (new); and a tab that closes under its step is not told (older)

| The test | What the tools say |
| --- | --- |
| `verify …` where nothing says which of two tabs; then `switch to the 2nd Tab`; then a check that fails there | `glance --run`: **`page: Two, step 3 verify …`**, of the step that was on none (older). `glance --run --step 5`: **`it was on no page`**, of the one that was on Two (new: the tree before says `page: Two`) |
| `verify …` that fails on One; then a press where nothing says which tab, which ends the test | `glance --run --step 4`: **`page: One, step 4 click the "Save" Button`**; nothing says that it was on no page but the error (older) |
| `verify …` on no page, then steps that hold | `the run kept no page after it`, and not why |
| a popup closes itself while the step waits in it (`the tab is closed`) | `snap:<run>.failure`, the picture and `diagnosis.md` are of One, **as the page at the failure**, with no word that the step was not on it (older) |

The causes: the page is kept as the test ends, so its row goes to the last step that failed, and why the first was on none goes with it (`keepFailureCopy` in `src/steps/failurecopy.ts`; `failedIn` in `src/records/entries.ts`; `onNone` in `src/record-tools/pages.ts` asks by that number); only the first error's `nowhere` is kept (`failedPages` in `src/steps/failedpage.ts`); and `the tab is closed` (`src/driver-browser/driver.ts`) is not among the errors `onNoPage` knows.

Tried: the kept page is written with the time of the failure it is told for, and a failure on a page that is closed by then counts as one on none. Then the first, the third and the fourth are right, and `noplace.e2e.ts` passes. The second needs more: a failure on no page that is not the first has nothing kept that could say so.

Two tools still give the other page as that step's, for a plain failure on no page: `shots.at <run> --step 3` (`text on the last page kept by then: One …`) and `search.first` (`on screen: step 3`). And `in the 4th Tab, click the "Save" Button` where there are fewer is told on the page the test was on (`page: One`), with its Save button in the list, though the line was led to a tab that is not there.

### 4. The dashboard says "the test failed here" at a check the test let fail (new)

A `verify` that fails, and later the step that ends the test: `the test failed here:` stands at the `verify`, `failed` at the one that ended it. That is the call's own words the other way round. `failedStep` in `src/records/moments.ts` gives the step of the test's first error, which is right for where to look first and wrong for these words. A caught failure (`.catch`), which the guard has, is told right.

My recommendation: other words (`failed first:`), or the step of the last hard error for this mark alone.

### 5. Beside a number, `the "A" Buttons` presses them all, where it is refused by itself (new)

| Line, with two A | What it does |
| --- | --- |
| `click the "A" Buttons`, `click (the "A" Buttons and the "B" Button)` | refused: `2 elements match Button "A"` |
| `click (the "A" Buttons and exactly 1 "B" Button)`, `click (no "X" Button and the "A" Buttons)` | **presses both A** |

On a page and on a session. With a number or a `no` among them the evaluator reads them all, and for it `the "A" Buttons` is every one; with none, the runner's description does, and asks. One of the two is to give way, by the same words either way.

### 6. Small points

- **`them` after several things is the last alone, by this way too:** `click 2 "A" Buttons and the "B" Button, then click them` presses B again and no A. Step 5bb mends `them` after two things; each of several is now a phrase of its own in `lexPhrase`, so its mend has to reach there.
- **What `or` leads to is found as a whole:** `click ((the 1st "A" Button and the 1st "A" Button) or the "C" Button)` finds both before it presses, so where a press takes its button away it stops half done; and `(the "B" Button and the "C" Button) or the 1st "A" Button`, with no B and three C, stops at `3 elements match` though the first way is not there. Without the `or` each is taken in turn.
- **`unknown ref "n17"`** is what a test says where the second of `2 "A" Buttons` went with the first press; a session says `Button "A" was removed`. Older.
- **The names are missing where they would tell:** `2 elements match the Button it names`, `2 Button: 0 found, and it needs 2`, in a phrase on Buttons of several names.
- **A total is a title:** where the totals stand in a table of their own in `th` (DataTables), `the Column Header of the Cell containing "Note-7"` is asked: `Note` and `sum Note`. The table of totals has no place for the cell, so it is told by where the two are drawn, and a row out of sight is drawn under it.
- **Element Plus and Ant Design** refuse a title behind a column that stays as covered, as AG Grid's (left by step 5bm).
- **No guard notices** a soft failure in an app noted with no word of the app: the other `noteFailedPage` in `src/steps/run.ts` (`appOfPhrase`).

## What was run

- (1) The guards once at `dc0a91b9`; the 29 put-backs of the line, and two beside them: a soft failure in an app, and the dashboard's index with no step. What each failed with was read.
- (2) Bundled from the libraries as npm gives them: Ant Design 5.29 (plain; a column that stays; a row opened with a row of sums), Kendo 9.5 (plain; a row opened; `filterable`), DataTables 3.1 (with totals and without), Element Plus 2.14 (plain; a sum with a column that stays), Arco 2.66, DevExtreme 26.2, Syncfusion 36.1, bootstrap-table 1.28. Nine columns of 30 rows in a box four columns wide, at the beginning, in the middle and at the end; 24 lines for each of five columns. All with scrollbars shown; five also with none, three on a session. At `e8583a06` Kendo has 52 wrong of 120, DataTables with totals 83 and Element Plus with a sum 93; now 0, 22 and 2. Of the 22, 15 are this pass's own mistake (that grid sorts its rows), 7 the total's title. Ant Design with its scrollbars shown has 76 at both.
- (3) 1,040 phrases from four seeds. Each thing by one of ten forms (`the`, `an`, `the 1st`, `the 2nd`, `the last`, `exactly 2`, `exactly 3`, `no`, `any`, `every`), none to three of each name on the page. What stands on the page and what was pressed was read by plain Playwright; the model takes each as this pass found it to do alone. Of the 7 that differ 3 are finding 2, 3 the second small point, and one is `any … or any …`, which waits where `any` alone does not. By hand: `hover over`, `scroll to`, `… 2 times`, `try`, and `it` and `them` after.
- (4) 33 tests that fail: two tabs, two browsers, a page given that closed, a popup that closes itself, the app by the line's own words, by the thing's, by a colon and with no browser; hard, soft, caught, one after the other; in a step, a flow and a loop; and a tab, a browser and a page that are not there. Asked of each: `glance`, `records.open`, `runs.cause`, `runs.window`; of one the pictures, the search and the snapshots too, and of the dashboard its index. 24 of them were run on the tree before the step too.
- Not run: `net.get` and `net.resend` on a session with two pages, by the new numbers of the requests.
