# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done and every copy left, each with its master, largest first: build them in that order, deleting each line when it is done.

## Next: what waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left waits on Dan's answers (under "To decide with Dan" in `docs/open-items.md`) or on a Windows or Mac run (under "To run by hand").

Left for Dan, no clear answer: the tier on every step (the capture's world and `intrusiveness`); the describe reader's last gaps (the quote kinds first); what a type changes about `above`, `below`, `left of`, `right of`, `before`, `after`; `where`; whether quote kinds go; deleting `defineStep`; the gallery's look; the action colour palette; CC BY 4.0; the dashboard's database dependency; SignPath and release builds; real cases for data expressions and new call adapters; overlays on desktop apps; dashboard versions and links.
