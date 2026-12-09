I'd like your review of a small language I'm designing, and of the Blockly page that shows it. Everything you need is in this message, plus one page I own (below). Work on your own; you don't need to ask me before reading or changing that page.

## The sandbox page, and what you may do with it

The language has a working Blockly sandbox, published as an artifact: https://claude.ai/artifact/PKrggiMsZgTLvCbFeQNEVG (title "PlayBlocks grammar sandbox"; its examples bar loads about 20 worked examples, and a reading panel writes each step out as text).

**You have my permission to:**
- **read it:** the page and all its files (`index.html`, the bundled `blockly.min.js`, an older `v7.html`);
- **make your own version:** publish a new artifact of your own with your changes. This is what I'd prefer, so the two can be compared side by side;
- **write to it:** publish a new version of my artifact directly, if that is simpler. Say clearly which you did.

If you can't open it, carry on from the description in Part B, section 12, and say so.

## What I want from the review

The language is given in Part B. People write steps in it either as English-like text or by snapping Blockly blocks together. A step finds things on a screen (or in data) and either makes a claim about them or acts on them. The text and the blocks are two views of one structure.

**The standard to judge it by.** I want the language to be cohesive in a mathematical sense. Any blocks that can legally be snapped together should have exactly one well-defined meaning, worked out from the meanings of their parts. Then the language can be trusted in combinations nobody has tested, without being patched case by case.

**Please do the following, in order:**

1. **Model it formally.** Give the smallest formal model that captures Part B. For example: element types as sets; a filter as a function from a set to a subset (or a predicate applied per member); a coupling word as a binary relation; positions, quantifiers and value types as higher-order wrappers; a claim as a predicate on the final set; actions as effects applied per member. Say plainly where Part B does not fit your model.
2. **Check the core properties.** For each, say whether Part B has it, with a counter-example where it does not:
   - **Compositionality:** the meaning of a combination depends only on its parts and how they are joined.
   - **Closure:** every legal combination produces something of a known kind (a set, a value, a claim, a step).
   - **Unambiguity:** every legal text has one parse, and text and blocks round-trip without changing meaning.
   - **Order independence where claimed:** Part B says plain filters commute. Check it, including next to counts, positions, `and`, negation and quantifiers.
   - **Orthogonality:** each word and each block shape does one job. Flag any that do two, and say whether position alone always tells them apart.
   - **Edge cases:** empty sets, a single member, plurals versus singulars, nesting depth, and `it`.
3. **Find inconsistencies and special cases.** Look for rules that contradict each other, rules that exist only to patch another rule, and the same idea expressed two ways. Rank them by how much they would hurt someone combining blocks freely.
4. **Propose a typing discipline for the blocks.** What kinds of piece exist, what each slot accepts and what each piece produces, so an illegal combination cannot be built and every legal one has a meaning. Make the connection rules as few and as uniform as possible. Say which rules in Part B become unnecessary once the types do the work.
5. **Suggest simplifications.** Fewer words, fewer special forms, more uniform wrappers. Keep English-like text that a non-programmer can read, and blocks that rewrite their own text by position. Mark every change as a proposal, with its trade-off.
6. **Review the blocks and their look, in the sandbox itself.** I see odd gaps and uneven spacing when pieces are pulled out of a chain or put into one, and when the claim moves in or out of its slot. Find the cause in the page's renderer and connection code, and propose a layout model that removes such gaps by design:
   - one shape per kind;
   - consistent connector geometry between pills and wrappers;
   - wrappers sizing around their contents;
   - pieces reflowing smoothly when they move between slots.

   Use shape to show each piece's type (from item 4), so what fits is visible before dropping. Then build your improved version of the sandbox (see the permissions above), and check that it works by trying the examples.
7. **Say how to test it** without testing every combination: properties to check (round-trips, commutation, identities such as `no X is P` ≡ `every X is not P` on non-empty sets), and the smallest set of example sentences that covers every rule.

