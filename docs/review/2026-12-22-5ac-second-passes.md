# Step 5ac: the second passes of steps 5o, 5p and 5t

Chat `pass-5ac-1222`, 2026-12-22. This chat built none of what it checks. It proves the lines of steps 5o (a test's page let go, and the log's steps), 5p (what a person sees apart from where a click lands) and 5t (the page a failed test keeps, and a definition's own lines) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `386940f0`, on Linux with the installed Chrome (159), Node 22.24, two cores. The main case of every finding was run again at `36a26163` (steps 5r, 5s, 5w, 5x, 5z, 5aa and 5ad in it), and of all but finding 2 once more at `986f04bc` (step 5y in it); all stand. "Before" is `3b48f313`, which has none of the three steps, built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, served from this machine; "Alice" is a second browser; the app is the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **5o** (1) the guards and the four put-backs | hold |
| (2) 150 tests in one worker | holds: 153 tests of 17 kinds, 107 MB after the first round of them and 110 after the last, `playblocks-memory` flags none. Three pages stay, never more (small points) |
| (3) everything stands under its own step | holds for phrases, pictures, pages, saves, entities, for costs and in the flip book. **Not for what the page itself logs:** console lines, requests, input (finding 6) |
| (4) every tool names one step | holds for 25 of 26 ways to fail, and for a test stopped by hand. Not where the test had tried the same thing before (finding 7) |
| (5) Playwright 1.50 | holds: the same logs and the same step named, in 36 tests |
| **5p** (1) the guards and the eight put-backs | hold: each fails a guard; the page's scroll after the list's fails a unit test alone |
| (2) pages made as real sites are | 51 of 54 lines on twelve pages. **A control drawn by its own `::before` or `::after` is covered by itself** (finding 1); white words over a picture are not there (finding 2, older) |
| (3) by pixels | holds: 2,400 words on 150 random pages, 22 against the picture, none of them the reader's fault |
| **5t** (1) the guards and the five put-backs | hold |
| (2) by search | holds |
| (3) the page of a failure | the files and the pointer show one page each time, and the right one in 25 of 27 cases; the two are of the same words said twice (small points). Two tools show another browser's page (finding 8) |
| (4) a password typed in the other browser | in no file of the run |
| (5) a login, a reused step, a check, a flow, a test | 35 lines and 17 checks: one answer, but for a `try` that is asked (small points) |

None of the three lines can be struck. Finding 1 is step 5p's own. Findings 2 to 5 are older than the three steps, were met on the way, and come next because in each a step does the wrong thing, or a check says what is not so, and the test passes.

Found and mended meanwhile: since step 5p, a tab that closed while a step looked at it failed the whole test, also under `try` (30 of 30; none before). Step 5r mended it in `ea5d5f39`; 30 of 30 pass there.

## Findings, most important first

### 1. A control drawn by its own `::before` or `::after` is covered by itself

Pass 5ab found it on Ant Design's slider, and it is step 5ah, which has it built, this fix in it. What this chat adds is its reach, its cause and a fix.

Of eight usual ways to draw a switch or a box, three are "covered" and no step clicks them: a hidden input beside an `<i>` whose `::after` is the drawing, a `role="switch"` with a shade in its `::after`, a `role="checkbox"` whose `::after` is the tick. Before step 5p all eight are visible, and the three are clicked.

The cause: `over` in `hitTests` (`src/driver-browser/domsnap.ts`) counts a drawn piece with a background as lying over the element it belongs to: `order.holds(el, t.el) && !(t.drawn.pseudo && t.tint)`. That is right for the element's own words, and those are asked for apart (`words`). Asked for its box, the piece is the element.

The fix, run in a scratch copy of `954699a2`: `const mine = words ? t.drawn === el : order.holds(el, t.el);`. All eight are visible, both readers say the same of each, and `domsnap.test.ts`, `snapshot.test.ts`, `outside.e2e.ts` and `ordinarypages.e2e.ts` pass. None of those holds the case, so it wants a test.

### 2. White words over a picture are not there

A person reads them; a step says `is hidden (no ink)`. The words are white on something dark:

| What is behind the words | A step |
| --- | --- |
| the colour or the background picture of a box round them | sees them |
| an `<img>`, with a tint or without; an SVG; a canvas; a film | does not |
| a box beside them, placed under them | does not |
| the `::before` of the button they stand in | does not |

So on the usual banner of a shop, `ensure the "Sail with us" Heading is visible` fails, and such a button cannot be clicked. Worse, `ensure no "Over a picture" Heading is visible` **holds** while it is on the screen. Both readers say so, before too.

The cause: the contrast is worked out against the nearest box *round* the text that has a colour. White on the page's white is then no ink. My recommendation: ask what is drawn under the words, which step 5p's order of drawing knows; where that is a picture, take the colour from the window's own picture, as is done for a background picture. Until then, where something else lies between, the answer is "can't tell", not "hidden".

### 3. Steps that run at once share one browser in focus

A page with a counter in the test's own browser, one in Alice's. Each side presses its own three times:

| The steps | Own | Alice |
| --- | --- | --- |
| `in the "Alice" Browser, run "Three" in the background`, and nothing else | **3** | **0** |
| the same, while the test clicks on its own page | **6** | **0** |
| `run "Three in Alice" in the background` (its lines say `in the "Alice" Browser`), while the test clicks on its own page | **0** | **6** |
| the last with `Promise.all` in code | **0** | **6** |

Every one of these tests passes. Before, the same. Two pages handed on with `{ page }` at once are right since step 5r.

The cause: the focus is one for the test (`stateOf(info).focus` in `src/steps/session.ts`). A line that leads elsewhere moves it for all that runs. It should go with the steps that moved it, as the place a line looks in does (`insideOf`). It stands with step 5y in main and is in no step.

### 4. In a table scrolled sideways, a column that stays is taken for the one behind it

A table with a head and a first column that stay (`position: sticky`), scrolled 300 pixels to the right:

- `save the 5th "Town" Cell as "v"` gives `Person 2`, a name, and `click the 5th "Town" Cell` presses that name. Both pass.
- `the 5th "Name" Cell` is the 5th person before the scroll and the 3rd after it, since each row counts twice.
- `in the 3rd Row, save the "Name" Cell as "v"` stops, rightly: `2 elements match`.

Admin tables and data grids are made so, and a step scrolls them itself to reach a cell. Before, the same. The cause: a cell belongs to the title it stands under on the screen (`src/snapshot/wordsfirst.ts`), and the stuck cell stands under another column's title. In a real table the cell's place in its row says the column; its place on the screen is for lists that have none.

### 5. A place in front of `run` does not reach the flow

The flow clicks `the 1st "Pick" Button`; each row has one:

| The step | Presses |
| --- | --- |
| `in the 2nd Row, run "Pick it"` | **row 1** |
| `in the 2nd Row:` with `run "Pick it"` under it | row 2 |
| `in every Row, run "Pick it"`, `for every Row, run "Pick it"` | each row |

The first passes and says nothing. Before, the same. Pass 5u saw it with an App in front; a place on the page is the same case, and stands with step 5y in main.

### 6. What the page logs stands under the step that was marked last

Console lines, requests and input come from the page's watch, which knows one step for the whole test: the last `pb` line that began. It is never handed back:

| What happens | Its console line and request stand under |
| --- | --- |
| a line of a login | the login, not the line |
| a line of a login with `reuse: 'run'` | **the step before the login**, or none |
| plain code in `step('Mine')`, in `test.step('Plain')`, or in no step, after a `pb` line | that line, which is over |
| two flows at once, on two pages | the line that began last, often the other flow's |

Phrases, pictures and entities of the same steps stand right. So `runs.window`, the flip book and an agent looking for a failed request find it in a step that had nothing to do with it. Before the three steps it was no better, but the lines of a login were no steps of their own then.

The cause: `watchStep` in `src/steps/watching.ts` is called at the start of a `pb` alone; a reused step returns before it. My recommendation: `reported` in `src/data/context.ts`, where every step begins, marks it and gives the mark back at its end, one mark for each page.

### 7. A test that tried the same thing before fails "at" the try

```ts
await pb('ensure the "Nope" Heading is visible').catch(() => 0); // step 2
await pb('click the "Add" Button');
await pb('ensure the "Nope" Heading is visible');                // step 4, stops the test
```

`runs.summary`, `runs.cause`, `runs.window --at failure` and `glance --run` all say step 2, and the glance shows the page as it was then. The picture, the kept page and the flip book are of step 4. The same after `expect(pb(…)).rejects` and in a loop of the test's own that tries again. (`try` in the line itself is right: that step has not failed.)

The call says that a step the test let fail is not it. The cause: the error is put under the first step that says the same words (`findIndex` in `src/records/entries.ts`). Playwright's error has its place in the code; where several steps say the words, the one at that place is it, and of those the last.

### 8. Two tools show the next step's page for a step in another browser

`in the "Alice" Browser, click the "Nope" Button` fails; another step on the test's own page runs after it (caught and thrown again, a `finally`, or the failure was soft). Then `glance --run`, `shots.at --step` and the line `another page since step 5` of `runs.cause` show the test's own page as the one the step left. The page a step left is the first one kept after it, and that is whichever browser came next. The composite, the picture and the pointer are Alice's, rightly. A page kept should say whose tab it is of, and only one of the step's own tab counts.

### 9. Small points

Step 5o:

- **Three pages stay in a worker's memory for good:** of its first test, of its first test with an app and of its first with a flow in the background. A `log "x"` alone does it; plain Playwright keeps none. It does not grow. The guard allows one page as "the runner's own", so it does not see that it is PlayBlocks'.
- **The step named and the page kept can be of two failures.** After `verify` fails in Alice's browser and a hard check fails on the test's own page, `runs.cause` names the `verify` (a call of 5o) and the kept page is that of the hard one (a call of 5t). Each is sensible alone; together they mislead. My recommendation: the hard one for both.

Step 5p:

- **A cell much wider than what a stuck column leaves free is scrolled under it.** `save the 5th "Pay" Cell` (300 pixels wide, 120 free, a button at its left) says `a person would first close the "Person 4" Cell`. Before, it gave the value.

Step 5t:

- **The same words in an `afterEach` take the page.** The body fails in Alice's browser on `click the "Nope" Button`, a clean-up on the test's own page fails with the same words: the page kept is the clean-up's. So with one caught and thrown again. Matching by the place in the code, as in finding 7, settles both.
- **A `try` that is asked** is passed over inside a line and is the answer where it is the whole of it: `pb.test('ensure the title is "Lines", then try the "Nope" Button is visible')` is true, `pb.test('try the "Nope" Button is visible')` false.

Seen on the way, all older:

- **A page that closes under a step is told as a matter of level:** `reading this page in the page (DOMSnapshot failed (… has been closed)) needs the level page, and the level in force here is isolated`. A reader would raise the level. It should say that the tab closed.
- **A project that names its own reporters gets no records, and keeps passwords.** `defineConfig({ reporter: [['list']] })` leaves PlayBlocks' reporter out, which is also what clears `test-results/.playblocks-events`: a password typed from a data file stands there in clear.

## What was run

### Step 5o

- (1) `HELD` as a `Map` by pin fails `workermemory.e2e.ts`. `stepRefs` without the titles, without the count, `#stepsOf` without a step that has no end and `failedStep` as the first step with an error each fail `logsteps.e2e.ts`, the last `cause.test.ts` too.
- (2) Plain steps, the app in focus and not, a second browser in focus and not, a dialog, a download, a trigger, a timer, flows nested and in the background, a caught failure, a `try`, tabs, a frame, a login, a loop, a clean-up. Each test asks which pages and tests of the earlier ones are still there after a full collection.
- (3) Each click on the page counts one up, in the console and in a request, so its number says which step it was. Ten tests on every nesting the line names, and four for finding 6; `runs.own`, `shots.timeline` and `shots.at` for a loop in a flow in a loop and for a flow that calls itself.
- (4) A flow, a flow in a flow, a loop's second round, a trigger, a fixture before and after its test, hooks before and after, `verify`, `expect.soft`, plain code in a step and in none, `fail the test` and `soft-fail the test`, a clean-up, two at once, the time running out in four places, and a run stopped with Ctrl+C.
- (5) The tests of (3) and (4) with `@playwright/test` 1.50.0.

### Step 5p

- (1) What fails: `tintOf` 1 for all, `atWords` nowhere, the last row's box, `rangeOf` with no `how`, `#wordLevels` and `#lockedLevels` doing nothing, all in `ordinarypages.e2e.ts` and most in a unit test; the page's scroll last, `snapshot.test.ts` alone; `framesTold` telling none, `outside.e2e.ts` and `oopif.e2e.ts`.
- (2) Bootstrap's cards with stretched links, a hero picture under a tint, a menu with a clear backdrop, a sheet put away and one half up, an app's page with two lists, a table with a head and a column that stay, a loading veil, a clear file field, a film under a play button, tabs with a drawn underline, a carousel, a drawer over a dimmed page. The two readers say the same of all 1,033 elements. The three lines that fail are finding 2.
- (3) Four to fourteen boxes a page, with colours, gradients, faded groups, pieces a style draws, fixed and placed, over and under. Each word's colour changed, and the two pictures compared in five parts of the word with the same word alone. Of the 22, 15 are words that cross other words; the rest are at the cut-off, half covered, or letters Chrome smooths another way over the page than alone.

### Step 5t

- (1) `noteFailedPage` doing nothing, the last to speak, the latest failure whatever the errors say: each fails `failedpage.e2e.ts`. A plan's actions one by one, and `PAGE_SIDE` for a line that is asked: each fails `ownlines.e2e.ts`.
- (2) `runAction` is called with one phrase at a time by the two sides, by the ways of one phrase and by a condition.
- (3) 27 tests, each failing in another browser, tab, frame, flow, loop, trigger, hook or background flow, with one error or two. Every page has a colour and a heading of its own, so the composite, the picture, the pointer, the tree for screen readers and the glance each say which page they are of. A failure told in the test's own words (`throw new Error('checkout is broken')`) is on the page in focus, as the call says.
- (4) Typed there with the failure there and here, and one the page had filled in: searched for in every file, packed ones opened.
- (5) Each line as a test's, a login's, a reused step's, a flow's and a flow's in a login; each check as `pb.test`, a login's and a reused step's.
