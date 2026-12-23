# Step 5cp: the second pass

Chat `pass-5dt-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 5cp (`them` and `it` over several things) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `3d4b4625`, on Linux with the installed Chrome, Node 22.24, two cores. Findings 1 to 5 were run again at `af78f966` (steps 5cg, 6a.8, 5cz and 6c-10 in it) and stand. "New" means that the step brought it, "older" that the tree in front of the step (`d2673820`), run beside it, does the same, "left" that the step's own words reach it. Each put-back was made alone in a scratch copy; the mends were tried together in another. Nothing ran on Windows or in a real app.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the four files pass, and all 22 put-backs fail their guard, each for its own reason. Five beside the line go unnoticed (small points) |
| (2) `them` after 12 kinds of phrase, where one or more are taken away, hidden, faded, covered or all are drawn anew, for good, at once or for 0.6 s | 700 random runs on a page and a session, against what the calls say: right but for eleven, each in one of the points below. 240 more where a press on one of them does it to the others: `click them` and `click it` right in all. **Not clean: a drag (finding 1), a page drawn anew while they are looked at (3), those a plain check found (4)** |
| (2) in conditions, loops, reads and counts | some 30 lines, each with one gone, one hidden and both gone: right, and the same on a page and a session |
| (3) verbs of the project's own | on a page right in all but finding 5: ways of two lines, of two phrases, with a thing in `it`, with another verb of the project's, on a set, a list, a number and `them`. **Not clean: on a session a way with a condition or a place in it (finding 2); one that goes by its turn (5)** |
| (4) every claim of a list against the same claim of each alone | holds: the 85 claims a Button can have, in five kinds of list, with one that is not there, hidden or disabled, 3,400 lines on a page and a session. With two that fit, one rule is wanted (small points) |

The line can be struck once 1 to 5 have a step. **To fix first: 1, 2 and 3, where a line passes with a part of them left out.** Mends of all five were tried together, some 40 lines: every line of theirs is right then, `lexicon.test.ts`, `ondriver.test.ts`, `them.e2e.ts` and eight neighbours' browser files pass, and one count in `them.test.ts` wants 2 looks where it says 1 (finding 3).

## Findings, most important first

### 1. A drag leaves out one of them that is out of sight, and passes (left)

After `ensure every Item is visible`, with B hidden since:

| Line | What it does |
| --- | --- |
| `click them` | stops: `1 of them is out of sight`, as the call says |
| `drag them to the "Bin" Section` | **drags A and C, and passes** |
| the same, where B is back after 0.4 s | a session drags A and C; **a page drags A, and then B from where C stood**, and passes |
| the same, or `drag it to …`, where all are away for 0.4 s | stops at once with `it was removed`, where `click it` waits |

A page and a session alike but for the third. The cause: `lexPhrase` in `src/steps/lexrun.ts` takes what is dragged from the evaluator (`waitedTargets`), whose `it` is those that are there. `eachOfThem` is never asked.

Tried: where a thing dragged is `it` or `them`, the drag goes through `surface.each` with `it` as it stands (`drag` takes no `from` then), so the one way holds. The guard wants a drag in the cases with `Hide` and with `Back`.

### 2. On a session, `them` after a verb whose way has a condition is the first alone (older)

With the verb `poke`, whose way is `if it is enabled, click it`:

| Line | A page | A session |
| --- | --- | --- |
| `poke every "Pick" Button, then click them` | Ada, Bo, Cy, then all three | all three, then **Ada alone, and passes** |
| `poke them, then ensure they are visible`, with Bo hidden by the press on Ada | fails | **passes** |
| the way `in it, click the "Pick" Button`, on every Row, then `ensure their count is 3` | holds | fails: `it is 1` |
| the way `for every Button in it, hover over it`, on every Row | right | stops at the second Row: `there is nothing to repeat for` |

The cause: a condition, a place or a loop in a line has a state of its own, and `lines` in `src/steps/ondriver.ts` goes on in that one. `them` is then set where the line around the verb does not look. An app's lines in a test go the same way.

Tried: `lines` keeps the state it began in and takes it again after each line (`st = here`). The guard: in `them.e2e.ts`, a verb with a condition in its way.

### 3. A page that draws them all anew while they are looked at: a part is pressed, and the line passes (older)

`wait for every "Pick" Button, then press "F9", then click them`, where the key empties the table and its rows are back after 0.15 to 0.65 s: **in 9 of 200 runs the page presses Cy alone, or Bo and Cy, and passes.** A session none of 200. The log says `2 of them are gone; left out`.

The cause: on a page a look at them is not one look. `look` in `eachOnPage` (`src/steps/run.ts`) does nothing, and `standsOn` reads the page anew for each. The first is asked of the empty table and the last of the full one, so some are there and nothing is waited for.

Tried, in `eachOfThem`: that some are gone is so when two looks in a row say it. That costs 0.1 s where one is gone, and nothing else. None of 360 runs on a page is wrong then. One frame for the whole look would do it too.

### 4. On a page, those a plain check found are lost if they are away as the next phrase begins (older)

| Line, with a table that is empty for 0.6 s | A page | A session |
| --- | --- | --- |
| `ensure every Button is visible, then press "F9", then click them` | **presses the first, then stops: `locator.click: Timeout`** | all three |
| the same with `wait for them` or `ensure they are visible` in front of the click | the same, though these pass | all three |
| the same where one is hidden for 0.6 s | the same | all three |
| after `wait for every Button`, `hover over every Button`, or a check with two parts (`visible and enabled`) | right | right |

So in a real test with `pb()` too. It says so and passes nothing wrongly, but it is the plainest way to say it on the plainest page, and the step's words are that they are waited for.

The cause: a check of one state pins the others only once a phrase asks for them (`ready` in `src/steps/pagefind.ts`). One that is not there then gets no pin, and is held to have one all the same, so Playwright waits for a pin that is nowhere.

Tried: `ready` leaves one that is not there as it is, to be pinned later, and `standsOn` asks `ready` before it is pressed. What was read of it when it was found has to go as well, or `ensure they are visible` holds by the old frame. The guard: `ensure every … is visible` in front of a key that empties the table for a moment.

### 5. A verb of the project's own stops at one of them that has gone by its turn (older)

With a press on A that takes B away, and the way `click it`:

| Line, after `ensure … are visible` | What it does |
| --- | --- |
| `click them` | A and C |
| `poke them`, and `poke every Button` | **presses A, then stops: `click it: it was removed`** |

`click every Button` presses A and C as well. The cause: `ownSteps` in `src/steps/doers.ts` finds them all and does its way on each, and asks of none whether it is there still.

Tried: found first as now, then gone through as `them` are (`surface.each` with `it`), and `them` after it is those it was on. One that the way itself takes away between two of its phrases still stops it, as it should.

## Small points

- **One of them that is covered stops the phrase in its turn, not at its start:** with B covered, `click them` presses A and then fails with Playwright's own words, where a hidden B stops it before anything is pressed. The advice in `them.ts` (`or something covers it`) speaks for a case that does not come there.
- **`wait for it` and `wait for them` hold for one that is covered on a session, and not on a page;** `wait for the "B" Button` holds on both. Older.
- **For step 5dv:** that an `it` which hid itself answers as if it showed (on a page) holds for each of `them` as well: after `poke every "Pick" Button`, with one hidden since, `ensure they are "Pick"` and `ensure at least 2 of them are enabled` hold.
- **Two that fit in a list joined by `or`:** `ensure the "Stay" Button or the "Twin" Button is enabled` holds, the other way round it asks which `Twin` is meant, and with `starts with` it asks in either order (the last is new). My recommendation: the one that holds is enough, wherever it stands, since the line asks for no more.
- **`click 3 Buttons`, where one goes by its turn, fails with `unknown ref "n10"`** on a page; a session says that Button "B" was removed. Older.
- **A drop-down in its own label is not known again once the page draws it anew the same** (`<label>Size <select>…</select></label>`): `ensure the "Size" Dropdown is visible`, then a redraw, then `ensure it is visible` fails, on a page and a session. A Textbox in its label is known, and so is a drop-down with `for` or a `name`. Older, and the identity check's (`src/snapshot/identity.ts`), not this step's.
- **Put-backs beside the line that none of the four files notices:** no word in the log of those left out (`left` at the end of `eachOfThem`); a hidden one that counts as there (`node.level` in `standsOn`); the query of `it` kept by `asNow` in `run.ts` (it wants `the Button after it` in a list); in `firstShown`, a thing waited for to be gone that is kept as `it`; `'human'` in `first` of `ondriver.ts`. Eight others beside the line fail one.

## What was run

- (1) The guards at `3d4b4625`; the 22 put-backs of the line and 14 beside it. What each failed with was read. One of the 14 changes only how often a session looks.
- (2) Rows with a button each, on a page (`runSentence`) and a session (`runOnDriver`): 12 kinds of phrase in front (lists, `every`, a number, waits, a verb of the project's own, `verify`, `if`), then a key that changes the page, then one of 20 phrases on them. What was pressed is counted on the page and held against what the calls say. Then four rows where a press on one of them changes the others, with a second phrase on them a second later. Typing, clearing, choosing, setting, ticking, the right button, a double click, hovering, scrolling and dragging, each with one gone, one hidden, all drawn in another order and fewer drawn. Six of the lines as real tests with `pb()` in a project of its own.
- (3) Some 20 verbs with ways of one line and two, some 75 lines on each side.
- (4) The states and comparing words the grammar lists that a Button can have, plain and with `not`, places beside a Text, amounts, and six claims of two parts; in lists with `and` in both orders, `or`, `none of` and `exactly 1 of`.
- Not run: a real app; a check of the past about several; more than four things at once.