**What to give back:** a report with these sections:
- a short verdict;
- the formal model;
- the property checks, each with a counter-example where one exists;
- a ranked list of issues;
- the proposed typing discipline;
- the simplifications;
- the block design and look;
- the test strategy;
- a link to your version of the sandbox and what changed in it.

Quote the rule each finding concerns, and show the sentence or block arrangement that breaks.

**How to treat Part B:**
- The items in section 13, "Unsettled", are open questions.
- Part B is a design; the sandbox is only a sketch of it, not the real implementation.
- Don't tone findings down: I want the problems found now.

---

## Part B: the language

### 1. Purpose and the two forms

A **step** describes some things (on a screen, in a desktop app or in data) and then either makes a **claim** about them or **acts** on them:

- `ensure the "Save" Button is visible`
- `click the 2nd Row containing "Paid"`

The same step can be written as text or built from blocks. Each block stores a *word*, not its wording, and shows the form its position calls for (section 8). Typed text is read into the same structure, and old or variant spellings are rewritten to the standard form.

**Guiding principles:**

- **Everything is a definition, and every definition is a function.**
  - A type returns everything of its kind.
  - A state is a one-parameter filter.
  - A coupling word takes its two sides and returns the narrowed set.
  - A value returns itself.
  - A named value is a getter.

  Every built-in word has a default meaning that can be redefined (by a type, a variant of a type, or a profile).
- **Lazy evaluation.** Nothing is resolved, evaluated or run until it is needed. Evaluation goes from the outside in and left to right. An inner piece finishes first but never starts first, and a branch that is never reached is never touched.
- **The whole defines the relation, never the part.** In `A contains B`, A defines `contains`. In `the Cell in the Table`, the Table defines `in`. A coupling word with no whole (`equals`, `near`, `before`) may be defined from either side. When both sides define it, the ground (usually the right side) is tried first, then the subject, then the word's default.
- **A query only reads; a verb acts or judges.** Finding nothing is an empty set, not a failure. Only a claim or an action can fail.

### 2. The parts of a step

| Part | What it is | Examples |
| --- | --- | --- |
| **Query** | Describes a set of things. It never acts and never fails. | `the 2nd checked Row containing "Paid"` |
| **Claim** | A test on the query's result, in a check step. | `is visible`, `contains "Done"`, `exists` |
| **Verb** | Acts (`click`, `enter`, `drag`, `save`) or judges (`ensure`, `verify`, `if`, `wait until`). | |
| **Context** | Frames what follows. | `in the Table`, `for every Row`, `repeat 3 times`, `if …` |

A **phrase** is one verb with its slots, or one context. A **sentence** is phrases joined on one line, by a comma, `then`, `;` or `and` followed by a verb. A **step** is a sentence plus whatever is nested under it after a colon. (Not settled; see section 13.)

### 3. Word kinds

Each word has one fixed **kind**. Its **role** comes from where it sits.

| Kind | Examples | Role |
| --- | --- | --- |
| **Element type** (capitalised) | `Button`, `Row`, `Cell`, `Checkbox`, `Data Row` | **Head** of a query, or **object** of a coupling word. Alone, it means every one of that kind. |
| **Value** | `"Save"`, `5`, `/\d+/`, `{{name}}` | **Name** right before a type (`the "Save" Button`), or **object** after a comparison (`containing "Sa"`). |
| **Value type** (lowercase) | `number`, `integer`, `count`, `color`, `date`, `duration`, `regex`, `text`, `times`, `key`, `content`, `value`, `label` | Reads the thing on its **left** as that type. |
| **State** | `visible`, `checked`, `disabled`, `empty`, `blank` | A one-parameter filter. |
| **Coupling word** | `containing`, `equals`, `starting with`, `ending with`, `matching`, `greater than`, `with`, `in`, `of`, `near`, `before`, `after`, `between`, `is` | A two-sided filter. |
| **Structure word** | `and`, `or`, `not` | Joins or negates. |
| **Position** | `1st`, `2nd`, `last`, `2nd from last`, `1st to 3rd`, `#2` | Picks from a set. |
| **Quantifier** | `every`, `any`, `no` | Aggregates the results of a set. |
| **Count word** | `exactly` (never written), `more than`, `fewer than`, `at least`, `at most` | Goes before a number in a count. |

