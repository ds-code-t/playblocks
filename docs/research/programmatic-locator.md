# The programmatic locator: words first, a short route per type (research for item 14)

Dan, voice, 2026-12-06 23:18 to 23:24: investigate a "programmatic locator", a simple query kind that finds the quoted words first and then works out the element step by step (on it, labelled by it, beside it, in its column), instead of XPath; account for fields, columns, column and row headers, grids; look at the viewport question and at counting what exists without reading everything; stress-test it realistically and bring metrics. Pickleball's XPaths are a concept source only (`docs/research/element-names-tables-pickleball.md`).

Item 14 is still open. Nothing here is held or locked.

## What was built (research code, not product code)

- `scripts/locate-experiments.mjs`: each building block timed alone on a plain big table, 1k / 10k / 50k rows (5k / 50k / 250k elements), Chrome and Firefox.
- `scripts/fixtures/proglocator/cases.html`: 33 messy cases with one known answer each (below).
- `scripts/proglocator.js`: the prototype, one plain function run in the page (an isolated world in a real build). No XPath.
- `scripts/proglocator-experiments.mjs`: scores the prototype against the plain Playwright locator a test writer would use for each case, then times both as 10,000 and 50,000 filler rows (40k and 200k elements) grow the page.

## The prototype's route

1. **Where to look:** the page, open shadow roots and same-origin frames. Found once and cached until the page changes (a change counter).
2. **The words first:** one walk over text nodes for the quoted words, plus names held in attributes (`aria-label`, `title`, `alt`, `placeholder`). When nothing matches because the words are split over inline pieces (`<span>Sub</span><span>scribe</span>`), the whole names of the type's elements are compared instead.
3. **From each hit to an element of the type,** first route that works:
   - **on it:** the hit is inside the element (a button's caption, an icon button's `aria-label`, an image's `alt`);
   - **linked:** a `label for`, a wrapping label, `aria-labelledby` from the hit's id;
   - **shared box:** climbing at most six boxes up, the first box holding exactly one element of the type;
   - **flat run:** when that box holds several, pair by order: if the run starts with words, each label takes the control after it; if it starts with a control, each label takes the control before it.
4. **Tables by boxes:** a cell is where its column header's vertical band meets its row label's horizontal band, inside the box both share. One rule for `<table>`, div rows, CSS grids, custom tags (`mat-cell`) and row headers (`th scope=row`). Of several headers with the same words, the one sharing the deepest box with the row, above it, is the column.
5. **Field:** a control named by the label (as for a text box), else a read-only value: the nearest text to the right of the label on its line, else just below it, inside the label's own small box. Words that head a column (two or more values lined up under them in a header row of plain words) are never a Field's label.
6. **Context in the step:** a group (`in the "Contact by phone" group`: the fieldset or group the words name) or a row (`in the "Bob" Row`: the row label's horizontal band).
7. **Human checks on what is left:** shown (`checkVisibility` with opacity and `visibility`), not behind an open modal dialog, and for the one answer, not covered (a hit test at its centre, after scrolling only that element into view).
8. **One answer or a reason:** ambiguous (with every match), covered by what, not drawn (a virtual grid: "the grid has 10,000 rows, 10 drawn"), or no match.

## Results: right answers (33 cases, same at every page size, both browsers)

| | Prototype | Plain Playwright locator |
| --- | --- | --- |
| Right | **33 / 33** | 17 / 33 |
| Where Playwright misses | | label above in div soup; flat runs, label first and control first (4 cases); a label with a colon; a transparent duplicate (2 matches); the same-origin frame through `frameLocator` (0, timing of the `srcdoc` frame); no locator at all for div-grid, div-row and `mat-cell` cells, key/value tables, read-only fields, `dt`/`dd`; covered and not-drawn give no reason |

The cases are mine and the prototype was fixed against them (three fixes: the column among same-named headers, column headers as Field labels, a Field's search box), so 33/33 is an upper bound. Not yet run: the Pega torture page (`scripts/fixtures/pega/`), right-to-left layouts, and PlayBlocks' own current engine (which already adds its own human checks to Playwright's).

## Results: cost

Whole suite, 33 steps, median of the per-step times in brackets:

| Elements on the page | Prototype, Chrome | Prototype, Firefox | Playwright, Chrome | Playwright, Firefox |
| --- | --- | --- | --- | --- |
| 164 | 39 ms (about 1 ms a step) | 61 ms | 157 ms | 491 ms |
| 40,000 | 700 ms | 615 ms | 8.3 s | 21 s |
| 200,000 | 2.5 s (54 ms a step, slowest 0.4 s) | 1.8 s | 131 s | 210 s |

The building blocks alone, plain table (Chrome / Firefox, milliseconds):

| | 5k elements | 50k | 250k |
| --- | --- | --- | --- |
| Words first (text walk) | 2 / 9 | 6 / 10 | 37 / 31 |
| Words first, DevTools `DOM.performSearch` (Chrome only) | 3 | 3 | 11 |
| Count every button | 1 / 2 | 2 / 3 | 10 / 8 |
| Count the shown ones | 2 / 2 | 7 / 5 | 32 / 17 |
| How many in view and how many below it | 2 / 2 | 15 / 11 | 66 / 44 |
| Hit test at the words (scrolling there first) | 1 / 3 | 8 / 7 | 32 / 42 |
| A cell by column header and row label | 2 / 5 | 12 / 13 | 60 / 67 |
| Playwright `getByRole` count, exact name | 23 / 126 | 298 / 1,195 | 1,591 / 5,569 |
| DevTools accessibility query by name and role | 48 | 417 | 2,303 |
| DevTools DOMSnapshot with boxes | 66 (1 MB) | 753 (10 MB) | 4,010 (50 MB) |

On the 200k-element case page the per-step floor was about 90 ms before caching: finding shadow roots 23 to 36 ms, the text walk 20 to 50, attribute names 7. Caching the roots by the change counter took the median to 54 ms.

## What the numbers say

1. **Finding by words never needs the whole page read into a snapshot.** The words-first walk is 1 to 2 ms on ordinary pages and 20 to 50 ms at a quarter of a million elements, in both browsers. Playwright's name matching and Chrome's accessibility query are 30 to 100 times slower there, and DOMSnapshot 100 times. The composite's expensive parts (boxes, styles, hit tests) are needed only for the few candidates left, not the page.
2. **The viewport question mostly goes away for finding.** Knowing how many elements of a type exist, how many are shown and how many lie below the viewport costs 10 to 66 ms at 250k elements, without scrolling. So a step knows at once whether to look further; reading outward under a time budget is only needed for the capture (G37's levels), not for finding. The exception is a virtual grid: what is not drawn is not in the page. `aria-rowcount` and the scroller's height say how many rows exist (and the recorded REST data, research E3, may hold them); finding a row that is not drawn means scrolling, which is its own design question.
3. **One box rule covers every table shape.** Column and row bands found `<table>`, div rows, CSS grids, Angular tags, row-header tables and key/value tables with the same code. Pitfalls met: the same header words in several tables (take the one sharing the deepest box with the row); custom tags with no CSS are inline and have no rows (real Angular Material always styles them); anything that scans a big area for "values below" gets slow (keep it to the label's own small box).
4. **Field is two things,** as in pickleball: a control named by its label, or a read-only value beside its label (right on the same line, else below: `div` pairs, `dt`/`dd`, key/value tables). Column headers are not Field labels.
5. **Human checks are cheap when they run on the final few:** `checkVisibility` drops hidden tab panels and transparent duplicates; the modal rule (D5 14) drops what is behind an open dialog; one hit test names the cover ("covered by cookie").
6. **Words split over pieces need the whole-name fallback,** which costs up to a few hundred ms on huge pages (every element of the type compared); it runs only when the walk finds nothing.

## A proposal for item 14 (for the talk, not decided)

- **A new operand kind in the query language,** next to CSS, XPath, JSONata, colour and pictures: the route above, written as named steps (words, on it, linked, shared box, flat run, column band, row band, value beside, shown, not covered). It is the default way an element type is defined; XPath and the rest stay for types that need them.
- **Each element type lists its routes,** in order, as data: a Button uses words → on it; a Text box words → linked → placeholder → shared box → flat run; a Cell column band × row band; a Field linked → shared box (one control) → value beside. A project's own type overrides the list or one route (the routing block Dan described: what the words in front mean, what "contains" means, what "starts with" means). This is item 18 (types as flows) in its first, small form.
- **The composite is used for what it is good at:** boxes, levels and hit tests for the few candidates, the capture at each step (batch 4) and failures. The finding itself works on the live page, in all three browsers. Chrome can swap the text walk for DevTools' `DOM.performSearch` (3 to 11 ms) once it is checked on shadow roots and frames.
- **Every answer says its route** in the run log ("t-first: flat run (label first), 1 up"), so a wrong pick is easy to see and to fix in the type.

## Questions for Dan

1. Does a trailing colon on a label ("City:") count as the same words in normal quotes? The prototype says yes.
2. With two equal matches and no context ("Yes" in two groups), fail as ambiguous and list both? The prototype does.
3. The flat-run pairing rule (label first: the control after; control first: the control before): a good default?
4. Row names: the prototype names a row by its label cell (the first cell, or a row header). That is item 13 (G31); "contains" can still mean any text in the row.
5. Virtual grids: report the row count and stop, or scroll to search within the step's time?

## Not covered yet

Closed shadow roots and cross-origin frames (DevTools or BiDi, per frame), canvas text, right-to-left forms (label right of its control), the Pega torture page, WebKit, and a comparison with PlayBlocks' current engine rather than plain Playwright.
