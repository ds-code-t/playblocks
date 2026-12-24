# Step 5dz: the second pass

Chat `pass-5fn-1224`, 2026-12-24. This chat built none of what it checks. It proves the line of step 5dz (what stands in the middle of words, places counted from the end, and what a frame says) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `f5b747ae7`, on Linux with the installed Chrome 159, Node 22.24, two cores. The guards, findings 1 to 5 and 60 more random pages were run again at `6cbcca5f3` (steps 5gb, 5fw, 5gj and 6d-11 in it), findings 1 to 3 once more at `753fe94d1` (5er, 6d-10, 5gd, 5gs and 5gn too), and stand. "New" means that the tree before the step (`9f203ae23`) does not have it, "older" that it has it too, "left" that the step's own line or its calls ask for it and it is not so. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows; an app's window is a page grafted into a made-up one.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all ten files pass but for the 10th, 15th and 16th tests of `outside.e2e.ts`, which are step 5dh's, and each of the 33 put-backs the line names fails the file it names. Of 30 beside them, 22 go unnoticed; eight of those change what a line does (finding 9) |
| (2) random pages | 1,398 presses on 699 pages, in a test and on a session. **Before the step 167 went elsewhere; 137 of them are right now, 2 are refused, 28 are as they were, and none is worse.** The 28 are labels (3), things in columns (6), and what finding 8 and the small points name. Hover, the right button, a double click, loops and kept things go to the words too. **A drag does not (4)** |
| (2) places counted from the end | hold, in some 35 forms of a line. Beside them: **one at a place in `every` is asked of any of them (1)** |
| (3) nine component libraries | hold in Material UI, Ant Design, Mantine, Fluent, Vuetify, Bootstrap, Element Plus, Quasar and Shoelace: an item, a card, an alert, a table's row, a label with a link, a list in a dialog that scrolls. **Not a label with a button in it (3), in six of them** |
| (4) frames | hold: 524 lines on 58 pages with frames of the page's own site and of another, three deep, hidden, folded, loading, drawn anew, in a slot and in shadow roots; the same words in a stored page, in an app's window and of the past |
| (5) what a read costs | as before the step on long pages. **Two to three times as long where many things lie over each other in the window (7)** |

What the step built is right, and its line can be struck once the findings are placed.

**Findings 1 to 4 are urgent**: each passes wrongly. They were sent to the lead as they were found. None is new: 1, 2 and 4 are older, 3 is left. Mends of 1 to 4 and 7 were tried together, some 50 lines.

## Findings, most important first

### 1. Urgent, older: `the 1st Cell in every Row is "A"` holds where one of them is

A table whose rows begin with A, B and C, with a checkbox in each row, the first ticked:

| Line | Now | With the mend |
| --- | --- | --- |
| `ensure the 1st Cell in every Row is "A"` | **holds** | fails: 1 of 3 |
| `ensure the 1st Cell in every Row is not "A"` | **holds** | fails: 2 of 3 |
| `ensure the 1st Checkbox in every Row is checked` | **holds** | fails: 1 of 3 |
| `if the 1st Checkbox in every Row is checked, …` | **goes on** | does not |
| `ensure every 1st Checkbox in every Row is checked`, `in every Row, ensure the 1st Checkbox is checked` | fails | fails |

It is so with `of`, with `the last` and `the 2nd from last`, on a page and a session.

The cause: `check` in `src/lexicon/evaluate.ts` finds one in each row, rightly, and then takes the subject for one thing, since no how-many word stands in front of it. A check of one thing passes where any that was found is so.

Tried, some eight lines there: a thing with a place, whose place names `every`, is each of several. With `any Row` one is enough, as now. The tests of `src/lexicon` pass.

### 2. Urgent, older: a thing with no box of its own is nowhere, where its words stand in blocks

```html
<div role="table" style="display: grid">
  <div role="row" style="display: contents"><div role="cell">Kiwis</div> … </div>
```

| Line | Now |
| --- | --- |
| `ensure no Row contains "Kiwis"` | **holds**, with the row in sight |
| `ensure exactly 2 Rows are visible` | fails: 0 of 0 |
| `click the Row containing "Kiwis"`, `in the 2nd Row, click the "Drop" Button` | refused: `is hidden (no size)` |
| the same with an Item, a Card, a Section or an Alert: `ensure the Alert does not exist`, `ensure no Section exists` | **holds** |

A table laid out as a grid is written so. A thing with a height of 0, whose content hangs out of it, is the same.

Steps 5cx and 5dz say that a thing of no size is where its words are drawn. They look for the words right in it alone, and here the words stand in blocks (`placeOf` in `src/driver-browser/domsnap.ts`).

