# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the open gaps, built (Dan, 2026-12-17 02:52: "Can you fully implement it now?")

From `docs/review/2026-12-17-open-gaps-research.md`, in its order. Claude's judgment calls on the questions it marked for Dan, where there is a clear answer:

- A value type variant written differently from its parent says how its match reads as the parent's writing: `readsAs: "$2 $1"` (the pattern's groups, as a replacement). With no generator of its own, a value type makes one up from its examples.
- `letters only` is the adverb `alphanumerically` (it stands where `loosely` stands: `ensure the Code alphanumerically contains "AB12"`).
- A Row may be named by its first cell: the route `first cell`, chosen per type (the Row keeps `row label`).
- `remember` is deleted (S48 uses `defineValue`); a project's own steps stay with `defineStep` until Dan says (an exported function many examples use).

Left for Dan, no clear answer: what a type changes about `above`, `below`, `left of`, `right of`, `before`, `after`; `where`; whether quote kinds go; the gallery's look; the action colour palette; CC BY 4.0; the dashboard's database dependency; SignPath and release builds; real cases for data expressions and new call adapters; overlays on desktop apps; dashboard versions and links.

What is built, in this order:

1. Value types: tolerance, about, precision, unit and units in a file and as blocks; `readsAs`; making one up from examples. The six kept parts of an element type as blocks.
2. A verb done a type's way gives back the verb's result; every verb says what it gives back.
3. Hints: unused names; dead code, shaded.
4. The colour swatch on a value; the tags' "shown in menus" switch; the Trust button; the headless mark; × on a query part; the `data48` test deleted.
5. The log block's `when done:` and `when it fails:` holding steps.
6. One table of query operands.
7. The reference picker on a value block (and `valuestyles` back).
8. Adverbs and options from a phrase's menu, `alphanumerically` among them.
9. The lock block. "Define … in …" for an unknown word. Greying the profile's tree for a selected block; lighting slots while dragging. The allow-list as a checklist.
10. The rest of the editor items, then the agents' window items, then the large ones (the describe reader into the backbone, tiers, Split with two canvases, human mode on the canvas).
