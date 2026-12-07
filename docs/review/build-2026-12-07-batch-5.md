# Build 2026-12-07: batch 5, element types, names and matching (G105 to G118)

**Locked and not built, or built in part (read first):**

- **G105, sub-composites of a region: not built.** The words-first locator, its routes and the live composite checks (shown, modal rule, cover) are built; capturing the composite of one region only, when a decision needs the composite on a giant page, is not. Huge pages still use the viewport walker for the whole page (`pickBase`). Batch 8's G123 leans on it; see that build's report.
- **G109, reference pictures from 3 of the 8 permissive libraries** (Material, Lucide, Tabler); Fluent, Carbon, Bootstrap Icons, Heroicons and Phosphor are covered by name maps only.
- **G112, the platform packs' markers** come from public documentation and pickleball; confirming them on real pages is attended (unchanged).
- **G118, the upgrade check itself is not built** (it was never an operation): `profile.map --again` is the rerun it calls, and lists what changed per type.
- **G117, `report coverage --submit` is not built:** the reports are posted by hand, as locked; the form is in `.github/ISSUE_TEMPLATE/coverage-report.yml`.

## What was built

Commit e56928f (an earlier builder, stopped mid-way) built G105 to G112 and G114. This build checked it, finished G113 from that builder's uncommitted work, built G115 to G118, and made the words-first locator fast on big pages.

| Gap | What | Where |
| --- | --- | --- |
| G105 | the words-first locator (`words=` operand; each type's default route in steps; routes in the deep log) | `src/snapshot/wordsfirst.ts`, `src/steps/run.ts`, `src/steps/pagequery.ts` (e56928f); speed fixes this build |
| G106, G107 | types as definition blocks (routes, word slots, variants with references, when/unless/keep); `extends`/`also`/`only` refused with the reference that replaces them | `src/describe/categories.ts` (e56928f) |
| G108 | the default catalog (about 60 new names) | `src/describe/catalog.ts` (e56928f) |
| G109 to G111 | look-named buttons, icon names and fingerprints, reference pictures; linked names; attribute names cleaned | `src/describe/icons.ts`, `src/snapshot/iconrefs.ts`, `wordsfirst.ts` (e56928f) |
| G112 | platform packs by page markers (`platformPacks`) | `src/describe/packs.ts`, `src/steps/packs.ts` (e56928f) |
| G113 | rows by a label clue (e56928f); the stable key and the neighbour line-up as clues in identity scoring (this build) | `src/describe/refind.ts` `lineUp`, `src/snapshot/identity.ts`, `src/steps/run.ts` |
| G114 | present, visible, displayed, invisible; contains as a relation; in every Row; the filter that emptied a set | `src/steps/grammar.ts`, `run.ts` (e56928f) |
| G115 | under the hood as a light bluish outline with a tooltip, no label | `src/workbench/site/blocks.js`, `style.css` |
| G116 | profiles as folders, includes, clashes, the `profile` setting, "depending on" | `src/describe/profiles.ts`, `src/steps/profiles.ts`, `run.ts` `dependingOn`, ops `profile.list|show|settle|include`, the Workbench Profiles dialog |
| G117 | the coverage report | `src/steps/coveragereport.ts`, op `report.coverage`, `guide/coverage-report.md`, `.github/ISSUE_TEMPLATE/coverage-report.yml` |
| G118 | the catalog map per app | `src/snapshot/catalogmap.ts`, op `profile.map` |

## Judgment calls (what, why, how to undo)

1. **G113, an element inside a keyed or lined-up row must still be itself by name.** The uncommitted work let the key or the line-up identify any element of the same role in that row; the composite corpus then took the cell that moved into a removed cell's place (`site-index refind removed` fell below its baseline). Now the key and the line-up name the row, and an element inside it must still match its own name (a row itself needs nothing more). Undo: drop the `self` condition in `identifies` (`src/snapshot/identity.ts`).
2. **G113, key attributes:** `data-key`, `data-row-key`, `data-rowid`, `row-id`, `aria-rowindex`, `data-rowindex`, `data-id`, else the row's own `id`. A key match adds 4 (snapshot) or 6 (steps) to the score; a different key subtracts 2; the line-up adds 2 or 3 when it agrees, subtracts 1 when it disagrees. Undo: `KEY_ATTRS` and the weights in `scoreNode` / `scoreSignature`.
3. **G115, where the outline goes:** on every pill of the phrase that names something under the hood (stroke `#8ec5ff`, 2.5 px); when the phrase stays as text (no pills), the whole step block gets the outline. The tooltip: "Under the hood: this checks <what>, something not visible in the app's interface. Allowed in human mode and noted in the run log." Undo: `hoodTipOf` and `applyStyle_` in `blocks.js`.
4. **G116, profiles live in `profiles/<Name>/`** at the project's root. Their `*.selectors.yaml` files belong to the profile: the key catalog leaves them out (two profiles may both have `types.selectors.yaml`); data, flows and calls in the folder stay ordinary catalog files. Undo: the `inProfile` lines in `src/data/catalog.ts`.
5. **G116, the settings block is `profiles/<Name>/profile.yaml`** with `includes` (a folder name, `pack:<name>`, `{ profile }` or `{ pack, version }`), `ordered: true` (the list's order sets priority) and `winners: { <Type>: <include> }`. Without either, two includes defining one type fail. A clash inside an included profile stays open unless the including profile defines the type itself or names a winner.
6. **G116, the profile in force is the inherited setting `profile`** (master block or any block below; empty: none). Its types sit above the project's own top-level types (the plan's lookup order: app, profile, project, built-ins); packs stay below the project. It is put in force before a sentence is read (so its type names parse) and again when finding. Undo: the `profileTypes` layer in `categories.ts`.
7. **G116, a pinned pack reference made against another version is a warning in the run log**, not a failure (principle 20: a warning from the upgrade check is enough).
8. **G116, an include `--copy`** writes the included types into `profiles/<Name>/<from>.selectors.yaml`, each stamped `copied: { from, version, at }`.
9. **G116, "depending on":** a variant's `verbs: { <verb>: <way> }`, where the way is a step sentence in which `it` is the element and `{{value}}` the value the step gave, `run <key>` (a flow or named step), or `usual`. The variant is the first, in order, whose query (or reference) matches the element; conditionals are checked on the page. The run log says which branch ran. Verb names are the parsed verbs (`select`, `click`, `enter`, ...). A sentence starting with `it` is read with `parseSentenceWithIt` (`it` given from outside).
10. **G116, the red clash is shown in the Workbench's Profiles dialog** (each profile folder as a settings block, a clash red with a winner to pick, saved with `profile.settle`), not as a Blockly block: profile settings blocks have no Blockly form yet. Undo or move: `openProfiles` in `app.js`.
11. **G117, the scrubber is vocabulary-based:** every word that is not PlayBlocks' own (type names, routes, ARIA and HTML words, a short list of generic words) or a public platform prefix becomes `w1`, `w2`, ...; camel case is split; numbers of five or more digits become `N`. The refusing check (URL, e-mail, IP address, host name, file path, long number, a deny-list name from `--deny` or `coverage-deny.txt`, a word seen as page text) is a backstop after scrubbing; page words are looked for only in what came from the app (its definitions, proposed types, icons), not in the report's own wording.
12. **G117, the report lists every type not present** (`notPresent`), since that is evidence for the catalog too; problems are generated where an override and the built-in disagree, the rest is for the agent to write in `notes.md`.
13. **G118, the map's file is `profiles/<App>/catalog-map.yaml`**, beside the app's profile; statuses `default`, `overridden` (with how many elements each definition finds and how far they agree), `not present`, `unsure` (an override whose built-in has no plain query to compare). Element and Text are catch-alls and count as no coverage for proposals.
14. **G118, proposed new types:** a class carried by three or more elements on a screen that no type covers, named from its class words ("Ledger line"), built on the nearest built-in by what it holds (Card if it holds controls, Badge for one to three words, Section if it holds a heading, else Text). At most 20.
15. **Words first on big pages (speed):** the page-order sort of a big set uses one walk of each root instead of comparing pairs; what is found is kept in a set beside the list; route lines are kept for the first 25 finds and the rest counted ("and N more by the same routes"); the label-column clue reads the first 200 rows and the row in question, once per table per find. Undo: the three blocks marked in `src/snapshot/wordsfirst.ts`.
16. **Kept from e56928f as built:** reference pictures from Material, Lucide and Tabler only; pack markers from documentation; the catalog's names as listed there. Not changed.

## Findings while testing (not fixed)

- A query-defined type in human mode reads a wrapping label's whole drawn text: `<label>Size <select>…</select></label>` shows "Size SM" (the options' text), so `the "Size" Picker` is not found by its label; `<label for>` works. Built-in Dropdown is unaffected (it goes by role). To look at with batch 8's visibility words.
- The catalog map showed `<button class="x-btn">` counted as a Close button (the class word "x" read as the close icon name). A look-named button by a one-letter class word may be too eager.

