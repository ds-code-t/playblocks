# Step 6b-8: the second pass

Chat `pass-6b8-1224`, 2026-12-24. This chat built none of what it checks. It proves the line of step 6b-8 (what a flow declares, what a paused run holds, a file's own layout, long tests in the Workbench) under "Second pass" in `docs/open-items.md`, by running the program as the line says, and changes nothing but this page, the page of step 6b-3b beside it and their line in `docs/plan.md`.

The tree under test is main at `712c337e5`, on Linux with the installed Chrome 159, Node 22.24, two cores. Findings 1, 3, 4 and 5 were run again at `e02d62c21` (steps 5en, 6c-15, 6b-13, 5hf, 5he and 6c-16 in it) and stand. "Older" means that the tree in front of the step does the same, "left" that the step's own line asks for it and it is not so. Each put-back was made alone in a scratch copy, on the code as later steps have it; the mends were tried together in another, with those of the page of 6b-3b. Nothing ran on Windows.

## The answer in short

| Point of the line | Result |
| --- | --- |
| (1) the guards and the put-backs | hold: all pass, and 31 of 32 put-backs are noticed. The other one makes a file that does not load (the guards, below) |
| (2) files in the layouts people write | hold: 2,400 random files (tabs, two to four spaces, both line ends, with and without semicolons, comments everywhere, groups and loops around tests), 7,100 acts, each held byte for byte against the text worked out by place alone. 85 differ, all where a call over several lines is then written on one, which stands in `docs/open-items.md` |
| (3) what a flow declares | holds: 108 declarations, under two profiles: what `check` says is what a run stops with, **but for a default that names a reference (3)** and small points. All 208 values that the menus offer for 86 kinds run. **One flow file that does not load takes others along (2)** |
| (4) a run that is stopped | holds: 23,000 values in some 2,000 looks into flows with a key, in isolation, both, nested, and with the same key inside; some 600 changes, each read by the steps that read it. **A value that a given line, a step's own definition or an override covers does not say so (4)** |
| (5) long tests | hold: tests of 10, 100 and 300 steps of fifteen sorts look as they do block by block, before the step and after it; what is taken out at the top or the end and undone, folded and opened, is saved byte for byte. 300 steps open in 3.2 s (4.3 s before), 10 in 0.1 to 0.4 s (the same). **A file is marked unsaved by looking at another of its tests (1)** |

What the step built is right, and its line can be struck once the findings are placed. None is new and none is urgent; mends of all were tried together.

## Findings, most important first

### 1. Older: a file is marked unsaved when another of its tests is opened

A file with two tests, one with a `run "…"` line, or with a line the grammar does not read. Open the file at the one, go to the other: its tabs and the list show the dot, and the foot says `unsaved: tests/a.spec.ts`. Nothing was edited, and Save says `No changes`. Till then, by its code, closing its last tab asks to save or discard, an agent's close is refused (`has unsaved edits: the person decides`), and such a tab is never closed to make room for others.

The cause: `modelText` in `src/workbench/site/tabs.js` holds the file as it was read against what the blocks give, and with it what the reader says of a line (`invalid`, `phrase`, `pieces`), which the blocks do not give back.

Tried, two lines: these are left out.

### 2. Older: a flow file that does not load takes the flows after it along

`flows/AA.ts` declares an input called `a.b`, which is refused as the file is read. `flows/C.ts` is right.

| Line | Now | With the mend |
| --- | --- | --- |
| the first `run "Flow C"` of a worker | stops, and says what is wrong of the flow in `AA.ts` | runs |
| each one after it | **`nothing to run called "Flow C"`**, and not a word of `AA.ts` | runs |
| `run "Bad"`, the one in `AA.ts` | the same | the same, and says that `flows/AA.ts` does not load, and why |

And lines at once lose them too: `Promise.all` of `run "Flow A"`, `"Flow B"` and `"Flow C"` as the first of a test runs A, and says `nothing to run called` of the others.

The cause: `loadFlows` in `src/steps/flows.ts` notes the project as loaded before it loads the first file, and stops at one that fails.

Tried, some fifteen lines: the loading is one promise that each waits for, goes past a file that fails, and hands on what those said, which the refusal of a name tells.

### 3. Left: a default or a set's value that names a reference is refused by a run, and nobody says so

`{ size: { kind: 'number', default: '{{who}}' } }`, with `who` saved as 5: the run stops with `the size of "Pay" is a number, and this is "{{who}}"`. `check` and the block say nothing, since they take it that a reference is filled as the flow runs. It is so for each kind but `text`, and in the named sets. `passing "size" set to "{{who}}"` is filled.

Tried, eight lines: a default and a set's value are filled where the flow runs (`given` in `src/data/flow.ts`, `filledInputs` in `src/data/inputs.ts`). A flow in isolation reads only what it is passed, so there one that names a value of the test stops, saying that it is nothing. The other way is that `check` refuses it. My recommendation is the first: data is data everywhere.

### 4. Left: a value that a definition covers stands in the tree as the one the step reads

A test saved `a`. Under `given "a" is "given"`, in a step with `defines: { a: … }`, or in a run with an override of `a`, the tree shows the test's `a` as any other, and a change of it changes nothing that a step reads.

The cause: `valueMap` in `src/steps/valuemap.ts` knows only the names that are saved.

Tried, some ten lines: such a value says `not the one the step reads`, and what covers it (`what is given in …`, `what the run was started with`). What the definition gives is still shown nowhere; the tree could show it as a value that is only read.

### 5. Older, small: an input called as every object has one

An input `constructor`, `toString` or `valueOf` with a default: the run stops with `the constructor of "Pay" is a text, and this is function Object() { [native code] }`. `check` says nothing. Tried for the values (`filledInputs`); `in` asks the same of names and sets in `src/data/inputs.ts`, `src/data/flow.ts` and `src/steps/runcheck.ts`.

### 6. Small points

- At a caller's line `check` says nothing of a flow whose input has no name that can be one (`a.b`, an empty name); it says so at the flow, and the run stops. An empty kind is told in two ways: `its input "a" says no kind` at the flow, `"" is no kind` at the line.
- A line that is new or said otherwise stands in single quotes, in a file that has double ones or backticks too (older).
- A line with a hint is laid out 27 px too narrow for the hint's mark until it is drawn again, and a run block 38 px too wide (older, the same before the step).

## What was run

- (1) The nine unit files and the four browser files of the line, and 32 put-backs, ten of them on Chrome.
- (2) Files of tests, groups, loops, `if` and `else`, log blocks, steps with steps under them, options, calls over several lines and code, up to four deep. The acts: another sentence or title, a step taken out, added, moved in its list and into another, and edited there and back. 1,500 of the files on `e02d62c21`.
- (3) 63 kinds with their defaults, 15 names, 15 declarations of sets and the like, and 15 lines that fill an input; each flow defined and run by itself, in the project's own profile and in another with a value type of its own.
- (4) Random flows three deep: saves, `to the run`, `to the test`, `to the step`, lists, `data.set`, `forget`, given lines, groups with and without a name, runs with a key, in isolation and with inputs. At each place every value of the tree was held against `data.get`, and one in three was changed by `editValue`.
- (5) By the page: opened, gone between, each block then drawn once more and held against where it stood; blocks deleted at both ends, undone, folded, opened, and saved by its own button.

### The guards

- `NOTED` in `holding` (`src/workbench/spec.ts`) can be put back with nobody noticing: `await pb('press "B"'); // why B`, the second on its line, dragged into a block on one line, then takes the block's `});` into its comment, and the file does not load.
- None opens a second test of a file and asks for the dot, loads flows beside a file that fails, or has a reference in a default.

### The mends

They were tried together with those of the page of 6b-3b, and what ran with them is said there: some 90 lines in all, and nothing of them is on main.
