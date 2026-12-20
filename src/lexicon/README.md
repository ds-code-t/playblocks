# lexicon

What the step grammar's words mean. Library side, depends only on `registry`. Nothing here reads text: the grammar (`src/backbone`) reads every line, and the binder (`src/steps/bind.ts`) makes the tree this module runs and writes (`readQuery` and `readCheck` there read a description or a check handed in by code).

- `tree.ts`: the evaluator's tree (things, values, lists, filters, claims, checks; `Words`, a piece the Workbench's rows hold as typed until the line is read again), and the writer (`writeOperand`, `writeClaim`, `writeCheck`). How a comparison or relation word is written comes from the grammar in force (`useWordForms`, set by `src/steps/core.ts`, and by the Workbench's page from `phrases.schema`).
- `evaluate.ts`: `Evaluator` runs a tree over any source through an `Adapter` (find, state, relate, text, read, same, value). Checks tally by the two questions (empty set, then members); actions get their targets (`every` fails on empty by the setting, `any` does nothing, `no` acts on nothing). The order words (`ORDER_WORDS`) are looked up by their key in the grammar; `compareStated` compares two values of a step by the plan's comparing word and adverb, for both runners.
- `text.ts`: how a comparing adverb sees text (its definition's `sees`), the words that compare text (`TEXT_WORDS`), and the one text match (`textMatches`) and name pattern for a page finder (`namePattern`); the element types hand them on to the snapshot and the drivers.
- `definitions.ts`: the meanings a type, a variant, a profile or the project overrides: comparison modifiers (each shipped one says how it sees text), comparison words per what they hold, quantifiers, acting words and how a state shows (`{ shows }`, a selector or a query, or `{ like }` another state), keyed by the word.
- `valuetypes.ts`: the value types with a pattern and a check (number, date, phone, address …), keyed by their word, and the units of a duration.
- `quantity.ts`: the how-many table. `data.ts`: data elements. `forms.ts`: how English words change form: the usual rules (`formByRule`), by which the grammar makes every word's forms that its definition does not give; the editor's guess at a type's plural from a short dictionary of irregular nouns (`pluralOf`); the spell check (`closest`).
- `steps.ts`: the loop heads and limits as the runner holds them, written back, and the one-quantified-slot rule.

Tests: `node --test src/lexicon/*.test.ts` (the worked examples run on a plain tree; the trees come from the grammar's reading, and those the grammar has no wording for yet are written out).
