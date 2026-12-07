# One element as one unit: a data structure for element descriptions (held proposal)

Dan, voice, 2026-12-07 16:33 to 16:49: an element is named by its label, and its content is said with the word `content` (held, `docs/open-items.md`, group 2). Everything should be definable: relationship words (`with`, `contains`, ...) and value words (`content`, `attribute`, `text`) are slots in the definition maps of types, variants and profiles. Dan asked for one data structure that holds an element with everything attached to it, like pickleball's text ops but cleaner, and a check that it covers every kind of syntax PlayBlocks has. This note is that proposal. Nothing here is locked.

## What pickleball does (`ElementMatch.java`, `TextOp.java`, branch 3.0.0 at 7f2abc0)

- `ElementMatch` is one parsed element: category, `state` (one string), `elementPosition` and `selectionType` (ordinal and every/any), `textOps` (a list), `attributes` (a list), `lookClause` (a raw string), `valueTypes` and `defaultValueKeys`, `categoryFlags`.
- `TextOp` is a pair: a value (`ValueWrapper`, so text, number or anything) and an op: `EQUALS`, `CONTAINS`, `STARTS_WITH`, `ENDS_WITH`, `MATCHES`, `GT`, `GTE`, `LT`, `LTE`, `HAS`, `HAS_NOT`, `DEFAULT`.
- The quoted text in front of the type is the first text op (`EQUALS`); "containing", "starting with" and the rest add more. So one element can carry several text tests at once.
- `defaultValueKeys` is pickleball's version of a content slot: what "the value" of an element means (its return value, then the `value` attribute, then a child's value, then its text content), with an attribute asked for by name moved to the front.

What to keep: the pair of value and op, the list (several tests on one element), and the ordered idea of "what the value means". What to do better:

- The first text op quietly becomes "the" text (`defaultText`); whether it is a label, a name or content is never said.
- Attributes are split with a regular expression on "with" and "and".
- The look clause is a raw string.
- There is only one state.
- Relations to other elements live outside the element.

## PlayBlocks today (`src/describe/parse.ts`, `Description`, on main)

- One `text`, with one match (`exact`, or `match`: starts, ends, regex).
- A quote mode (normal, any case, exact, letters).
- `states[]`.
- `ordinal`, `every`, `quantity`, `plural`.
- `context[]`: relation plus target element. The relations are in, near, after, before, above, below, left of, right of, contains, and between as a pair.
- `group`, `item`, `parentLevel`, `selector`, `where`, `variant`.

Checks such as `has text`, `has value`, `has an error "..."`, `has the value attribute "Ada"` and `is greater than 3` are parsed separately, in `src/steps/grammar.ts`. A second quoted text is an error ("two texts").

## Proposal: the element unit

```ts
interface ElementUnit {
  type?: { name: string; variant?: string };   // Cell, searchable_Dropdown; none = any element
  name?: Test;                                 // the quoted text in front of the type: the label
  tests: Test[];                               // every other value test on this element
  states: { state: string; not?: boolean }[];  // checked, disabled, displayed, ...
  relations: Relation[];                       // with, contains, in, near, between, ...
  pick?: { ordinal?: number; every?: boolean; quantity?: 'any' | 'no' | number; plural?: boolean };
  scope?: { group?: 0 | 1 | 2; item?: boolean; parentLevel?: 1 | 2 };  // structural words
  raw?: { selector?: string; where?: string }; // under the hood, logged as such
  spelling: Spelling;                          // how it was typed, to write it back unchanged
}

interface Test {
  subject: 'name' | 'content' | 'text' | { attribute: string } | 'look' | string;  // a value word
  op: 'is' | 'contains' | 'starts' | 'ends' | 'matches' | 'gt' | 'gte' | 'lt' | 'lte' | 'has' | 'has not';
  value: Value;
  not?: boolean;
}

interface Value {
  kind: 'text' | 'number' | 'date' | 'colour' | 'picture' | 'template' | 'list';
  raw: string;
  mode?: 'normal' | 'ignore-case' | 'exact' | 'letters';  // from the quotes
}

interface Relation {
  word: 'with' | 'contains' | 'in' | 'near' | 'after' | 'before' | 'above' | 'below' | 'left of' | 'right of' | 'between' | string;
  target: ElementUnit | Value;   // "the Row with the red Cell" or "the Cell with content "Tea""
  second?: ElementUnit;          // between A and B
  not?: boolean;
}
```

How it is read:

