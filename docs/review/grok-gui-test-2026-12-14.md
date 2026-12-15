# Test brief for Grok: the Workbench GUI overhaul and words in the profile chain (2026-12-14)

Written by `claude-1214f` for the Windows and Chrome run. Plan: `docs/proposals/workbench-gui-plan-2026-12-14.md`. Calls: A48 to A56 in `docs/review/judgment-calls-agent-control-2026-12-14.md`. Nothing here was run in a browser on the build machine. Only unit tests, the type check, lint, boundaries and the backbone proof (hash `48aca361479a`, kept) ran there.

## What was built

| Part | What | Where |
| --- | --- | --- |
| W0 | short file names, deduplicated references, the folded file header | `site/refs.js`, `blocks.js` |
| W1 | top bar and menus, one search box (`>` lists commands), control chip, resizable and collapsible panels, light theme, command registry and shortcuts, Enter sends chat | `site/shell.js`, `shell.css`, `commands.js`, `index.html` |
| W2 | canvas tabs (dirty dot; edits kept in their tab), categorized toolbox and the Blocks… menu with search and recents (one catalog) | `site/tabs.js`, `blockmenu.js`, `blockcatalog.js` |
| W3 | Explorer modes: Tests (with flows), Data, Files; `project.search` | `site/explorer.js`, `search.js`, `projectops.ts` |
| W4 | the Data tree: edit a value in place; `keys.write` now reaches files inside data folders | `explorer.js`, `template/ops.ts` |
| W5 (slim) | two frame lines above the canvas, Master block and This run, each opening its editor (read only; the dialogs stay, A52) | `site/frame.js` |
| W6 | the Definitions mode: `defs.tree`, `defs.usage`, `profile.new`; marks; the first-edit copy; actions in the Inspector's Definitions tab | `defsops.ts`, `site/defs.js` |
| W9 (part) | agent cues and "Follow the agent" | `site/cues.js` |
| W5, W7 | the master block above the canvas as a collapsed Blockly block (click opens it in place); an element type as one Blockly block, variants nested and opened as their own editors; variant references (`ref: type/variant`) checked for loops and missing names on save | `site/frame.js`, `site/defeditor.js`, `blocks.js`, `describe/categories.ts` |
| Engine | every word in the profile chain (Dan's lock, 1:47 PM): `profiles/<Name>/grammar.json` holds words, remove and meanings, proved for each chain; `profile.grammar`; value types per profile (`valuetypes.* --profile`) | `steps/core.ts`, `lexicon/definitions.ts`, `lexicon/valuetypes.ts`, `steps/ops.ts` |

Not built, so there is nothing to test yet:

- the optional view with every test nested under the master block, and Blockly editors for definitions other than element types (value types, verbs, shortcuts keep their Inspector actions);
- retiring the old dialogs (the parity gate);
- the Project map's removal.

## What to run (Windows, Chrome only, targeted; no full regression)

1. **E2E that moved buttons touch.** These now open the menu first through `clickMoved`, and no assertion changed: `builder`, `logview`, `machines`, `picture`, `profiles`, `projectview`, `settings44`, `ui2026`. Also run `workbench.e2e.ts`, `steps34.e2e.ts`, `logview2.e2e.ts` (the toolbox is now a category toolbox; the flyout test opens category 0), `data48.e2e.ts`, `categories46.e2e.ts` and `profileview.e2e.ts`. If a locator fails only because a control is hidden, report it; do not change assertions.
2. **HCR cases.** 54, 55 and 56 (updated wording), and the new 59 to 64 in `docs/regression/hcr.md`. Drive the A side over the CLI against a live Workbench in the direct dynamic way, as before.
3. **Words in the profile chain**, on a scratch project:
   - Run `profile.new Pega`. Then `profile.grammar Pega --action remove --key near`: a step with `near` must fail to read when `profile: Pega` is set, and read without it.
   - Run `profile.grammar Pega --action meaning --key acting:verify --value '{"soft":false}'`: under Pega, a failing `verify` stops the test.
   - Run `valuetypes.save order-id 'PEGA-\d{6}' --profile Pega`: under Pega a check on `order-id` uses that pattern.
   - In the Definitions tree, open an own element type as blocks, add a variant with "uses the find rule of" another type's variant, and save. Then make it point back at itself: the save must be refused and the file left as it was.
   - Click the master block above the canvas, change one setting, and collapse it again. `pb_settings/master.ts` must change the same way the dialog changes it.
4. **The window by hand** (a few minutes): resize and collapse each panel and reload; the light theme; the keyboard (arrows in the trees, Esc in menus, the `?` shortcuts list); a 1000 px wide window.

## Round 2: the full build from the reviewed plan (Dan, 4:44 PM lock) and the fixes for your GUI findings

Run these after the list above, Windows and Chrome only, each once. Your nine findings and their fixes are in `docs/review/gui-fixes-2026-12-14.md`.

1. **E2E files new or changed since the first run of this brief:**
   - the fixes for your findings: `chatanswer`, `layout1000`, `defsreveal`;
   - the master block in the canvas: `masterframe`, `ui2026`;
   - the pill magnifier (every value opens in place; Esc closes; one Ctrl+Z undoes the visit): `pills`, `steps34`;
   - the canvas cleanup (no header blocks, block info, in-place bars): `canvasclean`, `workbench`, `editor`;
   - the snapshot of what the person sees: `wbsnap` (log its size and time; they set gap G220's budget);
   - the shared selection: `selection`, `fullmode`;
   - play from a block, play a selection and the trail: `playhead`;
   - marks and notes on named parts, the floating Chat: `wbmark`;
   - tutorials and the scratch area: `tutorial`;
   - fused definitions (`:>` rows on top of the next step, `<:` rows under the one before, saved byte for byte; a thing found only when first used): `fused`.
2. **HCR cases** 65, 66, 68, 69, 71, 72 and 73 in `docs/regression/hcr.md`.
3. **By hand, a few minutes:**
   - Select a step and press the play bar's "Play from here", then select two steps and "Play selection". Press Pause, then Continue; press Stop. While it runs, the step running now should be drawn strongest and the two before it dimmer.
   - From the CLI against the live Workbench: `pause.request pause`, `trail.state`, `pause.resume continue`; `test --files tests/x.spec.ts --from "<a step's sentence>"` and `--only`.
   - `wb.mark` a block, a toolbox block (`palette:<type>`), an Explorer row and a button, each with a note; scroll and zoom the canvas; the marks and notes must stay on their parts. `wb.unmark --all`.
   - `spec.tree`, `spec.scope --line N --run last`, `grammar.card`, `grammar.suggest "<a near miss>"`: note reply sizes.
   - Editing a definition that ships with PlayBlocks offers only "Copy to <profile> and edit" (Dan's 5:36 PM lock).
4. **Report** each failing check with its file and the smallest step that shows it. Never weaken, skip or delete a test.

## Metrics to gather (as before)

- Round trips and reply sizes for:
  - `wb.state`;
  - `defs.tree` at the top, a profile, and a group with `--counts`;
  - `project.search` on the dogfood project.
- Wall time of the first page load and of opening the largest spec.
- Any console errors on load.

Report as before in `docs/review/`, with each finding's file and the smallest step that shows it.
