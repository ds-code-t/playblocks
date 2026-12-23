# Step 5cb: the second pass

Chat `pass-5cs-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cb (a Text nobody sees yet, and the words right in a place) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `492fb5d9`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1 and 2 were run again at `cacf4e67` (step 6a.7 in it) and stand. "New" means that step 5cb brought it, "older" that the commit in front of it does the same; that commit was run beside it for each finding. Each put-back and each mend was made in a scratch copy. The pages are this chat's own. Nothing ran on Windows: the app is a made-up read of a window, given to the runner.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the eleven put-backs | hold: each fails a guard. Of fourteen more of this chat's own, seven are noticed by none (finding 3) |
| (2) random pages against the browser's own `checkVisibility` | hold: 5,274 answers on 69 pages, in a test and on a session, and 594 of the past on 33 pages. What differs is **words in a part with `display: none` or `visibility: hidden` that stand alone in a place (finding 2)**, and two faults of the model, each read |
| (3) Bootstrap 5.3, MUI 9.6, Vuetify 4.4, shut, open and shut again | MUI holds (404 answers). **Not clean: a Bootstrap alert with a hidden message in it, and Vuetify's shut dialog (finding 2)** |
| (4) a desktop app | the words right in a dialog, a cell, a group and an entry of a list are a Text in it. **Not clean: a shut menu, a shut tree and a shut drop-down say their items (finding 2)** |
| (5) 30,000 elements | holds: `no Text contains` takes what it took before; a stored page takes 0.28 to 0.42 s to read, a tenth more |

The line can be struck once findings 1 and 2 have a step. **Finding 1 comes first: it is new, and a line presses another button than it names and passes.** Mends of 1 and 2 were tried together, some 15 lines, and work.

## Findings, most important first

### 1. A press on the words right in a place presses the button in its middle (new)

```html
Welcome to the shop
<main style="display: grid; place-items: center; height: 560px"><form><button>Pay now</button></form></main>
```

| Line | Before the step | Now | With the mend |
| --- | --- | --- | --- |
| `click the Text containing "Welcome to the shop"` | refused | **presses "Pay now", and passes** | presses the words |
| `in the Alert, click the Text containing "Card declined"`, with a wide `Retry payment` button beside the words | refused | **presses "Retry payment"** | the words |
| `in the 1st Cell, click the Text containing "Order 12"`, with `Cancel this order` beside it | refused | **presses "Cancel this order"** | the words |
| `in the "Note" Dialog, click the Text containing "Order kept"`, with `Delete all` in the middle | refused | **presses "Delete all"** | the words |

It is the same in a test and on a session, with a double click, and with the place said at the end (`… in the "Note" Dialog`). With no place said, a Text that is a dialog, an alert or an item was pressed so before the step too.

The cause: the Text is the element that says the words, which is now the place itself, and a press goes to the middle of the element. What stands there is in it, so nothing counts as in the way.

Tried: where a control the element holds stands at its middle, the spot of the press is the middle of a piece of its own words (`hitTest` in `src/driver-browser/domsnap.ts`, some 14 lines). Then all of these are right. It is written for every element with words of its own, so `click the 1st Item in the "Fruit" List` goes to the item's words as well, and not to the `Remove` button in its middle: that is a call to make. A `label` is to be left out, since a press on its words does the same (`src/driver-browser/domsnap.test.ts` and its kept page say so). An app was not looked at.

### 2. Words nobody sees are said by what is round them (older)

A check of words is to leave out what nobody can read. The step's rule (a Text that something has to be opened for says nothing yet) holds for the element that is shut, and not for what stands round it, in these cases:

| The page | `ensure any Text contains …` | `ensure the Page contains …` |
| --- | --- | --- |
| **A Vuetify dialog that is shut** (`eager`), before it is opened and after it is closed | **holds** | fails, rightly |
| An Alert or an Item that shows, with its only words in a `display: none` or `visibility: hidden` part (Bootstrap's `d-none`) | **holds** | fails, rightly |
| A part folded by a style (`max-height: 0; overflow: hidden`, its button with `aria-expanded="false"`) in a Section | **holds** | **holds** |
| Words for a screen reader alone in an Item (`visually-hidden`) | **holds** | **holds** |
| Words cut off by a box of a set height | **holds** | **holds** |
| A `display: none` part or a shut `details` in a frame of the page | **holds** | **holds** |
| In an app, the items of a shut menu, a shut tree and a shut drop-down | **holds** | **holds** |

`ensure the Text containing … is not visible` holds beside each of them. `ensure no Text contains …` fails in each, and `ensure the Alert contains "Card declined"` holds with nothing to read in it. So a test that shuts a dialog and checks that its words went fails on Vuetify, and a check that an error message shows passes while the message is hidden (`wait for the Text containing …` waits, rightly). A page that was stored leaves such words out, so a check of the past and one of now can differ on one page.

The cause: where nothing is drawn in an element, `textNow` in `src/snapshot/snapshot.ts` takes the words of its markup (a frame's always, since `runsIn` in `src/driver-browser/domsnap.ts` stays in its own document); what a clip cuts away counts as drawn; and `#textsShown`, which leaves out what does not show, runs for a stored page alone.

