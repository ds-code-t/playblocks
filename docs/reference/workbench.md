# The Workbench's own tables

Generated from the registry of definitions (`npm run backbone`); do not edit by hand. The blocks the Workbench canvas offers, the styles of its blocks and values with each colour role (the colours are the variables of `src/workbench/site/roles.css`), and the commands of its window. The Workbench registers them (`src/workbench/tables.ts`) and serves the page the same tables. `npx playblocks grammar.words --kind <kind>` lists the same entries with those of the project and its profiles.

## Blocks (26)

A whole block the Workbench canvas offers, in its group of the block catalog, drawn in its colour role.

| Name | What it is | Example |
| --- | --- | --- |
| `pb_call` | The "call a service" block. A call of a flow or a function of the project with its arguments, one argument for each of its parameters; right-click opens its definition, or runs it in the background. | `npx playblocks wb.add pb_call` |
| `pb_code` | The "raw code" block. Code kept exactly as written; read-only when the blocks cannot show it. Right-click to edit its text. | `npx playblocks wb.add pb_code` |
| `pb_data` | The "data value" block. A value written in the spec, JSON, XML or YAML: right-click to edit it. | `npx playblocks wb.add pb_data` |
| `pb_describe` | The "group of tests" block. A group of tests that share a title. | `npx playblocks wb.add pb_describe` |
| `pb_flow` | The "flow" block. A flow: a named, reusable set of steps with the inputs it declares, its named sets of values for them, and whether it also runs as a test. | `npx playblocks wb.add pb_flow` |
| `pb_group` | The "step group" block. A named step that holds other steps; it shows as one step in the report. Boxed, an error inside points at it. | `npx playblocks wb.add pb_group` |
| `pb_if` | The "if (in code)" block. One condition block: if asks a condition; try and verify ask whether their steps work (a no is quiet for try, a soft failure for verify). The steps inside run on yes; an else, added from its menu, runs on no. | `npx playblocks wb.add pb_if` |
| `pb_line` | The "step" block. One step: its phrases in a row, cut by the grammar. A colon at the end nests steps under it. | `npx playblocks wb.add pb_line` |
| `pb_lock` | The "lock" block. Steps that hold a lock on a key (a host, a login, the machine): everyone who works out the same key shares one pool. Slots: how many at once (1: one at a time); gap: at least this many ms between two entries; weight: how many slots these steps take. | `npx playblocks wb.add pb_lock` |
| `pb_log` | The "log block" block. A log block: steps inside it, a message when it starts, one when it finishes and one if it fails; its type is a level, or a container (no messages: it holds steps and passes its settings to them), or ensure or verify. It gives back true or false. | `npx playblocks wb.add pb_log` |
| `pb_loop` | The "loop (in code)" block. A TypeScript loop, for or while, around the steps inside. | `npx playblocks wb.add pb_loop` |
| `pb_repeat` | The "repeat" block. Repeat the steps inside: a number of times, while or until a condition holds (checked at the top before each pass, or at the bottom after it), or for every or any item of a list or row of a table. Inside, `{{pass}}` is the pass number; for a list the current item can be the context of the steps inside. | `npx playblocks wb.add pb_repeat` |
| `pb_run` | The "run a flow or test" block. Run a flow (by its name, wherever it is defined), a test (its file and title, as its own run) or a service call from calls/, by name. It has a slot for each input the flow declares, with a menu of what its kind may be set to, one for a whole map of values, the key that what it saves is read by, the named set of values it takes, and a tick for each way it may go (in the background, in isolation and the rest). Steps dragged under it run after it. | `npx playblocks wb.add pb_run` |
| `pb_screen` | The "on the screen" block. Steps written against a picture of the page (screens/<name>/): each step must still act on the element it was written against; layout also checks where, looks also how the page looks. The first run records the picture. | `npx playblocks wb.add pb_screen` |
| `pb_step` | The "typed step" block. A step as text: a sentence typed whole, read by the grammar; the second field saves what it returns. | `npx playblocks wb.add pb_step` |
| `pb_table` | The "table" block. A table of rows saved by the normal save rules, each row one entry. A blank cell saves nothing; null and empty text are special values. Right-click: Edit table… | `npx playblocks wb.add pb_table` |
| `pb_test` | The "test" block. A test: its steps run in a fresh browser; the second field lists what it uses (`{ page }`). | `npx playblocks wb.add pb_test` |
| `pb_using` | The "using a profile" block. A profile around steps: its words, types and settings hold for the steps inside only. Click its head to see the profile on the right. | `npx playblocks wb.add pb_using` |
| `pb_whenever` | The "whenever" block. Triggers, one per row: when a condition happens (the page loads, a step ends, every 5 seconds), its one step runs at the next safe point; watched while the steps inside run, and not outside them. | `npx playblocks wb.add pb_whenever` |
| `sb_check` | The "check" block. A check: a thing, the claim in its own colour, and what it is compared with. | `npx playblocks wb.add sb_check` |
| `sb_do` | The "action" block. An action: click, enter, select … Drop it in a step, or on its own to make one. | `npx playblocks wb.add sb_do` |
| `sb_else` | The "else" block. Else: runs when the if before it did not. | `npx playblocks wb.add sb_else` |
| `sb_if` | The "if" block. An if: the rest of the line runs only when it holds; with nothing after it, the steps nested under it do. | `npx playblocks wb.add sb_if` |
| `sb_query` | The "thing" block. A thing on the page, or a value of a type: right-click to clip on a position, a name or "with …". | `npx playblocks wb.add sb_query` |
| `sb_value` | The "value or reference" block. A value: text, a number, or a reference (a teal chip, its name without braces). Right-click to insert a reference into a text. | `npx playblocks wb.add sb_value` |
| `sb_within` | The "in …" block. In a thing: the rest of the line, or the steps nested under it, act inside it. | `npx playblocks wb.add sb_within` |

