# workbench

The Workbench: build, debug, investigate, collaborate on, and teach tests. It only produces finished tests; nothing it creates needs it to run.

- `npx playblocks workbench [--human] [--port]` serves the GUI on 127.0.0.1 (token in the URL) and becomes the session host for CLI calls in the folder.
- It stops on Ctrl+C, a signal, or `npx playblocks host stop`, which sends `POST /stop` with the token from `.playblocks/host.json` (403 without it). Every way runs the same `stop()`: end the collaboration clients, stop the sessions and close their browsers, close the server and its connections, and remove `host.json` while it still describes this Workbench; then `playblocks workbench` returns. `host stop` therefore never signals a Workbench, which on Windows would end it before its browsers close.
- Spec files as blocks (`spec.ts`): the PlayBlocks shape becomes blocks, everything else stays as code blocks, and unchanged blocks are saved byte for byte.
- In-page overlay (`overlay.ts`) and collaboration state (`collab.ts`): chat, question cards, placements, pointing, recording, walkthroughs, demonstrations, shared control.
- Agents read what the person did from one event inbox: `events.wait --after <cursor> [--until <type> --id <id>]`. `ask` and `guide.walkthrough` return an id at once (`--wait` to block).
- Blockly is vendored under `site/vendor/blockly/` (Apache 2.0).

## Blocks, pills and the log view (Phase 29)

