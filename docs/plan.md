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

1. Runs `node scripts/board.mjs status` and takes the first step, in the order below, that is not done, that no chat on the board holds, and whose "Waits on" steps are all done (pushed and released). Steps the plan gives to the lead are skipped. When nothing is free, it says so in one line and stops.
2. Names itself after the step and the day in Pacific time (`build-1c-1221`, `pass-2c-1221`, `research-1e-1221`), starts on the board and claims the step before changing anything. A step another chat claimed first is left to it, and the next free one is taken.
3. Builds it as "How every step is built" says, keeping to the files the step names and to the other chats' claims; a pass or a design step changes only `docs/review`. It runs the tests the step touches (each e2e file alone, after `npm run build`), and before each push `npm run backbone`, `npx tsc --noEmit -p .`, `npm run check`, and its inbox: the lead may post it corrections there, which it follows.
4. Keeps the step's text on this page current in the same commits: what is built leaves it, what is left stays. A chat whose context grows long stops at the end of a part with everything pushed and releases the step, so the next chat continues it.
5. Releases, ends on the board, and finishes with a short reply: what is on main, the checks, and the judgment calls it listed.

## The steps

Each step says what it waits on. A step whose wait is over runs beside any other: two steps that may run at once name no file in common, or say where they meet and that the second to push keeps both sides. A "pass" is a second pass by a chat that did not build the work; a pass or a design page changes only `docs/review`. Done steps leave this page; what they left is in `docs/open-items.md`.

### Free now

