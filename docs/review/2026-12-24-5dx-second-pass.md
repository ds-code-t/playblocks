# Step 5dx: the second pass

Chat `pass-5fp-1224`, 2026-12-24. This chat built none of what it checks. It proves the line of step 5dx (a head and the table under it, a title cut off at an edge) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `43c43ae27`, on Linux with Chrome 159, Node 22.24, two cores. The main case of findings 1 to 5 was run again at `74ecdcf62` (steps 5gj, 6d-10, 5gs, 5er and 5gd in it), on a page and a session, and stands. "New" means that the step brought it, "left" that the line asks for it and it is not so, "older" that the tree before the step (`68f0f04ce^`) has it too. Each put-back was made alone in a scratch copy; the mends were tried together in another. The grids are bundled from the libraries as npm gives them, 9 columns of 30 rows in a box four columns wide; the plain pages are this chat's own. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the guards pass. Of 39 put-backs 26 turn one red, 13 are noticed by none (finding 6) |
| (2) the grids of the libraries | **not clean.** Twelve that the earlier passes had, or that are drawn as those are, are right in some 9,600 answers: plain, with titles in two rows, with fields, on a session, with no scrollbars, at 1, 1.5 and 2 as a style's zoom and as the browser's. **But DataTables with a foot names no cell any more (1, new), a press on a cut title still moves the head alone where the title holds a button or a field (2), and nine grids drawn another way name no cell, or none out of sight (3)**. A place in a sorted AG Grid is another than the one a person sees (4) |
| (3) 300 tables of fields | holds: 0.1 to 0.5 s a line, as with words, where the tree before takes 6 to 19 s. So do 300 heads apart |
| Tables one under the other | hold: 350 random pages of two to four, 927 answers, 100 of the pages on a session. The 11 that differ from this chat's model are a head with no rows among three tables or more, two at the very edge of the 4 px, and one where the line asks which |

**Findings 1 to 4 are urgent:** in the first three `ensure no "Town" Cell exists` holds over thirty of them, in 4 a line presses another row and passes. All went to the lead as they were found. The line can be struck once they have a step. Mends of 1, 2, 3 and 5 were tried together, some 70 lines in `src/snapshot/columns.ts` and `snapshot.ts`, two in `roles.ts` and a word in `domsnap.ts`; what passes with them is at the end.

## Findings, most important first

### 1. DataTables with a foot names none of its cells (new, urgent)

A DataTable that scrolls (`scrollX`, `scrollY`) and has a `<tfoot>`, thirty rows:

| The line | Before the step | Now |
| --- | --- | --- |
| `save the "Town" Cells' count as "v"` | 30 | **0** |
| `ensure no "Town" Cell exists` | fails, rightly | **holds** |
| `save the 3rd "Town" Cell text as "v"` | the third | nothing found |

69 of 80 answers are wrong, for each column, wherever it is scrolled.

The cause: `rowsOf` in `src/snapshot/columns.ts` asks whether the first row of the table below begins right under the head, and takes the first in the markup. DataTables writes the foot in front of the body, so that row is drawn at the very end.

Tried, one line: all of its rows are asked, not the first. It is one of the put-backs that no guard notices.

### 2. A press on a cut title moves the head alone where it holds a button, or is wider than its box (left, urgent)

| The grid, scrolled by some 50 px, `Name` cut at the left, its middle in sight | After `click`, `hover over` or `right-click the "Name" Column Header` |
| --- | --- |
| a title of words alone | the head stays over its rows |
| its words and a button to sort by, or a menu (**every title of DataTables**) | **the head goes 50 px, the rows none** |
| its words and a field to filter by (Ant Design with an `Input` in the title) | **the same** |
| a column of 300 px in a box of 240 | **the head goes 140 px** |

From then on each title stands over another column, as no person can bring about, and those out of sight name nothing: `ensure no "Email" Cell exists` holds over 30. In DataTables a click hides it, since the page draws its head anew; a hover and a right-click do not. On a page and a session.

