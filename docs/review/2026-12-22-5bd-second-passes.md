# Step 5bd: the second passes of steps 5aq, 5as, 5at and 5aw

Chat `pass-5bd-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5aq (a place in front of a line, and what a press was on), 5as (what a test leaves running), 5at (what a project may say of PlayBlocks' own words, tags and commands) and 5aw (what a wait waits for) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `a89b6dd8`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main cases of findings 1, 2 and 3 were run again at `9cf464f4` (steps 5ao, 5ay, 5ba and 6b-2 in it) and stand. "Before" is the commit in front of the step, built and run beside it. Each put-back was made alone in a scratch copy, where the same tests pass with nothing put back. The pages are this chat's own. The app is a window of this chat's own behind the recorded backend, a table whose rows change as its buttons are pressed. "In a test" is the runner on a page, or `pb()` in a project made as `freshProject` makes one; "on a session" is the driver's side of the runner. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5aq** (1) the guards and the eight put-backs | hold: each fails its guard, for the reason the line gives |
| (2) every opener on rows that change | hold: 1,233 random runs against a model, on a page, a session and an app, each press where the model says. Not clean where the thing itself is gone and another takes its place (finding 1) |
| (3) pages that load as real ones do | hold: each of 60 lines that works with one phrase works with three |
| (4) 1,000 cells on a session | checked in 0.3 s and saved in 0.9 s. Gone through they are not in seconds (finding 7) |
| **5as** (1) the guards and the eight put-backs | hold: each fails its guard |
| (2) all a test can leave running | no press, no call and no row in the next test, in one worker and in two. A soft check under way is told to the next test (finding 4) |
| (3) a password in a line left running | holds: in no file but the copies of the spec |
| (4) shared pages, `beforeAll`, a worker's fixture | holds: 8 of 8 tests |
| **5at** (1) the guards and the ten put-backs | hold: each fails its guard |
| (2) each shipped definition given again | holds: 2,588 of 2,594 parts, and a project that gives 587 definitions again reads and runs as before (one small point) |
| (3) twenty keys of one's own | 32 taken, 16 refused with the reason. One that is taken never comes, and none does on a keyboard of another script (finding 6) |
| (4) secrets that begin like the program's words | holds: 10 beginnings, by `act` and by `step`, in 20 replies each |
| (5) a config of relative paths | holds: the same results and the same files under both commands |
| **5aw** (1) the guards and the ten put-backs | hold: each fails one |
| (2) every wait with each thing it may take | 524 runs, at once, late and never. Not clean: `no` and a number in a list are dropped (finding 2) |
| (3) downloads and requests out of order | right in a row of waits, behind `verify`, `try`, an `or`, an `if` in front and in a loop, and nothing listens on. What stands between the click and the wait loses what comes at once (finding 5) |

5at's line can be struck. 5as's can be once finding 4 has a step. 5aq's and 5aw's cannot. **Finding 1 comes first and is urgent: step 5aq brought it, and a step presses in the wrong dialog and passes.** Finding 2 is of step 5aw itself; 3 to 7 are so before the four steps too.

## Findings, most important first

### 1. A place that is gone: the line goes on in whatever takes its place, and passes

```
in the "Delete the draft" Dialog, click the "OK" Button, then click the "OK" Button
```

on a page where the first OK closes that dialog and another opens, "Pay the bill":

| | On main | Before step 5aq |
| --- | --- | --- |
| the line above, in a test and on a session | **presses OK in "Pay the bill" and passes** | fails: no Button is called "OK" |
| `in the "Delete the draft" Dialog, click the "OK" Button, then ensure the 1st Textbox is visible` | **holds, of the other dialog** | fails |
| `in the Row containing "Ada", click the "Delete" Button, then click the "Delete" Button`, Ada being the only row, and Bo's drawn after it | **deletes Bo too, and passes** | fails |
| `in the "Billing" Section, click the "Next" Button, then click the "Next" Button`, where "Shipping" comes next | **presses in "Shipping" and passes** | fails |
| the first line with its steps under a colon | presses in "Pay the bill" | the same |
| `click the "OK" Button in the "Delete the draft" Dialog, then click it` | presses OK in "Pay the bill" | the same |

It makes no difference whether the dialog comes at once or 100 ms later, stands in the body or in a box of its own, or is a native `dialog`. The call step 5aq listed says that a place told by its plain name is found again by that name, and that the step fails, saying that the place was removed. Here the name is another one.

The cause is in `take` in `src/snapshot/same.ts`, which the place asks before its words (`#tell` in `src/steps/held.ts`). Two things count as saying which one a box is, and say nothing of it:

