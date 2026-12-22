# Step 5q: the second pass of step 5f

Chat `pass-5q-1222`, 2026-12-22. This chat built none of what it checks. It proves the line of step 5f under "Second pass" in `docs/open-items.md` (covered and not found on ordinary pages), by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`. The passes of 5e and 5h are chat `pass-5j2-1222`'s, in step 5j.

The tree under test is main at `c9ca9e77`, on Linux with the installed Chrome (159), Node 22.24, two cores. All pages, the frames, the small pages and the guards were run again at `24e01fb6` (step 5m in it), and every finding stands; the past check in a frame was run there too. The put-backs were made at `c9ca9e77`, each alone in a scratch copy. "In a test" is the runner on a page, or `pb()` in a project made as `freshProject` makes one where files or the log are asked; "in a session" is the driver's side of the runner, and `npx playblocks step` for the main cases of findings 3, 4 and 5. Nothing ran on Windows.

What a person can click is asked of the page itself: every box round an element is scrolled as a person can scroll it, and `elementFromPoint` says at five points of it what a pointer meets.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards | hold; each of the five put-backs fails one of them |
| (2) every button a person sees is clicked, every covered one is refused | what lies over what is right on every page but a flip card (finding 6). Scrolling fails where a list or a frame is taller than the window or stands out of it (finding 3), and where a box scrolls from its other end (finding 4). A button whose middle is covered is seen and not clicked (finding 5) |
| (3) both readers | the same on 37 of 43 pages; a Bootstrap card with a stretched link is the one that matters (finding 7) |
| (4) `scroll to` a thing in a list in a frame | holds where the page needs no scrolling, fails where it does (finding 3). Windows waits |
| (5) 3,000 rows against `7f7df6c6` | holds |
| (6) a frame that goes to other sites and back | the pictures and files hold; buttons are found each time on a session, not in a test once the frame is on another site for the second time (finding 2) |

The line cannot be struck. The part 5f is named for, the drawing order, is sound. Findings 1 and 2 are in `src/watch`, in no step, and are told to the lead; 3 to 6 are told to the chat that builds 5p, which holds the files.

## Findings, most important first

### 1. A check of the past never looks in a frame, so "was not visible" passes

A button in a frame shows a red alert, "Declined", for half a second. Then, in a test:

| The line | It should | It does |
| --- | --- | --- |
| `in the last 5 seconds, ensure the "Declined" Text was not visible` | fail | **holds** |
| `in the last 5 seconds, ensure the "Declined" Text was visible` | hold | fails: `0 changes of that element seen` |

The same for a frame of the page's own site and one of another. The log of those very runs says `appeared: alert "Declined"`, with its picture.

The cause: the observer runs in every frame, but `#changes` in `src/watch/feed.ts` asks the top frame's alone (`#ask`). It is no fault of 5f's; the frames of point (6) showed it.

### 2. In a test, a frame that is on another site for the second time is not listened to

The way of a payment with a bank check: a frame shows another site, then a page of the shop's own site, then another site again.

| In that last page | In a test | On a session |
| --- | --- | --- |
| a button in sight, a field, a text that changes | right | right |
| a button further down in the frame | refused: `is still not visible after: scroll n4 dy=350, scroll n4 dy=350, …` | clicked |
| an alert that shows for half a second | not in the log, no picture of it | not tried |

It is so each time, whichever other site comes second, and not where the frame goes from one other site straight to another.

The cause: `IsolatedWorld` in `src/watch/world.ts` takes a frame of its own process once (`#tried`), and does not take it again when it comes back in a new one. Nothing there counts from then on. Chrome's counters still tell a change that is drawn; no counter tells a scroll, so the step reads the page it has kept. Commit `24c0667e` mended the same mistake in `src/driver-browser/session.ts`. With the frame taken again once its session is gone (four lines, in a scratch copy) every order of sites passes. `src/driver-browser/oopif.e2e.ts` cannot see it: it asks the driver, and nothing in it stands below the frame's edge.

