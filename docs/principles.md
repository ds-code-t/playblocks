# PlayBlocks principles

The reasons behind the design that are not part of the program itself. Everything that is part of the program (words, templates, kinds, profiles, settings, operations, definitions) is documented by the program: `npx playblocks grammar.words`, `grammar.card`, `grammar.lookup`, `ops`, and the pages generated into `docs/reference/`. AGENTS.md's guiding principles come first; these add to them. Present tense, no history: when a principle changes, this page is rewritten.

## The program is the design

- Everything that is part of the program is documented by the program, from one source, with its explanation written once where it is defined. There is never a second copy to drift.
- The logic is the master and every representation reads it (AGENTS.md principle 25). A second copy of a rule, a word list, a set of choices or a definition's parts drifts from the first the day one of them changes, and a project's own definitions would then look and check differently from the shipped ones. So the editor, the menus, the checks and the docs ask the program, and a fact a representation needs is added to the program first.
- Only the current design exists. A replaced form, word, option or file is deleted outright, never kept as an alias, a migration or a hint. Git history is the only record of the past.
- Special cases are ready-made combinations of general blocks, never new kinds of block.
- A rule that only one or two words use carries a written reason or folds into a general rule. No rule hangs on how a name is spelled.
- Small hand-written parts beat heavy libraries; complexity is added only when a measurement shows the need. A feature costs nothing to steps that do not use it. Heavy files are not optimized until they are measured.

## The grammar