## Styles (85)

A visual style of the Workbench with its meaning: how a value shows where it comes from, how a block shows a fact about itself, and each colour role (its colour is a variable of the role sheet, site/roles.css).

| Name | What it is | Example |
| --- | --- | --- |
| `--role-action` | The colour role "Action": What a step does: a verb, the words that say how, and the phrase they make. | `fill: var(--role-action)` |
| `--role-add` | The colour role "Add": The plus of the add mark. | `fill: var(--role-add)` |
| `--role-board` | The colour role "Board": The background of every work area. | `fill: var(--role-board)` |
| `--role-board-flyout` | The colour role "Board flyout": The flyout of blocks over a board. | `fill: var(--role-board-flyout)` |
| `--role-board-grid` | The colour role "Board grid": The grid on the board. | `fill: var(--role-board-grid)` |
| `--role-board-ink` | The colour role "Board ink": The text of the panel and the flyout. | `fill: var(--role-board-ink)` |
| `--role-board-mark` | The colour role "Board mark": Where a dragged block will go, the cursor and the glow of the selected block. | `fill: var(--role-board-mark)` |
| `--role-board-panel` | The colour role "Board panel": The panel of blocks beside a board. | `fill: var(--role-board-panel)` |
| `--role-board-scrollbar` | The colour role "Board scrollbar": The scrollbars of a board. | `fill: var(--role-board-scrollbar)` |
| `--role-call` | The colour role "Run or call": Running a flow or a test, or calling a service. | `fill: var(--role-call)` |
| `--role-check` | The colour role "Check": What a step claims about a thing: a state, a comparison, and the phrase they make. | `fill: var(--role-check)` |
| `--role-code` | The colour role "Raw code": Code kept exactly as written. | `fill: var(--role-code)` |
| `--role-code-if` | The colour role "If in code": A TypeScript if around steps. | `fill: var(--role-code-if)` |
| `--role-condition` | The colour role "Condition": What decides whether the rest runs: the phrases if and else. | `fill: var(--role-condition)` |
| `--role-context` | The colour role "Context": Where a step looks: a relation, and the phrase "in …". | `fill: var(--role-context)` |
| `--role-data` | The colour role "Data value": A value written in the spec: JSON, XML or YAML. | `fill: var(--role-data)` |
| `--role-defaults` | The colour role "Defaults": PlayBlocks' own defaults, above the master block. | `fill: var(--role-defaults)` |
| `--role-definition` | The colour role "Element type": An element type opened as blocks. | `fill: var(--role-definition)` |
| `--role-definition-entry` | The colour role "Definition": A definition of any other kind opened as blocks, or a collection of them. | `fill: var(--role-definition-entry)` |
| `--role-definition-line` | The colour role "Read-only line": A line of a definition shown read only, and a part no block draws. | `fill: var(--role-definition-line)` |
| `--role-definition-part` | The colour role "Part of a definition": One part of a definition, as its kind describes it. | `fill: var(--role-definition-part)` |
| `--role-file-root` | The colour role "Root block": The root block of a work area, and the scratch area and query builder roots. | `fill: var(--role-file-root)` |
| `--role-flow` | The colour role "Flow": A named, reusable set of steps. | `fill: var(--role-flow)` |
| `--role-held-step` | The colour role "Held step": The step a hook or a trigger runs. | `fill: var(--role-held-step)` |
| `--role-hook` | The colour role "Hook": A hook: its moment and the step it holds. | `fill: var(--role-hook)` |
| `--role-inherited` | The colour role "Inherited definition": A definition a profile has from one above it, opened there: read only until it is edited where it is or copied. | `fill: var(--role-inherited)` |
| `--role-kept-words` | The colour role "Words kept as written": A phrase the grammar has no kind for, kept as its words. | `fill: var(--role-kept-words)` |
| `--role-lock` | The colour role "Lock": Steps that hold a lock on a key. | `fill: var(--role-lock)` |
| `--role-log` | The colour role "Log block": Steps inside a log message. | `fill: var(--role-log)` |
| `--role-loop` | The colour role "Loop": A loop or a repeat around steps. | `fill: var(--role-loop)` |
| `--role-mark-ink` | The colour role "Mark": The arrow that folds a block and the disc behind the add mark. | `fill: var(--role-mark-ink)` |
| `--role-master` | The colour role "Master block": The root profile, with every test inside it. | `fill: var(--role-master)` |
| `--role-offer` | The colour role "Offer": A line not there yet, offered in place: the faint "+ else" at the foot of an if. | `fill: var(--role-offer)` |
| `--role-offer-ground` | The colour role "Offer ground": What is behind the words of an offer. | `fill: var(--role-offer-ground)` |
| `--role-playwright-options` | The colour role "Playwright options": Playwright's options inside the master block. | `fill: var(--role-playwright-options)` |
| `--role-profile` | The colour role "Using a profile": A profile around steps. | `fill: var(--role-profile)` |
| `--role-query` | The colour role "Query operand": One test of an element in a query. | `fill: var(--role-query)` |
| `--role-query-all` | The colour role "All of": Every test inside must hold. | `fill: var(--role-query-all)` |
| `--role-query-any` | The colour role "Any of": One test inside must hold. | `fill: var(--role-query-any)` |
| `--role-query-inside` | The colour role "Inside": A test found inside what another found. | `fill: var(--role-query-inside)` |
| `--role-query-not` | The colour role "Not": The test inside must not hold. | `fill: var(--role-query-not)` |
| `--role-quiet-action` | The colour role "Quiet action": An action that does not work the page: its verb carries the tag quiet. | `fill: var(--role-quiet-action)` |
| `--role-reference` | The colour role "Reference": A reference to a saved value or data, a chip in the value that holds it. | `fill: var(--role-reference)` |
| `--role-region-ctx` | The colour role "Inside what was found": The stretch that acts inside what the step found. | `fill: var(--role-region-ctx)` |
| `--role-region-else` | The colour role "After an else": The stretch that runs only when the if did not hold. | `fill: var(--role-region-else)` |
| `--role-region-if` | The colour role "After an if": The stretch of a line that runs only when the if holds. | `fill: var(--role-region-if)` |
| `--role-region-loop` | The colour role "In a loop": The stretch that runs once each time round the loop. | `fill: var(--role-region-loop)` |
| `--role-region-none` | The colour role "Outside a region": Where a line is in no region (drawn see-through). | `fill: var(--role-region-none)` |
| `--role-region-within` | The colour role "Inside "in …"": The stretch that acts inside a thing. | `fill: var(--role-region-within)` |
| `--role-repeating` | The colour role "Repeating": A phrase that runs again: a word in it carries the tag repeats, whatever its kind. | `fill: var(--role-repeating)` |
| `--role-run-sweep` | The colour role "Running": The light that sweeps over the phrase being run. | `fill: var(--role-run-sweep)` |
| `--role-screen` | The colour role "On the screen": Steps that run against one screen or app. | `fill: var(--role-screen)` |
| `--role-setting` | The colour role "Setting": One setting as a block of one field. | `fill: var(--role-setting)` |
| `--role-step` | The colour role "Typed step": A step typed as a whole sentence. | `fill: var(--role-step)` |
| `--role-step-group` | The colour role "Step group": A named step that holds other steps. | `fill: var(--role-step-group)` |
| `--role-step-line` | The colour role "Step": The line that holds a step's phrases, and the arrow that folds the steps under it. | `fill: var(--role-step-line)` |
| `--role-switch-off` | The colour role "Off": The switch of a value that is false. | `fill: var(--role-switch-off)` |
| `--role-switch-on` | The colour role "On": The switch of a value that is true. | `fill: var(--role-switch-on)` |
| `--role-table` | The colour role "Table": A table of rows. | `fill: var(--role-table)` |
| `--role-test` | The colour role "Test": A test block. | `fill: var(--role-test)` |
| `--role-test-group` | The colour role "Group of tests": A group of tests that share a title. | `fill: var(--role-test-group)` |
| `--role-thing` | The colour role "Thing": A thing a step names, by its type, its name and its place; inside a phrase it takes the colour of the phrase. | `fill: var(--role-thing)` |
| `--role-value` | The colour role "Value": A value written in a step: text, a number, an amount. | `fill: var(--role-value)` |
| `--role-value-type` | The colour role "Value type": A value type opened as blocks. | `fill: var(--role-value-type)` |
| `--role-variant` | The colour role "Variant": A variant inside its element type. | `fill: var(--role-variant)` |
| `--role-verb-way` | The colour role "Way of a verb": One line of a verb done a type's way. | `fill: var(--role-verb-way)` |
| `--role-warning-hatch` | The colour role "Warning": The hatching over a phrase that warned. | `fill: var(--role-warning-hatch)` |
| `--role-whenever` | The colour role "Whenever": Triggers watched while the steps inside run, and a trigger row. | `fill: var(--role-whenever)` |
| `anchor` | Selection anchor (a thicker outline and the label "anchor"): The block a Shift+click range starts from: the last block clicked without Shift. | `npx playblocks wb.styles "anchor"` |
| `constant` | Constant: Saved as a constant: set once, and an error if anything tries to change it. | `npx playblocks wb.styles constant` |
| `disabled` | Switched off (faded): This block is skipped when the test runs, with everything inside it (skip: true). | `npx playblocks wb.styles "disabled"` |
| `external` | External reference: Points into another file (a data file, a key): it is edited there, and every step using it sees the change. | `npx playblocks wb.styles external` |
| `fixed` | Fixed at opening: Set only when its browser opens (Device, Time zone, Language, ...): read-only afterwards. Give it on the step that opens the browser. | `npx playblocks wb.styles fixed` |
| `full-mode` | Full mode (an amber outline): This block runs in full mode: it can find and act on elements a person cannot see (hidden, see-through, called so only under the hood). Set by the humanMode setting here or on a block around it; the block info says where. | `npx playblocks wb.styles "full-mode"` |
| `full-mode-source` | Full mode starts here (a thicker amber outline): This block sets full mode itself (its humanMode setting); the blocks inside inherit it. | `npx playblocks wb.styles "full-mode-source"` |
| `highlighted` | Highlighted by the agent (a dashed purple outline labelled "highlighted by agent"): The agent is pointing at this block (wb.highlight); the selection is unchanged. | `npx playblocks wb.styles "highlighted"` |
| `inherited` | Inherited (faint text with "from …"): A setting or hook this block does not set itself: it comes from the block named, the master block, or the launch block. Pin here copies it onto the block. | `npx playblocks wb.styles "inherited"` |
| `live` | Live: Worked out again each time it is read ($BROWSER, $BROWSERS, defineLive). | `npx playblocks wb.styles live` |
| `normal` | Normal: A value used here, as written or looked up when the step runs. | `npx playblocks wb.styles normal` |
| `parked` | Parked (greyed, lying loose beside the root block): Left loose beside the root block: kept in the file inside parked(...), it never runs and is never a test. Drag it into the root block to use it again. | `npx playblocks wb.styles "parked"` |
| `run-constant` | Run constant: Set once when the run starts and the same in every test and worker ($INITIATOR, defineConstant). | `npx playblocks wb.styles run-constant` |
| `secret` | Secret: Saved as a secret, or masked where it is used: it works in steps, and shows as stars in logs, records and pages. | `npx playblocks wb.styles secret` |
| `selected` | Selected (a strong blue outline, the same on every selected block, and a "selected by you" or "selected by agent" label): This block is in the shared selection (click one, Shift+click a range, Ctrl+click to add or take one out). It stays selected when you click elsewhere in the Workbench; agents see the same selection, so "these blocks" means them. | `npx playblocks wb.styles "selected"` |
| `selected-agent` | Selected by the agent (the selected outline with a double line and the label "selected by agent"): The agent put this block in the shared selection (wb.select). | `npx playblocks wb.styles "selected-agent"` |
| `switches whenever rows` | Whenever rows switched here (a dashed amber edge): This block switches named whenever rows on or off for itself and what is inside it (PlayBlocks' screenshot after each page interaction, for one); open its settings to see which. | `npx playblocks wb.styles "switches whenever rows"` |

## Commands (47)

A command of the Workbench window: a menu item, a shortcut and a palette entry, with the operation behind it.

| Name | What it is | Example |
| --- | --- | --- |
| `explorer.data` | Explorer: data (Explorer): through wb.explorer. | `npx playblocks wb.command explorer.data` |
| `explorer.files` | Explorer: files (Explorer): through wb.explorer. | `npx playblocks wb.command explorer.files` |
| `explorer.flows` | Explorer: flows (Explorer): through wb.explorer. | `npx playblocks wb.command explorer.flows` |
| `explorer.tests` | Explorer: tests (Explorer): through wb.explorer. | `npx playblocks wb.command explorer.tests` |
| `file.new-data` | New data file (File): through project.new. | `npx playblocks wb.command file.new-data` |
| `file.new-flow` | New flow (File): through spec.new. | `npx playblocks wb.command file.new-flow` |
| `file.new-function` | New function (File): through defs.add. | `npx playblocks wb.command file.new-function` |
| `file.new-test` | New test (File): through spec.new. | `npx playblocks wb.command file.new-test` |
| `file.save` | Save (File, Ctrl+S): through spec.save. | `npx playblocks wb.command file.save` |
| `focus.canvas` | Focus the canvas (Focus, Alt+2): through wb.layout. | `npx playblocks wb.command focus.canvas` |
| `focus.chat` | Focus the Chat (Focus, Alt+4): through wb.layout. | `npx playblocks wb.command focus.chat` |
| `focus.explorer` | Focus the Explorer (Focus, Alt+1): through wb.layout. | `npx playblocks wb.command focus.explorer` |
| `focus.inspector` | Focus the Profile panel (Focus, Alt+3): through wb.layout. | `npx playblocks wb.command focus.inspector` |
| `focus.next` | Next panel (Focus, F6): through wb.layout. | `npx playblocks wb.command focus.next` |
| `focus.previous` | Previous panel (Focus, Shift+F6): through wb.layout. | `npx playblocks wb.command focus.previous` |
| `help.scratch` | Scratch area (not saved) (Help): through scratch.open. | `npx playblocks wb.command help.scratch` |
| `help.styles` | Value styles (Help): through wb.command. | `npx playblocks wb.command help.styles` |
| `help.tutorial` | Tutorial: build your first test (Help): through tutorial.start. | `npx playblocks wb.command help.tutorial` |
| `help.tutorials` | All tutorials (Help): through tutorial.list. | `npx playblocks wb.command help.tutorials` |
| `run.configurations` | Run configurations (Run): through launch.show. | `npx playblocks wb.command run.configurations` |
| `run.machines` | Machines (Run): through machines.list. | `npx playblocks wb.command run.machines` |
| `run.test` | Run test (Run, Ctrl+Enter): through test. | `npx playblocks wb.command run.test` |
| `search.focus` | Search (Search, Ctrl+K): through project.search. | `npx playblocks wb.command search.focus` |
| `settings.definitions` | Profiles and definitions (Settings): through wb.layout. | `npx playblocks wb.command settings.definitions` |
| `settings.preferences` | Workbench preferences (Settings): through wb.layout. | `npx playblocks wb.command settings.preferences` |
| `settings.settings` | Project settings (Settings): through settings.show. | `npx playblocks wb.command settings.settings` |
| `settings.shortcuts` | Keyboard shortcuts (Settings, ?): through wb.command. | `npx playblocks wb.command settings.shortcuts` |
| `view.blocks` | Blocks (View): through wb.view. | `npx playblocks wb.command view.blocks` |
| `view.chat` | Show or hide the Chat (View, Alt+Shift+4): through wb.layout. | `npx playblocks wb.command view.chat` |
| `view.chat-dock` | Dock the Chat (View): through wb.layout. | `npx playblocks wb.command view.chat-dock` |
| `view.code` | Code (View): through wb.view. | `npx playblocks wb.command view.code` |
| `view.dashboard` | Dashboard (View): through wb.dashboard. | `npx playblocks wb.command view.dashboard` |
| `view.density` | Density: comfortable or compact (View): through wb.layout. | `npx playblocks wb.command view.density` |
| `view.explorer` | Show or hide the Explorer (View, Alt+Shift+1): through wb.layout. | `npx playblocks wb.command view.explorer` |
| `view.inspector` | Show or hide the Profile panel (View, Alt+Shift+3): through wb.layout. | `npx playblocks wb.command view.inspector` |
| `view.map` | Map of tests and flows (View): through flows.map. | `npx playblocks wb.command view.map` |
| `view.overview` | Project overview (View): through settings.show. | `npx playblocks wb.command view.overview` |
| `view.page` | Page and Record (View): through wb.layout. | `npx playblocks wb.command view.page` |
| `view.picture` | Picture (View): through wb.view. | `npx playblocks wb.command view.picture` |
| `view.project` | Project map (View): through project.files. | `npx playblocks wb.command view.project` |
| `view.query` | Query builder (View): through wb.query. | `npx playblocks wb.command view.query` |
| `view.reading` | Reading (View): through wb.view. | `npx playblocks wb.command view.reading` |
| `view.reset` | Reset layout (View): through wb.layout. | `npx playblocks wb.command view.reset` |
| `view.runs` | Runs (View): through records.list. | `npx playblocks wb.command view.runs` |
| `view.theme.dark` | Theme: dark (View): through wb.layout. | `npx playblocks wb.command view.theme.dark` |
| `view.theme.light` | Theme: light (View): through wb.layout. | `npx playblocks wb.command view.theme.light` |
| `view.theme.system` | Theme: system (View): through wb.layout. | `npx playblocks wb.command view.theme.system` |