### 3. A list or a frame that is not in the window is turned where the mouse does not reach it

`pass-5j2-1222` found the first half of this, and 5p takes it: the list is scrolled before the page. What this chat adds:

| The page | `click` and `scroll to` by name |
| --- | --- |
| a list in a list, or in a frame, in a page that scrolls, both to be scrolled | refused after four rounds; the page itself is moved instead |
| a list 1,600 pixels high, 500 below the top, its last row | refused |
| a frame 1,600 pixels high, its last button | refused |
| an inbox in a frame taller than the window, its last mail | refused |

- **Turning the order round is not enough.** `BrowserDriver.reveal` puts the mouse on the middle of the whole box. In a list or a frame taller than the window that point is often outside it, and the wheel is lost: with the order alone turned round, the last three rows of the table still fail. With the middle of what shows of the box as well, all pass.
- **The right way is in the program already.** `scroll to it` works on the lists and the frame in a test: `show` in `src/steps/pageadapter.ts` goes from the page inwards, over the middle of what shows. On a session the same line fails, where `show` does nothing. Two ways of scrolling to one thing should be one.
- **That part of `show` has no guard:** with the mouse never put over the list, every test of point (1) passes. A line with `scroll to it` for a thing in a list in a frame would hold it.

At `7f7df6c6` the lists fail too, and nothing below a frame's edge was found at all.

### 4. What scrolls from its other end is out of reach

A box whose first item is at its bottom or its right counts all it has scrolled away as hidden, and so does the page:

| The page | What is not found |
| --- | --- |
| a chat with its newest message at the bottom (`flex-direction: column-reverse`) | every older message out of sight |
| a page read from right to left (`dir="rtl"`), wider than the window | all beyond its left edge |
| a row of tiles in such a page, or with `row-reverse` | the tiles further left |
| a list with `writing-mode: vertical-rl` | the lines further left |

`click the "Msg 39" Button` says `is hidden (out of reach in n9): a person cannot see it to click it`; on a session, `nothing matches`. In such a box the browser counts the scroll from 0 downwards, so what is left goes from minus the rest to 0. `scrollDelta` and `#scrollers` in `src/snapshot/snapshot.ts` take it as 0 to the rest. The markup does not say which way a box goes; the reader has to tell it. The first three are so at `7f7df6c6` too.

### 5. A button whose middle is covered is seen, and the click waits until the time is up

The last button of a page, half under a chat button or a message in the corner that stays; no scrolling clears it. Two or three of its five points show, so `ensure the "Send" Button is visible` holds, as a person would say. `click the "Send" Button` presses the middle:

- In a test it fails at the time limit with Playwright's words, `locator.click: Timeout 2000ms exceeded`, and `something may be covering the element`, not what.
- On a session it takes 10 seconds whatever `--timeout` says: a press takes the driver's own time (`giveGesture` with `this.timeout` in `src/driver-browser/driver.ts`).

A person presses the part that shows. My recommendation: the snapshot knows which of the points met the element, so the press goes to one of them; and where there is none, the failure names the cover, as it does for a button wholly covered. It is so at `7f7df6c6` too.

### 6. A flip card shows its back

Two sides in one place, `backface-visibility: hidden`, the back turned away:

| The line | It should | It does |
| --- | --- | --- |
| `ensure the "Back" Button is not visible` | hold | fails: it is visible |
| `ensure the "Front" Button is visible` | hold | fails |
| `click the "Front" Button` | click it | fails: `is covered by n14 (div "Back A")` |

The reader in the page has both right, since the browser answers its hit tests. The outside reader does not read the style, and a turn on the card itself decides which side shows. It is the only layout tried where the drawing order said wrongly what covers a whole button.

### 7. The two readers differ on a card with a stretched link

Bootstrap's `stretched-link` lays a clear `::after` over the card. The outside reader says the card's title and text are visible, as a person would; the reader in the page (`base: 'walker'`) says they are covered. 18 elements on a page of nine cards. 5p splits what a person sees from what a pointer meets; the reader in the page needs the same split.

