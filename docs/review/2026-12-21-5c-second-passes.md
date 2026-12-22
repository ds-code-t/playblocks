# Step 5c: the second passes of phase 4b, the desktop refs of 5c, phase 6b again, and steps 3d, 3r, 3t-1, 3v, 4a and 5b

Chat `pass-5c-1221`, 2026-12-21 and 22. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for these steps, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `2aac7bc0` (code of `d8d58b27`), and `09142a4a` for steps 3r and 3v, which landed meanwhile; on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 11 was run again on main at `e0e78e04` (steps 3x and 4b in it) and stands. Each put-back was made alone in a scratch copy, run, and taken out again. Pages and projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows; an app's window is a recorded one of this chat's own (`PLAYBLOCKS_UIA_FIXTURE`). Steps 3x and 4b joined this step while it ran and are not in it.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Phase 4b, the change feed | Clean |
| Phase 5c, desktop refs and pointers | Clean |
| Phase 6b, step 4, a page's finding from the frame | As written it holds. What it finds with is wrong on two ordinary pages (findings 1 and 2) |
| Phase 6b, step 4, the table's two rules agree on a page | Clean as written. They agree on a wrong answer for a radio (finding 10) |
| Phase 6b, step 4, the checks and the outcome verbs as doers | Clean |
| Phase 6b, step 3, one loop for both adapters | Clean as written. A colon after `in every …` does not loop (finding 9) |
| Phase 6b, step 2, the families moved | Clean |
| Phase 6b, step 1, the surface and the gestures | Clean |
| Step 3d, a failed run as an agent reaches it | Not clean. (2) holds. (1) fails for a clip and an older launch (finding 12), (3) for a small text (finding 11). A failed run's first sign may be words nobody saw (finding 6) |
| Step 3r, a loop's kept element, the place words, `act check`, a refused type | Not clean. (1), (3) and (4) hold. (2) fails on a live session and where the member stands in front (findings 4 and 7), (6) acts in the wrong browser (finding 13), (5) but for one file (finding 14) |
| Step 3t-1, lines that found or read the wrong thing | Clean |
| Step 3v, one writer for both readers | Not clean. The two readers differ over what covers what, and the outside one is wrong (finding 1). The rest holds |
| Step 4a, the moments of a run and the flip book | Not clean. (1), (4) and (5) hold; (2) and (3) fail at the failing step and for an element below the window (finding 8) |
| Step 4a, naming an element | Not clean. (1), (3) and (4) hold. (2) fails for any element that has the focus (finding 3) |
| Step 5b, the rest of what 2c found | Not clean in one thing: a secret typed on a live session (finding 5). The other seven parts hold |

Eight lines can be struck: phase 4b, the desktop refs, the last five of phase 6b, and step 3t-1. Findings 1 to 4 stop or falsify ordinary tests and come first. Finding 5 is step 5e's. None of the others is in a step of the plan.

## Findings, most important first

### 1. A button floated beside a heading, or in a cell over several rows, is called covered

It can be neither seen nor clicked. Nothing covers it:

