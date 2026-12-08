# The grammar of step sentences, with the math underneath (held proposal)

Dan, voice, 2026-12-07 17:44: define one consistent grammar for step sentences. It should be extendable without breaking and without constant tweaks, and backed by mathematics, so that any step can be turned into exact relationships. It builds on the element unit (`docs/research/element-unit.md`) and on today's held ideas: a name is a label, `content` is a value word, `with` is a definable relationship word, and a raw value is an open entity. Nothing here is locked. It belongs to group 3 of `docs/open-items.md` (step words), together with item 12 (`every`, `any`, `all`).

## 1. The idea in one paragraph

Every word in a step belongs to one of a small, fixed set of **kinds**, and each kind has a **signature**: what it takes and what it gives back. A step is well formed when the signatures fit together. What a step means is then worked out mechanically from the meanings of its words. This is how formal semantics handles natural language: Montague grammar, and categorial grammar, where words carry types and only fit together one way. The operations themselves are the ones databases already use: selection, projection and semi-join from relational algebra, and the quantifiers of generalized quantifier theory (Barwise and Cooper, 1981). New words never need new grammar rules. A new word is one more entry in the lexicon, declared under an existing kind, so the parser and its meaning stay the same.

## 2. The things a step talks about (sorts)

| Sort | What it is | Examples |
| --- | --- | --- |
| **N**, a node | one element on a page, a desktop app or a snapshot | a button, a cell, a window |
| **S**, a set of nodes, in reading order | what a description finds | `the "Save" Button` |
| **V**, a value | text, number, date, colour, picture, template reference, list | `"Tea"`, `3`, `#d32f2f`, `{{n}}` |
| **B**, a truth value | the result of a check or a condition | `ensure ...`, `if ...` |

A **raw value** (`"Tea"`, `3`, red) is an entity of sort V with no role yet. Its role comes from what stands next to it (section 4). This is Dan's "open to its context".

## 3. The kinds of words and their signatures

| Kind | Written | Signature | Meaning |
| --- | --- | --- | --- |
| **Element type** | Capitalised: `Cell`, `searchable_Dropdown`, `Main Area` | gives S (the nodes of that type in the current scope) | the type's definition (routes, name sources), looked up by layer and source |
| **Value** | quoted text, a number, a colour, `{{...}}`, a list in parentheses | gives V | itself; the quote style sets how it compares |
| **Value word** | lowercase: `name` (implicit), `content`, `text`, `value`, `attribute "x"`, `look` | N → V (a projection) | what a node has: its label, what is inside, its markup attribute, how it is drawn; each type defines its own |
| **State** | lowercase: `checked`, `disabled`, `displayed`, `invisible` | N → B (a predicate) | each type defines it (state slots, G137) |
| **Comparison word** | `is` (implicit), `containing`, `starting with`, `ending with`, `matching`, `greater than`, `at least`, ... | V × V → B | the compare, in the quote style's mode; a type may redefine each one |
| **Relationship word** | `with`, `contains`, `in`, `near`, `above`, `below`, `left of`, `right of`, `after`, `before`, `between ... and ...` | S × S → S (keeps the nodes of the left that stand in the relation to some node of the right) | a semi-join; `with` is the loose one a type may redefine, `contains` the strict one |
| **Position word** | `1st`, `2nd`, `last`, `next` | S → S (one node, by reading order) | picks from the ordered set |
| **Structure word** | lowercase: `group`, `parent group`, `item`, `parent` | S → S | climbs to containers |
| **Quantifier** | `the`, `a`, `every`, `all`, `any`, `no`, `exactly 3` | S × (N → B) → B, or marks how many an action takes | generalized quantifiers (section 6) |
| **Connective** | `and`, `or`, `not`, parentheses | B × B → B, and on S | logic, and union or intersection of sets |
| **Verb** | `click`, `type`, `ensure`, `save`, `if`, ... | takes S (how many, by its quantifier) and values; gives an effect or B | each verb declares what it needs |
| **Context** | a leading `in the X,` or a colon after a phrase | changes the scope the next descriptions are found in | scope restriction |

The capital letter carries meaning: capitalised words name sets of nodes (types), and lowercase words are everything else. This is the locked rule that lowercase words are modifiers.

