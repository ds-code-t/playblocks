# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Being built: phase 0, then the rest of the roadmap (Dan, 2026-12-18 17:57 to 19:00)

Dan locked phase 0 of `docs/review/2026-12-18-build-roadmap.md` and, at 19:00, gave the go: build it as the build chat recommends, then the roadmap's other phases in the order the chat finds best, with every judgment call listed in `docs/open-items.md` for review. With that go:

- The four guards are built in full, each in the commit of the removal it guards.
- Held call 7 is locked for phase 0: the spell check goes whole, not only its word list.
- `AGENTS.md` and the board's README are corrected where phase 0 makes them untrue.
- Every removal gets a second pass by a chat that did not build it (held call 57): `docs/open-items.md` lists what that chat runs.
- The joined variant form and the describe reader (held calls 54 and 56) go in phase 3b, with the guard that only the grammar exports a reader; the pipe code and the build labels (55 and 83) go in phase 0.

The order after phase 0 is the roadmap's: 1, 3a and 3b, 2a, 4, 5, 6, 7, the rest of 2, 8, with the guards as placed there. The held list (`docs/review/2026-12-18-held-calls.md`) and its checks (`docs/review/2026-12-18-held-checks.md`) are fitted to each phase as it is built.

Phase 0, what is left:

- The table block writes its save place with the grammar's save words, in the grammar's order (`save "{{table}}" to the test as "users"`).
- The tag check works on the reading, not through the runner's verb, so `dismiss` gets its hint.
- The dead tables go: `SAVE_TARGETS`, `SYMBOLS`, `CHECK_STATES`, `OPS`, the refused words in `VERBS`; the claim menu reads the grammar's states; the spell check's own word list goes.
- The dead reference code goes: `splitPipes` and `parseFilter` in `src/template/parse.ts`, the pipe branch in `src/template/expr.ts`, and the pattern of `src/workbench/site/refs.js` that reads a pipe and spaces inside the braces.
- The guide's three refused fragments (`guide/writing.md`), the notes `was`, `why` and `ask` in `src/backbone/examples.ts`, and the marker `OLD_START` in `src/cli/agentguide.ts`.
- The outside reader: a document's labels listed once (`labelsOf`, `src/driver-browser/domsnap.ts`); a text area's typed value from the reply; the focused element by selector; the 30,000-node cut (`HUGE_NODES`) and the route to the reader in the page go; quiet diagnosis keeps the composite; every shot without the caret style; refs handed to the page only while an overlay is open; the explanation of `completeCopy` says what the code keeps.
- The 25 files named after a build are renamed for what they hold, or deleted when nothing they hold exists.
- The open bug `src/workbench/switchpill.e2e.ts`.
- Four guards, each in the commit of the removal it guards (Dan, 2026-12-18 18:20): the leftover check refuses build labels in file names and comments and reads the board's folder (with the 25 files); a check fails on an export nothing imports (with the dead tables and the pipe code); every example in a hand-written page is read by the grammar, fragments too, each as the piece it is (with the guide's fragments); a page script holds no literal list of the grammar's words (with the claim menu and the spell check).

## Next: build what Dan locked on 2026-12-17 afternoon

In `docs/open-items.md` under "Locked by Dan, 2026-12-17 afternoon review": `defineStep` goes (then the describe reader's fold, `docs/review/2026-12-17-one-master-audit.md`).

Removing `defineStep` (Dan, 2026-12-17 18:48 and 18:51): delete `defineStep` and every sentence made with it, with their uses in tests and examples, and list each here to revisit what it was for: the ledger's three (`record "text" in the ledger as "key"`, `ensure the ledger has "key" in the last "1h"` and its `has no` form; the ledger stays as a flow's option and the library's calls: why would a test's steps read it at all, apart from the dashboard?), the remote three (`reserve the desktop`; `wait until the value "key" is set`, with and without `within "2m"`), and the examples' own (`set the "Dark" theme` in `examples/consumer/blocks/theme.ts`, `greet "Ada"` in S28, the steps in S6). A project's one-off code stays a code line in its test, shown as a code block.

A variant is named in a step like any element type, by its own name (`the "Dark" Toggle`, Toggle a variant of Checkbox); it is accepted wherever its parent is and may only be stricter, and what it does differently lives underneath, in its definition (Dan, 2026-12-17 21:41). The joined form (`the "Country" searchable_Dropdown`) is deleted from the describe reader and everywhere else it is read or written. It cannot come back once the grammar is the only reader: the describe reader is folded into it, so the joined form is simply not something PlayBlocks reads (written, it fails as an unknown type name, as any typo does), with no separate pattern check. A variant's name is a type name like any other, its parent named only in its definition, so the hard error for one name with two meanings covers it.

## Next: the one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done and every copy left, each with its master, largest first: build them in that order, deleting each line when it is done.

## Next: what waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left is sorted in `docs/open-items.md` by what it waits on: Dan's decisions, the judgment calls to go over with him, the two research sessions below, or a Windows run; other browsers and other systems are tech debt.

Left for Dan: the gallery's look; placeholders beyond values (a longer talk); business entities in the Workbench; get-and-save chaining.
