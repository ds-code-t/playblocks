# The next build roadmap: one master, one capture, one runner

Research for Dan, 2026-12-18 (chat research-roadmap-1218). Nothing is built here, and `docs/plan.md` and `docs/open-items.md` are unchanged: this page is a proposal to lock, whole or phase by phase. It joins today's two reports into one build order, says what each step deletes, reviews what `docs/open-items.md` holds against them, and lists every call that is Dan's with the call I would make.

- "The audit" is `docs/review/2026-12-18-source-first-audit.md`.
- "The capture report" is `docs/review/2026-12-18-composite-one-capture-research.md`.

How it was checked: main at `9562206`. A dozen of the two reports' claims were checked in the code and by running the program (the counts of the hand lists, the table block's refused line, the label loop, the 30,000 cut, where `intrusiveness` is stated); none of those was found wrong. For what neither report covers, the module map, the size of every module, `npm run check` on a fresh clone and the registry (`grammar.words --here`, 1,178 entries) were read. The e2e tests were not run, and the capture report's timings were not taken again.

Sizes as in the audit: S is under a day of a build chat, M one session, L several sessions, XL a phase of its own with a design step first.

## The short answer

1. **Both reports end in the same file.** The audit's largest second copy is the runner's plan. The capture report's largest change is where a step reads from. Both are `src/steps/run.ts` (7,885 lines). There is a third copy that neither report names outright: `src/steps/ondriver.ts` runs the same sentences a second time, on a driver. So the roadmap has one junction, **one runner**: what a verb does is written once, on its word, and the Playwright page and a driver are two adapters under it (principle 21). Everything before the junction prepares it, so nothing is written twice.
2. **Three lanes that touch different files until that junction**, so up to three build chats can work at once: the grammar (tags, one reader), the capture (the outside reader, one change feed, the level, one stored tree), and the tables (settings, kinds, structures, writing the program can write). They meet at the runner.
3. **Each phase follows one pattern**: add the missing fact to the master, switch the readers to it, delete the copies in the same commits. The phases below list what goes.
4. **Phase 0 needs no decision.** It fixes what is wrong on main today: two real bugs, six smaller defects, the slow loop in the outside reader, and a check that fails on a fresh clone.
5. **26 calls are Dan's.** The first four open phase 1. Each is listed at the end with the call I would make.

## What this review adds

Checked on main; the roadmap places each.

