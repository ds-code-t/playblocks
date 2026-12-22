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

- **5c. Pass: step 5d.** Waits on: nothing. Its line under "Second pass" in `docs/open-items.md`.
- **5e. A secret typed on a live session (S), urgent.** Waits on: nothing. Found by pass 5c: after `npx playblocks step 'enter "{{secret:CARD}}" into the "Note" Textbox'`, the reply's glance and `snap` print the value whole, and the session's frames (`.playblocks/snapshots/<session>/frames`) hold it, where the same page in a test is clean (`src/agent/sessions.ts`). `kept secret` and `$mask` the same. What the watch keeps of a response body is masked. A test that plants the secret on a session and finds it in no reply and no file.
- **5f. Covered and not found on ordinary pages (M), urgent.** Waits on: nothing. `docs/review/2026-12-21-5c-second-passes.md`, findings 1 and 2: a button floated beside a heading (`<button class=pull-right>` before an `<h2>`), or in a table cell over several rows, is called covered and can be neither seen nor clicked (`topAt` in `src/driver-browser/domsnap.ts` takes a later box of one paint order, or a row that paints nothing, as lying over it); what stands further down in a frame that scrolls is not there for any step (`src/snapshot/snapshot.ts` takes the frame as a box that cuts off and never asks its document's scrolling); and, under "Bugs", "Found by step 3x": a submit button with no value of its own is refused by the name a person reads (`shownWords`). `src/driver-browser/outside.e2e.ts` gets such pages.
- **5g. Lines 5c found that find, name or act wrongly (M to L).** Waits on: nothing. The same page, findings 3, 4, 7, 9, 10, 13 and 14: the recorder and Pick write Active Element for what has the focus (`src/steps/naming.ts`); on a live session a line fails when its own click draws the list again (`src/steps/ondriver.ts`); a kept element is a place only behind a thing, and a loop in a loop; `in every Form:` with steps under it runs them once; a chosen radio is not selected; an element named in one browser is pressed in another; the small points. And under "Bugs": failure messages that name an element by its role (`describeNode`, found by step 4a); a check over hundreds of things that pins each for `it` (found by step 3t-1); a signal's `where` read by nothing, and `whenever the … signal shows` that never fires for a signal on a log line, a picture or a blank screen (`src/records/signals.ts`, `src/steps/triggers.ts`, found by step 6d-2); `src/steps/remote.e2e.ts` that now and then never exits (found by step 6d-1a); a check outside the Main Area that says only `it may not be on the page`, and `click the "Delete" Button in the 1st Row as "r"` that fails once its click deleted the row (found by step 5d).
- **5h. What a failed run keeps, as 5c found it (M).** Waits on: nothing. The same page, findings 6, 8, 11 and 12: a failed run's first sign may be words nobody saw (`signals.first`, `shots.at` and `shots.find` read a kept page's markup: `textOfHtml`, `src/records/evidence.ts`); the flip book at the failing step and for what stood below the window; the bell misses a small message on a page it reads; a clip of the wrong attempt, and a pointer to an older launch.
- **5i. Passes: steps 3q, 3w and 3y.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **5j. Passes: steps 3t-3, 6d-1a, 6d-2 and 3z (with 6a.1).** Waits on: nothing. Their lines under "Second pass".
- **5k. Steps under a colon run where their line says (S to M), urgent.** Waits on: nothing. Found by pass 5c of 3t-2, 3x and 4b: `in the "Alice" Browser, in the 2nd Row:` (or `, 2 times:`, `, try:`) runs its nested steps in the browser in focus, and passes; `in the "Alice" Browser, if …` looks at the browser in focus for its condition; `in the "Orders" App, if …:` runs its nested steps on the page behind the app, and `in the 3rd Row, if …:` in the whole window. 66 of 210 lines with a browser and 22 of 420 with an app went wrong. `colonPlace` in `src/steps/run.ts` asks the line's last phrase alone. Each form with a test, in a browser, a second browser and an app.
- **3w pass.** Waits on: nothing. Its two lines under "Second pass" in `docs/open-items.md`.

### Then, one at a time

Each is built from its design page (above), like any step, its calls listed for review.

- **6a.2 Members (L).** Waits on: nothing. As `docs/review/2026-12-21-6a-design.md` says (sections 5 and 7): the possessive, `its` and `whose`, one reader of what a thing holds, the orders of a value and a label.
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
- **6c-1b. Profiles: types and the rest, and the Workbench (L).** Waits on: 6a.2, 6a.5, 6b-2. As `docs/review/2026-12-21-6c-design.md` says (sections 2, 6 and 7, parts 3 and 4 of 6c-1), on the shape that is there (`src/steps/profilefiles.ts` reads what a profile defines, `definitionstore.ts` writes it): element and value types, patterns, named selectors, tree corrections and template functions (a function's inputs are 6b-2's table); the one editor and the one set of operations; `profile.export`. Files: as its section 7 lists them.
- **6c-2. Users (M).** Waits on: 6c-1b. The same page, section 3: the kind `user`, `$USER`, the setting `user`; `actors.yaml`, `defineActor` and `actingAs` go. It runs beside 6c-3; they meet in `src/steps/kinds.ts`, the examples of `src/backbone/definitions.ts` and `src/workbench/site/blocks.js`, and the second to push keeps both sides.
- **6c-3. Custom steps (L).** Waits on: 6c-1b. The same page, section 4: the grammar of `'( … )'`, the kind, the doer, a bare reference as the subject of a check, the Workbench.
- **6c passes: 6c-1a, 6c-1b, 6c-2 and 6c-3.** Waits on: 6c-1b, 6c-2, 6c-3.
- **6d-1b. A setting changed by a line (M).** Waits on: 6a.2 (`setting` a member), 6c-1b (the settings block a line writes to). As `docs/review/2026-12-21-6d-design.md` says: part 2. Held call 65. Whether a line may set a setting, and where to set it instead, is `refusal(key, 'line')` in `src/settings/table.ts`; the noun (`the "waitTime" setting`) reads through the source `settings:`. With them goes what the settings panel still lacks: its reference fields take the picker of a step's value (they take the text now). The copy of `waitTime` a step makes at its start (`src/steps/run.ts`) goes here, so a line holds from the next phrase on. A line that sets `user` is tested by whichever of 6c-2 and 6d-1b lands second. It adds the test of a trigger whose line turns `timeline.ownProfile` on (`src/steps/owncost.e2e.ts` sets it in the block of a flow the trigger runs), and `runs.own` lists the settings a line changed.
- **6d passes: 6d-1a, 6d-1b and 6d-2.** Waits on: 6d-1b.

When every step above is done, Dan's side tests desktop control on Windows ("Waits on a Windows run"); no tests run on that side before then. The tech debt waits outside this plan.
