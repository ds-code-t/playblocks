# Chat "build-c-1219"

status: ended
purpose: Lane C, the tables: phases 2c, 2d, then 8 of the build roadmap (2a and 2b are on main)
started: 2026-12-19T06:49:50Z
last seen: 2026-12-20T01:54:14Z
inbox mark: 2026-12-19T07:55:48Z

## Log
- 2026-12-19T05:07:19Z started: Lane C, the tables: phases 2a, 2b, 2c, 2d, then 8 of the build roadmap
- 2026-12-19T05:07:36Z claimed phase-2a-settings-table
- 2026-12-19T05:32:16Z 2a: the settings table is built and committed; running the checks before the push
- 2026-12-19T05:42:47Z released phase-2a-settings-table: Pushed: src/settings (table.ts, kinds.ts, settings.ts, master.ts, whenever.ts); the copies are deleted; plan, open items and the second-pass list are current
- 2026-12-19T05:43:13Z claimed phase-2b-kinds-carry-their-parts
- 2026-12-19T06:02:24Z 2b: defineKind is the one way to make a kind; defs.add/change, the schema, grammar.words and the reference pages read it; 7 kinds added; tests next
- 2026-12-19T06:09:28Z 2b: kinds built, guard test and targeted e2e pass; running the full check before the push
- 2026-12-19T06:18:27Z 2b pushed (4fb41c2): defineKind, the editor's form and defs.add read each kind's parts, 7 kinds added, check passes
- 2026-12-19T06:26:45Z released phase-2b-kinds-carry-their-parts: Pushed (fb8b45d, 4fb41c2): defineKind in src/registry/definitions.ts, every shipped kind in src/steps/kinds.ts; the editor's form, defs.add, defs.change, the registry and the reference pages read it; SHAPE, the kind lists and the ladders are deleted
- 2026-12-19T06:35:34Z ended: Lane C: 2a (the settings table, src/settings) and 2b (defineKind, each kind carries its parts) are on main; plan, open items and the second-pass list are current. Left for the chat that continues: 2c, 2d, then 8. 2c builds on lane A's 3d move of the step-sentence reader out of src/workbench/spec.ts.
- 2026-12-19T06:49:50Z started: Lane C, the tables: phases 2c, 2d, then 8 of the build roadmap (2a and 2b are on main)
- 2026-12-19T06:50:12Z claimed phase-2d-workbench-lists
- 2026-12-19T06:50:58Z claimed phase-8-op-lists
- 2026-12-19T07:05:13Z released phase-8-op-lists: Pushed 984c107: each operation names its group and whether MCP lists it; OP_GROUPS (names), CORE_TOOLS, PERSON_TOOLS and the core-tools line are read from the operations
- 2026-12-19T07:05:22Z claimed phase-8-tools-guide
- 2026-12-19T07:05:26Z 2d builder: blocks, styles, commands are kinds (src/workbench/tables.ts), served as tables.js; tutorials.json; colour roles in roles.css; guard in check-page-words; now tsc, docs, check, e2e
- 2026-12-19T07:06:48Z claimed phase-2c-table-of-structures
- 2026-12-19T07:09:57Z phase 8 tools page: designing the guide fact (layer, next, rank) on each operation; generator next
- 2026-12-19T07:12:33Z phase 8 tools page: guide fact on 48 operations, generator and test written; running backbone and check
- 2026-12-19T07:13:46Z 2d builder: committed locally, npm run check parts pass, build ok; running targeted e2e (tutorial, fullmode, look, panels, swatch, wbmark, valuestyles)
- 2026-12-19T07:20:23Z phase 8 tools page pushed (2db1d75): guide/tools.md written from each operation's guide (layer, next, rank) and a frame in src/cli/toolsguide.ts
- 2026-12-19T07:26:49Z released phase-8-tools-guide: Pushed 2db1d75: guide/tools.md is generated from each operation's guide fact (layer, next) and a short frame (src/cli/toolsguide.ts), checked against the file on disk
- 2026-12-19T07:26:55Z 2d builder: phase 2d pushed as b6ebf26 (npm run check passes; targeted e2e pass); docs/plan.md lane C row now 2c, then the rest of 8
- 2026-12-19T07:35:59Z released phase-2d-workbench-lists: Pushed b6ebf26: blocks, styles and commands are kinds (src/workbench/tables.ts), served as tables.js; tutorials a data file; colour roles in roles.css; the page-words check refuses a served table or a colour in a page script
- 2026-12-19T07:57:11Z 2c: table of structures (src/workbench/structures.ts) in; catalog, Blocks tab, file blocks, menus, spec reader and guide/blocks.md read it; running the e2e next
- 2026-12-19T08:01:49Z claimed phase-8-phrases-from-examples
- 2026-12-20T01:43:17Z released phase-8-phrases-from-examples: Pushed: phrases, the add-step picker and the coverage map read each template's and word's own example; PHRASES deleted (only its readers touched in lane A's files, as agreed)
- 2026-12-20T01:54:07Z released phase-2c-table-of-structures: Not on main: the work is on branch lane-c-2c (rebased on main at 39df0f3), npm run check fails two tests there (agentguide: the guide names pb_line as a tool; defs.tree: wb.blocks no longer finds the block that holds a verb). The next lane C chat finishes and pushes it.
- 2026-12-20T01:54:09Z ended: Lane C: on main 2a, 2b, 2d and from phase 8 the operation lists, guide/tools.md, phrases and the coverage map. 2c is on branch lane-c-2c with two failing tests; left: finish 2c, then the guide's grammar chapter and the gallery.
- 2026-12-20T01:54:14Z ended: Lane C: on main 2a, 2b, 2d and from phase 8 the operation lists, guide/tools.md, phrases and the coverage map. 2c is on branch lane-c-2c with two failing tests; left: finish 2c, then the guide's grammar chapter and the gallery.
