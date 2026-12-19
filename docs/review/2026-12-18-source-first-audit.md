# Source first: the audit of the whole repo (principle 25)

Dan, 2026-12-17 15:13 (the second research prompt of `docs/plan.md`) and 2026-12-18 (every word says once the tag it needs): the core logic and the grammar are the master; everything that shows, offers, checks or writes them reads them from there, the meta level included. This page audits the whole repo against that, starting from `docs/review/2026-12-17-one-master-audit.md`. Research only: nothing but this file was changed.

How it was searched: main at `98d3aca` (2026-12-18 03:20). The masters were read first (`src/backbone/definitions.ts`, the lexicon, the catalog, the template module, the settings, the registry), then every module, the Workbench's pages, the guide, the docs, the examples and the tests. Every count below was measured by running the program (`grammar.read`, `grammar.words`, `hints`, `sentence.fits`, the loaders) or a short script that compares a list with the grammar in force; none is an estimate. A form called "refused" was given to `grammar.read` and refused.

Sizes: S is under a day of a build chat; M one build session; L several sessions; XL a phase of its own with a design step first.

## The short answer

- The grammar is the one reader of a step, and most of what the Workbench offers now comes from it. Behind the reader, though, the runner still works on a plan written in its own words (57 verb names, 12 comparison codes, a table of 44 verb rows); three writers and a fourth that corrects them turn that plan back into words, and 37 patterns in 13 files name the grammar's words themselves. That plan is the largest second copy left, and most old forms that survive do so because it or its writers still carry them (finding 1).
- States are the weakest fact in the program: one state is listed in up to five places and detected in four engines, and no list is the grammar's. A project's own state cannot be given a meaning at all (finding 2). Moving states onto tags, as Dan asked, removes three of the five lists (the section on tags).
- Each setting is stated four to six times (finding 3). The blocks of the spec shape, the block catalog, the styles and the commands have no description in the program: their master is a page script (findings 5 and 6).
- The grammar card, the word list, the operations and the reference pages are generated. The guide's grammar chapter and the `phrases` list are kept by hand, and both have drifted (finding 9).
- Eight defects were found on the way, two of them real bugs. They are listed first, since they show what a second copy costs.

## What the copies cost today

Each was checked by running the program.

1. **The table block writes a step the grammar refuses.** With "to the test", "to the run" or "to the parent step" chosen, `src/workbench/spec.ts` writes `save "{{table}}" as "users" to the test`: the save place after the name, and "the parent step" for what the grammar calls `to the parent`. The block keeps its own wording of the save places (`src/workbench/spec.ts:559` and `:1497`, the dropdown in `src/workbench/site/blocks.js:208`). Only the default (this step) reads, and no test saves a table anywhere else.
2. **`dismiss` loses its tag.** `dismiss the "Name" Textbox` gets no hint, while `sentence.fits` greys `dismiss` for a Textbox. The hint goes through the runner's verb `dialog`, which stands for both `accept` and `dismiss`, and `src/steps/tags.ts` takes a need only when every word of a runner verb has it. Two answers to one question.
3. **The check phrase's claim menu** is built from `CHECK_STATES` in `src/steps/grammar.ts`, cut to its first 24 (`src/workbench/site/sentence.js:93`). It offers `is on`, `is off`, `is in error` and `is not required`, which the grammar refuses (they land under "not here"), and it cannot offer 21 of the grammar's 41 states (`present`, `blank`, `busy`, `current`, `pressed`, `minimized`, `passed` …).
4. **A project's own state cannot be defined.** The guide's own example of a project word is the state `archived`. The grammar reads it, but a type that says how it shows (`states: { archived: … }`) is refused as it loads ("unknown state slot"), and so is one that lists it under `accepts`. The same happens for the shipped states `hidden` and `read-only`. The loader checks against a hand list (`STATE_SLOTS` in `src/describe/states.ts`, 28 of the 41).
5. **The guide teaches three forms the grammar refuses**: `under the "Ads" Heading, …`, `the Row with every Checkbox checked` and `Row with no Cells checked` (`guide/writing.md`). The leftover check reads only whole sentences given to a `pb` call, so a fragment in backticks is never read.
6. **The spell check knows words the grammar does not**: `softly`, `unless`, `while`, `my`, `me`, `way`, `ms` (its own list in the page script `wordcheck.js`), and `on`, `off` (fed from `CHECK_STATES`, `src/workbench/site/app.js:1416`). A typed `softly` is never flagged.
7. **`phrases`**, the first tool the guide names for writing a test ("every sentence form"), is a hand table of 165 lines. All 165 read, but of the grammar's 225 words that are neither element types nor value types, 122 appear in none of them by a word search (`try`, `some`, `near`, `between`, `loosely`, `to the parent`, every measure …). The coverage map's "Phrase forms tested: 69 of 69" counts that table, not the grammar's 149 templates.
8. **Two labels for one thing**: five of the eight section titles in `src/workbench/site/app.js` (`SECTION_TITLES`) differ from the registry's labels for the same kinds ("Keyboard shortcuts" and "Shortcuts", "Icon names" and "Icons" …).