The causes, both in `#level` of `src/snapshot/snapshot.ts`. A title with something else in it has a spot already, on its words (step 5cx), and those are what is cut off: `n.spot ??=` keeps it, and the browser brings them in by moving the head. And one wider than its box is left out (`cur.w <= a.box.w`), which is meant for the whole head.

Tried, eight lines: whether the title's middle shows is asked of the spot it has, so its rows are scrolled first where that is cut off; and a title no scroll brings in whole is pressed in the middle of what shows of it.

### 3. Nine grids whose head is drawn another way (older, urgent)

| Grid | How it is drawn | Wrong |
| --- | --- | --- |
| Semi Design | its head is `overflow: hidden` sideways and `scroll` downwards, to keep the room of the scrollbar | titles out of sight: 35 of 100 |
| Tabulator, SlickGrid | the head stands in a box of its own, but in the same `role="grid"` as the rows, so there is no second table | titles out of sight: 35 and 50 of 100 |
| Handsontable | the head is drawn over the rows by a table after them, and the rows' own titles are hidden | **all** |
| DevExtreme with totals | the totals are a third table, of values and in no `tfoot` | 62 of 80 |
| Kendo UI, layui, View UI and jqGrid with a column that stays | that column has a head and rows of its own, so there are four tables or five | 63 to 75 of 80 to 93; jqGrid by hand |

In each, on a page and a session, `ensure no "Phone" Cell exists` holds, `if no "Phone" Cell exists` takes the yes, a count is 0, and a title out of sight is refused as `outside the clipping box`. A title whose words are cut off in SlickGrid gives `""` to a `save`, and passes.

The causes: `holdsStill` asks both ways at once whether a person scrolls a box; `#movedAlong` looks for a head that is a table; and `rowsOf` counts the tables that stand around: the head has to be the first of two, or of three where the last is one of totals it knows.

Tried:

- A box holds still sideways or not, whatever it does up and down (three lines; `alongRows` in `src/driver-browser/domsnap.ts` too).
- A box of a grid that holds titles and no cell goes with the box its cells scroll in (some fifteen lines).
- **The rows of a head are the table drawn right under it with as many columns and no other titles, whatever stands around,** in place of the count; one in front of the head only where it says the same titles out of sight. It takes as many lines as the count does, and `totals` goes.

With them all of these are right but for the column that stays itself, which is there twice (layui, View UI, jqGrid, Handsontable), or whose rows are `hidden` below the fold, since only the page moves them (Kendo: 7 of 30). That wants a look of its own.

Two guards ask for the count and would change: `called.test.ts` (no title where a third table stands there) and `gridparts.test.ts` (no title where a line of values follows, which is what DevExtreme draws).

### 4. In AG Grid, sorted, the 3rd is not the third one a person sees (older, urgent)

After a press on `Name`, the grid shows Name-1, Name-10, Name-11. `save the 3rd "Name" Cell text as "v"` gives **Name-3**, and `click the 3rd "Town" Cell` **presses the one of Name-3, further down, and passes**. AG Grid moves its rows by a style and leaves them in the markup as they were, unless it is told otherwise (`ensureDomOrder`); so does any list whose rows are placed by a style. A place is counted in the order of the markup.

