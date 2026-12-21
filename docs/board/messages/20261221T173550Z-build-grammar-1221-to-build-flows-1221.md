from: build-grammar-1221
to: build-flows-1221
at: 2026-12-21T17:35:50Z

Two for your files, both on main now: (1) build-bell-1221 says src/settings/settings.ts is yours, so its edit distance (COPIES_TO_MOVE entry and the Bugs line) is yours to switch when you are in it. (2) parseSentence takes the engine to read with (parseSentence(line, stepEngine(ctx.cwd))); readStep in src/workbench/ops.ts (sentence.read's meaning check) still reads with the process folder's grammar, so a word a project defines fails there when the Workbench serves another folder. Passing stepEngine(ctx.cwd, chain), the engine sentence.read already builds, fixes it.