## The 2026-12-17 audit's six items, as they stand

All six are still open. What this audit adds to each:

| Item | Still there | Added here |
| --- | --- | --- |
| 1. The reference language, read twice | yes | 63 places in 25 files outside the template module detect `{{` themselves; two more readers in the pages; dead pipe code (finding 7) |
| 2. The writer | yes | it is three writers and a plan vocabulary, not one file (finding 1) |
| 3. The rest of the settings check | yes | the whole settings file is four tables and a check (finding 3) |
| 4. Quote kinds (`QUOTES` in `sentence.js`) | yes | the same three quote pairs are also in `QUOTED` there and in the describe reader's `tokenize` |
| 5. The describe module's own reader | yes | 14 forms only it reads (the table of old forms) |
| 6. Mouse paths | yes | the three names are written out 7 times in 5 files, beside `MOUSE_PATHS` and `PATH_ADVERBS` |

## Findings, largest first

### 1. The runner's plan is a second language (XL)

**What is kept twice.** The grammar reads a line into a reading. `src/steps/bind.ts` (2,722 lines) then turns the reading into a plan (`StepAction`, 314 lines of fields in `src/steps/grammar.ts`), and the runner, the hints, the tag check, the recorder and the Workbench work on the plan. The plan has its own vocabulary:

- `Verb`: 57 names. Some rename a grammar word (`dblclick` for `double-click`, `overwrite` for `set`, `assert` for a check), some fold several words into one (`dialog`, `mouse`, `browser`), and `check` and `uncheck` have no word in the grammar at all (no line leads to them).
- `CheckOp`: 12 codes (`gt`, `gte`, `starts`, `matches` …) for the comparing words. The same codes are in `ORDER_OPS` (`src/lexicon/evaluate.ts`), in `OPS` (`src/steps/grammar.ts`), and as the keys of a type's comparison part (`WORD_SLOTS` in `src/describe/categories.ts` and `WORD_MATCHES` in `src/describe/typeparts.ts`: one list, twice in one module, and a third time as a type in `src/steps/run.ts:468`).
- The stored ways of comparing (`ignore-case`, `exact`, `letters`, `alphabetical`), mapped back to adverbs by `MODE_ADVERB` in `src/steps/adverbs.ts`.
- `VERBS`: 44 rows of words, slots, drivers and an example. Of its 56 words, 20 are not verbs of the grammar: seven are refused outright (`click on`, `double click`, `right click`, `reload`, `refresh the page`, `wait up to`, `set the browser's`), the rest are mode words, relations, or a verb with its link word. 40 verbs of the grammar are not in it.
- `PHRASES`, `VERB_RESULT`, `CHECK_STATES`, `SAVE_TARGETS`, `SYMBOLS`, all served by `phrases.schema`. No page reads `saveTargets` or `symbols`.

Writing a plan back takes three writers and a fourth that corrects them: `formatDescription` (`src/describe/parse.ts`), the tree writer (`src/lexicon/tree.ts`), `writeAction` (`src/steps/grammar.ts`, 347 lines) and `src/steps/write.ts` (905 lines), whose `modern`, `adverbs`, `relatives`, `everyNotAll`, `capitals` and `noTests` rewrite the other three's wording with patterns until the grammar reads it (`where the identifier is …` into `with an identifier equaling …`, `attribute "href"` into `"href" attribute`, a comparing adverb from after the value to before the verb, `parent group` into `Parent of the Group`). Ten comments in `src/steps/bind.ts` say a field is shaped as the reader before the grammar gave it.

Around the plan, the runner keeps facts about words as 15 name lists: `INPUT_VERBS`, `ELEMENT_VERBS`, `GESTURE_VERBS`, `VALUE_VERBS`, `TEXT_VERBS`, `PAGE_VERBS`, `PRESENCE_CHECKS`, `OUTCOME_STATE` and one unnamed list in `src/steps/run.ts`; `SHOWN_STATES` in `src/steps/predicate.ts`; four in `src/steps/bind.ts` (two of value states, the log words, the run words); `VALUE_VERBS` in `src/workbench/makeinto.ts`. A project's own verb (principle 22) can be in none of them.

And 37 patterns in 13 files name the grammar's words themselves, 12 of them in the writer; 16 name the mode words (`ensure|verify|try`), which the grammar says a project may add to.

**The master.** The grammar's words and templates, and the reading.

**How the representations read it.** In three slices, each useful alone:

