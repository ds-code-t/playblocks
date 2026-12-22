# Step 5u: the second passes of steps 5k and 6c-1a

Chat `pass-5u-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5k (a line runs where it leads) and 6c-1a (one definition to a file) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `b96305b6` (steps 5g, 5m and 5n in it), on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of each of findings 1 to 10 was run again at `9e1783cb` (step 5l in it) and stands. "Before step 5k" is `5511e7bb^`, built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, served from this machine; "Alice" is a second browser with two tabs; the app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5k** (1) the guards and the four put-backs | hold: each put-back fails `colonplace.e2e.ts` on the line it breaks |
| (2) by search | holds |
| (3) three and four words deep, moving on, failing, with a trigger, a flow and a loop between | 1,200 lines made at random: 1,192 right, the other 8 are finding 9. With a trigger the test is not back (finding 1); a `try` can be lost (finding 4); one way back to an app is missing (small points) |
| (4) a phrase with a browser of its own | the Dialog, the download, the request, the name, the picture and the kept page are that browser's. A comparison with a thing over there is not (finding 2) |
| (5) `else` | 800 lines made at random, 189 of them written over several lines: all right. The Workbench draws the regions right, and the marks of a run wrong (finding 10) |
| (6) refused on a live session | holds, over `npx playblocks step` and MCP, for every line the reader knows to lead away (not those of findings 2 and 8) |
| **6c-1a** (1) by search | holds in the folders the line names; one reference page still teaches the old way (small points) |
| (2) one definition of each kind | not clean: findings 5 and 8 |
| (3) `above`, `while`, a nested profile | hold for a shortcut; over a word, `above: 'PlayBlocks'` does not bring PlayBlocks' word back (finding 7) |
| (4) a step and `check` say the same of a bad file | holds for the five sorts the line names, but for one clash that names no file (finding 6); other mistakes are told by nobody (small points) |
| (5) a verb with a way of three lines | holds, on a page, in a loop, in a condition, in an app, in another browser and in a flow |

Neither line can be struck. Findings 1 and 2 come first: a step that acts in the wrong browser and passes, and a check that cannot fail. Finding 3 is a password in clear in an ordinary run. Findings 1, 2, 4, 8 (its first part) and 9 are so before step 5k too: that step did not make them, its line only led here. None of the findings is in a step of the plan.

## Findings, most important first

### 1. A trigger that fires in another browser loses the test's own

A test with a `whenever` line, any one, and a second browser:

| The steps in the `whenever` block | After them the test should be in | It is in |
| --- | --- | --- |
| `in the "Alice" Browser:` with a step under it, with `whenever a step ends, log "x"` | its own browser | **Alice's** |
| the same with `whenever the page loads, log "x"` | its own | **Alice's** |
| `switch to the "Alice" Browser`, a step, `switch to the 1st Browser`, with `whenever a step ends, …` | its own | **Alice's**, and `the 1st Browser` is Alice's page from then on |

Every step after it runs on the wrong page and says nothing. The same with no trigger: after `pb(line, { page })` with a page of a context of the test's own making, `the 1st Browser` is that page, and the test's own is on no list.

The cause: a trigger's step runs as `pb(sentence, { page })` with the page in front (`src/steps/run.ts`), and `registerTestSession` (`src/steps/session.ts`) takes any page it is given for the test's own: it makes a new session under the key `main` and drops the old one. `comeBack` then finds that the browser it came from is not open. My recommendation: only the `page` fixture registers the test's own browser; a page passed on purpose is looked up among the sessions there are, and one that is in none gets a session of its own, beside the others.

### 2. A comparison with a thing in another browser or app cannot fail, or cannot hold

The browser or app of what a check is about is heeded; that of what it is compared with is not (`placedIn` in `src/steps/bind.ts` asks the subject alone). It is looked for as a place on the page, and nothing is found:

| The line | What is so | The answer |
| --- | --- | --- |
| `ensure the 1st Cell in the "Alice" Browser is not the 1st Cell in the "Alice" Browser` | false | **holds** |
| `ensure the 1st Cell is not the 1st Cell in the "Orders" App` | can never be told | **holds**, whatever stands there |
| `ensure the 1st Cell is the 1st Cell in the "Alice" Browser` | can never be told | fails, `it holds for 0 of 1` |
| `if the 1st Cell in the "Alice" Browser is the 1st Cell in the "Alice" Browser, …, else …` | true | **the else runs** |
| `ensure the "Nope" Cell or the "Kim" Cell in the "Alice" Browser is visible` | true | fails |

`check` passes each, and a live session answers the second with ok. Comparing what two browsers show is what a second browser is mostly for. My recommendation: read the other side where it says it is; until that is built, refuse the line as it is read.

### 3. A password typed from a plain value stands in clear in the record

Seen on the way. `enter "{{acc.pass}}" into the "Password" Textbox`, with the value in a data file and an `<input type="password">`, on a passing test:

- `log.jsonl` and `record.json` hold `Type "wm3yy92jj" (…/gesture.js:115)`, the title of Playwright's own step, and so does the test's events file.
- The same for a field that a project's `secret field` names.

`docs/principles.md` says that what stands in a password, card or one-time-code field is never recorded. Step 5l makes it a secret once a step reads the field; typing into it should do so too, before the first letter is sent. It stands at `9e1783cb`, with step 5l in it. Nobody typing a masked value or a `{{secret:…}}` is affected.

### 4. `try` and `verify` are lost where they stand alone after an opener

| The line, no "Nope" on the page | What it does |
| --- | --- |
| `try click the "Nope" Button`; `log "a", try click the "Nope" Button` | goes on |
| `in the 2nd Row, try click the "Nope" Button` | **stops the test** |
| `for every Row, …`, `2 times, …`, `if "1" is "1", …`, `… else …`, `in the "Alice" Browser, try click the "Nope" Button` | **stops the test** |
| `in the 2nd Row, try click the "Nope" Button, then log "b"` | goes on |
| `in the 2nd Row, verify click the "Nope" Button` | **stops the test**, not a soft failure |
| `in the 2nd Row, verify the 1st Cell is "Nope"`; `in the 2nd Row, try: click the "Nope" Button` | goes on, as it should |

A live session does the same. The cause: for a phrase that stands alone, `bindChain` (`src/steps/bind.ts`) hands the mode word up in place of writing it on the phrase, for the whole line to take. The cases `chain.opener`, `chain.cond` and `else` take the phrases from below and leave the mode word behind.

### 5. A style, a command or a block of the project's stops every test

`npx playblocks defs.change 'project/style/--role-action' --action off` answers ok and writes `profiles/default/styles/role-action.ts`; `check` has nothing to say. From then on the first step of every test stops: `profiles/default/styles/role-action.ts: there is no kind of definition "style"`. The same for a `style`, a `command` and a `block` added with `defs.add`.

These three kinds are made in `src/workbench/tables.ts`, which a run does not load. The attention rules had the same trouble and are made with the other kinds in `src/steps/kinds.ts`, their entries added where they live: these three can go the same way. It is against principle 17: something only the Workbench knows keeps a plain run from running.

### 6. A definition takes out a shipped word of another kind without a word

A definition under a taken name stands in the place of the one above. The name alone is asked, not the kind (`grammarOf` in `src/steps/core.ts`):

| The project defines | What is gone | What is said |
| --- | --- | --- |
| the state `near` | the place word: `click the Button near the "Name" Textbox` does not read | nothing, by `defs.add` or `check` |
| the state `drag` | the verb `drag` | nothing |
| the unit `Button` | the element type `Button` | nothing, until a line says it |
| the state `open` | (refused) | `openopts makes OpenOpts, which no template takes: it could never be written`, with no file named |

The last is one that projects will write (`the "Note" Dialog is open`), and its answer helps nobody. My recommendation: a definition takes the place of one of its own kind only; under a name that another kind has, it is refused, saying which (`"near" is already a place word`). A project that means it switches that word off first.

### 7. `above: 'PlayBlocks'` does not bring PlayBlocks' word back

| Outside | Inside it, `{ above: 'PlayBlocks' }` | What is in force inside |
| --- | --- | --- |
| the state `busy`, or the verb `click`, is off in Pega | in Pega/Claims | still off: `"click" is not a known word` |
| the same | with any other part beside it (`about`) | back |
| `verify` means `{ ifItFails: 'ignore' }` in the project | in Pega, with or without another part | still `ignore`, so a failed check is not even a soft failure |
| a shortcut is off or changed | the same | back |

`check` says nothing. Two causes in `src/steps/core.ts`: `grammarOf` passes over a definition that gives nothing beside `above`, whatever layer it names; and `meaningsOf` takes a meaning only from the definition's own parts, so the layer it starts from brings none.

### 8. A browser by its place, or a tab, behind a thing: read, checked, and never found

In front of a line, `in the 2nd Browser, …` and `in the "Two" Tab, …` work. Behind a thing, and in some places in front, they are looked for as elements of the page:

| The line | What happens |
| --- | --- |
| `if the 1st Cell in the "Two" Tab is "Tia", …, else …`; `if the 1st Cell in the 2nd Browser is "Kim", …, else …` | **the else runs**, though it is so |
| `save the 1st Cell in the "Two" Tab as "v"`; `click … in the 2nd Browser`; `in the 2nd Row in the "Two" Tab, …`; `for every Row in the 2nd Browser:` | fails: nothing is found |
| `in the 2nd Tab, …`; `in the last Tab:`; `in every Tab, …` | fails: nothing is found (`nothing matches Tab #2`) |
| `in the "Two" Tab, …` on a live session, which has tabs | fails: `nothing matches Tab "Two"` |

