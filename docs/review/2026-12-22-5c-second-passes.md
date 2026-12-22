# Step 5c: the second passes of steps 3t-2, 3x and 4b

Chat `pass-5c-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for these steps, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `1515665b`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of every finding was run again on main at `89ada690` (steps 3t-3, 5d, 6d-1a and 6d-2 in it) and stands. Each put-back was made alone in a scratch copy, run, and taken out again. Pages and projects are this chat's own, made as `freshProject` makes one, with noUiSlider, Material UI and Radix for real component libraries. Nothing ran on Windows; an app's window is the recorded one (`PLAYBLOCKS_UIA_FIXTURE`). Step 5d joined this step while it ran and is not in it; 3t-3 is step 5j's.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 3t-2, lines that did something else than they say | Not clean. (1) and (4) hold. (2) holds for every combination on one page, and fails with a second browser or an app in front (findings 1 and 2) and for a `try` inside a `verify` (finding 3). (3) holds but for a Material UI slider (finding 6), (5) but for a tab that closes while a step waits (finding 9) |
| Step 3x, the rest of what pass 3s found | Not clean. (1), (3), (5), (6) and (7) hold. (2) fails for a secret cut by a tag in a text drawn in capitals (finding 4), for a button made of an `<input>` and some placeholders (finding 7), and for names only a screen reader hears (finding 8). (4) fails for the first click after `open` (finding 5) |
| Step 4b, Entries and business entities | (1), (2), (4) and (5) hold. (3) holds for everything counted of an entity; the runs list itself counts a run twice (finding 9) |

No line can be struck as it stands. Of 4b's only the runs list is left. Findings 1 and 2 come first: such a line acts in the wrong browser or place, and passes. None of the findings is in a step of the plan.

## Findings, most important first

### 1. With a named browser in front, a line's nested steps and its conditions run in the other browser

Two browsers, the test's own in focus (its first cell says Ada) and "Alice" (Kim, Lee, Max). Each line has `save the 1st Cell as "c"` nested under it:

| The line | It should give | It gives |
| --- | --- | --- |
| `in the "Alice" Browser, in the 2nd Row:` | Lee | Ada |
| `in the "Alice" Browser, 2 times:` | Kim Kim | Ada Ada |
| `in the "Alice" Browser, try:` | Kim | Ada |
| `try: in the "Alice" Browser:` | Kim | Ada |
| `in the "Alice" Browser, if the 1st Cell is "Kim":` | Kim | nothing: the condition looks at Ada |

Nothing fails: a click there presses a button of the other user's page. Of 210 lines made of a browser and two more words (an opener, a loop, a condition, a mode word), whole or one word a line, 66 run in the wrong browser. The condition is wrong on one line too: `in the "Alice" Browser, if the 1st Cell is "Kim" then save the 1st Cell as "c"` saves nothing. Right are `in the "Alice" Browser:` with the rest on lines of its own, and `in the "Alice" Browser, for every Row:`.

After `in the "Alice" Browser:` with steps under it, the test stays in Alice's browser: the next line acts there. After the same on one line, and after `in the "Orders" App:` with steps under it, it is back where it was.

The cause: the binder writes the browser on each phrase (`inBrowser`, `src/steps/bind.ts`), and the runner reads it for a phrase and for `for every` alone (`src/steps/run.ts`): not for a condition, a loop of times or a mode word, and not for the place the nested steps get (`colonPlace`).

### 2. In an app, nested steps after an `if` lose the app or the row

| The line, with `save the 1st Cell as "c"` nested | It should give | It gives |
| --- | --- | --- |
| `in the "Orders" App, if the 1st Cell is "Bread":`, the browser in focus | Bread | Ada, of the page behind it |
| `in the "Orders" App, in the 3rd Row, if the 1st Cell is "Eggs":` | Eggs | Ada |
| `in the 3rd Row, if the 1st Cell is "Eggs":`, the app in focus | Eggs | Bread, the window's first |
| `in the 2nd Row, 2 times:`, the app in focus | Milk Milk | Bread Bread |
| `2 times, in the 2nd Row:` under `in the "Orders" App:` | Milk Milk | Milk, then `nothing matches ref=n19 >> Row` |

An `else:` at the end does as the `if`. 22 of 420 lines fail so. The same lines on a page are right: all 162 pairs in both ways of writing, and 900 of the threes picked at random, in four ways of writing, against a model of this chat's own. The shipped test has `for every Row, if …:` in an app, which works.

The cause: `colonPlace` asks the line's last phrase alone where it is. An `if`, an `else` and a loop of times are in no app, so the nested steps get the page or the whole window; and a second pass looks for its row inside the row of the first.

### 3. A `try` inside a `verify` fails the test, and a `verify`'s name does not say why

- With `ensure "a" is "b"` under `try:` under `verify:`, and in `verify: try: ensure "a" is "b"`, the test ends failed: the check that was only tried counts as a soft failure. `try click the "Nope" Button` in the same place does not. Where a loop stands in the `try`, it goes on after the failure instead of ending.
- After `verify as "n":` with a check under it that fails, `{{n}}` is false and `{{n.$error.message}}` is empty; with a click under it that fails, it says why. `try as` and `ensure as` say it for both. The call says that the name tells why.

One cause: under `verify` a check notes its failure itself and throws nothing (`softFail` in `src/steps/outcome.ts`), so no word nearer to it, and no name, hears of it; `try` does not switch that off for what it covers.

### 4. What is left of a secret in the files

- **What stands in a card or one-time-code field.** `diagnosis/ax.json` of any failed test holds it whole (`4111 1111 1111 1111`, `482915`), in the record and in the test's output folder. The other files of the record hide such a field, and `docs/principles.md` says its value is never recorded. A masked value typed there is hidden by its letters, so it shows again where the page writes it in groups. The browser's tree has the value as a text of its own under the field (`src/steps/axtree.ts`).
- **A piece of it, where a style draws capitals.** A page that repeats a typed secret in three parts (`qzjx<b>vkwb</b>gyhp`) leaves the middle one, whole: with no style, in the name of the picture `appeared: generic "vkwb"` and in the watch's rows in the test's own output folder; with `text-transform: uppercase` or `capitalize`, in `log.jsonl`, `record.json` and the project library too. Step 3w's call says that each piece goes, where the pieces touch.
- **For Dan, a call of step 2f that is worth another look:** a secret the page's own script writes another way (in capitals, in groups of four) is "a text of its own" and is not masked. Fields that do this to what is typed are ordinary ones: licence keys, vouchers, IBANs, plates. There the secret stands whole in 8 files of the run, the log and the kept pages among them. My recommendation: what the field holds that a secret was typed into is that secret, however the page rewrites it.

### 5. The first click after `open` is told without its answer

Over MCP, a page whose button goes off for 300 ms and then says "A declined":

| Before the click | The click's reply |
| --- | --- |
| `session_start`, or a click on the same page | after 400 to 500 ms, `! new … "A declined"` |
| `open`, then `snap` or `glance` | the same |
| `open` alone, or `open` and a check that holds | after 100 ms, `(loaded again)`, the button off, and nothing of an answer |

So an agent that knows the page and opens it to try its line is told nothing of the message. The cause: the glance compares with the page last shown to the agent (`before` in `src/agent/sessionglance.ts`), which is the one before `open`; the page then counts as a fresh one, and a fresh one is not waited for (`waits` in `src/agent/glance.ts`), though the call itself read the page before it clicked. All else of (4) holds: a button off, one that says `Working…` or `Saving...`, `aria-busy`, a bar, a ring turned by a style; a button that goes off for good is told in 0.6 s.

### 6. A Material UI slider cannot be set

`set the "Volume" Slider to "80"` on its Slider, plain, with two thumbs or upright: `is hidden (clipped to nothing): a person cannot see it to set it`. Its `role="slider"` is an `<input>` the library hides by clipping, laid over the thumb a person sees. Right are the browser's own sliders, upright, from right to left, in tenths and in steps of 500; noUiSlider with two thumbs and upright; and Radix with two thumbs. A number between two stops, or past the other thumb, is refused with both numbers.

Material UI's date field cannot be filled either (`is transparent (opacity 0)`): the parts a person sees are elements of the page, and the field is a hidden one behind them.

### 7. What a button or a field says, where a style draws other letters

- **A button made of an `<input>`:** `save the "RESET FORM" Button text as "t"` keeps `reset form`, as the markup has it, so the name saved finds no button, and `text is "RESET FORM"` fails. And `ensure the "Send it" Button is "Send it"` fails on any `<input type="submit">`, with no style at all: `is "", not "Send it"`. Its name and `save the "Send it" Button as "b"` are right.
- **A placeholder styled by `::placeholder`** is drawn as FIND A SHOP and named `find a shop`; one styled by its field's own style is right.
- **A text area with a placeholder alone** is named by `snap` as the markup has it (ANY NOTES), where the page shows, and a step takes, `any notes`. The outside reader calls it nameless and asks the browser (the rule for a field with no name in `src/driver-browser/domsnap.ts` counts a placeholder for an `<input>` only).
- **`::first-line`** in capitals reads as the markup has it.
- **A saved Dropdown gives its label:** after `save the "Colour" Dropdown as "c"`, `{{c}}` is `Colour`, and `ensure the "Colour" Dropdown is "{{c}}"` fails. With `value` it is what is chosen. No style is needed for it. Step 6a.2 holds the same of a Checkbox.

### 8. Names `snap` and the glance give that a step refuses

- **A name only a screen reader hears.** `snap` says `button "Close"` for `<button aria-label="Close">×</button>`, `link "Read more about bikes"` for one that shows `Read more`, `textbox "Quantity"` for a field with an `aria-label`; the step refuses each, as human mode has to. In a test the failure says that the name is only under the hood; on a session, where the agent took the name from the reply before, it says `nothing matches Button "Close"` and no more. Either the outline marks such a name, or it gives what shows.
- **Another field's label.** For `<label for="a">City</label><input id="a"><input placeholder="ZIP code">` on one line, `snap` names both fields City (`(label n287 0.77)`) and does not give the placeholder. The step reads it right: `the "ZIP code" Textbox` is found. The search for a label by its place leaves out only the texts it has given itself, not the labels that say whose they are (`usedLabels` in `src/snapshot/snapshot.ts`).
- **An alert with no words.** `<p role="alert">Not saved: quota</p>` is `alert` in `snap` and in a kept page's outline, with no word of it; a `status` has its words. The loose words of a dialog beside its buttons are not in the outline either. The glance of a page that opens with an alert does not name it.

### 9. Small points

- **The runs list counts a run twice** that is in two loaded indexes (`?src=`): "5 runs" and five rows for three. `src/dashboard/README.md` says that rows are merged. What is counted of an entity is right.
- **`in the 2nd Browser, …`** reads, passes `check`, and never works: `nothing matches Browser #2`. `switch to the 2nd Browser` and `close the 2nd Browser` do.
- **`for every Row:` whose steps switch to another tab and stay there** runs its second pass on that tab's page, and not in the 2nd Row.
- **`wait for 1 second` in a tab that closes itself meanwhile** fails with `page.waitForTimeout: Target page, context or browser has been closed`. A wait for time needs no page.
- **A date field whose page puts its own value back a moment after each key** took year 0007 for 2027 in some runs, and the step passed. The parts are read once more after typing, for empty ones alone; compared with what was given, this would stop.
- **`npm run check:page-words`** refuses SQL over the entities with `FROM` or `JOIN` right in front of the name, and not in a list (`FROM runs r, entities e`) nor put together from pieces.
- **A step after which nothing was kept, before a check:** `snapshot.outline snap:<run>.st2` says that something else acted on the page before one was kept again, where the step after it is a check. For a step the run does not have, the reply names the run's steps, not pointers.
- **A button whose words become a drawn ring alone** is told at once, as `button "top centre of the page" (guessed from where it is)`, and its answer is not waited for.
- **`select "red" from the "Colour" Dropdown`** works where the page shows RED, and `ensure the "Colour" Dropdown is "red"` fails.
- **`src/records/signals.ts`** says in two comments that the step's quoting rules let single quotes ignore case.

