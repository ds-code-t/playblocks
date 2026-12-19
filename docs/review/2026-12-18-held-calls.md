# Held calls and what to check, from the 2026-12-18 talk

Dan and the chat research-roadmap-1218 (later research-held-1218), 2026-12-18. These are Dan's answers on items of `docs/review/2026-12-18-build-roadmap.md` and what came up around them. **They are held, not locked**: nothing here goes into `docs/plan.md`, `docs/open-items.md` or `docs/principles.md` until Dan says to lock it. The second part lists what must be checked on main before or while each is built.

Main at `c6db35b`. "Reads" means `grammar.read` reads the line today; that says nothing about what it does when run.

## Held

### Principles

1. **Every block is drawn from its one definition in the program.** The grammar for steps and the structures around them; each kind's own description for definitions and settings. A block never holds wording of its own and never translates. Stated once, in principle 25; principle 14 says the blocks are drawn from the grammar and points to 25.
2. **Every transformation of the source says what it adds.** Wherever the source is renamed, reshaped, copied or read again, the transformation must say what it adds; where a simpler way gives the same result, the simpler way wins. A line for principle 25.
3. **People work in blocks.** The file stays the source of truth and agents write text; the blocks are how people see and edit it. A test opens as blocks by default; the Text view is one click away.
4. **Parity is the floor for agents.** An agent may get a shortcut or a different shape, never a different answer: every way in asks the same grammar.

### The Workbench

5. **In the block view the menu is the only way in, and typing filters it.** The blocks can never build a wrong line. The Text view stays free; its mistakes are caught on save or on switching back to blocks, never left for the run.
6. **Blocks at rest read like text.** Syntax (quotes, parentheses) is hidden, styles are muted, each value keeps a faint edge; hovering names what a piece is; selecting turns it into a full block. A style of the same blocks, not a second drawing. The Text view is the stored file as it is.
7. **The spell check goes.** The grammar marks where a line stops; an unknown word in a menu's filter offers "define it".
8. **One confirmation for editing a definition in use**, for every kind: "Used in N places. Edit in place, or make a copy?" with the list, shown in the definition panel. Asked only when the definition is in use; a copy always asks for its name.

### Tags and states

9. **A word used on a type without the tag it needs is refused**, in the menu, in typed text and for agents alike (call 1 of the roadmap: refuse, not hint).
10. **The root of the element types is `Thing`**, with `Element` under it for anything that lives on a screen. The on-screen tag sits on `Element` and is the tag the place words need (`placed` in the audit). `visible`, `displayed` and the other screen states need it. A variant inherits its parent's tags and may add its own; `Element` itself carries only the on-screen tag.
11. **Every state is a definition**: one predicate used both as a filter and as a check, with a shipped default that a type, a variant, a profile or a project overrides, found nearest first. The tag says whether the question is offered; the definition says how it is answered. The four hard-coded engines and the loader's list of 28 go.

### The runner

12. **The runner uses the grammar's own words.** No verb names of its own (`dblclick`, `dialog`, `overwrite` …), no comparison codes. Words that act alike may share code; each keeps its name (call 17 of the roadmap).

### Saving and flows

13. **A plain save goes to the test.** `to the step` keeps a value in its step. History stays as it is: the latest value by name, earlier ones by index.
14. **One kind of map.** The test's map is its root block's map; a step's map is its block's.
15. **A flow sees what it is passed plus the test's map**, never the steps of its caller in between.
16. **`run "Checkout" as "checkout"` gives the flow a root map of its own under that name** in the test's map. Inside the flow, saves go there and reads look there first, then in the test's map; `to the test` saves past it. The same name twice is the same map; different names keep them apart. Each name in it keeps its history.
17. **Isolation is set by the caller**, on the run step, and inherited like a setting.
18. **Flows declare named inputs**, typed (an element type with its variants, or a value type); the call fills them by name, and the block draws a slot for each.

### Custom steps