`check` passes them all. `takePlace` in `src/steps/bind.ts` takes out a Browser or an App with a name, and nothing else. The same words should lead to the same place wherever they stand. `Tab` is also a type on the page, so the lead may want to say which one `in the "Details" Tab` means; today it is the browser's in front of a line and the page's behind a thing.

### 9. `in the Default Context` stays in the row inside a loop

`for every Row, in the Default Context, save the 1st Cell as "v"` gives the cell of the row, not the first of the page; `for every Row in the "Orders" App, in the Default Context, …` stays in the app. The definition says "the context a line starts in", and three neighbours do that: after `in the 2nd Row`, with a browser anywhere before the loop (`in the "Alice" Browser, for every Row, …`), and the same line on a live session. In a test, `runAction` asks `insideOf` for where the line started, and a loop's pass has put its row there. It has to be kept once, when the line begins, as `started` is when a line is led to another browser.

### 10. The log view puts an `if`'s answer on another `if`

For `if "1" is "2", if "2" is "2", save "a" …, else save "b" …, else save "c" …` the second `if`, never asked, is marked as one that held. In a line with `else if "3" is "3"`, that one is marked `not held` and its step as run. The run records an answer for each `if` and each `else`, with its words; `markRun` (`src/workbench/site/look.js`) ignores the words and hands the answers to the `if` blocks in order. In a loop only the first pass is shown: a step that ran in the second pass is faded as passed over, and its `else` counts nine runs for four. The record is right; matching by the words, as phrases are, would do for the first part.