**Case is a rule:**
- An element type starts with a capital letter, and a value type is all lowercase. Names are case-sensitive, so `Label` is the element and `label` is its text.
- A type name may contain spaces. The parser takes the longest known name, so `Column Header Cell` is one name.
- An underscore counts as a space, and a dash is part of the name.

**Types nest.** A type may build on another and inherits whatever it leaves undefined. A parent includes its descendants: `every Dropdown` also finds a `Searchable-Dropdown`. A variant may add to or change what its parent offers, never remove anything. `Element` is the top type, with `DOM Element`, `Data Element` and `Desktop Element` under it.

**Plurals.** A plural means the whole set and a singular means one: `Rows` versus `Row`. The plural is the same type in another form, and the claim agrees with it.

### 4. Values and value types

- **Values.** A double-quoted value is text. An unquoted number is a number. Only double quotes make text; single quotes wrap a slot (section 10).
- **Value types read their left side.** `5 number`, `"3" count`, `Price number` (the price read as a number) and `Cells count` (how many Cells) are all one operation, whether the left side is a literal or an element.
- **The `of` wrapper.** A value type can also go before its subject with `of`, meaning the same thing: `count of Cells` is the same as `Cells count`. With a value type on its left, `of` wraps everything to its right as one unit, like invisible parentheses. This form can take extra inputs: `the matches of /\d+/ in Price content` gives a list.
- **`of` for belonging.** With a thing on its left, `of` means belongs-to, as each type defines it:
  - the Label of a Textbox is the one tied to it;
  - the Header of a Column is the one above it;
  - otherwise `of` acts like `in`.
- **Comparison modifiers.** How a comparison is done is a chosen modifier, never a quote style. By default, comparisons normalise whitespace and are case-sensitive; an `ignoring case` modifier is built in.
- **`matching` and regex values.** `matching` reads its value as a regex. With a regex value, how much must match depends on the comparison word:
  - `equals`: the whole value;
  - `containing`: anywhere in it;
  - `starting with` or `ending with`: anchored at one end.
- **A list of values.** Quoted values side by side make a list, as in `equals "B" "C" or "D"`. The last joining word decides: `or` means any of them, `and` means all.

### 5. Structure: how a query nests, without parentheses

- **Filter versus claim.** A filter uses the `-ing` form or sits in front: `Cell containing "A"`, `checked Box`. The plain verb is the claim: `Row #3 contains "Done"`. The word `that` carries no meaning; if typed, it is read past.
- **Nearest attachment.** A filter attaches to the nearest thing before it. In `Row containing a Cell containing a Link`, the Link is inside the Cell. To aim at an outer thing, write the filter right after it: `Row containing "A" with a Cell`.
- **`and` climbs back up** and joins like with like: `a Row containing a Cell and containing a Link` means the Row has both.
- **`with`** binds a thing to the thing before it as one tight unit: `a Row with a red Cell`.
- **Negation.** `not` flips only the very next filter: `not checked and visible` means unchecked but visible. `no` before a thing is a quantifier (section 7). There is no `without`, `but` or `except`.
- **Precedence.** A value directly before a type binds first, as one unit: `"Save" Button`, `5 number`.
- **Order.** Plain filters may be written in any order, and the engine may run them in any order. Only positions and counts depend on what comes before them. Actions always come last.
- **Rare cases.** When two branches each go more than one level deep, a `where` block names one of them: `… and contains B, where B is a cup with an open lid`. Parentheses remain as an optional shortcut.

### 6. Positions and counts