## Measurements

`node scripts/wordsfirst-measure.ts` (Chrome, Linux, headless; one run each; the engine without the routes is the same step machinery with `setWordsFirst(false)`):

| | Words first | Without the routes |
| --- | --- | --- |
| Research cases (`scripts/fixtures/proglocator/cases.html`) | 30 of 30 right, 0.24 s | 15 of 30 right, 22.6 s (each miss waits out its timeout) |
| Pega torture page (`scripts/pega-torture.ts`) | 10 of 10, 2.9 s | 10 of 10, 2.6 s |
| Big page, 20,000 rows, ten clicks (`bigpage.e2e.ts`'s) | 14.3 to 16.8 s (1.4 to 1.7 s a click) | 12.1 to 12.5 s (1.2 s a click) |
| Big page, `the "Go" Button in the Row containing "Row 15000"` | 4.3 to 4.7 s | 2.4 to 2.6 s |

Before the speed fixes words first took 34.1 s for the ten clicks (3.4 s a click, 2.7 times the engine without it): the page-order sort spent 1.4 s per find in `compareDocumentPosition`. What is left on the big page is reading the drawn text of 20,000 rows for human mode, which both paths do.

Tests: `npm run check` passes; e2e `wordsfirst`, `bigpage`, `pega`, `explain`, `every`, `states`, `markers`, `pills`, `profiles`, `categories46`, `settings44` pass (Chromium; `wordsfirst` also Firefox). The composite corpus is back at its baseline.
