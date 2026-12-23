# Step 6c-5: the second pass

Chat `pass-5db-1223`, 2026-12-23. This chat built none of what it checks. It proves the line of step 6c-5 (who acts, a line's settings, its profile, what code works out) under "Second pass" in `docs/open-items.md`, by running the program as the line says (held call 57), and changes nothing but this page and its own step's line in `docs/plan.md`.

The tree under test is main at `13d175a3`, on Linux with Chrome 159, Node 22.24, two cores. The guards and the main case of findings 1 to 6 were run again at `68d39a2d` (steps 5ck, 5cf, 6d-5, 6c-7, 5bx, 5ch, 5cm, 5cw, 5cx and 5cp in it) and stand. "Older" means that the tree before the step (`c5b9d558^`) does the same, "new" that the step brought it. Each put-back was made alone in a scratch copy. The projects are this chat's own. Nothing ran on Windows, and no desktop app.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all five files pass, on both trees, and each of the 23 put-backs the line names fails the file it names. Of 25 beside them, 17 go unnoticed; four of those change what a test does (finding 7) |
| (2) lines at once, and what is left running | hold: nine settings, each set by two lines at once beside a third that sets none, in a test, a group, a step, a block with its own, a loop, under a line, in a flow, a flow in a flow and a hook. Each line reads its own to its end, the lines after read the last one set. So does what a line leaves: a flow in the background, with own settings, for the test's end. Waits, levels, human mode and comparisons do what each line said. **Not a line with `verify` or `try` in front whose app is still being worked out (5)** |
| (3) three profiles, one inside another | some 1,040 answers of types, users, functions, selectors, shortcuts, value types, states, verbs and custom steps, in lines and in code: in turn, by flows between lines, and up to six blocks at once with long waits in them. None is wrong. **What the line does not name is: secret fields (1) and tree corrections (2)** |
| (4) what code works out | each text and each number of the 108 examples of `playblocks phrases`, 149 lines, read of a plain value, of two async ones and of a user: the four answer alike. So do some 50 places: hooks, `whenever` lines, a login, an app's address, settings, services, locks, stored names and others. **Not two at once that read one value (3), nor a name with a space, an accent or a hyphen (6)** |
| (5) what a line costs | the same as before the step, within the spread of the measure (the table at the end) |

What the step built is right, and its line can be struck once the findings are placed. All six findings are older than the step; 1 to 5 are what it set out to mend and does not reach.

**Findings 1 and 2 are urgent** and were sent to the lead as they were found (step 6c-10). **Finding 4 holds a check that passes wrongly.**

Mends of 1 to 5 were tried together in a scratch copy, some 120 lines; each case is right then, but for what finding 4 says of `dynamic`. What passes with them is at the end of the page.

## Findings, most important first

### 1. Urgent: a secret that only one profile knows stands in clear, where a block of another runs beside it (older; step 6c-10)

The project, `Shop` and `Shop/Till` each call another field secret (`define('secret field', 'code', { words: ['shopcode'] })`). A block types into its own profile's field, from the data, so no line holds the value:

| The block runs | Tests with the value in clear |
| --- | --- |
| alone, between blocks of another, or beside one of its own profile | 0 of 9 |
| beside a block of another profile, or of both others | 4 of 6 at `13d175a3`, **6 of 6** at `68d39a2d` |

It stands whole in `log.jsonl`, `record.json`, `screen.jsonl`, the watch and the frames.

The cause: the definitions in force are one set for the process, and whoever reads some asks for its own profile's first. `secretFields()` in `src/driver/secret.ts` does not ask. It is read after the step has waited, under whatever the other block has just put there.

Tried: it asks first, as `onTypesRead` has it for the types. No value stands in clear in nine tests then.

### 2. Urgent: the other profile's tree corrections are laid on this one's page (older; step 6c-10)

`Shop` corrects a `div` into a button, the project corrects the same one into a link. Two blocks at once, each on a page of its own that changes, beside two that are never still, with 1.5 seconds to look:

| Line | Wrong answers of 12 |
| --- | --- |
| `ensure the "Save it" Link exists` (in Shop: `Button`) | 7 |
| `ensure no "Save it" Button exists` (in Shop: `Link`) | 9 |
| `click the "Save it" Link` (in Shop: `Button`) | 3 press nothing: `no Link is called "Save it"` |

With 6 seconds they are 1, 5 and 3. So a check that something is not there can hold because the other profile has it otherwise.

The cause: `readOnce` in `src/steps/capture.ts` asks for the profile, waits for the page, and lays what is in force by then (`applyOverrides` in `write`). The read is kept as one under its own profile's corrections. Tried: the corrections are taken as they are asked for and handed to `applyOverrides`. None of 72 answers is wrong then. `src/steps/apps.ts` and `src/steps/tense.ts` lay corrections after a wait as well; that was read, not run.

The other things a profile hands over are read without asking too: icon names, services, selectors and shortcuts. Selectors and shortcuts held in every run here. My recommendation: all of them ask, by one way, so that no kind added later is left out.

### 3. Two lines at once that read one async value: the first to end takes it from the other (older, far rarer since the step)

```ts
defineValue('order', async () => …);
await Promise.all([
  pb('wait for the "{{order.name}}" Button'),
  pb('save "{{order.name}}" as "x"'),
]);
```

The one that waits can stop with `{{order}} is worked out by an async definition`. In ten pairs of blocks, one that waits so and one that reads the value in line after line, 2 blocks stop at `13d175a3` and 4 at `68d39a2d`. Before the step 8 do, and 10 with `cache.oncePerTest(…)`, which holds now.

In silence: where the maker gives another value each time, two lines at once can get the same one. Three lines `click the "N{{next}}" Button`, each to take a number of its own, made two numbers.

The cause: what is held for a phrase stands on the definition (`held` in `src/data/definitions.ts`), one place for all lines. A line that finds something held there takes it over, and it is gone with the line that put it there. Tried: it is held by the scope of the phrase and looked for from there outward. No wait stops then, and three lines make three numbers.

### 4. A number stored under a name is the wrong user's, and a check passes by it (older; the step mended the written one)

Bob has `num: 2`, Three has `num: 3`, and Bob acts. The table has two rows.

| | |
| --- | --- |
| `User "Three" ensures exactly {{$USER.num}} Rows are visible` | fails, as it should |
| the same with `{{n}}`, where `n` is stored as `{{$USER.num}}` | **holds** |
| `User "Three" clicks the "Save" Button {{n}} times` | presses **twice** |
| `set the "user" setting to "Three", then click the "Save" Button {{$USER.num}} times` | presses **twice** |
| `User "Bob" saves "{{$USER.role}}" as "x"`, given `{ dynamic: true }`, while Alice acts | saves **Alice's** |

`readAsNamed` in `src/steps/users.ts` looks for `$USER` in the words of the line alone, and for a user named by `User "…"` alone. Tried: a line with any reference among its words is read as each user acts in it, the setting counted too. One reading for all is taken, and two that differ are refused with the message there is. The two with `{{n}}` are right then, and the one with the setting is refused. A `dynamic` line is filled before it is read; that was not tried.

### 5. A line with `verify` or `try` in front begins again after it has waited (left by the step)

```ts
await pb('User "Alice" waits for 1 millisecond');
await Promise.all([
  pb('try save "{{Slow.mode}} {{$USER.role}}" as "mine"'),
  pb('User "Bob" saves "1" as "b"'),
]);
```

`Slow` is an app whose values a flow works out in 250 ms. Without the `try` the line is Alice's; with `try`, `verify`, or `ifItFails` in its options it is **Bob's**. `lineStep` in `src/steps/run.ts` holds the settings as the line begins, waits for the app, then hands the rest of the line to `pb`, which holds them anew. Tried: the rest is given what the line held. Right then.

### 6. An async value whose name has a space, an accent or a hyphen is never waited for (older)

``{{`my order`.id}}``, `{{größe.id}}` and `{{order-no.id}}` stop the line with `is worked out by an async definition`. A plain value of such a name reads, and so does `await resolveAsync(…)`. The names a phrase reads are told by `referenceRoots`, which knows letters from a to z, digits and `_`. Step 5cz has a function that knows them all (`namesOf`, in its message of 12:49 UTC): `src/steps/workedout.ts` is one more to ask it.

### 7. What the guards miss

These put-backs fail none of the step's files, and a test acts otherwise with each:

- a run in the background does not hold its settings (`holdSettings()(own)` in `src/steps/background.ts`): code in it that reads who acts gets the user of a line beside it;
- a step kept for the run does not hold (`hold(data.scope)` in `reuseStep`): beside a line that names Bob it goes on as Bob;
- a line that is read from elsewhere does not wait for code (`settling` in `readLine`): `click … {{co.num}} times` with `reuse: 'run'` stops;
- a gesture is worked out phrase by phrase (`withWorkedOut(group, go)` in `runPhrase`): its two phrases get two values of an async function.

Each would be a line in `whoacts.e2e.ts` or `workedout.e2e.ts`, and so would findings 1 to 5. Unnoticed as well: the hold of a line that is asked, a verb's way looked up inside itself, `profileHere` in `capture.ts` and in `driverHost`, the wait for code of a session's line, a session with a user there is none of, and backticks in `splitArgs` and in `refEnd`. Five more can go one at a time, since another asks in their place: `profileHere` in `runPhrase`, in front of the reading of a line and in `profileDefinitions`, and two of the three things it compares.

### 8. Small points

- **A call to go over: what the test's own code leaves running goes with the test, not by what it began with.** After `const paying = checkout();` or a `step(…)` that is not waited for, `User "Bob" …` in the test makes Bob act in its next line. A line that runs the same flow in the background, and `inBackground(…)`, hold. The guide's words cover both (a user acts "with the groups and the flows in it"). My recommendation: a flow called in code holds as one a line runs, and a group stays as it is.
- **A list stored as a reference is nothing to go through** (older, with a plain value too): after `data.set('all', '{{order.list}}')`, `for every Data Row in {{all}}:` says `there is nothing to repeat for`, where `{{order.list}}` itself goes through each.
- **Two blocks of two profiles at once cost a line a quarter more** than two of one profile: 336 ms against 272, with ten definitions a profile.
- **A line that reads out of 20,000 stored rows** takes 175 ms where the project has an async value, against 133 before the step. What is stored is looked through for users.

## What a line costs

A project with no users, no async values and one profile; the median in ms of 60 to 200 lines, in three runs of each tree by turns:

| Line | Before the step | Now |
| --- | --- | --- |
| `save "{{x}}" as "y"` | 127, 106, 116 | 135, 120, 111 |
| three phrases | 288, 258, 311 | 363, 276, 326 |
| `ensure the "Save" Button is visible` | 140, 125, 135 | 176, 135, 132 |
| `click the "Save" Button` | 281, 271, 285 | 308, 254, 275 |
| a save, three groups deep | 118, 108, 120 | 149, 104, 111 |
| 200 references read in code | 56, 61, 46 | 59, 45, 53 |

The first run of the new tree came right after other work of this machine, and is the slowest throughout.

## What passes with the mends

The unit tests of `data`, `steps`, `driver`, `settings`, `template`, `snapshot` and `element-types` (846), and on Chrome `whoacts`, `workedout`, `users` and `itvalue`.