Tried, some 15 lines there: where no words are right in it, it stands where the blocks in it that show do. What is faded, hidden or cut away for screen readers does not count, or a label with nothing else in it would show (`drawnanew.e2e.ts`). All 34 lines tried by hand are right then.

### 3. Urgent, left: a press on a label presses the button in it

`click the Label containing "I accept"`, where `all of the terms` is a `<button>` that looks like a link, opens the terms, ticks nothing and passes. So it is in Bootstrap (`btn-link`), Material UI, Ant Design, Fluent, Vuetify and Element Plus. The step mended it for a link. A second field in a label (`Keep for [30] days`) is pressed the same way.

The cause: `isApart` in `domsnap.ts` takes every `button`, `input`, `select` and `textarea` in a label for the label's own field. The label has one: the one its `for` names, else the first in it.

Tried, some 12 lines: that one alone. Each is right then, in all six. The kept page (`fixtures/reader.reply.json`) has a label that wraps one field and points at another; its markup gains the mark of where that label is pressed.

### 4. Urgent, older: a drag takes hold of the button in the middle, and passes with nothing dragged

`drag the Item containing "Ada" to the Item containing "Cy"`, a list with an `Edit` button in the middle of each item:

| The list | In a test | On a session |
| --- | --- | --- |
| @hello-pangea/dnd (which carries react-beautiful-dnd on) | **passes, nothing moved** | **passes, nothing moved** |
| the same, no button in the middle | **passes, nothing moved** | moved |
| SortableJS with `filter: 'button'` | **passes, nothing moved** | **passes, nothing moved** |
| dnd-kit | moved | moved |

Two causes. A press goes to the words, and a drag to the middle, whatever stands there: many a list lets nobody drag by a button. And a test carries the thing in one move of the mouse, where a session takes 12: @hello-pangea/dnd needs more than one, and takes the drag by hand with eight.

Tried in `giveDrag` of `src/steps/pageadapter.ts`, some eight lines: the place a press has (`spotNow`, which step 5fq thinks of too), and eight moves on the way. All three lists move in a test then. The session's `drag` in `src/driver-browser/driver.ts` wants the place as well.

One thing to know: a hand on words selects them where the page lets it, and the next press on selected words drags the text. `them.e2e.ts` drags the rows of a made-up table that does so, and its second row stays behind then. With `user-select: none` in that table, as pages that drag by hand have it, the file passes.

### 5. What is higher than the window is pressed on the button in its middle (by the step's call, for Dan's look)

`click the Card containing "Red Shoes"`, a card of 750 pixels in a window of 600 with a tall `Buy` in it, presses `Buy` and passes. One of 550 is pressed on `Red Shoes`.

My recommendation: go by the words there too, since whoever writes the line does not know how high the window is. Without the condition (`box.h > dvh` in `onWords`) it is so, and the guards pass.

### 6. A thing broken over two columns is pressed on what stands in its first (left)

A Card, a Cell or a Text in a box with `columns: 2`, with its beginning in one column and its end in the other: a list, a map, a link or a frame in the middle of the first part is pressed. 5 of the 39 random pages with columns.

The cause: such a thing has no middle that anybody can tell (`partsOf` gives nothing), so `onWords` gives up. Tried, three lines: its words, where a press there lands on the thing. Half of them are right then; for the others DevTools tells the words of the second column at the wrong place.

### 7. A read takes two to three times as long where many things lie over each other (new)

The median in ms of three to seven reads, each after a change:

| Page | Before the step | Step 5dz (`1d27edbc9`) | With the mend |
| --- | --- | --- | --- |
| 50,000 elements in a table | 3870 | 3941 | |
| 50,000, a button beside the words of every item | 3974 | 3538 | |
| 50,000, words in a block beside a button | 2123 | 2122 | |
| 300 things with a button each, over each other in the window | 350 | 789 | 459 |
| 1,200 of them | 2346 | 8313 | 3360 |

A map with its markers or a board of notes comes near the fourth row. For a thing whose words are all covered, 81 places are looked at, and each look at where a press lands makes a set of all that stands in four cells of the grid (`top` in `hitTests`, `domsnap.ts`). Tried, some five lines: the one cell the pixel stands in, but where it stands in two.