- Every slot of a phrase block is a pill (`site/pills.js`, one model shared with the tests): plain text is a grey pill and the sentence stays plain English; `[[ ]]` makes it a live variable; `{{ }}` holds a typed value, a reference with layers and defaults, a file, a key, or the page as data. A position block (`#1,3-7`, counted from one) and a reach-into block (`( pill ).path`) wrap a pill. A changed lookup is marked with `•`; bad syntax turns a pill red (`template.check`).
- Clicking a pill opens its editor: kind and value types, the click-in data tree (`data.tree`), the file selector (`data.files`), layers to untick and drag, both defaults, required, ignore case, list chips, info icons.
- Rows also carry: the compare dropdown and margin on checks, how a save goes in and its rules, where it saves, and the joiner before each phrase.
- Adding steps: a `+` beside the selected step, `/`, or Enter opens one searchable picker; a row's `+` adds a phrase after it. "New step…" opens the builder, which writes an ordinary `defineStep` or `defineFunction` into `blocks/` (`blocks.write`).
- The project's own code is read with Babel and never run (`source.ts`; `blocks.list`, `code.definition`, `code.save`): calls get one argument pill per parameter, and "Open the definition" shows the real TypeScript and saves it. PlayBlocks' built-in steps are read-only.
- The data view opens locked; unlocking warns first. A copy can't keep a `$key`. "Rename everywhere…" lists every place before changing anything (`keys.rename`).
- The log view: a run selector for the whole view, a second run to compare with (`≠` on changed values), the resolution trace on a resolved pill, and the replay bar (by step or by phrase, with the step's screenshot).
- "Show what it runs" opens a run step's flow beside it, read-only. "Split…" opens a second spec or flow in the same workspace; Save writes each file its own blocks.

## Blocks for references, steps and data (Phase 34)

- Pills write PlayBlocks' `$` functions (`$default`, `$ifEmpty`, `$required`, the history picks) and read them back; the expression pill (kind "expression (raw JSONata)") passes its text exactly as written, adding parentheses only when the text would read as a path.
- "If it fails" is on every step block and the log container (right-click): stop the test (the default, hidden), keep going but mark it failed (`verify ...`), keep going and ignore it (`try ...`); a small label shows when it is not the default. A step's options object (`{ timeout: 300 }`) is kept as written.
- The log container (`pb_log`): a message when it starts, one when it finishes and one if it fails, with steps inside; it writes `await log('...', async () => { ... }, { done, failed, ifItFails })`.
- The if block's "true when" (right-click): as written, is true (`isTrue`), has a value, has no value, it works (`await works(() => ...)`); a label shows the rule when set.
- The table block (`pb_table`, "save table as"): right-click "Edit table…" adds, inserts and removes rows and columns, flips the header (along the top or down the side) and sets special values (null, empty text) that look different from a blank cell; it writes `pb('save "{{table}}" as "name"', { with: { table: table([...]) } })`.
- Phrase rows for `get` (what to collect, as the sentence says it; from; as; to) and "save it (the phrase before)"; "Add its patterns to the library" writes typed patterns into `data/patterns.yaml`.
- Suites (`data/suites/`) are listed under the specs, each with a Run button (`suite.list`, `suite.run`).
- Block info (`site/blockinfo.js`, `pbBlocks.info`): a block's tooltip is its short name and type; a click fills the Inspector's Block info tab. The eye/info icon on action rows is retired.
- The canvas shows only test steps (Dan, m30): the file's leading imports and comments are not blocks; `site/header.js` keeps them aside when a file opens and puts them back in front, unchanged, when it saves. The Code view shows them.
- An edited file gains the package imports its blocks now write (`log`, `works`, `isTrue`, `hasValue`, `hasNoValue`, `table`); an unchanged file is still saved byte for byte.

## The chat panel and pointing tools (Phases 36 and 37)

- The panel is dragged by its title bar (a press that doesn't move opens or closes it; Enter or Space on the focused bar too), resized from its corner, and keeps its place and size for the session. It stays on screen when the window shrinks.
- ⧉ pops the panel out: the same panel moves into an always-on-top window (Document Picture-in-Picture). Where the browser lacks that, the Workbench opens its chat window and a small chip stays on the page; "Back" on the chip, "Back into the page" in the chat window (`chat.dock`), or ⤓ in the pop-out window returns it, with whatever was typed.
- Nothing done on PlayBlocks' own UI (pointer, mouse, touch, wheel, focus, context menu, keys) reaches the page's handlers, so a page's "click outside" menus, drag libraries and focus traps never see it.- The magnifier (panel tools): drag its red square over the page; the lens beside it shows that spot at about 2x, from a fresh screenshot (drawn on a canvas, so strict pages show it too). The square's border sits outside the magnified spot and the lens never covers it.
- "Pick elements": each click joins the palette instead of reaching the page. A palette item is the element as a step says it (`the "Buy" Button`), with its role, name and attributes (text, value, id, class, ...; a secret field's value is hidden); "Copy" copies the phrase and × removes it. The Workbench lists the palette (Palette section); clicking an item puts it into the selected step's first row. Agents: `palette.list`, `palette.add <target>`, `palette.clear [id]`.
- The pretend cursor: `guide.place` with `{ kind: 'cursor', target, text }` glides a cursor to the element and shows a click ripple, in a loop, with a caption (still under reduced motion).
- "Do it for me": each walkthrough step's card has the button (a typing step needs its `value`); the Workbench does the step the way a person would, and the walkthrough moves on.

## The agent drives the Workbench window (Phase 38)

While it talks with the person, an agent changes what the Workbench window shows, and waits until it has: `wb.open <file>`, `wb.view blocks|code|log|log-templates [--run <launch>]`, `wb.select <text or #n>` (selects, scrolls to and flashes a block), `wb.dashboard [--text … --status … --tag … --entity … --error … --launch … --run … --view timeline] [--close]` (the dashboard in a panel beside the blocks), `wb.query <query>` (the query builder with counts from the session), and `wb.state` (what the window shows now). With no Workbench window open, each one fails after 15 seconds and says so.

## Repeat, settings and the log block's type (Phases 42 to 44)

- New if blocks start on "true when: is true"; an if read from code without a wrapper stays "as written". Pills have a "True or false" choice (is true, has a value, has no value, as written).
- The repeat block: its slot (times, while, until; a value or a check) sits at the top or the bottom ("checked at the top / at the bottom" moves the row). It writes `await repeat(...)`.
- The log block has a type: log, container, or a level.
- Settings (toolbar for the project; "Settings…" on a log, repeat or step block): one row per setting, inherited values faint with where they come from, cleared fields inherit again. The project's settings go to the master block's header (`pb_settings/master.ts`, its body kept); Profiles shows the launch block (each setting with the layer it came from: master, environment, Workbench) and your own choices for Workbench runs (kept while the Workbench runs, never in a file; `launch.show`, `launch.set`); a block's go into its code (`settings: { ... }`).
- Tables on blocks: "Table…" on a step, log, container or repeat block opens the table editor; the table hangs off the block's bottom (its column names and row count). A repeat's slot can be "for every row" (its own table, or a table's key). Pills have "as JSON text".
- Categories are listed under the suites: click one to edit its query as blocks and where it looks (the query dialog's "Where to look"); an edited built-in is marked "(project)" with a Reset button.
- Data files as blocks (Phase 48): a Data section lists every data file; one opens in block style: nested data folds open, each block with its key and a type label (string, number, true/false, null, map, list); a list of records with simple fields is a table; irregular or deeply nested data is its JSON in a small editor. "Show as text" switches to the whole value as JSON. It opens locked; saving changes only what was edited: a changed value is patched in the file's text, so comments and layout stay byte for byte (adding or removing keys rewrites through the YAML library, comments kept).
- The screen block (Phase 53): "on the screen <name> check <the elements | elements and layout | elements, layout and looks | nothing>", with the page's picture (240 px wide) above its steps once a run has recorded it.
- A flow-call block can run in the background (right-click "Run in the background"): it writes `inBackground('name', () => flow({ ... }))`, and reads that form back.

## The locked grammar in the blocks (round 2 of 2026-12-09)

- `libserve.ts` serves the lexicon module to the page as ES modules (`/lib/lexicon/<name>.js`): tsc's output in the package, types stripped from source in development; its one registry import (`PbError`) is a stand-in. The page loads it as `window.pbLex` (`window.pbLexReady`); the blocks wait for it.
- `site/lexrows.js`: rows for steps in the locked grammar in the phrase block, using the lexicon's splitter, word forms and writer (`popClaim`, `pushClaim`, `writeClaim`, `formFor`, `writeOperand`): the claim slot (yellow), filters in their filter form, the position pill, the quantifier wrapper, `for`/`repeat`/`wait until` heads with limits, the no-action label. Its pure part (`model(L)`) is unit-tested with the real lexicon (`lexrows.test.ts`).
- The window (GUI plan 2026-12-14): `site/shell.js` (panels, menus, splitters, shortcuts, the command palette; layout in browser storage `pb.layout.v1:<host>`, never in the project), `site/commands.js` (the one command registry, each command naming its op; `shell.test.ts` checks every op exists), `site/tabs.js` (canvas tabs; unsaved edits kept in their tab), `site/blockcatalog.js` and `site/blockmenu.js` (one block catalog for the toolbox and the searchable block menu), `site/explorer.js` (Tests, Data, Files modes; trees with roving focus), `site/search.js` (`project.search`), `site/defs.js` (the Definitions mode over `defs.tree`, `defs.usage`, `profile.entry`, `profile.grammar` and `valuetypes.*`), `site/frame.js` (the slim master and launch lines), `site/cues.js` (agent cues). The agent drives the same window with `wb.layout`, `wb.command`, `wb.explorer`, `wb.search`, `wb.tab` and `wb.blocks`; `wb.state` reads it. `defsops.ts` holds `defs.tree` and `defs.usage` (a read-only view composed from the owning ops through the registry). E2E tests click a moved button through `e2ereveal.ts` (`clickMoved`).
- `site/wordcheck.js`: autocomplete and spell check for the add-step box from the word list in force.
- `spec.open` adds each phrase step's normaliser hints (`phrase.hints`, shown as a grey label; "Write it in the locked form") and its slots (`phrase.slots`, drawn as placeholder pills; their quotes are written back on save).
- A one-line group (`until … then <action>`) opens as the grammar writer's lines (`phrase.shown`). The labels are not edited fields, so a save that does not change the row keeps the typed sentence. The compare menu offers the adverbs the writer emits (`loosely`, `literally`, and no adverb); the stored value stays the runner's (`ignore-case`, `exact`, `normal`). The verb menu says `set … to` for that outcome. The Phrases menu stays the phrase table. (A36.)
- `types.family` (types with what they build on and their variants, and guessed plurals), `types.confirm` (confirm a plural: `formsConfirmed: true` in the type's definition). A type in the list opens as its definition (`#type-dialog`).
