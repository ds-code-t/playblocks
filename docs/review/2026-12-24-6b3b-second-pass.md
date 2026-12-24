# Step 6b-3b, the ledger as a map: the second pass

Chat `pass-6b8-1224`, 2026-12-24. This chat built none of what it checks. It proves the line of step 6b-3b (the ledger as a map, and whether a name was saved) under "Second pass" in `docs/open-items.md`, by running the program as the line says, and changes nothing but this page, the page of step 6b-8 beside it and their line in `docs/plan.md`.

The tree under test is main at `712c337e5`, on Linux with the installed Chrome 159, Node 22.24, two cores. Findings 1 to 6 were run again at `e02d62c21` (steps 5en, 6c-15, 6b-13, 5hf, 5he and 6c-16 in it) and stand. "New" means that the step brought it, "older" that the code it comes from stood before the step. Each put-back was made alone in a scratch copy; the mends were tried together in another, with those of the page of 6b-8. Nothing ran on Windows, and no app's window.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all pass, and 34 of the 35 put-backs are noticed (the other: the guards, below) |
| (2) what people save there | hold for some 45 values: texts, numbers, dates, things, lists, tables, objects, pages' words with braces, 2,000 letters and more; in a test, a hook, a flow in the background, a group with a name; 960 saves by six workers at once, each there once; a run that is killed. **Not where no run of PlayBlocks' has the test: a live session, a config of Playwright's own (1)** |
| (3) secrets | hold: marked before, after, in a later step, in a later test, in another worker, typed in a password field, in a name, in an object's key, in a flow's failure, from the environment. None stands in the run's files, the results, a published copy or the Admin page. A killed run keeps one that only a later line told, as the step's own leftover says |
| (4) `is saved` and `was saved` against a list the test keeps itself | hold: 690 random questions in 8 tests, none wrong. **Several names in one question wait, and so pass where one alone fails (4)**; **with another reporter the run's names are those of the run before too (2)** |
| (5) in the Workbench | holds: ten lines open, look right, and are saved as they were; the menus offer `to the ledger` and `is saved`. **A place that is picked takes `kept secret` off (3)** |

What the step built is right, and its line can be struck once the findings are placed.

**Findings 1 to 4 are urgent**: 1, 2 and 4 are checks that pass wrongly, 2 and 3 leave a secret readable. Only 4 is new.

## Findings, most important first

### 1. Urgent, older: an entry is lost where no run of PlayBlocks' has the test

A live session, and a test under a config of Playwright's own with no PlayBlocks reporter, have no run. All of them write to one file, `open/local.jsonl`, under ids made of the process's number (`local/57-1`). Since the step any line writes there.

| What is done | What the ledger has then |
| --- | --- |
| On a live session `save "entry 1" to the ledger as "sess"`; six hours later any run starts; the same with entries 2 and 3 | **entry 3 alone** |
| Two machines, a session on each, each publishes | **the entries of the one that published last** |
| A container that keeps the project's folder, two runs, both in process 12: `save "run 2" to the ledger as "cont"`, then `{{ledger: cont}}` in the next line | **`run 1`: the new entry is in the file, and nobody reads it** |

So `ensure "{{ledger: service}}" was not saved in the last 1 hour` holds right after a save.

The cause: `closeLedgerFile` in `src/data/ledger.ts` moves the open file over the closed one of that name, which is there from the time before; publishing copies files by their names; and `ledgerAll` takes the first of two entries with one id.

Tried, some fifteen lines there: an id of its own for each entry, a file of its own for each process that has no run, and a closed file is added to. All three are right then.

### 2. Urgent, older: with another reporter, what is saved to the run is there in the next run

`npx playwright test --reporter=line` (or `dot`), with PlayBlocks' own config:

| The run before | This run | Now | With the mend |
| --- | --- | --- | --- |
| `save "5" to the run as "carried"` | `ensure "{{run: carried}}" is saved` | **holds** | fails |
| the same | `wait for "{{run: carried}}"` | **goes on at once, with the old value** | waits |

A secret saved to the run stays in clear in `playblocks-results/.run-store/store.json`, for as long as no run has PlayBlocks' reporter. It is so for whatever brings a reporter of its own. `AGENTS.md` principle 15 has it last one run.

The cause: only the reporter clears that folder (`#dropShared` in `src/records/reporter.ts`).

Tried, one line: the run's own start (`src/steps/runsetup.ts`) clears it too. Left: a config of Playwright's own, which has neither. There the folder could be named after the process that started the workers; not tried. The secret is there till the next run starts; the run's end (`src/steps/runteardown.ts`) could take it along.

