# Chat "build-a-1220"

status: ended
purpose: Lane A, the grammar: roadmap phase 3e (small copies: types.ts, word forms, mouse paths, the alias guard)
started: 2026-12-20T02:36:00Z
last seen: 2026-12-20T03:35:27Z
inbox mark: 2026-12-20T03:04:43Z

## Log
- 2026-12-20T02:36:00Z started: Lane A, the grammar: roadmap phase 3e (small copies: types.ts, word forms, mouse paths, the alias guard)
- 2026-12-20T02:40:25Z claimed phase-3e-type-names
- 2026-12-20T02:40:27Z claimed phase-3e-mouse-paths
- 2026-12-20T03:12:36Z 3e: pushed d67def4 (types from their definitions, one name one definition, word forms by one set of rules, the switched-off state bug); mouse paths with the builder
- 2026-12-20T03:12:41Z released phase-3e-type-names: pushed d67def4: the grammar reads the catalog's and lexicon's own types (src/backbone/types.ts, its writer and test gone), one name is one definition (refused as a set of types loads; Sort Control has no other name), word forms by one set of rules (formByRule; agree and toS gone), a state taken out takes its opposite and end state with it (profileeditor.e2e passes)
- 2026-12-20T03:13:29Z claimed bug-sentence-draws
- 2026-12-20T03:35:22Z released phase-3e-mouse-paths: pushed 5861dbd (background builder): a mouse path is named by its grammar adverb everywhere; MOUSE_PATHS and PATH_ADVERBS gone; the type part names its words by tag (words: 'path') and the steps module fills its choices; checked as a type loads
- 2026-12-20T03:35:24Z released bug-sentence-draws: pushed 3d225bc: sentence.js finds each phrase, thing, value and line block by draws in the block catalog; the reading's 'other' phrase is the page's own block
- 2026-12-20T03:35:27Z ended: Lane A: phase 3e on main (d67def4, 5861dbd, 3d225bc, 5232e9a): types from their definitions, one name one definition, word forms by one set of rules, mouse paths by the grammar's adverbs, the sentence blocks follow the catalog, a switched-off state takes what rests on it. Lane A has no roadmap phase left; plan.md's table says what remains.
