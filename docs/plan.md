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

- **6a.3 Values kept (L).** Waits on: nothing. First in the order: phase 6's path runs through it. Section 6: a saved value keeps its type and its original, in expressions, across workers and in the record; a kept element points to its frame.
- **6a.5 Slots (M to L).** Waits on: nothing. First in the order: phase 6's path runs through it. Sections 8 and 9: a slot's kinds and when each is filled, and what a definition gives back; the kinds of a project function's parameters (`PARAM_TYPES` in `src/steps/blocks.ts`) in the same notation.
- **5s. The rest of what pass 5i found (S to M).** Waits on: nothing. `docs/review/2026-12-22-5i-second-passes.md`, findings 5 to 7: a secret seen in a frame that is scaled or turned, in an option's label, or in Playwright's own screenshot; a masked reply of 400 rows runs a test past its time (`secretNumbers` in `src/template/resolve.ts`); the small points. And `docs/review/2026-12-22-5u-second-passes.md`, finding 3, urgent: a password typed from a plain value stands in `log.jsonl` and `record.json` as Playwright's own `Type "…"`. And, found by step 5l: what a desktop app's window makes of a secret typed into it (in capitals, in groups) is not looked for.
- **5w. A check of the past looks in frames (S to M), urgent.** Waits on: nothing. `docs/review/2026-12-22-5q-second-pass.md`, findings 1 and 2: a check of the past never looks in a frame, so `was not visible` passes over an alert the log tells; a frame on another site for the second time is not listened to in a test (`src/watch`).
- **5x. The rest of what passes 5j2 and 5q, and step 5m, found (M to L).** Waits on: 5p (`src/driver-browser/gesture.ts`, `src/steps/pageadapter.ts`). `docs/review/2026-12-22-5j2-second-passes.md`, findings 3 and 5 to 9: the page of a failure is taken after `afterEach`; a step's number in the flip book over another row of a scrolled list; with a locale `0.125%` is 125% (`byMark` in `src/lexicon/types/number.ts`); a value in single quotes is a text in one check and a reference in the next; two `next` calls lead to another run; the small points. `docs/review/2026-12-22-5q-second-pass.md`, the finds 5p left: a flip card shows its back's button, and a button whose middle is covered and whose end shows is pressed in the middle until the time is up. Under "Bugs", "Found by step 5m": a date field drawn in parts is no Date Box; `::first-line` in capitals; `in the 2nd Browser` after a thing finds nothing.
- **5y. A line in another browser or app, and a trigger there (S to M), urgent.** Waits on: nothing. `docs/review/2026-12-22-5u-second-passes.md`, findings 1, 2, 4, 8, 9 and 10: a trigger that fires while the test is in another browser drops the test's own from the list (`registerTestSession` in `src/steps/session.ts`), so the steps after it act in the wrong browser and pass; a comparison with a thing in another browser or app cannot fail (`placedIn` in `src/steps/bind.ts` asks the subject alone); `try` and `verify` lost where they stand alone after an opener or a condition (`bindChain`); a browser by its place, or a tab, behind a thing never found; `in the Default Context` stays in the row inside a loop; the log view puts an `if`'s answer on another `if`.
- **5z. A project's own definitions that stop every test (S to M), urgent.** Waits on: nothing. The same page, findings 5 to 7 and 11: a style, a command or a block a project defines or switches off stops every test (the kinds made in `src/workbench/tables.ts`, unknown to a run); a definition takes out a shipped word of another kind without saying so; `above: 'PlayBlocks'` does not bring PlayBlocks' word back; the small points.
- **5aa. A date the page writes back (S).** Waits on: nothing. Found by step 5l: a date typed into a field whose page writes its old value back a moment after each key may end as that old value while the step passes (`stillWrong` in `src/driver-browser/dateparts.ts`; `src/steps/fieldkinds.e2e.ts` fails so 2 times of 31 on a session).
- **5ab. Passes: steps 5g with 5n, 5l and 5m.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **5ac. Passes: steps 5o, 5p and 5t.** Waits on: nothing. Their lines under "Second pass".
- **5ad. What 5o found (S).** Waits on: nothing. Under "Bugs", "Found by step 5o": what a test leaves for its end finds its page closed where the test took Playwright's own `page` (`afterTest(…)`, `run "Put back" when the test ends`: `runAfterTest` in `src/steps/fixture.ts`); `test.step('Pay', pay)`, a flow as the body of a plain step, is handed Playwright's step object as its values and overflows the stack.

