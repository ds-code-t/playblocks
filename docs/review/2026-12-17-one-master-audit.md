# One master: the audit (principle 25)

Dan, 2026-12-17 11:27: the core logic and the grammar are the master that drives every representation of them, the meta level (what a definition is made of) included; no logic kept twice. This page lists every place found where a representation kept its own copy, the master it now reads, and what is left. A line is deleted when it is done.

How it was searched: every table, word list and regular expression in the Workbench's pages (`src/workbench/site/*.js`) that states a fact about the grammar, a definition, a setting or the library; every list in the library that repeats another; and the compiler's unused code (`tsc --noUnusedLocals`).

## Copies, each with its master

2. **The parts of a value type, in the loader and the save op**: the editor and the code-only list read `VALUE_PARTS` and `VALUE_CODE_PARTS` (`src/lexicon/valueparts.ts`); the file loader (`valueTypeFromFile`, `src/steps/session.ts`) and the `valuetypes.set` operation's parameters still name each part by hand. Read them from the table by each part's kind.
4. **Settings: the rest of the check**: the panel's rows and the choice check are one list (`SETTING_ROWS`, `src/steps/settings.ts`); the check still states the shape of map settings (machines, health, desktop lease, bench …) by hand, and the settings' TypeScript types repeat the choices. Read both from the rows.
5. **The reference language's words**: layers, picks, prefixes and truth modes in `pills.js`. Master: the template module's own tables.
6. **Trigger moments of the `whenever` block**: `WHEN_CONDS` (`blocks.js`) and the moments in `app.js`. Master: the library's trigger table.
7. **Word kind names in the menus**: `KIND_LABEL` (`profiles.js`) and `OPTION_KINDS` (`sentence.js`). Master: a label beside each kind in the grammar's definitions.
8. **Joiners**: `JOINS` (`sentence.js`). Master: the grammar's joiners and marks.
9. **Quote kinds**: `QUOTES` (`sentence.js`). Master: the grammar's lexer. Waits on Dan's quote kinds answer for what the list holds; the editor reads it either way.
11. **If it fails, and true when**: `FAILS` and `TRUE_WHEN` (`blocks.js`). Master: the library's failure modes and condition helpers.
12. **Parameter types of a new step or function**: `TYPES` (`app.js`). Master: the value type registry.
13. **Position words without a number**: a word filter in `sentence.js`. Master: the grammar's position words, by their templates.
14. **Small words skipped when a run's phrase is matched to its block**: `SMALL` (`look.js`). Master: the grammar's articles, joiners and fixed words.
16. **The describe module's own reader** (`parseDescription`). Waits on Dan's quote kinds answer (`docs/open-items.md`).
