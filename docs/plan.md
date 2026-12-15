# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. This is the next body of work, in order. What is open beyond it is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the Definitions explorer (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Phase 5. The Workbench around it

- Every workspace has one root block that says what it is (a test, an element type, a profile's collection), always there, never deletable.
- Loose blocks are kept in the file, in git, inside `parked(...)`: never run, never shown as a test, drawn greyed in the Workbench.

## Phase 7. The leftover check

In `npm run check`, so nothing old or undefined survives:

- no file points to a file that does not exist;
- the hand-written docs (AGENTS.md, README.md, `docs/*.md`, `guide/`, module READMEs) hold no history words ("legacy", "older form", "retired", "formerly", "no longer", "migrated");
- every step sentence in `examples/` and `guide/` is read by the grammar in force for it.
