# The plan: the program is the design

The goal below stands for all work. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`. Where things stand, the conflicts found and Dan's answers are in `docs/review/2026-12-21-status-and-open-questions.md`, kept current by the lead chat.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field, reserved value, template function, source, kind of hint, kind of query operand, error code, attention rule, operation and the Workbench's blocks, styles and commands, with where each is defined, and `--here` what is in force for a profile. A kind of definition is made in one way (`defineKind`), where its definitions live: the editor's form, `defs.add`, the registry and the reference pages read only that. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## How every step is built (Dan, 2026-12-21 08:52)

- **No chat stops to ask Dan.** Each step is built by a chat of its own, to completion with its tests. Every call on the way, one that would be Dan's included, is made by the chat with the best answer it can give and listed as one line under "Waits on Dan: judgment calls to go over" in `docs/open-items.md`, for Dan to review later. Only what cannot be undone (deleting a branch, publishing, a force-push) waits for him.
- **One pattern per step:** add the missing fact to the master, switch every reader to it, delete the copies in the same commits. A removal carries its guard in the same commit (structure where cheap, a check where structure would box people in), and adds a line to "Second pass" in `docs/open-items.md`, for a chat that did not build it to prove by running the program.
- **A chat keeps to the files its step names.** Anything it needs in another step's files is asked for on the board.
- **A long chat** stops at the end of a step, with everything pushed and this page current, and hands Dan a prompt for the chat that continues.
- **The lead chat** gives Dan the prompt for each step, checks each build against main, and keeps this page and the status page current.

## Taking the next step

A new chat is given one prompt, the same every time: follow the project instructions, then take the next step of this page. It then:

1. Runs `node scripts/board.mjs status` and takes the first step, in the order below, that is not done, that no chat on the board holds, and whose wave has started: a wave starts when every step of the wave before it is pushed and released, a step that changes only `docs/review` aside, which holds back no wave. Steps the plan gives to the lead are skipped. When nothing is free, it says so in one line and stops.
2. Names itself after the step and the day in Pacific time (`build-1c-1221`, `pass-2c-1221`, `research-1e-1221`), starts on the board and claims the step before changing anything. A step another chat claimed first is left to it, and the next free one is taken.
3. Builds it as "How every step is built" says, keeping to the files the step names and to the other chats' claims; a pass or a design step changes only `docs/review`. It runs the tests the step touches (each e2e file alone, after `npm run build`), and before each push `npm run backbone`, `npx tsc --noEmit -p .`, `npm run check`, and its inbox: the lead may post it corrections there, which it follows.
4. Keeps the step's text on this page current in the same commits: what is built leaves it, what is left stays. A chat whose context grows long stops at the end of a part with everything pushed and releases the step, so the next chat continues it.
5. Releases, ends on the board, and finishes with a short reply: what is on main, the checks, and the judgment calls it listed.

## The steps

The steps of one wave touch no file in common and run at the same time; a wave starts when the one before it is pushed. A "pass" is a second pass by a chat that did not build the work: it changes only `docs/review`.

### Wave 1

- **1a. The grammar's bugs and calls (L).** Done: nothing of it is left to build. Its second pass is the five lines "Step 1a, …" under "Second pass" in `docs/open-items.md`.
- **1b. Flows, the demo and the Workbench (L).** Done: nothing of it is left to build. Its second pass is the six lines "Step 1b, …" under "Second pass" in `docs/open-items.md`.
- **1c. The bell and what a failure keeps (L).** Measured: the light bell costs about 6% of a core for each page while something animates and nothing on a still page, the heavy bell about 30%, one small picture on demand 16 ms and a kilobyte (`docs/review/2026-12-21-bell-and-onfailure-costs.md`). Built: the light bell and the heavy bell (the timeline's part `bell`), so a toast in a shadow root or a frame is logged and kept (`src/steps/bell.ts`, `src/driver-browser/small.ts`). The failure recording keeps the bell's small pictures and Chrome's trace ring, the full-size screen only at `dense` or when a block asks (`src/steps/recording.ts`). Plain runs are `onFailure`: measured on passing tests, about 5% more time at one worker and nothing at two. Measured on a remote run (30 ms each way, 20 Mbit/s): about 2.5 s and 230 KB a step, set by round trips; a page's reads and ref lookups run one at a time. To build: the refs left on a page's window (`src/watch/feed.e2e.ts`; the cause and a way under "Bugs" in `docs/open-items.md`), which also touches `src/steps/pagefind.ts` (`hold`) and the `pb` engine in `src/steps/pagequery.ts`. Files: `src/steps/capture.ts`, `watching.ts`, `recording.ts`, `src/watch`, `src/driver-browser`, `src/settings/table.ts`.
- **1e. Phase 7's design.** Done: `docs/review/2026-12-21-phase-7-design.md`; steps 3b, 4a and 4b build from it, part by part (its section 8).
- **1f. Passes:** phases 1, 3a to 3e, 6a and 6c; phases 2a to 2d and 8; and steps 1a and 1b. Steps 1a and 1b, which touched these, are done, so it runs beside wave 1.

### Wave 2

- **2a. The build labels everywhere (M).** Every comment of every file kind, test names, strings the program shows or writes, module pages and the guide; the label rule widened to all of them; the history comments, stale pages and "Composite rebuild" pointers under "Bugs". It touches lines everywhere, so it is the only build of its wave.
- **2c. Passes:** phases 4a to 4d, 5a to 5c, frame reads and timeline step 1; and phase 6b, steps 1 to 5.
- **2d. The lead's documents (the lead's own step).** The judgment calls that later builds overtook are deleted and repeats folded; `AGENTS.md`'s principle 19 says level, and a pointer to `ops` stands for its list of operations; review pages no step reads are deleted.

### Wave 3

- **3a. Colour roles for the word kinds, and masking a value (S to M).** `src/workbench/site/sentence.js` leaves `COLOURS_TO_MOVE`; the value block of a step offers "Mask this value" again, which went with the pill blocks (step 1b).
- **3b. Phase 7a: Outline, Changes and the glance (L).** As `docs/review/2026-12-21-phase-7-design.md` says (section 8): the Outline's one slice, which `snap`, `snapshot.outline` (it also reads the snapshot pointer `runs.window` gives, "Bugs") and the Page tab cut through; Changes against the baseline; a clickable element with no name; the setting `glance`, the operation `glance` and the step reply; lean sessions, the receipt line and `--diff` go. Files: `src/snapshot/outline.ts`, `src/snapshot/diff.ts`, `src/snapshot/ops.ts`, `src/driver-browser/domsnap.ts`, `src/agent` (`ops.ts`, `drivestep.ts`, `attention.ts`, `sessions.ts`), `src/settings/table.ts`, `src/mcp/server.ts`, `src/cli/toolsguide.ts`, `guide/README.md`, `guide/tools.md`, `scripts/agent-tasks.ts`.
- **3c. Pass:** phase 0 again.
- **3d. A failed run, as an agent reaches it (S to M).** `--as` on the command line names the caller only where no operation takes it, so `shots.get --as file` can be called; `records open` reads the run pointer `runs.summary` gives ("Bugs"); whether the picture a record keeps after a step shows what the step started (the bank's answer 300 ms after the click), now that the light bell keeps what appears. Files: `src/cli/main.ts`, `src/records` (not `entries.ts` or `evidence.ts`), `src/record-tools`.

### Wave 4

- **4a. Phase 7b: Playhead, Picture, Marks, Drawable copy, Pick and the flip book (L to XL).** As `docs/review/2026-12-21-phase-7-design.md` says (section 8): the moments of a run from its log, `flip.json` gone; the naming engine and Pick; the module `views`; the flip book in the Workbench and the dashboard, picture mode and the Run view folded into it, `picture.js` off both lists of the page-words check; the viewer as the flip book at a moment. Files: as the design's section 8 lists them (`records`, `steps`, `snapshot`, `settings`, the Workbench, the dashboard, `src/record-tools/logtools.ts`, `scripts/check-page-words.ts`, `src/modules.json`, the guide, the new module `views`).
- **4c. Coverage (L).** The templates and words no test uses.

### Wave 5

- **4b. Phase 7c: Entries and business entities (M).** As `docs/review/2026-12-21-phase-7-design.md` says: the Entries view filtered to entities in the flip book and on the dashboard's run page, the Entities page made from it, the entity questions in one file. It builds on 4a's Entries component, so it runs in wave 5. Files: `src/dashboard/entities.ts`, `src/dashboard/site/entities.js`, `src/dashboard/site/app.js`, the Entries component in `views`.
- **5a. What an agent pays for a whole task, with the glance.** `scripts/agent-tasks.ts` gets the glance as a fourth way of seeing; its numbers become the baseline in `docs/regression/`, and a check fails when a task gets noticeably dearer (`docs/open-items.md`, Locked, to build). Files: `scripts/agent-tasks.ts`, its test and its pages, `docs/regression/`.

### Then, one at a time

Each starts with a design page written from Dan's held calls by a research chat, then is built like any step, its calls listed for review.

- **6a. Values and value types:** held calls 26 to 48 and 88 to 90, and placeholders beyond values.
- **6b. Saving and flows:** held calls 13 to 18 and 84, get-and-save chaining, the ledger from steps (75), a wait for a shared value.
- **6c. Custom steps, users and profiles:** held calls 19, 87, 85 and 86.
- **6d. Settings by phrase and by reference, and PlayBlocks' own cost:** held calls 64, 65 and 74.

The attended Windows runs ("Waits on a Windows run") are Dan's; the tech debt waits outside this plan.
