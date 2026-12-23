# Step 6c-6: the second pass

Chat `pass-5ek-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6c-6 (what a custom step gives back, a line's own profile, the steps in definitions' code, a named profile in the Workbench) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and the lines of this pass in `docs/plan.md`.

The tree under test is main at `565b36aa`, on Linux with the installed Chrome, Node 22.24, two cores. The guards and every finding were run again at `d0f0694e` (6a.8, 6c-8 and 6c-10 in it) and stand. "New" means that the step brought it, "older" that the tree before the step (`4be5b422^`), built and run beside it, does the same. The projects and pages are this chat's own; the app is the demo's recorded Notepad. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | the six files pass on both trees, and each of the 31 put-backs the line names fails a file it names. Of 28 beside them, 10 go unnoticed; four of those change what a test does or tells (finding 10) |
| (2) what a custom step, a flow and a function of the project hand back | some 200 lines: a thing got, typed by `gives`, kept, passed in and handed on, through two steps, through flows of other profiles, in a frame, in a shadow root, in an app. A press, a check, a save and a place after it all take that one. Several are `them`; a value and nothing leave the thing before, as the step's call says. A hundred steps at once mix up no names. **Not so: a list of kept things (2), a press in an app (3), what Playwright itself gives (5)** |
| (3) a line with a profile of its own | right for states, types, value types, functions, users, adverbs, named selectors, custom steps, in a test, a flow, a step's code, a loop, the background, with `verify`, `try`, `reuse`, a name, a reference; 175 lines of four profiles beside each other, none wrong. What it saves stays, its words do not. A secret that only its profile knows is masked. **Not so: a given line (1), the check of a line kept for the run (4)** |
| (4) `check` and `defs.usage --uses` | both read the code of custom steps, functions, adverbs, users, values, profiles' bodies and the files beside them, each under its folder's profile. **`--uses` leaves out what `pb.test` asks (8), and `defs.add` refuses code that is right (7)** |
| (5) the Workbench under a named profile | typed, picked, pasted, turned to text and back, undone, saved: right in a test that says `profile('Shop')` first. **Each such step is marked as one that does not read, and every other way to name a profile is not known (6)** |

**Findings 1, 2 and 3 are urgent**, each passes a test that did not check, or did not press, what its line says. They were sent to the lead as they were found. The line can be struck once the findings are placed.

Mends of 1 and 4 to 9 were tried together in a scratch copy, some 100 lines; what is left of each is said there, and what passes with them is at the end.

## Findings, most important first

### 1. Urgent: a given line reads with its own profile, then forgets it, and "does not exist" holds (new)

Pega alone has the state `cheap`, and Bo's Row is cheap.

| The lines | |
| --- | --- |
| `given "z" is the cheap Row`, with `{ profile: 'Pega' }`, then `ensure {{z}} does not exist` | **holds** |
| the same, then `ensure {{z}} is not visible` | **holds** |
| the same, then `click the "Pick" Button in {{z}}` | `no Row was found` |
| the same, and the second line with `{ profile: 'Pega' }` too | fails, as it should |

Before the step the given line was refused (`"cheap" is not a known word`). With a profile that only compares otherwise (`comparison: 'loosely'`, `the Row containing "bo"`), it is older.

The cause: `lineStep` in `src/steps/run.ts` reads the line under its profile and hands `addFused` the line without its options. The thing is worked out by the step that uses it, under the profile in force there, where a state that no definition gives describes nothing.

Tried: the line is refused, as a `whenever` line with a profile is (`a given line holds no settings`). My recommendation is that one, since two profiles for one name would be hard to follow. Left either way, older: a name given under `profile('Pega')` and used by a line with `{ profile: 'Shop' }` is asked for a state Shop has not, and "does not exist" holds. A state in a thing that no definition in force gives could stop the line, as a type does (`unknown category "Order"`).

### 2. Urgent: `get` of several kept things leaves the thing before as `them` (older; left by the step)

`{{bo}}` and `{{cy}}` are kept Rows. Each line begins with `get the "Ada" Row, then`, and ends with `then click every "Pick" Button in them`. On a page and on a live session alike:

| In between | Pressed |
| --- | --- |
| `get {{bo}}` | Bo's |
| `get {{bo}} and {{cy}}`, `get any of {{bo}} and {{cy}}`, `get {{bo}} or {{cy}}` | **Ada's** |
| `get {{bo}} and the "Cy" Row` | **Cy's alone** |
| `get the "Bo" Row and the "Cy" Row` | Bo's and Cy's |

A check in the place of the press (`ensure they contain "Bo"`) reads Bo's and Cy's words, and holds.

The cause: the binder of `get` in `src/steps/bind.ts` marks a lone reference as the thing it names (`whole`), and a list of references gives texts. Not mended: it meets the things a name holds of step 6a.8 (`thingsHeld` in `src/steps/named.ts`, `eachThing` in `src/lexicon/evaluate.ts`).

### 3. Urgent: in an app, what a step's code pressed is not handed back (older; left by the step)

| In the app | `it` is |
| --- | --- |
| `get the "Help" Menu Item, then click the "File" Menu Item, then save its label as "w"` | File |
| `get the "Help" Menu Item, then '(press file)', then save its label as "w"`, whose code is `return pb('click the "File" Menu Item')` | **Help** |
| `'(press file)', then click it` | refused: `"it" has nothing to refer to` |

So with a flow in its place (`run "File flow"`), and with the browser in front and the app named in the code. The guide says that `it` is that Button. A press after it acts on the thing before, and passes.

The cause: the note that stands for the element is made for a page alone (`referenceTo` in `runPhrase`, `src/steps/run.ts`); in an app `pb` gives nothing. A thing that is got there is handed back right. Not mended.

### 4. The `check` of a line kept for the run is read without the line's profile (left by the step)

`save the cheap Row as "k"`, given `{ profile: 'Pega', name: 'kept', reuse: 'run', check: … }`, asked in the second test of a run:

| `check` | |
| --- | --- |
| `ensure the "Bo" Row is cheap` | stops the test: `"cheap" is not a known word` |
| `ensure exactly 3 Orders exist`, a type of Pega's | looks for its time, says no, and **runs the step again in every test**, with nothing said |

`check` on the command line reads both under Pega and says nothing. The cause: `readLine(opts.check)` in `reuseStep`, `src/steps/run.ts`. Tried: it is read as the line is, and asked with the profile started. Both hold then, and the step is kept.

### 5. Code that gives back what Playwright gives stops the line (older)

| The code of a custom step, or a flow | |
| --- | --- |
| `(_none, { page }) => page.goto(url)` | `Maximum call stack size exceeded` |
| `(_none, { page }) => page.getByRole('row', { name: 'Bo' })`, or `page` itself | the same |
| an object that holds itself | `Converting circular structure to JSON` |
| the same `page.goto(url)` with nothing given back, or in a `step(…)` of the test | right |

The page has been opened by then; the line fails while its record is written, and no word says why. It is the shortest way to write a step that opens a page. The cause: `lightValue` in `src/steps/run.ts` hands the object on where its JSON is short, and `maskValue` in `src/template/resolve.ts` walks all it holds. Tried: anything that is no plain data is told as its JSON says it. All lines run then; `{{it.a}}` of an object that holds itself still stops.

A Locator given back is a value, and never `it` as a thing: `then click it` says that there is nothing to refer to. A call to go over: a Locator could be the thing it finds. My recommendation is to leave it, and to say in the guide that a thing is given back by a `get`.

### 6. In the Workbench, a step under a named profile is marked "This step does not read" (older), and most ways to name one are not known

A test that says `profile('Shop')` and `ensure the "Ada" Row is archived`, a state of Shop's: the step is drawn as a line now, and carries the warning `This step does not read, so nothing else can be checked: … "archived" is not a known word`. So does every step that uses a word of its profile. The operation `hints` (`src/steps/ops.ts`) reads all steps under the project, and has no input for a profile.

The page's own answer to which profile a block is under (`profileAt` in `src/workbench/site/profiles.js`) knows a `using` block and the first `profile('…')` of a test, a group or a describe:

| Where the profile is named | As the file opens | Text to a line and back; a line picked after it |
| --- | --- | --- |
| `profile('Shop')`, first in the test | a line | right |
| the line's own `{ profile: 'Shop' }` | a line | stays text |
| the line it is nested under | a line | stays text; not read, kept as text |
| a second `profile('Pega')` further down | a line | stays text; not read, kept as text |
| `test.beforeEach(() => { profile('Shop'); })` | a line | the same |
| a flow, by its options or in its body | a line | the same |
| a step in front of `profile('Shop')` | a line | **a word of Shop's is taken there, and a run refuses it** |

Tried, some 40 lines: `hints` takes the profile of each step, and `profileAt` reads the options, the flow, and the last `profile('…')` in front of the step. All rows are right then but the hook's, whose block is not in the window with the test. My recommendation: `spec.open` says of each step which profile it is under, since `annotateSteps` has just asked (`byProfile` in `src/workbench/ops.ts`), and the page keeps that. Then the rule is in one place, `src/spec-steps`.

### 7. `defs.add` and `check` refuse code that is right (new)

The names a custom step's code takes are cut at each comma (`takenByName` in `src/steps/definitioncheck.ts`), in a comment or a text too:

| The code begins | |
| --- | --- |
| `async ({ row /* first, second */ }) =>` | `its code takes "second", which is no slot of it` |
| `async ({ row, // the row, as given` | the same, of `as` |
| `async ({ row = 'a, b' }) =>` | the same, of `b` |

Tried: comments and texts are taken out first, one line. Right then, and a wrong name is still refused.

### 8. A word that only `pb.test` asks counts as used nowhere (older; left by the step)

`if (await pb.test('the "Ada" Row is dear')) …`: `defs.usage project/state/dear --uses` lists no such line, in a test or in a definition's code, and the Workbench asks it before it switches one off. The claim is found, then read as a line, which it is not (`linesUsing` in `src/workbench/defsops.ts`). Tried: it is read as the check it is, as `check` does. Listed then.

### 9. An error whose message cannot be set is lost (left by the step)

What the code throws is told with the step's name and line. A frozen error is told by one that says the same. These are not, and the line says something else:

| Thrown | The line says |
| --- | --- |
| a `fetch` or a wait stopped by `AbortSignal.timeout(…)` | `Cannot set property message of  which has only a getter` |
| what zod 3 throws where data does not fit | `Cannot set property message of [object Object] which has only a getter` |
| an error that is sealed | `Cannot add property Symbol(step), object is not extensible` |

A flow tells the first two right. The cause: `errorThrown` in `src/steps/adderror.ts` asks `Object.isFrozen`. Tried: it asks whether the message can be set. All are told right then.

### 10. What the guards miss

These put-backs fail none of the step's files, and something changes with each:

- a kept thing that a session, or an app, gives is no `it` for a press (`heldInApp` in `src/steps/ondriver.ts`): `get the "Ada" Row, then get {{bo}}, then click the "Pick" Button in it` presses Ada's on a session;
- a line is masked without its own profile (`maskLine` in `lineStep`): a secret that only that profile knows (`try the "Shopcode" Textbox is "…"`) stands in clear in the log, the record and the watch;
- `defs.usage --uses` does not ask a line's own profile (`c.profile` in `linesUsing`);
- a frozen error's place is lost (`same.stack` in `errorThrown`).

Unnoticed as well: `runsInApp` in `itIsGiven`, a `$&` in a message, the two readings of a mode word under the line's profile, the profile of `Show as text` and back, and the body of a named profile that a line is given (`startProfile`). Each finding above would make a guard too.

### 11. Small points

- **A line given a profile there is none of is in no record and no report** (new): `pb('log "x"', { profile: 'Nope' })` stops the test with `no profile "Nope"`, and the log has no such step. It is asked before the step begins; a line that does not read is a failed step.
- **A user of a profile acts on after the line** (older): after `User "Vera" saves …` with `{ profile: 'Pega' }`, where Vera is Pega's, every line after it stops with `there is no user "Vera"`, until another user acts. A call for Dan: the user stays, and the message says which line set it, or it goes with the line's profile. My recommendation is the second.
- **What a run keeps under its key is the note, not the thing** (older): after `run "Press flow" as "x"`, `it` is the Button and `click {{x}}` says that `{{x}}` holds a value. A flow that gives two Rows keeps a list there that `for every Data in {{x}}` goes through and `for every Row in {{x}}` does not.
- **A function of the project that waits for its thing** (older; `run: async () => pb('get the "Bo" Row')`) is right in `get` and in a slot; as a place (`in {{$found()}}`) the line stops with `holds a value ({})`.
- **A list of presses is a list of notes** (older): code that returns what two `click` lines gave, as a list, gives two notes. Tried: each is handed back as its thing.
- **A refused date, amount or decimal in a slot offers no line to try:** `'(date (2026-01-02))'`, `'(pay ($5.00))'`, `'(take (5))'` into a text. Words do (`slotInQuotes` asks for a letter).
- **A message that is JSON** (zod 4's) has the step's name put in its second line, in the middle of the JSON.
- **Files of a profile's folder that `check` does not read** (older): a helper in `.js` or `.mts`, and lines written `p.pb(…)` or by another name of `pb`. A step given its options by a name (`pb(line, SHOP)`) is read by `check` under the project, and refused there.
- **`6c passes: step 6c-6` in the plan was this same line;** it leaves the plan with this one.

## What was run

- (1) Each put-back alone in a scratch copy, against the files the line names; the 28 others against those that touch them.
- (2) and (3) in tests of a table, a section, a frame and a component, in a recorded app, and 72 lines on a page and on a session side by side. Every way to give a thing, by every way to use it.
- (4) on a project with a wrong line and a used state in the code of each kind, and 60 definitions given by `defs.add`; 50 lines read by the grammar for what fills a slot.
- (5) a dozen openings of the window, by its keys and its menus.
- What a line costs, the median of 40, in ms, three times: `log "x"` 99 to 119, with a named profile of its own 118 to 168, with one that has a body 238 to 330.

## What passes with the mends

The unit tests of `steps`, `settings`, `template`, `data` and `spec-steps` with `check.test.ts` and `backbone/customstep.test.ts` (763), and on Chrome both `customstep` files, `givenline`, `givennames`, `twoprofiles` and `flowruns`.
