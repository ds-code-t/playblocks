# Everything is a filter: a consolidated finding layer (held proposal)

Dan, 2026-12-07 21:14, looking at the grammar sandbox. "In" appears twice, as a context block and as a relationship filter. "With" also appears twice, as a relationship and as "with the" before a value. And a single element type like `Cell` already filters: it keeps the nodes that meet the Cell definition. He asked for a deep re-evaluation aimed at consolidation and mathematical consistency. This note replaces the block kinds of `finding-layer.md` and `step-grammar.md`; it changes no locked decision. Nothing here is locked.

## 1. One kind of thing: a filter

A **filter** takes a set of nodes and gives back a subset: `f(S) ⊆ S`. Every word of the finding layer is a filter, and a description is a chain of filters applied to the starting set (the scope: the Main Area, or the whole page if none is defined).

There are two families, and the difference is mathematical:

- **Pointwise filters** decide each node on its own: `σp(S) = { n ∈ S | p(n) }`. Element types, value tests, states and relationships are pointwise. Their order does not matter, because `σp ∘ σq = σq ∘ σp = σ(p ∧ q)`.
- **Set filters** look at the whole set: `1st`, `2nd`, `last`, `exactly 3`. They depend on what is left, so they run after the pointwise filters of the same chain. "The 2nd Row with a red Cell" is the 2nd of the Rows that have a red Cell, as English reads it.

## 2. The pills, consolidated

| Pill | Filter | Formula | Replaces |
| --- | --- | --- | --- |
| **Type**: `Cell`, `Row`, `*` | keeps the nodes that meet the type's definition | `σ isCell` | the element block's type field |
| **Value test**: `"Tea" content`, `starting with "T"`, `"5" number` | keeps the nodes whose part (named by the value type) compares as asked | `σ λn. cmp_T(part_T(n), v)` | "with the …", the comparison block, and the name before the type |
| **State**: `visible`, `checked` | keeps the nodes in that state | `σ visible` | the state block (and the assertion words) |
| **Relationship**: `with`, `contains`, `in`, `near`, `above`, `after`, … + an inner chain | keeps the nodes related to at least one node the inner chain finds | `σ λn. ∃m ∈ D(scope_r(n)) : r(n, m)` | relationship blocks, `between`, the "in X," context block |
| **Position**: `1st`, `last` | picks from what is left, in reading order | `pick_k(S)` | the position field |
| **Logic**: `and`, `or`, `not` over chains | combines filters | `f∘g`, `f(S) ∪ g(S)`, `S ∖ f(S)` | `and`, `or`, `not`, and the element `or` (union) |

Six pill kinds instead of fourteen blocks, and every one is a filter.

## 3. The duplicates, resolved

1. **`in` the context and `in` the relationship are one filter.** `in the "Orders" Table, the last Row` is `the last Row in the "Orders" Table`: the Rows for which some node of the Orders Table chain contains them, then the last. The comma form is **sentence-level shorthand**: one `in` filter shared by every description in the rest of the step (`in the Orders Table, click the Edit Button and check the Paid Checkbox`). It distributes: `in E, D1 … Dk` means `D1 ∘ σin(E)`, …, `Dk ∘ σin(E)`. So it needs no block of its own.
2. **`with` the relationship and `with the` value test are one word.** A value type names a **part** of a node: its content, its color, its size, its label. So `with the "Tea" content` reads "has a content part that is Tea", and `with the red Cell` reads "has a Cell part that is red". Both have the same form, `∃ part p of n : p passes the inner filter`. The only difference is what the inner thing is: a typed value (a part that is a value) or a chain (a part that is a node). One `with` pill, whose slot takes either a value chip or a chain. Each element type defines its parts in its definition map: for a value type, which part to read; for `with` and an element, which nodes count as held (inside, in the drawn box, owned by key).
3. **The name before the type is a value test.** `"Address" Cell` is the chain `["Address" name] [Cell]`: a value test on the `name` part, plus a type filter. A value chip placed straight in a chain is a value test whose comparison is `is`. Before a type with no value type written, its value type is `name` (the label rule).
4. **The element `or` (union) is the logic `or`.** `the "A" Button or the "B" Link` is `(["A" name][Button]) or (["B" name][Link])`. Since a type is a filter, a union of descriptions is an `or` of filters: `f(S) ∪ g(S)`.
5. **`between A and B` is two relationships:** `[after A] [before B]`. It stays as a word (shorthand) but is not a separate kind.
6. **`find` is not a filter; it is the start.** It names the starting set: the scope. In blocks it is the left end of a chain. In a step it is implicit.
7. **`contains` versus `with`:** two relationship words of one pill kind. `contains` is strictly inside; `with` is "holds, as the type defines". This is a lexicon difference, not a grammar one.

