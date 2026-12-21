# The plan: the program is the design

The goal below stands for all work. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field, reserved value, template function, source, kind of hint, kind of query operand, error code, attention rule, operation and the Workbench's blocks, styles and commands, with where each is defined, and `--here` what is in force for a profile. A kind of definition is made in one way (`defineKind`), where its definitions live: the editor's form, `defs.add`, the registry and the reference pages read only that. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the roadmap in three lanes, then the one runner (Dan, 2026-12-18 19:00 to 20:12)

Phase 0 of `docs/review/2026-12-18-build-roadmap.md` is built. Dan's go covers the rest of that roadmap: each lane below is built by a build chat of its own, the three at the same time, and they meet at the one runner. No chat stops to check in: where a call is Dan's, the chat takes his held answer (`docs/review/2026-12-18-held-calls.md`; the last section of that page says which roadmap call each answers), else the call the roadmap recommends, and lists it in `docs/open-items.md` for review.

Only the roadmap's phases are built. What the held list adds beyond them (the value types' tree and members, saving and flows, custom steps, users and profiles as definitions, the roots: held calls 13 to 20, 26 to 51 and 84 to 90) stays held until Dan locks it. A phase is fitted to the held list where the two touch, as phase 0 was, and never further.

Every lane works the same way:

- One pattern per step: add the missing fact to the master, switch every reader to it, delete the copies in the same commits. A removal that leaves something working "for now" is not done.
- Each removal carries its guard in the same commit: the roadmap's table "Where the guards go" says which. A guard is structure where that is cheap (a type, a module boundary, one way to register) and a check where structure would box people in; it never names an old form.
- Each removal is added to the list "Second pass" in `docs/open-items.md`, for a chat that did not build it to prove by running the program.
- A lane keeps to its own files until the junction; anything it needs in another lane's files is asked for on the board.
- When a chat's context grows long it stops at the end of a step, with everything pushed and this page current, and hands Dan a prompt for the chat that continues.

| Lane | Phases, in order | Files it owns |
| --- | --- | --- |
| A, the grammar | none left: phases 1 and 3 are built. What is left in its files is a bug listed in `docs/open-items.md` (the sentence script's colours, which wait on colour roles for the word kinds; `parse` reading with the folder's grammar; the binder taking the unknown word out of the reader's message) | `src/backbone`, `src/lexicon`, `src/element-types`, the binder, tags and hints in `src/steps`, the sentence scripts of the Workbench |
| B, the capture | none left: phases 4 and 5 are built. Its judgment calls and the second pass are in `docs/open-items.md` | `src/driver-browser`, `src/snapshot`, `src/watch`, the capture files in `src/steps`, the flip book and the viewer |
| C, the tables | none left: phases 2 and 8 are built; the gallery's look and whether its examples run on a page of their own wait on Dan | the settings (`src/settings`), the spec reader and the table of structures (`src/workbench/structures.ts`), the definitions operations, the Workbench's tables and its gallery, the guide |

Lane B's level (4c) is born as one row of the settings table (`src/settings/table.ts`; the module's README says what a row holds and what reads it): the row is the only place the setting is stated.

Phase 6, the one runner, is built from its design, `docs/review/2026-12-19-one-runner-design.md` (what a verb's definition holds, the surface and its two adapters, the order of 6a to 6c and what each deletes); Dan reads the page when he is back and may redirect. 6a, 6b and 6c are built: the plan names every action by the grammar's own word and keeps the reading it came from; one loop runs a plan for both adapters, each word done by its doer on the surface, and both find in the frame by one finder; and one writer, the backbone's, writes a reading back from its templates (`src/backbone/write.ts`), so an unedited reading gives its line exactly and an edit in the Workbench is an edit of the reading. Their judgment calls are in `docs/open-items.md`, and what a second chat proves of each is its "Second pass". Phase 7 (views as components), which follows phase 5, can start too and may run beside phase 6.

## Next: frame reads and the run timeline (Dan, 2026-12-20 13:37)

One build chat, the steps in order, each to completion with its tests. The run timeline's rules are under "Locked, to build" in `docs/open-items.md`, the research and the measurements in `docs/review/2026-12-19-run-timeline-research.md`. Once a page's checks read the frame, the frame is something a test depends on, not only a record: a step that needs a read gets it at every density, the same on every machine.

Built: what a check's read costs, measured (`docs/review/2026-12-19-run-timeline-research.md`, section 10: the read and its changes stay on the initiator, and the read sends its DevTools questions together; a run Dan attends on a real VDI confirms it, `docs/open-items.md`); and the rest of phase 6b, step 4: a page's checks and its finding read the frame, by one reader and one finder for both adapters (`src/steps/seen.ts`, `src/steps/finder.ts`), with input through Playwright on the element found, and the steps' default level is `isolated`; and a still page's read kept while the stamp holds (`src/steps/capture.ts`: the step's read keeps the feed's observer counting, so the stamp is exact, and a read is kept for at most 3 seconds while it holds). Left:

1. **The run timeline**, as locked (`docs/open-items.md`, Locked, to build). Built: the one setting `timeline` (`light`, `onFailure`, `dense`) with its parts, read only through `timelineOf`; a setting's pin (`pin`), so a launch block holds a whole run; Workbench runs `dense` with a switch in the Run menu; every record states its density, and the dashboard and `runs.diff` flag runs of different densities; agents set it for a session (`session.start --profile`, `session.profile`) and for one call (`--profile` on `step`, `act`, `batch`); a request linked to its element by address at every density, and to who started it by its async stack at `dense`. Its judgment calls and second pass are in `docs/open-items.md`. Left, in this order: the light bell's cost measured on the research's four spinner pages, then the light bell, the heavy bell as a part of its own, and the first capture bug; the cost of `onFailure` on passing tests measured, then plain runs `onFailure` by default; a Workbench run of several tests `light`; the budget per step on a remote run, to measure; the flip book reading frames comes with phase 7's views.
2. **What an agent pays for a whole task, before the glance** (`docs/open-items.md`, Locked, to build): level 1 of the measurement on today's replies, so the glance has a number to beat.
3. **The agent's glance**, as locked, with `session.lean` folded into it; it is the Outline and Changes of phase 7 as agents get them in text (`docs/review/2026-12-18-build-roadmap.md`, phase 7), so it is built as those views when phase 7 has them; then level 1 again, and its numbers become the baseline its check guards.

What phase 0 found and left for the lanes is in `docs/open-items.md` under "Bugs" and "Locked, to build".

## The one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done; no copy it found is left.

## What waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left is sorted in `docs/open-items.md` by what it waits on: Dan's decisions, the judgment calls to go over with him, the two research sessions below, or a Windows run; other browsers and other systems are tech debt.

Left for Dan: the gallery's look; placeholders beyond values (a longer talk); business entities in the Workbench; get-and-save chaining.
