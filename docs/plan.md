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

- **3s. Passes: steps 3b (the glance, the outline cut in one place), 3h, 3m and 3o.** Waits on: nothing.
- **3t-1. Lines 4c found that find or read the wrong thing (L).** Waits on: nothing. Under "Bugs", "Found by step 4c", each with a test in `examples/consumer/tests/playblocks-self-tests/every-word` marked to fail until mended (take its mark off): the groups "Finds nothing" (`Child`, `Ancestor`, `Descendant`, `Parent`, the `Default Context`, a `Thing` in a list …), "Tables" (a Sort Control or Header Filter named by its column, a Column whose header is a button, `every Cell of the "Days" Column` …) and "What a thing holds or is called" (a Progressbar or Slider with no words, `the "Speed" Dropdown Selection`, an icon told by its library's name …). Files: `src/element-types`, `src/snapshot/roles.ts` and the state rules, `src/steps/seen.ts`, those tests; where it meets 3e in `src/snapshot`, the second to push keeps both sides.
- **3t-2. Lines 4c found that act wrongly or drop a word (M to L).** Waits on: 3l. The groups "Passes and does nothing, or something else" (`enter "2026-12-24" into the "Delivery" Date Box` leaves it empty, `set the "Volume" Slider to "80"` leaves it at 50 …) and "Read and not heeded" (the margin in `exactly 4 Rows within 1 are visible`, the name in `try as "login": …`, `keeping text only` …), and the example of `alone.filter`. Files: `src/steps/input.ts`, `src/steps/fields.ts`, `src/driver-browser/gesture.ts`, `src/steps/bind.ts`, those tests.
- **3u. Passes: steps 3e, 3j, 3l, 4c and 5a.** Waits on: nothing. Their lines under "Second pass" in `docs/open-items.md`.
- **3v. What 3e, 3j and 5a found that no step held (M).** Waits on: nothing. Under "Bugs", the three lines "Found by step 3e", "by step 3j" and "while the glance was measured on whole tasks": a screen block's step finds its ref in the page's own world (`refOf`, `src/steps/screen.ts`); the reader in the page differs from the outside one (`src/driver/capture.ts`); `glance --run` starts the session host to read a finished run (`src/agent/glanceops.ts`).
- **4a. Phase 7b: Playhead, Picture, Marks, Drawable copy, Pick and the flip book (L to XL).** Waits on: nothing. As `docs/review/2026-12-21-phase-7-design.md` says (section 8): the moments of a run from its log, `flip.json` gone; the naming engine and Pick; the module `views`; the flip book in the Workbench and the dashboard, picture mode and the Run view folded into it, `picture.js` off both lists of the page-words check; the viewer as the flip book at a moment; the Page tab's Outline through the one slice (`outlineLines` in `src/snapshot/outline.ts`); once a frame entry holds the acted element's ref, `glance --run` names it too. Files: as the design's section 8 lists them (`records`, `steps`, `snapshot`, `settings`, the Workbench, the dashboard, `src/record-tools/logtools.ts`, `scripts/check-page-words.ts`, `src/modules.json`, the guide, the new module `views`).
- **3l. A condition on a kind of value, and `immediately` (S).** Waits on: nothing. `immediately` is read and dropped: the phrase looks once (`src/steps/loop.ts`, `bind.ts`, and where `run.ts` and `ondriver.ts` hold a phrase's wait). A condition on a kind of value is dropped too: `the Cells with a duration that is less than 2 hours` takes every duration, and `contains a number that is greater than 9` holds of any number (`noun.value` in `src/steps/bind.ts` never looks at its filters). It is asked of each value `valuesIn` finds in the text (`src/lexicon/reading.ts`), by `compare`. Files: `src/steps/bind.ts`, `src/lexicon/tree.ts`, `src/lexicon/evaluate.ts`.
- **5b. The rest of what 2c found (M to L).** Waits on: nothing. Live sessions (a reference typed as written, `go back` from the back-forward cache), a partly ticked box, `options are "Red" and "Blue"`, the screen missing when `dense` is set in a test's body, `shift-click` on canvas text, the desktop refs' guard, `use the "Ada" Row` asking for a passkey, the signal and page-load triggers read in the page's own world at the level `isolated`, a soft failure on a live session covering actions too (3f's finding 7), the small points ("Bugs"). Files: `src/steps/ondriver.ts`, `src/steps/canvasfind.ts`, `src/steps/recording.ts`, `src/element-types/states.ts`, `src/agent` (`sessions.ts`, `drivestep.ts`, `state.ts`), `src/driver-windows/refs.test.ts`.
- **3r. What the reviews found that no step held (M).** Waits on: nothing. From `docs/review/2026-12-21-bugs-audit.md`, `2026-12-21-full-e2e-run.md` and `2026-12-21-calls-runner.md`: a loop's kept element asked for by its description is not found inside its own loop, and its identity is used with a warning (`for every "Ada" Button as "btn", click {{btn.query}}`: on a page and in an app the member is looked for inside itself, `findOne` in `src/steps/run.ts` and `named` in `src/steps/ondriver.ts`); `src/workbench/defparts.e2e.ts` fails since a type holds a type's parts only, and one refused type leaves the definition editor empty while `state()` throws; `src/workbench/playhead.e2e.ts` counts the trail marks before they are cleared; `act check` twice without a `snap` between unticks the box and answers ok; place words answer differently as a filter and as a check (`above`, `right of`); `locateQuery` never looks again. Each with a test that failed before. Files: `src/steps/run.ts` (`findOne`), `src/steps/ondriver.ts` (`named`), `src/workbench` (`defparts.e2e.ts`, `playhead.e2e.ts`, `site/defeditor.js`), `src/agent/gestures.ts`, the place words' readers, `locateQuery`.

### Later

- **4b. Phase 7c: Entries and business entities (M).** Waits on: 4a. As `docs/review/2026-12-21-phase-7-design.md` says: the Entries view filtered to entities in the flip book and on the dashboard's run page, the Entities page made from it, the entity questions in one file. It builds on 4a's Entries component. Files: `src/dashboard/entities.ts`, `src/dashboard/site/entities.js`, `src/dashboard/site/app.js`, the Entries component in `views`.
- **5c. Passes: phase 4b, 5c's desktop refs, phase 6b again and step 3d.** Waits on: 5b.

### Then, one at a time

Each is built from its design page (above), like any step, its calls listed for review.

- **6a.2 Members (L).** Waits on: 5b. As `docs/review/2026-12-21-6a-design.md` says (sections 5 and 7): the possessive, `its` and `whose`, one reader of what a thing holds, the orders of a value and a label.
- **6a.3 Values kept (L).** Waits on: 6a.2, 4a. Section 6: a saved value keeps its type and its original, in expressions, across workers and in the record; a kept element points to its frame.
- **6a.4 Building and finding values (M).** Waits on: 6a.3. Section 7: `plus` and `minus`, a place in front of a value type, `replace`.
- **6a.5 Slots (M to L).** Waits on: 6a.2. Sections 8 and 9: a slot's kinds and when each is filled, and what a definition gives back; the kinds of a project function's parameters (`PARAM_TYPES` in `src/steps/blocks.ts`) in the same notation.
- **6a passes: 6a.1 to 6a.5.** Waits on: each of them (6a.1's is free).
- **6b-1. One kind of map, and where a save goes (L).** Waits on: 6a.3, 6a.5. As `docs/review/2026-12-21-6b-design.md` says (section 13, parts 1 and 2). The four parts of 6b share `src/backbone/definitions.ts` and run one after another.
- **6b-2. A flow's key, isolation and declared inputs (L).** Waits on: 6b-1. The same page, part 3.
- **6b-3. Get reads and save keeps, `it` as a value, a wait for a shared value, the ledger as a map (L).** Waits on: 6b-2. The same page, parts 4 to 6. Its call 3 (the ledger outlives a run) and call 2 (a flow reads what the test saved) go against `AGENTS.md` principle 15 and the principle that a flow is sealed: Dan answers before this step starts.
- **6b-4. Saving and flows in the Workbench (M).** Waits on: 6b-3. The same page, part 7.
- **6b passes: 6b-1 to 6b-4.** Waits on: each of them.
- **6c-1. Profiles: one definition, one file (XL, in four parts).** Waits on: 6b-4. As `docs/review/2026-12-21-6c-design.md` says (sections 2, 6 and 7): `define(kind, name, parts)` read without running, one loader, every store of definitions but the profile's settings block gone, one editor and one set of operations. Files: as its section 7 lists them.
- **6c-2. Users (M).** Waits on: 6c-1. The same page, section 3: the kind `user`, `$USER`, the setting `user`; `actors.yaml`, `defineActor` and `actingAs` go. It runs beside 6c-3; they meet in `src/steps/kinds.ts`, the examples of `src/backbone/definitions.ts` and `src/workbench/site/blocks.js`, and the second to push keeps both sides.
- **6c-3. Custom steps (L).** Waits on: 6c-1. The same page, section 4: the grammar of `'( … )'`, the kind, the doer, a bare reference as the subject of a check, the Workbench.
- **6c passes: 6c-1, 6c-2 and 6c-3.** Waits on: each of them.
- **6d-1. Settings by phrase and by reference (L).** Waits on: 6a.2, 6a.5, 6c-1, 6c-2, 6c-3. As `docs/review/2026-12-21-6d-design.md` says: parts 1 and 2. Held calls 64 and 65.
- **6d-2. PlayBlocks' own cost, shown (M).** Waits on: 4a, 6d-1. The same page, part 4; its counters are the module `own`, on the entries of the run's log. Held call 74.
- **6d passes: 6d-1 and 6d-2.** Waits on: each of them.

When every step above is done, Dan's side tests desktop control on Windows ("Waits on a Windows run"); no tests run on that side before then. The tech debt waits outside this plan.