- what a button inside it is called. A text counts where no other of its kind has it; with one dialog, or one row, that is every text, so "OK" alone finds the next dialog;
- `only`: being the only one of its kind in a box with an id. A dialog with no word in common is found by that.

With two rows or more it is right, since each row has a Delete button: that is why no guard and no random run here sees it.

Tried in a scratch copy: a text that is a button's inside the member is no key, and `only` counts for a thing with no heading in no row (a Save that becomes Speichern). Then every line of the table fails and says that the place was removed, but for `click it`, whose button is called the same. `src/steps/held.e2e.ts` passes, and of the unit tests of `src/snapshot` one of 136 fails: a desktop's text box with neither its AutomationId nor its name, which stands in a window that has buttons. So the button's part is to be written with care for the desktop's roles.

### 2. `no` and a number in a list of a wait are dropped

| The line | What it does |
| --- | --- |
| `wait for no "A" Button and the "B" Button`, both there | **passes at once**, with A still there |
| the same, A gone | **fails**: `Button "A" did not appear` |
| `wait for no "Saving" Toast and the "Total" Text`, no toast there | fails: `Toast "Saving" did not appear` |
| `wait for no "A" Button and no "B" Button` | waits until both show |
| `wait for 9 Rows and the "B" Button`, with 6 rows | **passes at once** |
| `wait for no "A" Button`, `wait for 9 Rows`, each alone | right |
| `ensure no "A" Button and the "B" Button are visible` | right |
| `wait for no Row with exactly 2 Cells and the "B" Button` (the evaluator reads it) | right |

The same on a page and on a session, with `or`, and in parentheses. Before the step `no` was dropped everywhere; the step mended it for one thing alone. The call listed says that `wait for no "Saving" Toast` waits until none shows and `wait for 3 Rows` until 3 do.

The cause: `waitFor` in `src/steps/bind.ts` asks for `no` of a single thing, and `descriptionList` makes a list of plain things of the rest. Tried in a scratch copy: a list with a `no` or a number in it goes to the evaluator, as one with `exactly 2 Cells` does, and `lexWait` in `src/steps/lexrun.ts` takes `no` as something to be gone. Then each line of the table is right, and `waits.test.ts`, `narrowed.test.ts` and `ondriver.test.ts` pass.

### 3. Nothing contains `it`, so `does not contain it` always holds

```
ensure the "Close" Button in the 2nd Row is visible, then ensure the 2nd Row does not contain it
```

passes, and so does `then ensure no Row contains it`. `ensure the 2nd Row contains it` fails, `in the Row containing it, …` finds nothing, and `if the 2nd Row contains it, …` never does what follows. `ensure it is in the 2nd Row` is right. On a page and on a session, before the four steps too.

The cause: `couple` in `src/lexicon/evaluate.ts` answers no for `contains` and `with` where what is held is neither a thing nor a value (`if (object.kind !== 'thing') return false`), and `it` is a kind of its own. My recommendation: ask whether one of what `it` stands for is in the thing, as the lines above that one do for a thing already found.

### 4. A `verify` still under way as its test ends fails the next test

```ts
test('left', async ({ browser }) => {
  const page = await browser.newPage();
  void pb('verify the "Nope" Button is visible', { page, timeout: 1500 }); // no await
});
test('next', async ({ page }) => { await page.waitForTimeout(3000); });
```

`left` passes and `next` fails with `Button "Nope" is not visible`, which names neither the test at fault nor its line. A failure that somebody catches does the same, since a soft one is told and not thrown. Where the page closes with its test the words are `the tab is closed`. Five of 16 tests that came after such a line failed so, in one worker and in two. It is so before step 5as.

