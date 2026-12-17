# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the open gaps, the two large ones left (Dan, 2026-12-17 02:52: "Can you fully implement it now?")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. Left, in this order:

1. Split with two canvases: each half its own tabs and its own canvas. The canvas needs an owner per half first (about thirty modules reach it as one workspace, `pbWorkspace`).
2. The describe module's reader folded into the backbone: agents' `find`, the selection queries and the description inside a query read by the one grammar, with the description tests as the guard.

Waiting on something outside the repo: tiers on every step (the page-access levels), and `wb.snap`'s size and time budget (a measured Windows run).

Left for Dan, no clear answer: what a type changes about `above`, `below`, `left of`, `right of`, `before`, `after`; `where`; whether quote kinds go; deleting `defineStep`; the gallery's look; the action colour palette; CC BY 4.0; the dashboard's database dependency; SignPath and release builds; real cases for data expressions and new call adapters; overlays on desktop apps; dashboard versions and links.
