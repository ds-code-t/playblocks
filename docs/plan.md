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

1. Runs `node scripts/board.mjs status` and takes the first step, in the order below, that is not done, that no chat on the board holds, and whose wave has started: a wave starts when every step of the wave before it is pushed and released. Steps the plan gives to the lead are skipped. When nothing is free, it says so in one line and stops.
2. Names itself after the step and the day in Pacific time (`build-1c-1221`, `pass-2c-1221`, `research-2b-1221`), starts on the board and claims the step before changing anything. A step another chat claimed first is left to it, and the next free one is taken.
3. Builds it as "How every step is built" says, keeping to the files the step names and to the other chats' claims; a pass or a design step changes only `docs/review`. It runs the tests the step touches (each e2e file alone, after `npm run build`), and before each push `npm run backbone`, `npx tsc --noEmit -p .`, `npm run check`, and its inbox: the lead may post it corrections there, which it follows.
4. Keeps the step's text on this page current in the same commits: what is built leaves it, what is left stays. A chat whose context grows long stops at the end of a part with everything pushed and releases the step, so the next chat continues it.
5. Releases, ends on the board, and finishes with a short reply: what is on main, the checks, and the judgment calls it listed.

## The steps

The steps of one wave touch no file in common and run at the same time; a wave starts when the one before it is pushed. A "pass" is a second pass by a chat that did not build the work: it changes only `docs/review`.

### Wave 1

- **1a. The grammar's bugs and calls (L).** `parse` reads with the project's grammar; the binder reads the reader's `unknown`; the `new` tense, which no wording reaches, goes; `them` after an `ensure` is the group the check found; `run … as …` is refused when read. Dan's answers built: `hidden` and `invisible` hold when nothing is found; a mode word says its failure behaviour on its definition, so a project can add one, and `IF_IT_FAILS` goes; the hint kind `spelling` goes, the reader's `tryThis` stays; the guide gives "all its Checkboxes are checked" a wording the binder reads that way. Files: `src/steps` (`grammar.ts`, `bind.ts`, `run.ts`, `tense.ts`, `doers.ts`, `checks.ts`, `modes.ts`, `hints.ts`), `src/backbone`, `src/lexicon`, `src/registry`, `src/element-types/states.ts`, `src/snapshot/query.ts` (its edit distance), `src/modules.json`, `scripts/check-exports.ts`, `scripts/check-boundaries.ts`.
- **1b. Flows, the demo and the Workbench (L).** S55 (`loadApp`); `save … to the test` inside a flow; the failing e2e files `records`, `flowsets`, `machines` and `shot`; the Firefox and OCR tests skipped where the tool is absent; a Workbench run of several tests `light`; the pill blocks and folding go; a test opens as blocks, and the style of blocks at rest is not called Text; the row of the table of structures says its steps run again each pass, so `look.js` asks it. Files: `src/steps/appfolders.ts`, `src/steps/flow.ts`, `src/data`, `src/records`, `src/workbench`, those e2e files.
- **1c. The bell and what a failure keeps (L).** Measured: the light bell costs about 6% of a core for each page while something animates and nothing on a still page, the heavy bell about 30%, one small picture on demand 16 ms and a kilobyte (`docs/review/2026-12-21-bell-and-onfailure-costs.md`). To build: the light bell, the heavy bell as a part of `timeline`, and the fix for a toast in a shadow root or a frame; the failure recording keeps the light bell's small pictures and Chrome's trace ring, the full-size screen only at `dense` or when a block asks; measure `onFailure` on passing tests, then make it the default of plain runs; measure the budget per step on a remote run; the refs left on a page's window (`src/watch/feed.e2e.ts`). Files: `src/steps/capture.ts`, `watching.ts`, `recording.ts`, `src/watch`, `src/driver-browser`, `src/settings/table.ts`.
- **1d. What an agent pays for a whole task, level 1 (M).** Five tasks on small pages, four ways of seeing (`docs/open-items.md`, Locked, to build). Files: a new script beside `scripts/agent-metrics.ts` and its pages.

### Wave 2

- **2a. The build labels everywhere (M).** Every comment of every file kind, test names, strings the program shows or writes, module pages and the guide; the label rule widened to all of them; the history comments, stale pages and "Composite rebuild" pointers under "Bugs". It touches lines everywhere, so it is the only build of its wave.
- **2b. Phase 7's design (M, a research chat).** The views of `docs/review/2026-12-18-build-roadmap.md` (phase 7) over a frame and its changes, their text forms for agents (the glance), what each deletes (`flip.json`, the viewer's own copy, picture mode's own naming, `session.lean`), held calls 77 and 78 fitted, business entities in the Entries view.
- **2c. Passes:** phases 1, 3a to 3e, 6a and 6c; and phases 2a to 2d and 8.
- **2d. Passes:** phases 4a to 4d, 5a to 5c, frame reads and timeline step 1; and phase 6b, steps 1 to 5.
- **2e. The lead's documents (the lead's own step).** The judgment calls that later builds overtook are deleted and repeats folded; `AGENTS.md`'s principle 19 says level, and a pointer to `ops` stands for its list of operations; review pages no step reads are deleted.

### Wave 3

- **3a. Colour roles for the word kinds (S to M).** `src/workbench/site/sentence.js` leaves `COLOURS_TO_MOVE`.
- **3b. Phase 7a (L).** Outline and Changes as components; the agent's glance as locked, `session.lean` folded in.
- **3c. Pass:** phase 0 again.

### Wave 4

- **4a. Phase 7b (L to XL).** Picture, Marks, Drawable copy, Playhead and Pick; the flip book, the viewer, the Page tab, picture mode and the Run view built from them; the flip book reads frames; `picture.js` leaves both lists of the page-words check.
- **4b. Phase 7c (M).** The Entries view, business entities in it.
- **4c. Coverage (L).** The templates and words no test uses.

### Wave 5

- **5a.** Level 1 of 1d again with the glance; its numbers become the baseline in `docs/regression/`, and a check fails when a task gets noticeably dearer.

### Then, one at a time

Each starts with a design page written from Dan's held calls by a research chat, then is built like any step, its calls listed for review.

- **6a. Values and value types:** held calls 26 to 48 and 88 to 90, and placeholders beyond values.
- **6b. Saving and flows:** held calls 13 to 18 and 84, get-and-save chaining, the ledger from steps (75), a wait for a shared value.
- **6c. Custom steps, users and profiles:** held calls 19, 87, 85 and 86.
- **6d. Settings by phrase and by reference, and PlayBlocks' own cost:** held calls 64, 65 and 74.

The attended Windows runs ("Waits on a Windows run") are Dan's; the tech debt waits outside this plan.
