# Step 5j, second part: the second passes of steps 3z (with 6a.1), 5h and 5e

Chat `pass-5j2-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for these steps, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `88a35bbc`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of findings 1 to 8 was run again on main at `700e739f` (steps 5k and 5m in it), and that of findings 1 to 4, 6 and 8, of the scrolled box and of the hidden words on `2dea2c24` (5g and 5n in it): all stand. Each put-back was made alone in a scratch copy, run, and taken out again. Pages, projects and secrets are this chat's own. Nothing ran on Windows; the app's window is a recorded one of this chat's own (`PLAYBLOCKS_UIA_FIXTURE`).

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Steps 6a.1 and 3z, one way to read and compare a value | Clean but for two readings: a number that begins with a zero, in a project with a locale (finding 6), and a value in single quotes (finding 7). (1), (2), (4), (5) and (6) hold |
| Step 5h, what a failed run keeps | Not clean. (1), (3) and (5) hold. (2) holds but for `search.find` (finding 9), (4) but for a hook that acts, a box that is scrolled and a number that is lost (findings 3 and 5), (6) but for two next calls (finding 8) |
| Step 5e, a secret on a live session | (1), (2) and (4) hold but for one file (finding 4). (3) waits on Windows |

No line can be struck as it stands. Finding 1 is beside these lines and comes first: an ordinary click that fails. Finding 2 types into a field nobody named, and passes. Finding 4 is a secret in clear. None of the others is in a step of the plan.

## Findings, most important first

### 1. A thing further down in a list that scrolls cannot be reached unless the whole list stands in the window

A list 200 pixels high with a button 600 pixels down in it:

| The list | `click` and `scroll to` |
| --- | --- |
| whole in the window | work |
| 600, 700 or 1,500 pixels down the page, the page not scrolled | fail |
| at the top, the page scrolled 200 or 1,200 pixels | fail |

`n14 is still not visible after: scroll n12 dy=511, scroll page dy=520, scroll n12 dy=511, scroll page dy=-511, …` In a test and on a session, and on `7f7df6c6` (before step 5f) too. `ensure … is visible` passes, since it scrolls nothing.

The cause: the list is scrolled before the page (`reveal` in `src/driver-browser/driver.ts`). The wheel is given where the list stands, outside the window, so the page takes it, and each round undoes the one before. With the page scrolled first, one line in a scratch copy, all 21 lines tried pass. The failure's `what covers it does not go away by itself` is no help either: nothing covers it.

### 2. A field with a label of its own answers to other words near it

A form with a Name and an Amount, each in its own `<label>`, and below it a paragraph `Price`:

- `enter "9" into the "Price" Textbox` types 9 into Name, and passes.
- `ensure the "All fields are needed" Textbox is visible` holds, of a paragraph under the form.
- With a table under the form that has the columns Name, Qty and Price, `enter "9" into the "Qty" Textbox` stops: `2 elements match Textbox "Qty"`. So a field cannot be named when a column has its name.

A Button does not do this. The cause: `climb` in `src/snapshot/wordsfirst.ts` ties a text to the one control of the box round it, or to the control beside it in the box's order, and never asks whether that control has a label already. Older than these steps (2026-12-07).

### 3. "At the failure" is after the hooks, and the failing step is the first that failed

**A hook.** A click brings up `Card declined`, the next check fails, and `afterEach` signs out:

| Asked | The hook is a PlayBlocks step | The hook is plain Playwright code |
| --- | --- | --- |
| `runs.cause`: new on the page | `"Card declined"` | `"Signed out"` |
| `glance --run` | `Card declined` | `Signed out`, and that all the buttons are gone |
| `snapshot.outline snap:….failure`, which the launch's summary names | `Signed out` | `Signed out` |
| The flip book, at the step that failed | the page as something last came up on it, else the one from before the click | the page `Signed out`, called the page at the failure, unless something came up late |

The page and the picture of a failure are taken when the test's page is given up, which is after every `afterEach`. Where the hook is PlayBlocks' own they are given to no step, as the call says, so the step that failed has no page; where it is plain code nothing tells, and the page after the hook is given to it. A check that stops a test could keep its page as it stops, as one that fails softly does.

**A step the test let fail.** `try:` round `click the "Accept cookies" Button`, or `.catch(() => {})` after it, and then a check that stops the test:

- `runs.summary`: `FAIL at step 5/5`, the right one.
- `runs.cause`, the call it names next: `failing: step 2 click the "Accept cookies" Button`.
- `glance --run` shows the page of that step, and `runs.window --at failure` its moment. The Pay that was declined is in neither.
- `runs.cause` of a test that passed says `failing: step 1` as well.

Each takes the first step with an error (`src/record-tools/logtools.ts`, `window.ts`). The log knows the one that stopped the test (`stopped` in `src/records/entries.ts`).

### 4. What a session saves to the run stays in the project in clear, and the next session reads it

`save "Otter-Vale3" kept secret to the run as "k"`, or `track "{{secret:PIN}}" under "note"`, on a live session. After `session.stop` and `host stop`, `playblocks-results/.run-store/store.json` holds:

`{"values":{"k":"Otter-Vale3"}, "history":{"k":["Otter-Vale3"]}, …, "secrets":["Otter-Vale3"], …}`

- A session of another host, later, types `{{k}}` as it was. The call says that a session's values end with it.
- Only the reporter clears the folder, when a test run starts and ends. In a project where an agent only drives sessions it grows for ever.

A run needs the file for its workers while it lives. Step 5l takes it, told while it was being built.

### 5. In the flip book, a step's number stands on another element, or is not there

- **A box that was scrolled.** Clicks on `Open 20` and `Open 22` in a list of 30 rows: at the second, the list is drawn unscrolled and the number stands over row 4. The drawn copy is scrolled as the page was (`win.scrollTo` in `src/views/site/flipbook.js`), the boxes in it are not. A number does not come along when a person scrolls such a box, as it does when they scroll the page.
- **A message that comes late.** In two of three runs of one test, the step after a click has no number, since its page does not say what it acted on. The late message of the click before keeps a page too, and that writes out the page of the step at hand before it knows its element (`keepFrame` calls `writeHeldFrames` with nothing held back, `src/steps/frames.ts`).

### 6. With a locale, a number that begins with a zero is a thousand times as much

| The project's locale | The page says | It is read as |
| --- | --- | --- |
| `eu` | `0.125%` | 125% |
| `eu` | `$0.005` | $5: `is greater than 4` holds |
| `eu` | `0.125` | 125 |
| `us` | `0,125` | 125 |

`7.5%` is refused in `eu`, as it should be. Nobody writes 125 as `0.125`, and with no locale it is read rightly. The cause: `byMark` in `src/lexicon/types/number.ts` takes a zero for the first group of thousands (`\d{1,3}`); the rule beside it, for no locale, has `[1-9]\d{0,2}`.

### 7. A value in single quotes is a text in one check and a reference in the next

With `save "40" as "price"`, and a field that holds 40:

| The line | Result |
| --- | --- |
| `ensure the "Note" Textbox is 'price'` | fails: 40 is not the text "price" |
| `ensure the "Note" Textbox number is 'price'` | holds: `price` is looked up |
| `save '{"a":1}' as "r"` | keeps the text |
| `ensure "{{r}}" json is '{"a":1}'` | stops: `bad query {{{"a":1}}: Expected "}"` |

So JSON, which is easiest to write in single quotes, cannot be compared in them; in double quotes with `\"` it can. The program says of `'…'` that it is a value. The cause: `lexValue` in `src/steps/lexrun.ts` puts `{{ }}` round it wherever the evaluator reads the check. Older than these steps (2026-12-09).

### 8. Two next calls lead to another run

Of three launches of one test with a retry, each reply about an older run was followed to its end, 148 calls:

- **`runs.summary --run <older run>`** ends with `log.get r9c44/e34 | signals.first r9c44 | shots.timeline r9c44`, which is the newest run. The run's summary is written at its end, when that name was its own (`src/records/evidence.ts`), and is told as it was written.
- **`search.find <words> --run <older run>`** ends with `search.narrow 20261222-031433-73b2 --q …`, the launch alone, and is refused: `2 records match`. The name is cut at its slash (`first.split('/')[0]` in `src/search/ops.ts`).

Every other name leads to its own run, of `shots.similar` on another dashboard's index too.

### 9. Small points

- **`search.find` tells hidden words with no word that they were hidden.** `snap:r2ee1.failure/n9 snapshot: …heading dialogword server error 500…` is a dialog that never opened; the same for a closed list, a hidden error and the other tab. A word out of the window is told there as one on screen. `signals.first`, `shots.find`, `shots.at`, `search.text` and `search.first` are right for each of 18 hidden words and three out of the window.
- **`runs.cause` says nothing is new** when an alert that said `Please wait` says `Card declined` in its place. In a status, a heading, a cell or a paragraph it is told, and the glance tells it in the alert too.
- **A `verify` that failed first and a check that stops the test** are one line in `runs.summary`: `FAIL at step 5/5: ensure the "Thank you" Text is visible: Error: Text "Welcome" is not visible`.
- **A secret found late** stands in `test-results/…/watch.ndjson`, where Playwright keeps a test's files, also of a test that passed. The record's copy is masked.
- **`any` with an order word** stops though one holds: `ensure any "Price" Cell is greater than "$50"` over `$40`, `call us` and `$1,234.50`. The call says that an order word stops where no answer would be true, and here one is.
- **`1,234` with no locale `is not 5`** stops, though it is 5 in neither reading.
- **Decimals past the 16 digits a number holds** are dropped without a word: `1234567890.12345678` is `"1234567890.12345679" number`. Whole digits are refused.
- **A bare negative number** (`is -5`) is refused with `"-" cannot stand here`, where a decimal one is told to go in quotes.
- **`wait for 1 month`** reads and passes `check`; the run says `a value cannot be acted on`.
- **In the `eu` locale** `save "40" money` keeps `$40,00`, and dollars held against euros are refused with `the project has no locale`, which it has.
- **`"N/A" numerically equals "N/A"`** fails with `expected "N/A" to equal "N/A"`, and not why.
- **A thing that is not there** in a check with a value type: `it holds for 0 of 0`, where other checks say that nothing is called so.
- **The guard on hand-written readers** refuses each of the seven spellings the pass of 6a.1 named, and lets by `parseFloat(v)`, `+v`, `Number(v.replace(/,/g, ''))`, `{ m: 60 * 1000 }`, `/^[0-9]+$/` and a date by `split('/')`. None of these reads what a person writes in `src` today.
- **`return` on a session** answers `done: ["return"]` without the value.
- **`search.first`** writes `on the page, out of the window,: step 2`.
- **One call never ended:** `grammar.read` on the command line, in a project with a refused type, had answered nothing after 100 seconds. Seventeen more like it took 1.2 seconds each, so its cause is not known.

## Each line, as run

### Steps 6a.1 and 3z, one way to read and compare a value

- The unit files (121 tests) and the two e2e files pass.
- (1) Findings 3 to 15 of the 6a.1 page, each run as told there, in a test and on a session. All are mended, or stand as a call, but for what is above. Every type's examples and 60 amounts of this chat's own, 514 texts, were saved, read again and compared under `eu`, `us`, `uk` and no locale: what a type writes it reads as the same value in each. A margin of a month, a sign in an amount of time, and a name that finds nothing in each place of each time function: as the calls say.
- (2) Twelve boxes (`hello`, empty, `$5.00`, `1,234`, `5`, `5.0`, `5 items`, a day no calendar has, 17 digits, a date that could be two, `12.504`, `€40.00`), ten lines each: a test, a session and an app's window say the same for all 120. Forty-odd lines more, with units, colours, times, `between`, `about`, cells and rows, do as the locked rule says.
- (3) As it was in all four; finding 6 is a number read wrongly the first time.
- (4) Finding 9. `NO_COPIES` holds times in a record, numbers in code and on a command line, and nothing a person writes in a step or a file of theirs.
- (5) With each value type's reading broken alone, `examples.e2e.ts` fails, for every type a step can name. A unit used as a type of its own is none of them, as the test says.
- (6) A table of 1,000 cells: 6.5 s against 6.3 s. With 5,000: 78 s against 64 s, nearly all of it the hold on each cell that step 5g's line under "Bugs" names.
- The tools for a project's own type: a wrong example and a part that is none stop `valuetypes.try` and `generate` with the run's words, and stand in `valuetypes.list`; each `why` is given.

### Step 5h, what a failed run keeps

- The nine unit files (44 tests) and the four e2e files pass, and `src/workbench/flipbook.e2e.ts` too.
- (1) Each of the five put-backs fails its test.
- (2) A page with 34 marked words: in a closed dialog, a closed list, hidden, in another tab, for a screen reader, see-through, white on white, off the page, in closed details, cut off, covered, a password, a label nobody sees, a frame and a closed shadow root; passing and failing. Finding 9.
- (3) Secrets typed, saved, masked and found late, on a page that repeats them at each key: no `screen.jsonl` holds one, nor its first four letters. Of a code of three digits two stand there for a moment, as the call on three letters says.
- (4) A line three times, one in a loop, one in `beforeEach`, one in `afterEach`, below the window and in a box that scrolls: each has its own page, picture and number, but for findings 3 and 5. A check that holds keeps no page of its own: the flip book shows the one from before the step before it, and says so.
- (5) Thirteen late messages: twelve have their picture in `runs.window --at failure`; the one below the window has none and cannot. A clock, a countdown, a counter, a spinner and a field's typing have none.
- (6) Finding 8.

### Step 5e, a secret on a live session

- (1) The three unit files (17 tests) and the e2e file pass; each of the six put-backs fails it.
- (2) Secrets of eleven letters, of three digits, and one with a quote, an apostrophe and a space, on a page that shows them whole, in pieces and in a name too long for a line, stores them, sends them in an address, a header and a body, logs them, throws them and asks with them. Over the command line and over MCP, some 160 calls each time, of 59 operations, up to 24 of them while the letters went in, a second session, and once with the Workbench as the host, for the chat, the palette, the recorder and the marks on the page: no reply holds one, whole or its beginning, in clear or escaped. All refs an outline named act. The one file is finding 4. A secret found late stays in the tree, the heap, the audit and the screen block's page handed over before, as the call says. A page that draws a secret in 14 ways: covered in each picture but on a canvas, as the call says.
- (4) By search over `src/agent`: every line of a page is made from `toldPage`; the files written there are masked first, or are pictures.
