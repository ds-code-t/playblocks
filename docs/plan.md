# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the Workbench refined (locked by Dan, 2026-12-16 late afternoon)

Built in this order; each step deleted from here when it is built.

1. **Run finds PlayBlocks' reporter by its real path**, so a project that uses PlayBlocks in place (not installed as a package) runs from the Workbench.
2. **Who drives is status text**, with one toggle beside it (Take control, or Release while you hold it); the person's own Run never clashes with the person's control.
3. **The sample project starts its own site**: Playwright's web server setting starts the local site before a run and stops it after, so Picture, the log view and the dashboard have real runs. Click-to-run scripts in the sample project (npm scripts, each with a one-line `.cmd` beside it): build PlayBlocks, the Workbench, the local site, the dashboard, the ledger, the regression.
4. **The top menus are plain dropdowns**; an item opens as a tab with ✕, never a pop-up and never a split of the middle (settings, the project overview, the map of tests and flows).
5. **The map of tests and flows is an indented tree**: each test with the flows it runs under it, and the flows those run under them; flows nothing runs listed at the bottom; Copy as Mermaid on the tab's right-click menu.
6. **The profile's breadcrumb** is the path to the profile in force where you are (it follows the open test and the selected step): a click on a crumb goes to it, a chevron after each crumb lists its children to go down; a name never folds anything. Trees use one pair of signs: ▸ folded, ▾ open.
7. **The right panel has two tabs under the breadcrumb, Blocks and Definitions**, each with its own search. Blocks: Structure (test, group of tests, group of steps), Things (element types, value types), Actions (log among them), Checks, Conditions and flow, Context (with, in, near), More; each a plain heading that unfolds to real draggable blocks with plain labels; a click unfolds a block's variants, a drag puts it on the canvas, a pencil on hover opens its definition as a tab in the middle; right-click to edit, override, copy, switch off, reset or show examples; shift-click selects several for one right-click. Definitions: what shapes a run but never lands on the canvas, one level by kind (templates, triggers, signals, causes, services, secret fields, settings by area, Playwright's options), each opening in the middle. No details pane under the tree. The grammar's internal kind names never show.
8. **In a slot's menu, what fits comes first**; what does not is below a "not here" line. "When done" and "when it fails" start as plain phrases and hold steps only with a colon.
9. **A profile is a wrapper**: select steps, right-click ▸ Add ▸ profile (the profiles there, or a new one inside the one in force), and they are wrapped in `using the "<name>" Profile:`; for a whole test, the test. A click on the wrapper's head shows that profile on the right.
10. **The sample project's demo tests read as a project writes them**: step sentences, no code lines; checks a step cannot make are steps that log, or `if able to … else` with a step that fails; what only PlayBlocks itself needs stays in `tests/playblocks-self-tests/`. Demo tests are numbered 1 to N with no gaps, self-tests S1, S2 ….