## Each line, as run

### Step 3t-2, lines that did something else than they say

- (1) The seven files pass, and the demo's five specs (96 tests). None of the names that went is in `src`, `scripts`, `guide` or `examples`; the refusal of a plural stands in `src/steps/tally.ts` alone.
- (2) Ten words (two openers of a table, three of a row, a loop of times, two conditions, `try`, `verify`) in every order that makes sense, two and three deep, on one line and one word a line, against a model: 1,062 lines on a page, all right. 420 in an app: finding 2. 210 with a named browser: finding 1. 966 with a failing step under a mode word: right but for finding 3; `verify` goes on after each failure, however the lines are cut. Twelve with a tab switched to or an app left inside them: finding 9; the focus after them is where the last switch put it.
- (3) 33 lines in four languages (`en-US`, `en-GB`, `de`, `ja`): `min`, `max` and `step`, a time in seconds and in quarters, a date and time, a month, a week; a field that writes its value back at each key, one that puts the slashes in itself, a frame of another site, a closed shadow root. All take their value, or say what they cannot hold. A date takes 0.2 s.
- (4) Ten tests. `expect.soft` of Playwright's own and both kinds before it: passed, no error in Playwright's JSON and JUnit reports, and the record's log says how many. After a retry: flaky, its second attempt passed. In a test marked `test.fail`: passed, which Playwright reports as an unexpected pass, as for `pass the test`. A soft failure after it fails the test.
- (5) Eleven tests on a page that opens tabs at once, late, two at a time and one that is gone again, with pop-ups that close themselves and open more: right but for finding 9.

