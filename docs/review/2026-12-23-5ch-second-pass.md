# Step 5ch: the second pass

Chat `pass-5dk-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5ch (a head that holds more than its titles, a number of things not there yet, a plural alone, a failure on no page) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `2cd72b30`, on Linux with the installed Chrome, Node 22.24, two cores. The main cases of findings 1 to 6 were run again at `edaebbdf` (steps 5cx, 5cp, 5ct, 5cg, 6a.8 and 5cz in it) and stand. "New" means that step 5ch brought it, "older" that the tree in front of the step (`7df9e062^`) does the same; that tree was run beside it for each finding. Each put-back and each mend was made in a scratch copy. The pages are this chat's own, the grids are bundled from the libraries as npm gives them, and the app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the 25 put-backs | hold, but for one: `keepSoftPage` that does not ask `pageFailedOn` fails no guard, on main or at the step's own commit. Of 15 of this chat's own, 7 go unnoticed (finding 8) |
| (2) the grids, and plain tables one under the other | What the step was built for holds: a head over scrollbars, with fields, with rows not drawn, said twice, on the five libraries, and AG Grid, MUI X, PrimeVue and TanStack are right in their plain form. **Not clean: a title that begins left of the page's edge (finding 2), a press on a title cut at the edge (finding 3), DevExtreme with its own scrolling (finding 5). Plain tables are not clean either (findings 1 and 6)** |
| (3) phrases of several things against a model | 960 random phrases, 200 of them on a session, with numbers, plurals and things that come late, in a press, `set`, `enter`, a loop, a `get`, a `save` and a group: all as the model says, but for its own mistakes, read one by one. **Not clean: a number in a context (finding 4).** Some 60 lines by hand beside them |
| (4) failed runs | hold: 110 runs with two and three failures, soft, hard and caught, in two tabs, a browser, an app, a tab that is not there, a closed page and none. `glance --step` and `shots.at --step` name the right place for every step, and the dashboard's mark is the first error's. What is not kept is in the small points |
| (5) the edge of a box, at zooms | holds: of a thing 24 px high or wide, one pixel is never seen and five always are, on each of the four sides, at 0.9, 1, 1.1 and 1.5, as a style's zoom and as the browser's |

The line can be struck once findings 1 to 4 have a step (5dx has 1 and 2). **Finding 1 comes first: it is new, and a line ticks a box in another table than before, and passes.** Mends of 1, 2, 3, 6 and Kendo's part of 7 were tried together, some 40 lines in three files. With them seven libraries that keep their head apart give no wrong answer in 1,468, 384 of them at the three zooms, and the 175 unit tests of `src/snapshot` and `domsnap.test.ts`, `headapart`, `wordsfirst`, `ordinarypages`, `severalthings`, `several`, `naming`, `cutname`, `ownlabel`, `ownwords`, `pageforms`, `building`, `members` and `otherlists` of `src/steps` pass. One guard's page has to be drawn as a real one is (finding 1).

## Findings, most important first

### 1. Urgent: a table of fields is taken for the head of the table after it (new)

Two tables of rights, each with a heading: `Files`, then `Mail`, both with the titles Who, Read and Write, a name in front of each row and boxes to tick in the cells.

| Line | In front of the step | Now | With the mend |
| --- | --- | --- | --- |
| `click the Checkbox in the 1st "Write" Cell` | ticks Files' | **ticks Mail's, and passes** | Files' |
| `click the Checkbox in the "Write" Cell in the Row containing "Ada"` | asks which of the two | **ticks Mail's, and passes** | asks |
| `in the "Files" Table, ensure no "Write" Cell exists` | fails, rightly | **holds** | fails |
| `in the "Files" Table, click the Checkbox in the 1st "Write" Cell` | ticks it | finds nothing | ticks it |
| `save the "Write" Cells' count as "v"` | 4 | 2 | 4 |

On a page and on a session. The same for an order whose lines are typed (Item and Qty as inputs) over a table of sums with no titles: `in the "Order" Table, ensure no "Qty" Cell exists` holds, and `ensure the 1st "Qty" Cell contains "3"` passes on the sum's. So any two forms in tables with as many columns, one under the other.

The cause: a cell that holds a field and says nothing is what a column is filtered by (`filters` in `src/snapshot/columns.ts`), so a table with nothing else is titles alone, and the next with as many columns, the same titles or none, is its rows. Then no cell of the first is one of its columns.

Tried, 12 lines in `rowsOf`: the rows of a head begin right under it, or behind it: their first cell, or their own titles where they say them once more, stand at most 4 px below the head's last cell. Then all of the table is right, and so is an older one: a table with titles and no rows gives its titles to the cells of the next (`ensure no "Price" Cell exists` fails over a table of sums). In the guard's page (`called.test.ts`) the rows stand 40 px under the head; drawn right under it, it passes.

**It is slow too (new):** on a page of 300 such tables, 20 fields each, a check takes 9 to 17 s, and 0.3 s in front of the step, since each table looks through all of them. With the tables of an element remembered (`beside`, 7 lines), 0.6 to 2.8 s. A page of 300 tables of words is as fast as before.

