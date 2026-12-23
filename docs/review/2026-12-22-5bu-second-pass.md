# Step 6b-5: the second pass

Chat `pass-5bu-1222`, 2026-12-22. This chat did not build the step. It proves the line of step 6b-5 (what is told of a run, `it` in a flow, what a line on a session names) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `b3b43325`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 4 was run again at `12ab667b` (steps 6c-2, 5bm, 6b-6 and 6d-1b in it) and stands. "New" means that step 6b-5 brought it, "older" that the tree in front of the step does the same: that one was built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, in projects made as `freshProject` makes one, and in the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the ten put-backs | hold: each put-back fails one |
| (2) what is told of runs, against a model | 60 random programs of some 24 acts each (two flows, two keys, in front, tried, in the background, nested and side by side, and steps, logs and lines with a name) and 20 with runs in isolation too: every status, value, failure and count, and every `ensure the "…" Step is …`, is the model's, asked in the test and inside each run. Not clean: a soft failure of something else (finding 2), which the programs leave out |
| (3) flows behind every opener, loop and colon | hold: some 2,300 calls on a page and 1,736 in an app, each held against the same flow run by itself. A `whenever` line is in the small points |
| (4) names on a live session, against a model | 2,190 lines hold, but where a `given` name is set, added to or let go (finding 4) |
| (5) `data.get` and a reference, by a path with an index | 2,213 of 2,219 reads are the same, where 343 were not before the step. The six ask a list for a name (small points) |

The line cannot be struck yet: findings 1, 3 and 4 are the step's own. Finding 1 comes first, since a line presses a button nobody asked for and the test passes. Finding 2 is older, and needs only two ordinary lines: a run in the background is said to have failed over a `verify` that has nothing to do with it.

Mends of 1 to 4 and of the first small point were tried together in a scratch copy on `b3b43325`; each case is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. After `get A or B`, `it` is both of them (new)

On a page with an "Archive" and a "Delete" Button:

| The line | It presses |
| --- | --- |
| `click the "Archive" Button or the "Delete" Button` | Archive |
| `get the "Archive" Button or the "Delete" Button, then click it` | **Archive, then Delete** |
| `save the "Archive" Button or the "Delete" Button as "b", then click it` | **Archive, then Delete** |
| `save the "Archive" Button or the "Delete" Button as "b", then click {{b}}` | Archive |

On a page and on a session. The value is right (`then save it as "k"` keeps the first alone), so the thing and the value of one `it` are not the same. With a value in front (`get "x" or the 1st Cell, then click it`) the value is `x` and the Cell is pressed. In front of the step each of these lines stopped with `"it" has nothing to refer to`.

The cause: `lexRead` in `src/steps/lexrun.ts` notes every element the operand names in `nodes`, and gives the first value alone where the operand means one. Tried: where one value is given, `nodes` keeps the element that value is of, or none. A test of the four lines would hold it.

### 2. A run is told of a soft failure that is not its own (older)

```ts
await pb('run "Export" in the background');      // takes a while, and passes
await pb('verify the "Total" Text is "$5"');     // fails softly
await pb('wait for the "Export" Step');          // fails: "Export" failed in the background: expected … to be "$5"
```

