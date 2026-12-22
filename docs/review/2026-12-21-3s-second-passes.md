# Step 3s: the second passes of steps 3b, 3h, 3m and 3o

Chat `pass-3s-1221`, 2026-12-21. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for step 3b (the glance; the outline cut in one place), step 3h, step 3m and step 3o (its text part and its pictures, which the lead added to 3s), by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `27523b49` (newest code `330cf48d`), on Linux with the installed Chrome 159, Node 22.24, two cores. Findings 1 to 12 and the hole of finding 13 in `latesecret.e2e.ts` were run again on main at `92fe2407` (steps 6a.1, 3e, 3j, 3l and 5a in it) and hold there. Each put-back was made in a scratch copy, built, run, and taken out again. Tests, sessions and Workbench windows on pages of this chat's own ran in scratch projects made as `freshProject` makes one; the glance and the outline were driven over MCP. "A secret found" means: in any file under the project, file names, zips, `.gz`, the library and the data inside Playwright's HTML report opened.

Nothing ran on Windows. Line (4) of step 3h, a check on a named step in a desktop app, is not run.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 3b, the glance | Not clean. (1), (4) and (5) hold. (2) holds but for a text that only turns red (finding 8). (3) fails at a test's last step and with a golden run (finding 9). An answer that comes after a busy button is missed (finding 7) |
| Step 3b, the outline cut in one place | Not clean. (1) and (4) hold. (2) gives the same elements, but another `fp:` for some (finding 11). (3) opens the pages; a step the run does not have is not refused as the line says (finding 12) |
| Step 3h, secrets, and what a step reads | Not clean. (1) and (3) hold. (2) fails: findings 1 and 2 |
| Step 3m, wrong answers that need no design | (1), (3), (4), (5) and (6) hold. (2) holds for 118 of 130 texts; the rest: finding 6 |
| Step 3o, its text part | Not clean. (3) holds, (1) but for one put-back (finding 13). (2) fails for a page's error and a slow timer (finding 4). (4) holds for every kind of letter, not for white space (finding 3) |
| Step 3o, its pictures | Not clean. (1), (3) and (4) hold. (2) fails for a text that moves (finding 5) |

All 24 test files the lines name pass, each run alone, and 14 of 15 put-backs fail the test that guards them.

## Findings, most important first

### 1. A secret a step types stands in clear in Playwright's HTML report

`enter "{{secret:CARD}}" into the "Pin" Textbox`, in a test that passes, leaves `Type "hunter2-card"` in `playwright-report/index.html`. So do `… mask`, a value `kept secret`, a user's `password` from `data/`, `set … to`, and `paste` (`Insert "…"`). It is the title Playwright gives its own step, under PlayBlocks' masked one. With `trace: 'on'`, `trace.zip` holds it too. PlayBlocks' own record, its library and the terminal do not, nor does what `dashboard.publish` adds to a target.

The cause: the gesture types with `page.keyboard.type` and `insertText` (`src/driver-browser/gesture.ts`), and Playwright writes the text into its step's title. The report is what most projects upload from CI.

`src/steps/typedsecret.e2e.ts` cannot see it: it reads the JSON report, which lists no steps of Playwright's own. A test with the `html` reporter, its data unpacked, does. The ways out: give the keys of a masked value through DevTools' own input, which Playwright does not title, or mask Playwright's step as its error is masked. A trace cannot be masked from a test; the guide can say so.

### 2. `mask` is not heeded everywhere a value may stand

Every quoted text of the demo's and the tests' 1,258 lines was given `mask`, one at a time: 433 different places the grammar reads. Each ran with a secret of its own, in a line that runs, in a branch not taken and after a hard failure in `walk`. In most nothing is found. In these the secret stands in clear in the record, the log, the library, the watch and Playwright's reports, and where the line fails in the terminal too:

- a context: `in the Row containing "…" mask, click the "Buy" Button`
- a loop over things: `for every Row containing "…" mask, …`
- a condition on a value's state: `if "…" mask is resolved then …`, `if …, and "…" mask is false then …`
- `repeat until the "Note" Textbox is "…" mask: …`
- the text a match or a data path is read from: `save every /R-\d+/ Match in "…" mask as "ref"`
- a `whenever` line's action: the line's title in the HTML report, and what a timer tracks in the record
- a setting Playwright itself refuses: `having "Time zone" set to "…" mask` (its error, in the HTML report)
- `track "O-1" under "…" mask`: `playblocks-results/.run-store/store.json`