### Step 3x, the rest of what pass 3s found

- (1) The six unit files and the five e2e files pass; each of the five put-backs fails its guard. For the last passes it is `pages.test.ts` that fails, for `seen.waits` it is `glance.e2e.ts`.
- (2) A page of 55 names in seven ways of styling, with a frame, an open and a closed shadow root: each name from `snap` used in a check and in a click or typed into, some 20 things saved and compared. Findings 7 and 8. A secret repeated in 20 places, whole and cut, at three densities, passing and failing, in 330 files: whole in none; finding 4.
- (3) `fp:` is the same in `snap` and in the outline of its file on all 18 everyday pages and three of this chat's own.
- (4) Finding 5. (5) Four passes and a run that fails at its last step: what the passes had there is told, in the golden run's name once one is marked, and no row of one run alone. (6) Eleven pointers: refused with why, but for finding 9's small point; every page they offer opens. (7) A client gone at once, after 5, 40 and 200 ms: exit 0 and nothing on stderr.

### Step 4b, Entries and business entities

- (1) By search, `src/dashboard/entities.ts`, `indexer.ts` and `site/search.js` alone. The SQL put back is refused in three page scripts, and so is an export nothing imports; finding 9 for its gaps.
- (2) Seven runs: two accounts in one step, one outside every step, one tracked, the same one twice in a nested step, ids with `=`, markup and accents, hooks, a retry, a test that is to fail and one that is skipped. The dashboard's flip book, the run page, the Entities page, `entities` and `runs.window` name the same uses in the same order, and so do the Workbench's flip book and a built site's for the run that failed; each row opens at its moment. A nested step is told by its own title in the flip book and by its whole path on the run page.
- (3) Finding 9; the counts of entities, tests and failures do not double, and a run only the copy has opens in the copy's flip book.
- (4) 20,000 runs and 100,000 uses, of 25,000 entities, of 100,000, and with one used by every run: 1.1 to 1.7 s to open; Find and a kind's button 45 to 116 ms; the entity of 20,000 runs opens in 1 s.
- (5) 18 runs whose message comes 0 to 900 ms after the click, and 12 where it comes as the failure is caught: all boxes in each.
