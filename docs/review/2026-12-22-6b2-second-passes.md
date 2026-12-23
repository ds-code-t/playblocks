# Step 6b-2, and part 5 of step 6b-3b: the second passes

Chat `pass-6b2-1222`, 2026-12-22. This chat built neither of the two. It proves the lines of step 6b-2 (a flow's key, isolation and declared inputs) and of part 5 of step 6b-3b (a wait for a value) under "Second pass" in `docs/open-items.md`, by running the program as each line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `3fd4a1da`, on Linux with the installed Chrome, Node 22.24, two cores. The main case of findings 1 to 7 was run again at `f71ee6f6` (steps 5au and 5bf in it) and stands. "New" means that one of the two steps brought it, "older" that the tree in front of both does the same: that one was built and run beside it. Each put-back was made alone in a scratch copy. The pages are this chat's own, in projects made as `freshProject` makes one, and in the recorded window `orders.uia.json`. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| **6b-2** (1) the guards and the six put-backs | hold: each put-back fails one. `runsIn` left out fails `place.test.ts`, not `flow.test.ts` as the line says |
| (2) what each run reads, and where its saves go | 1,008 cases (seven kinds of run, started in six ways, in a group with a key and without, with twelve things done in it) hold against a model, but for a run left for the test's end (finding 6). Then 600 random programs of flows in flows, up to five deep: every value read is the model's; 24 stopped at one refusal, that of finding 7 |
| (3) a Row passed | right as the line finds it, from a saved map, in an app, in the background, and after the page sorted or drew it anew. Not clean: a saved Row by itself (finding 2), one that says where it is (finding 3), a text in its place (finding 5) |
| (4) `check` and the run say the same words | hold for a wrong name, a missing input and a wrong kind, in some 70 lines; `check` is silent where the small points say so |
| **6b-3b, part 5** (1) the guards and the five put-backs | hold: each fails one |
| (2) lines of this chat's own, with two and three workers | saved twice, in a flow, in a cleanup, by a step kept for the run, a secret, 1 MB, nothing, `no` and 0; waits in a loop, a `whenever` line and the background, and a test that ends meanwhile: hold, and the secret is in no record. Not clean: a wait in a condition (finding 4), and a failure beside a value of 1 MB, where the run never ends (finding 1) |
| (3) a run's map another machine holds | a value that comes after 25 s is found, 26.0 s after the wait began. A machine that goes away ends the wait (small points) |
| (4) every line a refusal advises | two do not do what the line says (finding 8); the others read and do |

Neither line can be struck yet. **Finding 1 is urgent and is not of these steps:** it holds up any run that knows a password; step 5bl has taken it. Then 2 and 3, where a flow presses in the wrong browser and the test passes.

Mends of 1 to 4 and 6 were tried together in a scratch copy on `3fd4a1da`; each case is right then, but for what the finding says is left. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a failure that quotes a long text holds up the whole run, once it knows a secret (older, from step 5s)

```ts
await pb('enter "…" into the "Password" Textbox');
await pb('ensure "{{reply}}" contains "status"');   // fails; the reply is compact JSON
```

| The reply | No password typed | A password typed |
| --- | --- | --- |
| 50 KB | 3.4 s | **46 s** |
| 100 KB | | **173 s** |
| 1 MB | 56 s | did not end; stopped after 7 minutes |

These are the times of the whole run, on `f71ee6f6`. The runner's own process is at full load meanwhile.

The cause: `/\S*%\S*/g` in `#maskWords` (`src/records/reporter.ts`). On a word with no `%` it starts again at every letter, so its time grows with the square of the word's length: 11 s for 100,000 letters, for each text it is asked of. A failure's message, its stack and each step around it are asked. Compact JSON, a data address and base64 are one word each, and step 5bf's cut leaves one long word whole (`ensure "{{big}}" is "z"` still gives a message of 300,000 letters).

Tried: `.replace(/\S+/g, (address) => { if (!address.includes('%')) return address; …` and the rest as it is. Then 50 KB takes 4.6 s and 100 KB 5.3 s. A test that times it, or a check that refuses such a pattern, would hold it. That a message quotes 300 KB at all is worth a cap in the same step.

### 2. A saved Row set to an input is handed over as its text (new)

```ts
await pb('save the 3rd Row as "row"');
await pb('run "Edit" passing "buyer" set to {{row}}');        // the flow says buyer is a Row
```

| `passing …` | What the flow is given |
| --- | --- |
| `"buyer" set to the 3rd Row`, `"{{m}}"` (a map that holds the row), `"buyer" set to it` | the Row |
| `"buyer" set to {{row}}`, `"{{row}}"`, `{{m.buyer}}`, `{{x}}` of a loop's row, and `{{buyer}}` handed on by a flow to the next | **the text** `Ada open Edit` |

The flow then looks for any thing of that name, where its steps are:

- with the row saved in the first browser and the line in a second, it presses `Edit` **in the second browser's row**, and passes;
- of two rows alike it stops with `2 elements match`; once the row's state has changed on the page it finds nothing;
- `{{buyer.text}}` and `{{buyer.type}}` are nothing.

The call says that a row passed is the row, "kept before or found by the line". The guard in `flowruns.e2e.ts` has this very line, but looks only at which button was pressed, and there the text finds the same one.

The cause: a reference alone gives what an element holds (`resolveRefInner` in `src/template/resolve.ts`), and the slot of an input asks for nothing more. Tried: `handedOver` in `src/steps/lexrun.ts` reads its value with a flag that leaves the element whole. An input whose kind is a value still gets what the element holds, since `ofKind` sees to that.

### 3. A passed thing that says where it is, is taken from where the line is (new)

The line is in the first browser:

| | It takes |
| --- | --- |
| `save (the 1st Row in the "Two" Browser) as "x"`, `get (…)` | the first row of Two |
| `run "Edit" passing "buyer" set to (the 1st Row in the "Two" Browser)` | **the first row of the line's own page**, presses there, and passes |
| `… set to (the 1st Row in the "Orders" App)` | **the same row of the page** |

With the line in a browser that has no such row it fails with `nothing matches Row #1`.

The cause: `settlePlaces` in `src/steps/bind.ts` takes up the place a phrase's thing names, and does not go through what a run is passed, so `elsewhere` stays on the thing and nobody reads it. Tried: it goes through `passing` too, and `handed` in `src/steps/run.ts` reads there (`inItsPlace`). Then a Browser is right; an App needs its own reader besides. Until it can be read, a refusal is better than another row.

### 4. `if wait for … or 1 second` fails the test when the time runs out (a value new, a thing older)

`if wait for "{{run: token}}" or 1 second, save "yes" as "a", else save "no" as "a"`, and nothing saves it:

| | In a test | On a live session |
| --- | --- | --- |
| as written | **fails**: `has no value yet: timed out after 1000 ms` | `else` runs, `a` is `no` |
| `if able to wait for … or 1 second, …` | `else` runs | **the first branch runs,** `a` is `yes` |
| `if wait for the "Nope" Button or 1 second, …` | **fails** | |

The call says that such a condition goes by the value, false when the time ran out. The cause: `attempt` in `src/steps/run.ts` leaves out `inItsTime`, which `phrase` beside it has. Tried: put in for the plain `if`. The session needs the other half: with `able`, a time that ran out is no.

### 5. A text is taken where a flow asks for a type, and the type is forgotten (new)

The page has a group called "Ada" with a `Delete` button, and a Row called "Ada" with one of its own. The flow declares `buyer: { kind: 'Row' }` and clicks `the "Delete" Button in {{buyer}}`.

| `passing "buyer" set to …` | It presses |
| --- | --- |
| `the "Ada" Row` | the Row's |
| `"Ada"` | **the group's**, and passes |

With no such Row on the page the first is refused at the call, the second still presses the group's. A text no thing has (`"nobody here"`) is told by the flow's own line, not by the call, and `check` says nothing. The cause: `asKind` in `src/lexicon/slot.ts` takes a text as the name of a thing and gives it back as the text it was.

My recommendation: refuse it, at the call and in `check`: `the buyer of "Edit" is a Row, and this is the text "Ada" (the "Ada" Row)`. `docs/principles.md` says that an element type can only be found, never written. Reading it as `the "Ada" Row` is the other way, and the cost is a line that does not say what it does.

### 6. A run left for the test's end loses the place its line stood in (older; the setting new)

`run "Clean up" passing the current context when the test ends`, in a group that holds `id`:

- the flow reads no `id`: an input with a default takes the default, one without fails the test at its end. The same line without `when the test ends`, or `in the background`, has it;
- in a group with a key, what it saves and its own key go to the test;
- in a group with `isolated: true` it is not isolated: it reads the test's values and saves among them.

Clean-ups are what these words are for, and the id of what to delete is most often held by the group. The cause: `run` in `src/steps/flow.ts` leaves the work with `afterTest`, which runs it in the test's scope. Tried: the scope of the line is kept and the work runs in it. All 168 cases hold then. One thing is left: the context has to be read as the line runs, as what is passed by name is, or in a loop each pass's clean-up gets the last pass's `id`.

### 7. Background runs of one key inside two others share one entry (new)

"Order" runs `"Pay" … in the background as "pay"`, and the test runs it twice at once, `as "first"` and `as "second"`. `{{first.pay}}` and `{{second.pay}}` are two maps, as they should be. But:

- while the first's is under way, the second's is refused: `"pay" is already running in the background`, with the advice to give it a key of its own, which it has;
- once the second's has failed, `wait for the "pay" Step` in the first, whose own passed, fails with the **second's** failure (`no stock for B`), while `{{pay.$status}}` says `passed` there.

The cause: the runs under way are kept by their name alone, one list for the test (`table` in `src/steps/background.ts`). My recommendation: kept by the map each is told of in, which is what tells two keys apart everywhere else. The same list refuses a background run where a run of that name is going on in front of it. Finding 5 of `docs/review/2026-12-22-6b-second-passes.md` is of the same file, so step 6b-5 is the place.

### 8. Two pieces of advice do something else than the line says (new)

| Written, with `x` holding 2 | It advises | Which |
| --- | --- | --- |
| `wait for "{{x}}" seconds` | `wait for "{{x}}"` | passes at once and waits for nothing |
| `wait for {{x}} seconds` | `wait for {{x}}'s seconds` | is refused in its turn |
| `wait for the "Done" Text or {{pause}} duration` | a loop over `"{{a}}"` and `"{{b}}"` | has no time in it |

The first two are the most natural way to write it. What does it is `wait for "{{x}} seconds" duration`, and no refusal says so; the first two come from the reader's own guess at a small change. A saved length of time beside a wait can be written in no way today: say so, or take it.

### 9. What the guards miss

- `flowruns.e2e.ts` passes with finding 2, as said there. A check of `{{buyer.type}}` in the flow for each way to pass a row would hold it.
- No test passes a thing that stands in another browser or app than the line (finding 3), runs anything with a key or the current context when the test ends (finding 6), or has two background runs of one key inside two others (finding 7).
- `waitvalue.e2e.ts` has no condition with a wait that runs out (finding 4).

### 10. Small points

- **A row kept as `the 2nd Row`, once it is gone, is the row that is 2nd now** (older): `click the "Delete" Button in {{row}}` deletes the next one and passes; the log warns that the description was used instead. The same through a flow. A row kept by its name or by what it holds is refused, as it should be. A place in a list describes no element, so it should not stand in for one. It is a neighbour of step 5bg, with another cause (`src/steps/named.ts`).
- **A flow's name misspelt, with inputs:** `run "Drpo" passing "buyer" set to …` says `it takes no inputs`, since `"Drpo"` may be a step or a value of the test. Without inputs it says `nothing to run called "Drpo"`. `check` is silent on both, and on `run flow "Drpo"`, where the kind is said.
- **`check` is silent, and every run fails,** where a default or a set's value is of another kind than its input, and where the set a line names leaves an input unfilled. A flow by its path is step 6b-4's.
- **An input with `default: null` is refused at each call:** `the note of "Any" is a data, and this is nothing`. So a thing or a value that may be left out cannot be declared.
- **`flow "Plain" has no set of values named "x"`:** the run adds `(it has none; an input is filled by its name)`, `check` does not. The one place where the words differ.
- **`passing "page" set to "Ada"`** fails with `page.context is not a function`.
- **A number without quotes for an input of the kind `money`** stays a number, so `{{price.amount}}` is nothing; `"5"` is read as money.
- **`run test "…"` fails with `ENOENT … .playblocks/nested-…`** in a project that has no `.playblocks` folder yet, where the run has another reporter alone (older).
- **A wait for what nothing saves,** `{{env: X}}`, `{{data: x}}`, lasts its whole time and says that a run in the background could save it; `{{page: …}}`, `{{step: …}}` and `{{key: …}}` are refused. Of `{{test: x}}` it says that another test may, which none can.
- **A machine that holds the run's map and goes away** ends a wait at once, `or 45 seconds` too, with `{{token}}: https://…: connect ECONNREFUSED` (the name without its `run:`). `follow` in `src/data/runstore.ts` is written to try again each second, but the first look that finds nobody has thrown by then, so one that restarts within the wait's time ends it as well. One that is there and does not answer stops the whole worker for 30 s a look. My recommendation: a look that reaches nobody found nothing, and the wait's end says why.
- **A test's time limit does not end what it left in the background** (older): with a limit of 3 s and a flow of 12 s it lasts 13 s, and passes.

## What was run

### Step 6b-2

- (1) Put back alone: the six of the line, on the unit tests, and `handed` on Chrome.
- (2) Kinds of run: with nothing, a key, isolation, both, the current context, and that with each. Ways: a line, code, each in the background, each when the test ends. In each: what it reads of a value of the group, the test, the worker and the run; a plain save, `to the parent`, `to the test`, `to the step`, `to the run`, one under a name the test holds; `set` of the test's, the group's and a new name; `forget` of the test's and the group's. Read after it: the test, the group, the key, the group's key, the run. The random programs add saves under a key's path, keys inside keys, groups with a name, inputs and the background, and read every name by itself, by its history and under each key after each line.
- (3) Rows by six wordings and five ways to keep one, each with the page left alone, sorted, drawn anew, turned round, and the row taken out; two browsers and an app, with the line in either; loops, a flow that hands its row on, a row passed to a test.
- (4) Some 70 lines on the demo's flows and five of this chat's own, `check` beside the run.

### Step 6b-3b, part 5

- (1) Put back alone: the five of the line.
- (2) Three workers, one saving and two waiting; two with records on, whose files were searched for the secret; 16 conditions, in a test, and the main ones on a session.
- (3) A machine server over loopback: a value after 25 s; the server killed, killed and started again, and stopped while it held a request.
- (4) Some 45 refused or doubtful waits, then each advised line with its value coming a second late.

### The mends

Tried together: findings 1, 2, 3 (a Browser), 4 (a test) and 6 (the scope). These pass with them, on `3fd4a1da`: the unit tests of `src/steps`, `src/template`, `src/data`, `src/records` and `src/backbone` (665), and on Chrome `flowruns`, `runkinds`, `otherplace`, `givenline`, `waits`, `waitvalue`, `colonplace`, `atonce`, `saveplace`, `itvalue`, `ifphrase`, `ifstep`, `saidagain`, `maskplaces` and `typedplain`. They are not on main.
