# Step 6b-9: the second pass

Chat `pass-5ep-1223`, 2026-12-23. This chat did not build the step. It proves the line of step 6b-9 (what is told of runs, names that stand over what is saved, a press on a row, what a line reads of several things) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `09d26af6`, whose code is the step's own last commit (`e170da98`), on Linux with Chrome, Node 22.24, two cores. The main cases of findings 1 to 6 were run again at `ffac86fc` (6a.8's second part, 6c-8 and 6c-10 in it) and stand. "New" means that step 6b-9 brought it, "older" that the tree in front of it does the same: that one was built and run beside it. Each put-back was made alone in a scratch copy. The projects and pages are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all pass, and each put-back of the line fails one, but for half of one: a name from `get … as` that a refused save does not put back |
| (2) runs that overlap, against a model | hold: 280 random programs of 26 to 40 acts, each a test of its own, with every status, value, failure and count asked in the test and inside the runs, and the failures the test ends with. In front of the step 35 of 40 are wrong. Not clean outside what the programs begin: finding 5 |
| (2) names on a session, against a model | hold: 7,816 lines, none wrong. Not clean, and left out of them: letting go of a name given to a thing or to several, and adding to one before it is read (3), and a name given to a map (6) |
| (3) a press on a row | 2,130 presses, double-clicks and hovers. Holds for buttons, links, fields, boxes and all that listens itself. Not clean: a label in the middle has its box ticked, a row drawn with no `<tr>` is pressed on its button, and a drag goes by none of it (1) |
| (4) lists by `and` and `or` | hold for things by their own words: 164 lists and 160 of things in rows, on a page and on a session, there, late and never there. Not clean: a kept thing in a list is left out of what follows (2), and `the first 2 …` is pressed where one is there (4) |

The line cannot be struck yet. Findings 1 and 2 come first, since the test passes: a line presses what nobody asked for, or leaves out what it names. Both are older, but against the step's own calls. Finding 3 is the step's own.

Mends of 1 to 3, 5 and 6 were tried together in a scratch copy; each case is right then. None was tried for 4 as the call has it. They, and what passes with them, are at the end of the page.

## Findings, most important first

### 1. Urgent: a row is pressed on a label, or on a button where the row is no `<tr>` (older)

