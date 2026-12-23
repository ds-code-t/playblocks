# Step 6d: the second passes of 6d-1a, 6d-1b and 6d-2

Chat `pass-6d-1222`, 2026-12-22. This chat built none of the three steps. It proves their lines under "Second pass" in `docs/open-items.md` by running the program as each line says (held call 57), and changes nothing but this page and the passes' line in `docs/plan.md`.

The tree under test is main at `e6433182`, on Linux with Chrome 159, Node 22.24, two cores. The main case of each finding was run again at `8727d993` (steps 6c-4, 5bw, 6c-3 and 5br in it) and stands. Steps 6d-1a and 6d-2 had a pass on an older main (`docs/review/2026-12-22-5j-second-passes.md`), so what it ran is not all run again: its findings are, and the main cases of each point. 6d-1b had none. "New" means that step 6d-1b brought it, "older" that a block's own settings do the same, so it was there before a line could set one. Each put-back was made alone in a scratch copy. The projects are this chat's own, made as `freshProject` makes one. Nothing ran on Windows.

## The answer in short

| Line | Result |
| --- | --- |
| 6d-1a, a setting given by a reference | **Clean.** What the earlier pass found is mended: the test notices a file kept though it could not be filled |
| 6d-1b, a setting changed by a line | (1) and (4) hold. (2) holds: 150 random programs, 44,051 reads, each what a model says. (3) holds: 34 settings were tried by what they change, and each changes the very next phrase as far as a block's own value does; two of them fall short on a block too (findings 2 and 7). (5) **not clean:** a live session says that a setting holds which nothing there reads (3), and the panel, the hint and `settings.lines` know no pin, no named profile and no second pass of a loop (5) |
| 6d-2, PlayBlocks' own cost, shown | **Clean but for one small point** (finding 8). The leak and the steps inside a flow, which the earlier pass found, are mended |

The lines of 6d-1a and 6d-2 can be struck. That of 6d-1b cannot yet.

**Finding 1 is urgent.** It is older than 6d and was sent to the lead as it was found, with 2: both are step 6d-3.

Mends of 1, 2, 4, 6, 7 and part of 3 and 5 were tried together in a scratch copy; each case is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a profile's body never runs in a project that is not a module (older)

```ts
// profiles/default/profile.ts
export default profile({}, async () => {
  profile({ phrasePause: 44 });
  await pb('whenever the "something-went-wrong" signal shows, fail the test with "broken"');
});
```

| The project's `package.json` | The body |
| --- | --- |
| none, or one with no `type` (what `npm init` writes) | **never runs** |
| `"type": "commonjs"` | **never runs** |
| `"type": "module"`, as in the demo | runs |

The same for the body of a named profile. Nothing says so: `check` is clean, the tests pass, and the settings in front of the body are in force. So a guard written there guards nothing, and a line there that sets a setting (point 2 of the line) sets none.

The cause: `runMasterBody` and `runNamedBody` in `src/settings/master.ts` read `mod.default.body`, and a project compiled to CommonJS has its default export one level further in, as `importCode` in `src/steps/definitioncode.ts` says and does. Tried: the same there. No test runs a body in a project with no `package.json`.

### 2. A check of two values never asks the setting `comparison`, and passes wrongly (older)

With `comparison: 'precisely'` in force, by a block or by a line, and `code` holding `AB  12` with two spaces:

| The line | |
| --- | --- |
| `ensure "{{code}}" is "AB 12"` | **passes** |
| `ensure "{{code}}" precisely equals "AB 12"` | fails, as it should |

So with `literally`. With `loosely` and `numerically` a line fails that should hold (`ensure "ABC" is "abc"`), in an `if` too. A check of a thing on the page reads the setting. The cause: `compare`, `saysIt` and `holdsOn` in `src/steps/checks.ts` hand on the line's own adverb and never the setting's. Tried: `a.compare ?? currentSettings().comparison`.

### 3. A live session says that a setting holds which nothing there reads (the words new, the gap older)

`set the "visibility.opacity" setting to "0.5"` answers `visibility.opacity 0.05 → 0.5, to the end of the session`. The next line on that session is as before, where the same two lines in a test go another way:

| Set by a line | In a test | On a session |
| --- | --- | --- |
| `visibility.opacity` 0.5, `visibility.size` 5000 | `is visible` fails | passes |
| `level` `outside` | a click is refused | **the click is made** |
| `humanMode` `full` | a see-through button is pressed | `nothing matches` |
| `phrasePause`, `chainedPause` 1,200 | the pause is made | none |
| `autoScroll` `false` | a click out of view is refused | the click is made |

The root profile's own values for these are not read there either (tried for six of them). `waitTime`, `conditionLook`, `reveal`, `unresolved`, `comparison`, `emptyEvery`, `dateOrder`, `decimalMark` and `names.iconPictures` are.

**New: `comparison` holds from the next line on, not from the next phrase.** `set the "comparison" setting to "loosely", then ensure the "Alpha" Button text is "ALPHA"` fails on a session and passes in a test: the evaluator takes the setting once, as the line begins (`src/steps/lexrun.ts`). Tried: it reads it when it asks.

