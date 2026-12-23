# Step 6d-5: the second pass

Chat `pass-5df-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6d-5 (a profile's settings and its body go together, whoever chooses it) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `e60e215d`, on Linux with Chrome 159, Node 22.24, two cores. The main cases of findings 1 to 5, 8 and 9, and `beforeAll` of 6, were run again at `7201514d` (steps 5bx, 5ch, 5cm, 5cw and 5cx in it) and stand. "Older" means that the tree before the step (`b8e63ad7^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The projects are this chat's own. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all pass, and each of the thirteen put-backs fails `profilechosen.e2e.ts`. Of twelve beside them, six go unnoticed (small points) |
| (2) each thing a body can hold, by each way to switch a profile on, in a module, a `commonjs` project and one that does not say | holds for the settings, the hooks, a signal's guard and the limit on a step's time: for all that is inside, for nothing after, in any letter case, each body once; the three kinds of project answer alike to the letter. **Not clean: a dialog's trigger, the limit on the test's time and a loop's are not heard where the test itself switches the profile on (1); two ways leave the body out (3, 4); a profile replaced in its own block leaves its body behind (7)** |
| (3) many lines at once, in the background, a body that switches one on or fails | no line waits for ever, and the clean-up after a body that failed runs. **Not clean: a body that switches another profile on leaves lines without that one's guards (2), and so does a second profile switched on while the first one's body runs (9)** |

The step's own work is right, and its line can be struck once the findings are placed. All but 9 is older.

**Findings 1 to 5 are urgent**: in each a guard is left out and the test passes, or a clean-up does not run. They were sent to the lead as they were found; step 6d-7 has them.

Mends of 1 to 5, 8 and 9 were tried together in a scratch copy, some 130 lines in six files; each case named under them is right then. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: three kinds of whenever line in a body are not heard where the test switches the profile on (older)

| In the body of `Shop` | By the launch or the root profile | `profile('Shop')` in the test, a group's, a flow's or a line's options |
| --- | --- | --- |
| `whenever the page is blocked, accept the Dialog` | accepted | **dismissed**, as with no line at all |
| `whenever the test takes over 2 seconds, fail the test with "…"` | stopped at 2.1 s | **runs its 4 s and passes** |
| `whenever a loop runs over 3 passes, …` | stopped at 3 | by `repeat({ times: 6, profile: 'Shop' })`, and by a `repeat` right after `profile('Shop')`: **6 passes**. After a line, and in a flow that a line runs: 3 |

The same line written in a test with no block under it is not heard either, for the first two.

`src/steps/fixture.ts` takes the rows for a dialog and for the test's time once, as the test starts (`answerBlockedPages`, `watchStep`), and only a whenever block adds its own. `repeat` (`src/steps/repeat.ts`) reads the loop's rows before its own profile has begun, and waits for no body.

Tried: as each phrase begins (`runPhraseCounted` in `src/steps/run.ts`), where the rows in force are read already, they are what answers a dialog, and the test's time is asked of them; `repeat` runs the bodies wanted around it and reads its rows after its profile has begun. No test in the repo writes `the test takes over`.

### 2. Urgent: a body that switches another profile on leaves the next line without that one's guards (older)

```ts
export default profile({}, async ({ system }) => { if (system.os === 'linux') profile('Guard'); }); // profiles/Case
```

| | The guard of `Guard` |
| --- | --- |
| `pb('click the "Pay" Button, then wait for "0.2 seconds"', { profile: 'Case' })` | **left out**, always |
| `profile('Case')`, then a line | **left out** for that line; there for the next |
| six lines at once right after `profile('Case')` | **left out** for all six |
| a group, a flow, a line that runs a flow, the launch | there |

The settings of `Guard` are in force each time. `runProfileBodies` in `src/settings/master.ts` asks once for each block whether a body is wanted, and the body it runs may want another. Tried: it asks again until none is.

### 3. Urgent: a line kept for the run has nothing of its profile (older)

`pb('run "Pay" as "r"', { profile: 'Guard', reuse: 'run' })` passes on a page that the guard is there to stop. The settings are left out too: with `{ profile: { phrasePause: 3 }, reuse: 'run' }` the flow reads 50. `runAndKeep` in `src/steps/run.ts` starts no profile. Tried: one line there.