The cause: `maskLine` (`src/steps/readas.ts`) looks for `readAs` on the actions of the plan; a value inside a description, a context, a loop's set or a `whenever` row keeps its type elsewhere. Asked of the reading, where every value with `mask` is one kind of node, it would find them all.

### 3. A secret that ends in a space or a line break is masked nowhere

With `PLAYBLOCKS_SECRET_CARD` holding `hunter2-tail` and a line break, as `echo` writes one, `enter "{{secret:CARD}}" into …` types it, the page holds `hunter2-tail`, and that stands in clear in `record.json`, `log.jsonl`, `snapshot.json`, `ax.json`, the library and the terminal (`Textbox "Secret" is "hunter2-tail"`). The same with a space at the end, with two spaces inside (the page shows one) and with a tab.

The cause: the mask looks for the value letter by letter (`src/template/masking.ts`), white space included. White space in a secret matched by any white space, and none at its ends, closes it.

The other 19 kinds of letters tried are clean everywhere: accents, Cyrillic, Hebrew, Arabic, Chinese, Japanese, Korean, emoji, combining marks, quotes, backslashes, markup, `%`, `$&`, `{{…}}`, ligatures, zero-width spaces.

### 4. What a page says late or in an error tells how a secret begins

19 ways a page may repeat what is typed, each in a passing, a failing and a `dense` test: answers after 5 ms, 300 ms, 1.2 s and 5 s, out of order, over a socket, over a stream, from a queue, in a frame of another site, a refused and a failed request, a script tag, a picture's address, a download's name, a framework of this chat's own with drafts in the storage, a cookie and the title. 16 leave no three letters of the secret. The others, each run alone (in a run where another test's page is seen to repeat the same secret, the record's copies are masked and the test's own folder is not):

- **An error of the page** that names what is typed (`no plan for ZQ7x-Va`): each beginning is in the log, the watch, `diagnosis.md` and the library, in a passing test too. The console is held back while a secret is typed; an error is not.
- **A page that shows it by a timer 1.6 s later:** `later ZQ7`, `later ZQ7x` … in the log, the record and the watch. The call says a timer tells nothing of its end; that this leaves beginnings in every file is not said.
- **A page that shows a beginning once and for good:** listed as not covered. Beside it, the performance trace holds the answer's headers whole.

### 5. A picture shows a secret that moves, or that a tag cuts in two

The secret in red on a page, 18 ways, in 40 tests and 2,386 pictures. Clean: a frame of another site, a closed shadow root, a page and a box scrolled halfway, rotated, zoomed, over two lines, by a style's `content`, in SVG, in a text area, in a list, and a screen at 150%.

- **While it moves** (a CSS animation, a script), the cover lies where the text stood: `Sekret-W9x` can be read below or beside it, in small pictures and full-size ones, in 8 test runs of 8; a text that comes and goes in 120 ms, each time in another place, escapes now and then. The boxes are asked before and after the picture; the space between the two is not covered.
- **Cut by an inline tag** (`Sek<b>ret</b>-W9x`, as a page marks what matched), it stands whole in every picture, and in the kept pages as `Sek<b …>ret</b>-W9x` and in `screen.jsonl` as `Sek ret -W9x`. It is in no list of what is not covered.
- **As a field's placeholder** it stands whole in every picture; so does a shadow of the text cast far from it.

A picture taken in the middle of the typing showed `Sek` in 2 of 22 `dense` tests; since `ef2fe96a` it does in none of 36 typings.

### 6. Words a style shows in capitals

On a page where a style sets `text-transform` (most Material buttons), a person reads PAY NOW and the markup says `pay now`:

- `click the "PAY NOW" Button` is refused: `no Button is called "PAY NOW" that a person can see (the name is only under the hood)`. `click the "pay now" Button` works. The same for a Link, a Heading, a Column Header, a Textbox by its label, and with `capitalize`.
- A `Text` can be named neither way: `ensure the "SHIPPING ADDRESS" Text is visible` and `ensure the "shipping address" Text is visible` both fail.
- `containing` reads the other way round: `click the Cell containing "NEW ORDERS"` works, `containing "new orders"` does not.
- `save the 1st Cell as "c", then ensure the 1st Cell is "{{c}}"` fails on the same Cell: the save gives `new orders`, the check reads `NEW ORDERS`. `save the 1st Cell text as "c"` gives `NEW ORDERS`.