### 3. Urgent, older: in a save's menu, the place and `kept secret` take each other off

The options menu of a save block, one click:

| The line | Picked | Now | With the mend |
| --- | --- | --- | --- |
| `save "1" kept secret as "a"` | `to the run` | **`save "1" to the run as "a"`** | `save "1" to the run kept secret as "a"` |
| `save "1" to the run as "a"` | `kept secret` | **`save "1" kept secret as "a"`** | `save "1" kept secret to the run as "a"` |
| `save "1" keeping non-blank only as "a"` | `to the run` | **`save "1" to the run as "a"`** | both |
| `save "1" to the ledger as "a"` | `kept secret` | **`save "1" kept secret as "a"`** | not offered: the ledger refuses it |

Nothing says so, and the value then stands in clear in the records.

The cause: `optionOffers` in `src/workbench/site/sentence.js` puts a word in place of any other save option. The grammar tags them by what they say (`where`, `how`, `rules`).

Tried, ten lines: the program tells the page each option's tags, and one stands in place of another of the same tags alone.

### 4. Urgent, new: several names in one question wait for the time to go by

`one` and `two` were saved a moment ago:

| Line | Now | With the mend |
| --- | --- | --- |
| `ensure "{{one}}" was not saved in the last 3 seconds` | fails, at once | the same |
| `ensure "{{one}}" and "{{two}}" were not saved in the last 3 seconds` | **holds, after 3 seconds** | fails, at once |
| `ensure "{{run: late}}" and "{{one}}" are saved` | waits up to 5 seconds for `late` | looks once |

The step's call is that both look once, and a line that waits says so.

The cause: `chain` in `src/steps/checks.ts` looks at all of them again until they hold.

Tried, ten lines: whether a name was saved is told once in a line. What stands beside it (`is saved and is "3"`) is still waited for.

### 5. Older: the list of the ledger's names loses most of them, and nobody reads it

Six workers saved under 483 names; `keys.json` had 79 of them. Each worker reads the file, adds its name and writes it back. Nothing in the program reads it but that function and its unit test, and it is a second copy of what the entries say.

Tried: it goes, with its file.

### 6. Older: what a failed flow records names no test

`flow('Pay', { ledger: 'payments' }, …)` adds an entry with the flow and no test, where a save in the same place names both. The head of `src/data/ledger.ts` says that each records its test. Tried, two lines in `src/steps/ledger.ts`.

### 7. Small points

- `save … to the ledger as "it"` is taken, and `"{{ledger: it}}" is saved` is refused, since `it` has no name.
- `ensure "{{x}}" is saved or is resolved` stops with `"resolved" is a state of elements, not of values`: joined with another claim, `resolved` goes to the evaluator, which does not know it (older).
- An object with a BigInt in it stops the save with JavaScript's own words, `Do not know how to serialize a BigInt`.
- An entry cut at 2,000 characters may end in half an emoji.
- A text that says nothing but six stars or more, as a page shows a password, is refused as a secret, and an entry that turns out wholly a secret stands as `******`, which a save refuses. Both read as meant.
- A killed run's secret that a later line told (the step's own leftover): the worker that learns it could add the entry once more, masked, under its id, and the last of one id would count; the run that closes the file would then keep that one alone. Not tried.

## What was run

- (1) The two unit files, `wassaved.e2e.ts` and `runlevel.e2e.ts`; 21 put-backs asked of the unit files and 14 of `wassaved.e2e.ts`, beside one run with nothing put back.
- (2) By `playblocks test`, plain Playwright, and `playblocks step` on a session; published twice from two folders to one target; killed with its workers and run again.
- (4) Saves, empty texts, lists, `set`, `insert`, `forget`, loops, keyed runs, ifs, code, `to the run` and `to the ledger`, two workers; windows that begin on both sides of the last save; alone, in front of a line, in an `if`, and joined.
- What a line costs: with 3,000 runs in the ledger, a reference and a question take some 70 ms more than one of the test's own.

### The guards

- `whenSaved` where a definition stands nearer than a name let go (`mapLeft` in `src/data/lookup.ts`) can be put back with nobody noticing.
- None asks of two names in one line with a time, closes one file twice, writes from two processes with one number, or runs with another reporter; none picks a second option in the menu of a save.

### The mends

With them and those of the page of 6b-8, on `712c337e5`, some 90 lines: the 1,103 unit tests of `src/data`, `src/steps`, `src/template`, `src/records` and `src/workbench`; on Chrome the guards of both steps, `phraseoptions`, `tabs`, `undostep`, `flowsets` and `flowruns`; and each case of the tables above. They are not on main.
