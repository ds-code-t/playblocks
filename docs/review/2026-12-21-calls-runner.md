# The judgment calls of the runner, checked on main

Chat `research-calls-runner-1221`, 2026-12-21. It reviews the calls listed in `docs/open-items.md` for phase 6b (steps 1 to 5), frame reads, a still page's read, the run timeline, and steps 1c, 2e and 2f, each against main, `AGENTS.md`, `docs/principles.md`, the locks and the held calls. It changes nothing but this page.

The program under test is main at `847c723`, built on Linux with the installed Chrome, Node 22.24, two cores. Lines of this chat's own ran in a scratch project made as `freshProject` makes one, in tests and on live sessions (`npx playblocks step`, `act`). 26 e2e files that guard these calls ran each alone, and all pass. Nothing ran on Windows: a desktop's half is read in the code, or rests on the unit tests, and the line says so. Step 3h landed meanwhile: the questionable points were run again on main at `ff34091`, and all sixteen stand. Step 3o is not in it.

## The answer in short

Most calls hold. Sixteen points are questionable, the first five worth a step soon: one makes a test fail on a page that is right, one keeps a password in the run's record, one unticks a box an agent asked to tick, one lets a filter and a check answer differently, one gives test code a locator that never looks again. Four have a step already (10: 3o; 11: 5b; 12: 6b-3; 16: 6b-2); the plan names none for the other twelve. Five calls are overtaken and can be deleted or cut.

## Questionable, most doubtful first

1. **A still page's read, calls 1, 3 and 4: a change inside a web component can be missed, and the check fails.** The read is kept for 3 seconds as exact, though the observer does not count a root it has not found. A button whose `aria-expanded` turns true while `ensure the "Menu" Button is expanded` waits:

   | Where the button is | Change after 0.7 s, step time 2.5 s | Change after 3.5 s, no time set (5 s) |
   | --- | --- | --- |
   | The document | seen | seen |
   | An open root, component defined before the element | seen | seen |
   | An open root, component defined after the element | **fails** | **fails** |
   | A closed root | **fails** | **fails** |

   Call 4 says "up to 3 seconds late"; near the end of a step's time, late is never. A script loaded after the markup is how most component pages start, so call 3's case is common. The lock keeps a read while the stamp holds, and here the stamp cannot tell. Recommend: a page that holds a root the observer does not count has a stamp that is not exact, so its read is kept 750 ms, as one read from outside is; Chrome's capture lists every root, closed ones too.