### 11. Small points

Step 5k:

- **A line that closes the browser behind an app leaves the app.** With the "Orders" App in focus over the "Bob" Browser, `in the "Bob" Browser, close the Browser` (or `close the Tab`) ends on the page of another browser. The app is still open and had the focus. `comeBack` gives it back only over the same browser and tab.
- **A step's record can hold what another browser showed.** In 4 of 15 runs, a click in the test's own browser, right after steps in Alice's, was logged with `appeared: button "Went"` and a picture and a page of Alice's, where that button had come up three steps before. Each phrase makes the bells of all pages listen (`bellListens` in `src/steps/bell.ts`).
- **The guide and the runner differ on a tab.** Under `in the "Alice" Browser:`, a step `switch to the 2nd Tab` does not stay: the test goes back to its own browser. The runner's way seems right (it did not leave Alice's), so the sentence `unless a step in it went on with switch to` should say "to another browser or app".
- **An App in front does not reach a flow; a Browser does.** `in the "Orders" App, run "Reader"` reads the page behind the app, `in the "Alice" Browser, run "Reader"` reads Alice's. Under a colon both reach it.
- **A browser that is not open is called an unknown user:** `in the "Alice" Browser, …` after it was closed says `unknown user "Alice"`. By its place, the message is right and lists the open ones.
- **`open a new Tab` starts a desktop app** with no name: the step reads, `check` passes it, and a run asks for the desktop's helper.
- **A row kept in another browser** is a place that finds nothing (`click the 1st Button in {{r}}`), and the failure does not say that `r` is elsewhere.