| # | Finding | Evidence | Where it goes |
| --- | --- | --- | --- |
| 1 | Two runners for one language | `src/steps/run.ts` holds 97 verb and check cases on Playwright; `src/steps/ondriver.ts` holds 63 on a driver; 59 are the same word in both. Its header says a phrase "means the same thing in both places": kept true by hand | Phase 6 |
| 2 | The `steps` module is a quarter of the program | 36,700 lines in 86 files, 28% of the TypeScript outside tests. It imports 19 of the 21 other library modules. It holds the runner, the settings (2,393 lines), the capture for steps, remote machines, apps, the audit, the ledger and ReportPortal | Carved out by phases 2a, 4, 5 and 6 |
| 3 | The capture lives in four modules | `steps` (capture, frozen page, change log, canvas text, masking, recording), `snapshot`, `driver-browser` and `watch`, with the flip book's listing in `src/records/evidence.ts` | Phases 4 and 5: one module owns the timeline |
| 4 | The desktop driver's core is housed in the Windows driver | `driver-mac`, `driver-linux`, `remote` and `record-tools` import `driver-windows` for the helper backend, the tree's node type and the driver itself | A desktop core with three thin backends, when a desktop file is next touched (S to M) |
| 5 | Operations are tagged on four axes of the seven the principles name | The registry has input, view, availability and read or write. Principle 17's two (where it runs; passive or active) exist only on hook items (`src/steps/hooks.ts`). Principle 19's level exists only on snapshot sources. Two exported types are both named `Tier` (`src/registry/registry.ts`: human, control; `src/snapshot/sources.ts`: out, iso, page, any), and `effect` means read or write on an operation and passive or active on a hook item | Phase 4c |
| 6 | One setting is stated in about ten places | `intrusiveness` in `src/steps/settings.ts`: its type three times, its defaults, five explanations, its allowed values twice, its check, its merge twice and the panel's rows | Why phase 2a comes before 4c |
| 7 | `npm run check` fails on a fresh clone | Seven unit tests copy the built package (`freshProject` in `scripts/testkit.ts`) and fail with "no such file" until `npm run build` has run; after it they pass | Phase 0 |
| 8 | Lint passes with 250 warnings | 135 are CSS order; 15 unused imports and 10 unused variables are dead code | Phase 0 |
| 9 | Names that carry a build's label | 25 files are named after a phase, batch, round or hold date (`src/agent/phase70.ts` is shipped code); a search for dates and batch labels finds about 580 source lines (listed tech debt); `guide/writing.md` says "(batch 17)" | Files in phase 0, comments when touched |
| 10 | The documents every chat must read have drifted | The board's README names a `design.md` in `docs` three times and "the judgment-call files"; neither exists, and the leftover check skips the board's folder. `AGENTS.md` shows a reference as `<customer.name>`; the program reads `{{customer.name}}`. `AGENTS.md` says there is no review archive and no judgment-call log; `docs/review` holds seven reports with this one, and 31 of the 42 KB of `docs/open-items.md` are judgment calls. A chat reads 107 KB before any work, and one 5 KB line of `AGENTS.md` lists some 80 operations that `ops` lists | Calls 23 and 24 |
| 11 | "One name, one meaning", measured | Among the words a step can hold, no spelling has two kinds. `all` is the group form of `every`; `for` is one relation that may also open a sentence. What is left: ten names are both an element type and a value type, apart only by the capital letter (`Text` and `text`, `Label`, `Error`, `Option`, `Element`, `Data`, `Address`, `Status`, `Info`, `Warning`), and `Sort Button` | Calls 7 and 8 |
| 12 | Seen, not classified | `save "{{['Pen','Ink','Pad','Pencil']}}" as "x"` leaves `Pencil` in `x`, while `resolve` gives the whole list. Either a list inside quotes runs the step once per item by design, or three values are lost without a word. The guide does not say | A builder checks it in phase 0 |

## Where the two reports meet, and where they pull apart

