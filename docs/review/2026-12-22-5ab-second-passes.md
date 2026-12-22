# Step 5ab: the second passes of steps 5g with 5n, 5l and 5m

Chat `pass-5ab-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5g and 5n (lines that found, named or acted wrongly), 5l (secrets left in the files) and 5m (the rest of what pass 5c found) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `b61a412e`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1 to 6 was run again on main at `216db68f` (steps 5r to 5z, 5aa and 5ad in it) and stands. "Before step 5g" is `1265989f^` and "before step 5l" is `70565bdb^`, run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, but for the 25 real ones of point (4) of 5m, which are in no repository of ours; the app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5g, 5n** (1) the guards | hold |
| (2) a list drawn again after each press | holds where the list stays in order and its words stay. **Where a press changes the row or its place, a place in front of the line goes to another row** (finding 1); on a session so do a name and `it` (finding 3); a press in a kept row can meet the moment of drawing (finding 6) |
| (3) a kept element in every place, in a loop, on another page, in an app | 77 lines: right each time, and one answer. What it says is another matter (finding 5) |
| (4) a page with a Main Area; each name Pick gives pressed | holds: 456 controls on 25 pages made at random, each pressed by its name, none wrong |
| (5) a whenever line for a signal of each kind | holds for a text, a log line, a picture of one's own, a blank screen and PlayBlocks' own cost. The two pictures that are shipped see no real icon (finding 7) |
| (6) 1,000 cells in a second or two | holds in a test (0.4 to 0.9 s). **On a live session `is visible` takes 91 s** (finding 4) |
| **5l** (1) the guards and the seven put-backs | five fail the guard each time. Without `tellGiven` it fails 5 times of 7. With `#maskParts` asking for words alone it passes (small points) |
| (2) real input masks | holds: eight masks of three libraries, in the page and in a frame of another site, passing and failing, at three densities, and in the fields of Material UI and Ant Design: no form of a secret in 4,787 files, nor in the 60 pictures looked at |
| (3) each way a step reads such a field | holds: 25 ways, three fields; the test has the value, no file has it |
| (4) ten secrets of three to six digits | holds: every picture, page and attachment of the run opens, in the dashboard and the flip book too |
| (5) a secret beside every sign, in the reports; a session's secrets | the session's hold. **The reports do not: an ordinary failed check of Playwright's writes it in clear** (finding 2) |
| (6) a page of 3,000 rows | holds, nearly: typing takes 2.8 s where it took 2.5 once a secret was typed, and the same where none was |
| **5m** (1) the guards and the four put-backs | hold |
| (2) five component libraries | 150 of 160 lines. Ant Design's slider is step 5p's doing and is step 5ah; Material UI's switch is a Checkbox (small points) |
| (3) under `verify`, two and three deep | holds: 1,143 nestings of twelve words and seven steps, none wrong |
| (4) the names `snap` gives | holds for 2,916 whole names, all taken, and 76 of 77 marked ones refused. A name cut at 80 letters is not marked (finding 8) |
| (5) the first call on a page, over MCP | holds |
| (6) dates and times a script writes back | holds: 600 in four languages, the value each time (a last part that ends in 0 is step 5aj's) |

The line of 5m can be struck once steps 5ah and 5aj are in and finding 8 has a step. Those of 5g with 5n and of 5l cannot. Findings 1 to 3 come first: in 1 and 3 a step presses the wrong thing and the test passes, and 2 is a secret in clear. None of the findings is in a step of the plan.

## Findings, most important first

### 1. A place in front of a line is looked for anew in each of its phrases

Three orders, two of them Open. `Close` changes the word in the row to Closed, at once, and nothing else on the page:

| The line | What it presses | The test |
| --- | --- | --- |
| `in the 1st Row containing "Open", click the "Close" Button, then click the "Note" Button` | Close of the first order, **Note of the third** | **passes** |
| the same with `the last Row containing "Open"`, and with `a Row containing "Open"` | Note of another order | **passes** |
| `in the 1st Row containing "Open", click the "Close" Button, then if the 2nd Cell is "Closed", click the "Note" Button, else click the "Close" Button` | **closes the third order too** | **passes** |
| `in the 1st Row containing "Open", click the "Close" Button, then ensure the 2nd Cell is "Closed"` | | fails: it reads the third order |
| with one open order, `in the Row containing "Open", click the "Close" Button, then click the "Note" Button` | | fails: the row is not found |

A session does the same, and so does `in the 2nd Row` where a press sorts the list again or puts a new row on top. Before step 5g it is the same. Changing a row's state is what most buttons in a row are for, and the judgment call of step 5g says the opposite of what is seen: a place in front of a line is looked for by its identity, as `it`, a loop's member and a name are. Those three are right here.

The cause: the place is found, and the phrases are handed its words in place of what was found: on a page in `applyContexts` (`find.words(own)`, `src/steps/run.ts`), on a session in `scope` (`src/steps/finder.ts`), which holds some of the places told by their order and none told by words alone.

My recommendation: hand on the element, as `in it` does. Tried in a scratch copy, in both places (`heldQuery` of what was found; its words only where it is gone at once): every line above is right on a page and on a session, and `held`, `mainarea`, `lineend`, `named`, `colonplace` and `iconlooks` pass. None of them holds the case, so it wants a test.

### 2. A failed check of Playwright's writes a secret into the reports, and the record keeps one in a step's path

The value is known to the test alone (`{{$mask(sec)}}`), the page answers `Your code is Kv7-abc-qZ.`, and the test ends with an ordinary `await expect(page.locator('p')).toHaveText('Welcome')`:

- The HTML report and the blob report hold it in clear: in `Received:`, in `unexpected value` and in the element Playwright quotes. The same for `expect.soft`, `toBe` and `toEqual`. Playwright's JSON report and PlayBlocks' own record do not.
- PlayBlocks' own `record.json` holds it in the `path` of each step whose title has it beside a sign (`sent Kv7-abc-qZ.`, `ID-…`, `…!`, `“…”`, `…%`: 20 of the 36 signs tried), and so does `library.db`. The step's `title`, one line away, is masked.

With a space on either side it is masked in both, and one from a `PLAYBLOCKS_SECRET_` variable always is, since the reporter's process knows that one by itself. That is why the guard does not see it: its secret comes from such a variable.

The cause: `src/records/reporter.ts` looks for a secret wherever it stands in a title (`#maskParts`), and by whole words in `step.error`, in each of `result.errors` and in `step.titlePath()`, which Playwright tells from titles of its own. The fix, run in a scratch copy: those three through `#maskParts` as well. Then no error and no path holds it. The guard wants a secret the test makes itself.

What stays then, in Playwright's own reports: what the test prints (`console.log`), an annotation, an attachment's name and text. In PlayBlocks' record it is only the text of an attachment the test made itself, where the secret stands beside a sign (`#maskFile` asks for whole words there). `guide/library.md` says that Playwright's own reports show stars, so either they do or the sentence says where they do not.

### 3. On a live session, what a press was on is looked for after the press

| The line, on a session | What happens |
| --- | --- |
| `click the "Close" Button in the Row containing "Open" as "r"`, which closes it | the press is done, then: `as "r": the Row containing "Open" was not found, so there is nothing to name` |
| the same with `the 1st Row` where the press moves the row away | the same |
| `click the 3rd "Pick" Button, then click it`, where the list moves within 5 ms of the press | **presses another button**, 14 times of 16; the step answers ok |
| `click the "Pick" Button in the 3rd List Item, then click it`, the same list | another button 6 times of 16 |

In a test each is right (96 of 96 for `it`). For a name it is the judgment call of step 5g that the place is found before the press; `src/steps/ondriver.ts` does so only for a phrase the evaluator reads (`on` in `lexed`), and a plain press goes past it. For `it`, most likely, not proved: what was pressed is taken from the frame read after the press.

### 4. On a live session, a check of each of many things reads the page once for each

A table of plain cells:

| The check | 100 cells | 400 | 1,000 | In a test, 1,000 |
| --- | --- | --- | --- | --- |
| `ensure every Cell is visible` | 1.6 s | 14 s | **91 s** | 0.5 s |
| `ensure no Cell is empty` | 1.2 s | 12 s | **82 s** | 0.5 s |
| `ensure every Cell is at least 0` | 0.05 s | 0.07 s | 0.2 s | 0.9 s |
| `save every Cell as "all"` | 2.6 s | 24 s | **145 s** | 10 s |

Before step 5g the checks take the same on a session; the save took half (13 s for 400). For an agent it is a call that does not come back. The cause: `tally` in `src/steps/checks.ts` asks `seen` for each, and on a session `seen` finds each one again in a frame of its own (`again` in `src/steps/finder.ts`). A page has that from step 5g on: held only when a phrase asks for them. My recommendation: tell all of a set from the frame they were counted in, on both; a check that waits looks again as a whole.

### 5. What a kept element says is what it said when it was named

`{{r}}` is the element itself in a place and in a state, and an old text in a comparison. A cell is Open, is kept as `c`, and a press makes it Closed:

| The line | The answer |
| --- | --- |
| `ensure {{c}} is "Open"`; `ensure {{c}} is not "Closed"` | **holds** |
| `ensure {{r}} contains "Closed"`, `r` its row | fails at once, with no wait |
| `ensure {{r}} contains the "Close" Button`; `ensure the 2nd Cell of {{r}} is "Closed"`; `ensure {{r}} is visible` | asked of the page as it is now, and waited for |
| `until {{r}} contains "Closed", wait for 100 milliseconds` | never comes true: 1,000 passes, six minutes |
| `ensure {{c.live}} is not "Closed"` | **holds**, as `is not` anything does: it compares `{"$named":"c","via":"live"}` |
| `enter {{c.live}} into the Textbox` | types `{"$named":"c","via":"live"}` |

That the value is the one it held is written down (`src/data/README.md`), and step 6a.3 builds on it. But two checks of one form (`{{r}} contains …`) that differ in whether they look at the page will be written wrongly, and one of them passes when it should not. My recommendation, for Dan: where the subject of a check is a kept element, it is read now and waited for, like any thing; its old text is what a save keeps. Whatever he says, `{{c.live}}` should be what it says now, or be refused where a value is asked for: that part is step 6a.3's file (`src/data/named.ts`).

### 6. A press in a kept row can meet the moment the page draws it again

`for every Row as "r", click the "Aa" Button in {{r}}, then click the "Bb" Button in {{r}}`, on a page that draws its table again a while after each press: at 160 to 180 ms it fails with `element n70 is gone`, 17 times of 24, and now and then at any time from 80 to 400 ms. With `{{r}}` in front of the line, and with `in every Row, …`: 0 of 168; the same line on a session: 0 of 24.

A page that asks its server after each press takes about that long. The message speaks of a ref, which nobody writing a test knows. The step has its time to wait and should look again, as it does for a thing that is not there yet.

### 7. The shipped picture signals see no real icon

`red-error-icon` and `warning-icon` compare the screen with one drawing of 16 by 16 pixels at a likeness of 0.8. Material's and Bootstrap's own error and warning icons, in their own colours, at 14, 16, 20, 24 and 32 pixels: none of 20 is noticed, in a whenever line or by the scan itself. At 0.7 it is 8 of 20, at 0.6 it is 13. Before step 5g none was either; a picture of one's own app (`on: { image: { file } }`) is found.

My recommendation: compare in several sizes with the drawings the usual icon sets have, or let the two go until they do. As they are, they tell an agent that a page showed no error icon.

### 8. A name cut at 80 letters is given as if it were whole

On 25 real pages (news and blogs), `snap` gives 140 names of 80 letters or more. It ends each at the 80th letter and says nothing, and a step takes 5 of them. In a test the failure gives the whole name; on a session, where an agent writes what it has just read, it says `nothing matches Link "…"` and no more. My recommendation: end a cut name with `…`, and let the refusal give the whole one on a session too.

Names that `snap` guesses (`(guessed from its icon)`) are not taken either, 244 of 259. They are marked, but as a guess, not as something no step takes; `(named … under the hood)` says it better.

### 9. Small points

Steps 5g and 5n:

- **A name that holds nothing is told as a value.** With `r` named on a line that is over, `in {{r}}, click the "Pick" Button` says `a value cannot be acted on`, `ensure {{r}} is visible` says `"visible" is a state of elements, not of values`; only a press says that `{{r}} found nothing`.
- **`save the 2nd Row as "r"` keeps its text,** and `click the "Pick" Button in {{r}}` then works by those words, while `in {{r}}, …` is refused. It is step 6a.3's to change (held call 31).
- **`for {{r}}:`** with steps under it fails with `Cannot read properties of undefined (reading 'split')`.
- **A signal's text is looked for in the top page alone:** the same words in a frame ring nothing.

Step 5l:

- **What a page writes of a secret another way is left in clear, unless a field writes it so.** A key typed as it is, and `You typed QX7RP2MK9VTZ4HWD` on the page, stands in some thirty files of four tests. It is a call of that step (a text of its own). I would not keep it for a secret of eight letters or more: IBANs, cards and licence keys are confirmed in groups or capitals on most sites that take them.
- **A mask that never leaves its field empty keeps it a secret:** in a date field that shows `__.__.____`, and an amount that keeps its `$`, what is typed after `clear` is starred too.
- **A password the server wrote into the page's own markup** stands in `.playblocks/bodies` on a live session, as the page's source had it.
- **Two guards say less than their line.** `fieldsecret.e2e.ts` passes with `#maskParts` asking for words alone (finding 2 says why), and 2 times of 7 with `tellGiven` telling nothing.

Step 5m:

- **Material UI's switch is a Checkbox:** its markup has no `role="switch"`, so `click the "Dark mode" Switch` finds nothing, and the failure names the Checkbox. A person sees a switch.
- **An input cut out of sight whose label is a menu's button** is a Checkbox with the menu's name. The step's own call gives this for `display: none` alone.

## What was run

### Steps 5g and 5n

- (1) All guards pass; `remote.e2e.ts` ends each time.
- (2) Eleven lines on a list drawn again 0, 30 and 150 ms after each press, in its order, turned round, with a new row on top, and with a counter in each row; ten on a table whose rows change state, sorted again or not, with row keys and without: 504 runs on a page and a session. Twenty-two more lines on rows whose words change in place, or that a press moves or takes away.
- (3) 43 lines on the page the element was named on; 17 with one named in another browser, and 17 with one named in the app. A line that looks where the focus is refuses one of another page, as its call says.
- (4) Buttons, links, boxes and icons with six names between them, in tables, sections, forms, lists and dialogs, in a header, a main part and a footer.
- (5) Nineteen signals in force at once, and 26 buttons that each cause one, or nearly.

### Step 5l

- (2) Cleave, IMask and Inputmask: a card twice, an IBAN, a licence key, a phone, a date twice and an amount, each said again by the page, its console, its title and a request; with a secret from the environment and with one only the test knows. The search takes the letters and digits alone, whatever stands between them, and the first and last eight of a long one.
- (3) Saved, named, looped, compared, asked in `if` and `until`, logged, tracked, typed on, copied by its keys, cut and written in capitals. A password the page shows and no step has read is told as any text, as the step's call says.
- (4) `runs.summary`, `runs.cause`, `runs.own`, `runs.flip`, `runs.window`, `shots.timeline`, `shots.at`, `shots.find`, `entities`, and the built dashboard in a browser. The secrets were parts of the refs, the year, the day, the hour and the window's size.
- (5) Four secrets (one with quotes and brackets, one with accents, one with spaces) beside 36 signs, in the titles, errors, attachments, annotations and output of a test, in the HTML, JSON, blob and JUnit reports. The session over the command line, with a test run beside it, stopped, and with its host ended by hand.
- (6) Four rounds in turn, nine tries each.

### Step 5m

- (2) Material UI, Ant Design, Radix, Headless UI and Bootstrap, each bundled from its package; tables of 500 rows of the first two (0.3 to 1.6 s a line); twelve things that are hidden or are no control.
- (3) `verify` with a colon and after a place, `softly`, `try` twice, `works()`, `attempt()`, a place, a loop, a step, a flow and a condition, around a check, a press, an `or`, an `if able to`, a `try` and a `verify` that fail. Each is held against a model of this chat's own; an action that fails under `softly()` is thrown, as it says.
- (4) The pages are those Mozilla's Readability keeps for its tests, without their scripts and style sheets, so what a style hides is not tried. The one marked name that is taken is `msn`, of a link that reads `msn back to msn home`.
- (5) A page with a banner that stands there, an answer after 0.3 s and one after 0.4 s, opened, gone to by its address and by a link.
- (6) The old value back after each of the first keys, after every key, and the value written again as it is, 0 to 40 ms later.
