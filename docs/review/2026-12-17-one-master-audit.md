# One master: the audit (principle 25)

Dan, 2026-12-17 11:27: the core logic and the grammar are the master that drives every representation of them, the meta level (what a definition is made of) included; no logic kept twice. This page lists every place found where a representation kept its own copy, the master it now reads, and what is left. A line is deleted when it is done.

How it was searched: every table, word list and regular expression in the Workbench's pages (`src/workbench/site/*.js`) that states a fact about the grammar, a definition, a setting or the library; every list in the library that repeats another; and the compiler's unused code (`tsc --noUnusedLocals`).

## Done

The definition kinds' sections (the registry), an element type's and a value type's parts (one table each, the loader and the editor reading them), the settings panel's rows and their choice check, Playwright's option groups and value origins, the editor's quiet and loop looks and the type an action acts on (the grammar's tags and reading), and the unused second sentence reader in `src/steps/grammar.ts`. On the way the duplicates showed what they cost: the editor's copy of the switch-off kinds had the verb way's kind misspelt, the type loader dropped two parts the editor offered (`columnOnly`, `data`), and seven settings had no row in the panel.

## Left, each with its master (largest first)

1. **The reference language read twice.** `pills.js` has its own reader and writer of `{{…}}` references (layers, picks, prefixes, truth modes, positions, wrappers), beside the template module's (`src/template/expr.ts`). Master: the template module, served to the page as the lexicon is (`src/workbench/libserve.ts` serves `/lib/lexicon/*.js`); the pills draw what `parseExpr` reads and write with `formatExpr`.
2. **The writer.** `src/steps/write.ts` and `src/steps/grammar.ts` write sentences back from the runner's plan with their own knowledge of words and order. Check what of it the grammar's templates already say, and write from them.
3. **The parts of a value type, in the loader and the save op**: the file loader (`valueTypeFromFile`, `src/steps/session.ts`) and the `valuetypes.set` operation's parameters name each part by hand. Read them from `VALUE_PARTS` by each part's kind.
4. **Settings: the rest of the check**: the shape of map settings (machines, health, desktop lease, bench …) is stated by hand in the check, and the settings' TypeScript types repeat the choices. Read both from the rows.
5. **Trigger moments of the `whenever` block**: `WHEN_CONDS` (`blocks.js`) and the moments in `app.js`. Master: the library's trigger table (and the grammar's `when.*` templates, which say the same moments in words).
6. **Word kind names in the menus**: `KIND_LABEL` and `DEF_GROUPS` (`profiles.js`), `OPTION_KINDS` (`sentence.js`). Master: a label beside each kind in the grammar's definitions.
7. **Joiners**: `JOINS` (`sentence.js`). Master: the grammar's joiners and marks.
8. **If it fails, and true when**: `FAILS` and `TRUE_WHEN` (`blocks.js`). Master: the library's failure modes and condition helpers.
9. **Parameter types of a new step or function**: `TYPES` (`app.js`). Master: the value type registry.
10. **The audit's categories**: `AUDIT_CATS` (`app.js`). Master: `AUDIT_CATEGORIES` in the settings check.
11. **Position words without a number**: a word filter in `sentence.js`. Master: the grammar's position words, by their templates.
12. **Small words skipped when a run's phrase is matched to its block**: `SMALL` (`look.js`). Master: the grammar's articles, joiners and fixed words.
13. **The block groups of the Blocks tab**: `BLOCK_GROUPS` (`profiles.js`). Master: the block catalog (`blockcatalog.js`) and the grammar's kinds.
14. **Quote kinds**: `QUOTES` (`sentence.js`). Master: the grammar's lexer. Waits on Dan's quote kinds answer for what the list holds; the editor reads it either way.
15. **The describe module's own reader** (`parseDescription`). Waits on Dan's quote kinds answer (`docs/open-items.md`).
16. **Mouse paths**: the driver's `path` option type repeats the type parts' `MOUSE_PATHS`; the driver sits below the describe module, so the table moves to the driver and the parts read it.
