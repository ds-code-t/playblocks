# Step 5cx: the second pass

Chat `pass-5ds-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cx (a press on the words right in a place, and words out of sight) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `d94c92b8` (its `src` is step 5ct's, `438ecc96`), on Linux with Chrome 159, Node 22.24, two cores. The guards were run again at `edaebbdf`, the main case of findings 1 to 6 at `d0644bf2` (steps 5cg, 5cz, 5cq and the first parts of 6a.8 and 6c-10 in it); all stand. "Older" means that the tree before the step (`7201514d^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The pages are this chat's own. Nothing ran on Windows; of apps, only the recorded windows of `windows.test.ts`.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all six files pass, on both trees, and each of the 16 put-backs the line names fails the file it names. Of 24 beside them, 11 go unnoticed; five of those change what a line does (finding 8) |
| (2) random pages | some 9,100 lines on 190 pages, in a test and on a session. What is said to show is right but for **what hangs off a box that scrolls (1)** and a style that does nothing where it stands (7). Of some 2,500 presses on words, 45 land elsewhere or are refused: things of no size (2), what hangs off the page (1), columns and the small points. On 30 of these pages the tree before the step differs in 146 of 1,304 lines, this one in none |
| (3) Bootstrap, MUI, Vuetify, Ant Design | hold: a dialog, a menu, a tab, an accordion, a drawer and a fold say nothing before they are opened, their words while they are, and nothing once shut again; a Card and a Cell with a button in the middle are pressed on their words. **Not a label with a link in it (4), in any of the four, nor an Item whose words stand in a block of their own (9)** |
| (4) the spacing | holds: 2,886 texts on 150 random pages are the ones before the step less the words nobody sees, word for word and gap for gap; so are 29 made by hand (prices, lines that wrap, frames, shadow roots, right to left) |
| (5) what a read costs | a plain page: the same within the spread. One with a button or with unseen words in each row: 0.3 to 0.5 s more, of 3 s (the table at the end) |

What the step built is right, and its line can be struck once the findings are placed.

**Findings 1 to 6 are urgent**: each passes wrongly. They were sent to the lead as they were found; 3, 4 and 5 are step 5dz. Findings 1 and 2 are new with the step, 3 to 6 are older.

Mends of all but 6 were tried together in a scratch copy, some 45 lines; each case is right then, but for what is said at each. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent, new: words in sight are said to be nowhere, where what they stand in counts as hidden by mistake

The step leaves the words of what is hidden out of everything. Two things that show count as hidden, and since the step a check that their words are not there holds:

| The page | `ensure no Text contains "…"` | `ensure the Page does not contain "…"` |
| --- | --- | --- |
| A box that scrolls (`overflow-y: auto`), in it a Bootstrap `row` (`margin: 0 -12px`), below the box's edge | **holds**; before the step it failed | **holds**; before the step it failed |
| A box of 300 pixels that is scrolled on, in it an `iframe` of 2,000, whose middle is below the box and still in the window; the words are in sight | **holds**; before the step it failed | holds, before the step too (6) |

- **What hangs off the side** by a few pixels. The way to a thing asks for a scroll that brings all of it in on both axes (`scrollDelta` in `src/snapshot/snapshot.ts`), and nothing scrolls to the left of its start, so it is `out of reach`. On the page itself, below the window, such a thing is not hidden but not visible either: `ensure the "Box" Section is not visible` holds, and a press on it asks for a larger window (older). Tried, one line: on an axis where it is in the clip already it needs no scroll.
- **A long frame in a box.** The five places a hit test looks at are out of the box, and what stands there is taken for what covers the frame (`hide('covered')` in `#level`), and a hidden frame hides all it holds. Older: `ensure no "Pay again" Button exists` holds there, and the Button cannot be pressed. Tried, ten lines: where the middle of a thing is out of a box it scrolls in, what stands there says nothing.

Each line is right with the two, but for what 6 says. 40 other ways in which words may look hidden and are not (drawings that are scaled, white words on a picture, a chat drawn from its end, a veil) hold; one more is a small point.

### 2. Urgent, new: a thing of no size is pressed on the button in the middle of its words

```html
<div role="alert" style="display: contents">Order kept<br><button>Delete</button><br>until noon</div>
```

| Line | Presses |
| --- | --- |
| `click the Text containing "Order kept"`, `click the Alert` | **Delete**, and passes |
| `click the 1st Item`, an Item with `display: contents`: `Apples [Remove] fresh` | **Remove**, and passes |
| `click the Text containing "Kept"`, a line of no height or a box of no width: `Kept <a>see the order</a> now` | **the link**, and passes |