Beside it, told and not silent: `pb('ensure {{x}} is 5', { with: { x: 5 }, name: 'n', reuse: 'run' })` says that `{{x}}` found nothing. The line's `with` is dropped in the same place; `table` stands beside it in the code and was not run.

### 4. Urgent: code run in the background right after `profile('Shop')` has no guards (older)

`profile('Guard'); inBackground('pay', () => pay(page));` passes. After any line in between it fails, as it should, and so does `run "Pay" in the background`. The run holds the settings of the blocks around it as it is called (`holdSettings` in `src/steps/background.ts`), and the body runs later. What the body sets is left out as well. Tried: the run begins with the bodies wanted around it, and holds the settings after.

### 5. Urgent: the step of `whenever the test takes over …` never runs, and the test's clean-up is stopped with it (older)

| `whenever the test takes over 1 second, save "yes" …` | Its step | The lines of `afterEach` |
| --- | --- | --- |
| by the launch or the root profile | **not run** | **stopped at the first one**, a second failure |
| over a block | **not run**, and the test fails where it should go on | run |

So `fail the test with "…"` fails without its words, and a clean-up does not clean up. For a block, finding 2 of `docs/review/2026-12-23-5bz-second-pass.md` has it, with its mend. For the test the watch stands until the fixture ends, which is after `afterEach`. Tried: the row stops the test once, its watch ends there, and its step runs before the failure goes on.

### 6. `beforeAll`: settings without guards, and a profile that holds for one test (older)

- **Its lines have the settings of the launch's profile and of the root profile, and the guards of neither.** Both bodies run as a test starts. `src/settings/README.md` says that where a named profile's settings hold, its whenever lines do.
- **`profile('Guard')` in `beforeAll` holds for the first test alone.** The second one, which the guard should stop, passes, with its settings gone too.
- **At the top of a file, or right in a `describe`, it holds for every test the worker runs from then on:** the tests beside the `describe`, and those of the next files. Which tests those are hangs on how the files fall to the workers.

My recommendation: the worker's block runs both bodies once for the lines of `beforeAll`, and `profile(…)` outside a test is refused with the way to say it (`beforeEach`, or the root profile), as a line that sets a setting in `beforeAll` is. Not tried.

### 7. A profile replaced in its own block leaves its body behind (older)

After `profile('Shop')`, a line, then `profile('Other')` in the same test: the settings of Shop's header are gone, and its whenever lines and what its body set stay. So a guard of Shop stops a test that is in Other. Back to `profile('Shop')`: `phrasePause` is 33, which Other's body set, where Shop's header says 21. A profile whose body switches another on in the same block, as in finding 2, loses its header's settings and keeps its lines in the same way.

So its settings and its body part where its block takes another name. **A call to go over**, two ways:

- What a body puts on its block is kept by the level it is of, and goes with it. This is my recommendation: a name takes the place of the name before it, as a value does.
- Or the second name stands inside the first, as the launch's profile stands inside the root profile's, and the header's settings stay too.

Not tried.

### 8. A trigger remembers the last block that had it (older)

`whenever the page loads`, `the address changes` and `the page changes` fire at the first phrase of a second block of the same profile for what happened between the two blocks, where the profile was not in force. In the second block alone none fires. What a row last saw is kept by its line for the whole test (`states` in `src/steps/triggers.ts`). A signal's row is right. Tried: what a row saw is let go once it is not in force.

### 9. The wait for a body has a hole where a second profile is switched on meanwhile (new with the wait)

`profile('Slow')`, a line not waited for, `profile('Slow2')` while the first body runs, a second line, then a third once the first body is done: the third runs without the body of Slow2. As the first body ends it takes the second one's entry off `running` (`src/settings/master.ts`). The two bodies also run at once in one block, and `useBodyRunner` puts the lines waiting there aside for one at a time. Tried: a body takes off its own entry alone, and begins when the one before it has ended.