| The row | `click the 1st Row` |
| --- | --- |
| a table: `Ada`, a checkbox with the label `Active`, `Admin` | **ticks Active**, and passes |
| the same with a switch and its label, as Bootstrap writes it | **turns it on** |
| a grid of `<div role="row">` with a Delete Button in the middle cell, the way data grids such as MUI's and AG Grid's are built (a page of this chat's own, neither library) | **presses Delete**, and passes |

On a page and on a session, and so for a double-click and a hover. In each, another cell is free. The call says that a row is pressed where nothing in it takes the press.

The cause: `onCell` in `src/snapshot/faces.ts` counts what has the role of a control or listens for a click itself. A label is neither, and hands the press to its field. And it asks for a `tr` by its tag, where the role `row` says the same of any grid.

A drag goes by none of it: `drag the 1st Row to the 2nd Row` takes the row in its middle. Where a link stands there the link is dragged in the row's place, and where a drop-down does nothing is; the line passes both times. No mend was tried for it.

### 2. Urgent: after `get {{x}} and the "Go" Button`, `them` is Go alone (older)

After `save the 2nd "Buy" Button as "x"`, on a page and on a session:

| The line | It presses |
| --- | --- |
| `click {{x}} and the "Go" Button` | the 2nd Buy, then Go |
| `get {{x}} and the "Go" Button, then click them` | **Go alone**, and passes |
| `save {{x}} and the "Go" Button as "k", then click them` | **Go alone**, and passes |
| `get {{x}} or the "Go" Button, then click it` | nothing: `"it" has nothing to refer to`; `click` of that list presses the 2nd Buy |

So it is with `'Button: {{x}}'` in place of `{{x}}`. The call says that `them` is all of them. In front of the step the last line pressed Go, which was wrong too. A check of the same list (`ensure {{x}} and the "Go" Button are visible, then click them`) has both. Step 6b-9 left a point that is near it (a `get` of `{{c}}` alone has `it` reach past it); here nothing says that one is missing.

The cause: `lexRead` in `src/steps/lexrun.ts` notes for the next phrase the elements that the line's own words find, and what a reference gives counts as a value.

### 3. A given name of a thing, or of several, cannot be added to, nor let go once it is read (new for the first)

After `save "s" as "x"`, on a session and in the steps nested under a line:

| | `insert "c" into "x"` | `log "{{x}}"`, then `forget "x"`: `{{x}}` is |
| --- | --- | --- |
| `given "x" is "G"` | `G`, `c` | `s`, as the call says |
| `given "x" is ("a" and "b")` | **stops**: `"x" names a thing, found when a step uses {{x}}` | **`a`, `b`** again |
| `given "x" is the 1st Row` | **stops**, the same | **the Row** again |
| `given "x" is the 2nd number in "4 and 7"` | **stops**, the same | **`7`** again |

Once a line has read the name, `insert` works; before a line has read it, `forget` does. `insert "c" into {{x}}` works each time. A part (`set "x.p" to "c"`) stops as `insert` does. In front of the step `insert` changed what is saved and left the name; `forget` was wrong for every given name.

The cause: what such a name stands for is worked out for the names a line's references read (`namesRead` in `src/steps/givenline.ts`), and the name in quotes is none; `changing` in `src/data/place.ts` then asks the definition itself, which can only refuse. And what was worked out is kept beside the definition: `forgetValue` there lets the kept value go and leaves the definition, which works it out anew.

### 4. `the first 2 …` passes with one there in all but a read (older)

The call (the lead's, under the judgment calls in `docs/open-items.md`): a number in a line always means that many, so `the first 2 Buttons` wants two, as `2 Buttons` does. With one there the line waits for the second and then fails, saying how many there are. So `get` and `save` are right, and the rest is to mend. With one "Pay" Button and one "Go" Button, on a page and on a session:

| The line, with `the first 2 Buttons containing "Pay"` | With one there |
| --- | --- |
| `get …`, `save … as "k"` | stops: `several are named, and 1 is there` (right) |
| `click …`, `double-click …`, `hover over …`, and `click the last 2 …` | acts on the one, and **passes** |
| `ensure … are visible`, `wait for …` | **passes** |
| `if … are visible, click the "Go" Button` | **presses Go** |
| `for …, click it` | goes through the one, and **passes** |
| `click … or the "Go" Button` | presses Pay, where Go is the first way that is there |

`click every "Go" Button in the first 2 Sections` presses in the one Section there is, and passes; by the call it wants two Sections. `get … or the "Go" Button, then click it` presses Go, which is right by the call.

The cause: `pickPosition` in `src/lexicon/evaluate.ts` gives as many of the range as there are, and `targets` there asks for the number of a count alone (`2 Buttons`: `1 found, and it needs 2`).

### 5. What is told of a run, outside what 6b-9 mended (older)

- **`inBackground('Export', …, { ifItFails: 'ignore' })`** with a check in it that fails softly: the flow that began it is `soft-failed` where that comes before the flow is over, and `passed` after. The line for it (`run "Export" in the background` with the same option) leaves the flow `passed` each time, which is the call. So it is with `soft` where no `verify` stands around. The cause: `inBackground` in `src/steps/background.ts` keeps what fails from those around it for `stop` alone.
- **A hard failure under `walk`** is told of every run beside it, as a soft one was before this step: a line fails, and `run "Export" in the background as "ex"`, which passes, is `failed` with the line's failure; an `attempt` that worked gives `false`. The cause: `guarded` in `src/steps/outcome.ts` asks whether the test has a hard failure it did not have as it began.
- **A block run in the background under its own name** (`inBackground('Up', () => attempt('…', …, { name: 'Up' }))`, and `verify` and `log`) is two runs: `waitFor('Up')` is over at once while it goes on, its count is 2, and an `attempt` that failed is told as `passed` with no value. A line, a step and a flow are one run each, as they should. The cause: `log` in `outcome.ts` takes the run for itself, so the step inside it finds none to take.
- **A flow that runs itself through another flow** is not known as one that runs itself: a wait for it ends with the inner one. `toldOf` in `src/data/keyed.ts` looks up from the flow's own scope, whose parent is the test's and not its caller's.

### 6. A given name of a map or a list is its text (older)

After `given "buyer" is {{users.ada}}`, `{{buyer.name}}` finds nothing, `{{$type(buyer)}}` is `string`, and `set "buyer.name" to "Bo"` stops with `1 match is not stored data`. So it is with a saved list and with `{{["a", "b"]}}`. `save {{users.ada}} as "buyer"` and `get {{users.ada}} as "buyer"` keep the map, and a flow is handed one whole. The lines that read a part of it stop, so nothing passes wrongly.

The cause: `givenDefinition` in `src/steps/givenline.ts` gives the reference as a text, which is filled as any text that is saved is.

### 7. What the guards miss

These put-backs fail none of the guards that the line names; the program is right in each:

- a name from `get "G" as "n"` not put back after a save that is refused (`savingOver`; the guard asks it of a `given` name alone);
- `readHere` giving one value where the first there is of an `or` is a list (`get every number in "a 12" or "lit"` gives `[12]`);
- a kept thing in a slot, as one of a list, read as any other operand (`heldHere` in `readHere`);
- an `or` that takes its first way where only a part of that is there (`(A and B) or C` with no B);
- a box that its page draws anew counted by its own place and not by its drawing (`s.press` in `onCell`);
- `endTest` with `anyway` that forgives nothing (`forgiveSofts`);
- a phrase told of no soft failure (`runPhraseCounted`): known, in the last of step 5ch's small points.

And no guard presses a row with a label or one of a grid of `<div>` (1), acts on `them` after a list with a kept thing (2), reads a given list before it is let go (3), or has a `first 2` (4).

### 8. Small points

- **`{{nickname}} or "none"`** (older): where nothing is saved as `nickname`, `get` gives nothing and `save` stops, though the call takes the first there is. `every date in "…" or "none"` and `the "Late" Button or "none"` go on to the second.
- **A row whose middle lies on the line between two cells** (borders that collapse, as many cells on each side, no padding) is pressed on a button that begins right there, since boxes are told to the pixel.
- **What a script hears further out** (`table.on('click', '.star', …)`) cannot be told, so a row is pressed on such a star; nor is a frame or a player with keys counted.
- **`data.get` and a reference** differ in 33 of 160,000 random reads, all of them lists of one in a list (`[5]` where the reference gives `5`), and in 42 of 80,000 where lists hold `null`.

## What was run

- (1) Put back alone: those of the line, seventeen with one taken apart, and seventeen of this chat's own, against the five unit files and the four browser files; the ones that failed none are above.
- (2) Runs: flows with and without a key, steps, blocks and lines with a name (`try:`, `verify:`, `1 times:`), in front, side by side and in the background, two names for each kind, so that two of one name are the rule; each goes on until it is told to pass, to fail softly or to fail. A run waits for another, and what it hears is the model's too. After each act every name is asked of in the test and in up to four of the runs. Left out of the model, once seen: flows that run themselves through another flow and blocks in the background under their own name (5). Triggers that check softly (a step ends, a phrase ends, the page loads, changes) tell the flow and the block they come in, as in front of the step.
- (2) Names: lines of one to three phrases on two names, on a session: `given`, `get … as`, `save` of a text, a list, a map and a part, `set`, `insert`, `forget`; after each line both names and all that is saved under them. And nine ways to give a name with six ways to change it, read before and not, in the recorded window `orders.uia.json`; five with five in a test.
- (3) Tables of 1 to 6 columns and 1 to 4 rows made at random (gaps, borders that collapse, fixed widths, cells over two columns), nearly half the cells with one of some twenty things: buttons, links, fields, boxes, labels, switches drawn by the page, pictures and drawings that listen, cells that listen, frames, players, components. By hand: cells over several rows, tables in tables, tables that scroll, rows below the fold, hidden cells, rows kept, looped over, dragged.
- (4) One to three things by `and`, by `or` and by both in parentheses, with `the`, `a`, `every`, `any`, `2`, `the first 2`, `the 1st`, `the 2nd` and `the last`; none, one, two or three of each there, a quarter of them after 350 ms. `click` of the list is held against `get …, then click it`, `… then click them`, `save` and `set`, with a value slot where one is pressed. 24 lists of values, references and kept things by hand, and 12 that go on with `it` or `them`.
- Beside the line: drop-downs with twins, options and groups that are off, drawn in capitals, and an option that comes later, by `select` and `set`, 36 lines: right, but that a hidden twin in front is chosen (known, step 5cu's).

### The mends

Tried together, on `09d26af6`, some 55 lines:

1. `src/snapshot/faces.ts`, `onCell`: a row is `tr` or what has the role `row`; a `label`, an `iframe`, a `video` and an `audio` take a press; what takes one counts a pixel wider on each side.
2. `lexRead` in `src/steps/lexrun.ts`: in a list, the element of a kept thing is noted with the others.
3. `namesRead` in `src/steps/givenline.ts` has the name that `insert`, or a `set` of a part, changes; `forgetValue` in `src/data/place.ts` lets the definition go with what was worked out.
4. Of finding 4, the scratch copy had the opposite of the call (`foundHere` in `lexrun.ts` content with one). It is not to be built.
5. `inBackground`: only a run that a `verify` answers for is heard around it. `guarded` and `hardFail` in `outcome.ts`: a hard failure under `walk` is told outwards as a soft one is. `runAs` in `src/data/keyed.ts` hands a run on as one still to be taken. A run with no key knows its caller (`runsStepsOf`), and `toldOf` goes up by it.
6. `givenDefinition`: a reference on its own gives what it names.

With them the 360 rows picked at random are right, and so are 70 lists, but that `the first 2` was held against today's press there; 210 programs that also have blocks in the background under their own name, `ignore` and flows that run themselves through others are the model's, and so are 5,517 lines on a session that let given lists go too, 2,810 of them with given maps. These pass with all of them in: the unit tests of `src/data`, `src/steps`, `src/snapshot`, `src/lexicon` and `src/template`, `tsc`, and on Chrome `itvalue`, `lineend`, `saveplace`, `failedpage`, `givenline`, `givennames`, `keptlists`, `several`, `severalthings`, `plainrows`, `flowruns`, `order`, `held`, `them`, `waitvalue`, `workedout` and `ordinarypages`. They are not on main.
