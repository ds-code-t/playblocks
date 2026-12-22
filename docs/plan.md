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
- **5aj. A date whose last part ends in 0 is left empty (S), urgent.** Waits on: nothing. Found by pass 5ai, brought by step 5aa (`954699a`): on a page that writes a field back a moment after each key, `enter "2030-03-14" into the "Day" Date Box` (also 2000, 2020, a month and a week of 2030, a day 10 where the day comes last) leaves the field empty and the step passes, 39 of 42 tries. `beforeLast` in `src/driver-browser/dateparts.ts` waits for the field to hold still before a last 0, and a 0 typed alone into a part the page just wrote empties it; `wrong` takes the empty field for one the page has taken. Typing a last part that ends in 0 at once with its 0 mends most; an empty field counts as taken only where the field was seen to hold the whole value. A test with the page's write-back at 1 to 190 ms.
- **5x. The rest of what passes 5j2 and 5q, and step 5m, found (S).** Waits on: nothing. What is left of it: a style's `::first-line` in capitals reads as the markup has it, in both readers ("Bugs" in `docs/open-items.md`, "Found by step 5m").
- **5y. A line in another browser or app, and a trigger there (S to M), urgent.** Waits on: nothing. `docs/review/2026-12-22-5u-second-passes.md`, findings 1, 2, 4, 8, 9 and 10: a trigger that fires while the test is in another browser drops the test's own from the list (`registerTestSession` in `src/steps/session.ts`), so the steps after it act in the wrong browser and pass; a comparison with a thing in another browser or app cannot fail (`placedIn` in `src/steps/bind.ts` asks the subject alone); `try` and `verify` lost where they stand alone after an opener or a condition (`bindChain`); a browser by its place, or a tab, behind a thing never found; `in the Default Context` stays in the row inside a loop; the log view puts an `if`'s answer on another `if`.
- **5z. What a line in another browser or app leaves open (S).** Waits on: 5y. The same page, finding 11, step 5k's points that 5y does not take: a step's record can hold what another browser showed (`bellListens` in `src/steps/bell.ts`); an App in front of a line does not reach a flow, where a Browser does; `open a new Tab` starts a desktop app; a row kept in another browser is found nowhere, and the failure does not say where it is.
- **5ab. Passes: steps 5g with 5n, 5l and 5m.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **5ac. Passes: steps 5o, 5p and 5t.** Waits on: nothing. Their lines under "Second pass".
- **5ae. Passes: steps 5r, 5v and 5w.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **5af. What 5r and 5v found (S to M).** Waits on: nothing. Under "Bugs": the label the snapshot works out for a control nothing names takes a text on its left before one on its right, so of two boxes with their words behind them the second is called by the first's words (`labelScore` in `src/snapshot/snapshot.ts`; `src/snapshot/besides.ts` tells both rightly), found by step 5v; PrimeReact's drop-downs are found by no step (a text box out of sight with no list role beside a hidden `<select>`, and a cross on each choice that no name tells: `src/snapshot/drawnlist.ts`), found by step 5r.
- **5ag. Checks of the past: what 5w found (M), urgent.** Waits on: nothing. Under "Bugs", "Found by step 5w" (`runTensedCheck` in `src/steps/run.ts`, the change log in `src/watch/observer.ts`, `entryMatches` in `src/steps/tense.ts`): what stood on the page before the window of time began and went within it counts as never seen, so `was not visible` holds over a "Loading" text a person saw; what shows inside a shadow root (a web component's toast) is in no log; a check of the past does not ask where (`in the "Cart" Section`, `in the "Pay" Iframe`).
- **5ah. A control its own `::before` or `::after` covers (S), urgent.** Waits on: nothing. Found by pass 5ab, brought by step 5p (`81435b7`): a control whose own `::after` or `::before` has a background is told as covered by itself (`n11 (slider "Volume") is covered by n11 (div "Volume")`) and cannot be clicked, hovered, dragged or set, and is not visible, on a page and a session (Ant Design's slider, many boxes and switches). The smallest page: `<button id="h" style="position:relative;width:20px;height:20px"></button>` with `#h::after{content:"";position:absolute;inset:0;background:#06c}`.
- **5ai. Passes: steps 5aa, 5ad, 5s and 5z.** Waits on: nothing. Their lines under "Second pass".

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