It goes against "the text a step gives must be text a person can see", and step 3m does not cause it (its parent does the same). The cause: a name and `readable` (`src/snapshot/query.ts`, `shownOk`) come from the markup, an element's `text` from what is drawn. One text for both, the drawn one, answers all four, and finding 11.

This is line (2) of step 3m: 9 of the 12 texts that are not the page's `innerText` are these, three texts as a Cell, a Button and a Link. The other three are a box that floats beside a text (`9Items in it`, where the page says `9` and `Items in it`). Hebrew, Arabic, Chinese, Thai, hyphens, `<wbr>`, soft hyphens and the rest read right, 123 of them wrapped.

### 7. The glance misses the answer of a page that says it is busy

`click the "Pay" Button` tells `Card declined` that comes 300 ms later only where nothing changes before it. A button that is disabled at once, says `Paying...`, or shows a spinner is the usual one, and there the reply is:

```
page: Pay, step 1, acted on n17 [20,80,51,21]
~ changed n17 button "Pay A" [disabled] since last step (was: button "Pay A")
```

The error comes with the next step's reply, `since last step`, and reads as that step's doing. The cause: `sessionGlance` (`src/agent/sessionglance.ts`) stops looking at the first change. While what changed says to wait (a rule with `gone`, the control acted on disabled), the half second should stand.

### 8. A text that only turns red is not told

`Balance 12 dollars` that turns red with the same words: `nothing changed`. A hint beside a field (`Five digits`) that turns red as the field becomes invalid: only the field's line. New words in red are told right, a warning alone and an error beside an invalid field. The cause: `shoutsBetween` walks `changesBetween`, which compares what an element says and not its colour (`src/snapshot/diff.ts`), so the part of `shoutsBetween` that compares two colours is never reached. The unit test has new words in red only.

### 9. The glance of a run against its baseline

A test passed three times on a page with a new date, new numbers and new rows each time, then failed. At the failing step and the one before, the glance names what the passes had, and no date, number or row. But:

- **At a test's last step it names nothing missing,** and a test that ends in a check is the usual one. `ensure the "Saved" Text is visible` fails, and only the step before says `missing text "Saved"`. A passing run keeps no page after its last step; the one it kept when `Saved` appeared, during that step, belongs to the click, and `pageAfter` and `appearedAfter` (`src/record-tools/pages.ts`) pass it over.
- **With a golden run,** each row whose buttons have an id of their own (`data-testid="open-48213"`) is listed: `- missing button "Open"`, `- missing link "Delete"`, eight lines on a table of four rows. One run cannot say what varies; the last passes can, and could be asked beside it.

### 10. Every run warns of a variable of PlayBlocks' own

`npx playwright test` prints, since `99efc7f6`: `PLAYBLOCKS_RUN_KEY is not a PlayBlocks setting or variable, so it is ignored; did you mean PLAYBLOCKS_RUN_ON?` The variable is set in `src/records/events.ts` and is not in the list `unknownEnv` reads (`src/settings/settings.ts`).

### 11. An element's `fp:` differs between `snap` and its own file

On an everyday page, 7 of 22 lines have one `fp:` in `snap` and another in `snapshot.outline` of the file that same `snap` names: a text in capitals, over a `<br>`, with a hidden part, and a label round a dropdown. `snapshot.outline <file> --under fp:<from snap>` is refused, and says that `an fp: fingerprint stays the same across snapshots`. The cause: `nodeFp` (`src/snapshot/fp.ts`) takes the element's `text`, which is as drawn in a live read and from the markup in a stored one.

### 12. A step a run does not have

`snapshot.outline snap:r2805.st7` says `no snapshot "snap:r2805.st7"`, `it may be written in another form`, and names no step. The same for a step after which no page is kept, where the call says the reply tells why. `glance --run r2805 --step 7` does it right, with the steps as candidates. The cause: `runSnapshot` (`src/record-tools/pages.ts`) gives nothing for both.

### 13. Two guards with a hole

- **The drawn lines of a text in `ax.json`:** with `InlineTextBox` kept again, `src/steps/latesecret.e2e.ts` passes, five times of five. Its page is wide enough for the secret at its space, and narrow enough elsewhere that no line holds the `P&s` it looks for. On a page of this chat's own the put-back leaves `correct horse ` and `battery`. The program as it is leaves nothing.
- **What a report shows of a typed secret:** finding 1.

### 14. Small points

