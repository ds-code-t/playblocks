# The plan: the program is the design

Locked by Dan, 2026-12-14 evening to 2026-12-15. Every phase of this plan is built; the goal below stands for all work that follows. What is open is in `docs/open-items.md`; the reasons behind the design are in `docs/principles.md`.

## The goal

Everything that is part of the program is defined once, in one place, with its explanation, and everything else is generated from that: the reference docs, the hover information on blocks, the agent's grammar card and the profile editor (`defs.tree`). There is never a second copy. Only things outside the program (the principles) are written by hand.

Every definition is an entry of one registry, with its explanation and an example where it is defined: `npx playblocks grammar.words` lists every word, template, word kind, element type, value type, state, setting, signal, trigger, service, secret field and operation, with where each is defined, and `--here` what is in force for a profile. One reader, the backbone, reads every line; the lexicon only says what the words mean.

## Next: the Workbench as tabs and one profile tree (locked by Dan, 2026-12-16 afternoon)

Built in this order; each step deleted from here when it is built.

1. **The main area is tabs.** Everything that opens in the middle is a tab with ✕: a test, a flow, a data branch, a code file, the scratch area, a definition, the profile map, the project overview, examples, Page and Record. What was opened last comes to the front. A test's or a flow's tab is that test or flow, not its file. A tab with unsaved edits shows a dot and is never closed for you; a tab is marked unsaved only when its content differs from the file. Tabs past a maximum (a Workbench preference, 10 by default) close oldest-untouched first. Split is at the tab bar (right-click a tab: Split right; or drag a tab to the side), each half with its own tabs.
2. **Sub-tabs per test or flow:** Text, Blocks, Picture, Code, one row, exactly one showing. No Steps toggle. Picture with no run yet says "Run this test once to get pictures" and covers nothing else. A "Last run" switch (off, templates, values) on Text and Blocks lays the last run over the steps (it replaces the Log button). Save, Undo and Redo stay with the tab; Find a block, Gallery and Split leave the bar.
3. **A code block edits in place:** a double-click opens a small highlighted editor inside the step, with "Open in file" (the Code sub-tab at that line); clicking away folds it back to its one line.
4. **The right panel is only the profile.** On top, a plain breadcrumb of the profile shown (bold) and its parents, a second parent drawn as a fork; one ＋ for a new profile; one menu with named actions (Inheritance map, New profile from this one, Profile for this test, Copy from another profile, Effective view). Below, one tree of everything the profile has, by kind, each leaf drawn as its real block, coloured by where it comes from (inherited, overridden, own, switched off): drag it to use it, hover to see its forms (`is`, `that is`, the tenses), right-click to edit, override, copy, switch off or show its examples. A search box on top of the tree finds any block or definition (Find a block's place); "has examples" narrows it to the ones with examples. The tree replaces Toolbox, Definitions and Palette; Info is the details of what is selected, under the tree. The inheritance map opens as a read-only tab.
5. **Page and Record are one tool in a tab** of the middle: "No page open" with Open, then the page, its outline and Record; closed and reopened like any tab.
6. **Workbench preferences** (maximum tabs, Text or Blocks first, theme, layout) are in Settings ▸ Workbench preferences, kept in the browser, never in the project.
7. **Flows and Tests by what a file holds:** the Flows tab lists every file that defines a flow, the Tests tab every file that defines a test, wherever they are, with their real folders as branches (a single top folder over all of them is skipped). `run "Checkout"` finds a flow by its name anywhere in the project; no folder is special for flows.
8. **The Data tab is one tree:** folders and files are keys (the suffix dropped), as references name them; opening the tab shows the whole tree, picking a folder or a file edits that branch. Renaming a folder or file key renames it on disk, and first lists the references that use the old name, offering to change the plain ones and warning that ones built at run time may be missed.
9. **The sample project's self-tests** (the files that test PlayBlocks itself with code lines) move into a labelled folder sorted to the bottom.

Parked by Dan for later: `where` beside `with`.