- **An ordinal filters first, then picks.** It wraps everything after it: `the 2nd Row containing "Save"` is the second of the Rows that pass. Two ordinals are never stacked.
- **An ordinal is a number plus an end.** It counts from the start by default (`2nd`), or from the end (`2nd from last`). `first` and `last` are the plain ends.
- **Ranges.** `the 1st to 3rd Rows` gives a set. Written backwards it gives the set in reverse order. A range with mixed ends that comes out reversed gets a run-time warning.
- **Pick first.** `Row #2` takes the second Row first, and what follows filters that one pick. `Row #2 containing "A"` is empty if row two has no A.
- **Every Nth.** `every 2nd Cell` gives the 2nd, 4th, 6th and so on. Counting restarts inside whatever set it is given: `every 4th Cell in the 5th to last Cells` gives cells 8, 12, 16 and on. From the end, it comes out in reverse order.
- **Counts.** A plain number before a type is a count, taken after the filters. `Row with 3 checked Cells` means exactly three checked Cells, and the Row may have other Cells. "Only three, all checked" is written `Row with 3 Cells and no unchecked Cell`.
- **The count word goes first:** `with at least 2 Cells`.
- **Existence.** `with a Cell` means at least one.
- **Telling the numbers apart.** The ordinal suffix (`3rd`), a number before a type (a count), `#` after a type (a pick) and quoted text before a type (a name) never collide.
- **A position is one block** with a number, an end, an optional `to` end, and an optional `every` (for every Nth).

### 7. Quantifiers: `every`, `any`, `no`

There are only three quantifier words, and each keeps the same form everywhere.

- **As a wrapper,** a quantifier wraps the whole description to its right. Whatever is outside the wrapper (a claim, an action, or nested steps) runs on each member, and the quantifier decides how the results add up.
- **The two questions, in order:**
  1. **Is the set empty?**
     - `every` assumes things are there: an empty set **fails** by default (a setting can make it warn or pass).
     - `any` assumes nothing.
     - `no` is simply **true** on an empty set.
  2. **How do the members tally?**
     - As a check: `every` means all pass (the count of members equals the count that pass), `any` means at least one passes, and `no` means none passes.
     - With an action: `every` and `any` both act on every member and differ only on an empty set. `no` with an action takes no action.
- **Inside a chain,** the same words filter once per candidate:
  - `Row with every Cell checked` needs at least one Cell, all of them checked;
  - `Row with any Cell checked`;
  - `Row with no Cells checked`.
- **The strict form** "at least one, and none red" is `every Cell is not red`.
- **Inside and outside the wrapper:** `every red Row` (a filter inside, claim `exists`) is not the same as `every Row is red` (a claim outside).
- **An ordinal inside a quantifier works per member:** `the 2nd Cell in every Row` is each Row's 2nd Cell. Across all Rows together it is `the 2nd Cell in the Rows`.

**Worked table:**

| Step | Empty set | Some pass | All pass |
| --- | --- | --- | --- |
| `verify every Row is red` | fails (by default) | fails | passes |
| `verify any Row is red` | false | true | true |
| `verify no Row is red` | true | false | false |
| `click every unchecked Checkbox` | fails (by default) | clicks each one in the set | clicks each one in the set |
| `click any unchecked Checkbox` | does nothing | clicks each one in the set | clicks each one in the set |

### 8. Word forms, and the claim slot

- **Every query word has a filter form and a claim form:**

  | Kind of word | Filter form | Claim form |
  | --- | --- | --- |
  | Verb-like | `containing` | `contains` / `contain` |
  | Verb-like | `matching` | `matches` |
  | Verb-like | `equaling` | `equals` |
  | No verb form | `checked Box` | `Box is checked` |
  | No verb form | `near` | `is near` |
  | No verb form | `with` | `has` |

  Whether the claim uses `is` or `has` comes from the word's kind. A word is defined once and its other forms come from a dictionary of English forms; a word missing from the dictionary is guessed and marked unsure until confirmed. The claim agrees with its subject's number: `the Arrow overlaps`, `the Arrows overlap`.