So in a test and on a session. Before the step each of these was refused, since a thing of no size counted as hidden.

Two causes. A pointer never lands on such a thing itself, only on what it stands in, so `itself` in `onWords` (`src/driver-browser/domsnap.ts`) says no of every place, its own words too, and no mark is written. And `#faces` in `src/snapshot/snapshot.ts` presses the middle of the words whatever the mark says. Tried: the nearest thing round it that has a size takes the pointer for it, on its words alone, and `#faces` goes by the mark where there is one. Each presses the words then.

### 3. Urgent, older: `the 2nd from last Row` is never found, so a check that it is not there holds (step 5dz)

A table with the rows A, B and C:

| Line | Now |
| --- | --- |
| `ensure the 2nd from last Row does not exist` | **holds** |
| `ensure no 2nd from last Row contains "B"` | **holds** |
| `if the 2nd from last Row contains "B"`, with an else | **takes the else** |
| `click the 2nd from last Row`, `ensure Row #2 from last contains "B"` | nothing is found |

It is so for every type, with `in` and `of`; the guide teaches the form. `the last Row`, `the 2nd to last Rows` and `the 2nd to 3rd from last Rows` are right.

The cause: a place counted from the end is a negative number, and three places know `-1` alone: `matchDescription` and the groups in `src/snapshot/query.ts`, and `picked` in `src/steps/finder.ts`. Tried: each counts any number from the end, a line each. Every line is right then. The tests ask how the line is read, and none asks a page.

### 4. Urgent, older: a press on a label presses the link in it (step 5dz)

`click the "I agree to the terms" Label`, where `the terms` is a link, opens the terms, ticks nothing and passes. So it is in Bootstrap (`form-check-label`), MUI (`FormControlLabel`), Ant Design (`Checkbox`) and Vuetify (`v-checkbox`). A label that is a plain part of a line is right, since the browser presses the first piece of it, the box to tick.

The cause: `isApart` in `domsnap.ts` leaves out a control that is the label's own, and `labelsOf` counts every label round a thing, so a link in a label is the label's own field. Tried: only what a label can be the label of (`input`, `select`, `textarea`, `button`) is its own. The label's words are pressed then, in all four.

### 5. Urgent, older: what takes a press and is not known to (step 5dz)

Each stands in the middle of words, and `click the Text containing …` presses it and passes:

| In the middle | Pressed |
| --- | --- |
| an `iframe` (`Pay by card`, and a frame with its button) | the button in the frame |
| a `video` or an `audio` with `controls` | the film's own keys |
| a picture with a map (`usemap`) | the place on the map |
| `Saved <span>Undo it</span>`, whose click is heard at the page's root: Svelte 5 (`onclick`), jQuery (`$(document).on('click', '.undo', …)`) | **Undo** |
| in a link or a `role="button"` whose words stand in a block, a button of its own (`Shoes [Keep]`) | the button |

React puts a listener on the element itself, which DevTools tells, and holds.

Tried: the first three are things of their own in `isApart`; so is what shows the hand (`cursor: pointer`) where the thing round it does not, which is all that tells a listener at the root (one more style in the read); and `onWords` gives up for want of words only once it knows whether a control holds them all. Each is right then. A listener at the root on a thing with no hand stays unknown.

### 6. Urgent, older: the Page leaves out what a frame in it says

`<p>Shop</p>` and an `iframe` that shows `Payment refused`: `ensure the Page does not contain "Payment refused"` **holds**, and so it is with a Section or a Main round a frame. With no other words on the page it fails, rightly, and a Text in the frame is found either way.

The cause: the text as drawn is gathered from the runs of the element's own document (`runsIn` in `domsnap.ts`), and only where there are none does the markup's text stand in, which holds the frame's. No mend was tried.

### 7. Words in a `span` with `content-visibility: hidden` are said to be out of sight (new, rare)

The style does nothing on a part of a line, so the words show, and `ensure no Text contains …` holds over them. The mark that the step writes (`cvHidden` in `domsnap.ts`) asks the style alone. Tried: not for `inline` and `contents`. A Text says the words then; the Page still leaves them out, for a cause that was not looked for.

### 8. What the guards miss

These put-backs fail no file, and a line does otherwise with each:

