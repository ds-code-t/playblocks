# Step 3u: the second passes of steps 3e, 3j, 3l, 4c and 5a

Chat `pass-3u-1221`, 2026-12-21. This chat built none of what it checks. It proves the lines under "Second pass" in `docs/open-items.md` for steps 3e, 3j, 3l, 4c and 5a, by running the program as each line says (held call 57), and changes nothing but this page.

The tree under test is main at `2ef66455` (code of `ace75447`), on Linux with the installed Chrome, Node 22.24, two cores. While this ran, steps 3q and 3t-1 and the second half of 3l landed; that half was proved on `e9f28915`, and the main case of findings 1 to 9 was run again there and stands, but for what a finding says is mended. Each put-back was made alone in a scratch copy, run, and taken out again. Pages and projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows; what is said of an app's window rests on `src/steps/oneanswer.e2e.ts`, which passes.

## The answer in short

| Line under "Second pass" | Result |
| --- | --- |
| Step 3e, a step's own cost | Clean. No stale answer in 45 ways of changing a page between two checks. Two guards have gaps (finding 12) |
| Step 3j, labels, a `\|` after a name, masking's menu, a file's key | Not clean. (1) and (3) hold. (2) holds but for a run, which types the reference (finding 6). (4) fails twice (findings 3 and 4). (5) holds as written, not for a key with a comment beside it (finding 7) |
| Step 3l, a word nothing gives a meaning, `immediately`, a condition on a kind of value | Not clean. (2) to (5) hold. (1) fails for two kinds of word, and six kinds are still dropped (finding 5) |
| Step 4c, a test for every template and word | (1), (2) and (3) hold. (4) does not: some checks of four of the ten tests cannot fail (finding 9). Trying them found findings 1, 2 and 8 |
| Step 5a, what a whole task costs an agent | (1) and (2) hold. (3) holds for the four page tasks, not for the failed run (finding 10) |

Step 3e's line can be struck; the others cannot. Findings 1, 2, 4, 5, 6 and 8 are steps that pass and do the wrong thing, or a check that holds and should not. Finding 3 belongs with step 3w, which mends the same title in Playwright's report. None of the others is in a step of the plan.

## Findings, most important first

### 1. A step presses another icon's button, and passes

When no button on the page is known by its words or its icon's name, an icon type is matched by its drawing, and the match is far too easy. Each page here holds only the buttons named, their icons drawn without a name, as an app that pastes its SVGs has them:

| On the page | The step | What it pressed |
| --- | --- | --- |
| a bell, a minus | `click the Delete Button` | the bell |
| a bell, a minus | `click the Close Button` | the minus |
| a download icon | `click the Upload Button` | the download icon |
| a plain circle, its label "Panel" | the Delete, Pause, Stop, Settings and Print Button | the circle, each time |

`ensure the Upload Button is visible` holds on the download icon too, and `ensure no Upload Button is visible` fails. With both icons on the page, `click the Download Button` stops: 2 elements match.

The cause: `pictureOf` in `src/snapshot/wordsfirst.ts` takes the first shipped drawing that overlaps the icon by 62%, and looks only at the drawings of the type asked for. Of the 296 drawings PlayBlocks ships, 101 pass that test for another meaning as well (most info, help, error and success drawings for each other, download for upload, minimize for close). It goes against "scores every candidate and never takes the first fit". Comparing an icon with every meaning's drawings, taking the best one alone and saying "could be either" on a near tie, would mend it.

### 2. A step whose description has a comparison in it acts on every match

`the` takes exactly one and `a` the first (Dan, 2026-12-21 08:38). With two Go buttons, and two rows whose cells hold 5 and 7:

- `click the Button equaling "Go"` presses both, and so does `click a Button equaling "Go"`.
- `click the "Edit" Button in the Row with a Cell that is greater than 4` presses the Edit button of both rows.
- `save the Button equaling "Go" as "s"` keeps the first and says nothing.

The same thing named without a comparison stops: 2 elements match. It reaches every description only the evaluator reads; the reading holds the article, and nothing asks it. On `ace75447` it was so for every `of` as well (`click the "Edit" Button of the "Team" Table` pressed both, and a check with `is "y"` and one with `is not "y"` both held); step 3q mended that part.

### 3. A masked password with punctuation in it stands whole in the record