- a. (S) Delete what is already dead or served by the grammar: `SAVE_TARGETS`, `SYMBOLS`, `CHECK_STATES` (the menu and the spell check read the grammar's states), `OPS` (the claim menu reads the claim verbs and order words with their forms, which the schema already serves), `PHRASES` (the templates' and words' own examples), the refused words in `VERBS`.
- b. (L) The plan keeps the grammar's own names: a verb is its word's key, a comparison its word, a way of comparing its adverb. What the runner does for a verb hangs off the word, as a meaning does for a comparing word and a verb way does for a profile; the binder is already keyed by the word (`defineBinder` in `src/steps/bind.ts`), and only then renames it. The 15 name lists become tags the words carry (the section on tags). The patterns ask the grammar for the words of a kind.
- c. (XL) One writer: the plan keeps the reading it came from, and a changed plan is written by the templates that read it. The design question of the 2026-12-17 audit stands (how a plan the runner changed maps back onto its reading). When it is built, the tree writer, `writeAction`, `formatDescription` and `write.ts` go.

**What to add to the master.** On a verb: what its action gives back (`VERB_RESULT`), where it runs (browser, desktop: today `VerbSig.drivers`), and for an outcome verb the state it ends in (`OUTCOME_STATE`). On the registry: the fields of a step's record and the error kinds (`RECORD_BASE`, `ERROR_KINDS`), which are definitions with help texts and no entry.

### 2. States: one word, five lists, four engines (L)

**What is kept twice.** The grammar has 41 state words, each with its explanation, an example and a group. Beside it:

| List | Where | Against the grammar's 41 |
| --- | --- | --- |
| `CHECK_STATES` | `src/steps/grammar.ts` | 33: four the grammar refuses, 12 missing |
| `STATE_SLOTS` (what a type may define or accept) | `src/describe/states.ts` | 28: 13 missing |
| `STATES` and `OPPOSITE` (the describe reader) | `src/describe/parse.ts` | 28: 13 missing; 9 opposites |
| `NEW_STATES` (how a state shows, as a table) | `src/describe/states.ts` | 13, with the other words `in error`, `not required`, `has a value` |
| a type's `accepts.states` | each type | no shipped type has one |

How a state is detected is written four times: a switch in `src/steps/run.ts` (from line 2880) for the live page, a switch in `src/steps/pagequery.ts:333` for the in-page filter, `statesOf` in `src/snapshot/roles.ts` for a snapshot (it also gives `open`, `closed` and `readonly`, which are no words of the grammar), and the table for the 13. Which roles show `unchecked` or `collapsed` is a rule of its own in `src/snapshot/outline.ts:129`. The key of `read-only` under the hood is `readonly` (`src/describe/parse.ts:271`, `src/steps/lexrun.ts:164`).

**The master.** The grammar's state words say that a state exists, what it is, its opposite and the tag it needs. One table says how each shows, for all 41: the table `src/describe/states.ts` has for 13, grown to all, with a row's page selector, in-page check and snapshot rule.

**How the representations read it.** The four engines read the table; a type's `states` part takes any state word in force; the Workbench's menus, the spell check and the describe reader read the grammar's states; `STATE_SLOTS`, `STATES`, `OPPOSITE` and `CHECK_STATES` go.

**What to add to the master.** `opposite` and `needs` on a state word; `state` among the kinds a project's `meanings` may define (`src/lexicon/definitions.ts` takes modifier, coupling, quantifier and acting), so a project's state has somewhere to say what it means.

### 3. Settings: every setting four to six times (L)

`src/settings/settings.ts` (2,393 lines) states a setting in the `Settings` type (with its choices), in `SETTINGS_DEFAULTS` (57 keys), in `SETTINGS_DEFS` (72: explanation and example), in `SETTING_ROWS` (74: label, kind or choices, group), in the check (a ladder from line 1214 with its own lists: which keys are numbers, `RULES`, `HEALTH_KINDS`, `HOOK_KEYS`), in `RUN_WIDE`, and in the merge. `emptyEvery` is at lines 68, 512, 613 and 2328. The three tables do not hold the same keys.

**The master to make.** One table, a row per setting: key, explanation, example, label, group, the kind of value or its choices or (for a map) the shape of a value, the default, whether it is run-wide, how a block's value joins the one above. The type, the defaults, the check, the panel, the reference page and the environment names are read from it. `guide/writing.md` lists the run-wide settings by hand; it reads the table too. This is item 3 of the 2026-12-17 audit, wider than it was drawn there.

### 4. The describe module's reader, and what only it reads (L, locked)

Locked to fold into the grammar (`docs/open-items.md`). Ten files outside the module use its reader or its writer: the snapshot's queries, which the agents' `find` runs on (`src/snapshot/query.ts`, `src/snapshot/select.ts`), the live page's (`src/steps/pagequery.ts`), the runner, the Workbench and the dashboard (`src/dashboard/query.ts`). It keeps its own `STATES`, `OPPOSITE`, `ORDINAL_WORDS`, `REL_WORDS` and quote kinds. The 14 forms it reads and the grammar refuses are in the table of old forms. Two things the grammar reads and binds today that `docs/open-items.md` still lists as missing: a state as a filter (`the Links that are not displayed`) and a quoted text after `after` (`after "Billing"`); `near "Email"` is still refused.

### 5. The blocks of the spec shape have no description in the program (M to L)

A test, a group of tests, a step group, a log block, a repeat, a lock, a table, a call, an if and a loop in code, a flow, a parked block and the rest: 16 kinds in the spec model. What each is made of is written in the reader and the writer of `src/workbench/spec.ts` (1,788 lines), again in the Blockly definitions of `src/workbench/site/blocks.js` with their colours (`COLORS`) and help (`BLOCK_HELP`), a second help line in the block catalog (`src/workbench/tables.ts`), a third in `guide/blocks.md`, and in lists of block types (`BLOCK_GROUPS_` in `profiles.js`; `FILE_BLOCKS` and `SETTINGS_BLOCKS` in `app.js`; `STEP_TYPES` in `picture.js`). Defect 1 lives here: the table block's save place is a part whose choices are the grammar's save words, written out by hand in two files.

**The master to make.** One table of structures, as `TYPE_PARTS` is for an element type: each structure with the library call it writes, its parts (key, kind, choices, label), its explanation, an example and its group. The spec reader and writer, the Blockly blocks, the block catalog and the guide's page read it; a part whose choices are words of the grammar names their kind and never lists them.

### 6. The Workbench's own tables (M)

Five lists are masters that live in page scripts: the block catalog, the style dictionary (`styles.js`), the tutorials (`tutorials.js`) and the gallery (`gallery.js`), which the server reads by running the script, and the commands (`commands.js`). Each is a single copy, but the direction is the reverse of principle 25, and none is an entry of the registry. They move into the program as tables the page is served, and become kinds of the registry (block, style, command, tutorial, example).

The pages also keep facts the program states or should state:

- `profiles.js`: `SHAPE` (what a definition of each of 14 kinds is made of, as a JSON line written by hand: the meta level in the editor), `NOT_WORDS`, `NEVER_OFF`, `NO_NEW` (lists of kinds), `BLOCK_OF` (which block a kind's words make), `DEFINE_KINDS`, `MARK` and `MARK_TIP`.
- `app.js`: `KIND_HELP` and `OPTION_HELP` (what each kind of reference and each of its options is: help for the reference language, which `src/template/reference.ts` reads but does not explain), `SECTION_TITLES`.
- `sentence.js`: `HUE`, `KIND_NAME`, the claim menu (defect 3), `with`, `without`, `containing` as filter words (`without` is refused), `1st` to `5th`, the starter line of each new phrase.
- `blocks.js`: `WHEN_UNITS` (three units with their milliseconds, beside the grammar's unit words), `PILL_COLORS`. `look.js`: `REGION`, `REGION_NAME`. `projectview.js`: `KIND_LABEL`.
- Colours: 76 colour values in the page scripts and 237 in the style sheets; the role colours are also described in prose in `guide/blocks.md` and in the style dictionary. No table says which role has which colour.

The definitions operations (`src/workbench/defsops.ts`) write and switch off each kind through a ladder of `if (kind === …)`. For kinds other than element types and value types, what a definition is made of is therefore in three places: the kind's loader, that ladder and `SHAPE`. The master to make: each kind of the registry carries its parts, as element types and value types do, so the editor's form and `defs.add` read one description and a new kind needs no change in the editor.

### 7. The reference language (M)

Item 1 of the 2026-12-17 audit, and around it:

- 63 places in 25 files outside the template module detect a reference with a pattern or `includes('{{')` of their own (`src/steps/run.ts` and `src/steps/write.ts` 10 each). The template module's `scan` knows what the others do not: a reference with a space just inside a brace is plain text, and a tagged literal hides what is in it.
- `src/workbench/site/refs.js` reads `{{ name | filter }}`: spaces inside the braces and a pipe, both of which the template module refuses. `sentence.js` has a third pattern.
- Pipes are gone, but `splitPipes` and `parseFilter` are still exported from `src/template/parse.ts` and used nowhere, and `Expr` keeps `piped`.
- `[[text]]`, "a live value around plain text", is read in 12 places (`src/template/reference.ts:231`, seven strips in `src/steps/run.ts`, `write.ts`, `grammar.ts`, `makeinto.ts`, the pills). The guide never names it and it is no entry of the registry. A question for Dan.
- The layers a reference may be pinned to (`LAYERS` in `src/template/expr.ts`) are written out again in `src/template/resolve.ts:456` and as a type in `src/steps/grammar.ts:305`.

### 8. The registry does not hold everything that is part of the program (M)

`grammar.words` is "the one place to ask what exists". It has no entry for: the reserved values (`$BROWSER`, `$INITIATOR`), the template functions (`$default`, `$required`; their help is `FUNCTION_HELP`), the sources (`env:`, `secret:`, `file:`), the kinds of hint (their own `hints --kinds`), the kinds of query operand (`OPERANDS` in the select module has an explanation and an example for each), the error codes, the attention rules (their own `attention.rules`), and the Workbench's five lists of finding 6. Each already has a name and an explanation somewhere, so each is a kind to add, not text to write.

Three vocabularies name the kinds of word: the grammar's (`adverb`, `claimverb`, `mode`), the lexicon's for what a word means (`modifier`, `coupling`, `acting`), and the registry's. A project's own way of comparing is defined twice for that reason: an adverb in its grammar and a `modifier` of the same name in code.

### 9. Writing kept by hand that the program could write (M)

| What an agent or a person reads | Today | From the program |
| --- | --- | --- |
| `grammar.card`, `grammar.words`, `ops`, the guide's `operations` chapter, `docs/reference/` (but the math page) | generated | |
| `guide/writing.md` (17 KB: the grammar in prose) | by hand; three refused forms | a short frame by hand; a section per word kind from the registry (explanation and example of each word). A rule now in prose (`every` on nothing fails) goes onto the word's or the setting's explanation |
| `guide/blocks.md` | by hand | from the table of structures (finding 5) |
| `guide/tools.md` (what each tool returns and the call that comes next) | by hand | add `next` and a layer to an operation's definition |
| `phrases` | a hand table of 165 lines | each template's and word's own example |
| The coverage map's phrase forms | counts the hand table | counts templates and words |
| The examples gallery | four hand examples in a page script | every word and template has an example line; the gallery adds the small page it runs on. A word's example then has to run on that page, which is one more thing an example is checked for |
| The table of tests in `examples/consumer/README.md` | by hand | each test file's first comment |
| The 28 module READMEs (123 KB), their file tables and command lists | by hand | the command lists are `ops <group>`; the rest stays by hand |
| `MCP_INSTRUCTIONS` and `CORE_TOOLS` (`src/mcp/server.ts`), `OP_GROUPS` (`src/cli/ops.ts`) | lists of operation names | an operation says its group and whether it is a core tool where it is defined; a group's summary is written once and never names operations |
| AGENTS.md's working rules (some 80 operations described in two bullets) | by hand | Dan's file: a pointer to `ops` would do |

The guide names 154 flags after an operation; all 154 exist today (checked by a script). No test checks them, only that the named tools exist.

### 10. Word forms are made in four places (S to M)

`src/backbone/language.ts` makes a word's forms from its key (`sForm`, `ingForm`, `pastForm`, its own short lists of doubles and irregulars). `src/lexicon/forms.ts` is a dictionary of plurals and verb forms (it holds `check`, `uncheck`, `match`, `type`, which are no verbs of the grammar). `agree` in `src/steps/grammar.ts` makes the third person again, and the catalog keeps each type's plural. The master is the grammar's forms (a word gives a form by hand when the rule would get it wrong); the dictionary stays only as the editor's guess for a word a project has not confirmed, which is what `docs/principles.md` says it is for.

### 11. Where the step sentences of a file are (S to M)

Nine patterns in five files find the `pb` calls in a file's text (`src/workbench/spec.ts` three, `src/workbench/ops.ts` three, `src/config/runner.ts`, `src/cli/coverage.ts`, `src/steps/specnest.ts`), beside two readers that parse the file (`src/workbench/spec.ts`, `scripts/check-leftovers.ts`) and the upgrade check's pattern for type names (`src/steps/upgrade.ts`). The master is the spec reader's `stepsInScope`; it sits in the Workbench module, so a reader the library needs has to move below it.

### 12. The type names are copied into the grammar (S)

`src/backbone/types.ts` is a copy of the catalog's 122 type names, with their plurals and other names, kept in step by `src/backbone/catalog.test.ts`, so that the backbone reads nothing of the running project. The steps module already puts the two together for a project (`src/steps/core.ts`); the shipped proof can take the names the same way, and the copy and its test go. The copy leaves out one name on purpose: the catalog has `Sort Button` as a type and also as another name of `Sort Control`, which "one name, one meaning" refuses. It is to be settled in the catalog (a question for Dan).

### 13. Small copies (S each)

- Mouse paths: 7 written-out unions, `MOUSE_PATHS`, `PATH_ADVERBS` (item 6 of the 2026-12-17 audit).
- The driver's actions: the type `ActionName`, the set `HUMAN_ACTIONS` and the `act` operation's summary list the same 15 names (`src/driver/types.ts`).
- A tag's explanation names the words that need it ("`enter`, `paste` and `clear` need it"), which each word already says. `grammar.tags` lists the words carrying a tag but neither the words needing it nor the types carrying it: it can give all three, and the explanation drops its list.
- `LOOK_TAGS` gives `quiet` and `repeats` to words by a list of names at the end of the definitions; the tag belongs on each word's own line.
- `src/steps/tags.ts` holds two rules of its own: any written text counts as `sized`, and a thing is read by putting `hover over` in front of it.
- Tests that restate a list: `src/lexicon/order.test.ts` (which value types are `orderable` and `sized`), `src/steps/tags.test.ts` (the tag names). Few; a test of a rule on one made-up type says more.
- `src/backbone/examples.ts`: nine examples keep the wording they replaced (`was`, `why`, `ask`), and the generated page prints it. A refused line is enough.
- `src/cli/agentguide.ts`: `OLD_START`, a marker read only to replace a section written under another name.

## Old forms that a second reader keeps alive

Dan, 2026-12-17 21:45: a cleanup of all such leftovers. "Refused" means the grammar does not read it. Each goes when its reader goes; none needs a pattern check to keep it out.

| Form | Who still reads or writes it | Where it goes |
| --- | --- | --- |
| The joined variant (`searchable_Dropdown`) | the grammar's own engine (`src/backbone/engine.ts:243`), `src/steps/bind.ts:750`, `src/steps/lexrun.ts:104`, the describe reader and writer (`src/describe/parse.ts:309` and `:432`), the upgrade check's pattern (`src/steps/upgrade.ts:120`); comments in `src/describe/categories.ts` and `src/snapshot/wordsfirst.ts`; tests in `src/steps/core.test.ts`, `src/steps/pagetypes.e2e.ts` and `src/steps/upgrade.test.ts` | deleted in all six places; it still reads and binds today, the engine included |
| `second` … `tenth` (refused) | the describe reader (`ORDINAL_WORDS`) | with the fold: `2nd` |
| `all Buttons`, `exactly 2 Buttons` in an action (refused) | the describe reader; `everyNotAll` in the writer undoes the first | with the fold |
| `inside`, `within`, `next to`, `under`, `following`, `preceding` (refused) | the describe reader (`REL_WORDS`); the writer's patterns name `under` | with the fold |
| `where the query is "css=…"` (refused) | the describe reader and its writer | with the fold (a named selector, `the @checkout.save`, reads today) |
| `group`, `parent group`, `grandparent group`, `the parent Section`, `the item of …` (refused) | the describe reader; `relatives` in the writer turns them into `Parent of`, `Group`, `Item of` | with the fold: the types `Group`, `Parent`, `Item` |
| Curly quotes (refused) | the describe reader's `tokenize`, `QUOTES` and `QUOTED` in `sentence.js` | with the quote kinds |
| `@checkout.save` with no article (refused) | the describe reader | with the fold |
| A name after the type (`the Dropdown with the Selection "France"`) (refused) | the describe reader | with the fold |
| `on`, `off`, `in error`, `not required` (refused); `has a value` | `CHECK_STATES`; the other words of `NEW_STATES` | finding 2 |
| `click on`, `double click`, `right click`, `reload`, `refresh the page`, `wait up to`, `set the browser's …` (refused) | `VERBS`; `writeAction` still writes the last | finding 1a |
| `to the parent step`, `to the override`; the separator ` _ ` (refused) | `SAVE_TARGETS`, `SYMBOLS`, the table block | finding 1a; defect 1 |
| The runner verbs `check` and `uncheck` | the `Verb` type, cases in `src/steps/run.ts` and `src/steps/ondriver.ts`; `src/workbench/collab.ts` says they are no verbs | finding 1b (the driver's own actions of those names stay: they are the driver's) |
| `where the identifier is …`, `attribute "href"`, a comparing adverb after the value, `none of "A" "B"`, `the URL` | the tree writer writes them; `modern` and `adverbs` in the writer rewrite them | finding 1c |
| `with every Checkbox checked` (refused) | the plan's in-chain test; `noTests` rewrites it; the guide still teaches it | finding 1c; the guide's line now |
| A pipe in a reference; spaces inside the braces | `refs.js`; `splitPipes`, `parseFilter`, `piped` (unused) | deleted now |
| `[[text]]` | 12 places (finding 7) | Dan's call |
| `softly`, `unless`, `while` … | the spell check's own list; comments in `src/steps/outcome.ts`, `src/steps/run.ts` and `src/workbench/spec.ts` that name `softly` sentences | the list goes (the grammar's spellings are already served); the comments are rewritten |
| `readonly` for `read-only`; the codes `gt`, `starts` …; `ignore-case`, `letters` | the plan and three tables | finding 1b |
| The name `NEW_STATES` and the split it marks | half the states in a table, half in switches | finding 2 |

## Every word says once the tag it needs

**Today.** A word may carry tags (`quiet`, `repeats`, `reserved`, `metadata`). A verb and an order word may need one (`needs`: `drag` needs `draggable`, `greater than` needs `orderable`), and an adverb may supply one (`alphabetically` gives text `orderable`). Element types and value types carry tags. A missing tag is a hint and a grey menu item; a run is never changed. States need nothing: the type's side is its `accepts` list, which no shipped type has. The claim verbs and the relations need nothing.

**One rule.** `needs` is a field of every word, and what it is checked against is what the word is said of: a verb, the thing it acts on; a state, the thing or value it is claimed of; a comparing word, what stands on its left (its type, or its value type when it is a value); an adverb, the word it stands before, by that word's own tags. One function answers "does this word fit here", on the reading, with no step through the runner's verbs (which is where defect 2 comes from). `sentence.fits` already answers both ways for verbs; it answers for every kind.

**States onto tags.** Each tag groups two or more words; 20 states need nothing, since they can be asked of anything.

| Tag | Words that need it | Carried by |
| --- | --- | --- |
| `expandable` (there) | `expand`, `collapse`; the states `expanded`, `collapsed` | as today |
| `typeable` (there) | `enter`, `paste`, `clear`; `editable`, `read-only` | as today |
| `settable` (there) | `set`; `required`, `optional`, `valid`, `invalid` | as today |
| `checkable` (new) | `checked`, `unchecked` | Checkbox, Radio, Switch, Toggle; a Menu Item, Row or Tree Item by a variant |
| `selectable` (new) | `selected`, `unselected` | Option, Tab, Row, Item, List Item, Tree Item, Cell, Radio |
| `pressable` (new) | `pressed`, `unpressed` | Toggle; a Button by a variant |
| `windowed` (new) | `minimize`, `maximize` (they need nothing today); `minimized`, `maximized` | Window, App, Browser |
| `runnable` (new) | `running`, `finished`, `passed`, `failed` | Step |
| `pictured` (new) | `alike`; the value type `likeness` | Clip, Frozen Page |

No tag: `visible`, `displayed`, `invisible`, `hidden`, `present`, `enabled`, `disabled`, `focused`, `inert`, `interactive`, `busy`, `current`, `empty`, `filled`, `blank`, and the value states `true`, `false`, `truthy`, `falsy`, `resolved`.

A tag on a type says the question makes sense for the type, never that it holds for an element (principles: a profile says what an element is, never its state). So the shipped tagging can be generous: a tag missing only greys and hints.

What goes with the move: a type's `accepts` list (the part `acceptsStates` in `src/describe/typeparts.ts`, its check in `src/describe/categories.ts`, its branch in `src/steps/hints.ts`), `STATE_SLOTS` as the list of what a type may accept, `OUTCOME_NEEDS` (a need is written on the word's own line), and the role lists in `src/snapshot/outline.ts` and `src/snapshot/roles.ts` that say which controls show `unchecked` (they are the `checkable` types).

**A tag also pairs words.** `expandable` holds `expand` with `expanded` and `collapse` with `collapsed`. That pairing is today the table `OUTCOME_STATE` in `src/steps/run.ts`, and "its opposite" is two more tables. On the words: a state says its `opposite`, an outcome verb says the state it ends in. The tag library can then print, for each tag, the verbs, their end states and the opposites, and the editor can offer "collapse it" on an expanded thing from the same line.

**Comparing words onto tags.**

- Order words are done. One rule to move: plain text counts as `sized` by a line of code in `src/steps/tags.ts`. The fact belongs on the master: the value types' root (unnamed today) carries `sized`.
- `contains`, `starts with`, `ends with` read what is on their left as text or as a list, as `longer than` does: they need `sized`. Written out, only a bare number on the left would be hinted (`40 contains 4`), with the fix `40 text contains 4`. A question for Dan, since it adds a hint where there is none.
- `near`, `above`, `below`, `left of`, `right of`, `overlaps` need a place on the screen: a new tag `placed`, carried by every type found on a page or a desktop, and not by the data types or by values. It replaces a type's flag `data`, which says the same thing the other way round. `before` and `after` need nothing (order on the page or in a list, as Dan settled). `between` takes two things or two values: it needs `placed` for things and `orderable` for values, the one case where the need goes by what the word holds, as a meaning's `holds` does already.
- `equals`, `is`, `with`, `exists`, `in`, `of`, `from`, `for` need nothing.
- Comparing adverbs keep `appliesTo` (where they stand). An adverb that only makes sense with one family of words (`straight`, `horizontally`, `vertically` with a verb that moves the mouse) needs a tag carried by that verb.

**Tags a word carries: the 15 lists.** A word's `group` (input, outcome, presence, value, place, order …) is already a grouping written on the word. The runner's name lists say the same kind of thing in code: gives input to an element, types text, works the page, asks about presence. One mechanism covers both: a word carries tags, a project gives its own words the same tags in its grammar (`tagged`, as for `quiet`), and the runner asks for the words carrying a tag. `group` becomes the first of a word's tags, and the lists go.

**Size.** M: some 30 lines on words, tags on some 40 shipped types, `src/steps/tags.ts` made general, four things deleted. Tags do not move the proof's hash.

## The tree of the word kinds, from the grammar

`docs/open-items.md` holds, for the slot kinds (`~verb`, `~any`), that a tree of the word kinds comes from this research and is not invented. It can be read from the templates: a kind sits under what its words build (`makes`), which the lookup already prints as "built by".

| What is built | Kinds whose words build it |
| --- | --- |
| An action | verb, adverb |
| A claim or a filter | state, claim verb, relation, order (with `is`, `does`, `not` and an adverb) |
| How many and which | article, quantifier, order (its count form), position |
| What a thing or a value is | element type, value type |
| An amount | unit, measure |
| An option of a step | save, run, end and track options |
| The frame of a step | mode, actor, condition |
| Structure | `is`, `does`, `it` |

So a slot may name a kind (`~verb`) or what is built (`~claim` for any state, claim verb, relation or order word), and both come from one function over the templates. Nothing has to be listed by hand, and a project's own kind takes its place by the templates it fills.

## An order to build in

1. Now, each S: the two bugs (the table block's wording from the grammar's save words; the tag check on the reading), the dead tables of finding 1a, the pipe code, `refs.js`, the spell check's list, the guide's three fragments, the examples' `was` notes.
2. Tags for states and comparing words (M), with the state table for all 41 and `state` as a meaning a project can define (finding 2). It fixes defect 4 and removes three lists.
3. Settings as one table (L). Independent of the rest.
4. The describe fold (L), already locked behind `defineStep`.
5. The registry's missing kinds, each kind's parts, and the Workbench's tables into the program (findings 5, 6, 8), then the generated guide chapters (finding 9).
6. The plan in the grammar's own names (1b), then one writer (1c), after its design step with Dan.
7. The reference language (finding 7) and the small copies, when their files are next touched.

## Questions only Dan can answer

1. **When a word's tag is missing** (`drag` a Textbox, a Heading `is checked`): stay a hint and a grey menu item, or be refused when saved? Principle 24 says a line that breaks the grammar cannot be built; but `Element` and a project's first rough types carry no tag, so refusing would stop lines that work. I would keep the hint and the grey item, and never fail a run for it.
2. **The six new tags and their names** (`checkable`, `selectable`, `pressable`, `windowed`, `runnable`, `pictured`), and `required`, `optional`, `valid`, `invalid` under `settable`, `editable` and `read-only` under `typeable`: is that the grouping you want?
3. **Once states are on tags, does a type's own `accepts` list go?** I would delete it: one way to say what a type takes.
4. **Should `contains`, `starts with` and `ends with` need `sized`**, and the place words need a new tag `placed` that replaces a type's `data` flag? I would do both.
5. **`[[text]]`**, a live value around plain text: is it still a form? It is read in 12 places, and neither the guide nor the registry knows it. Keep it (then it gets one reader and an entry) or delete it.
6. **The runner's own verb names** (`dblclick`, `overwrite`, `assert` …): may they go, so the plan is written in the grammar's words? It is the largest change here (finding 1b and 1c) and the one that ends most old forms. The alternative is to stop at one writer and leave the runner's names.
7. **`phrases` and the coverage map**: replace the hand table with each template's and word's own example, and count templates and words? The count will then show words with no test.
8. **The guide's grammar and blocks chapters**: generate them from the registry, as `operations` is, with only a short frame written by hand?
9. **The Workbench's lists in page scripts** (blocks, styles, commands, tutorials, gallery): move them into the program and into the registry as kinds?
10. **Colours**: one table in the program of which role has which colour (the style sheets and the guide read it), or do colours stay in the style sheets as look only, which you judge by eye?
11. **`Sort Button`** is a type and also another name of `Sort Control`. Which one keeps the name?
12. **May a project add its own mode word** beside `ensure`, `verify` and `try`? The grammar's kind allows it; 16 patterns assume those three. If yes they read the grammar; if no, the three are marked fixed and the patterns may stay until the writer goes.