19. **A custom step is a kind of its own**: a name, named typed inputs, a body of TypeScript. It opens no scope; its saves land where its step's would. Picked from a list, made on the spot from the block, edited in place or copied under a new name, kept in the project's blocks folder.
20. **A custom step is a real phrase**: one word, the step's name in quotes, its named inputs, so it fits wherever an action fits. The word is open (`do` stands in). Flows keep `run`.
21. **`defineStep` goes**, as locked.

### Agents

22. **Agents write freely and fix a refused line**; when unsure they ask for the toolbox (a short index, then a group, then words) or for what fits each gap of a line, and may start from a ref.
23. **Each word may list synonyms** for the hints in a refusal ("'tick' is not a word here; did you mean 'check'?"). Never used to read a line. Agents draft them; they are kept with the word, in Git.
24. **Exporting the grammar** for models that can be held to one stays an optional extra.

### Documents

25. **Anything that teaches the language is generated from the program**, or, where written by hand, every example in it (fragments too) is read by the grammar. Examples should also run (call 20 of the roadmap: generate the guide's grammar chapter).

### References in values

26. **A reference inside double quotes is part of that text**, filled when its phrase runs; its value can never break out of the quotes. Quote marks in a value stay characters. A number written there becomes its text form.
27. **`'{{x}}'` is one sealed value of whatever kind `x` turns out to be**; a kind word (`'number: {{x}}'`) names the kind. Whether a slot is text comes from the step (its quotes or its kind), never from what the value holds.
28. **A conversion inside braces is a function**: `"Due {{$date(x)}}"`. Each value type gives its function from its own definition. The clash with JSONata's own `$number` and `$string` is to be settled first.
29. **The resolve-first marker** (fill a reference before the line is read, even inside quotes) stays with the talk on placeholders.

### Value types

30. **The root of the value types is the value exactly as written.** Its name is Dan's. Text is a type under it; text-like types (account ID, email, zip code) are variants of text; numbers, dates and money sit straight under the root.
31. **Every value has an original**, exactly as it came in, never changed. **Every element has its query** (filters included, never the checks made after finding), its identity keys, the live element while it exists, and a pointer to the frame it was found in; finding it again points to the newer frame and takes its keys again; older frames stay.
32. **Variants, members and conversions are three things.** A variant is a child in the hierarchy: another form of the whole. A member is a part, named in the definition, read with a possessive in sentences (`the "Email" Textbox's label`) and with dots in expressions (`{{address.zip}}`). A conversion turns the whole into another kind.
33. **Conversion follows one fixed path down the tree**, each type from its parent. No trying, no matching by shape. A pattern only checks; a failure names the level that refused. Going up is exact.
34. **A variant stands for exactly one value of its parent.** Rounding passes (a colour to the nearest name); dropping a letter that is always the same passes; dropping a letter that tells branches apart fails, and then the letter and the number are members.
35. **Reading toward a target uses the target's own path**: the target's writings and its ancestors' are joined into one pattern for that read (built once, rebuilt when a definition on the path changes). A variant's pattern names its groups after members, which fills them. Checks a pattern cannot say (the 30th of February) are code, kept where the members are first defined.
36. **Members are views of the whole**: they may overlap, may cover the whole text as another type, and are read only when asked, unless the owner's check needs them. A member's type is read separately, so its writings never join the owner's pattern.
37. **Text is a conversion, not a member.** So are reading and writing: conversion from and to the root. `value` is a conversion too, shipped by PlayBlocks, inherited through profiles, overridable per type; for a value type it is the value itself.
38. **An element's value is read in this order**, the first that applies (not the first that holds something): what is in the field now; the accessibility value; the text drawn on the element. Never the `value` attribute, never a label beside it. If none applies, the step says it cannot tell and names what it tried; the record says which was used.
39. **A label is a member**: a label tied to it, then its name for screen readers, then a placeholder. A dropdown's shown text counts as a placeholder only when it is not one of its options; when the options are not built and nothing marks a placeholder, it cannot tell and says so.
40. **Label, error, options and the other value-type entries that are really parts of a thing become members.** A capital type and a lowercase type of the same spelling are two separate definitions that nothing links (call 8 of the roadmap: settled).
41. **Text compares by its type's definition** (Unicode normalisation, case, spaces), overridable per project, on copies made for comparing; the stored bytes never change. Locale is a setting that conversions read, not a type per country.
42. **A typed value is an object**: its members are getters worked out when read (cached if the definition says so), so `{{addressA.zip}}` is plain JSONata. Inside quotes it writes itself by its conversion to text. A save keeps the object; the run record writes its type, its original and the members the test read, and a tool rebuilds the rest from the original.
43. **Extracting needs a quantifier**: `the first zip-code in "{{address}}"`, `every zip-code in …`.
44. **A timestamp is a variant of date that names its unit** (`epoch-milliseconds`); date never reads a bare number.
45. **Dates use `before` and `after`; amounts use `greater than` and `less than`.** Each by its own tag; `greater than` does not read on dates.
46. **`plus` and `minus` build a value; `set` is the one verb that changes one.** `set "deadline" to '{{deadline}}' plus 3 days` changes the saved deadline in place; `ensure "{{shipped}}" date plus 3 days is after "{{deadline}}" date` changes nothing. Plain single quotes keep the saved value's type, so no type word is needed again. A conversion fits the same shape (`set "deadline" to '{{deadline}}' iso-date`), allowed though formatting where the value is used is the usual way. The meaning of `plus` belongs to the left side's type; plain number arithmetic stays in expressions. No step verb per operation (`add`, `subtract`).
47. **Save adds, set replaces, replace swaps pieces.** `set "total" to "5"` (target first) holds only that value, as `set` does on a field. `replace every account-id in "{{note}}" with "XXXX" as "masked"`, or `with account-number` to convert each piece; the original stays.
48. **Examples on every value type, both ways**: what should read and what it becomes, and what should be refused and at which level. Required on shipped types, optional and checked on a project's. Checked only when something they touched changes, by recording what each example touched.

### Quantifiers

49. **In an action**: `the` takes the first that fits and needs at least one; `the only` (with a number in digits) needs exactly that many; `any` takes all there are and passes on none; `every` takes all and fails on none by default, which a project can make a warning or silent; `2nd`, `last` need their element; `every 2nd` and `any 2nd` follow `every` and `any`. `a` goes.
50. **In filters and checks**, `at least 1` says one or more; `a` and `some` go. A count word never stands in front of an action: `ensure at least 3 Checkboxes, then click every Checkbox`.
51. **A thing with nothing claimed after `ensure` means it exists**; `exist` may be written. A state in front (`at least 3 checked Checkboxes`) keeps the group for `them` later.

### Removing what the grammar replaced (Dan stressed this)

54. **The joined variant form is deleted everywhere.** Code, tests, examples, guide, docs and comments, in one commit with nothing kept: no alias, no hint, no note. It keeps returning because six places still read or write it, the grammar's own engine among them, so it keeps working and every build that touches those files keeps it. Afterwards a joined name is an unknown type name like any typo.
55. **The pipe code is deleted**: the unused pipe readers in the template module and the Workbench script that still reads a pipe.
56. **The describe module's reader is deleted, not wrapped.** Find, the query language and the dashboard's search read a thing through the grammar, the one reader. Each form only the old reader takes (`near "Email"`, the ordinal words, the relation words …) becomes grammar or goes; nothing keeps a second reading. 33 files outside the module import it today, mostly for its catalog and type parts, which stay and move; only the reader goes.
57. **Two passes for every removal.**
    - *Pass 1, the build*: deletes the reader or form with every reader, writer, test, example, comment and doc line of it, in the same commit.
    - *Pass 2, a separate chat that did not do pass 1*: runs the program, not only a text search. Every way in (a step, find, a query, the dashboard's search, the Workbench's menus) must give the same reading for the grammar's own examples, and a search of the whole repo, `examples` and `guide` included, finds the removed names nowhere. Pass 2 reports to Dan before the item is struck from `docs/open-items.md`.
58. **What keeps them out afterwards is structure, not a list of banned words.** A test that names the old forms would itself be a mention. Instead, one test checks that every way in reads a thing through the same grammar function and gives the same reading; with a second reader gone, there is nothing for an old form to live in.

### Research passes, after the list of findings

59. **The grammar**: every place a word, a reading or a plan changes name or shape between the sentence and the run, and what each adds.
60. **Everything else**: the blocks outside the grammar, flows, settings, records and the composite. For the composite, a view made from the one stored source when asked is the design; a stored view that can drift is the fault.

### The level, settings and definitions

61. **One setting for how far PlayBlocks may reach into the app**, with four values (outside, isolated, in the page, anything), inherited and pinned like any setting. Every part declares the level it needs, future features included; a step that needs more than the level in force fails and says why; each step records its level. `intrusiveness: { never: true }` becomes the lowest level, pinned.
62. **What PlayBlocks looks at (human or full) and whether the app can notice the looking (the level) are two separate axes.** Reading everything underneath from outside is full view and fully passive. In a passive run the app notices only the input a person would give.
63. **Any setting can be set where it is needed, down to one step**, unless a block above pinned it. Run-wide settings, and settings read only at the start (such as which browser to open), are the exception.
64. **A setting's value may be a reference**, worked out when its block runs, with the reach of a step in that place, and checked then (a value that is no level fails and names the four). `{{settings: level}}` reads the setting in force, nearest block first, so a plain `{{level}}` is always data.
65. **A setting can be changed by a phrase**: `set the "level" setting to "page"` (wording the grammar's), with no colon. It applies from that step to the end of the test, shown with a warning in the Workbench. A pin above still wins; a group further down that sets it still wins inside that group; run-wide and start-only settings refuse it. The settings block stays the way to set a setting for a stretch, and any value in it may be a reference.
66. **The describe module goes as a name.** Its reader and its state lists are deleted; the element types and the description of their parts move to a module named for them. Everything in it either has a use through the grammar today or goes.
67. **One runner.** What a word does is written once, on its definitions; two adapters under it (a browser page, a driver) do only the mechanics: find, take a last look, send input, read a value. A platform is a tag, and a tag's own way of doing a word is an ordinary override, so a desktop may behave very differently, always as a definition one can see.
68. **Every setting is one row** holding its type, choices, default, explanation, example, label, group, whether it is run-wide and how it joins the one above. Everything else reads the row.
69. **One way to create a kind of definition**, as `defineOp` is for operations: a kind declares its parts there, and the loader, the check, the editor and the docs read only that. One test invents a new kind and expects the editor to draw it, the check to check it and the docs to list it with nothing else added.

### The drift yardstick

70. **Whenever a copy or drift turns up, two questions**: delete the copy and point everything at the one source; then ask whether it can be made impossible to build that way again. Where that is cheap and limits nothing a definition can do, build it so; where it would box people in, a check that fails when a copy appears. Each comes to Dan with a recommendation, never settled quietly. A line under principle 25, and the yardstick of both research passes (59, 60).
71. **Look back with it**: every copy already found or removed goes through the two questions. A first pass follows; the research passes finish it.

### The capture, the ledger and references

72. **The tree is kept for every step**, within the step's time budget and with a setting to switch it off; after the first frame only the changes are kept. A page too big for the budget keeps the picture and the changes, and its record says so (call 14 of the roadmap).
73. **A run's pages live in its run record**, in the results folder the local dashboard reads, never in the project and never in Git; a team shares runs by publishing to a shared dashboard. What a person saves on purpose (a screen, a clip, a frozen check) is a project file in Git (call 15 of the roadmap).
74. **PlayBlocks measures its own cost.** Each step's record holds PlayBlocks' share apart from the app's: capture time, bytes kept, memory. Always on, since it is counters. When PlayBlocks' share passes the step's budget or memory climbs, a signal fires, and a trigger can take a heap snapshot or a trace then. It only measures: it never slows or changes a test by itself. The dashboard shows the trend over runs.
75. **The ledger is one more layer of the one kind of map**: the map that outlives the run, shared across machines, with a time on every entry. Written with an ordinary save (`save "service down" to the ledger as "account service"`), read with a reference pinned to it (`{{ledger: account service}}`); the last-hour question is a filter on entry times, wording the grammar's. A flow's option "if this flow fails, record it" stays. The ledger's own three sentences go with `defineStep`. Reading the ledger is always explicit.
76. **One reader of references** (the template module); the 63 patterns elsewhere go. Inside the braces only an ordinary space is allowed, never a tab, a line break or a non-breaking space, and never a space just inside a brace (`Hi {{name}}` keeps its space outside). A quoted string inside an expression is data and the rule does not reach into it; a line break there is written `\n`, since a step is one line.

### The Workbench, names and cleanup

77. **Picture mode names elements through the one engine.** In order: a defined type that fits; else `Element` with the first trusted key that makes the step land on the clicked element; else narrowed by where it sits; else nothing is written and it offers to define a new type. The test is that the step's first match on that frame is the element clicked (`the` takes the first), so it narrows by a key, a place or a position until it does.
78. **Picture mode follows the context.** Under `in the "Orders" Table:` it shows only that table of the old frame (a view takes a slice), and the first-match check runs inside it. If the context is not on that frame it says so; a click outside the context cannot land in that group.
79. **Workbench-only blocks are flagged by their definition, look different, and are never saved into a test.** They are kept in the Workbench's own local state, so they come back when the test is reopened. Nothing nests inside them. A saved test therefore cannot depend on the Workbench.
80. **Passive means a failure of it is noted, never fails the test** (a picture that cannot be saved). Separate from the Workbench.
81. **Modules follow natural seams, as the phases touch each part.** A part becomes a module when it has a job of its own and others use it without the rest: settings, the capture, remote machines, ReportPortal, the audit. The runner's verb families stay files of one runner.
82. **An alias is one definition with two names; two types are two definitions.** An alias may never equal another definition's name, checked as a profile loads. `Sort Control` drops its other name `Sort Button`; `Sort Button` stays a type of its own (a variant of `Sort Control` if it is meant to match it). The two meanings of "tier" become **level** (the four values) and **input** (human or full).
83. **Nothing old survives.** Each of the 25 files named after a build is renamed for what it holds if it holds something that exists, and deleted otherwise. The guide's build label and the stale pointers in `AGENTS.md` (`<customer.name>`) and the board's README (a deleted design file) are fixed. The leftover check refuses build labels in file names and comments, and reaches the board's folder.

### Saving, users, profiles, custom steps, roots

84. **Saving, settled:** a plain save goes to the root of the current flow (the test's map when there is no key). `to the step` keeps a value on the saving line itself, seen by steps nested under it; `to the parent` is the group around it; a keyed group above is named by its key (the wording, and whether it reads, to check). Outside a keyed group `{{createOrder.id}}` reaches in. A keyed flow or group has a map of its own under its key in the test's map, every name in it keeping its history; reads look in its own map first, then the test's, unless the caller isolates it.
85. **A user is a definition in the profile**, inherited and overridable, drawn as blocks, its values written in the block, pointing at a data file, or worked out by code with its own caching. `actors.yaml` and the code way go. JSON and YAML files are only data with no meaning of their own.
86. **Profiles are TypeScript in a fixed shape**, read without running, as tests are. Anything outside the shape opens as a read-only code block and the save check flags it. Each definition is one file with one root block; anything loose is parked (greyed, kept, never run); a profile inside another is a folder inside its folder. An inherited definition has a look of its own (never the parked grey) and says where it comes from; editing it makes a copy, shown as overridden.
87. **A custom step is written `'( … )'`, its fixed words with each slot in parentheses**: `'(apply discount to (the "Ada" Row) in (red))'`. No keyword: the opening mark says what the phrase is. Its fixed words can never hold a parenthesis, refused when it is defined, so inside it a parenthesis only opens a slot; the reader pairs them by depth and skips quoted text. Each slot is read by the grammar as a thing or a value. Two custom steps clash when their text with every slot replaced by one placeholder is the same (a lower profile may override); different behaviour for different kinds is a branch inside the step, which needs a way to ask what kind a slot holds.
88. **The roots are `Thing` (element types) and `data` (value types).** `data` is a value type today ("stored data read by a query, as values"), which is close to what the root means; the build checks that the two fold into one and keeps the element type `Data` as the thing a query finds in stored data.
89. **The value type `data` becomes the root.** A query still gives back data; every other value type descends from it, so a slot typed `data` takes any value.
90. **Structured data sits under `data`**: keys, values and lists. **JSON, YAML and XML are its variants**, the same value written a certain way, as hex is a variant of colour; converting one to another goes through structured data. The original is always kept, so XML in and XML out loses nothing. A conversion that would lose something (text mixed in with tags, a list of one that XML cannot mark as a list) stops and says so; nothing records the lost parts under made-up keys.

### The look-back, from the repo's history

The history (3,037 commits from 2026-12-01) shows the same kinds of removal coming back, which is what the drift yardstick (70) is for:

| What came back | The history | Why it came back | Recommendation |
| --- | --- | --- | --- |
| Build labels in comments | Taken out 2026-12-15 (`003e7dc7`) and again 2026-12-16 (`25808c60`); about 580 lines today | A clean-up with nothing to stop the next build writing them | A check (83): cheap, and it limits nothing |
| A second reader | The old step reader removed 2026-12-15 (`0dfb59c4`); an unused second sentence reader 2026-12-17 (`aa6012bc`); the describe reader, `defineStep` and a pipe reader in a page script remain | Each removal took one reader; nothing said there may be only one | Structure (56, the first row of the table above): only the grammar module may export a reader |
| A dropped form still read | Pipes dropped 2026-12-02 (`9033588a`), still read today; the joined variant form built 2026-12-07 (`22334888`), dropped, still read in six places | The form left the grammar but not the other readers | Goes with the single reader; the two passes (57) prove it |
| Lists of words in page scripts | The "One master" commits of 2026-12-17 moved a dozen to the program; the table block's save words, the claim menu's states and the spell check's words remain | Fixed one list at a time; a page script still has room for a list | Structure (blocks from served definitions), with a check as backstop |
| Pointers to deleted documents | The design file deleted 2026-12-15 (`19d67ccb`); the board's README still names it three times | The leftover check skips the board's folder | The check reaches every document (83) |
| Dead exports | Six helpers nothing called removed 2026-12-05 (`cb054983`); the unused pipe exports remain | Found only by a review | A check on exports nothing imports |
| Builds drifting from a lock | A second pass on 2026-12-07 found build calls that drifted from locks (`811ffb27`) | A build checks its own work | The second pass by another chat (57) |

## Could it have been made impossible? A first pass

Each line: the copy, what would have stopped it, and my recommendation. A check where structure would box people in.

| Copy | What would have stopped it | Recommendation |
| --- | --- | --- |
| A second reader of things (the describe reader, `defineStep`), and the old forms only it kept | The grammar module is the only one that may export a reader of a sentence or a thing; the module boundary check refuses any other | Structure: build it. Cheap, limits nothing |
| The runner's own verb names and comparison codes | The plan's verb is typed as a key of the grammar's words, so a name the grammar lacks does not compile | Structure: build it with 6a of the roadmap |
| Two runners | The adapters' interface has no verb in it, only mechanics, so a verb cannot be written in an adapter | Structure: build it with the one runner |
| Settings stated 4 to 6 times | The settings type, defaults and panel are derived from the one row; there is nowhere else to write a default | Structure: build it with 2a |
| States listed in five places, detected by four engines | A state is a definition; the loader checks a type's states against the grammar's registry, never a list | Structure: build it with phase 1 |
| The table block's save words, the claim menu's states, the spell check's words | Blocks are drawn from definitions served by the program, so a page script has no place for a list of grammar words. Beside it, a check that fails when a page script holds a literal list of the grammar's words | Structure, with the check as a backstop: page scripts are where lists keep appearing |
| The definition editor's own shapes of each kind | The one way to create a kind (69) and its test | Structure |
| The frozen page, a second stored tree | The run record accepts only frames of the canonical tree; a second tree has nowhere to be stored | Structure: build it with phase 5 |
| `intrusiveness: never` that changed nothing | A part with no declared level cannot register, so nothing can run without saying how far it reaches | Structure: build it with 61 |
| Unused pipe code | A check that fails on an export nothing imports | Check: cheap, catches every dead export, not only this one |
| Guide examples the grammar refuses | The grammar chapter is generated; what stays by hand has every example, fragments too, read by the grammar | Generation, with the check for the rest |
| Five observers of one page | The change feed is a source like any other; a capture part cannot add an observer, only ask the feed | Structure: build it with 4b |

## To check on main

Each is to be run, not read: a unit or e2e test that stays.

| # | What | For |
| --- | --- | --- |
| 1 | How far `this step` reaches today, and what a named step relies on (`{{createOrder.id}}` works because saves stay in the step) | 13 |
| 2 | Inside a flow, `save … to the test` stays in the flow without a word (seen in a probe on main) | 16, a bug now |
| 3 | `run "Checkout" as "checkout"` reads, but the run refuses it after the flow has already run ("as names a thing") | 16 |
| 4 | A flow run twice keeps only its last values under `{{Checkout.total}}` | 16 |
| 5 | `passing the current context` lets a flow see the caller's steps in between | 15 |
| 6 | The history form: `total[0]` is the first; `#1` does not read | 13 |
| 7 | Whether the grammar reads a thing as a value passed to a flow (`passing the "Ada" Row`) | 18 |
| 8 | Whether a flow can declare typed inputs today | 18 |
| 9 | A possessive does not read today (`Textbox's label`: "a single quote is never closed"); the quote reader has to tell an apostrophe from a quote (a letter on both sides is never a quote; `Buttons' labels`) | 32 |
| 10 | A value type after a quoted value: `"{{x}}" account-id` is refused for a word a project has not defined; check the form with a shipped type | 33 |
| 11 | Whether conversion, not only comparing, goes through the nearest shared ancestor today | 33 |
| 12 | A save keeps no value type today (none found in the data module) | 42 |
| 13 | Whether value parts and element members share any code | 32 |
| 14 | Whether value types give a function for expressions | 28 |
| 15 | Whether date and duration arithmetic exists | 46 |
| 16 | `ensure at least 3 Checkboxes`, with and without `exist`, reads; what it does when run | 51 |
| 17 | `them` after an `ensure` refers to the group found | 51 |
| 18 | `ensure exactly 2 Toasts are displayed` against `ensure the only 2 Toasts are displayed` behave differently (three toasts with one hidden) | 49, 50 |
| 19 | The eight action forms read (`every 2nd`, `any 2nd`, `the only`, `the only 2`, `the last`, `the 2nd`, `any`, `every`); what each does when nothing or too many fit | 49 |
| 20 | `every` on none: the rule is quoted in the audit, not written on the word | 49 |
| 21 | A value with quote marks inside double quotes types them as characters (`name` holding `Ada" and click the "Delete`) | 26 |
| 22 | Whether profiles can define users (actors); users are in code, `actors.yaml` and the data folder today | below |
| 23 | Every case of the value-type talk as a test: the default letter, `EUR 40`, rounding to a colour name, two writings that overlap, the 30th of February, `12 x 12`, a member that covers its whole text | 33 to 36 |
| 24 | Which forms only the describe module's reader takes today, each run through `grammar.read`: the list for 56 | 56 |
| 25 | Every file that reads or writes the joined form, the six places of the audit included, found by running and by search | 54 |

## Open, not yet held

- **Whether a variant may read text directly**, skipping its parents: settled by 33 (it may not); listed here so a builder does not reopen it.
- The roadmap's calls not answered in this talk: 2 (the six new tags), 3 (a type's `accepts` list), 4 (`contains` and `sized`; `placed`), 6 (`[[text]]`), 9 (the query language), 11 (how deep a pinned level goes), 12 (canvas text), 13 (checks about the past at the lowest level), 18 (a project's own mode word), 19 (`phrases` and the coverage map), 21 and 22 (the Workbench's lists, colours), 23 (the review folder), 25 (business entities), 26 (placeholders, after phase 1). Answered here: 1 (9), 5 (88, 89), 7 and 8 (82, 40), 10 (61), 14 and 15 (72, 73), 16 and 17 (67, 12), 20 (25), 24 (83).