Typed with `{{$mask("…")}}`, or saved with `kept secret` and typed, in tests that pass:

| The password | `record.json`, `log.jsonl` and the project library hold |
| --- | --- |
| `pa"ss`, `xK(9q;Z=2,m"w`, `12 34 56 78`, `a1,b2;c3=d4` | all of it, every time: `Type "xK(9q;Z=2,m"w"` |
| `ab"cde12`, `Hd\82"mz` | a piece of it: `Type "ab"******"` |
| `hunter2-pw` | nothing |

The reporter runs in a process of its own and knows a secret only by hashes: of the whole, and of each piece of 3 letters or more between spaces, quotes, brackets, commas, semicolons and equals signs (`WORD` in `src/records/events.ts`). It looks for pieces, so a secret whose pieces are all shorter is never found. The text it misses is Playwright's own title of the typing. A `PLAYBLOCKS_SECRET_` variable is masked, since the reporter reads it itself. Step 3s found the record clean, quotes included (its page, finding 3): its secrets each had a piece of three letters. If step 3w gives the keys of a masked value in a way Playwright does not title, this goes with it. A test for it needs a secret with no such piece.

### 4. Masking a value from the menu can change what the step types

A password of the line's own, `Pq"7\z{{memo}}'x!`, with nothing saved as `memo`:

- As written, the step types `Pq"7\z{{memo}}'x!`, and the log warns that a reference is unfilled.
- After "Mask this value", it types `Pq"7\z'x!`. The braces and what is in them are gone, with no warning, and the test passes.

It is so in every function: `{{$mask("a {{nope}} b")}}` and `{{$uppercase("a {{nope}} b")}}` put nothing where the reference stood, `ensure {{$mask("a {{nope}} b")}} is "a b"` holds, and `unresolved: 'error'` stops none of them. With `memo` saved, both type the same. The principle says that nothing fails while text is built, and that it fails where the value leaves PlayBlocks, naming each unfilled reference.

### 5. Six kinds of word are still read as if they were not there

A word of each kind was added to a project's `grammar.json` with no meaning. An adverb, a state, a comparing word, a place word, a how-many word, a verb and a mode word are refused by name, wherever they stand. These are not:

| The line | What it does |
| --- | --- |
| `ensure heavier than 3 Rows are visible` (an order word as a count) | holds on 3 rows, with 0, 3 and 9 alike |
| `wait for 900 fortnights` (a unit) | waits 900 milliseconds |
| `ensure no Gizmo exists` (a type nothing says how to find) | holds always |
| `pass the test quietly`, `run "Checkout" at leisure`, `track "1" under "o" that was lost` | the plan is the same as without the words |

The order word is refused as a claim (`is heavier than 10`), so the fault is where a count is read.

**The guard.** `src/steps/meaning.test.ts` says it tries each kind of word, and it has no how-many word and no order word. With `meansNothing` made to say nothing of one or of the other, it passes, and so do all 390 unit tests of `src/steps`, `src/backbone` and `src/lexicon`. Each of the other kinds fails it, as the line says.

### 6. A reference that cannot be read is typed, braces and all

`{{a.b | upper}}` gets the same words from `resolve`, `check`, `hints` and `parse`, and the hint says "This step cannot run". It runs: `enter`, `set`, `paste`, `select` and `navigate to` take `{{env:HOME | upper}}`, `{{secret:CARD | upper}}` and `{{a.b | upper}}` as unfilled text, type them as they stand and pass, with a warning in the log. `save`, `ensure`, `if`, `log`, `click`, `press` and `track` refuse the same reference, and `enter` refuses the one with `key:`. The judgment call says that the run refuses the step. A reference nothing fills may be the data's fault; one that cannot be read is the line's, and `unresolved` need not cover it.

### 7. A key is renamed in the tests and not in its file

`keys.rename zed zap --apply` on a file that says `$key: zed # the party` changes `{{key:zed.key}}` in the test, leaves the file as it is and answers ok; the test then fails with "nothing to run called zap". The same for a file on one line, `{"$key":"zed","key":"J-1"}` or its like in YAML. For the one-line JSON file the dry run even names it as the entry to change. The only sign is that the answer to `--apply` has no `entry`. Written on a line of its own, bare or in quotes, in YAML and in JSON, it is renamed, and a field called `key` never is.

### 8. In a check, `the` takes the first of several without a word

