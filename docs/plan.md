# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: definitions as blocks (locked by Dan, 2026-12-16 23:52: "implement it fully, make the judgement calls")

From `docs/review/2026-12-16-definitions-research.md`. The answers to its six questions are Claude's judgment calls, listed for Dan's review:

1. **One ownership rule: the whole owns the word.** A state, a comparison word and a verb belong to the thing they describe or act on (its matched variant, its type, the profile, PlayBlocks). A word that relates two things belongs to the whole: `in` and `of` to the thing on their right (it holds the other), the place and order words (`near`, `above`, `below`, `left of`, `right of`, `before`, `after`) to the thing on their left (the one being placed). A type's `relations` part says how a relation reads for it: `in` may also take what it opens (`aria-controls`, `aria-owns`: a portal menu is in its Combobox), `near` a distance in pixels.
2. **The query language stays its own small language**, read by its own parser; its parts are blocks (all of the AND, OR, NOT, inside and every operand kind: a description, role, text, CSS, XPath 1 and 3, colours, pictures, severity, the type's words, a named selector, a built-in meaning), drawn in the definition editor and the query builder alike.
3. **Value types' and comparison words' behaviour stays code.** The definition editor draws what a file holds (pattern, check, variant of, about, examples) as blocks and lists the parts written in code, read only, with where they are written.
4. **Typed sides: a type says which states and verbs it takes** (`accepts: { states, verbs }`; unset takes every one). A step pairing a type with one it does not take gets a hint in the Workbench ("the Textbox does not take checked") and the menus grey it with that reason; runs are not changed. What a definition gives back stays fixed by its kind (every phrase gives back a value that fits it).
5. **A verb done a type's way may be several lines**, run in order as one step; each line is read by the grammar when it is saved, and a line it cannot read is refused. A way that needs nested lines is a flow (`run <key>`).
6. **Saving never drops a part.** The editor reads a type's whole stored definition and writes it back whole; what it does not draw is kept as it is.

What is built:

- `categories.show` gives the type's stored definition as it is; `categories.set --definition` writes a whole definition (checked: every type still resolves, every verb line reads).
- The element type editor: one block per part of a type or a variant, each added from a right-click menu that offers only the parts not there yet (repeatable ones always: aliases, states, comparison words, verbs, parts of `of`, relations, variants), removed with Delete; queries as query blocks; a part left untouched is saved byte for byte.
- The value type editor: the same, for a value type's file parts, with its code parts listed.
- The library: the `relations` and `accepts` parts, verb ways of several lines, and the save checks.