- `Errors: 0`, `Validation passed without any errors` and `No errors were found and nothing failed` shout as errors: only `no`, `zero`, `0` and `without` straight before the word are quiet.
- `npx playblocks run` in line (5) of the glance runs an operation; a test is run by `npx playblocks test` or `npx playwright test`.
- Line (5): the number of `frame` entries is 4 or 5 with the glance on and with it off; the bell makes the difference, not the glance.
- `playblocks mcp` ends with an uncaught `EPIPE` and its stack when the client goes away before a reply.
- `defs.copy` refuses the types `thing` and `element` (`a type needs a find rule`); a copy of `toggle` gets a version beside `usual: checkbox`. The other 121 shipped types come whole.
- A card that takes clicks and holds a button of its own has no `clickable` line, as the call says; nothing then tells an agent that the card takes clicks.
- `attach a new "note.txt" File containing "…" mask` leaves the file in `test-results/…/files/`, secret and all: it is what the page was given.

## Each line, as run

### Step 3b, the glance

- (1) By search: none of the names; `glance.ts`, `pageattention.ts` and `pagebaseline.ts` import no driver and evaluate nothing. The words of a glance stand in them and in the rules alone.
- (2) Finding 8 for the colour. `No errors` is quiet; a toast that came and went for 0.9 s in a waiting check is told, with `role="status"` and without; a cookie banner over less than half of the controls lists its own first, one over more than half its own alone (`9 more controls behind it`), a modal dialog the same; a change after 300 ms is told in 0.44 s; a click that changes nothing says so in 0.55 to 0.81 s. A failed request, a native alert, a frame and a shadow root are told too.
- (3) Finding 9. With `runs.baseline <run> set` the line says `in the golden run`.
- (4) On one call, on the session and on the project: no glance; on the last two the next reply carries the `attention` pointer.
- (5) Small points.

### Step 3b, the outline cut in one place

- (1) By search: none of the names; the glance takes its controls out of what `listed` gives, and no other caller filters.
- (2) A dialog by its ref, by its name, and in its file: the same 20 lines but for one `fp:`.
- (3) On a failed run of this chat's own project: `failure` and `st1` to `st3` open the pages kept there. The refusal: finding 12.
- (4) An icon beside a text and alone, a card, three rows, a canvas, a part that hands clicks to its rows: one `clickable` line each, a guessed name saying from what, and no text inside one that has a name. A card's heading keeps its line.

### Step 3h

- (1) The seven e2e files and `order.test.ts` pass. The four put-backs named, each alone, fail `typedsecret.e2e.ts`; the ledger's fails `runlevel.e2e.ts`.
- (2) Findings 1 and 2.
- (3) A key, a text, a failed flow and a text cut at 2,000 characters in the middle of a secret: `folder:` holds none, in 39 files.

### Step 3m

- (1) The guards pass; the lower run joined by a space fails `outside.e2e.ts` and `wrapped.e2e.ts`.
- (2) 48 texts as a Cell, 41 of them as a Button and as a Link, 70 pixels wide: finding 6.
- (3) Not ten types but all 124, to `project` and to `project/shop`. `custom *`, listed as a type, is a pattern and has nothing to copy.
- (4) Refused with the five words there are, and no file.
- (5) `Deal Card`, added in the panel with two tags and a variant, opens with both; `equals`, `contains`, `starts with`, `ends with` and `pattern` each save.
- (6) The demo: 8 rows, none with `hint`. `Chekbox` and `Sectoin` give one each.

### Step 3o, its text part

- (1) Four of the five put-backs fail `latesecret.e2e.ts`; the fifth: finding 13.
- (2) Finding 4.
- (3) `Password123` and `Welcome1` on a sign-in page whose title, heading, hint and answer say `Password` and `Welcome`: every one of those words stands in the log and the kept page, and neither secret anywhere.
- (4) 22 secrets, in a text, attributes, the console, addresses, headers and bodies: finding 3.

### Step 3o, its pictures

- (1) Each of the four put-backs fails `secretpictures.e2e.ts`.
- (2) Finding 5. A picture of the whole page (`screenshot --full`) is a session's only and is not run.
- (3) `paint~`, a count, a check and a saved colour answer alike on a masked and a plain field, six lines of six.
- (4) 36 lines with no masked value, six rounds each, against the parent of `330cf48d`: 17.8 s and 17.8 s, `dense` 20.1 s and 20.5 s.