- **On its own, a query is just a set.** Put into a check (`ensure`, `verify`, `if`, `wait until`, `repeat until`), its **last state or coupling word at the subject's own level moves out into the claim slot** and shows its claim form.
  - **Adding another piece** on the right makes that piece the claim, and the previous one moves back in as a filter.
  - **With no state or coupling word,** the claim is `exists`.
  - **A word inside a coupling word's object never becomes the claim.** In `verify the Row with every Cell checked`, `checked` belongs to `every Cell`, and the claim is `exists`.
- **Actions have no claim slot.** Everything stays in the set.
- **A state after a pick.** It cannot go in front, so the blocks write `that is checked`: `click Checkbox #2 that is checked` (box two, only if it is checked). In the claim slot the same block reads `is checked`. A state in front filters before any pick: `2nd checked Checkbox`.
- **`not` before the claim** reads `is not checked` or `does not contain`.
- **Values take states too:** `{{name}} is blank`. `empty` means nothing at all; `blank` means nothing but white space.

### 9. Verbs, loops and waits

- **A verb has slots,** each holding a query or a value and labelled by the verb's own words, which it owns: `enter "x" in …`, `select "x" from …`, `drag … to …`, `save … as "key"`. Some verbs have no element slot: `wait 5 seconds`, `press Enter`, `refresh`.
- **One quantified slot per step.** `drag every Card to the "Archive" Panel` and `drag the "Report" Card to every Panel` (each Panel in turn) are allowed. `drag every Card to every Panel` is an error unless the verb defines what it means.
- **`no` or `not` with an action** (`click no Button`, `do not click the Button`) takes no action. This keeps a templated quantifier safe. It is labelled "no action", and typed literally it gets a quiet hint.
- **`ensure` versus `verify`.** `ensure` stops on failure; `verify` records the failure and carries on. `if <claim>:` runs the nested steps when the claim holds.
- **`repeat` and `for` do two different jobs:**
  - `repeat 3 times` and `repeat until <claim>` / `repeat while <claim>` do the same thing again, with no subject.
  - `for every|any|no <query> [as "name"]` goes through members in order, one at a time, handing each one down as `it` or as `{{name}}`.
  - `for every` fails on an empty set by default, `for any` does nothing on one, and `for no` runs nothing.
- **Context phrases.**
  - Leading, they cover the rest of the sentence: `repeat 3 times, click A and type "x"` repeats both.
  - Trailing, they cover only their own phrase: `click A 3 times and type "x"` repeats only the click.
  - With a colon, they cover the nested steps.
- **`times`** is a value type. `repeat` takes only a number; to repeat once per member, use `Rows count times`.
- **Limits with `or`.** `repeat until the Case ID is visible or 3 minutes or 5 times:` and `wait for the "Done" Text or 20 seconds` end quietly at a named limit and give back true or false. With no limit, the default timeout applies and running out fails.
- **`wait` has no body.**
  - `wait until <claim>` checks again and again.
  - `wait for X` means `wait until X exists`, unless X's type defines it otherwise. For example, a Loading type defines `wait for` as "until it is gone".
  - A body is what turns a wait into a `repeat`.

### 10. References, names and templates

- **`it`.**
  - `it` is the subject of the nearest clause to its left that fits the verb. If the subject does not fit (a value cannot be clicked), `it` is the other side of that clause.
  - Chained `it`s carry the same thing along.
  - `it` looks within its own step first. It reaches a parent step only when the parent ends with a colon and has a subject. A parent with no subject (`repeat 3 times:`) makes `it` an error when the step is saved.
  - `it` after two subjects joined by `and` is refused; use `them`.
  - `it` and `them` skip names (anything of type `key`).