2. **Step 1c, the recording's accessibility view: the password is taken out there, and kept beside it.** `diagnosis/aria.yaml` says `[redacted]`. The same record holds Playwright's own page view, `attachments/…-error-context.md`, with `textbox "Pin": pw-Qk73-held` in clear, on a plain failing run with no setting. The setting `hideSecrets` takes it out there (`******`, run), and is off by default. The principle: values in password, card and one-time-code fields are never recorded. Recommend: the copy the record keeps never holds them, whatever the setting says; `hideSecrets` then only decides about Playwright's own file.
3. **6b step 1, "checking a box is no gesture: a doer presses when the frame's states differ": `act check` twice unticks the box.** On a session, after one `snap`: `act check n53` ticks it, the same call again unticks it, and again ticks it, each answering ok (three sessions of three). The states come from the last snapshot (`gestureOf` in `src/agent/gestures.ts`, called with `r.node.states` in `src/agent/ops.ts`), which is older than the first press; with a `snap` between, it is right. The step `click` is not touched. Step 2c's pass ran the call twice and did not look at the box. Recommend: `act` reads the element's state as it is now before it decides, with a test that asks the page.
4. **6b step 4, "Finding by words": `in` and `near` keep "a second reading of one rule, left for a later pass".** Every place word has two readings, and they disagree. `ensure the "Far" Button is above the "Base" Button` holds; `ensure the "Far" Button above the "Base" Button is visible` finds nothing; `right of` does the same. The check (`relate` in `src/steps/lexrun.ts`) compares edges, the filter (`matchDescription` in `src/snapshot/query.ts`) also wants the two in one column or row. Checks and filters go through one predicate, says the principle. No step takes it. Recommend: one function for the place words, read by both, after 3h and 3m, which change `before` and `after` in both files.
5. **6b step 4, "One finder": `locateQuery` and `locatePicture` do not look again.** Asked before the button is there, `await locateQuery('the "Later" Button')` counts 0, and still 0 once it is. So `expect(…).toBeHidden()` on it passes for good, and `toBeVisible()` never can. (An element found once is found again after a redraw.) It looks like a Playwright locator and is none. Recommend: take both out of the public library; an `ensure` step says the same and waits. Outside the library's own tests, only the demo's S28 uses `locateQuery`.
6. **Step 1c, "The test's own block sets the recording's level": a step's block may only raise it.** With `timeline: { diagnosis: 'off' }` on each of three steps, the failure still wrote the pictures, the trace and the view, and nothing says the setting was not heeded; one step with `'full'` in a `light` test turned the recording on for the rest. Every setting is inherited and overridden the same way (principle 18). Recommend: what is kept from a step whose block says `off` is dropped from the ring, and a raise ends with its step.
7. **6b step 2, `enter` with no thing types "where the focus is".** With the focus on nothing, or on a button, `enter "zz"` passes and types nowhere, in a test and on a session. A test that lost its focus passes. Recommend: `enter` fails, saying so, when what has the focus takes no text; `press` stays as it is.
8. **6b step 4, "Finding by words": a cell under a header is not found by its own words, and the error denies them.** `click the "Ann" Cell` fails with `Nothing on the page is named "Ann"` and offers `"Ann 2"` (the row), while the person sees Ann. The rule may stay (`the "Name" Cell` is the cell under Name); the message may not. Recommend: it offers `the Cell containing "Ann"`.
9. **6b step 4, "The frame's ids": a text box with a list of suggestions is a Combobox and no Textbox.** `enter "O" into the "City" Textbox` fails with `no Textbox is called "City"`; Field, Input, Combobox and Dropdown find it. A person sees a text box, and built-in definitions are named by what a person sees. Recommend: Textbox takes it too.
10. **Step 2f, three calls that say no beginning of a secret is kept.** On a page that repeats the field 60 ms after each key, a passing run keeps nine beginnings in `log.jsonl` and `record.json`. Step 3k found it (its findings 1, 3 and 4: the log, file names, `watch.ndjson`, the trace), and step 3o is on it. Recommend: 3o rewrites "nothing the page shows is noted", "a line that tells how the secret begins" and "the watch masks a known secret" to what holds then.
11. **Step 2e, "A live session answers as a test does": not yet.** `save "5" as "n", then ensure "{{n}}" is "5"` fails; `verify` and `try` answer ok with `done: []` and no word of the failure. Both are step 5b's. Recommend: keep the call, and 5b proves it line by line.
12. **6b step 2, `get` from elements is refused on a live session.** On a browser session `get every Button` says it "needs a browser page", "because the step runs in an app". Held call 4: an agent never gets a different answer. Step 6b-3 rewrites `get`; recommend it says there that a session's page is a page.
13. **6b step 4, the state rules: a list with nothing chosen is `blank` and `filled` at once.** `empty` and `filled` fall back on the text of its options (`src/element-types/states.ts`), where the call says a field's value decides. `ensure the "Many" Listbox value is ""` fails too, against frame reads (4). Recommend: where an element has a value, the value decides, as for `blank`.
14. **Step 2e, "A setting comes from the last layer that set any of it": true of a run, not of what is shown.** With `bench` off, `settings.show` still lists `bench.after` 3 and `bench.timeoutsAcross` 2 as in force. Step 3f found it (its finding 9), and no step of the plan takes it. Recommend: 6d-1, which works on the table.
15. **6b step 1: the agent's `act` keeps its own names** (`dblclick`, `rightclick`, `type`). The grammar says `double-click`, `right-click`, `enter`, and an agent meets both in one session. There is one way to write each thing, and nothing old is kept. Recommend: `act` takes the grammar's words, with its next change.
16. **6b step 2, `run "<key>"` falls back to any value with that key.** `run "greeting"`, a data file's key, passes and runs nothing. Recommend: `run` takes what runs (a flow, a test, a named step, a service call) and refuses the rest, with 6b-2, which rewrites the line.

## Overtaken, to delete or cut