### Then, one at a time

Each is built from its design page (above), like any step, its calls listed for review.

- **6a.4 Building and finding values (M).** Waits on: 6a.3. Section 7: `plus` and `minus`, a place in front of a value type, `replace`.
- **6a passes: 6a.2 to 6a.5.** Waits on: 6a.3, 6a.4, 6a.5.
- **6b-1. One kind of map, and where a save goes (L).** Waits on: 6a.3. As `docs/review/2026-12-21-6b-design.md` says (section 13, parts 1 and 2). The 6b steps that run at once meet in `src/backbone/definitions.ts`, `src/steps/run.ts` and `bind.ts`: the second to push keeps both sides.
- **6b-2. A flow's key, isolation and declared inputs (L).** Waits on: 6b-1, 6a.5 (an input's kind is written as 6a.5 writes a slot's). The same page, part 3.
- **6b-3a. `get` reads and `it` as a value (S).** Waits on: 6a.3. The same page, part 4. It runs beside 6b-1.
- **6b-3b. A wait for a shared value, the ledger as a map (M to L).** Waits on: 6b-1. The same page, parts 5 and 6. Its call 3 (the ledger outlives a run) and call 2 (a flow reads what the test saved) go against `AGENTS.md` principle 15 and the principle that a flow is sealed: Dan answers before part 6 starts; part 5 does not wait for him.
- **6b-4. Saving and flows in the Workbench (M).** Waits on: 6b-2. The same page, part 7.
- **6b passes: 6b-1 to 6b-4.** Waits on: each of them.
- **6c-1b. Profiles: types and the rest, and the Workbench (L).** Waits on: 6a.5, 6b-2. As `docs/review/2026-12-21-6c-design.md` says (sections 2, 6 and 7, parts 3 and 4 of 6c-1), on the shape that is there (`src/steps/profilefiles.ts` reads what a profile defines, `definitionstore.ts` writes it): element and value types, patterns, named selectors, tree corrections and template functions (a function's inputs are 6b-2's table); the one editor and the one set of operations; `profile.export`. Files: as its section 7 lists them.
- **6c-2. Users (M).** Waits on: 6c-1b. The same page, section 3: the kind `user`, `$USER`, the setting `user`; `actors.yaml`, `defineActor` and `actingAs` go. It runs beside 6c-3; they meet in `src/steps/kinds.ts`, the examples of `src/backbone/definitions.ts` and `src/workbench/site/blocks.js`, and the second to push keeps both sides.
- **6c-3. Custom steps (L).** Waits on: 6c-1b. The same page, section 4: the grammar of `'( … )'`, the kind, the doer, a bare reference as the subject of a check, the Workbench.
- **6c passes: 6c-1a, 6c-1b, 6c-2 and 6c-3.** Waits on: 6c-1b, 6c-2, 6c-3.
- **6d-1b. A setting changed by a line (M).** Waits on: 6c-1b (the settings block a line writes to). `setting` is a member (step 6a.2). As `docs/review/2026-12-21-6d-design.md` says: part 2. Held call 65. Whether a line may set a setting, and where to set it instead, is `refusal(key, 'line')` in `src/settings/table.ts`; the noun (`the "waitTime" setting`) reads through the source `settings:`. With them goes what the settings panel still lacks: its reference fields take the picker of a step's value (they take the text now). The copy of `waitTime` a step makes at its start (`src/steps/run.ts`) goes here, so a line holds from the next phrase on. A line that sets `user` is tested by whichever of 6c-2 and 6d-1b lands second. It adds the test of a trigger whose line turns `timeline.ownProfile` on (`src/steps/owncost.e2e.ts` sets it in the block of a flow the trigger runs), and `runs.own` lists the settings a line changed.
- **6d passes: 6d-1a, 6d-1b and 6d-2.** Waits on: 6d-1b.

When every step above is done, Dan's side tests desktop control on Windows ("Waits on a Windows run"); no tests run on that side before then. The tech debt waits outside this plan.