Beside it, by the line's own words: **after a body that failed, a test that goes on has no guards and nothing says so.** `profile('Bad'); await works(() => pb('ensure 1 is 1'))` gives false, and all lines after it run as if Bad had no body. The clean-up has to run, so not every line can be refused. My recommendation: only the lines of a hook that cleans up run then; any other says again why the body failed.

### 10. Small points

- **The step's guards do not notice** these put-backs: a level that a block let go counted on (`ran` in `runLevels`), so its body does not run when the block has it again; a line in the body of the launch's profile that sets a setting (`aboveTests` in `blockOfLine`); the innermost block's body first (`reverse` in `runProfileBodies`); the launch block as no root for what its body saves; a whenever line that the Workbench writes for `shop` going to a folder of that spelling, beside `Shop` (`addWheneverLine`); the scope of a trigger from the launch block (`definedAt`).
- **That last scope is read by nobody:** `at` in `triggersHere` (`src/steps/triggers.ts`) is worked out for each phrase and used nowhere. The mend of 1 uses it.
- **A body runs twice in one case:** the root profile's header says `Shop`, its body `profile('Other')`, and the launch `Shop/Till`. Shop's then runs in the master block and again in the launch block. It goes with 7.
- **A level already in force stays where it is:** with `Shop/Till` in the root profile and `PLAYBLOCKS_PROFILE=Shop`, a setting that both have is Till's. The README says that the launch's settings stand over those of the one the root profile switches on. It follows from "each level once"; a word there would do.
- **A group given a profile there is none of** (`log('…', fn, { profile: 'Shpo' })`) passes where no line stands in it. Any line says `no profile "Shpo"`.
- **`npx playblocks launch.set` from the command line keeps nothing** and says that it did: the choice lives in the process that takes it, and the command's ends. Its own example is such a command.
- **Whenever lines add up steeply:** seven in force, each with a `save`, make a line that takes 0.2 s take 1.9 s, as before the step. Alone each costs 0 to 0.3 s.

## What was run

### (1)

The two guards in the browser and the unit file, and the thirteen put-backs of the line, each with `profilechosen.e2e.ts`. Twelve beside them, with the unit file too. Noticed: a folder made after its name was asked for; the variable in front of the Workbench; the launch's words in the master block's body; the launch's body over a variable; a profile's words looked for as the name is written; a body that waits for itself, in nine tests of twelve.

### (2)

- Sixteen ways, in a module and in a `commonjs` project, each with a body that holds a setting and nine whenever lines (a step, a phrase, a signal, a loop, a dialog, every 100 ms, a load, an address, a change), asked inside and after: the test, a group by its options and its code, `step()`, a flow by its options and its code, a line that runs a flow, one with options of its own, one in isolation, one in the background, a line with steps under it, `try`, `verify`, `if`, and `repeat` by its options and its code. The limit on a step's time by ten ways and that on the test's by six, on their own.
- Thirty-six tests more in each of the three kinds of project, and with them the 35 of point (3): a fixture, `beforeEach` and `afterEach`, `beforeAll`, a file's top, a `describe`, `test.step`, `eachRow`, `softly`, `walk`; a profile replaced, nested, further in, the same again in another letter case; spaces and a backslash in the name; two folders that differ in the case alone; a flow with its own settings, with and without a profile of its own.
- The launch by a variable, by `PLAYBLOCKS_LAUNCH`, and by `launch.set` in the process that then runs the test, as the Workbench does; thirteen mixes of it with the root profile's header and body.

### (3)

- Up to ten lines, questions, groups, flows and background runs at once, the first of a block, in blocks inside each other and beside each other, each with one profile or two; bodies that take 0.2 to 1.5 s.
- Bodies that switch another on first and last, or themselves; that hold a group, a flow, a run in the background and lines at once; that fail, and fail softly. None hangs.

### The mends

Tried together on `e60e215d`: 1 to 5, 8 and 9. The type check passes, and so do the 579 unit tests of `settings`, `steps` and `data` that can run in a copy without `docs`. On Chrome: `profilechosen`, `profilebody`, `triggers`, `flowruns`, `customstep`, `users`, `named`, `itvalue`, `settingline`, `latesteps`, `atonce` and `runover`. They are not on main.
