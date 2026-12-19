# The plan: the program is the design

The goal below stands for all work. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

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
| A, the grammar | 1, 3a, 3b, 3c, 3d, 3e | `src/backbone`, `src/lexicon`, `src/describe`, the binder, writer, tags and hints in `src/steps`, the sentence scripts of the Workbench |
| B, the capture | 4a, 4b, 4c, 4d, 5a, 5b, 5c | `src/driver-browser`, `src/snapshot`, `src/watch`, the capture files in `src/steps`, the flip book and the viewer |
| C, the tables | 2b, 2c, 2d, then 8 | the settings (`src/settings`), the spec reader, the definitions operations, the Workbench's tables, the guide |

Lane B's level (4c) is born as one row of the settings table (`src/settings/table.ts`; the module's README says what a row holds and what reads it): the row is the only place the setting is stated.

Lane A's 3b is the clean-up Dan stressed (held calls 54 and 56): the joined variant form and the describe module's reader are deleted everywhere in one step, nothing kept, with the guard that only the grammar module may export a reader of a sentence or a thing, and the test that every way in (a step, `find`, a query, the dashboard's search, the menus) gives one reading. `docs/review/2026-12-18-held-checks.md` lists the ten files that read or write the joined form and the 16 forms only the describe reader takes: each becomes grammar or goes.

After the lanes: phase 6, the one runner, by a chat of its own once lane A has finished 3b and lane B has finished 5. It starts by writing the design as a page in `docs/review` (what a verb's definition holds, the adapters' surface, the order of 6a to 6c, what each step deletes), posts it on the board, and builds it; Dan reads the page when he is back and may redirect. Phase 7 (views as components) follows phase 5 and may run beside phase 6.

What phase 0 found and left for the lanes is in `docs/open-items.md` under "Bugs" and "Locked, to build".

## Phase 3a and 3b in detail: what Dan locked on 2026-12-17 afternoon

In `docs/open-items.md` under "Locked by Dan, 2026-12-17 afternoon review": `defineStep` goes (then the describe reader's fold, `docs/review/2026-12-17-one-master-audit.md`).

Removing `defineStep` (Dan, 2026-12-17 18:48 and 18:51): delete `defineStep` and every sentence made with it, with their uses in tests and examples, and list each here to revisit what it was for: the ledger's three (`record "text" in the ledger as "key"`, `ensure the ledger has "key" in the last "1h"` and its `has no` form; the ledger stays as a flow's option and the library's calls: why would a test's steps read it at all, apart from the dashboard?), the remote three (`reserve the desktop`; `wait until the value "key" is set`, with and without `within "2m"`), and the examples' own (`set the "Dark" theme` in `examples/consumer/blocks/theme.ts`, `greet "Ada"` in S28, the steps in S6). A project's one-off code stays a code line in its test, shown as a code block.

A variant is named in a step like any element type, by its own name (`the "Dark" Toggle`, Toggle a variant of Checkbox); it is accepted wherever its parent is and may only be stricter, and what it does differently lives underneath, in its definition (Dan, 2026-12-17 21:41). The joined form (`the "Country" searchable_Dropdown`) is deleted from the describe reader and everywhere else it is read or written. It cannot come back once the grammar is the only reader: the describe reader is folded into it, so the joined form is simply not something PlayBlocks reads (written, it fails as an unknown type name, as any typo does), with no separate pattern check. A variant's name is a type name like any other, its parent named only in its definition, so the hard error for one name with two meanings covers it.

## The one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done and every copy left, each with its master. The roadmap places each of them in a phase (3b, 3c, 3e, 6c); the lane that builds it deletes its line there.

## What waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left is sorted in `docs/open-items.md` by what it waits on: Dan's decisions, the judgment calls to go over with him, the two research sessions below, or a Windows run; other browsers and other systems are tech debt.

Left for Dan: the gallery's look; placeholders beyond values (a longer talk); business entities in the Workbench; get-and-save chaining.
