# The plan: the program is the design

The goal below stands for all work. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`. Where things stand, the conflicts found and Dan's answers are in `docs/review/2026-12-21-status-and-open-questions.md`, kept current by the lead chat.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field, reserved value, template function, source, kind of hint, kind of query operand, error code, attention rule, operation and the Workbench's blocks, styles and commands, with where each is defined, and `--here` what is in force for a profile. A kind of definition is made in one way (`defineKind`), where its definitions live: the editor's form, `defs.add`, the registry and the reference pages read only that. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## How every step is built (Dan, 2026-12-21 08:52)

- **No chat stops to ask Dan.** Each step is built by a chat of its own, to completion with its tests. Every call on the way, one that would be Dan's included, is made by the chat with the best answer it can give and listed as one line under "Waits on Dan: judgment calls to go over" in `docs/open-items.md`, for Dan to review later. Only what cannot be undone (deleting a branch, publishing, a force-push) waits for him.
- **Targeted tests only, in Chrome, until the implementation is done** (Dan, 2026-12-21 18:24 and 18:39): a step runs the unit tests of the files it changes and the e2e files that touch them, each alone, in Chrome, and a pass runs what its lines name. No chat runs the whole e2e suite, the demo project whole, or the attended regression; a step that names `src/config/consumer.e2e.ts` runs the demo's specs it touches instead (`playblocks test <spec>` in a copy of `examples/consumer`).
- **One pattern per step:** add the missing fact to the master, switch every reader to it, delete the copies in the same commits. A removal carries its guard in the same commit (structure where cheap, a check where structure would box people in), and adds a line to "Second pass" in `docs/open-items.md`, for a chat that did not build it to prove by running the program.
- **A chat keeps to the files its step names.** Anything it needs in another step's files is asked for on the board.
- **A long chat** stops at the end of a step, with everything pushed and this page current, and hands Dan a prompt for the chat that continues.
- **The lead chat** gives Dan the prompt for each step, checks each build against main, and keeps this page and the status page current.

## Taking the next step

A new chat is given one prompt, the same every time: follow the project instructions, then take the next step of this page. It then:

1. Runs `node scripts/board.mjs status` and takes the first step, in the order below, that is not done, that no chat on the board holds, and whose "Waits on" steps are all done (pushed and released). Steps the plan gives to the lead are skipped. When nothing is free, it says so in one line and stops.
2. Names itself after the step and the day in Pacific time (`build-1c-1221`, `pass-2c-1221`, `research-1e-1221`), starts on the board and claims the step before changing anything. A step another chat claimed first is left to it, and the next free one is taken.
3. Builds it as "How every step is built" says, keeping to the files the step names and to the other chats' claims; a pass or a design step changes only `docs/review`. It runs the tests the step touches (each e2e file alone, after `npm run build`), and before each push `npm run backbone`, `npx tsc --noEmit -p .`, `npm run check`, and its inbox: the lead may post it corrections there, which it follows.
4. Keeps the step's text on this page current in the same commits: what is built leaves it, what is left stays. A chat whose context grows long stops at the end of a part with everything pushed and releases the step, so the next chat continues it.
5. Releases, ends on the board, and finishes with a short reply: what is on main, the checks, and the judgment calls it listed.

## The steps

Each step says what it waits on. A step whose wait is over runs beside any other: two steps that may run at once name no file in common, or say where they meet and that the second to push keeps both sides. A "pass" is a second pass by a chat that did not build the work; a pass or a design page changes only `docs/review`. Done steps leave this page; what they left is in `docs/open-items.md`.

### Free now

- **3w. Secrets 3s found still in clear (M), urgent.** Waits on: nothing. `docs/review/2026-12-21-3s-second-passes.md`, findings 4 and 5, and `2026-12-21-3u-second-passes.md`, finding 3 (a masked password with punctuation, in pieces under three letters, stands whole in `record.json`), each with its files and cause: a page's error, and a timer later than a second, tell how a secret begins; a picture shows a secret that moves, or that a tag cuts in two, or as a field's placeholder. Each with a test that plants the secret and finds it in no file of the run.
- **3z. The rest of what 6a.1's pass found (M to L).** Waits on: nothing. The same page, findings 3 to 15: one row that cannot be compared stops the search for every row (`keep` in `src/lexicon/evaluate.ts`); a check against a written number answers no over a value that is plainly none, and stops over one that could be read two ways (finding 4, as Dan locked it: `docs/open-items.md`, "Locked, to build"); the `eu` locale and euros written with the sign after; a wrong count of days in `$addBusinessDays` holds a run for minutes; `$formatTime` of nothing is today; `is a date` of a thing; a type after `containing` in a filter dropped; long numbers that differ; maps with their keys in another order; the tools for a project's own type; the guard's one spelling; `examples.e2e.ts` runs a third of the value types; the small points. Files: `src/lexicon`, `src/template/times.ts`, `src/steps/bind.ts`.
- **3t-2. Lines 4c found that act wrongly or drop a word (M to L).** Waits on: nothing. The groups "Passes and does nothing, or something else" (`enter "2026-12-24" into the "Delivery" Date Box` leaves it empty, `set the "Volume" Slider to "80"` leaves it at 50 …) and "Read and not heeded" (the margin in `exactly 4 Rows within 1 are visible`, the name in `try as "login": …`, `keeping text only` …), and the example of `alone.filter`. Each has a test in `examples/consumer/tests/playblocks-self-tests/every-word` marked to fail until mended (take its mark off). Files: `src/steps/input.ts`, `src/steps/fields.ts`, `src/driver-browser/gesture.ts`, `src/steps/bind.ts`, those tests.
- **3t-3. What 3u's passes found (M to L).** Waits on: nothing. `docs/review/2026-12-21-3u-second-passes.md`, findings 1, 2 and 4 to 12, each with its files and cause: a step presses another icon's button and passes (the picture match in `src/snapshot/wordsfirst.ts`); a description with a comparison in it acts on every match; masking a value from the menu changes what the step types; six kinds of word still read as if not there (`ensure heavier than 3 Rows are visible` holds of any number); a reference that cannot be read is typed, braces and all, inside a function too; a key renamed in the tests and not in its file; in a check, `the` takes the first of several, where the lead's decision says two that fit stop the step; checks of the demo's tests that cannot fail; the failed run not measured as an agent reads it; a failure that says a name is not on the page when it is; the small points.
- **3u. Passes: steps 3e, 3j, 3l, 4c and 5a.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **5c. Passes: phase 4b, 5c's desktop refs, phase 6b again, and steps 3d, 3r, 3t-1, 3v, 4a, 5b and 3x.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **5d. What 5b found (S to M).** Waits on: nothing. Under "Bugs", "Found by step 5b": a built-in profile that switches itself on by what the page shows (`builtInProfiles: auto`) never does, since only tests call `ensurePacks` (`src/steps/packs.ts`), and it looks in the page's own world; a name given to an element reads it in the page's own world (`readElement` in `src/steps/named.ts`), where the frame read a moment before says the same. Both read the frame.

### Later

- **4b. Phase 7c: Entries and business entities (M).** Waits on: nothing. As `docs/review/2026-12-21-phase-7-design.md` says: the Entries view filtered to entities in the flip book and on the dashboard's run page, the Entities page made from it, the entity questions in one file. The flip book's log beside the player lists the entities already (a filter of `entryRows` in `src/records/moments.ts`, drawn by `src/views/site/flipbook.js`); the run page and the Entities page do not read it yet. Files: `src/dashboard/entities.ts`, `src/dashboard/site/entities.js`, `src/dashboard/site/app.js`, `src/views/site`.

### Then, one at a time

Each is built from its design page (above), like any step, its calls listed for review.

- **6a.2 Members (L).** Waits on: 3z. As `docs/review/2026-12-21-6a-design.md` says (sections 5 and 7): the possessive, `its` and `whose`, one reader of what a thing holds, the orders of a value and a label.
- **6a.3 Values kept (L).** Waits on: 6a.2. Section 6: a saved value keeps its type and its original, in expressions, across workers and in the record; a kept element points to its frame.
- **6a.4 Building and finding values (M).** Waits on: 6a.3. Section 7: `plus` and `minus`, a place in front of a value type, `replace`.
- **6a.5 Slots (M to L).** Waits on: 6a.2. Sections 8 and 9: a slot's kinds and when each is filled, and what a definition gives back; the kinds of a project function's parameters (`PARAM_TYPES` in `src/steps/blocks.ts`) in the same notation.
- **6a passes: 6a.2 to 6a.5.** Waits on: each of them.
- **6b-1. One kind of map, and where a save goes (L).** Waits on: 6a.3. As `docs/review/2026-12-21-6b-design.md` says (section 13, parts 1 and 2). The 6b steps that run at once meet in `src/backbone/definitions.ts`, `src/steps/run.ts` and `bind.ts`: the second to push keeps both sides.
- **6b-2. A flow's key, isolation and declared inputs (L).** Waits on: 6b-1, 6a.5 (an input's kind is written as 6a.5 writes a slot's). The same page, part 3.
- **6b-3a. `get` reads and `it` as a value (S).** Waits on: 6a.3. The same page, part 4. It runs beside 6b-1.
- **6b-3b. A wait for a shared value, the ledger as a map (M to L).** Waits on: 6b-1. The same page, parts 5 and 6. Its call 3 (the ledger outlives a run) and call 2 (a flow reads what the test saved) go against `AGENTS.md` principle 15 and the principle that a flow is sealed: Dan answers before part 6 starts; part 5 does not wait for him.
- **6b-4. Saving and flows in the Workbench (M).** Waits on: 6b-2. The same page, part 7.
- **6b passes: 6b-1 to 6b-4.** Waits on: each of them.
- **6c-1a. Profiles: the shape and the grammar (L).** Waits on: nothing. As `docs/review/2026-12-21-6c-design.md` says (sections 2, 6 and 7, parts 1 and 2 of 6c-1): `define(kind, name, parts)` read without running, the shared parts, the part kind `code`, which folders are profiles, one loader; the seven sections of `profile.ts` and the attention rules first; then a project's words, templates, word kinds and tags, a project's verb with its `way`, and `grammar.prove` of a profile. It runs beside 6a and 6b: where it meets them (`src/lexicon/definitions.ts`, `src/steps/kinds.ts`, `src/settings`), the second to push keeps both sides.
- **6c-1b. Profiles: types and the rest, and the Workbench (L).** Waits on: 6c-1a, 6a.2, 6a.5, 6b-2. The same page, parts 3 and 4 of 6c-1: element and value types, patterns, named selectors, tree corrections and template functions (a function's inputs are 6b-2's table); the one editor and the one set of operations; `profile.export`. Files: as its section 7 lists them.
- **6c-2. Users (M).** Waits on: 6c-1b. The same page, section 3: the kind `user`, `$USER`, the setting `user`; `actors.yaml`, `defineActor` and `actingAs` go. It runs beside 6c-3; they meet in `src/steps/kinds.ts`, the examples of `src/backbone/definitions.ts` and `src/workbench/site/blocks.js`, and the second to push keeps both sides.
- **6c-3. Custom steps (L).** Waits on: 6c-1b. The same page, section 4: the grammar of `'( … )'`, the kind, the doer, a bare reference as the subject of a check, the Workbench.
- **6c passes: 6c-1a, 6c-1b, 6c-2 and 6c-3.** Waits on: each of them.
- **6d-1a. The settings' table and their values (M).** Waits on: nothing. As `docs/review/2026-12-21-6d-design.md` says: part 1 (`when` and `keepsOnly` on every row, the pin on its own block, a reference as a value with its types through 6a.1's reader, the source `settings:`, the name `level`). Held call 64. Where it meets 6b-2 and 6c-2 (a row each in `src/settings/table.ts`) and 6c-1a (`src/settings`), the second to push keeps both sides.
- **6d-1b. A setting changed by a line (M).** Waits on: 6d-1a, 6a.2 (`setting` a member), 6c-1b (the settings block a line writes to). The same page, part 2. Held call 65. A line that sets `user` is tested by whichever of 6c-2 and 6d-1b lands second.
- **6d-2. PlayBlocks' own cost, shown (M).** Waits on: nothing. The same page, part 4; its counters are the module `own`, on the entries of the run's log. Held call 74. Its test of a trigger that turns `timeline.ownProfile` on by a line waits on 6d-1b; until then it sets the part on a block, and 6d-1b adds that test.
- **6d passes: 6d-1a, 6d-1b and 6d-2.** Waits on: each of them.

When every step above is done, Dan's side tests desktop control on Windows ("Waits on a Windows run"); no tests run on that side before then. The tech debt waits outside this plan.