- **6b step 4, "the table's two rules agree on a page": delete.** Overtaken by the one finder: `src/element-types/states.ts` holds the frame's rule alone, so there are no two rules, and the one difference it keeps is gone (an element with no size fails `is visible` with `no size` and holds `is hidden`). Point 13 is what is left of it.
- **The run timeline, "The Workbench": delete.** Overtaken by step 1b's call (the Run menu has three choices) and step 2e's (what a Workbench run sets by itself is on the row): one test runs `dense`, several run `light`, and there is no switch "Dense timeline".
- **The run timeline, "The parts keep their names": cut** "`light` is what plain runs kept". Overtaken by step 1c: plain runs are `onFailure`. The list of parts that are the same at every density lacks `bell`.
- **The run timeline, "A general pin": cut** "Held call 63's other parts stay held". Overtaken by the lock of 63 and by 6d's design (a line sets a setting; a pin holds on its own block, which it does not today: `profile({ timeline: 'dense' })` after a pin in the same test was taken, and 6d-1 fixes it).
- **6b step 4, the checks as doers: cut** "keyed by the check's mode word (`ensure`, `verify`)". Overtaken by step 2e: a check is one action, `ensure` (`src/steps/checks.ts` has one doer).

Three calls only record a removal and leave Dan nothing to undo, so they can go with the next sweep: step 1c's "`watchPictures` goes", step 2e's "The verb `audit the page` is gone", and 6b step 4's "The plan's names" (its `none` and `count` are in three groups).

One needs Dan, not a build: 6b step 4's "One finder" rewrote the principle on live pages "for Dan to read". It is right as it stands on main; the lead can show him the one sentence.

## Each call

"Holds" means it was run and does what it says, unless the line says "read" (seen in the code) or names the e2e file it rests on.

### 6b, step 1: the surface and the gestures

| Call | Verdict |
| --- | --- |
| A gesture is mechanics only; checking a box is none | Questionable, 3 |
| A browser takes every gesture in one function | Holds (read: `giveGesture`, called by the driver and the page adapter) |
| A Windows desktop refuses the middle button and held keys, naming them | Holds (read: `src/driver-windows/driver.ts`; not run on Windows) |
| One finder behind both adapters visits the elements | Holds (read: `src/steps/finder.ts`; `every`, `any` and `in every Row` run) |
| `act` keeps its own names | Questionable, 15 |
| A desktop's input is noted as the gesture's kind | Holds (read) |

### 6b, step 2: the doers by family

| Call | Verdict |
| --- | --- |
| What only a test reaches is refused on a session, naming a test | Holds: `navigate to the "Portal" App`, `run "Checkout"` |
| `enter` and `paste` press the field and type at its end | Holds: `a@b.c` becomes `a@b.cx` |
| `enter` with no thing | Holds in a context (`in the "Name" Textbox, enter "ww"`); questionable where the focus is, 7 |
| `press` and its keys; `scroll left` and `right` go across | Holds on a page; a desktop is read |
| `select` opens a list of the page's own making | Holds, on a native list and on a made one; `act select` ran on the native one |
| `it` after a drag is the thing dragged | Holds on a page (`drag the "One" List Item to the "Bin" Section, then ensure it contains "One"`); a desktop is read |
| The kit keeps, forgets, says and gives `it`; no list of words for a page that is not open | Holds (read; `forget`, `log`, `save` run on a session) |
| `set` asks what the field is | Holds: `set the "City" Combobox to "Oslo"` types; frame reads (6) says the same, one can go |
| `save` of an element keeps what a person reads | Holds |
| `log`, `return`, `call`, `forget` run on a session | Holds: `call "getPrice"` is refused only for having no such call |
| `get` from elements is refused there | Questionable, 12 |
| `run "<key>"` falls back to what a key names | Questionable, 16 |
| A disabled element on a desktop is waited for by every gesture | Holds (read) |

### 6b, step 3: one loop for both adapters