## 4. How words combine: four rules

1. **A value right before a sorted word is an "is" test on that word's key.** `"Address" Cell` means the Cells whose name is "Address". `"Tea" content` means content is "Tea". `"Ada" value attribute` means the value attribute is "Ada". It is one rule for types and value words alike: the implicit comparison is `is`, and the key is the name for a type and the value itself for a value word. Dan's form `the Cell with the "Tea" content` follows from it.
2. **A comparison word puts a value test on the nearest value word, or on the name if there is none.** `the Cell containing "Te"` tests the name. `the Cell with content starting with "T"` tests the content.
3. **A relationship word joins two descriptions.** `the Row with the red Cell` means the Rows that hold (by `with`'s meaning for Row) at least one node of `the red Cell`. The inner description is found inside each candidate, so it filters only its own element (the locked rule that a context written after an element filters only that element).
4. **`of` applies a value word to a description and gives a value.** `the value attribute of the "Email" Textbox` and `the content of the 2nd "Address" Cell` are terms of sort V, usable anywhere a value is: compared, saved, typed.

Every other combination is filtering: states, colours and positions narrow a set, in order.

## 5. The meaning, worked out

A description means a function from a scope (a set of nodes) to a set of nodes:

```
⟦Type⟧(C)                = { n ∈ scope_Type(C) | isType(n) }
⟦"x" D⟧(C)               = { n ∈ ⟦D⟧(C) | name(n) is x }                      selection σ
⟦D comparison v⟧(C)      = { n ∈ ⟦D⟧(C) | key(n) comparison v }
⟦state D⟧(C)             = { n ∈ ⟦D⟧(C) | state(n) }
⟦D rel E⟧(C)             = { n ∈ ⟦D⟧(C) | ∃ m ∈ ⟦E⟧(scope_rel(n)) : rel(n, m) }    semi-join ⋉
⟦k-th D⟧(C)              = { the k-th node of ⟦D⟧(C) in reading order }
⟦valueword of D⟧(C)      = [ valueword(n) | n ∈ ⟦D⟧(C) ]                       projection π
⟦in E, D⟧(C)             = ⟦D⟧(⟦E⟧(C))                                          scope restriction
```

Every function on the right side (`isType`, `name`, `content`, `rel`, each comparison, `scope_rel`) is looked up in the definition maps (variant over type over the default element, then by source). That is what makes the grammar extendable while the math stays fixed: a project or profile changes what `with` or `content` means for its own type, and the formulas do not change.

Worked examples:

- `the 2nd "Address" Cell` = the 2nd node of σ(name is Address)(Cells).
- `the Row with the "Tea" content Cell`: a value before `content` makes "content is Tea", and the semi-join keeps the Rows holding such a Cell.
- `ensure the value attribute of the "Email" Textbox is "ada@example.com"`: a projection, then a comparison, then an assertion.
- `click every red Button in the "Orders" Table`: a scope restriction, then the colour as a look test, then an action quantified over every node.

## 6. Quantifiers: where item 12 is settled

Quantifiers are relations between two sets: the set A that the description finds, and the set B of nodes for which the rest of the step holds. Generalized quantifier theory gives each one an exact meaning:

| Word | Meaning | On an empty A |
| --- | --- | --- |
| `every`, `all` | A ⊆ B | Classic logic says true (vacuous truth). D5 6 and item 19 say false: "every" carries existential import, A ≠ ∅. |
| `any`, `a`, `some` | A ∩ B ≠ ∅ | false |
| `no` | A ∩ B = ∅ | true (`no X` passes at once on a page that has not drawn: D5 7's third case) |
| `exactly n` | \|A ∩ B\| = n | true only for n = 0 |
| `the` | \|A\| ≥ 1, and the first by reading order (item 14: no ambiguity failure) | fails |

So item 12's open questions become one choice per row, written as a formula, instead of case-by-case fixes. The plural after `any` (D5 7) is a separate question about agreement: does `any Buttons` require |A ∩ B| ≥ 2? English reads it as ≥ 1.

## 7. Why it stays extendable

- **Words are data.** Each word is a lexicon entry: its kind, its spellings and its meaning (a reference to a definition slot). `src/steps/grammar.ts` already reads its verbs and keywords from a schema; the proposal extends that to every kind.
- **Parsing is type-driven.** A word's kind says what may stand beside it, so ambiguity is settled by what fits, not by hand-written exceptions. An example is "with the text" versus "with the Selection" (one is a value word, the other a type).
- **A new word never adds a rule.** A project's `amount` value word, a `beside` relationship word or a `faded` state is a new lexicon entry of an existing kind. The four rules of section 4 already cover how it combines.
- **One meaning for finding and checking.** A filter is σ with a predicate. A check is a quantifier over the same predicate (G140, item 19).
- **Testable as math.** Each formula can be checked against the torture pages and the eighteen everyday kinds of page (G149, G150). For example, the identity `⟦"x" Cell⟧ = ⟦Cell with "x" name⟧` must hold on every page.

## 8. How today's syntax maps (nothing left over)

| Today | Kinds |
| --- | --- |
| `the 2nd "Save" Button` | quantifier, position, value, type |
| `the Button containing "Sav"` | type, comparison, value |
| `the checked "Remember me" Checkbox` | state, value, type |
| `in the "Orders" Table, click the last "View" Link` | context, verb, quantifier, position, value, type |
| `the Section containing the "Total" Text` | type, relationship (`contains`), description |
| `between A and B`, `near`, `above` | relationship words |
| `in the 2nd group`, `the item of` | structure words |
| `the "Country" Dropdown with the Selection "France"` | type, relationship (`with`), type plus value |
| `the Links that are not displayed` | type, state with `not` |
| `has the value attribute "Ada"`, `has no title attribute` | value word (`attribute`), comparison, value |
| `has an error "is required"` | relationship (`with` an Error node), value |
| `"{{n}}" is greater than 3`, `5 is greater than (6, 5, or 4)` | value, comparison, value or list (a list compares under a quantifier, by default "any") |
| `(A is visible, or B is hidden)` | connectives |
| `where "paint~#d32f2f>40%"`, `@selector` | under the hood: a raw predicate, logged |
| `User Alice clicks ...`, `->` joiner, mouse paths | sentence level (actor, joiner, verb modifier), outside the description algebra |

## 8a. Dan's additions (voice, 2026-12-07 17:48)

### Two layers: the description, and the sentence around it

The **description layer** is everything that finds things: element types, values, value types, filters, relationships, positions, structure words and context. It forms one algebra (sections 3 to 5) and is complete on its own. The **sentence layer** is everything that does something with what was found: assertions (`ensure`), actions (`click`, `type`), operations (`save`, calls) and control (`if`, loops). It only consumes descriptions and values, and never adds finding rules of its own. Keeping the two apart means a new verb never touches finding, and a new finding word never touches a verb.

A context phrase belongs to the description layer. `in the "Billing" Section,` means "anything (`*`) in this Section", and the phrase after the comma narrows and filters from there. So a context is a description whose type is still open, and the next description refines it: one scope restriction, the same as `⟦in E, D⟧(C) = ⟦D⟧(⟦E⟧(C))`.

### Value types: lowercase words that say what kind of value a raw value is

Element types (capitalised) say what kind of node something is. **Value types** (lowercase) say what kind of value a raw value is, written right after it:

| Written | Value type | What it does |
| --- | --- | --- |
| `"5" number`, `"5" integer`, `"5.25" float` | number kinds | parse as a number; compare numerically |
| `"#d32f2f" color`, `"red" color` | colour | parse a hex code or a named colour; compare by closeness (the type defines the tolerance) |
| `"2026-12-07" date`, `"1 second" duration` (pickleball's `Step Duration is greater than 1 second`) | date and time kinds | parse and compare as times |
| `"Tea" text`, `"Tea" content` | text kinds | `content` is in this family: a value that, when it meets an element, compares with that element's content |
| `"555-0100" phone-number` | a project's own | custom value types, defined like element types: how to parse, normalise and compare; joined with a hyphen |

Quoting: a value is always quoted (or a bare number), so `"red" color`, not `red color`. A value type therefore plays two roles that turn out to be one:

1. **It types the raw value:** how to read it and how its comparison words work. `"5" number greater than "4" number` compares numbers, not text.
2. **When the value meets an element, the value type picks which part of the element it is compared with.** `the Cell with the "Tea" content` compares the Cell's content. `the Button with the "red" color` compares the Button's drawn colour. `the Cell with the "5" number` compares the Cell's content read as a number. Each element type says, in its definition map, what each value type means for it (its `content`, its `color`, its `number`), with PlayBlocks' defaults.

This replaces section 3's separate "value word" kind: value words are value types. The algebra is unchanged: a typed value `v : T` meeting a node `n` is the test `project_T(n) compare_T v`, where both `project_T` and `compare_T` come from the definition maps (the element type's entry for T, else the value type's own default).

A raw value with no value type stays open, and its context settles it (`"Address" Cell` is a name). A bare `with "Sav"` is open as well: the step asks, or a type may define a default.

### Chained tests on one element

Any number of tests can apply to the same element, in a row: `the Cell containing "Te" and starting with "T" and with the "Tea" content`. Each test is its own predicate, and they are joined with `and` (or `or`, written out). They cannot contradict each other in the grammar, because each comparison word is defined per element type and per value type: `containing` on a Cell's name and `is` on its content are different predicates, and a type may define `containing` very differently (word-wise, or by its own route). Whether a combination can ever be true is a question about the page, not the grammar. If it is never true, the step finds nothing and says which test emptied the set (item 19).

### Data are elements too (from pickleball's consumer tests)

Pickleball's features use the same shapes for data as for the page: `in the Data Table, save Data Row ending with "B1"`, `save "<listsJson[]>" List with last ending with "ail"`, `List with size equaling 3`, `Map with key equaling "id"`, `for every 2nd List`. These fit the algebra unchanged: a data tree's nodes are nodes, `Data Table`, `Data Row`, `Data Cell`, `List` and `Map` are element types over them, and `last`, `size`, `key` and `values` are value types (projections) with comparisons. So one theory covers pages, desktop apps, snapshots and data.

Pickleball's element types, as a checklist for the catalog (batch 5 ships a fuller one): Button, Submit Button, Close Button, Checkbox, Radio Button, Toggle, Dropdown, Option, Textbox, Date Textbox, Textarea, Link, Text, Icon, Menu, Modal, Tab, Tab Panel, Table, Row, Header Row, Header, Column, Cell, Field, Expandable Section, Expandable Header, Expandable Icon, Loading, and `*` (anything). Its data types: Data Table, Data Row, Data Cell, Data Header, Data Value, Data Entry, Data Object, Data String, Structured Data, Doc String, List, Map, Set, Multimap. Its value kinds: DateTime, Duration, TimeZone, String.

## 9. Questions for Dan

1. **`every` on nothing:** keep existential import (false, as D5 6 and item 19 already lean), or use classic logic (true)?
2. **Colour words:** is `red` a look test on the drawn colour (each type and profile defines what "red" means: hue range, share of the box), written before the type like a state?
3. **`any` with a plural:** at least one, or at least two?
4. **Reading order:** is it the order of the drawn boxes (top to bottom, then left to right; item 14 says the drawn boxes win) everywhere, desktop included?
5. **Lists:** a value compared with a list (`is greater than (6, 5, or 4)`) takes `or` as "any" and `and` as "every". Keep that?
6. **Value before a value word** (rule 1): should `the "Ada" value attribute` be accepted alongside `has the value attribute "Ada"`, or only the second?
7. **Custom value types are joined with a hyphen** (`phone-number`) and variants with an underscore (`searchable_Dropdown`). Keep the two joiners distinct, or use one for both?
8. **Is `content` a value type like `number`** (section 8a), or a part of the element named on its own? The proposal treats it as a value type.

## 10. Next steps (after Dan's answers, not locked)

1. Write the lexicon as data: every word of every kind, with its signature and its definition slot.
2. Write the formulas as one evaluator (the G140 predicate, extended to relationships and projections).
3. Add a property test that rewrites each step into its formula and back (the locked "written back as typed").
4. Check the corpus of today's steps (`src/steps/*.test.ts`, the guide's examples) against the formulas and list any step that does not fit.