`click the Cell in the "Team" Table` stops at four cells. `ensure the Cell in the "Team" Table is "Ada"` holds because the first one is, and `… is not "y"` holds although another cell is `y`. The definition says "exactly one must be found", and Dan's answer that two that fit stop the step names no exception; `src/steps/articles.e2e.ts` tries no check. If a check is meant to differ, that is a call for Dan's list.

### 9. Checks of the demo's tests that cannot fail

Ten tests of `every-word` were drawn at random and the page changed against each of their checks, about 60 changes in all. These still held:

- **`the buttons of a player and of a window`:** with the icon's word changed, `click the Pause Button` and `click the Stop Button` press the button called Panel (finding 1). Of the 31 icon buttons of `S62`, ten are found on that page with every icon's word gone. The line after each click, which says what was pressed, does fail.
- **`icons that show a state`:** the Warning Icon near "Stock" may stand four rows further down, or be gone: since step 3t-1 the one in the list below it answers. `near` reaches 300 px. `in the List Item containing "Stock"` would say what is meant.
- **`tables: a Grid, its Header Row …`:** `the Header Row of the Grid does not contain "10"` held with 10 in it. Step 3q mended this.
- **`a picture with room around it, and a page like the one kept`:** a changed price or colour is still "alike", since 70% is enough. That is the setting; the test shows only that another page is not alike.

### 10. The failed run is not measured as an agent would read it

- **The picture way is told the answer in words before it opens the picture.** `runs.window --at failure` says `appeared: generic "Card declined"`. The 1,261 tokens of the picture that follows are three quarters of the way's 1,684 and buy nothing.
- **No reply names the outline's and the glance's next call.** `runs.summary` ends with `next: runs.summary --run <run>`. The guide names `glance --run`; it names `snap:<run>.failure` for a picture, not for `snapshot.outline`.
- **The guide's own first calls miss the answer.** `runs.summary --run` and `runs.cause`, on this very run, say nothing of "Card declined", and give as the first signal `console-error … 404`: the browser asking for the site's icon by itself. `src/watch/watch.ts` leaves that request out of an agent's flags ("never the page's fault"); a run's signals count it. With an icon on the page, the signal is `blank-screen`, as wrong (step 3n, finding 12).

A task whose way is those two calls would show it in the baseline.

### 11. A failure says that a name is not on the page, and it is

On a page with a column titled Price and a button called Price, `click the "Price" Link` fails with `Did you mean "Quarter Price"? Nothing on the page is named "Price".` The same for `ensure the "Q1" Row Header exists` beside a cell that says Q1. The likely mistake is the type, which the message then hides.

### 12. Small points

- **Not guarded:** the page is not read again after a scroll (`scrolledTo` in `src/steps/pagefind.ts`). Always answering no there fails no test: the big page's clicks take 1.7 s in place of 1.2 s, under the limits. The kept read itself is guarded (`src/steps/capture.e2e.ts`).
- **The boundary check** finds `newCDPSession(` as text. `context.newCDPSession.bind(context)` and `browser.newBrowserCDPSession()` pass, uncounted.
- **The label check** does not know the words builds are named by now: `// step 3e left this`, `// finding 3 of the second pass`, `// oi-25 asked for it` pass, and so does an id in a skipped test's reason held in a variable. One test's name in the demo carries a step's number (`step 6a.2: …`), as step 4c decided.
- **A verb's menu that waits more than two seconds** for the grammar opens with every verb as if it fitted, and stays so. The right-click menu greys its item, as the judgment call says for both.
- **A failed check of two texts reads as its opposite:** `ensure "a" is "b"` fails with `"a" is "b"`.
- **`near` goes by the middles of the boxes.** A button is not near the text of its own list item, where the item is as wide as the page, and is near a word nine rows above it.
- **One template is run by no test:** `when.phrase` is only read, in a unit test. It works. Every other template and word stands in an end-to-end test.
- `{{a.x\|y}}`, a `|` written for a path as it is for a source, is told to become a reference that finds nothing.

## Each line, as run

### Step 3e, a step's own cost