(On `f5b747ae7` the first three took three to four times as long, by step 5ec's look for scrollbars. Step 5gj has mended that: 3953 for the first on `6cbcca5f3`.)

### 8. What takes a press and is not known to (left)

Each stands in the middle of words and is pressed for them:

- **a role with no listener of its own and no hand:** `menuitemcheckbox`, `menuitemradio`, `treeitem`, `slider`, `spinbutton`, `textbox`, `searchbox`, `listbox`. `CONTROL_ROLE` in `domsnap.ts` has the others;
- **a part of a thing that shows the hand itself:** in a card with `cursor: pointer`, `Undo it` shows no other hand than the card, so where the page's root listens for both (Svelte 5, jQuery) nothing tells them apart. The step's list of what is left has the case with no hand at all;
- **what hears `pointerdown` alone:** DevTools does not count that as a listener for the mouse;
- **words that hang out of their box:** a button too small for its words is not known to stand under the last of them.

### 9. What the guards miss

Each of these put-backs fails no file, and a line does otherwise with it:

- a place from the end where the page marks no rows (`linesFor` in `src/snapshot/query.ts`): `ensure no "Delete" Button in the 2nd from last Row containing "one" exists` holds with it there;
- in `domsnap.ts`: an `audio` with its keys as what takes a press; the hand in an Item whose words stand in a block (`holdsTaker`); what is higher than the window (`box.h > dvh`);
- what a `meter`, a `progress`, an `audio` and an `object` say for a browser that cannot show them (`INSTEAD`), and what an `object` shows in its stead when it has nothing to show (`saidInstead`);
- `content-visibility: hidden` on a table's row (`leavesOut`);
- a drawing's `symbol` (`HOLDS_NOTHING_SHOWN` in `src/snapshot/snapshot.ts`).

Each would be a line in a guard there is, and so would findings 1 to 4. The other 14 change nothing that was found; among them are the two places from the end in `src/steps/finder.ts`, which only an app's window asks.

## Small points

- **A nav item is pressed on its count:** `click the Item containing "Products"`, a link `Products` and a loose `3` beside it, presses the `3`, which does nothing. By the step's first call. The middle of such an item does nothing either wherever the link is short, so I would leave it: a line names the link.
- **Half a line at the window's top or left edge** cannot be pressed: the middle of its words is out of the window, and what shows of them is not looked at. The press times out.
- **Words right in the body of a frame that does not scroll** (`scrolling="no"`), below what it shows, are said by the page and by a Text. In a `p` they are not. Older; the page says them since the step, as it says what any frame does.
- **A film or a sound under words that have no height** (`line-height: 0`) is pressed for them: Chrome draws it over them. So is what stands in a box of a pixel or two whose words all hang out of it.
- **`near`:** `click the "Go" Button near the 2nd Item` presses the one in the first Item, since both are at no distance and the middles decide (`nearestFirst` in `src/snapshot/places.ts`). What stands in the thing itself should come first. Older.
- **A button in a frame of another site with a border of 12 pixels or more** is refused: Playwright leaves out the border, and cannot press there itself. Older.
- **A page in an `object` or an `embed`** is read by nobody, as the pass of 6c-12 found (step 5gn's).

## What was run

- **(1)** The four unit files and the six browser files. The line's 33 put-backs and 30 others, each alone, on a build of its own where a test needs one.
- **(2)** 699 pages at random, drawn from a seed: nine kinds of thing (a Text, an Item, a Label, an Alert, a Card, a Cell, a Heading, a Dialog, a Section), one to four of thirteen things that take a press in them (a button, a link, a frame of either site, a film, a sound, a map, a listener on the root and one of its own, a role, two fields, a button in a shadow root), words right in it or in blocks, in fifteen places (a box that scrolls, the window's four edges, no size of six kinds, columns, zoomed, scaled, turned, right to left, upright, in a frame, in a shadow root, in a flex box, under a bar that stays, higher than the window). The same pages on the tree before. 19 lines of other gestures. 44 lines of places from the end, 13 of a place in `every`.
- **(3)** Nine libraries, some 100 lines in a test and on a session; three libraries that drag.
- **(4)** 524 lines on 58 pages. A real run with frames of either site: 23 checks of the past each, with words that stood for 600 ms, a frame that went and one that went to another page.
- **(5)** Seven pages, on five trees.
- **The mends** of 1 to 4 and 7 together, on `f5b747ae7`: the type check; 518 of the random presses again, 20 more right and none worse; the unit tests of `src/snapshot`, `src/driver-browser`, `src/driver-windows`, `src/driver`, `src/lexicon`, `src/backbone` and `src/steps`, but for the kept page (3); and on Chrome the guards of the step with `drawnanew`, `drawnaway`, `drawnlist`, `ordinarypages`, `headapart`, `iconlooks`, `pageforms`, `drawnwords`, `inkless`, `several`, `severalthings`, `named`, `held`, `states`, `stateparity`, `relations`, `narrowed`, `otherplace`, `tickedcss`, `joiners`, `plainrows`, `lexicon`, `wordsground`, `blanksfield`, `fieldkinds`, `maskplaces`, `keptbeside`, `ownbars`, `nothingkept`, `oneanswer`, and `them` as finding 4 says. (The unit tests of `src/steps` and half of the browser files ran before the last condition of finding 2 was in.) `ownlabel` and `reloadlist` each fail their 3rd test with and without them (step 5dh). They are not on main.