| On the page | What a step says |
| --- | --- |
| `<button class="pull-right">New order</button><h2>Orders</h2>` (`float: right`, Bootstrap's own way) | `Button "New order" is not visible`; a click times out: `is covered by n11 (h2 "Orders")` |
| `<a>` floated left, a paragraph after it | the link `is covered by n12 (p "Some words")` |
| a first cell with `rowspan="5"` that holds a button, a text or a link | `is covered by n40 (tr "c")`, the button and the text alike |

A cell over two rows was found, one over three was not. A float with loose words after it in the same box is found, since what holds an element never covers it.

The cause: `topAt` in `src/driver-browser/domsnap.ts` settles two boxes of one paint order by their place in the document. A float is drawn over the blocks after it, and a `tr` with no colour of its own paints nothing and takes no pointer. The reader in the page asks the page, and says 5 points of 5 for each of them where the outside reader says 0. `src/driver-browser/outside.e2e.ts` holds the two to one markup, on pages that have neither. The build at `2aac7bc0` does the same.

### 2. What stands further down in a frame that scrolls is not there

An `iframe` 100 pixels high over a longer page, of the same site or another:

- `click the "Deep go" Button`: `is hidden (outside the clipping box n10): a person cannot see it to click it`.
- `ensure exactly 2 "Deep words" Texts exist` finds 0, and `ensure no "Deep go" Button exists` holds.

A box with `overflow: auto` and the page itself scroll as they should, in the same test. The frame's box is taken as one that cuts off, and its document's own scrolling is not asked. Apps that live in a frame (Pega, Salesforce) are made of such pages. The build at `2aac7bc0` does the same.

### 3. The recorder and Pick name what has the focus an Active Element

A click gives a button the focus, so this is what the recorder writes of a person who presses Save in the Billing form, Open in Bo's row, and Add on two cards:

```
click the "Save" Active Element
click the "Open" Active Element
click the "Add" Active Element
click the "Add" Active Element
```

None of them replays (`no Active Element is called "Save"`), and the last two say the same of two elements. `point` answers the same. In the flip book, the button the step before pressed becomes `enter "" into the "Open" Active Element`, which acts on another row once the focus has moved. A name that is alone on the page is right (`click the "Settings" Button`), so are `the "Save" Button in the "Billing" Form` and its like when the element has no focus: 43 of 47 picks, run as steps, acted on the element picked. Two of the other four are this; one is an empty title, said by its row, and one a message this chat's own steps had replaced by then.

The cause: `typesInOrder` in `src/steps/naming.ts` leaves out the types tagged `relative`, and not the one told by the focus of the moment. No shipped test picks or records an element that has the focus and shares its name.

### 4. On a live session, a line fails when its own click makes the page draw its list again

A table whose rows are all drawn anew 30 ms after a click, as a framework does:

| The line, on a session | Result |
| --- | --- |
| `for every Row … as "r", click the "Pick" Button in {{r}}`, five more loops, and two clicks in a row in a context, three times each | 20 of 21 fail, and 19 of 21 on the newest main: `E_STALE_REF: element n1376 is gone`, `no node "n588" in this snapshot` |
| `click the 1st "Pick" Button, then click the 2nd "Pick" Button` | `Timeout 10000ms exceeded`, whatever `--timeout` says |
| `click the 1st "Pick" Button, then enter "x" into the 1st Textbox` | the same |

In a test each of them works every time. The session's runner finds an element once and does not look again when it is gone. An agent that tries its line on a session, as the guide says, is told that a good line fails. Where only the clicked row is drawn anew, all lines work.

### 5. A secret typed on a live session stands in clear

Step 5e has it. After `step 'enter "{{secret:CARD}}" into the "Note" Textbox'` on a page that repeats what is typed and asks a server at each key:

- the reply's glance and `snap` print the value whole;
- `.playblocks/snapshots/<session>/frames` holds it, until the session stops;
- `.playblocks/bodies` holds each answer of the server that repeats it, the beginnings and the whole, and keeps them after the session and the host stop. Step 3w's push masks these.

`kept secret` and `$mask` the same. The watch's rows are clean, and so is every file of a test on this page, passing and failing, light and dense. The shipped test (`src/steps/livesession.e2e.ts`) looks at the page's log alone.

### 6. A failed run's first sign may be words nobody saw

The words of a kept page are taken from its markup, not from what shows (`textOfHtml` in `src/records/evidence.ts`). A page with a closed dialog that says "Internal Server Error" and "Page not found", and a check that fails for another reason:

- `runs summary` and `signals.first` give `server-error-page`, `page-not-found` and `something-went-wrong` as the first signs.
- `shots.find <run> --q "Remove all orders"` says the words of a dialog were on screen at step 2; it opened at step 8.
- `shots.at`, "the text a person saw there", lists them at every step, with every option of each closed dropdown and the words only a screen reader hears.

Most apps keep such texts in the page. The frame knows what shows.

### 7. A kept element is a place only behind a thing

With `r` a loop's member, or named with `as "r":`, `click the "Pick" Button in {{r}}`, `ensure the "Pick" Button in {{r}} is visible` and `click the 2nd Button in {{r}}` work. These read, pass `check`, and stop when they run:

| The line | It says |
| --- | --- |
| `in {{r}}, click the "Pick" Button`, and `{{r.live}}` | `in {{r}}: a value cannot be acted on` |
| `for every Button in {{r}} as "b", click {{b}}` (a loop in a loop) | `"in" does not compare values` |
| `ensure the Buttons count in {{r}} is 2`, `ensure the Cell containing "Bo" is in {{r}}` | `"in" does not compare values` |
| `ensure {{r}} is below the Row containing "Ada"`, `ensure the "Pick" Button of {{r}} is visible` | `"below"` and `"of" does not compare values` |
| `click the "Pick" Button near {{r}}` | looks for an Element called by all the words of the row |

Wherever the evaluator reads the line, the reference is a value to it. Either it is a place there too, or the grammar refuses the line (principle 24).

### 8. The flip book at the failing step, and for what stood below the window

- **The page of the step that failed is not shown for it.** Clicking the failed step, in the Page view, shows the page before the step before it: on this chat's run, without the dialog that was open. The page kept at the failure is taken a moment after the step's end and belongs to no step, so only opening the run "at the failure" shows it. `shots.at --step 9` goes the same way: the picture of the failure with the words of a page 2.3 s older. In a desktop app the page falls within the step, and is shown.
- **An element below the window has no number.** `click the "Remove all" Button`, 30 pixels below the window, stands nowhere on its page, and scrolling the drawn page to it does not bring the number. `elementsOf` in `src/views/page.ts` leaves out what is outside the window. The glance names it (`acted on n45 [16,750,83,21]`).
- **A press after a scroll stands in the wrong place.** The step scrolls, then presses; its press is drawn on the picture before the scroll, over whatever is there.

### 9. `in every Form:` with steps under it runs them once

`in every Form, click the "Save" Button` presses both, and so does `in every Form: click …` on one line. With the step nested under the colon, as the blocks write it, the body runs once, in all the forms together: `2 elements match Button "Save"`, and `ensure the "Fast" Radio is visible` in it holds though one form has none, where the one line fails. `for every Form:` runs it for each. No call says that they differ.

### 10. A chosen radio is not selected

`ensure the "Fast" Radio is not selected` holds for the radio that is chosen, `click the selected Radio` finds none, and `ensure no selected Radio is visible` holds; native or by its role. `checked` is right. The grammar lets `selected` be said of a Radio (it carries `selectable`), and the state's one rule reads `aria-selected` (`src/element-types/states.ts`).

### 11. The bell misses a small message, though it reads the page that holds it

A click whose answer comes 300 ms later, the next check fails, `runs window <run> --at failure`:

| The message | A picture row names it |
| --- | --- |
| 16 pixels, or `role="alert"`, in an empty element | 17 of 17 |
| 12 pixels, red, in an empty element between a button and a paragraph | 2 of 32 |
| in a line kept free for it, or in place of another text (step 3n, finding 5, in no step) | 0 of 54 |

In the second row the bell rings: what moved in its small picture is the paragraph pushed down. It reads the page, the new text is in it ten pixels above the box, and it looks for something new in the box alone (`appearedIn` in `src/steps/bell.ts`). The words are in the log's list of what changed, not in the window's rows.

### 12. A clip of the wrong attempt; a pointer to an older launch

Step 3n's finding 6 stands and is in no step. `clip.make r3e21` and `clip.make r3e21.1` make the same clip, of the retry that passed, and the first says it is of `r3e21` (`findRun` in `src/steps/clips.ts`). `runs summary --launch <older>` lists `FAIL r3e21`, and `runs summary --run r3e21` answers `PASSED`.

### 13. An element named in one browser is pressed in another

`click the 2nd "Pick" Button as "p":` in the browser "Two", then `switch to the 1st Browser` and `click {{p}}`: the button of the 1st browser is pressed, by `{{p}}` and `{{p.live}}` alike, and the run log says the description was used instead. An app's element is acted on where it was named, whatever is in focus (`src/steps/oneanswer.e2e.ts`). The call "on another page than its own it is looked for by its description" may mean this; with the element still there in its own browser, it is a click in the wrong place.

### 14. Small points

- **A type that is refused in the root profile's file** (`profiles/default/types.selectors.yaml`) stops a run, and `check` says all is well. In the project's own file and in `valuetypes.selectors.yaml` both stop. A file of the wrong shape (`valuetypes:` for `valueTypes:`) leaves the Workbench with no blocks for any test. Step 6c-1a rewrites how these are read.
- **`{{r.query}}` where a click removes the row** acts on the next row in the second pass and misses one, and passes. The call says that the 2nd pass finds the 2nd.
- **The second copy of Lit** is refused in a folder called `vendor` alone, and only byte for byte: a copy beside the dashboard's page scripts (`src/dashboard/site/`) passes `npm run check:pack`.
- **A second namer** is refused as `` `the ${q( ``; `` `click the ${q( `` passes.
- **An observer in the page's own world** that only observes passes `src/watch/feed.e2e.ts`, since no page can see it; one that reads an attribute fails it. `src/watch/feed.test.ts` refuses both by their text.
- **`src/steps/bigpage.e2e.ts` fails beside other work** (own time 1.96 s in a click of 1.3 s, the limit is one and a half times); alone it passes, three of three.
- **`close the "Confirm" Dialog`** on a dialog with no close button names the level `page` in a test, and says only "this surface cannot close a dialog its own way" on a session.
- **`expand` under an open dialog** fails with Playwright's own `locator.click: Timeout 400ms exceeded`, where a click names what covers it.
- **An inner ref in a message:** `in every Row, click the Checkbox` on a session says `nothing matches ref=n91 >> Checkbox`.
- **`point` on something inside a frame** waits until its time is up. The recorder hears a click there.
- **The two readers differ** also in the border colour of a frame that has none of its own (`238,238,238` and `0,0,0`) and in the box of a drawn shape in an icon (with and without its line).
- **A check over 200 cells** takes 1.3 s, of which 1.2 s is holding each of them, as "Bugs" says; the finding is 10 to 40 ms.

## Each line, as run

### Phase 4b, the change feed

- (1) Twelve put-backs, four in each of three folders, each refused; `Page.createIsolatedWorld` and `Runtime.addBinding` outside `watch` refused by `npm run check:boundaries`. (2) A page that wraps 37 calls of its own, keeps an observer and lists its names, symbols, marks and attributes sees nothing of checks, clicks and typing, `light`, `onFailure` and `dense`, nor of three `whenever` lines. (3) Two observers in the feed's world of each document (one for its open roots), none in Playwright's or the page's, counted with DevTools; the line says one. (4) `feed.e2e.ts`, four of four. (5) `itidentity`, `bigpage` (finding 14), `iframe`, `recording`, `frameworld`, and the demo's `S52` and `S57`. (6) None of the names.

### Phase 5c, desktop refs and pointers

- (1) Three of three, and the put-back in the driver fails the third. (2) Passes. (3) None; the one `n${n++}` left was the reader in the page, gone with 3v.

### Phase 6b, its six lines

- The searches: none of the names; the `case` words left in `src/steps/run.ts` and `ondriver.ts` are the core's own (`in`, `open`, `switch to`, closing a tab, answering a dialog). `defineDoer('dblclick', …)` is refused.
- By running: 57 lines on a session, 37 in a test and 40 on a recorded window: typing twice appends, the held key, `set` on a list, a box twice and a text; the ways to say a failure does not matter; `go back` and `forward`; `expand`, `collapse`, `minimize`, `maximize` and `close` on a window that does not answer say so; words that need a page or a test are refused by name. Twenty calls of `act`.
- A type's own way that is a flow, a named step or several lines runs and gives the element. The line says it gives the step's record; the call since says a way gives what its verb promises.
- Two fields with one `id` in two shadow roots are each found by their label. A page kept after an email typed wrong marks the field.
- The 29 e2e files pass, each run alone; `appdialog.e2e.ts` is skipped off Windows.

### Step 3d, a failed run as an agent reaches it

- (1) Two tests of one title: two records, each opened by its own pointer. Finding 12. (2) As written. (3) Finding 11. `failedrun.e2e.ts` passes five of five. `test_id.slice(0, 4)` put back is refused.

### Step 3r, a loop's kept element, the place words, `act check`, a refused type

- (1) All eight files pass. (2) Thirteen lines on a page that stays, draws one row anew, draws all anew, or removes the row: right in a test but for findings 7 and 14. (3) Seven place words over 30 pairs in a table with shared borders, a scrolled box and a frame, each asked five ways (a check, its denial, a description, a count, `every`): 210 of 210 give one answer. (4) A native box, a radio, a custom box and one ticked in part: the second `act check` presses nothing; one whose tick comes a second later is pressed twice, and ends ticked. (5) Finding 14; the Workbench opens the tests as blocks beside a refused type in each of three files. (6) Finding 13.

### Step 3t-1, lines that found or read the wrong thing

- (1) The four files and the demo's `S62`, `S63`, `S65`, `S66` and `S67` pass. (2) and (4) Sixty lines on three tables, a grid of `<div>`s and fields of this chat's own, in a test, and twenty on a session and in an app's window: titles that are links, sort or hold a filter, a second head row, `left of` to `below`, the `Default Context` after a scope, under a colon, in an app. (3) Finding 14.

### Step 3v, one writer for both readers

- (1) None of the names. (2) Six pages, each also scrolled and with its frame scrolled: finding 1 and the small point; else the same line for line, shadow roots in shadow roots, right-to-left text, a sticky header and a picture behind a text with them. (3) Under print the outside reader answers, `Printed only` shows and `Screen only` does not; `variants --try` was not run. (4) `One`, a line break, `two` is `One two`, found and saved. (5) By `src/steps/screen.e2e.ts`, which passes; no page of this chat's own. (6) `glance --run` in a fresh folder leaves no `.playblocks`. (7) A `<details>` whose content a script measured: its words are not visible, and a click names what to press first and opens nothing. (8) A table alone, a text alone and an empty page are each told, and the question it gives finds the row.

### Step 4a, the moments of a run and the flip book

- (1) None of the names; one `lit.js` in `src`, and the one in `scripts/vendor` is what it is made from. (2) A run of nine steps that types, chooses, clicks in a context, opens a dialog and fails, in the dashboard and in the Workbench: each step's page is the one it met and its element is numbered, but for finding 8; at the failure a click on each of 23 elements says what it is. The site built with `dashboard build` shows the picture and the log, and says where a page is drawn. (3) `shots.timeline`, `clip.make` and the glance agree with it; `shots.at`: findings 6 and 8. (4) A recorded window: a frame, a picture, and every element over it. (5) All five guards refuse; two with the gaps of finding 14.

### Step 4a, naming an element

- (1) As written. (2) Finding 3. The frame's elements, the field with no label, the cards and the rows are named rightly; the frame's edge is refused with what was tried. (3) The recorder, `point` and the flip book give the same words. (4) One context, two nested, one that finds nothing and one that finds two: dimmed, refused or said so.

### Step 5b, the rest of what step 2c found

- (1) One `.detach()`, the audit's; one `readStep`, one `startPass`, one function that says a value's truth (the binder has another of the same name, for its own use). (2) A saved text is typed, `verify` and `try` tell what they let pass under `noted`, a reference with no value too; `go back` takes 60 ms and is refused on the first page. Finding 5. (3) A box ticked partly by script, plain, in a closed root, in a frame and in a window: neither checked nor unchecked, and `set` leaves it as said. (4) The options and the values with `or` and `and`, in a test and in a window. (5) Ten of ten. (6) It fails with the put-back. (7) Refused at the save check, and a type tagged `usable` is taken. (8) The page counts nothing.

The 50 e2e files the lines name ran each alone on the built package, and passed but for `bigpage.e2e.ts` once.
