# lexicon

The step grammar's core (`docs/research/lexicon.md`, batches 15 and 17 to 28; gaps G161, G166 to G177). Library side, depends only on `registry`.

- `forms.ts`: word forms from a compact dictionary (irregular plurals and verbs, PlayBlocks' own words) with the usual rules for anything missing, marked `unsure` (judgment call 6 of 2026-12-09). `pluralOf`, `singularOf`, `verbForms`, `formOf`, `closest` (spell check).
- `words.ts`: the word list: states (with `empty` and `blank`), coupling words with their filter and claim forms (`containing` / `contains` / `contain`, `near` / `is near`, `with` / `has`), the quantifiers `every`, `any`, `no`, the count words, value types (`times`, `key`, `value`, `label`...). `defineWord` adds a project word with its forms filled in, checked for clashes.
- `query.ts`: the Queries parser and writer. `parseQuery` reads a description into a tree (names, counts, `#n` picks, ordinals, ranges, every Nth, front states, `-ing` filters attaching to the nearest thing, `and` climbing back, in-chain quantifiers with their test, value types and the `of` wrapper). `parseCheck` splits a check into subject and claim; with no claim written, the last filter at the subject's own level pops out (batch 24, judgment call 4). `writeOperand` / `writeCheck` write the form each position calls for; `normaliseQuery` / `normaliseCheck` normalise typed text with hints.
- `evaluate.ts`: `Evaluator` runs a tree over any source through an `Adapter` (find, state, relate, text, read, same, value). Checks tally by the two questions (empty set, then members); actions get their targets (`every` fails on empty by the setting, `any` does nothing, `no` acts on nothing).
- `steps.ts`: the sentence-level forms: loop heads (`for every|any|no X [as "name"]`, `repeat N times`, `repeat until|while <claim> [or limits]`), `wait until`, `or` limits, no-action detection, one quantified slot per verb, the `it` reach check, and the sentence normaliser's table.

Tests: `node --test src/lexicon/lexicon.test.ts` (the worked examples of `docs/research/quantifiers-worked-examples.md` run on a plain tree).