- **Names.**
  - `save <x> as "name"` or `for every Row as "name":` names a value or an element.
  - A named element stores three things: the description it was found by, its identity, and a snapshot of its values.
  - `{{name}}` gives the type's default value: a Textbox its typed value, a Label its text.
  - `{{name.live}}` finds the same element by identity, wherever it moved. `{{name.query}}` re-runs the description, giving whatever is now in its place. If one cannot be found, it falls back to the other with a warning.
- **Four template forms:**

  | Form | What it is | Filled with nothing |
  | --- | --- | --- |
  | bare `{{x}}` | A wildcard spliced in as text; the step is read only after filling. | Vanishes. |
  | `"{{x}}"` | A string value. | The empty string. |
  | `'{{x}}'` | A sealed slot for an entity of unknown kind. | Stays a visible placeholder. |
  | `'Category: {{x}}'` | A slot of a declared category, checked against what fills it. | Stays a visible placeholder. |

  A reference that does not exist at all is a warning and a flag, not an error.
- **Expressions.** Expressions in parentheses are JSONata. A sealed `'{{x}}'` inside an expression is one operand, resolved lazily. `&&`, `||` and `??` are rewritten before evaluation, and `??` evaluates its left side once.
- **Truthiness:**
  1. Trim, peel off matching pairs of quotes or brackets, then lowercase.
  2. Empty is false.
  3. Exactly one of `false`, `no`, `null`, `undefined`, `none`, `off` or `nan` is false.
  4. A number equal to zero is false.
  5. Anything else is true.

  An unresolved template is false.
- **Tagged literals.** `[~raw: …~]` and `[~mask: …~]` protect text from being resolved or hide it from view. The wrapper stays while the value is saved or combined, and comes off when an action uses the value.

### 11. Data, and things not on a screen

- **Data entities are element types.** `Data Table` is a list of maps, `Data Row` is one map, and `Data Cell` is one value. A container defines how it splits into parts.
- **Data where text is expected.** Where text is expected, a data element turns into its value.
- **What a type allows.** A type may declare which actions apply to it. A step that does not fit is flagged when it is saved.

### 12. The blocks

- **Pills.** Query pieces are rounded pills that clip side by side, a tab on one fitting a notch in the next. They read left to right as the text does.
- **Colour shows the kind:**

  | Kind | Colour |
  | --- | --- |
  | thing | blue |
  | value | green |
  | state | violet |
  | coupling word | purple |
  | wrapper | orange |
  | check or action | red |
  | loop or context | green |

  An item not yet agreed has an amber dashed outline.
- **Wrappers** (position, quantifier, `of`) hold a row of pills inside them and have their own right edge to continue the chain.
- **Check blocks** have a query input and a separate claim slot, outlined in yellow. The claim piece moves between the two as pieces are added or removed, with a short glow. With an empty claim slot, the block shows a faded `exists`.
- **The text on a pill changes by position.** The same block shows `containing` inside a set, `contains` in the claim slot, and `is not` / `does not` before a negated claim.
- **The look:** a small "+" on a pill's sides offers what may come next.
- **Seen in testing:** pieces leave odd gaps and uneven spacing when they are pulled out of a chain or put into one, and when the claim moves in or out of its slot.

### 13. Unsettled

These are open questions, not decisions:

- The terms phrase, sentence and step (section 2).
- `and` followed by a verb starts a new phrase; `and` followed by a coupling word or a state climbs back up inside a query. Is that rule enough?
- A verb with an empty element slot (`click` alone) is an error, except keyboard verbs, which act on the focused element.
- Waiting until an element is ready before acting on it: part of each verb's definition, or a single global setting?
- `get` as `save` without a name, handing the value on as `it`.
- Verb agreement with a named actor (`User Alice clicks …`).
- `else if`, `else` and `try`.
- A value on its own is never a condition: `if {{x}}` must be written `if {{x}} is true` or `if {{x}} exists`.
- The names `.live` and `.query`.