- **Every word is looked up, never hard-coded.** The value words (`name`, `content`, `text`, `attribute`, `look`), the ops, the relation words and the states are each a slot in the type's definition map. The lookup goes by layer (variant over type over the default element), then by source (batch 10). So a Cell can say what its name is (its column header), what its content is (its text), and what `with` means for it. `string` in the subject and word lists leaves room for a project's own words.
- **The name is the label.** `the "Address" Cell` sets `name: { subject: 'name', op: 'is', value: "Address" }`. With no extra word, quoted text is always the name.
- **Several tests on one element are all checked,** each in its own way. Example: `the "Tea" Cell starting with "T"` gives a name test plus a content-or-text test.
- **Relations nest.** The target of a relation is a whole unit, so `the Row with the red Cell` builds a small tree, and each inner phrase filters only its own element.
- **One shape for finding and for checking (G140).** A check such as `ensure the "Total" Cell has content "$5"` is the same `Test` applied to the found element. A filter keeps the elements for which the tests hold; a check asserts that they hold.

## Does it cover every kind of syntax so far?

| Syntax (locked or held) | In the unit |
| --- | --- |
| `the 2nd "Save" Button`, `the last "View" Link` | `pick.ordinal`, `name`, `type` |
| `every`/`all`/`any`/`no`/`exactly 3`, plurals | `pick` |
| Quote styles `"x"`, `'x'`, `` `x` ``, `~x~` | `Value.mode` |
| `containing "Sav"`, `starting with`, `ending with`, `matching` | `Test.op` on the name |
| `exactly` (case) | `Value.mode` |
| `checked`, `disabled`, `that are not displayed` (item 19) | `states` with `not` |
| `in the "Orders" Table`, `near`, `above`, `below`, `left of`, `right of`, `after`, `before` | `relations` |
| `between A and B` (CS 32) | `relations` with `second` |
| `the Section containing the "Total" Text`, `that contains a Button` | `relations` (`contains`) |
| `the "Country" Dropdown with the Selection "France"` (G137) | `relations` (`with`) |
| `the Row containing the first Cell with the text "Ann"` (item 14) | nested `relations`; `with the text` is a `text` test |
| `in the 2nd group`, `the item of`, `the parent Section` | `scope` |
| `@selector`, `where "[data-test=x]"`, `where "paint~#d32f2f>40%"` | `raw`; a picture query could become a `look` test |
| `searchable_Dropdown` (G138) | `type.variant` |
| `has text`, `has value`, `contains` as checks | `Test` (`text`, `content`) |
| `has the value attribute "Ada"`, `has no data-busy attribute` (CS 26) | `Test` with `{ attribute }`, `has`/`has not` |
| `has an error "is required"`, `has a warning`, `has no error` (call 19) | `relations` (`with` an Error unit) or a `has` test on the marker; to settle |
| `"{{n}}" is greater than 3`, value against a list | `Test.op` `gt`; `Value.kind` number, template or list |
| Today's held `the "Address" Cell`, `the Cell with content "Tea"` | `name`; `Test` `content` |
| Main Area (G129), hover-only (G148) | definitions, not syntax; nothing new needed |

Nothing in today's syntax falls outside the unit. Five things need Dan before it is built:

1. **Settled (Dan, 16:52): content is always said.** A quoted value after `with` does not mean content on its own; the word must be there, written as Dan says it, the quote before the value word as before a type: `the Cell with the "Tea" content`. A bare `with "x"` (today: the name contains x) is no longer a content test; what it becomes is still open. Was: **A bare `with "x"`.** Today `the Button with "Sav"` means its name contains Sav. Under the new rule `with` is a relationship word. Should `with "x"` become `with content "x"`, or stay as a name test? The proposal: a quoted value right after `with` means content.
2. **Colour words.** "The red Cell" is not syntax today; colour goes through `where "paint~..."`. Should colour words (red, green, a hex code) become a `look` test that each type and profile can define?
3. **Markers.** Is `has an error "is required"` a relation (`with` an Error element) or its own value word? Error is already an element type (CS 25), so a relation fits.
4. **Two quoted texts.** Today a second quoted text is an error. The unit allows several tests. Should `the "Tea" Cell starting with "T"` be allowed, with each test aimed at its own value word?
5. **`without` and `not with`.** These are the negative relation (`not: true`). Is the wording `without` enough?

Where the code would change (for the build, after a lock): `src/describe/parse.ts` (`Description` becomes `ElementUnit`, written back unchanged through `spelling`); the check forms in `src/steps/grammar.ts` produce `Test`s; the shared predicate (G140) evaluates `Test`s through the definition maps (G137, G138); and every value word and relation word becomes a slot in the type map, with PlayBlocks' defaults.
