# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. This is the next body of work, in order. What is open beyond it is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card, the Definitions tree and a logical explorer. There is never a second copy. Only things outside the program (the principles) are written by hand.

Today the grammar's words and templates already live in one place (`src/backbone/definitions.ts`, a project's and each profile's `grammar.json`), and `npx playblocks grammar.words` lists every word defined anywhere. The rest of the program's definitions do not yet: element types, value types, settings, signals, triggers, services and secret fields each live in their own module with their own lists, and the `lexicon` module still reads queries with a parser of its own beside the backbone.

## Phase 1. One registry of definitions

- Every kind of definition becomes an entry in one registry, the shape the backbone already uses: a key, a kind, a short explanation (`about`), an example, and where it is defined (PlayBlocks, the project, a profile, with the file). Kinds: words and templates (as today), element types, value types, states, settings, signals, triggers, services, secret fields, operations.
- Profiles hold the entries, nested; the registry answers "everything in force here" and "everything defined anywhere" (today's `grammar.words` grows into this).
- The `lexicon` module's own word lists and query parser fold into the backbone, so one reader reads everything. Its value types, comparison words and evaluator become registry entries and behaviours looked up by key.
- A check in `npm run check` fails when a shipped entry has no explanation or no example.

Design:

- An entry is `{ key, kind, about, example, where: [{ from, file }] }`; `from` is `PlayBlocks`, `project` or `profile <name>`. The kinds, each with its own explanation, are listed once in `src/registry/definitions.ts`: every word kind of the grammar (`type` is shown as element type, `valuetype` as value type, `state` as state), `word kind`, `template`, `setting`, `signal`, `trigger`, `service`, `secret field`, `operation`.
- Each kind's entries are read from where that kind is defined, never copied: words, templates and word kinds from the backbone merged with the project's and each profile's `grammar.json`; element types from the catalog, the built-in profiles and the project's selector files; value types from their definitions; settings from the settings table; signals, triggers and secret fields from the shipped tables and the project's master settings; services from the shipped block and `pb_settings/blocks/`; operations from the operation registry.
- `grammar.words` stays the command and grows: every entry, filtered by `--kind`, `--from` and `--find`, and `--here [profile]` for what is in force there, each key with its innermost definition.
- The explanation sits on the definition itself: a word's `about` and `example` (a word's note folds into `about`); a template's and a word kind's `about`; an element type's and a value type's `about` and example; the settings table holds `about` and `example`; signals, the built-in trigger, the secret-field definitions and the shipped service add an example. An operation's `about` is its summary and its example is its call shape from its parameters unless it gives its own.
- The lexicon keeps meaning only: value type behaviours, the meanings of comparison words and quantifiers keyed by the word's key, the evaluator over reading trees, word forms, and the tree's writer. Its word list and every text reader go (the query and check reader, the normalisers, the loop and wait readers, the text checks for `it`). The runner takes trees from the binder, never text; text handed in by code (`repeat({ forEvery })`) is read by the backbone. A value type's word is its one name (`float`, `integer` and `loose-address` become words).
- Two tests in `npm run check`: every shipped entry has its `about` and `example`; every behaviour key (a meaning, a value type) is a word of the registry.

## Phase 2. Generated from the registry

- `docs/reference/`: one generated page per kind (grammar, element types, value types, settings, operations), never edited by hand.
- Block hover information and the Inspector's text come from the entry's explanation.
- `grammar.card` and `grammar.suggest` read the registry.
- A logical explorer in the Workbench, built from the registry: the profile hierarchy, then the kinds, then each entry, whatever file it lives in. Each entry shows its real file path with a jump to it; adding a word, a template or any definition there writes it to the right file. The Files view stays beside it. The Definitions tree becomes this explorer (profile > group > entry, opened in Blockly with the same click rule as everywhere else).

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
- every step sentence in `examples/` and `guide/` is read by the grammar in force for it;
- every shipped definition has its explanation (phase 1).
