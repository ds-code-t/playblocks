# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: build what Dan locked on 2026-12-17 afternoon

In `docs/open-items.md` under "Locked by Dan, 2026-12-17 afternoon review": `defineStep` goes (then the describe reader's fold, `docs/review/2026-12-17-one-master-audit.md`).

Removing `defineStep` (Dan, 2026-12-17 18:48 and 18:51): delete `defineStep` and every sentence made with it, with their uses in tests and examples, and list each here to revisit what it was for: the ledger's three (`record "text" in the ledger as "key"`, `ensure the ledger has "key" in the last "1h"` and its `has no` form; the ledger stays as a flow's option and the library's calls: why would a test's steps read it at all, apart from the dashboard?), the remote three (`reserve the desktop`; `wait until the value "key" is set`, with and without `within "2m"`), and the examples' own (`set the "Dark" theme` in `examples/consumer/blocks/theme.ts`, `greet "Ada"` in S28, the steps in S6). A project's one-off code stays a code line in its test, shown as a code block.

A variant is named in a step like any element type, by its own name (`the "Dark" Toggle`, Toggle a variant of Checkbox); it is accepted wherever its parent is and may only be stricter, and what it does differently lives underneath, in its definition (Dan, 2026-12-17 21:41). The joined form (`the "Country" searchable_Dropdown`) is deleted from the describe reader and everywhere else it is read or written. It cannot come back once the grammar is the only reader: the describe reader is folded into it, so the joined form is simply not something PlayBlocks reads (written, it fails as an unknown type name, as any typo does), with no separate pattern check. A variant's name is a type name like any other, its parent named only in its definition, so the hard error for one name with two meanings covers it.

## Next: build what Dan locked on 2026-12-18

In `docs/open-items.md` under "Locked by Dan, 2026-12-18 review of the night build's calls": tags, a tag in a slot, the interactive state, value type tags, identity keys, the group's keys, keys taken fresh, speed.

## Next: two research sessions, each in a chat of its own (Dan, 2026-12-17 15:13)

Research only: no building. Each writes its findings to `docs/review/` and lists the questions for Dan, one at a time in plain words. Dan may run them on a larger model. The prompts, to paste as they are:

**1. The composite snapshot as the one capture, and every view of it.**

> Research the composite snapshot in PlayBlocks (repo ds-code-t/playblocks, branch main; read AGENTS.md first and follow docs/board/README.md, as a research chat that changes only docs/review). The design says the composite timeline is the one capture and every other picture is a view of it, loaded lazily so it is as light or as heavy as a use needs (AGENTS.md, "The composite and capture"; docs/principles.md). Map everything that captures, stores or shows a page or a desktop today: the snapshot (DevTools' DOMSnapshot from outside the page, the in-page walker as the fallback), the composite and its sources, the flip book, the run log and the dashboard, scripting from a past run's pictures, the Workbench's Page tab (which streams the live screen through DevTools), the agents' views, and the live locators a step acts through. For each: what it captures or shows, from which source, at what cost, and whether it touches the page. Then answer: (1) Can every one of them be a view of the one composite, with the live page as the timeline's "now" end (shown live while a session is open, stored only when captured; acting on the live end, picking on a past frame), so that a view is also a component other views can hold? (2) How should the composite be put together most efficiently: what it captures by default, what is made only when a view asks, how deltas between steps are kept, and how stale a read may be before a step acts? (3) What stays live and why (a step's click must act on the page as it is now)? (4) How the run levels of principle 19 (from outside only, an isolated script, scripts in the page, anything) relate to the `intrusiveness` setting (live, copy, quiet): one setting or two? Dan locked that a run locked to the most passive level refuses the in-page fallback. Changing how the parts are integrated is allowed where it makes them one. Write what fits, what conflicts with what is built, the size of each change, and the questions only Dan can answer.

**2. Source first: the program's logic is the source of every representation.**

> Research "source first" in PlayBlocks (repo ds-code-t/playblocks, branch main; read AGENTS.md first, principle 25 in particular, and follow docs/board/README.md, as a research chat that changes only docs/review). The core logic and the grammar are the master; everything that shows, offers, checks or writes them reads them from there, the meta level included (what a definition is made of, how it is checked and drawn, and the definitions a project makes under principle 22). Start from docs/review/2026-12-17-one-master-audit.md (what was done and what is left) and audit the whole repo again, not only the Workbench: the reference docs and guide pages, the agents' word lists and grammar card, the blocks, what a slot accepts and how blocks couple, the menus and what they grey, the colours, looks and labels, the editors and their forms, the save checks, the writer (a step written back from the runner's plan), the reference reader and the evaluator (both in the template module now), the settings check, the operations' parameters and help, the tests that restate a list. For every place that keeps a fact a second time (a word list, a set of choices, a label, a rule, a pattern), name its master and how the representation reads it; where no master states the fact, say what to add to the master. Also sweep for old forms that survive because a second reader still reads them (the joined variant form `searchable_Dropdown` in the describe reader is one; Dan, 2026-12-17 21:45: a cleanup of all such leftovers), and say where each goes once the grammar is the only reader. Also look for writing that is hand-kept but could be generated (docs, examples, the gallery) and for anything an agent could read that is not generated from the program. Also: every word should say once the tag it needs (verbs do; states, today a type's `accepts` list, and comparing words do not yet): how states and comparing words move onto tags, with tags grouping words (checked and unchecked under one tag), never one tag per word (Dan, 2026-12-18). Order the findings largest first, with the size of each, and list the questions only Dan can answer.

## Next: the one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done and every copy left, each with its master, largest first: build them in that order, deleting each line when it is done.

## Next: what waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left waits on Dan's answers (under "To decide with Dan" in `docs/open-items.md`) or on a Windows or Mac run (under "To run by hand").

Left for Dan: the gallery's look; placeholders beyond values (a longer talk); business entities in the Workbench; get-and-save chaining.