My recommendation: a session's steps read what a test's do, since an agent tries a test's lines there; until one does, the reply says that a session does not read it. For `level` that needs a decision: a session acts at `level.agents`, so the line may be refused there, with those words.

Settings given with `session.profile` or `--profile` are still not read by a step but for the two that finding 8 of the earlier pass names, so `clear the "waitTime" setting` after `session.profile --profile '{"waitTime":888}'` says `unset, as the blocks have it`.

### 4. A whenever block drops the options on its line (older)

```ts
await pb('whenever the page loads, log "x"', { profile: { waitTime: 1234 } }, async () => { … });
```

`waitTime` is not set inside it. `name` and `defines` do nothing there either (`{{watched.$status}}` is nothing); `skip` and `ifItFails` work. On a group, an `if` and a loop all of them do. The Workbench opens such a block with its settings, offers "Settings…" on it and saves what is set there, so a person sees a setting that no run has. The cause: `pb` calls `addWhenever` in `src/steps/run.ts` with the line and the steps alone. Tried for the profile.

### 5. The panel, the hint and `settings.lines` know no pin, no named profile, no second pass (new)

160 lists of steps made at random (1,287, 557 and 564 steps reached), each run, and `settings.lines` asked at every step:

| The steps | Values asked | Wrong |
| --- | --- | --- |
| groups, conditions, loops, with settings of their own or not | 7,045 | **0** in a first pass, 150 in later passes of a loop |
| and a pin on some blocks | 3,056 | 18 in a first pass, 57 in later ones |
| and a named profile on some blocks | 3,092 | 17 in a first pass, 134 in later ones |

- **A pin:** under a block with `{ waitTime: 5, pin: 'waitTime' }` the line's hint says "From here on waitTime is 10 seconds, to the end of the block", and the panel of the step below says 10 seconds. The run leaves it at 5 and says so.
- **A named profile:** in a block that switches on a profile which sets `waitTime`, a line changes that block's setting, as the call says. The hint and the panel say the test's, so the steps after the block are told 10 seconds and wait as before.
- **A loop:** a line further down in a loop holds for the steps above it from the second pass on. They are told nothing of it.

The cause: `linesOfSettings` and `settingsBefore` in `src/steps/settingplaces.ts` look at the settings a block writes itself, and only at the steps above. Tried for the pin: a line under a block that pins its setting is left out. For a loop, a line below in the same loop is one that may have set it.

### 6. A named profile switched on after a line does not take its setting back (new)

`Slow` sets `waitTime` to 1900:

| In a test | `waitTime` |
| --- | --- |
| `set the "waitTime" setting to 500`, then `profile({ waitTime: 1900 })` | 1900 |
| `set the "waitTime" setting to 500`, then `profile('Slow')` | **500** |

The call says that what a block sets again after a line is the block's, and that a profile is how a block sets it. The cause: `putOnScope` in `src/settings/settings.ts` takes a line's change off for the settings written on the call alone. Tried: for those of the profile it names too.

### 7. `humanMode: 'fallback'` leaves out what is see-through (older)

