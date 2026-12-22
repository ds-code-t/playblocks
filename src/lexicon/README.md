# lexicon

What the step grammar's words mean, and the one place a value is read and compared. Library side, depends on `registry` and `paths`. Nothing here reads a step: the grammar (`src/backbone`) reads every line, and the binder (`src/steps/bind.ts`) makes the tree this module runs (`readQuery` and `readCheck` there read a description or a check handed in by code).

## Values

- `valuetypes.ts`: what a value type is made of (`ValueTypeDef`) and which types are in force: the shipped ones, the project's, and each profile's where it is in force. They form a tree under `data`; a type with no `of` stands right under it. Also who says the locale, the blanks and the profiles.
- `types/`: the shipped types by family (`number`, `text`, `address`, `dates`, `measures`, `money`, `color`, `structure`), each with the writings it reads and refuses, which a test runs. `raw`, `mask`, `resolve` and `unmask` are in the table too: no kinds of value, but ways of handing one on (`useHandingOn`). YAML and XML are read by the steps module's libraries (`useStructures`).
- `reading.ts`: the one path. `readValue(value, type)` matches the text with the writings of the type and of each type above it, reads it to its plain form, and comes down the line again asking each variant whether the value is one of it; the first that says no is named, with why. `plainOf` gives the plain form or stops the step; `convert` writes it the type's way; `isOf` answers `is a number`; `valuesIn` and `lookIn` find the values in a text by the same writings; `writtenAs` says which kinds a text is wholly written as; `membersOf` gives a value's parts; `wrongExamples` checks a type's examples.
- `compare.ts`: the one comparison (`compare`, `between`, and `kindsHeld`: the values of a kind that stand where a comparing word asks for one). One side with a type: the other is read as it. Neither: two texts, seen as the adverb says. An order word needs a type, and takes the one both are written as when none is named.
- `valueparts.ts`: the parts of a value type as data, which the loader, the editor and `valuetypes.save` read, and the parts only code can say.

## The evaluator

- `tree.ts`: the evaluator's tree (things, values, lists, filters, claims, checks; `Words`, a piece the Workbench's rows hold as typed until the line is read again). It writes nothing back: a step's words are its reading's, written by the grammar (`src/backbone/write.ts`).
- `evaluate.ts`: `Evaluator` runs a tree over any source through an `Adapter` (find, state, relate, text, read, same, value). Checks tally by the two questions (empty set, then members); actions get their targets (`every` fails on empty by the setting, `any` does nothing, `no` acts on nothing).
- `text.ts`: how a comparing adverb sees text (its definition's `sees`), the words that compare text (`TEXT_WORDS`), and the one text match (`textMatches`) and name pattern for a page finder (`namePattern`); the element types hand them on to the snapshot and the drivers.
- `definitions.ts`: the meanings a type, a variant, a profile or the project overrides: comparison modifiers (each shipped one says how it sees text, and `numerically` the type it reads both sides as), comparison words per what they hold, quantifiers, mode words (what a step's failure does: `{ ifItFails }`) and how a state shows (`{ shows }`, a selector or a query, or `{ like }` another state), keyed by the word.
- `quantity.ts`: the how-many table. `data.ts`: data elements. `forms.ts`: how English words change form: the usual rules (`formByRule`), by which the grammar makes every word's forms that its definition does not give; and the editor's guess at a type's plural from a short dictionary of irregular nouns (`pluralOf`).
- `steps.ts`: the loop heads and limits as the runner holds them, written back, and the one-quantified-slot rule.

Tests: `node --test src/lexicon/*.test.ts` (the worked examples run on a plain tree; the trees come from the grammar's reading, and those the grammar has no wording for yet are written out).