## 4. Which definition answers a word

When a pill needs a definition (what `content` reads, what `with` means, what `visible` checks), it is looked up for **each node by the type that node meets**. That is the most specific type of the chain (variant over type over the default element, then by source, as locked in batches 10 and 11). A chain with no Type pill uses the default element's definitions. So adding `Cell` to a chain does two things at once: it filters to Cells, and it makes Cell's definitions answer the other pills for those nodes. That is why a chain usually has one Type pill, written by convention right after the position and the name.

## 5. Order: written versus applied

- **Written order** is English: position, name, type, then the rest (`the 2nd "Address" Cell with the "Tea" content that is visible`).
- **Applied order:** every pointwise filter (any order, as they commute), then the set filters in the order written.
- So the blocks can let pills be dragged anywhere in a chain, and the meaning only changes if a position moves relative to another position.

## 6. Acting stays outside

`ensure`, `verify`, `every`, `any`, `no`, `click` and `type` do not filter: they act on the result of a chain (item 12 and the acting layer). `ensure every Row is visible` is: chain A = `[Row]`, chain B = `[Row][visible]`, and `every` asserts `A ≠ ∅ ∧ A ⊆ B` (section 6 of `step-grammar.md`).

## 7. What changes in the sandbox (to do on Dan's word)

- One chain block: a row of pills, each pill one of the six kinds above, all pointed (all filters).
- A value chip dropped straight into a chain becomes a value test.
- One `with` pill whose slot takes a value chip or a chain.
- `in` is a relationship pill; the "in X," context becomes a sentence prefix on the acting blocks that feeds every chain in the step.
- `find`, the element `or`, `between` and the context block are removed as kinds; `between` stays as a word.
- The reading shows the applied order: pointwise filters as one set-builder, then the positions.

## 8. Questions for Dan

1. **Settled (Dan, 22:34 to 23:03): two join words.** `with` counts across the whole scope (`the Row with the 2nd Cell`: the 2nd Cell of the page, then the Row holding it); `whose` counts inside each candidate (`the Row whose 2nd Cell is red`). The join word belongs to the outer chain, appears when a chain is dropped in or added from +, and goes when the inner chain is taken out. Was: **Position inside a relationship's chain:** `the Row with the 2nd Cell`. Is it the 2nd Cell of that Row (positions inside a relationship count within each candidate's part), or the 2nd Cell of the page? The proposal: within the part, because the inner chain runs in `scope_r(n)`.
2. **Settled (Dan, 23:03): one Type pill per chain.** A second one is refused, with a hint: it would read as two kinds at once and confuse more than help. Something that really is two kinds at once (a box you type into that also opens a list) is defined as a variant of one type (`editable_Dropdown`), so the combination lives in a definition, not in a step.
3. **Should the pills keep English order on screen** (position, name, type first), or may a person place them anywhere, with the reading putting them in English order?

## 9. Dan's refinement (2026-12-07 23:05): things and coupling words

Held, not locked. Everything is a **thing**: element types, values and states (values are things too). Filtering is **nesting**, never siblings: a thing dropped onto another thing filters it, and a **coupling word** appears at that join. `is`, `containing`, `starting with`, `with`, `whose`, `in`, `near` and the rest are all coupling words: one kind, offered according to what was nested. A value is offered comparisons, a state `that is` or `that is not`, and a thing the relationships (`that is` included). So `the Cell that is a Textbox` is the deliberate way to need both types: a join, not two types side by side. Several nested parts of one thing all apply (and). A position belongs to the thing it picks from. In the sandbox there are no holes while dragging: the thing under the finger lights up, the drop nests there, before or after the part under the finger, and the coupling word appears.

## 10. One pill, two sides, positions that wrap (Dan, 2026-12-07 23:43 to 23:44)

Held, not locked.