A button with `opacity: 0` fails under `fallback` with "a person cannot see it to click it", and is pressed under `full`. One with `display: none`, `visibility: hidden` or no size is pressed under both. The cause: `couldNotSee` in `src/steps/run.ts` knows a failure by its words, and these are not among them. Tried: they are. A mark on the error would hold better than a list of words. (`full` presses neither a covered button nor one off the page, though the Workbench's words for full mode say "hidden, covered".)

### 8. Small points

- **The line that switches `playblocks-slow` off is flagged by it** (new): `set the "signals.playblocks-slow" setting to "off"`, then a page of 4,000 rows is opened, and the one hit is `step 1, 700 ms of its own work: the bell 660`. What the bell does before the next phrase goes on the line's account, and its entry says nothing of the signal being off.
- **A cleanup takes what a later line set** (a call to go over): `run "Tidy" when the test ends`, then `set the "level" setting to "outside"`: the cleanup's click is refused, and what it was to delete stays. So with a flow in the background, whose settings change halfway. The guide says that such a run reads "the context as it was then". My recommendation: the settings too, for a run left for the end.
- **`{{__read0}} gave "Go"`** (new): what a value read off the page is told as, in `set the "waitTime" setting to the "Go" Button text`. It is a name of the program's own.
- **`check` says that a line does not set a setting, and neither why nor where to set it.** The run and `parse` say both, as the possible cause.
- **A name nobody has is taken without a word:** `set the "signals.page-not-fond" setting to "off"`, `whenever.screenshoot`, `builtInProfiles.nosuch` (older for a block). `comparison` and `composite` take any text, and a wrong one fails at the next phrase that needs it, where `user` is refused at once.
- **Two lines at once** share the test's setting, so each reads what the other set last: finding 12 of `docs/review/2026-12-22-6c-second-passes.md`.
- **A failure recording that has begun goes on:** after `set the "timeline" setting to "light"`, a failure keeps Chrome's trace all the same. `profile(…)` halfway does the same (older).
- **Pictures switched on again** (`timeline.keepPictures`, with `visual.score` off): on a page that has not changed since, the step's picture is told as the same as one that nobody kept, so there is none (older, by blocks).
- **`click every "Nope" Button`** fails with `there is nothing to click` under `emptyEvery` `warn` and `silent` too, where a check and a loop go on (older).
- **`get` on a session gives no value:** `get the "waitTime" setting` answers `done: ["get"]` (older, for every `get`).
- **What the guards miss:** `joinLayers` with `continue` for `break` at a profile being filled passes `settings.test.ts` (with the line taken out it fails), so nothing holds that a root profile's reference does not read the launch's variables, which come after it.

## What was run

### 6d-1b

- (1) The six unit files and four e2e files pass. The put-backs, 17 of them since `sometimes` and `notOne` were each taken out in two ways: every one fails a file the line names.
- (2) Programs of groups, `if`, loops, `repeat`, `log`, `step`, whenever blocks and flows (from a line and from code, with a key, in isolation, with own settings, with a profile of their own), four deep, over seven settings with and without a part, with blocks that set, pin or switch a profile on, `clear`, two settings on a line, a condition that holds and one that does not, and `beforeEach`. After each, every setting beside the model's; each of the 150 tests starts clean. By hand: a retry, the root profile's body, a named one's, a whenever line on a phrase's end and on a timer, a flow in a flow, a flow in the background and one left for the end, two lines at once.
- (3) 34 settings by what they change, `maskShortValues`, `level`, `visibility.opacity` and `whenever.screenshot` among them; most of them before the line, after it, on the line itself after `then`, and after `clear`. Not tried by what they change: `dialogWait`, `liveCache`, `profileEvaluation`, `identity`, `heapValve`, `builtInProfiles`, `visual.score`. What a line may not set: 155 lines, every setting and part by its name; the rule, `check` and the run agree on each but `serviceValues.<name>`, which the rule allows and no value fits. `priority` and `network.proxy` are refused, with where to set them as the possible cause.
- (4) Five secrets and a kept one, given to `liveReport`, `phrasePause`, `dialogWait`, `waitTime`, `level`, `user`, `comparison`, `composite`, fitting and not, at `dense`, with the html, blob, json, junit and list reporters: of some 600 files none holds one, but for the spec's own copy where the spec has it in clear (the five digits of one stand by chance in the times of Chrome's trace). The live server is called at the address with the secret in it, which is what the line says.
- (5) Two sessions at once and one after another: a setting holds from call to call, in its own session alone, and a new session starts from the project's. Findings 3 and 5.

### 6d-1a

- (1) Both unit files and both e2e files pass; the four put-backs fail, that of `fillFile` too; `joinLayers` as finding 8 says.
- (2) No `intrusiveness`, no `runWide` in `src/settings`.
- (3) Thirteen kinds of value on a test, a step, a group, a log block, a repeat, a run line and a flow, and in the root profile and a named one: 97 reads, each right, and what was in force before comes back. Twelve that do not fit or find nothing, on a block and in a test: each stops it before its body. A reference that reads what a line set (`{{settings: (waitTime * 2)}}` on a block, and on a line) is worked out from it, and `clear` gives the block's again.
- (4) The first step is refused with `level.steps, from environment (PLAYBLOCKS_LEVEL)`.
- (5) `snap` and `step` answer. The warning is still only on the host's own error output, as the earlier pass found.

### 6d-2

- (1) The three unit files and three e2e files pass; the three put-backs fail `owncost.e2e.ts`. None of the four names is left.
- (2) Two addresses: two hits; none with the signal off on the test. Six tests that each keep 30 MB and make garbage: flagged where three stretches in a row had risen (293, 577, 797, 908 MB), and the trigger fires at the first step of the test after. **The leak of finding 1 of the earlier pass is gone:** over 60 tests in a worker the heap stays at 91 to 95 MB after a full collection with 50 rows, and at 87 to 91 with 500.
- (3) Both files stand in the run whose third step asked for them, the next test has none, and the secret typed, logged and saved there is in no file. Asked for by a line, the same. Chrome's DevTools was not opened again.
- (4) `runs.own` names the steps inside a flow and in a flow of a flow; no test's own time is past what it took.
- (5) `cost.e2e.ts` passes; the many launches of the earlier pass were not made again, and nothing on that page has changed since.

### The mends

Tried together, on `e6433182`: findings 1, 2, 4 (the profile alone), 6 and 7, `comparison` and `emptyEvery` read when they are asked for (3), and a pin (5). The type check and the 805 unit tests of `settings`, `steps`, `lexicon`, `workbench`, `records` and `own` pass with them, and on Chrome `settingline`, `livesession`, `level`, `triggers`, `order`, `users`, `waits`, `past`, `several` and `flowruns` of `src/steps`, and `settingmenu`, `settingspanel` and `profileeditor` of `src/workbench`. (The fourth test of `past.e2e.ts`, what shows for a moment, failed in one of three runs with the mends and in one of two without them, each time with other work on the machine: it hangs on time, on main as well.) They are not on main.