- **2f. Two urgent bugs 2c found (M).** Waits on: nothing. A link or a label beside one that wraps onto a second line is taken as covered (`topAt` reads each line's text boxes, not the one box round both lines), with a test of wrapped links and labelled boxes; a secret the page repeats as it is typed leaves none of its beginnings in the run's log, record or watch. Files: `src/driver-browser/domsnap.ts`, `src/watch`, `src/records` (not `signals.ts` or `shots.ts`), the masking in `src/template`.
- **3c. Passes: phase 0 again, and step 2a.** Waits on: nothing.
- **3d. A failed run, as an agent reaches it (S to M).** Waits on: nothing. It keeps out of the reporter's writers, which 2f changes. `--as` on the command line names the caller only where no operation takes it, so `shots.get --as file` can be called; `records open` reads the run pointer `runs.summary` gives ("Bugs"); whether the picture a record keeps after a step shows what the step started (the bank's answer 300 ms after the click), now that the light bell keeps what appears. Files: `src/cli/main.ts`, `src/records` (not `entries.ts` or `evidence.ts`), `src/record-tools`.
- **3e. A step's own cost (M to L).** Waits on: 3d, which holds `src/steps/bell.ts` and `src/driver-browser/small.ts` for what the bell sees. A click on a page of 3,000 rows takes about 6 s where it took 0.9 s, and `src/steps/bigpage.e2e.ts` fails: the `Snapshot` built five times a click, the step's `pageFrame`, the bell's read of what appeared, garbage collection. A step on a remote run takes about 2.5 s and 230 KB through 30 ms each way, set by round trips: a page's reads and ref lookups run one at a time. Measure, cut, measure again. Files: `src/steps/capture.ts`, `src/steps/bell.ts`, `src/steps/pagefind.ts`, `src/snapshot/snapshot.ts`, `src/driver-browser` (not `domsnap.ts`).
- **3f. Passes: phases 1, 2a, 3b and 6a again, and step 2e.** Waits on: nothing.
- **3g. A double-quoted reference read through a value type (S).** Waits on: nothing. `ensure the "Total" Text money is "{{t}}"` fails, `"{{t}}" cannot be read as money`, and `save "{{d}}" date as "s1"` keeps the text `{{d}}` and passes: `withData` (`src/lexicon/data.ts`) hands the page adapter's `value` and `it` on but not `holdsReference`, so `plainValue` (`src/lexicon/evaluate.ts`) takes the text as written (found by the 6a design chat, "Bugs"). Hand it on, with an e2e line of a typed double-quoted reference in a check and in a save. Also (the 6a design, section 14): `error`, `warning`, `info` and `identifier` read what a field holds, so a check of a field's error passes on its value (`read` in `src/steps/lexrun.ts`); `ensure "{{done}}" is true`, `is false`, `is truthy` and `is falsy` are refused (`valueState` in `src/lexicon/evaluate.ts`). Files: `src/lexicon/data.ts`, `src/lexicon/evaluate.ts`, `src/steps/lexrun.ts`, one e2e file of `src/steps`.
- **6b design (M, a research chat).** Waits on: nothing. The design page of step 6b below: `docs/review/<date>-6b-design.md`, written from Dan's held calls (`docs/review/2026-12-18-held-calls.md`) and the open items the step names, as phase 7's design page is (what is built, part by part, with files and tests; what goes, with its guard; its calls for Dan's review); it hands the lead the plan text and the calls.
- **6d design (M, a research chat).** Waits on: nothing. The design page of step 6d below: `docs/review/<date>-6d-design.md`, written from Dan's held calls (`docs/review/2026-12-18-held-calls.md`) and the open items the step names, as phase 7's design page is (what is built, part by part, with files and tests; what goes, with its guard; its calls for Dan's review); it hands the lead the plan text and the calls.

### After 2f

- **3b. Phase 7a: Outline, Changes and the glance (L).** Waits on: 2f. As `docs/review/2026-12-21-phase-7-design.md` says (section 8): the Outline's one slice, which `snap`, `snapshot.outline` (it also reads the snapshot pointer `runs.window` gives, "Bugs") and the Page tab cut through; Changes against the baseline; a clickable element with no name; the setting `glance`, the operation `glance` and the step reply; lean sessions, the receipt line and `--diff` go. Files: `src/snapshot/outline.ts`, `src/snapshot/diff.ts`, `src/snapshot/ops.ts`, `src/driver-browser/domsnap.ts`, `src/agent` (`ops.ts`, `drivestep.ts`, `attention.ts`, `sessions.ts`), `src/settings/table.ts`, `src/mcp/server.ts`, `src/cli/toolsguide.ts`, `guide/README.md`, `guide/tools.md`, `scripts/agent-tasks.ts`.
- **4c. Coverage (L).** Waits on: 2f. It adds tests; a test that meets a bug listed under "Bugs" names the step that fixes it and is written to pass once that step is done. The templates and words no test uses.
- **6a.1 One way to read a value (L).** Waits on: 2f, 3a. As `docs/review/2026-12-21-6a-design.md` says (sections 3, 4 and 12): the value types' tree and parts, one conversion path that names the level that refuses, one comparison, examples both ways; the second readers of a number, a date and a duration go.

### After 3b

- **4a. Phase 7b: Playhead, Picture, Marks, Drawable copy, Pick and the flip book (L to XL).** Waits on: 3b. As `docs/review/2026-12-21-phase-7-design.md` says (section 8): the moments of a run from its log, `flip.json` gone; the naming engine and Pick; the module `views`; the flip book in the Workbench and the dashboard, picture mode and the Run view folded into it, `picture.js` off both lists of the page-words check; the viewer as the flip book at a moment. Files: as the design's section 8 lists them (`records`, `steps`, `snapshot`, `settings`, the Workbench, the dashboard, `src/record-tools/logtools.ts`, `scripts/check-page-words.ts`, `src/modules.json`, the guide, the new module `views`).
- **5a. What an agent pays for a whole task, with the glance.** Waits on: 3b. `scripts/agent-tasks.ts` gets the glance as a fourth way of seeing; its numbers become the baseline in `docs/regression/`, and a check fails when a task gets noticeably dearer (`docs/open-items.md`, Locked, to build). Files: `scripts/agent-tasks.ts`, its test and its pages, `docs/regression/`.
- **5b. The rest of what 2c found (M to L).** Waits on: 3b, 3e. Of `src/steps/run.ts` it touches only `actsInApp`, where 4a does not go. Live sessions (a reference typed as written, `go back` from the back-forward cache), a partly ticked box, `options are "Red" and "Blue"`, `actsInApp` asked of the doers, the screen missing when `dense` is set in a test's body, `shift-click` on canvas text, the desktop refs' guard, the small points ("Bugs"). Files: `src/steps/ondriver.ts`, `src/steps/run.ts` (`actsInApp`), `src/steps/canvasfind.ts`, `src/steps/recording.ts`, `src/element-types/states.ts`, `src/agent` (`sessions.ts`, `drivestep.ts`, `state.ts`), `src/driver-windows/refs.test.ts`.

### Later

- **4b. Phase 7c: Entries and business entities (M).** Waits on: 4a. As `docs/review/2026-12-21-phase-7-design.md` says: the Entries view filtered to entities in the flip book and on the dashboard's run page, the Entities page made from it, the entity questions in one file. It builds on 4a's Entries component. Files: `src/dashboard/entities.ts`, `src/dashboard/site/entities.js`, `src/dashboard/site/app.js`, the Entries component in `views`.
- **5c. Passes: phase 4b, 5c's desktop refs and phase 6b again.** Waits on: 5b.

### Then, one at a time

Each is built from its design page (above), like any step, its calls listed for review.

- **6a.2 Members (L).** Waits on: 6a.1, 5b. As `docs/review/2026-12-21-6a-design.md` says (sections 5 and 7): the possessive, `its` and `whose`, one reader of what a thing holds, the orders of a value and a label.
- **6a.3 Values kept (L).** Waits on: 6a.2, 4a. Section 6: a saved value keeps its type and its original, in expressions, across workers and in the record; a kept element points to its frame.
- **6a.4 Building and finding values (M).** Waits on: 6a.3. Section 7: `plus` and `minus`, a place in front of a value type, `replace`.
- **6a.5 Slots (M to L).** Waits on: 6a.2. Sections 8 and 9: a slot's kinds and when each is filled, and what a definition gives back.
- **6a passes: 6a.1 to 6a.5.** Waits on: each of them.
- **6b. Saving and flows.** Waits on: 6a.3, 6a.5, 6b design. Held calls 13 to 18 and 84, get-and-save chaining, the ledger from steps (75), a wait for a shared value.
- **6c-1. Profiles: one definition, one file (XL, in four parts).** Waits on: 6b. As `docs/review/2026-12-21-6c-design.md` says (sections 2, 6 and 7): `define(kind, name, parts)` read without running, one loader, every store of definitions but the profile's settings block gone, one editor and one set of operations. Files: as its section 7 lists them.
- **6c-2. Users (M).** Waits on: 6c-1. The same page, section 3: the kind `user`, `$USER`, the setting `user`; `actors.yaml`, `defineActor` and `actingAs` go. It runs beside 6c-3; they meet in `src/steps/kinds.ts`, the examples of `src/backbone/definitions.ts` and `src/workbench/site/blocks.js`, and the second to push keeps both sides.
- **6c-3. Custom steps (L).** Waits on: 6c-1. The same page, section 4: the grammar of `'( … )'`, the kind, the doer, a bare reference as the subject of a check, the Workbench.
- **6c passes: 6c-1, 6c-2 and 6c-3.** Waits on: each of them.
- **6d. Settings by phrase and by reference, and PlayBlocks' own cost.** Waits on: 6a.2, 6a.5, 6c-1, 6c-2, 6c-3, 6d design. Held calls 64, 65 and 74.

The attended Windows runs ("Waits on a Windows run") are Dan's; the tech debt waits outside this plan.