- **One kind of pill.** Its head can be an element type, a value (`"…"` plus its value type) or a state, and switching the head changes the pill in place.
- **Each thing has a + on both sides.**
  - **Left** adds what reads before it: a value is its name (`"Save" Button`), a state an adjective (`checked Checkbox`).
  - **Right** adds what reads after it, each part with its coupling word.
  - Left and right parts are the same filters; only the wording differs (`checked Checkbox` = `Checkbox that is checked`).
- **A position wraps the thing it picks from:** `2nd( the Cell … )`, as in the formula `pick_2(S)`. So scope is explicit by nesting: `3rd( the Row whose 2nd( the Cell that is red ) )` is the 3rd of the Rows whose own 2nd Cell is red.

## 11. Four kinds of entity (Dan, 2026-12-08 00:57 to 00:59)

Held, not locked. Every slot holds an **entity**, which is one of four kinds:

1. An **element type**, which may have its own parts (`the "Save" Button`).
2. A **raw value**: quoted text or a number, with an implicit type unless one is given.
3. A **state**.
4. A **part**: `content`, `name`, `text`, `color`, `size`, `attribute`. A part is an entity with parts of its own: `content containing "Te"`, `content starting with "T" and containing "ea"`.

A coupling word on the right takes any entity that fits:

- `the Cell containing "Te"` (a raw value);
- `the Section containing the "Save" Button` (an element type with text on its left);
- `the Cell with content starting with "T"` (a part with its own comparison).

Bare quoted text needs no word after it: on the left it is the name, on the right it is compared with the content.

## 12. Atoms, heads, operators; the label is not "is" (Dan, 2026-12-08 08:15 to 08:23)

Held, not locked.

- **Atoms:** a text string or a number. An atom can stand alone.
- **Heads:** an element type, or a part (`content`, `name`…).
- **Two ways to connect.**
  - **Side by side, like a tab into a notch**, onto a head.
  - **Wrapping:** an operator (`equals`, `containing`, `starting with`, `matching`, `with`, `whose`, `2nd`…) wraps one thing, an atom or a whole chain, and turns it into a modifier that clips onto the head.
- **A bare atom clips only on the left of a head, and there it is the head's label**, as in `"Save" Button`. The label is its own relation: what "label" means is defined per type (its name by default). It is not `is` and not `equals`.
- **On the right, an atom needs an operator:** `Cell equals "Tea"`, `Cell containing "Te"`. A bare `Cell "Tea"` does not connect.
- **Two atoms or two modifiers never connect to each other directly**, only inside something that joins them (`and`, `or`, a list).
- **`is` and `equals` are distinct.** `equals` is the exact comparison of a value. `is` couples a state or a type (`that is visible`, `that is a Textbox`).

```
chain    := label? head modifier*
label    := atom
modifier := operator( atom | chain )
```

## 13. Experiment: side by side plus wrappers (Dan, 2026-12-08 08:40)

Not held yet; under trial in the sandbox (the previous version stays at `sandbox/grammar/v6.html`).

- Every piece clips side by side, tab into notch, and narrows what is on its left: values, heads, comparisons, relations, states.
- General wrappers hold a row inside them and clip on like any piece: a group `( … )`, an ordinal `2nd ( … )`, `not ( … )`, and `( … or … )`.
- A relation (with, whose, in…) reaches to the end of its row; wrap it in `( … )` to stop it early.
- A value left of a head names it (the name "label" clashes with on-screen labels; a new name is open). A value right of a head needs a comparison before it.

Later the same morning (09:12–09:27), still an experiment:

- Pieces look like plain pills. A tab and notch show on a join once it is made, and on the two pieces about to join while you drag. Open ends stay round.
- A small + appears on both sides of the pill you hover over or tap, and adds right there with only the options that fit that side.
- Coupling words (comparisons and relations) take an embedded row on either side: drop onto the edge to join side by side; drag deeper and an opening appears, the dragged piece turns round, and it nests inside `( … )`. So `(this and this) equals (that)`, and `with ( … )` holds its related thing without reaching to the end of the row.

## 14. Associated text, and everything overridable (held, Dan, voice, 2026-12-08 09:42 to 09:55)

Grew out of judgment call B10-1 (framework prefixes in names). Held, not locked.