- (1) By search, as the line says; the four `frameElement()` left are the reader in the page and `refs.ts`. `newCDPSession(` put into `src/watch/feed.ts` is refused, naming `own`.
- (2) A page that counts `addEventListener`, `attachShadow`, `getAttribute`, `getBoundingClientRect`, `querySelectorAll` and each new `MutationObserver` sees none of them from two checks, one of them on a button inside a frame of another site; a click adds Playwright's own listeners. The second and third check of a still page have no `read`; after `profile({ visibility: … })` the next one reads.
- (3) `it` after a click was tried ten ways: moved at once and later, drawn anew alone, with its list, late and in another order, moved with a twin left in its place, renamed: each acts on the same item; removed: the step says so. After a drag, `it` is where it was dropped.
- (4) The five that must ring do, each naming its text; the scroll, the two buttons that change nothing to read and the typing ring nothing.
- (5) Each layer, written, set, unset and removed while a test ran, is in force at the next line: the root profile (also with a file of the same size), a variable, a named profile, one inside it, a block. Seven kinds of late change (late, closed and nested roots, an ARIA property, a style rule) that come 0.7 s and 3.5 s in are each seen within 0.7 s.
- (6) It passes. PlayBlocks' own work in a click: 1.2 s, and 3.0 s with both put back, 2.6 times as long, with 81 to 111 DevTools calls in place of 38 to 50.
- Beyond the line, since a kept read that is out of date would be a wrong pass: a check that holds, a quiet change, the same check again. Twenty-one changes by script (`checked`, `value`, `selectedIndex`, focus, style sheets inserted, switched, disabled and adopted, a popover, closed roots …), nine by CSS alone, twelve in frames of the same and another site, three of the window and its media: 45 of 45 were seen at once.

### Step 3j, labels, a `|` after a name, masking's menu, a file's own key

- (1) All ten are refused, with file and line. What is not: finding 12.
- (2) The four references and what replaces them, in `resolve`, `check`, `hints` and `parse`: the same words, and each replacement resolves. In the Workbench the eight chips are ringed half a second after the file opens, and each loses its ring when it is mended. A run: finding 6.
- (3) With answers held back half a second it is as the line says. With three seconds: finding 12.
- (4) Findings 3 and 4. The words come back as they were, with one backslash fewer, as the call says.
- (5) `{{keyed}}` gives `key` with the rest, and a file with both `$key` and `key` keeps them apart. Finding 7.

### Step 3l, a word nothing gives a meaning; `immediately`; a condition on a kind of value

- (1) Finding 5. `read` without `unmeant` fails four of the six tests.
- (2) Forty lines, on a state told by a type of a selector file and by one made in `blocks/`, and on an adverb made there: `it`, `every Element that is not archived`, `if`, a count and a filter answer as each type says; of a Button and of a type that does not tell it, the line is refused, or the step stops where the type is known only then.
- (3) `check` refuses eight lines of the demo, each written to be refused and none for its meaning; in a project whose `blocks/` defines an adverb, none that uses it.
- (4) Twenty-four lines: a click, a hover, a double-click, typing, a scroll, a drag, a check, `if`, `verify`, `try`, an ordinal and `every`. Each looks once, under 1.3 s with a limit of 5 s, and the phrase after it waits. `the "Late" Button is immediately visible` is refused, before a state the word has no place.
- (5) Six kinds of value in 54 lines, and ten on a label, a value, an error, a warning and an attribute: each holds, and fails once the page is changed against it.
- Eighteen `grammar.json` files with a fault: sixteen are refused, naming the entry. A selector that is none is left for the step, as the call says; a meaning given to a word that is not there is taken in silence.

### Step 4c, a test for every template and word

- (1) An adverb and a verb added, and `scroll left` taken out or put in a comment: refused by name each time. `is` counts by `is` and by `was`.
- (2) It passes three times running (105 to 130 s). A `test.fail` whose fault is mended (the bar given its number) fails the run.
- (3) The 33 marked tests that failed on `ace75447`, each read in its record: every error is the one the test's name tells.
- (4) Finding 9.

### Step 5a, what a whole task costs an agent

- (1) It passes three times running, and on `e9f28915`. The fingerprint on each line: 260 to 307 tokens, naming the three replies. 400 lines: 4,030 to 5,556. No `clickable` line: two answers lost. No `!` line: four.
- (2) A task and a way taken out each fail, by name.
- (3) The four page tasks were made by hand, each way: every call follows from what that way was told, a reply with the glance off tells nothing of the page, and the pictures show their answers. That the glance over 500 rows names no table is known (step 3v). The failed run: finding 10.
