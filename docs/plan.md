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
| A, the grammar | none left: phases 1 and 3 are built. What is left in its files waits on phase 6 (the writer, 6c, and the lists the runner keys by its own verb names, 6a) or is a bug listed in `docs/open-items.md` (the sentence script's colours, which wait on colour roles for the word kinds; `parse` reading with the folder's grammar; the binder taking the unknown word out of the reader's message) | `src/backbone`, `src/lexicon`, `src/element-types`, the binder, writer, tags and hints in `src/steps`, the sentence scripts of the Workbench |
| B, the capture | none left: phases 4 and 5 are built. Its judgment calls and the second pass are in `docs/open-items.md` | `src/driver-browser`, `src/snapshot`, `src/watch`, the capture files in `src/steps`, the flip book and the viewer |
| C, the tables | none left: phases 2 and 8 are built; the gallery's look and whether its examples run on a page of their own wait on Dan | the settings (`src/settings`), the spec reader and the table of structures (`src/workbench/structures.ts`), the definitions operations, the Workbench's tables and its gallery, the guide |

Lane B's level (4c) is born as one row of the settings table (`src/settings/table.ts`; the module's README says what a row holds and what reads it): the row is the only place the setting is stated.

Phase 6, the one runner, is built from its design, `docs/review/2026-12-19-one-runner-design.md` (what a verb's definition holds, the surface and its two adapters, the order of 6a to 6c and what each deletes); Dan reads the page when he is back and may redirect. Its judgment calls are in `docs/open-items.md`. 6a is built: the plan names every action by the grammar's own word (`word`), and `src/steps/words.test.ts` refuses any other name; a comparison names its comparing word and its adverb by their keys, and what each does is the lexicon's (`compareStated`, `textMatches`, `namePattern`); what the runner asked of its own lists and patterns it asks of the reading or of the words' tags (`operates`, `runs`). The writers' patterns are left for 6c. 6b, step 1 is built: a driver acts on gestures (mechanics only, `Gesture` in `src/driver`), a browser takes every gesture in one function (`giveGesture`), and the surface (`src/steps/surface.ts`) has its two adapters, the page (`pageadapter.ts`) and the driver (`driveradapter.ts`), through which both runners give input and reach a browser's controls. 6b, step 2 is built for every family that does not read the app: the doers are a table keyed by the word (`src/steps/doers.ts`), each given a kit (the surface, how a value is read and kept, what only a test reaches), and their copies in both runners are deleted: the pointer and the keys (`src/steps/input.ts`), a browser's controls (`src/steps/page.ts`), `set` (`src/steps/fields.ts`), the values (`src/steps/values.ts`: `save`, `insert`, `get`, the log words, `return`, `forget`, `track`) and running and ending (`src/steps/flow.ts`: `run`, `call`, the end words). A doer that reaches for the page where none is open is refused by the kit, so the runner keeps no list of the words that need no page beyond those its core still runs itself (`open`, `switch to`, a wait, a value check); a verb way's lines are all step sentences (`run "<key>"` runs a flow or step by key). 6b, step 3 is built: one loop runs a plan for both adapters (`src/steps/loop.ts`, `runPlan`: conditions with their one rule `holds`, groups, the failure slot, `or`, a context over each of a set, `repeat`, `return`, `->`, a phrase repeated), and each runner is a side of it: the page's (`PAGE_SIDE` in `run.ts`, for `pb()` and `runSentence`) and the driver's (`runOnDriver`; a desktop app's phrase in a test is `phraseOnDriver`). 6b, step 4 is built for the doers: the checks (`src/steps/checks.ts`, `ensure` and `verify`) and the outcome verbs (`src/steps/outcomeverbs.ts`) are one doer each for both adapters, reading what a person sees of an element through the surface (`Seen`); a page's reads coming from the frame is left, as `docs/open-items.md` says (Locked, to build). 6b, step 5 is built: a bare reference's need is asked when it resolves, in one place for both adapters (`doerOf` asks the word's `needs` of the element `it` turns out to be). 6c, step 1 is built: the plan keeps the reading it came from (`reading`, beside the line), and each action the piece of it it was bound from (`reading` on the action); the raw phrases and joiners and the plan's own phrase rows are gone (`parse --phrases` cuts the line by its reading, as the blocks do). Next: 6c, steps 2 and 3, the one writer. Phase 7 (views as components), which follows phase 5, can start too and may run beside phase 6.

What phase 0 found and left for the lanes is in `docs/open-items.md` under "Bugs" and "Locked, to build".

## The one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done and every copy left, each with its master. The one copy left, the writer, is phase 6c; the chat that builds it deletes its line there.

## What waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left is sorted in `docs/open-items.md` by what it waits on: Dan's decisions, the judgment calls to go over with him, the two research sessions below, or a Windows run; other browsers and other systems are tech debt.

Left for Dan: the gallery's look; placeholders beyond values (a longer talk); business entities in the Workbench; get-and-save chaining.