- **No new system.** Unless an element type's definition says otherwise, PlayBlocks reads only what a person sees; it does not dig into the page source (or a desktop app's equivalent) by itself. Reading under the hood is an exception written in a definition: more default element types shipped with PlayBlocks, and more definitions in built-in profiles for platforms, all overridable like any other type.
- **Examples.** A Pega profile can say a container's associated text is its `name` attribute minus the leading lowercase prefix (`cz`, `px`), through a regex whose capture group is the value. An Angular profile can take a type's name from the custom tag minus `mat-`. Iframes are a main case: their associated text from `title`, `id` or `name`. The framework prefix lists (call B10-1) and the consonant-pair pattern become entries of this kind, in PlayBlocks' default profile and the platforms' built-in profiles.
- **Regex with a capture group.** Matching and `get` with a regex take the capture group (or what a lookbehind leaves) as the value, so a definition can drop a prefix.
- **Associated text** is the name for the quoted value left of a type (the open naming question, since "label" clashes with on-screen labels). Each element type defines its associated text from a list of sources (the visible label by default; then, where a definition allows, title, id, name and the like, cleaned by regex). By default it is what raw text is matched against wherever the step gives raw text for that element: the quoted text before the type, and the text after `containing`, `starting with` and the rest.
- **Content** is another definable part, like associated text: each type says what its content is, and the word `content` in a step points at that definition.
- **Everything is overridable.** Every coupling word and filter (equals, containing, starting with, ending with, matching, with, whose, in, near…) is a slot a type, variant or profile can redefine, and the redefinition may depend on what the word holds: raw text tests one thing, a number another, a nested element type keeps the default containment. Extends batch 5's item 14 (each comparison word a routing slot) and batch 10's definition maps; contradicts no lock.
- **The step sentence never changes.** It stays plain text; the meaning is in the definitions.
- **Unknown type names (held, Dan, 09:55 to 09:59).** The fallback is itself an explicit definition: an entry for unknown type names in PlayBlocks' default profile, which any profile can change or switch off. By default it tries the typed name against custom tag names (`Order Card` finds an `order-card` tag), shows the bluish under-the-hood outline and writes a run-log note whenever it is used, so a typo never passes silently.
- **The element-type block in the Workbench (held, 09:59).** A type is picked from the dropdown, or entered by right-clicking the type and choosing "custom", where the typed name is capitalised for you. A typed name that is a variant of a known type (`editable_Dropdown`) is that variant; anything else goes to the unknown-names fallback. Once any type is chosen, from the dropdown or typed, its variants show in a second dropdown on the block (the `lowercase_Type` form, batch 10's G138).
- **The fallback is a type like any other (held, Dan, 10:00).** It is an element type definition in its own right, listed in the same dropdown as "Custom *": the asterisk says a name is typed rather than a defined type chosen, and choosing it opens the name to type. A custom type on a block is drawn in amber, so it stands apart from defined types (red stays for errors).
- **B10-2 changed: Close Button is a type (held, Dan, 10:00 to 10:04).** Close Button is an element type in PlayBlocks' default profile, overridable like any other. Its clues: the drawn ✕ glyph, the word, an icon library's class (`bi-x`, `fa-x`), and a whole class token that is exactly `x` (any case) on something that is in fact a button. Not `x` as a prefix (Ext JS's `x-tool`) and not `x` on things that are not buttons. Changes B10-2, where a bare `x` class never counted; the build's code follows once this is locked.
- **Actions find types (held, 10:04).** The close action looks for a Close Button by default, and the action itself can also be overridden directly. Dismiss is its own type (Dismiss Button), said explicitly, rather than an alias of Close; a definition may still list aliases.
- **Guiding principle (held, 10:04): every keyword is overridable.** Nothing is forced or hard-coded under the hood for every application: element types, actions, coupling words (`containing`, `starting with`, `matching`…) and the rest are definitions with defaults that a type, variant or profile can override.
- **No exceptions (held, Dan, 10:05): 100% of keywords are overridable**, the quantifiers and acting words included (`every`, `any`, `all`, `no`, `ensure`, `verify`). This replaces item 12's "words map to fixed logic": the defaults stay fixed logic, but a definition can override them. How each is defined is worked out later.
- **Held (Dan, 10:35):** an override of a core word (`every`, `any`, `all`, `no`, `ensure`, `verify`) shows a note in the Workbench and the run log, since it changes every test that uses it.

