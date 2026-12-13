# Grammar dictionary: the finding layer (held, for following along)

> **Out of date on the grammar (noted 2026-12-13 by chat `grammar-review-1213`; found by the review of that day, `docs/review/grammar-review-2026-12-13.md`).** This document was written before the decisions of 2026-12-11 to 2026-12-13 and was not brought in line with them. Kept for its history; do not work from it. The current state: the decisions in `docs/design.md`; every decided word, by category, in `docs/review/word-inventory.md` (from `src/inventory/words.ts`); the proved grammar backbone, with every template, word and example reading, in `docs/research/grammar-backbone.md` (how it works: `docs/research/grammar-backbone-math.md`). To ask about one word: `npx playblocks grammar.lookup <word>`.

Dan, voice, 2026-12-07 17:52 to 17:54: a dictionary of the grammar to follow along with. It covers word kinds, examples, and how each keyword narrows a set when keywords are chained. No JSONata. A Blockly sandbox with the same words in its toolbox is at `sandbox/grammar/index.html`: drag the words, combine them, and read each combination back as a sentence and as a chain of filters. Background: `docs/research/finding-layer.md` and `step-grammar.md`. Nothing is locked.

## The one idea

A step finds things by starting from a set of nodes and narrowing it, one word at a time, left to right. Every word that tests something is a filter, the assertion words included (`is visible`, `contains`, `has text`). The acting words (`ensure`, `verify`, `every`, `any`, `click`, `save`) come afterwards and use the filtered set; they never find anything themselves. Every meaning is looked up in the definition maps, so a type, a variant or a profile can redefine any word without the grammar changing.

## Word kinds

| Kind | Written | What it does | Shape |
| --- | --- | --- | --- |
| Element type | Capitalised: `Cell`, `Data Row`, `searchable_Dropdown`, `*` | the nodes of that kind, in reading order | gives a set |
| Value | `"Tea"`, `5`, `{{n}}`, `(a, b)` | a raw value, open until typed | gives a value |
| Value type | lowercase after a value: `"5" number`, `"red" color`, `"Tea" content` | how to read and compare the value, and which part of an element it meets | value → typed value |
| State | `checked`, `visible`, `that is not displayed` | keeps the nodes in that state | set → set |
| Comparison | `is` (implicit), `containing`, `starting with`, `ending with`, `matching`, `greater than`, `at least` | tests the value type of its value (the name when open) | set → set |
| Relationship | `with`, `containing`, `in`, `near`, `above`, `below`, `left of`, `right of`, `after`, `before`, `between ... and ...`, `without` | keeps the nodes that stand in it to some node of another description | set × set → set |
| Position | `1st`, `2nd`, `last` | picks one from the ordered set | set → one |
| Structure | `group`, `parent group`, `item`, `parent` | climbs to containers | set → set |
| Context | `in the "Orders" Table,` | anything inside it, narrowed by what follows | set → scope |
| Acting (outside finding) | `ensure`, `verify`, `every`, `any`, `no`, `click`, `type`, `save` | uses the filtered set | set → effect or true/false |

## How a value gets its type

1. If a type is written after it, it has that type: `"5" number`.
2. If it stands right before an element type, it is the name (the label): `"Address" Cell`.
3. After a comparison word, it takes the type being tested: the name, or the type named before it (`with content starting with "T"`).
4. Otherwise it stays open: its context settles it, or the step asks.

## The meeting rule

When a typed value meets an element, two lookups decide the test:

- the element type says which part of the node to read for that value type (a Cell's `content` is its text; a Button's `color` is how it is drawn);
- the value type says how to compare it (`number` compares numerically; `color` by closeness).

Either map can override the other's default, per variant and per profile. This one rule covers names, content, colours, numbers, data rows and list sizes.

## Chaining, step by step

`the 2nd "Address" Cell with the "Tea" content that is visible`

1. `Cell`: every Cell in scope.
2. `"Address"` before the type: keep those whose name (column header) is Address.
3. `with the "Tea" content`: keep those whose content is Tea.
4. `that is visible`: keep the visible ones.
5. `2nd`: take the second in reading order.

Filters on one element never clash: each one is its own test, defined per type. If the set ends up empty, the step says which filter emptied it.

## More examples

| Fragment | Reading |
| --- | --- |
| `the Row with the "red" color Cell` | Rows that hold a Cell drawn red |
| `the "Price" Cell with the "5" number` | named Price, and content read as a number is 5 ("5.00" matches) |
| `in the "Orders" Table, the last Row` | the last Row inside the Orders Table |
| `the Button between the "Back" Button and the "Next" Button` | after Back and before Next, in reading order |
| `the "Item" Cell with content starting with "T" and containing "ea"` | two tests on the same content, both apply |
| `the Data Row ending with "B1"` | a data row (not on screen) whose name ends with B1 |
| `the List with the "3" size` | a data list with three items |
| `ensure every Row is visible` | finding: Rows, then visible; acting: every Row found is among the visible ones |
