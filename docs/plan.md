# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: build what Dan locked on 2026-12-17 afternoon

In `docs/open-items.md` under "Locked by Dan, 2026-12-17 afternoon review": the quote kinds go (then the describe reader's fold, `docs/review/2026-12-17-one-master-audit.md`); other spellings of a value are variants and `readsAs` goes; `defineStep` goes; `where` is a reserved word; the in-page fallback is refused when a run is locked to the most passive level. Then what Dan locked later that afternoon, under "Locked by Dan, 2026-12-17 late afternoon review": identity as one check (the same live element, then its id, then the query as written, the similarity guess left only in failure messages); one adverb list; no shading of actions by type; CC BY 4.0 allowed (GeoNames for the address city check); the dashboard's light index with a file per run; the timeline's version marks; the unsigned Windows helper's clear refusal message; release builds in a Windows GitHub Actions job.

## Next: two research sessions, each in a chat of its own (Dan, 2026-12-17 15:13)

Research only: no building. Each writes its findings to `docs/review/` and lists the questions for Dan, one at a time in plain words. Dan may run them on a larger model. The prompts, to paste as they are:

**1. The composite snapshot as the one capture, and every view of it.**

> Research the composite snapshot in PlayBlocks (repo ds-code-t/playblocks, branch main; read AGENTS.md first and follow docs/board/README.md, as a research chat that changes only docs/review). The design says the composite timeline is the one capture and every other picture is a view of it, loaded lazily so it is as light or as heavy as a use needs (AGENTS.md, "The composite and capture"; docs/principles.md). Map everything that captures, stores or shows a page or a desktop today: the snapshot (DevTools' DOMSnapshot from outside the page, the in-page walker as the fallback), the composite and its sources, the flip book, the run log and the dashboard, scripting from a past run's pictures, the Workbench's Page tab (which streams the live screen through DevTools), the agents' views, and the live locators a step acts through. For each: what it captures or shows, from which source, at what cost, and whether it touches the page. Then answer: (1) Can every one of them be a view of the one composite, with the live page as the timeline's "now" end (shown live while a session is open, stored only when captured; acting on the live end, picking on a past frame), so that a view is also a component other views can hold? (2) How should the composite be put together most efficiently: what it captures by default, what is made only when a view asks, how deltas between steps are kept, and how stale a read may be before a step acts? (3) What stays live and why (a step's click must act on the page as it is now)? (4) How the run levels of principle 19 (from outside only, an isolated script, scripts in the page, anything) relate to the `intrusiveness` setting (live, copy, quiet): one setting or two? Dan locked that a run locked to the most passive level refuses the in-page fallback. Changing how the parts are integrated is allowed where it makes them one. Write what fits, what conflicts with what is built, the size of each change, and the questions only Dan can answer.

**2. Source first: the program's logic is the source of every representation.**

> Research "source first" in PlayBlocks (repo ds-code-t/playblocks, branch main; read AGENTS.md first, principle 25 in particular, and follow docs/board/README.md, as a research chat that changes only docs/review). The core logic and the grammar are the master; everything that shows, offers, checks or writes them reads them from there, the meta level included (what a definition is made of, how it is checked and drawn, and the definitions a project makes under principle 22). Start from docs/review/2026-12-17-one-master-audit.md (what was done and what is left) and audit the whole repo again, not only the Workbench: the reference docs and guide pages, the agents' word lists and grammar card, the blocks, what a slot accepts and how blocks couple, the menus and what they grey, the colours, looks and labels, the editors and their forms, the save checks, the writer (a step written back from the runner's plan), the reference reader and the evaluator (both in the template module now), the settings check, the operations' parameters and help, the tests that restate a list. For every place that keeps a fact a second time (a word list, a set of choices, a label, a rule, a pattern), name its master and how the representation reads it; where no master states the fact, say what to add to the master. Also look for writing that is hand-kept but could be generated (docs, examples, the gallery) and for anything an agent could read that is not generated from the program. Order the findings largest first, with the size of each, and list the questions only Dan can answer.

## Next: the one-master pass (Dan, 2026-12-17 11:27, principle 25)

The core logic and the grammar are the master of every representation, the meta level included. `docs/review/2026-12-17-one-master-audit.md` lists what is done and every copy left, each with its master, largest first: build them in that order, deleting each line when it is done.

## Next: what waits on Dan (Dan, 2026-12-17 10:07: "Can you fully implement all the gaps")

Everything in `docs/review/2026-12-17-open-gaps-research.md` with a clear answer is built; the judgment calls made on the way are in `docs/open-items.md`, for review. What is left waits on Dan's answers (under "To decide with Dan" in `docs/open-items.md`) or on a Windows or Mac run (under "To run by hand").

Left for Dan: the gallery's look; placeholders beyond values (a longer talk); business entities in the Workbench; get-and-save chaining.