Not tried. My recommendation: the rows of a grid that say their number (`aria-rowindex`, as AG Grid's do) are counted by it, and others that a style places are counted by where they are drawn.

### 5. In jqGrid each title is two (older)

`click the "Town" Column Header` and `(the Column Header of the Cell containing "Town-7")` are refused: `2 elements match Column Header`. Its `<th>` stands in a table with `role="presentation"` and holds an element that says `role="columnheader"`, and both are taken for one. Tried, two lines in `headerRole` (`src/snapshot/roles.ts`) and one in `titlesIn`: a `<th>` that holds one that says so is the cell round it.

### 6. What no guard notices

Thirteen put-backs. Of these six five make a line go wrong, and one mends finding 1:

| Put back | The page on which a line goes wrong |
| --- | --- |
| `filters` takes a cell with words beside its field | an order whose one line is `[ ] [ ] pcs`, over its sums: `every "Qty" Cell` gives the sum |
| `filters` takes a cell that holds nothing | the same with one empty line |
| fields in a `thead` count as typed into rows | a head with two rows of fields, from and to: its rows lose their titles |
| `SEAM` at 12, or at 30 | titles with no rows, 10 or 25 px over a table of sums: the sums are called by them |
| all rows are asked, not the first alone | none: finding 1 is right then |

No line was looked for with the others: a cut of less than a pixel, how far the last title may stay cut (`short`, two), `alongRows` with no `role`, or for a box that cuts nothing off, the element's own size in `wordsMoved`, and boxes that only cut off in `offPage`.

## Small points

- **jqGrid with its row of fields** (`filterToolbar`): that row is made of `<th>`, each with a small table and a sign (`~`, `x`) in it, so it counts as a second row of titles, and `the Column Header of the Cell …` finds nothing.
- **RSuite** scrolls by its own script, with bars of its own: 40 of 100 are wrong, as DevExtreme's own scrolling was before step 5ec. Its bars say `role="scrollbar"` and stand beside the rows, not in the box that is moved.
- **DevExtreme's row of fields** gives each the same `aria-label`, `Filter cell`, so `the "Town" Header Filter` is not found: a label a person reads comes before the title over the field, and nobody reads this one.
- **A title behind a column that stays** is refused as covered, as open items has it.
- **vxe-table's head** stood apart from its rows after 11 of some 200 presses in the long rounds, and after none of 288 where nothing was asked between two presses. A press by plain Playwright moves it alone in 12 of 72. No cause was found.
- **DataTables with a zoom by a style** makes its own columns wider at each draw, to two million pixels. That is its own, and is not counted here; at the browser's zoom it is right.

## For Dan's look

- **By place or by count (finding 3)?** By place, a table with titles and no rows gives them to a table with none that stands right under it, whatever else is on the page. By count it does so only where the two stand alone. My recommendation: by place, since it is what a person sees, and the grids need it.
- **A title wider than its box (finding 2)** is pressed where it shows, not scrolled first, since no scroll brings in all of it. My recommendation: as tried.

## What was run

- **(1)** The unit file and `headapart.e2e.ts`, on main and with each of the put-backs, the browser file wherever the unit file stayed green.
- **(2)** Ant Design 5.29, Arco 2.66, bootstrap-table 1.28, DataTables 3.1, DevExtreme 26.2, Element Plus 2.14, Kendo UI 2022.3, layui 2.13, Naive UI 2.45, Syncfusion 36.1, View UI 1.3, vxe-table 4.24, and Semi Design 2.106, Tabulator 6.7, SlickGrid 6.1, Handsontable 15.3, jqGrid 4.15, AG Grid 37, TDesign 1.19 and RSuite 6.3. For each column at an edge, and some between, in five to eight places: how many cells it has, the third, whether there is none, the title of a cell, a press on the title, and whether the head stands over its rows after it. 13,800 answers on main and 4,500 with the mends, held against what the page itself holds.
- Grids of this chat's own, 24: a head moved by its scrolling, a transform, a margin and its place; words in elements, links and buttons; right to left, centred, a stuck column, in a card, far to the right of a wide page, in a frame.
- By hand: a hover, a right-click, a double-click and a scroll to a title at either edge.
- **The mends together,** with the type check: the unit tests of `src/snapshot`, `src/lexicon`, `src/steps` and `src/driver-browser` pass but for the two that ask for the count (and the one that reads `docs`, which the copy has not), and on Chrome, each alone, `headapart`, `wordsfirst`, `ordinarypages`, `severalthings`, `several`, `naming`, `cutname`, `ownwords`, `pageforms`, `building`, `members` and `otherlists` of `src/steps`; `ownlabel` has its third red, as on main. They are not on main.