Step 6c-1a, the operations:

- **`defs.change` knows the kinds by their inner names only:** `project/mode-word/soften` and `project/element type/…` are refused (`no kind mode-word`), `project/mode/soften` and `project/type/…` work; `defs.add` takes the names people say.
- **A word of the project's own cannot be switched off,** only deleted with `inherit`: `there is no state "glowing" above it to switch off`. A shortcut, an icon or a cause of its own can.
- **Code cannot be given to `defs.add`:** a comparing word needs `meaning: { compare: … }` as code, and the text of it, over the command line and MCP, is answered with `gives compare as code`. It has to be written by hand.
- **`like` names no comparing, order or place word:** the guide says `{ like: '<word>' }` for any, and `equals`, `greater than` and `near` are each `no coupling word`.
- **`grammar.words --here` gives the project's file with PlayBlocks' explanation** for a word whose `about` the project changed.
- **A `whenever` line added with `defs.add`** is written a second time by a second call, and cannot be taken back with `defs.change`.
- **`check` tells a bad definition once for itself and once more for every step** of the project.

Step 6c-1a, mistakes nobody tells, by `defs.add` or `check`:

- a verb's `way` that does not read (`clikc the Button in it`), told only when a test says the verb;
- a verb whose way is itself: it runs until the test's time is up, and the failure is about the page;
- a `while` that does not read (`{{((}}`): the definition is never in force;
- an `example` that does not read, told by `grammar.prove` alone;
- a file with `define(…)` that is not exported: never in force;
- a word kind with no `roles`: `Cannot read properties of undefined (reading 'flatMap')`;
- a template that makes an action of its own words: `the verb undefined has no binder and says no way`.

And `docs/reference/grammar-backbone-math.md`, section 6.1, still tells a project to write a JSON file and to run `grammar.prove --definitions` and `grammar.keep`; `check:leftovers` does not see it.

## What was run

### Step 5k

- (1) The guards pass. `comeBack` that does nothing fails 6 of the 7 tests of `colonplace.e2e.ts`; `colonPlace` with nothing for an app 2; `inPass` giving the place itself 1; `elsewhere` with the outer `insideOf` 2.
- (2) `placedIn` alone writes `inBrowser`. `switchBrowser` is called by `goToBrowser` and `comeBack` alone; the way back between a loop's passes (`returnTo`) goes through `comeBack`.
- (3) Seventeen words (two browsers with two tabs each, a tab, the app, rows, a frame, loops, conditions, `try`, `verify`, the Default Context), three and four deep, from a page and from the app, split over lines at random, each held against a model of this chat's own: 8 of 1,200 wrong, all finding 9. By hand: 18 cases of moving on, opening and closing; 88 failures with `try`, `ensure` and neither, in six places, from a page and from the app, and 3 under `verify`; 13 with a flow, a loop in code or a trigger between. The test is back each time but for finding 1 and the first small point.
- (4) 26 lines, and the record of five steps over three pages, fifteen times.
- (5) The random lines hold up to four conditions deep with openers, loops and mode words in each branch. In the Workbench, twelve more by hand: the region under each phrase, and its mark after a run.
- (6) 19 lines that name another browser or an app on a session, five over MCP. A line under `try` is not done and says why.

### Step 6c-1a

- (1) The guards pass, `check:boundaries` and the unit tests, the demo's `S69-own-definitions.spec.ts`, and the four Workbench files. A second reader of the folder of profiles put into `src` is refused in two of three spellings (`readdirSync(cwd + '/profiles/default')` passes), and a file that names `attention.json` is.
- (2) A definition of each of 37 kinds added with `defs.add` or by hand and used on a page; 26 of the project's own switched off and taken back, and one shipped definition of each of 25 kinds given again, switched off and taken back. Each shipped one comes back as it was.
- (3) A shortcut, a mode word, a state, a verb and an adverb over three layers, with a file in a folder of any name; `while` with true, false, `"false"`, 0 and nothing, and changed five times in one test: right each time but for finding 7. A profile is found in any letter case.
- (4) 27 files with a mistake. Every one that stops a step is told by `check` in the same words.
- (5) Seven verbs in 37 lines: with a value (`{{value}}`), two deep, in `or`, under `try` and `verify`, twice, with a name, on every row. The failure names the line of the way.