What a step would begin after its test is refused; this one began before, and its failure is told by `expect.soft` in the test that runs by then (`softFail` in `src/steps/outcome.ts`). Asking `refuseLeftOver` there changes nothing, tried: a line nobody waits for has no scope, so nothing says whose it is. My recommendation: a soft failure keeps the test its step began in, and where that one is over it is thrown with the words of the refusal.

### 5. What stands between a click and a wait loses what comes at once

A wait for a download or a request counts from the phrase in front of it. So each of these misses a file the click brings at once, and fails:

```
hover over the "Files" Button -> click the "Files" Button, then wait for the "a.csv" Download
click the "Files" Button, then if the "Files" Button is visible, wait for the "a.csv" Download
click the "Files" Button, then in the Default Context, wait for the "a.csv" Download
click the "Files" Button, then wait for the "a.csv" Download, then save it as "a", then wait for the "b.csv" Download
```

- **The first is a click with a wait right behind it,** and the failure says `a wait counts from the phrase in front of it in its line (click …, then wait for …)`, or that the later files have another name. A gesture joined by `->` leaves `runPlan` in `src/steps/loop.ts` on a way that never asks `ahead`.
- **The last is the only way to keep two files of one click,** and it fails now and then, by which comes first: `as "a"` after a wait is refused, and `save it` breaks the row of waits. In the other order (`b.csv`, then `a.csv`) it fails each time. Two requests are the same.

My recommendation: a wait counts from the last phrase that acted on the page, whatever stands between; and a wait for a file takes `as`. Before the step a wait gave whichever file came, so some of these passed with the wrong one.

### 6. A key the window takes and never gets

| The key a command is given | What happens |
| --- | --- |
| `!`, and any sign that is typed with Shift on a digit's key | `check` takes it, the menu shows it, and pressing it does nothing: the window calls that press `Shift+1` (`keyName` in `src/workbench/site/shell.js`) |
| a letter, on a Russian or Greek keyboard | nothing: the window goes by the letter typed. PlayBlocks' own `Ctrl+S` is among them, so the browser's own Save comes |
| `Alt` with a letter, on a Mac | nothing: the press types a sign (`˙` for Alt+H) |
| the same with a digit | right on each of them, since a digit goes by the place of its key |

German and French keyboards, Caps Lock and the keys beside are right. The presses were made as those keyboards send them, not typed on one. My recommendation: where a press gives no Latin letter, take the letter of the key's place (`code`), as is done for a digit; and hold a sign on a digit's key against both its names.

### 7. Going through rows on a live session takes a second a row

A table of 100 rows with 10 cells:

| | On a session | On a page |
| --- | --- | --- |
| `ensure every Cell is visible`, `ensure no Cell is empty` | 0.3 s, 0.2 s | 1.1 s, 0.4 s |
| `save every Cell as "all"` | 0.9 s | 8.4 s |
| `in every Row, ensure the 3rd Cell is not empty, then ensure the 4th Cell is not empty` | 29 s | 17 s |
| `for every Row as "r", ensure the 2nd Cell in {{r}} is not empty` | 30 s | 10 s |
| `for every Row, ensure the 1st Cell in it is visible` | **105 s** | 8 s |

The last reads the page 12 times for each row, and did before the step. Nothing is pressed in such a loop, so the frame the set was read in still says how the page stands, as `each` in `src/steps/finder.ts` has it for a phrase alone. `for every Cell, log it` takes 0.3 s a cell on both.

### 8. Small points

- **`wait for the "b.csv" Download as "f"` waits first and is refused then:** `as "f" names a thing, and … has none`. The line reads, so nothing says it before the file has come.
- **A list joined by `and` takes no time after it:** `wait for the "A" Button and the "B" Button or 1 second` does not read. In parentheses, or joined by `or`, it does. The call says that a time stands after any wait, a list too, and the refusal does not name the parentheses.
- **`every` in a place that was removed does not say so:** `every Button "Note": there is nothing to click` in a test, `none may have appeared within 1200 ms` on a session.
- **A template given again with its own `makes` alone is refused, for a reason that is not so:** `above: true, makes: 'Action'` for `action.do` and the five others of its kind says that it is not filled by a verb. The check asks what is given, not the whole it makes.
- **`defs.add` says that every kind has the parts `above` and `while`.** An element type has neither, and says so when asked.
- **A password that is itself a name in a reply takes that name away:** with `text`, `page`, `name` or `action` typed into a password field, the replies of a session say `"******":` for it. One that only begins so does not.
- **A section labelled as its heading in a box with an id is two:** `in the "Billing" Section, …` on `<div id="main"><section aria-label="Billing"><h3>Billing</h3>` says that 2 elements match. Before the four steps too, beside step 5ap's two things of one type, one in the other.
- **`the Row with exactly 2 Cells in the "Box" Section` is never found,** where `the Row in the "Box" Section with exactly 2 Cells` is. The place goes with the cells, and is looked for inside the row. Before the four steps too.