`Export` did nothing wrong. It is told as `failed`, with the other line's failure as its `$error`; `ensure the "Export" Step is passed` fails, `if the "Export" Step is failed` is taken, and where nothing waits on it the test's end tells a second failure that never was. The same for whatever has a name and goes on meanwhile: a flow with a key, a line with nested steps, beside a flow in which a `verify` fails (`soft-failed`, with the other's message).

The cause: a run counts the test's soft failures as it begins and as it ends, and takes all in between for its own: `guarded` in `src/steps/outcome.ts`, `step` in `src/data/context.ts`, `lineStep` in `src/steps/run.ts`. Tried: each hears only what fails inside it, by an `AsyncLocalStorage` that `softFail` tells outwards. Then `Export` passed, and a flow in which a `verify` fails is still `soft-failed`.

### 3. A row is pressed on a button that stands in it (new)

A plain table of two columns as wide as each other, a "Delete" Button in the first and "Ada" in the second, with the browser's own gap of 2 pixels between them: `click the Row containing "Ada"` presses **Delete**, and passes. So does a row of four cells with the button in the second, and one whose first cell is a checkbox ticks it, one whose first cell is a link follows it. In front of the step the line ran out of time.

The call says that such a row is pressed on the cell nearest to its middle. The cause: `onCell` in `src/snapshot/faces.ts` asks only which cell is nearest, and both may be as near. Tried: a cell whose middle no button, link or field covers goes first. Then "Ada" is pressed, and in the row of four the third cell.

Where the middle of a row falls in a cell, and that cell holds a button (three columns, the button in the second), the button is pressed as Playwright's own click does. That is older, and the same rule would answer it.

### 4. On a session, `set`, `insert` and `forget` reach past a `given` name to what is saved under it (new for `set` and `insert`)

| After `save "a" as "x"`, then `given "x" is "G"` | `{{x}}` should be | It is | What is saved |
| --- | --- | --- | --- |
| `set "x" to "S"` | `S` | **`G`** | **`S`**, in the place of `a` |
| `insert "S" into "x"` | `S` | **`G`** | `a`, **`S`** |
| `forget "x"` | `a` | **`G`** | **nothing**: its whole history is gone |
| `get "N" as "x"`, then `forget "x"` | `a` | **`G`** | `a` |

The call says that a name stands over what is saved, and that `forget` lets the name go first; for a name from `get … as` it does. In front of the step `set` and `insert` were read back. An agent that tries lines one after the other loses a value it cannot get back.

The cause: `holding` in `src/data/place.ts` looks for saved values alone, and a `given` name is a definition of the scope `lineOnSession` makes (`src/steps/named.ts`). Tried: on a session, `forget` lets a definition of that scope go and stops there, and `set` and `insert` make it a value there first. Then 800 random lines are the model's, `given` among them.

Beside it: `save "b" as "x.p"` after `get "N" as "x"` puts a map in the place of the name `x` and leaves the saved `x.p` as it was. In a test the next line has no such name, and changes the saved one.

### 5. What the guards miss

One put-back of this chat's own fails none of them: `runAndKeep` in `src/steps/run.ts` telling nothing of a step kept for the run that fails. The program is right: it is `failed`, with its error and its count, where nothing was told of it before the step. Seven others of its own, for calls the line does not name, each fail one.

### 6. Small points

- **What a line saved to the run and set again stays in its history** (older): after `pb('save "5" to the run as "x", then set "x" to "6"', { name: 'let' })`, `{{$all(let.x)}}` is `5, 6`. For the test's own values it is `6`, by this step. The cause: `link` in `src/data/keyed.ts` asks whether two saves are of one map object, and the run's is another each time it is read, as `onForget` in `src/data/context.ts` knows.
- **A `whenever` line under a colon has another `it` after a step in a flow** (new): `in the 2nd Row:` over `whenever a step ends, save it to the test as "w"` over `run "F"` keeps the Row after a step of the test, and stops with `the phrase before returned nothing` after a step of `F`. The line is the test's own, so I would give it the Row each time.
- **A flow that runs itself** (older): `run "Pay" in the background`, where `Pay` runs `Pay` once more and then goes on. `wait for the "Pay" Step` is over when the inner one is, and what the outer one saves is not there yet. It follows from the call that the one to begin last is told of; a run that began inside another of its name is worth an exception for the wait.
- **An unfilled `{{it}}` in a saved text is filled later, by another `it`** (older): `wait for 1 millisecond, then save "total: {{it}}" as "x"` keeps the letters, with a warning; after `get "9"`, `{{x}}` is `total: 9`, and after `get "Ada"` it is `total: Ada`. Another line's `it` is never what the writer meant.
- **One thing in every row is kept once** (older): `click the 1st Cell in every Row` presses one in each, and `save the 1st Cell in every Row as "k"` keeps the first row's alone and says nothing. `save every Cell in every Row as "k"` saves an empty list and passes, where `click every Cell in every Row` is refused.
- **`data.require` offers files that hold no data** (new): in a project with no `data` folder, `no data value "customer"` offers `tests` and `playwright.config` among the names.
- **A name asked of a list** is the one place where `data.get` and a reference differ (older): with `[{ a: 1 }, { a: 2 }]` in `x[0]`, `{{x[0].a}}` is `[1, 2]` and `data.get('x[0].a')` nothing.
- **A step that is skipped keeps what the run before it gave** (older): `{{s.$status}}` is `skipped`, `{{s.$passed}}` `true` and `{{s}}` the older value.
- **A drop-down says less than it knows** (older): `select "Gold"`, an option that is off, runs out of time and says that the page may show a different value; `select "One" and "Nope"` names both as missing.

## What was run

- (1) Put back alone: the ten of the line, and eight of this chat's own, against the six unit files, `itvalue.e2e.ts` and `saveplace.e2e.ts`, and for two of them `ordinarypages.e2e.ts`.
- (2) Each run is a flow that goes on until it is told how to end, so runs overlap in any order. After each act the test and about half of the runs still going are asked what is told of every name, by a reference, by a question about the step and by the record. In front of the step 4 of 6 such programs are wrong.
- (3) 112 flows: seven first lines (none, a value, a press, a thing read, a check, a wait, a name) with sixteen uses of `it` after them. Each was run behind fifteen openers and five phrases, in the same line, under a colon by a line, and under a colon by a call; four tenths of these at random. In the app 91 flows behind eleven openers and four phrases. By hand: flows in flows, colons in a flow that lead nowhere new, named steps run again, `repeat` over rows and over data, `{{it}}` in code.
- (4) 60 sessions of up to 25 lines and 40 of up to 20, each line of one to three phrases on two names: saves with each place, `get … as`, `given`, `set`, `insert`, `forget`, a read. After each line both names are read, and the whole history of each is compared.
- (5) 700 values made at random, up to three deep, kept in seven ways (once, twice, an override, the worker's, a definition, in a named step, given back by a flow).
- Beside the line: 1,320 random lines that save, set, add to and let go in named lines and blocks up to four deep, the last 494 at `12ab667b`, each checked against a model of what stays under the step's name. Five of the twenty programs stop at the first small point, and nothing else is wrong in them. Drop-downs, rows and keys by hand.

With the mends in, these pass: the 564 unit tests of `src/data`, `src/steps`, `src/lexicon`, `src/template/onelookup.test.ts` and `src/snapshot/faces.test.ts`; on Chrome `itvalue`, `saveplace`, `ordinarypages` and `triggers` of `src/steps`; and 1,607 lines of the last model, the five programs among them.