### 8. Small points

- **A shape cut by a style counts as whole:** a button cut away by `clip-path: circle(…)`, or standing in the corner that a round box cuts off, is visible, and a click on it waits until the time is up. Only a clip that leaves nothing is read. The reader in the page is right.
- **A frame made smaller by a style** (`transform: scale(.5)`, a preview) has its page placed at full size: a button in its upper part is found and clicked, one further down is out of reach.
- **A thing cut to a line at a list's edge** is visible to one reader and covered to the other: one element on two of the pages.

## Each point, as run

- **(1)** `paint.test.ts`, `snapshot.test.ts`, `outside.e2e.ts`, `oopif.e2e.ts` and `ordinarypages.e2e.ts` pass at both commits. The put-backs, and what fails:

| Put back | Fails |
| --- | --- |
| `compare` by the page's order alone | four tests of `paint.test.ts`, `outside.e2e.ts`, `ordinarypages.e2e.ts` |
| `TABLE_PART` not asked | `outside.e2e.ts` |
| `cutOf` says `hidden` for every frame | `snapshot.test.ts`, `ordinarypages.e2e.ts` |
| `#clearOf` gives nothing | `snapshot.test.ts` |
| `words()` not called | `outside.e2e.ts` |
| `outside` keeps a frame's first answer | `oopif.e2e.ts` |

  Ten more of this chat's own: a layer that only cuts off, a layer placed behind, `data-pb-against`, a link round a block, what is drawn after, the clips of what is placed, the bars of `#clearOf`, the middle of the window, the words a style draws, and the wheel over a list in `show`. Each but the last fails a guard (finding 3).
- **(2)** 43 pages with some 300 buttons and links, each clicked in a test and on a session, on a fresh page each time: a shop's list, Bootstrap 3, 4 and 5, Foundation, Bulma, AG Grid with pinned columns, Tabulator with a frozen one, DataTables, grids with a head, a foot and a first column that stay, cookie bars, chat buttons, headers that shrink or hide as the page scrolls, modals and dialogs with their sheets, drawers, carousels, popovers, shadow roots, app shells, frames in frames, rows that snap. No click landed on another element. Every one really covered, closed or faded is refused. All that fails is in findings 3 to 6. A button with only a label for screen readers is refused by that name, as the design says, and clicked by its sign (`the "×" Button`, `the Close Button`).
- **(2), by chance:** random pages of overlapping boxes with some 37 kinds of style, what the outside reader says against the page's own hit test. Turned and cut shapes left out, 5 and 9 in 1,000 elements differ (of 6,354 and 9,621). Of the cases cut down to their cause and read, some 30, most are empty boxes, or texts that run out of a box of a fixed height into the next one, and none is a layout a page would have on purpose.
- **(3)** The levels of every element of the same 43 pages. The six pages that differ: findings 6 and 7 (two pages), and the small points.
- **(4)** Eight pages with a list, a frame, or both, finding 3. After a scroll that works, the thing stands in the middle, or as near to it as the box goes.
- **(5)** Four pages of 3,000 rows (a table; one with a head and a first column that stay; floats with placed badges; 3,000 bars behind a panel), the two trees in turn, twice, the middle of seven reads each. In milliseconds, for the plain table: read 1,167 and 977 at `7f7df6c6`, 1,013 and 953 at `c9ca9e77`; written 372 and 350, 341 and 315; made a tree 525 and 545, 514 and 592. The others are as near, some a little faster and some a little slower.
- **(6)** In a test, a frame that is empty when first read, then shows six pages in turn, of other sites and of the page's own, one slow to answer and one that sends itself on: the field is filled and the button clicked each time. On a session, up to five in turn. What stands further down: finding 2. A secret typed in each of the six and shown by the page is painted over in every picture the test left (its 26 step pictures and 65 more), and stands in no file of the run, packed ones opened.