- the place of a press is told from the corner of the box and not from inside its border (`clientR` beside `data-pb-spot`): with a border of 25 pixels the button is pressed;
- of a page with a frame of another site, only the first document's words are told without those nobody sees (`less` in `src/driver-browser/driver.ts`): a Text in the frame contains `for a reader`;
- a thing may be pressed on words in no colour (`inked` in `linesOf`);
- `the Items of the "Fruit" List` and `Item #3 of the "Fruit" List`, with `t.plural` or `t.pick` left out at the end of `thingOf` in `src/steps/bind.ts` (two).

Each would be a line in a guard there is, and so would findings 1 to 7. Six more change nothing that was found: only the longest of the words tried, words looked for in columns, the middle of what is out of the window, `t.count` in `thingOf`, and in `drawnText` and `held.less` the empty text and the runs forgotten. A label told by its name in `isApart` goes unnoticed, as the line says.

### 9. Small points

- **A call to go over: an Item whose words stand in a block of their own is pressed in its middle.** The step's call has it so ("one with no words right in it is pressed in its middle, as any thing is"), but an Item of MUI (`ListItemText`) is made so: `click the Item containing "Pears"` presses a button that covers its middle. My recommendation: where the middle is on a control and no words are right in the thing, the longest words in it that are in no control.
- **A press that falls within half a pixel of the button's edge lands on the button** (left by the step). The mouse goes to a whole pixel: the middle of a line of 21 pixels over a button of 20 is at 28.5, and the button begins at 29. Tried: the middle is taken where half a pixel up, down and beside it is the thing's too. The reader in the page then writes a mark where DevTools' does not (`outside.e2e.ts`, its 6th test), so it needs another way.
- **Words of a place with `display: contents` are taken for those of what it stands in** (new): a press on the words of a box may land on those of an Alert with no box of its own in it. What takes a click is not pressed so.
- **Words that only a style draws are not looked for:** `click the "3 new" Text`, drawn by `::before` over a button, presses the button (older).
- **A thing whose borders come to more than 60 pixels** is taken for one in columns (`readParts`), and pressed in its middle. In real columns a Text in the second one cannot be pressed: the press times out (older).
- **What a browser shows only where it cannot do a thing** (in a `video`, a `canvas`, an `object`, a `progress`) is a Text that says it, though the Page does not: `ensure no Text contains "does not support"` fails (older).
- **Words cut off by `-webkit-line-clamp`** are in a Text and not in the Page; those cut off by `text-overflow: ellipsis` are in both (older).
- **Words that go through a slot into a host of no height** are said to be nowhere, though they show: a thing of no size is looked for by the words right in it, and those stand in the slot (older).
- **Words right in a thing with `content-visibility: auto`, no size said, below the window,** are not there, as it has no height till it is scrolled to (older). In what stands inside such a thing, they are.
- **Told as seen, and older:** a box of one pixel for a reader with no `clip`, `clip-path: polygon(0 0, 0 0, 0 0)`, a mask that shows nothing, a `text` in the `defs` of a drawing.

## What a read costs

A page of 50,000 elements in a table, changed before each read; the median in ms of seven reads, in two to four runs of each tree by turns. The spread within a run is up to 300 ms each way.

| Page | Before the step | Now | With the mends of 3, 4, 5 and 7 |
| --- | --- | --- | --- |
| three cells a row, a link in one | 2979, 2936 | 3199, 2893 | 2815, 2799 |
| words for a reader in two cells of each row | 3076, 2945 | 3639, 3454 | 3563, 3552 |
| a button beside words in each row | 2798, 2616, 2866, 2895 | 3181, 3218, 2767, 3251 | 3324, 3097 |

The step's own measure was some 40 ms, on a page with neither. The second row's is the text told once more without what nobody sees, the third's mostly the look for where each cell is pressed (2730 and 2830 without it).

## What passes with the mends

With all of them: every unit test of `src/snapshot`, `src/driver-browser` and `src/driver-windows`, and on Chrome `pressedwords`, `ownwords`, `groups`, `headapart`, `drawnlist`, `ordinarypages` and `oopif`. With those of 3, 4, 5 and 7 also the unit tests of `src/steps`, `src/lexicon`, `src/backbone` and `src/driver`, and `ownlabel`, `pageforms`, `drawnwords`, `inkless`, `several`, `severalthings`, `them`, `named`, `held`, `states`, `stateparity`, `relations`, `narrowed`, `otherplace`, `pagetypes`, `tickedcss`, `joiners` and `iconlooks`. The kept page (`fixtures/reader.reply.json`) is made again for the new style; its markup is the same. `outside.e2e.ts` fails its tests 15 and 16 with and without them (step 5dh), and its 6th for the half pixel alone.