| Call | Verdict |
| --- | --- |
| A live session has every structure of a test | Holds: `or`, `if able to … else`, `3 times`, `in every Row containing "A-"` run; the failure slots run and tell nothing (11) |
| `repeat for every Row` over values is refused on a session | Not reached: `repeat for every Row, click …` is no sentence (`"repeat" is not a known word`). Recommend the call names a line that reads |
| A group's context ends with the group; a Dialog's answer after every phrase; a phrase in a desktop app is one phrase of the loop | Holds (read; the Dialog's test runs on Windows only) |
| The lexicon's unused exports went | A record of a removal; can be cut |

### 6b, step 4: a page's finding from the frame

| Call | Verdict |
| --- | --- |
| One finder, the level `isolated` | Holds, but `locateQuery` and `locatePicture`: questionable, 5 |
| What still needs `page` | Holds: `set the Clock to …` is refused naming the level; the focus drops between phrases |
| Pictures | Holds: a button 1,800 pixels down is pictured, then clicked; `partshot.e2e.ts` |
| The frame's ids | Holds for the shadow roots (`closedroot.e2e.ts`, `relations.e2e.ts`); the combobox: questionable, 9 |
| Finding by words | Questionable, 4 and 8 |
| Human mode in the frame | Holds: 3-pixel text, a closed `details`, a hidden twin, `hidden` with nothing found |
| Steps | Holds: a frame as a context, `click the "Hid" Button` names the "More" Button |
| Finding again | Holds: one gone with nothing like it is skipped; `every.e2e.ts`, `itidentity.e2e.ts` |
| Diagnosis from the frame | Holds; the names it offers can mislead (8) |
| The plan's names | Holds; only a record of a removal |
| The table's two rules agree | Overtaken |

### 6b, step 4: the checks and the outcome verbs

| Call | Verdict |
| --- | --- |
| The checks are one doer | Holds; "keyed by the mode word" is overtaken |
| The outcome verbs are one doer; closing a browser, a tab, an app is the side's own | Holds (`outcomeverbs.e2e.ts`) |
| A check looks again every 100 ms, one read waits a second at most | Holds, but on a page whose changes it cannot tell (1) |
| `E_ASSERT`, `E_NOT_FOUND`, `E_STALE_REF` are false in a condition, any other error is broken | Holds (read, in `src/steps/run.ts`; not each code run) |
| `value` by the comparing rules; a count as numbers; `none` holds when nothing shows | Holds |
| `it holds for N of M`; `that a person can see`; `too small to read (3 px)`; the options it has | Holds, each seen |
| The outcome verbs on a desktop | Holds (read; not run on Windows) |

### 6b, step 5: a bare reference's need

| Call | Verdict |
| --- | --- |
| Asked where a doer is looked up, before it acts | Holds: `click the "Name" Textbox, then dismiss it` and `enter "x" into it` after a Button are refused, naming the tag and the types that carry it; a Dialog is dismissed |

### Frame reads

| Call | Verdict |
| --- | --- |
| (1) Text runs joined by where they are drawn | Holds for `left right`; a word that wraps gets a space at the break (`R-1042-77-ABCD` is not found), step 3m's |
| (2) A field's full value is held in memory only | Holds in what PlayBlocks writes; Playwright's copy does not (2) |
| (3) `data-pb-value-length` | Holds (read) |
| (4) A list with nothing chosen | Holds for one choice (`Pick`); for several, questionable, 13 |
| (5) Checks and `set` read the frame | Holds: `ensure the "Password" Textbox is "secret"` |
| (6) A dropdown holds the options chosen | Holds; its second half repeats 6b step 2 |
| (7) `builtin:pickable` from the frame | Holds (read) |
| (8), (10) What scrolling brings in counts as drawn | Holds: a button 1,800 pixels down is visible; one under a fold or a cover is not |
| (9) `the`, `a` and `any` | Holds: `the` stops at two and names the ways out, `a` takes the first, `any` takes each and none without failing, `any 2nd` the second, a hidden twin never stops `the` |
| (11) What a person types in is the element's kind | Holds (`stateparity.e2e.ts`), but for point 9 |
| (12) S30's kept pages | Not run: `src/config/consumer.e2e.ts` takes 4 to 5 minutes. A note on one test, no design; it can go |

### A still page's read

| Call | Verdict |
| --- | --- |
| (1) 3 seconds while both stamps are exact, else 750 ms | The numbers hold (`capture.e2e.ts`); what counts as exact: questionable, 1 |
| (2) The observer counts at `isolated`, none at `outside` | Holds (`feed.e2e.ts`); at `outside` a step that finds is refused anyway |
| (3) A root attached later is found once something is added under it | Questionable, 1 |
| (4) A closed root's attribute up to 3 seconds late | Questionable, 1 |

### The run timeline

| Call | Verdict |
| --- | --- |
| The parts keep their names | Holds: `light`, `onFailure` and `dense` keep what they say; one line overtaken |
| The ring is written on failure at every density | Holds for `onFailure` and `dense`; `light` has none, so "at every density" should say so. A passing dense test keeps the deep log and a viewer |
| A general pin | Holds from the launch (`PLAYBLOCKS_PIN=timeline` beats a test's `dense`); two lines overtaken |
| The Workbench | Overtaken |
| The density a record states | Holds: the record says `light`, `onFailure` or `dense` as the test ended |
| Agents | Holds: `session.start --profile`, `session.profile --profile '{}'`, `step --profile`; `--dense` and an unknown setting are refused |
| A link by address; who started a request | Holds (`links.e2e.ts`) |
| A step's own input | Holds (read: `stepInput`) |
| The watch follows the density | Holds (`livepage.e2e.ts`) |

### Step 1c: the bell and what a failure keeps

| Call | Verdict |
| --- | --- |
| The light bell is the default | Holds; step 2c measured 6 to 8% a page. On a page of 3,000 rows its read costs 0.9 s a click, step 3e's |
| The small picture; when it listens; what is an animation; the heavy bell; what a ring keeps | Holds (`toasts.e2e.ts`). Seen: words that show for 0.9 s are logged, pictured and kept as a page; 4 s into `wait for 6 seconds` they are not, as the call says |
| The bell rings in tests only | Holds until step 3b gives an agent the glance; delete it then |
| What appeared | Holds: a plain line of text rings, as `generic "Late words"` |
| The recording keeps the small pictures at `light` too | Holds (read) |
| The screen at full size is the part `screen` | Holds: only the `dense` failure kept it |
| `watchPictures` goes | Holds; only a record of a removal |
| Plain runs are `onFailure` | Holds; the cost is step 2c's measure, 2 to 3% |
| An agent's session follows the same default | Holds; `session.profile` says `onFailure` though a session keeps no recording, which tells an agent something untrue. Small |
| The test's own block sets the level | Holds for the test's block; a step's: questionable, 6 |
| The accessibility view never holds a secret field's value | Questionable, 2 |
| DevTools reads and ref lookups run one at a time | Holds (`refs.e2e.ts`); step 3e reworks it for remote runs |
| The budget on a remote browser | Not run here; step 3e measures it again, and its numbers replace these |

### Step 2e

| Call | Verdict |
| --- | --- |
| The hand-over goes through DevTools | Holds (`refs.e2e.ts`, `closedroot.e2e.ts`) |
| A lost element says why | Holds (read) |
| Selector engines registered again | Holds (`closedroot.e2e.ts`) |
| A check is one action, `ensure` | Holds: `parse` gives `ensure` with `"ifItFails":"soft"` |
| A live session answers as a test does | Questionable, 11 |
| A refused line is a failed step | Holds (step 3f's pass) |
| A setting comes from the last layer | Holds for a run; what is shown: questionable, 14 |
| What a Workbench run sets is on the row | Holds (read: `workbench` in `src/settings/table.ts`) |
| A type holds a type's parts and nothing else | Holds: `accepts` is refused and the file untouched. `defs.add` drops parts, step 3m's |
| How near a name must be for `unknown-type` | Holds: `Chekbox` asks, `Red Button` does not. `check` does not ask yet, step 3m's |
| A tag's explanation names no list of words | Holds (its test) |
| `audit the page` is gone | Holds; only a record of a removal |
| A selected step's outline | Not run: the Workbench's look is Dan's |

### Step 2f

| Call | Verdict |
| --- | --- |
| An element over several lines is where its lines are | Holds: `terms` beside a wrapped link is clicked; `wrapped.e2e.ts` |
| A block broken over two columns covers nothing | Holds: nine wrapping links in two columns, each clicked |
| While a secret is typed, nothing the page shows is noted | Questionable, 10 |
| A line that tells how the secret begins says `[redacted]` | Questionable, 10 |
| No picture is looked at while a secret is typed | Holds (read; `typedsecret.e2e.ts`) |
| The watch masks a known secret when it writes a row | Questionable, 10 |
| A text kept short is cut between two words | Holds (read) |
| Not covered: a secret typed by plain Playwright code | Holds, and is the honest limit |

## Calls this chat made

- A call whose words are right for a run and wrong for what is shown is questionable, not overtaken.
- A call that a step already open will change stays "holds" or "questionable" with the step's name; it is "overtaken" only when main already differs.
- The first version of this page was pushed after the leftover check alone, against the project's rule; `npm run backbone`, the type check and `npm run check` ran right after it and passed, and ran before each later push.