## What was run

### Step 5aq

- (1) Put back alone: the eight of the line. The first six fail `held.e2e.ts`, the last two `ondriver.test.ts`.
- (2) Five rows, open or closed at random. Each press of a row's button changes its word, and then the page leaves it, draws the table anew, sorts it, puts the last row on top, takes the row out or turns the table round, at once or 30 ms later. 18 openers: `in` by an order, by what a row holds, by a name, behind another place, two joined by `and` and by `or`; `below`, `above`, `not in`; `it` and a kept row with each. Two to five phrases on one line or under a colon: clicks, every, the last, a check, `try`, a condition, a loop. In a test, 24 lines with nested steps, flows, loops and names, each in four ways of drawing.
- (3) A section drawn first as a grey bar, one that comes in three parts, one that mounts again after each press, a wizard of dialogs, tables that draw themselves anew every 0.2 to 1 s, sorted another way each time or with nothing but a number in a row. Each line with one phrase and with three, twice.
- (4) The table of finding 7, and the same with 40 rows with the reads counted, on both trees.

### Step 5as

- (1) Put back alone: the eight of the line.
- (2) and (3) 21 things left running by each of a test with a page, with a context, with neither and with a browser of its own, one that is skipped on the way, fails, ends itself and is retried: lines, flows, calls to a service that is counted, loops of a line and of code, a lock, a log block, conditions, saves to the test and the run, a password, a background run and a cleanup that each leave one more. Each to act 0.4 s later, with a test after it that counts what is done on its page and stays 1.4 s. And four kinds of trigger, one with a delay.
- (4) A page of `describe.serial` made in `beforeAll` and used in `afterAll`, with a flow, a cleanup and a background run on it, and a worker's fixture that runs steps as it is made, used and put away.

### Step 5at

- (1) Put back alone: the ten of the line. `partsHeld` without the kind's `check` fails `tables.test.ts` alone.
- (2) Each part of each definition PlayBlocks ships given again as it is, with `above: true`, 144 kinds of part at once each: the grammar is the same. Then other words, tags, needs, forms and spellings: 824 of the 827 example lines that read alone read as they did, and the other three hold a slot whose list begins with another word. Two projects, one that gives 430 words, templates, tags, states and types again, one 157 blocks, styles and commands: `check` takes both, and the random lines of 5aq and the downloads of 5aw run there as they do elsewhere.
- (3) 48 keys written in ways of one's own, in six menus and the three that are the palette's alone, pressed on the canvas and in a field; 20 presses as other keyboards send them.
- (4) A page that repeats what is typed in its text, its title, its console, its address and a second field, in two pieces. Each reply is held against that of a password that begins like no word.
- (5) A test folder, two projects with folders of their own, two web servers, a snapshot folder and its template, style sheets, a set-up and a tear-down, a tsconfig with paths, a reporter and saved states, each by a relative path: run twice under each command.

### Step 5aw

- (1) Put back alone: the ten of the line. Six are caught by the unit tests and the others by `waits.e2e.ts`; `stopListening` that stops nothing is caught by the unit tests alone.
- (2) 50 things to wait for, 43 of which the grammar reads, each with and without `or 1 second`, in a test and on a session, on a page where it is so from the start, after half a second, and never: how long the wait took, how it ended and what it gave.
- (3) 49 lines on a page that brings files and answers late, out of order, twice under one name, as a field is typed into and while the phrase in front still runs; each with the listeners on the page before and after. The same on the tree before the step.
