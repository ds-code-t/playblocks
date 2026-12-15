# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. This is the next body of work, in order. What is open beyond it is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card, the Definitions tree and a logical explorer. There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Phase 2. The logical explorer

The reference pages (`docs/reference/`, one per kind, written by `npm run backbone` and checked in `npm run check`), the block hover and Block info (each word of a step explained by `grammar.explain`), `grammar.card` and `grammar.suggest` already read the registry. Left:

- A logical explorer in the Workbench, built from the registry: the profile hierarchy, then the kinds, then each entry, whatever file it lives in. Each entry shows its real file path with a jump to it; adding a word, a template or any definition there writes it to the right file. The Files view stays beside it. The Definitions tree becomes this explorer (profile > group > entry, opened in Blockly with the same click rule as everywhere else).

Design: `defs.tree` reads `grammar.words --here` for each profile of the hierarchy (PlayBlocks, the project, each profile folder nested) and groups the entries by kind; an entry row carries its `where` (from and file) and the mark it has today (locked, inherited, own, overrides). Adding goes through one operation that routes by kind to the operation that owns the file (`profile.grammar` for words and templates, `categories.set` for element types, `valuetypes.save` for value types, the settings block for settings, signals and triggers).

## Phase 3. Settings and profiles are one thing

- A block's own settings are an unnamed profile on that block; named profiles are switched on and reused. The master block is the root profile.
- Run-wide settings (publishing, keeping runs, the dashboard, machines) are allowed only on the root profile and the launch block beneath it, so they are fixed for everything below.
- PlayBlocks' hard-coded defaults, Playwright's included, live in a locked PlayBlocks defaults block above the master: collapsed, view only, copy to change. A project changes one by setting the same block in its root profile.
- Simple settings are one-field blocks (a toggle, a number, a drop-down); triggers and hooks are blocks that hold steps.
- What a signal is, which fields are secret and what a service is are defined in profiles. Switching a signal off for a block, and whether hiding secrets is on, stay settings.
- An unnamed profile that changes words is covered by the grammar's proof like any profile.
- No old form stays: `settings({...})` in a test and `pb_settings/master.ts` are replaced by the new form, not kept beside it.

## Phase 4. `given` and `whenever`

- `given` lines stack above a step, fuse to each other and to the next sibling step: definitions for that one step. They replace `:>` and `<:` entirely.
- `whenever` lines stack and fuse into one block, one trigger per header row, and wrap the steps nested once beneath; the triggers are watched only while those steps run. In a profile, a `whenever` block stands alone and reaches wherever the profile is in force. Collapsed, it is one line ("3 triggers").
- Each `whenever` row picks its condition from a drop-down (a step starts, a phrase ends, the page loads, the page is blocked, every N seconds, a signal …) and shows only the fields that condition needs. Hooks are `whenever` conditions; options (once, gap, delay) are fields on the block.
- Triggers move out of settings. Timing: events are noticed at once and acted on at the next safe point; "every" is a timer; watchdogs (step time, test time) run alongside; "page blocked" acts at once.

## Phase 5. The Workbench around it

- Every workspace has one root block that says what it is (a test, an element type, a profile's collection), always there, never deletable.
- Loose blocks are kept in the file, in git, inside `parked(...)`: never run, never shown as a test, drawn greyed in the Workbench.

## Phase 6. Small items

- A recording's stop collects the events that arrive late, flushing the page before it returns.
- `state.digest` in human mode holds only what a person can see.

## Phase 7. The leftover check

In `npm run check`, so nothing old or undefined survives:

- no file points to a file that does not exist;
- the hand-written docs (AGENTS.md, README.md, `docs/*.md`, `guide/`, module READMEs) hold no history words ("legacy", "older form", "retired", "formerly", "no longer", "migrated");
- every step sentence in `examples/` and `guide/` is read by the grammar in force for it.