- **The state table.** The audit gives each state three engines to read (the live page, the in-page filter, a snapshot). The capture report deletes the live-page engine when a step reads from the frame. So the table is built with two rules per state, the snapshot's and the isolated filter's; the switch in `src/steps/run.ts` reads the table until phase 6 deletes it.
- **"Where a verb runs."** The audit adds it to the verb. With one runner it is what an adapter supports, never a fact of the word (principles: an operation's definition never names a specific type; platforms are tags). So it is left where it is until phase 6 removes it.
- **The level needs a setting, and settings are stated many times.** The settings table (2a) is built before the level (4c), so the level is born in one row and never in ten places.
- **Both reports tag things.** The audit's words say the tag they need. The capture report's sources, operations, steps and hook items say the level they need. One field with one name serves all of them, and principle 17's two axes join the same table.
- **The Workbench's own knowledge.** Picture mode naming elements with code of its own (the capture report) is the same fault as the Workbench's tables in page scripts (the audit, findings 5 and 6). Phase 7 builds on the table of structures of 2c.
- **Splitting `run.ts` by verb family** (tech debt) is what phase 6 produces. It needs no pass of its own.
- **Desktop change events** (C7 in the open items) are one more source of the change feed of 4b, not a second mechanism.

## The roadmap

Three lanes. A chat building alone takes them in this order: 0, 1, 3a and 3b, 2a, 4, 5, 6, 7, the rest of 2, 8.

| Lane | Phases | Files it owns |
| --- | --- | --- |
| A, the grammar | 0 (grammar side), 1, 3, then 6 | `backbone`, `lexicon`, `describe`, the binder, writer, tags and hints in `steps`, the sentence scripts of the Workbench |
| B, the capture | 0 (capture side), 4, 5, then 6, then 7 | `driver-browser`, `snapshot`, `watch`, the capture files in `steps`, the flip book and the viewer |
| C, the tables | 2a first, then 2b to 2d, then 8 | the settings, the spec reader, the definitions operations, the Workbench's tables, the guide |

### Phase 0. Clear the ground (S each; one or two sessions; no decision needed)

Grammar side:

- The table block writes its save place with the grammar's save words. With a place other than this step it writes `save "{{table}}" as "users" to the test` today, which the grammar refuses (run through `grammar.read`: "`to` cannot stand here"); the grammar reads `save "{{table}}" to the test as "users"`. Goes: the block's own wording in `src/workbench/spec.ts` and the dropdown list in `src/workbench/site/blocks.js`.
- The tag check works on the reading, not through the runner's verb, so `dismiss` gets its hint. Goes: the rule in `src/steps/tags.ts` that a verb written by several words needs a tag only where all of them do.
- The dead tables of the audit's finding 1a: `SAVE_TARGETS`, `SYMBOLS`, `CHECK_STATES`, `OPS`, the seven refused words in `VERBS`. The claim menu and the spell check read the grammar's states (the audit's defects 3 and 6).
- Dead reference code: `splitPipes` and `parseFilter` in `src/template/parse.ts` and the pipe branch (`piped`) in `src/template/expr.ts`, since a pipe in a reference is refused today; the pattern of `src/workbench/site/refs.js` that reads a pipe and spaces inside the braces.
- The guide's three refused fragments in `guide/writing.md`; the notes `was`, `why` and `ask` in `src/backbone/examples.ts`; the marker `OLD_START` in `src/cli/agentguide.ts`.

Capture side (the capture report's change 1):

- The outside reader lists a document's labels once (`labelsOf` in `src/driver-browser/domsnap.ts` walks every node for each control). Measured there: 2,494 ms becomes 629 ms at 30,900 nodes, with the same markup byte for byte.
- A text area's typed value comes from the reply; the focused element by selector. Goes: `HUGE_NODES` in `src/driver-browser/driver.ts` and the route that sends a big page to the reader in the page.
- Quiet diagnosis keeps the composite (`src/steps/failurecopy.ts`); every shot is taken without the caret style; refs are handed to the page only while an overlay is open.
- The explanation of `completeCopy` says what the code keeps.

House:

- The seven unit tests that need the built package become e2e tests, which use it already, so `npm run check` passes on a fresh clone.
- The unused imports and variables go.
- The 25 files named after a build are renamed for what they hold.
- The open bug `src/workbench/switchpill.e2e.ts`, and finding 12 above.

### Phase 1. Every word says its facts once (M; lane A; calls 1 to 5)

Builds:

- `needs` is a field of every word kind. One function answers "does this word fit here" on the reading, and `sentence.fits` answers through it for every kind.
- States and comparing words move onto tags: the six new tags and `placed`. A state says its opposite; an outcome verb says the state it ends in; a verb says what its action gives back. A word's `group` becomes the first of its tags.
- One table says how each of the 41 states shows, with a snapshot rule and a filter rule. A project's `meanings` may define a state.

Goes: a type's `accepts` part with its check and its hint branch; `STATE_SLOTS`, `STATES`, `OPPOSITE` and the split that `NEW_STATES` marks (`src/describe/states.ts`, `src/describe/parse.ts`); `OUTCOME_NEEDS`, `OUTCOME_STATE`, `VERB_RESULT`, `LOOK_TAGS`; the role lists in `src/snapshot/outline.ts` and `src/snapshot/roles.ts` that say which controls show `unchecked`; a type's `data` flag (with call 4); the two tests that restate a list.

Fixes: a project's own state can be defined (the audit's defect 4).

### Phase 2. One table for each kind of definition (lane C)

- **2a. Settings as one table (L; no call).** One row per setting: key, explanation, example, label, group, the kind of value or its choices or its shape, the default, whether it is run-wide, how a block's value joins the one above. The type, the defaults, the check, the panel, the reference page and the environment names read it. It becomes a module of its own below `steps`. Goes: `SETTINGS_DEFAULTS`, `SETTINGS_DEFS`, `SETTING_ROWS`, `RUN_WIDE`, the check's ladder with its own lists, and the hand list of run-wide settings in `guide/writing.md`.
- **2b. Each kind of the registry carries its parts (M).** The editor's form and `defs.add` read one description, so a new kind needs no change in the editor. Goes: `SHAPE` and the kind lists of `src/workbench/site/profiles.js`, and the `if (kind === …)` ladder of `src/workbench/defsops.ts`. The kinds the registry lacks are added: reserved values, template functions, sources, hint kinds, query operands, error codes, attention rules.
- **2c. One table of structures (M to L).** The 16 block kinds of the spec shape, each with the call it writes, its parts, an explanation and an example. The spec reader and writer, the Blockly blocks, the block catalog and the guide's page read it. A part whose choices are words of the grammar names their kind and never lists them, which is the general form of the table block's fix in phase 0. Goes: `BLOCK_HELP`, the second help text in `src/workbench/site/blockcatalog.js`, and the lists of block types in the page scripts.
- **2d. The Workbench's own lists move into the program (M; calls 21 and 22).** Blocks, styles and commands become kinds of the registry, registered by the Workbench so that the dependency still points one way.

### Phase 3. One reader (L; lane A; calls 6 to 9)

- **3a. `defineStep` goes** (locked).
- **3b. The describe reader folds into the backbone** (locked). The 14 forms only it reads go with it, and so does the joined variant form in the six places that read or write it. `docs/open-items.md` lists two things as missing that the grammar reads today: a state as a filter (`the Links that are not displayed`) and a quoted text after `after`. `near "Email"` is still refused.
- **3c. The reference language has one reading.** The evaluator works from the parts `reference.parse` gives. The 63 places that detect `{{` for themselves ask the template module. `[[text]]` gets one reader and an entry in the registry, or goes (call 6).
- **3d. The reader that knows where a file's step sentences are moves below the Workbench.** Nine patterns in five files find a file's `pb` calls for themselves; three of them sit outside the Workbench, in the library's runner, its nesting check and the coverage, because the one reader is on the Workbench's side. Moved into a library module, one reader serves all of them.
- **3e. Small copies, when their files are touched**: the type names copied into `src/backbone/types.ts`, word forms made in four places, the mouse paths.

### Phase 4. The capture from outside (M each; lane B; calls 10 to 13)

- **4a. One pixel source.** Stored pictures through DevTools' capture; the Page tab by screencast; masks painted on the stored picture. Goes: the writes of `src/steps/maskshot.ts` to the live page, the mirror's poll (measured there over four seconds: 14 pictures and 2.2 MB against 5 pictures and 334 KB), and five places that take shots their own way.
- **4b. One change feed.** Chrome's counters, DevTools' DOM events, and scroll, size and address, all from outside; one observer as an isolated script where a check about the past needs to know that something was on show. The feed is a source like any other. Goes: four of the five observers a page can carry today, the two names on `window`, and the mark on the root element.
- **4c. The level is one setting**, born in the table of 2a. It has four values, is inherited and pinned like any setting, and each step's entry records the level it ran at. Each source, operation, way of doing a verb and hook item says the level it needs, in the tag table that also takes principle 17's two axes. A step that needs more than the level in force fails and says so. Goes: `live`, `copy`, `quiet` and `never`; the lock's own reading of the setting; the level written into the code in `src/steps/capture.ts`. Until phase 6 the steps' default says what is true: steps need scripts in the page.
- **4d. Canvas text is switched on where it is needed** (call 12).

### Phase 5. One stored tree (L; lane B; calls 14 and 15)

- **5a. The Drawable copy comes from the outside read**, with assets from the browser's cache, so the app's server gets no second request. Goes: the in-page freeze (`src/steps/frozen.ts`, 657 lines) and its format; the complete copy as a second format. Picture mode, frozen checks and clips read the one copy.
- **5b. One "same element" and one "how alike"** for screen blocks, clips and frozen checks (`src/snapshot/same.ts` and one comparison). Goes: their three own comparisons.
- **5c. Frames are kept as changes**, keyed by the live element, with boxes relative to the parent and a keyframe on navigation. Refs live as long as the element. Goes: refs numbered again in each snapshot, 50 whole files per session, the outline diff by ref (measured there: 44 KB after a scroll that changes 5 nodes).

### Phase 6. One runner (XL; both lanes; a design session with Dan first; calls 16 to 18)

Today the Playwright runner and the driver runner each know what `click`, `enter`, `select` and some 55 other words do. The design to agree on: what a verb does is written once, on its word, as a binder already is, against a small surface (find candidates in the frame, wait, take a last look, give input, read a value). Two adapters stand under it: Playwright's locators at the level "an isolated script", and a driver acting by ref at the level "from outside", which is what desktop tests and the Workbench's `step` use.

- **6a. The plan keeps the grammar's own names.** Goes: the 57 runner verb names, the 12 comparison codes, the stored ways of comparing, the 15 name lists (they are tags since phase 1), and the 37 patterns that name the grammar's words.
- **6b. A step's reads come from the frame.** Goes: about 50 `evaluate` calls in `src/steps/run.ts` (the `steps` module holds 100 calls that run or install a script in a page), the live-page state switch, and the browser-only and desktop-only differences in finding an element again. The steps' default level becomes "an isolated script".
- **6c. One writer.** The plan keeps the reading it came from. Goes: the tree writer, `writeAction`, `formatDescription`, and `src/steps/write.ts` (905 lines) with its rewriting patterns.
- **6d. A browser run from outside only** is then the driver adapter on a browser with input through DevTools. It is the capture report's change 10, and smaller once the one core exists. Built only if call 11 asks for it.

### Phase 7. Views as components (L; after 5; beside 6)

Picture, Outline, Marks, Drawable copy, Changes, Entries, Playhead and Pick. The flip book, the viewer, the Page tab, picture mode and the Run view are built from them, and agents get the same views as text. Goes: picture mode's own naming and finding in `src/workbench/site/picture.js`, the viewer file that carries its own copy of the picture and the tree, and `flip.json` as a format of its own.

### Phase 8. Writing the program can write (M; lane C; after 1 and 2; calls 19 and 20)

`phrases` and the coverage map come from each template's and each word's own example. The guide's grammar and blocks chapters are generated around a short frame written by hand. `guide/tools.md` comes from a `next` on each operation. The gallery comes from the examples. The lists of operation names in `src/mcp/server.ts` and `src/cli/ops.ts` come from each operation's own definition.

## Where the guards go (added 2026-12-18 evening)

The roadmap above deletes copies; the talk that followed (`docs/review/2026-12-18-held-calls.md`, 70, 71 and its look-back) adds the rule that each removal also makes the copy impossible to build again, or, where that would box people in, checked. A guard goes in the same commit as the removal it guards, so nothing can come back between phases. Proposed placement, for Dan and the chat that builds phase 0:

| Guard | Kind | Phase | With |
| --- | --- | --- | --- |
| The leftover check refuses build labels in file names and comments, and reads the board's folder | check | 0 | the 25 files renamed or deleted |
| A check that fails on an export nothing imports | check | 0 | the dead tables and the pipe code |
| Every example in a hand-written page is read by the grammar, fragments too, each as the piece it is | check | 0 | the guide's three fragments |
| A page script holds no literal list of the grammar's words | check | 0 | the claim menu and the spell check reading the grammar |
| A word's need is checked on the reading, never on a runner verb | structure | 0 | the `dismiss` fix |
| A state is a definition; a type's states are checked against the registry, never a list | structure | 1 | states onto tags |
| The settings type, defaults and panel are derived from the one row | structure | 2a | the settings table |
| One way to create a kind, and a test that invents a kind and finds it drawn, checked and listed with nothing added | structure | 2b | each kind's parts |
| A block's choices that are grammar words name their kind, never list them | structure | 2c | the table of structures |
| An alias may never equal another definition's name, checked as a profile loads | check | 3e | `Sort Button` |
| Only the grammar module may export a reader of a sentence or a thing; the module boundary check refuses any other | structure | 3a, 3b | `defineStep` and the describe reader |
| Every way in (a step, find, a query, the dashboard's search, the menus) reads a thing through one function and gives one reading | test | 3b | the same |
| Only the template module tells a reference; a check flags a `{{` test written elsewhere | structure and check | 3c | the 63 places |
| A part with no declared level cannot register | structure | 4c | the level |
| A capture part cannot add an observer, only ask the change feed | structure | 4b | the one feed |
| The run record stores only frames of the canonical tree | structure | 5a | the drawable copy |
| The plan's verb is typed as a key of the grammar's words | structure | 6a | the runner's own names |
| The adapters' interface has no verb in it, only mechanics | structure | 6 | the one runner |
| A second pass by a chat that did not build it, by running the program | process | every removal | 57 |

Phase 0 is locked with its list as it stands; the first four rows would add four checks to it, which is Dan's call.

## What the roadmap removes, in one view

| What there is more than one of today | After |
| --- | --- |
| Step runners: 2 | 1 core, 2 adapters |
| Writers of a step: 3, and a fourth that corrects them | 1, from the reading |
| Readers of a step or a description: the grammar, the describe reader, `defineStep` | the grammar |
| Places a state is listed: up to 5; engines that detect it: 4 | 1 table, 2 rules |
| Places a setting is stated: 4 to 6 (`intrusiveness` about 10) | 1 row |
| Stored forms of a page: 3 | 1 tree, kept as changes |
| Observers PlayBlocks puts on one page: up to 5 | 1, unseen by the page |
| Words for how far capture and diagnosis may reach: live, copy, quiet, never, and four tiers that only sources carry | 1 setting with 4 values, on everything |
| Hand lists and tables of words, states and kinds kept beside the grammar: about 40 named in the audit | read from the grammar and the registry |

## The open items, reviewed against the research

**"Waits on research": all three lines are answered.** The two sessions are done. "One name, one meaning" is measured (finding 11) and is now a decision, call 8.

**"Locked, to build": all of it has a place.** The six items of the one-master audit are in 2a, 3b, 3c, 3e and 6c. `defineStep` is 3a and the fold 3b.

**Bugs to add**: the audit's eight defects (two real bugs, both in phase 0), the capture report's four findings, and findings 7 and 12 above.

**Judgment calls the research changes** (every other call stands as listed, for Dan's review):

| The call on main | What the research does to it |
| --- | --- |
| Tags build: a runner verb written by several words needs a tag only where all of them do | Overturned. It is the cause of the `dismiss` defect (phase 0) |
| Passive-lock build, all of it | Overtaken by the level (4c). The lock is a pin of the one setting; the refusal of pages over 30,000 elements goes with the cut; the fixture's scripts fall under the general rule |
| Definitions as blocks, and the open-gaps build: a type holds an `accepts` part, shown as a checklist | Goes with `accepts` (call 3) |
| Definitions as blocks (2): the query language stays its own small language | Stands for the operators. The description inside a query becomes the grammar's with the fold. It contradicts the open decision "the query language read by the one grammar" until call 9 closes that |
| Identity builds: the key book is put into the page with an observer; keys are taken again after every step in a browser and not yet on the desktop; a lower entry is noted on the desktop and not in a browser | The differences between browser and desktop go when a step reads the frame (6b) and frames are keyed by the live element (5c). The observer joins the one feed (4b) |
| Gaps build: the quiet and loop looks are the tags `quiet` and `repeats` | Stands. The tags move from a list of names at the end of the definitions onto each word's own line (phase 1) |
| Gaps round: switching off is one operation for every kind | Stands. Its ladder of kinds becomes each kind's parts (2b) |
| Adverb build: each adverb says where it applies | Stands. A mouse-path adverb also needs a tag that a verb moving the mouse carries (phase 1) |
| 2026-12-18 build: no adverb says which value types it works with, since no value type named text can be pointed at | Opens call 5, the name of the value types' root |
| Workbench evening round: the page mirror polls a picture three times a second; Pick takes the smallest element with a role or a name | Overtaken by the screencast (4a) and by Pick through the one engine (7). The research prompt in `docs/plan.md` says the Page tab streams; the code polls |
| Library round: the copy self-check | Carries over to the Drawable copy (5a) |
| Open-gaps build: provenance as red, blue and amber on the marks picture | Becomes the Marks view; each colour needs its word (a style never rests on colour alone) |
| `AGENTS.md`: the Phrases menu stays the phrase table | Overtaken if call 19 is yes |

**"Waits on Dan: decisions"**: placeholders beyond values waited for a tree of the word kinds, and the audit delivers it (a slot names a kind, `~verb`, or what is built, `~claim`); see call 26. What a definition gives back becomes a fact on each verb in phase 1. The place words read a type's own way stay parked until a real case. Get-and-save chaining still needs a real case. The gallery is generated in phase 8, and its look stays Dan's.

**"Waits on a Windows run" and "Tech debt"**: unchanged, apart from C7 (a source of the feed) and the split of `run.ts` (phase 6).

## Calls I made in this plan (undo any of them)

- The `steps` module is carved out as the phases pass (settings, capture, the runner), never in a pass of its own.
- The state table has no rule for the page's own world, and "where a verb runs" stays off the word, because phase 6 deletes both.
- The settings table is built before the level.
- The seven tests that need the built package become e2e tests; `check` does not start to build.
- Files named after a build are renamed in phase 0; comments are rewritten when their file is touched.
- The desktop driver's core is split from the Windows backend when a desktop file is next touched.

## Calls for Dan, with the call I would make

In the order the phases need them. One at a time.

**Before phase 1**

1. **A word used on a type without its tag** (`drag the "Name" Textbox`): a hint and a grey menu item, or refused on save? *My call: a hint.* `Element` and a project's first rough types carry no tags, so refusing would stop lines that work, and hints never stop a step.
2. **The six new tags** (`checkable`, `selectable`, `pressable`, `windowed`, `runnable`, `pictured`) and where the states sit. *My call: yes, with one change.* The audit puts `editable` and `read-only` under `typeable`. A read-only Dropdown or Checkbox is settable and not typeable, so `ensure the "Country" Dropdown is read-only` would be greyed. Put the pair under `settable`. Also give the File Upload `settable`, or a required file field greys `required`.
3. **A type's own `accepts` list goes** once states are on tags? *My call: yes.* One way to say what a type takes, and no shipped type uses it.
4. **Two more needs.** The place words (`near`, `above`, `left of`) need a new tag `placed`, which replaces a type's `data` flag. *My call: yes.* `contains`, `starts with` and `ends with` need `sized`. *My call: no.* `ensure "40" contains "4"` works today by reading both as text; a hint where nothing is wrong is noise.
5. **The value types' root has no name**, yet every default has a name, and tags and adverbs need to point at it. *My call: name it.* The word is yours. `text` is the natural one and is taken by "the text a person sees in a thing"; for a value that is the value as written, so one word may serve both. A builder looks at the lexicon before you lock a word.

**Before phase 3**

6. **`[[text]]`**, a mark around plain text that a run strips: it is read in 12 places, and neither the guide nor the registry knows it. *My call: delete it,* unless it shows something in a pill that nothing else can. Kept, it gets one reader and an entry.
7. **`Sort Button`** is a type and also another name of `Sort Control`. *My call: `Sort Control` drops the other name,* and the catalog refuses, as it loads, another name that is a type's name. That general check would have caught this one; today the backbone's copy leaves the name out by hand.
8. **Ten names are an element type and a value type at once.** `ensure the Label of the "Email" Textbox is "Email address"` and `ensure the "Email" Textbox label is "Email address"` both read. One name with two meanings, or one meaning in two positions? *My call: keep the pairs on one condition:* each pair has one definition, the value form reading the element form, so the two lines can never disagree. Whether they can disagree today is not checked here.
9. **The query language and the one grammar.** *My call: close the open decision.* After the fold the description inside a query is the grammar's; `AND`, `OR`, `NOT` and `>>` keep their small parser, which has one reading by construction.

**Before phase 4**

10. **One setting for how far PlayBlocks reaches.** *My call: yes,* named `intrusiveness`, with the values `outside`, `isolated`, `page`, `anything` and the parts `steps`, `hardFailure`, `softFailure`, `agents`. Example: `intrusiveness: { steps: 'isolated', softFailure: 'outside' }`. With it, one word for the axis: "tier" names three things today (finding 5). I would say "level" for these four values and "input" for the registry's human or control.
11. **How deep the lock goes.** *My call: there is no lock of its own; it is a pin of that setting at the value the project writes.* For a live banking site: `steps: 'isolated'`, pinned on the master block. Playwright's locators keep working and the page's own world sees nothing. At `outside` a browser step fails by the general rule ("this step needs isolated") until 6d is built, and desktop tests run at `outside` today. Build 6d when a real site needs it, not before.
12. **Canvas text.** *My call: off by default,* switched on where a test needs it, at the level `page`. A `Text` that is not found on a page with a canvas says so in its failure. Anything a page could notice is opt-in.
13. **`was visible` and `has appeared` at `outside`.** *My call: refuse by the general rule.* They need the unseen observer, so they need `isolated`. No half answer from the outside feed: never guess.

**Before phase 5**

14. **The tree for every step, or only when asked?** *My call: every step, inside the per-step time budget,* with a setting to turn it off. Measured in the capture report: 9 ms per 1,000 nodes when the page changed and under 1 KB for most steps. A page too big for the budget keeps the picture and the feed, and its entry says so.
15. **Where a run's pages live.** *My call: in the run record.* A run writes nothing into the project (nothing temporary leaks into project files). What a person saves on purpose (a screen, a clip, a frozen check) stays a project file, in the one frame format. A teammate reads a run's pages from a shared record.

**Before phase 6**

16. **One runner.** *My call: yes, after a design session.* It is the one place where both reports and the tech debt meet, and the only way a sentence means the same on a page and on a desktop without two copies kept in step.
17. **The runner's own verb names go** (`dblclick`, `overwrite`, `assert`), and one writer replaces three. *My call: yes, as 6a and 6c.* It is the largest second copy and the one that keeps most old forms alive.
18. **A project's own mode word** beside `ensure`, `verify` and `try`. *My call: yes* (principle 22). It names one of the failure behaviours of `src/steps/modes.ts`, and the 16 patterns read the grammar's mode words.

**Before the rest of phase 2, and phase 8**

19. **`phrases` and the coverage map from each template's and word's own example.** *My call: yes.* The count then shows the words no test covers, which is the true count.
20. **The guide's grammar and blocks chapters generated.** *My call: yes,* shaped as a short index, then a group, then one item, so an agent never loads the whole grammar at once.
21. **The Workbench's lists into the program.** *My call: blocks, styles and commands yes.* The gallery is generated, so it has no list to move. Tutorials are writing, not definitions: they stay written by hand, in a data file the program serves.
22. **Colours.** *My call: split meaning from paint.* The program says which role a word or a block has and names the roles. One style sheet holds the colour of each role as a variable, and you judge it by eye. No colour value stays in a page script (the audit counts 76).

**Any time: the documents and house rules**

23. **The review folder and the call log.** `AGENTS.md` says neither exists. *My call: when a roadmap is locked into `docs/plan.md`, the reports it used are deleted, this one too;* Git keeps them. The judgment calls this research overturns or overtakes are deleted now, and a build lists a new call as one line.
24. **`AGENTS.md` and the board's README are yours.** *My call: fix the two stale pointers* (`<customer.name>`, the design file) *and swap the 5 KB list of operations for a pointer to `ops`.*
25. **Business entities in the Workbench.** *My call: an Entries view filtered to entities* (phase 7), not a page of its own.
26. **The talk on placeholders beyond values.** *My call: hold it after phase 1.* The tags decide what a slot such as `@typeable: {{x}}` can ask for.

## Not covered here

The e2e suites and anything on Windows; the Workbench's look; the capture report's timings, which are quoted and not taken again; whether the pairs of call 8 can disagree today; what finding 12 is.