### 2. Urgent: a title that begins left of the page's edge names no cell, and "no such cell" holds (older)

Ant Design, DataTables, Element Plus, Syncfusion and bootstrap-table, nine columns scrolled to their end, the grid 20 px from the edge of the page:

| Line, with 30 such cells | Answer |
| --- | --- |
| `ensure no "Score" Cell exists`, `if no "Score" Cell exists` | **holds** |
| `save the "Score" Cells' count as "v"` | 0 |
| `save the 3rd "Score" Cell text as "v"` | nothing found |

It is the one column that stands across the left edge of the page while the letters of its title are all beyond it, wherever the grid is scrolled so: with columns of 160 px and short titles on the left, more than half of all places have one. It does not need to be in sight: a grid in the middle of a page has it for a column far out of its box. In a test, on a session, with scrollbars and without, at each zoom.

The cause: `offPage` in `src/driver-browser/domsnap.ts` tells whether a scroll brings a thing back. The step made it count how far the boxes round it are scrolled, but for one that only cuts off (`overflow: hidden`), which is what a head stands in. So the words count as moved off the page (`wordsMoved`), and the title says nothing.

Tried, one condition: such a box counts by how far its page has moved it. Then each place is right, from 140 px of the title in sight to 140 px beyond.

### 3. Urgent: a press on a title cut at the edge moves the head and leaves the rows, and "no such cell" holds after it (older)

DataTables and Element Plus, where 20 px of the title `Score` show at the right edge:

1. `click the "Score" Column Header` passes. The head stands 140 px further, the rows where they were, so the titles are over the wrong columns, as no person can bring about.
2. `if no "Email" Cell exists` then takes the yes, with 30 there, and `click the "Email" Column Header` is refused as cut off.

Playwright brings the middle of what it presses into sight, and scrolls the head's own box for it. In Ant Design, Arco, Kendo and Syncfusion the page puts the two together again.

Tried, 2 lines in `#level` of `src/snapshot/snapshot.ts`: a title whose middle is cut off is one its rows are scrolled for first. Then the two stay together on all six.

### 4. Urgent: a number in a context is not held to (older)

| Line, on a page and on a session | With one such group | With three |
| --- | --- | --- |
| `in exactly 3 "A box" Groups, ensure the "Go" Button is visible` | **holds** | holds |
| `in exactly 3 "A box" Groups, click the "Go" Button` | **presses the one, and passes** | presses three |
| `in exactly 2 "A box" Groups, click the "Go" Button` | **presses the one, and passes** | **presses all three** |
| `click the "Go" Button in exactly 3 "A box" Groups` | nothing found | nothing found, ever |

Nor are they waited for: with two there and two more to come, a line for three does the two at once. `click`, `save`, `get` and `for` hold to their number and wait for it, which is what the step built.

The cause: `eachContext` of both sides (`src/steps/run.ts`, `src/steps/ondriver.ts`) goes through every one there is, and drops the number the description has.

Not tried. My recommendation: a context goes through as many as it says by `lexMembers`, as `for 2 Rows` does, so it waits and fails by the same words; and at a line's end it either does the same or is refused as it is read.

### 5. A grid that scrolls by its own script: what is out of sight is not there (older)

DevExtreme as it comes (`scrolling.useNative` is `auto`, which gives its own scrolling in the desktop Chrome here): 56 of 96 answers are wrong. `ensure no "Email" Cell exists` **holds** over 30, `save the "Town" Cells' count` gives the 8 rows in sight, and a title out of sight is refused as `outside the clipping box`. With `useNative: true` all 96 are right.

The cause: its box is `overflow: hidden`, and a script moves it at the wheel and at the bar it draws. For the snapshot nothing brings back what such a box cuts off. Other libraries that draw their own scrollbar may be made the same way; none was run.

Not tried. My recommendation: a box that holds more than it shows, and has a scrollbar drawn in it that is none of the browser's, scrolls (DevExtreme's is an element at its edge that is as long as its share of the whole); the wheel over it is the way, as over any other. At the least, a check that finds none because of such a box should say so and not hold.

### 6. The title of a cell is asked of every table above it (older)

Two plain tables, `Item, Price` over `Who, Town`:

| Line | Answer |
| --- | --- |
| `save (the Column Header of the Cell containing "Rome") text as "v"` | refused: `2 elements match Column Header` |
| `save (a Column Header of the Cell containing "Rome") text as "v"` | **`Price`, and passes** |

`is in the "Price" Column` and `"Price" Cell` are right. The cause: where the title's table does not hold the cell, `titled` goes by where the two are drawn.

Tried, 4 lines: a cell of a table that has titles is called by those, or by the ones that stand apart over it. Then 182 such lines on 150 random pages are right, where nearly half are refused without it.

### 7. Parts of a grid the step's rule does not know

