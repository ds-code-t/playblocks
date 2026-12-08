# The finding layer: element types and value types (deep focus, held proposal)

Dan, voice, 2026-12-07 17:49: settle the finding layer first, on its own, then build everything else (checks, actions, `every`, `ensure`) on top of it. This note covers only how a step finds things: element types, value types, and how a value meets an element. It refines sections 3 to 5 and 8a of `docs/research/step-grammar.md`. Nothing here is locked.

## 1. What the finding layer is

It is everything in a step that says *which things*:

- element types, values and value types;
- tests, states and relationships;
- positions and how many;
- structure words and context.

It gives back a set of nodes (or a value taken from them). It never acts, asserts or saves; that is the sentence layer's job. Pages, desktop apps, snapshots and data trees are all just nodes to it.

## 1a. Everything is a filter (Dan, 17:50)

Every word that tests something is a filter on a node set, and it lives in the finding layer. That includes the words people know as assertions: `is visible`, `is checked`, `contains "x"`, `has text "x"`, `is "x"`, `is greater than 3`, `has an error`. Each of them is a state or a test, so it narrows a set exactly as `checked` or `containing` does before the type. `the Links that are not displayed` and `ensure the "Error" Text is not displayed` use the same filter.

What stays outside the finding layer is **how you act on the filtered set**:

- **`ensure` and `verify`** assert something about the result (the set is not empty, or the quantifier holds).
- **`every`, `any`, `no`, `exactly n`** say how many of the filtered nodes must pass, or how many an action takes.
- **Verbs** (`click`, `type`, `save`) act on the result.

So `ensure every Row is visible` reads as: find Rows (finding), filter by `visible` (finding), then `every` and `ensure` compare the filtered set with the found set (acting). Item 12's questions about `every` on nothing all belong to that acting part, and the finding layer does not depend on them. The quantifier and determiner at the front of section 5's grammar are therefore read by the sentence layer. The finding layer keeps only `the`'s choice of the first node in reading order when one node is needed (item 14).

## 2. Two families of types

| | Element types | Value types |
| --- | --- | --- |
| Written | Capitalised: `Cell`, `Button`, `Data Row`, `searchable_Dropdown` | Lowercase, right after a value: `"5" number`, `"red" color`, `"Tea" content`, `"555-0100" phone-number` |
| Describe | what kind of **node** something is | what kind of **value** a raw value is |
| Defined by | a definition map (batch 10: maps, variants, layered lookup) | a definition map of the same shape |
| A project can add its own | yes (`Ledger line`) | yes (`phone-number`, `order-id`) |

The two families mirror each other on purpose. An element type finds nodes and knows what each value type means for its nodes. A value type reads raw values and knows how its values compare.

### 2.1 What an element type's map holds