- One reader by construction: the runner, the Workbench and agents take only the reader's output, never sentence text, and every word lives in one place.
- The grammar follows how a sentence reads in English. The writer chooses the order of the work; the engine never re-plans it.
- The grammar does not police wording: any sentence that follows the rules and has one meaning is allowed. A form that follows the rules is never refused for looking pointless, because a template may have filled it.
- Ambiguity the grammar forces is ours to fix in the grammar; ambiguity a writer brings with their own wording is flagged for them.
- Structure (marks, slots, scope rules, which side owns a word) is fixed, so every project's sentences read the same way. Words and what they mean stay overridable; a change to which words exist must pass the proof, a change to what a word means loads freely.
- A new word needs only a category: how it joins other words follows from that category's rules.
- There is one way to write each thing. A form is the same word in another position; a second word in the same position is a duplicate and goes.
- Every default has a name, even when it is usually unwritten, so it can be chosen or referenced.
- Agreement (singular or plural, `it` or `them`) never changes meaning; the blocks print the agreed form.
- Parse before resolve: the structure is fixed before anything runs, and a reference holds an object, never words pasted into the sentence.
- Hints are editor-only: they never stop a step, change its meaning or show in the log as warnings.
- Actions name the input a person makes (`click the Checkbox`); outcome verbs name an end state each type reaches its own way.
- An operation's definition never names a specific type; anything specific lives in that type's definition. Platforms are tags, not element types.
- The whole owns the word. A state, a comparison word and a verb belong to the thing they describe or act on (its matched variant, its type, the profile, PlayBlocks). A word relating two things belongs to the whole: `in` and `of` to the thing that holds the other, the place and order words to the thing being placed. A type may only say how a word reads for it, never which words exist.
- A definition's behaviour is written in one of three languages: the query language (which elements), the step language (what to do), or code; the blocks draw the first two and keep code as code.
- A variant is accepted wherever its parent is and may only be stricter.
- A value type can be written as a literal and converted; an element type can only be found in a context.
- A value is text until something says what it is: nothing is typed by its looks, so two texts compare as texts. The one exception is an order word between two texts, which means nothing without a type and takes the one both are wholly written as.
- Every comparison word follows one rule: a value type's format and tolerance apply the same way to equals, greater than and less than; exact types have a tolerance of zero.
- A part of a thing or a value takes a possessive and a conversion takes none, so a line never leaves open which it reads. A thing's value is what stands in it or on it, never its label or its name: a save that gave a label would pass a check it should fail.
- A declared type is never converted silently; a conversion gives a new value and never changes the original, which is always kept exactly as it came in.
- What is kept says which moment it is of: a kept thing's parts (`{{row.label}}`) are what they were when it was kept, and reading it now is written another way (`{{row}}'s label`). A kept value means the same in every worker and locale.
- Keys are always explicit: nothing invents a name for a value.
- The word-form dictionary (irregular plurals, spelling) is used only by the editor and the save check; runs use only the stored text.

## Never guess

- When something cannot be told, PlayBlocks says "can't tell yet" and never guesses: in test failures, to agents and in the Workbench.
- When a value fits two readings, or a conversion, match or reference cannot be settled, the step fails and says what was expected and what was found.
- "No" is an answer where nothing is in doubt: `hello` is plainly not 5, so a check of whether two are the same says no. A comparison stops the step only where no answer would be true: a value that could be two with another answer for each, or an order the value does not have; a check of several stops only for one that would decide it.
- Finding an element again scores every candidate and never takes the first fit; a near tie is reported as "could be either of two elements". A signature never rests on one attribute, and a fallback is logged.
- What a definition does not declare (a plural, where an app's version lives) is never inferred. The Workbench may suggest but never decides.
- An empty set is a value (false), never an error by itself. The step that uses it decides, and its error names the filter that emptied it.
- A "Possible cause" line reads as a tentative cause, never an order. A doubtful condition that is not itself a failure is a warning on the test, so a later failure lists it as a possible cause.

## What a person sees

- "Displayed" means a person with normal eyesight could see and read it, on a regular monitor. Visibility comes from computed style, geometry, what is drawn on top and the screenshot; accessibility data is never evidence that something is visible.
- In human mode, what is not shown is not there: nothing about it is read or compared until it shows, and the text a step gives must be text a person can see. Stepping outside human mode is per phrase and always visible.
- Plain words (value, checked, selected) mean the live state a person sees, never HTML attributes.
- Profiles define what elements are, never their state; whether something is reachable comes from the page at that moment.
- Content that appears only on hover is not displayed until the mouse is over it.
- A step never opens, expands, hovers, selects a tab, closes a cover or resizes on its own unless a setting allows it; scrolling is the only one on by default. Otherwise it fails and names what a person would do first.
- An element a person could reach is reported with the actions that reveal it, never as missing.
- Ordinals and picks describe the page as it is now; an element's members are read fresh each time.
- Colour alone never makes something a status message; once other clues have identified one, colour may decide its severity. Every visual style carries a word, never colour alone.
- Built-in definitions are named by what a person sees, never by the library or markup behind them. Framework class prefixes carry no meaning.
- Checks and filters go through one predicate, so they never drift apart.
- Human mode covers only what touches the screen; service calls, flows and data steps are not affected.

## The composite and capture

- The canonical snapshot tree is the only stored tree; every other view is a projection of it, so the same input always gives the same output.
- The composite records only what sources report, in the same shape on every surface. Definitions, profiles and overrides are a layer on top that never writes into the facts, and every fact keeps its source.
- Any new input plugs in as a source that declares what it can tell, its cost, its tier and where it is available; nothing reads a source directly.
- Structure owns the nodes; pixels and OCR fill holes and cross-check, and never rebuild the hierarchy. Disagreements are kept as alternatives with their sources; sources derived from each other never confirm each other.
- Working out the human view never scrolls, clicks, expands or resizes anything.
- Regular tests write nothing into the page. A plain run keeps little by default (the log, a picture after each step, the page before each phrase) and keeps more for a test only when it fails, from what it held in memory; capture never touches the page, and anything a page could notice is opt-in.
- After a soft failure the test carries on; digging happens on the page kept at that moment, never on the live page.
- The composite timeline is the one capture; every other picture is a view of it. Overlays are drawn by the view, never burned into a stored picture; the only change to a stored picture is masking secrets.
- On live pages, a step finds in the frame of the moment by the one engine, as on a desktop, waits by looking again, and gives its input through Playwright on the element it found, held by its identity: one way of finding, whatever the surface.
- PlayBlocks' own injected UI is invisible to snapshots, the human view, recording and step locators, and no event on it reaches the page. The in-page overlay works on the strictest pages (CSP, Trusted Types): it builds DOM nodes, never HTML strings.

## Values, data and services

- Nothing fails while text is built, saved or passed around; it fails where the value leaves PlayBlocks (typed, selected, sent), naming each unfilled template.
- Masking works by value, not by where it was typed, and a masked value stays masked everywhere. So a text is masked while it is whole and cut after, between two words: no mask finds a part of a secret. Values in password, card and one-time-code fields are never recorded.
- Service call errors (HTTP 4xx and 5xx, database errors) are results, not failures; tests check them, or a definition declares the expected status.
- Templates in SQL always become bound parameters, never text pasted into the SQL.
- A flow reads what it is passed and what the test saved, never its caller's groups in between; its caller can run it in isolation, and then it reads only what it is passed. What it saves goes to the test, or under the key its caller gives it. Nested steps see their ancestors' values, nearest first.
- Signals are passive: they never slow a test or change what it does unless a trigger is attached.
- Run metadata (the dashboard, audit scores, an app's version) and run analysis are for people and agents; tests never read them and they never change a result.
- Shipped data follows the same licence rule as dependencies.

## Records and publishing

- Run records are immutable and always kept locally, whether or not anything is published.
- There is never a default publish target. A publish only adds to what the target holds, and a failed publish is noted, never failing the run.
- The dashboard is a passive record with no search index; the ledger is the store tests may read and write: it is always named, in the save and in the reference.
- Cleaning up old records is housekeeping, not part of running a test.
- PlayBlocks never writes into the consumer's `.git`; its working state lives under `.playblocks/`. Nothing temporary (a run's environment, the person's Workbench choices) leaks into project files.
- PlayBlocks is never a store for other systems' logs.

## Playwright

- PlayBlocks never sets a Playwright option by default; Playwright's settings belong to the project.
- Where PlayBlocks and Playwright both have a feature, both may run, and PlayBlocks' own is the main one.
- PlayBlocks never depends on Playwright's trace format; a record links a trace, and only an optional reader looks inside it.

## The Workbench and agents

- Saving writes back byte for byte everything that was not edited, comments and layout included.
- Every work area says what it holds through its one root block. Nothing on a canvas is lost on save: a block left loose beside the root is kept in the file, parked, and never runs; a value lives only in a slot.
- The Workbench reads the project's code; it never runs it.
- The work area shows one test at a time; switching tests never loses edits. Layout (where panels sit) is personal, kept in browser storage, never in the project.
- Confirmations show inside the definition or the profile panel, never as a modal popup.
- The profile's tree never hides anything on its own; only the search typed narrows it. Hiding is only for slot menus, where the place is already chosen.
- Removing something still in use never strips it silently: it stays, shown as an error that says where it came from.
- Playing a selection is a debugging tool: skipped steps are not run, and the next step runs on the page as it is.
- A person and an agent never send input at the same time; waiting for a person never blocks the agent's other work. Text shown to the person quotes concrete values.
- Agents address Workbench components by stable name, never by coordinates; overlays are only for what spans two places, dims the rest or has no element.
- People and agents get the same explanation of a style, hint or block, from one source.
- Agents never get everything at once: a short index, then a group, then one item. They look with the cheapest search first and narrow; a search says where and how many, and structured tools work from its pointers. Agents get plain words, never raw hashes.
- PlayBlocks gathers facts and agents reason; there is no fixed library of advice and no shipped language model.
- Lookup aids for writing (suggest, card) never read or run steps.
- The snapshot of PlayBlocks' own surfaces is for knowing exactly what the person sees, not for routine reads.
- Stopping a step ends it cleanly, never with the browser half-acting.

## Machines and safety

- Anything that exposes a machine, such as screen sharing, is off by default and is switched on only by that machine's own configuration, never by a caller.
- Test pages and fixtures are written from scratch, never with a real site's branding or copied markup.
- Checks that need a real desktop or a person form a separate regression, run only when Dan asks and never in CI.