Tried: `#textsShown` runs for every page and every app, which is one condition less in `#build`. Then all of the table is right, the Vuetify page and 1,032 random answers are clean, and the check takes the same time on 30,000 elements. A Button keeps the words for a screen reader in its name (`Cart (3 items)`), as the call on such names has it. The lines of an element that holds a part out of sight are then joined by spaces, where the read gives line breaks; no test below notices.

### 3. What the guards do not notice

Seven of this chat's put-backs, five with a line that then goes wrong:

| Put back | The line or page |
| --- | --- |
| `nodes` in `src/lexicon/evaluate.ts` hands no `now` on for a number inside `every` | `ensure no 1st Text in every Section contains "denied"`, with the word in a shut `details` |
| `holding` in `src/snapshot/query.ts` starts at the parent for a Text too | `ensure exactly 1 Element contains the "Card declined" Text`, on an Alert that says it itself |
| `readings` in `src/snapshot/shown.ts` leaves in what has no colour | `ensure no Text contains "Faint"`, on `<p style="color: transparent">Faint <b style="color: black">dark</b></p>` |
| `#textsShown` asks neither `shut` nor `inkless` | a stored `<details><summary>More</summary>Loose</details>` says `More Loose` |
| `#textsShown` takes a `select` as any other | a stored list with one option hidden says nothing |

No line was found that shows the other two: `now` handed on for a place in another tab (`given.elsewhere`), and `closed` in `readings`.

### 4. Small points

- **`content-visibility: hidden` on the element that says the words itself** (`<div style="content-visibility: hidden; height: 20px">Content hidden</div>`): `any Text contains "Content hidden"` holds, and nobody reads it. With words in a part of it they are left out.
- **In a part that is shut, words that stay hidden once it is open are words of it:** in a shut tab with `Refund <i style="display: none">not</i> denied`, `the Text containing "Refund not denied" exists` holds and `"Refund denied"` finds nothing.
- **`the 2nd Item of the "L" List` is what holds the list, not the item:** `of` makes an Item the one round the thing named, and the number is dropped, so `click the 2nd Item of the "L" List` presses the 1st item (the middle of the box round the list) and passes, where `in the "L" List` is right (older; `describeThing` in `src/steps/bind.ts`). A line that says a number, or names a List, could be refused with `in` as the hint.
- **Vuetify's shut dialog is a box over the whole window that shows nothing,** and `ensure no Dialog is visible` fails on it, as Playwright's own check does (older).

## What was run

- (1) The four unit files (38 tests) and `src/steps/ownwords.e2e.ts` (4), on main and with each of the 25 put-backs alone. The copy's build is the same, byte for byte, as `npm run build` gives.
- (2) Pages made at random: a Section, a Dialog, an Alert, a Group, a fieldset, a List and a Table nested to five deep, with words right in them, in paragraphs, links and bold, in two tabs, in `details` shut and open, in a menu under the mouse, behind a button with `aria-expanded`, clear, hidden, and hidden with a part that shows. Words were cut at random out of all that is in the page and out of what shows, one to three at a time. The model reads each text in the page by script: its parent's `checkVisibility` and the boxes of its letters. Asked: `no Text contains`, `exactly N Texts contain`, on the page and in each place that shows; `the … contains a Text containing`; what a place says; and one in five the wrong way round, which has to fail. It does not know what a clip cuts away: those pages were asked one by one. In the past: the same pages, smaller, after a press that writes every word anew, with no place over 190 letters, since step 5bv has the cut at 200.
- (3) On each library a menu, tabs, an accordion, a dialog, an alert with a link in it, a list with badges, a table, a snackbar or a toast and a tooltip, and on Bootstrap a carousel and an offcanvas: shut, opened by lines, and shut again, beside the same model (1,104 answers). MUI's and Vuetify's own drawing of capitals was switched off, since a line writes what is drawn.
- (4) A window with a menu, a list whose entries have a text in them and do not, a table, a tree, tabs, a drop-down, a group and a dialog, 28 lines.
- (5) 6,000 rows of five elements, and 1,500 pieces 20 deep: the first look 2.0 to 3.2 s, a look at the same page 0.5 s in a test and 2.4 to 3.5 s on a session, as before the step. `any Text contains the "late" Text`, with 6,000 of them, takes 9 to 10 s; before the step it took 87 s and failed.
- Beyond the line: places in a frame, a web component with a slot, a Link, a Heading and another tab, thirteen other ways to hide words, and where a press lands.
- The two mends together: 376 unit tests of the snapshot, the lexicon, the drivers and the watch (one differs, the label of finding 1), and on Chrome `ownwords`, `runover`, `drawnwords`, `stateparity`, `ordinarypages`, `drawnanew`, `members`, `otherlists`, `fieldkinds`, `past`, `named`, `held`, `smallmessage` and `pagetypes` of `src/steps` (43 tests) pass.