| Slot | What it says | Example for Cell |
| --- | --- | --- |
| `nodes` | which nodes are of this type, and where to look for them in a scope | value cells of a table or grid |
| `values` | for each value type, how to read that value from a node | `name`: the column header; `content`: its text; `number`: its text as a number; `color`: its drawn background |
| `compare` (optional) | per value type, a comparison word that works differently for this type | `containing` for Cell: whole words only (if a project wants that) |
| `states` | each state word for this type (G137) | `selected`, `editable` |
| `relations` | what each relationship word means from this type | `with` for Row: the cells the row owns by key, even if not nested |
| `identity` | what keeps it the same node over time (item 2, item 13, the ancestor-key rule) | the row's key plus its column |
| `movable` | whether it may change container (the ancestor-key rule's exception) | no |
| `order` | reading order of its nodes (by default, drawn boxes: top to bottom, then left to right) | default |
| `variants` | named sub-definitions that bring their own slots | none |

### 2.2 What a value type's map holds

| Slot | What it says | Example for color |
| --- | --- | --- |
| `read` | how a raw value becomes a value of this type (and what is not one) | `"#d32f2f"`, `"red"`, `"rgb(211,47,47)"` |
| `normalise` | the form values are compared in | a colour in a perceptual space |
| `compare` | each comparison word for this type | `is`: close within the tolerance; `containing` (for a picture): the colour covers part of the box |
| `default` | the comparison when none is written | `is` |
| `meets` | which part of a node it compares with, when the element type does not say | the drawn colour of the box |
| `family` | what it is built on, so it inherits the rest | `color` is its own root; `integer` is built on `number` |

A value type's slots are the fallback. An element type's `values` and `compare` entries win for that element type (the layered lookup: variant, then type, then the default element; then by source).

### 2.3 The built-in value types (a first list)

- **name:** the label (the implicit type, section 3).
- **text** family: `text`, `content`, `value`, `attribute "x"`.
- **number** family: `number`, `integer`, `float`, `amount`, `percent`.
- **time** family: `date`, `time`, `datetime`, `duration` (`"1 second"`), `timezone` (pickleball's `DateTime`, `Duration`, `TimeZone`).
- **look** family: `color`, `picture`, `icon`.
- **structure** family: `list`, `map`, `size`, `key`, `first`, `last`. These are for data nodes (pickleball's `List with size equaling 3`, `Map with key equaling "id"`).
- **template:** an unfilled `{{...}}` (the flag rule of 17:10).

## 3. How a value gets its type

1. **Written after it:** `"5" number` is a number. This is always the strongest.
2. **Right before an element type, with no type written:** it is a `name`. `"Address" Cell` is `"Address" name` on Cell. This is the label rule (16:39) as a typing rule.
3. **After a comparison word, with no type written:** it takes the value type that comparison is testing. That is `name` by default, or the type named before it (`with content starting with "T"`).
4. **Anywhere else, with no type written:** it stays **open**. Its context settles it if exactly one reading fits; otherwise the step asks, with the possible readings. A bare `with "Sav"` is such a case.

So every value in a finished step has exactly one type, and the type always comes from the words. The page never decides it.

## 4. The meeting rule: one rule for every test

When a value `v` of value type `T` meets a node `n` of element type `E`, the test is:

```
read   = E.values[T]   if E defines it, else T.meets
cmp    = E.compare[T][word]   if E defines it, else T.compare[word]
test   = cmp( T.normalise(read(n)), T.normalise(v) )
```

Every test in the finding layer is this one rule:

- the name in `"Address" Cell`;
- `the Cell with the "Tea" content`;
- `the Button with the "red" color`;
- `the Cell with the "5" number`;
- `the Data Row ending with "B1"`;
- `the List with the "3" size`.

Nothing else is needed for tests. That is the "universal theory" Dan asked for at this level: two families of types, and one meeting rule between them, with every function looked up in a map.

## 5. The shape of an element phrase

```
element      ::= determiner? position? state* name-value? ElementType trailer*
                 -- determiner (the, every, any, no, exactly n) is read by the sentence layer (1a)
name-value   ::= value                                  -- typed name (rule 3.2)
trailer      ::= test | relation | state-clause
test         ::= "with" "the"? value value-type         -- with the "Tea" content
               | "with" value-type comparison value     -- with content starting with "T"
               | comparison value value-type?           -- containing "Te", greater than "4" number
relation     ::= relation-word element                  -- with the red Cell, in the "Orders" Table
               | "between" element "and" element
state-clause ::= ("that" | "which") ("is" | "are" | "has" | "have" | "contains" | "contain") "not"? (state | comparison? value value-type?)
                 -- the assertion words as filters (1a): that are visible, that contain "x", that have text "x"
context      ::= "in" element ","                       -- then the next element is found inside it
value        ::= quoted text | number | {{template}} | ( list )
```

Several trailers chain with `and` (or `or`), each one testing the same element. `with` followed by an element type is a relation. `with` followed by a value is a test. The word that comes next decides, so the reading is never ambiguous.

## 6. Meaning, in four lines

```
⟦E⟧(C)                 = E.nodes(C)
⟦v:T  E⟧(C)            = { n ∈ ⟦E⟧(C) | meet(E, T, is, v, n) }
⟦E  word v:T⟧(C)       = { n ∈ ⟦E⟧(C) | meet(E, T, word, v, n) }
⟦E  rel  F⟧(C)         = { n ∈ ⟦E⟧(C) | ∃ m ∈ ⟦F⟧(E.relations[rel].scope(n)) : E.relations[rel].holds(n, m) }
```

States are `{ n | E.states[s](n) }`. Positions pick from the result, in `E.order`. A context is `⟦D⟧(⟦E⟧(C))`. That is the whole finding layer.

## 7. Worked examples

| Step fragment | Reading |
| --- | --- |
| `the 2nd "Address" Cell` | Cells whose name (column header) is Address; the 2nd in reading order |
| `the Cell with the "Tea" content` | Cells whose content is Tea |
| `the "Price" Cell with the "5" number` | name is Price, and content read as a number equals 5 (so "5.00" matches) |
| `the Button with the "red" color` | Buttons drawn red, within the color type's tolerance |
| `the Row with the "Tea" content Cell` | Rows holding (by Row's `with`) a Cell whose content is Tea |
| `the "Status" Text containing "Saved"` | a desktop label named Status whose name contains Saved (D5 18: its words are its text) |
| `in the "Orders" Table, the last Row` | scope, then the last Row inside |
| `the Data Row ending with "B1"` (pickleball) | data nodes; `ending with` on the row's name (its whole text) |
| `the List with the "3" size` | a data List whose size is 3 |
| `the "Phone" Textbox with the "555-0100" phone-number` | a project's value type: read as a phone number, so "(555) 0100" matches |

## 8. Edge cases checked

- **Two values for one element:** `the "Tea" Cell starting with "T"`. The first value is the name and the second has its own comparison, so both apply and nothing is ambiguous.
- **A value type the element type does not define:** `the Checkbox with the "5" number`. If neither the Checkbox nor `number`'s `meets` slot can read a number from it, the step fails before searching. Its possible cause names the missing definition.
- **Same value type, two words:** `the Cell containing "a" and with the "abc" content`. These are different predicates, so there is no clash.
- **Negation:** `without the "Tea" content` (a test) and `the Row without a red Cell` (a relation) negate the predicate.
- **Desktop and data:** the same maps apply. Desktop types read their values from UI Automation, data types from the data tree.
- **Under the hood:** `where "..."`, `@selector` and the `attribute` value type stay allowed, are logged, and get the bluish outline.

## 9. Questions for Dan, in order (one at a time)

1. **Is `content` a value type,** in the same family as number, color and text? This note assumes yes.
2. **Is the implicit `name` a value type too?** Rule 3.2 assumes so: `"Address" Cell` is `"Address" name` on Cell. Then `the Cell with the "Address" name` is the same element written the long way.
3. **Colour:** always a quoted value with `color` after it (`the Button with the "red" color`)? Or is a bare `red` allowed in front of the type as a shortcut?
4. **Joining words:** custom value types use a hyphen (`phone-number`) and variants an underscore (`searchable_Dropdown`). Keep them distinct, so you can tell a value type from a variant at a glance?
5. **An open value the context cannot settle:** the step asks, or fails with the readings as possible causes?
6. **Reading order:** the drawn boxes everywhere (page, desktop, snapshot), and document order for data?