| Grid | What goes wrong |
| --- | --- |
| bootstrap-table with totals (`showFooter`) | **70 of 96, `ensure no "Town" Cell exists` holds** (older): its totals are a third table, of `th` in a `thead`, and `totals` knows a `tfoot` alone |
| AG Grid with fields under the titles (`floatingFilter`) | **the 3rd "Town" Cell is the 2nd row's**, and there is one Cell too many (older): the call has it that such a cell is none of the column, and only a head in a table of its own is asked |
| Syncfusion, PrimeVue and TanStack with fields under the titles in `th` | `the Column Header of the Cell containing …` asks: the cell with the field is a second title (older) |
| Kendo with titles in two rows | a title of the second row is out of reach once the grid is scrolled (older): the box is 1 px lower than its table. Tried: `short` for the height too, 1.5 px; then it is right |
| Grids with no rows: Ant Design, DataTables, bootstrap-table, PrimeVue, Vuetify, MUI X | `No data`, a cell over all columns, is the cell of the title in the middle, so `ensure no "Score" Cell exists` fails (older; new for bootstrap-table, and for Ant Design with its scrollbars shown). A row's details do the same: the 3rd "Score" Cell is `more of it`. A cell over all the columns is best none of any |
| Kendo, Element Plus and Syncfusion with no rows | a title out of sight is refused as cut off, though the empty box scrolls (older): the rows are what tells how far |
| Vuetify 4 | its titles all stick to the left edge, one on the other, so a press on one that went there is refused as covered; a person scrolls back (older) |

### 8. What the guards do not notice

One of the line's own: `keepSoftPage` in `src/steps/run.ts` without `pageFailedOn`. No line was found that needs it: a check that lets the test go on and was on no page has no page there either, or a closed one, which cannot be read. It may go.

Of this chat's own, with what goes wrong where there is something:

| Put back | What breaks |
| --- | --- |
| `runGlance` in `src/agent/glanceops.ts` tells the other page of any step on none, not of the one it was kept for | two failures on none: the second is told `another page of the test: One` too |
| `shown` in `src/snapshot/snapshot.ts` takes a line of one pixel for nothing where the thing is no thicker itself | a progress line 1 px high in a box that cuts off is not visible |
| a row `nowhere` goes to the step as said, not to the innermost that failed (`src/records/entries.ts`) | nothing found, in steps, groups, loops and conditions |
| `titled` asks the table of the rows alone | nothing found |
| `short` with no half of the title; `short` for every box that scrolls | nothing found |
| the soft failure noted beside `keepSoftPage` | nothing: no line gets there, as "Left by step 5ch" has it |

### 9. Small points

- **The failure that ends the test keeps no page where a softer one came first on another:** `in the 1st Tab, verify …` fails, then `in the 2nd Tab, ensure …` ends the test, and `glance --step` of the second says `the run kept no page after it`. It is told rightly, and it is the step a reader wants most. Where both are on one page, both have it.
- **`verify` lets the test go on where nothing says which tab, and ends it where the tab is not there or closed.**
- **A plural of one is refused in an action and a `save`, and taken by a loop and a context:** with one `B` Button, `for the "B" Buttons, click it` and `in the "B box" Groups, …` do it.
- **In parentheses a number needs `exactly`, outside it may have none:** `click (2 "A" Buttons and the "B" Button)` cannot be read, nor can `click exactly 2 "A" Buttons`. Each is right in the other's place. `docs/reference` does not say so.
- **A row as high as three pixels at an edge is `covered`,** not cut off, by the message.

## What was run

- (1) The two unit files (28 tests), `headapart`, `several` and `noplace` (5) on main, and each of the 25 put-backs and 15 of this chat's own alone, with a build in front of `noplace`. What each failed with was read.
- (2) Ant Design 5.29, Kendo 9.5, DataTables 3.1, Element Plus 2.14, Arco 2.66, DevExtreme 26.2, Syncfusion 36.1, bootstrap-table 1.28, AG Grid 37, MUI X 9.20, PrimeVue 5.0, Vuetify 4.4 and TanStack 8, nine columns of 30 rows in a box four columns wide: plain, with a column that stays, titles in two rows, fields to filter by, totals, a row opened, a column hidden and the rest turned round, all rows drawn or only those in sight, and no rows. 74 forms at the beginning, the middle and the end with scrollbars shown; 17 each with none and on a session. For each of four columns a cell by its title in four ways, how many there are, whether there is one, its title, its column, a press on the title and a text into the field under it, against what the page itself holds: 7,441 answers.
- Plain tables: 200 random pages of two to four, with texts, fields, boxes to tick, no rows, one line over all columns and a `tfoot`, titles the same, others and none, and headings, captions or nothing between them, on a page and on a session, 2,400 answers. And 300 tables on one page, by the clock.
- (3) Buttons, fields and groups of three names, none to two at first and up to two more after 0.9 s. What was pressed and typed was read by plain Playwright. A single thing by one of twelve forms, one alone, two or three with `and` and `or`, and one in the other.
- (4) 73 and 37 failing tests, each pair of the seven places in each order and some threes, and 16 with the failure inside a step, a group, a loop, a condition and a chain. Asked of each failed step: `glance` and `shots.at`; of each run: `records.open`, `runs.cause`, `runs.window`, the outline at the failure and the dashboard's index.
- (5) Things of 24, 30.5, 2 and 1 px at each side of a box, with 0 to 12 px in sight: 1,456 answers.
