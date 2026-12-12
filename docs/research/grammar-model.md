# The grammar as one model

Written 2026-12-11 05:15 (chat `review-1209`). Dan, 04:35: "make all judgment calls yourself … an elegant structured and consistent grammar logic … approach from a mathematical perspective … easy future expansion of added blocks in established grammar rules."

**Status: held by Claude at Dan's request, not locked.** Built in the sandbox (`sandbox/grammar/index.html`, the block marked "THE GRAMMAR, AS DATA"). Every decision made on the way is listed in section 8, each with the lock it rests on. Nothing here changes a locked meaning; where a lock left a gap, the gap is closed and named.

## 1. What changed

Before, the sandbox had two join tables (what may follow each kind of piece, what may start each slot) and ten extra rules written as code. Menus had filters of their own. Roles (front state or filter) came from a third place, and the text from a fourth. They could disagree, and twice they did.

Now there is **one table and one reading**. A chain of pieces is read one way, as a list of units, and that one reading decides what can be dropped, what the menus offer, which role each piece plays and what the text says (AGENTS.md principle 24).

## 2. The model

**A slot holds a list of units.** The claim slot is the one exception: it holds a run of predicates (states and relations in their claim form).

**A unit is written in one order** (batch 31), and each kind of piece has one place in it:

| Place | Kinds | Example |
| --- | --- | --- |
| determiner | position, a how-many word (`every`, `some` / `any`, `no`; `all` until 2026-12-11), count of / matches of | `the 2nd …`, `every …`, `the count of …` |
| count | count | `3`, `at least 3` |
| states | state (front) | `checked` |
| name | value in a name form | `"Save"` |
| **head** | type; or a value on its own | `Button`, `{{order}}` |
| pick | `#` | `#2`, `#2 from last`, `#1 to #3` |
| margin | within | `within 1` |
| type words | value type | `count`, `number`, `text` |
| filters | state (after), relation | `that is checked`, `containing "A"` |

- A **determiner** wraps a whole list in its own slot and is a unit by itself. Nothing follows it but the next list item.
- A **group** is also a unit by itself (a list in its own slot). Type words and filters may follow it and apply to its result.
- After a complete unit, any piece that can start a unit starts **the next list item**.
- A **state** is a front state when a type follows it (past other states and a name). Otherwise it filters the unit before it and reads `that is …` (batch 24).
- A **value right before a type is its name**, and a name is text, a pattern or a reference. A bare number there is a count (lexicon 3).

**Sorts of slot.** Each says which kinds may start a unit in it:

| Slot | A unit there may start with |
| --- | --- |
| the subject or target of a step | anything |
| the set of a loop (since 2026-12-11 19:00) | starts with a how-many word: one an action takes (`every`, `any`, `no`, a count, `the only`) |
| the object of a relation | anything |
| after `is` | a type, one only |
| inside a position | type, value, count, state, group; no `#` on its own units |
| inside a how-many word | type, value, state, position, group (no count: one how-many word to a unit; a position here steps) |
| inside count of / matches of | type, value, count, state, position, some / all / no |
| inside a group | anything; or a run of predicates |
| the value of enter, select, repeat | value, type, position, count of, group |
| the claim | states and relations only |

Two words are claims and nothing else: `has a value` (batch 33) and `is` (lexicon 5).

## 3. The order of the work

One rule, and it needs no parentheses:

1. **Before the head, pieces narrow** what the head names (name, states), then the count is taken.
2. **After the head, pieces apply in reading order:** `#2`, then type words, then filters.
3. **A determiner in front is applied last**, to everything inside it.
4. **The claim is applied last of all**, to the whole subject.

So the order of the words is the order of the work:

| Text | Work |
| --- | --- |
| `the 2nd Row containing "A"` | keep the Rows containing A, then take the 2nd |
| `the Row #2 containing "A"` | take Row 2, then keep it only if it contains A |
| `verify the 2nd Row contains "A"` | take the 2nd Row, then claim it contains A |
| `the count of the Rows containing "A"` | keep the Rows containing A, then count |
| `the Rows count text` | count the Rows, then read the number as text |

Every determiner has a way to be applied early instead of last: a position has `#`, `count of` has the type word `count`, and for a count or a quantifier the late step is the claim. A group remains for the rare case (`(the 2nd Row) containing "A"`).

## 4. Where a filter belongs

A filter belongs to the thing just before it (batch 19). When two or more filters sit on one thing they are joined by `and` or `or`, and **`and` joins like with like** (batch 19's words, now exact):

- On the head of a phrase a relation is a participle: `containing`. `and containing …` returns to that head.
- A nested thing with two or more filters writes them as **that-clauses**: `a Cell that contains "A" and that contains "B"`. `and that …` joins the nearest that-clause.
- A second such level inside a that-level takes parentheses.
- A claim starts a new phrase, so its object is a head again.

| Text | Meaning |
| --- | --- |
| `the Row with a Cell containing "A" and containing "B"` | the Row has the Cell and contains B |
| `the Row with a Cell that contains "A" and that contains "B"` | the Cell contains both |
| `ensure the Table contains a Row containing "A" and containing "B"` | the Row contains both (new phrase) |

The that-clause is a form the blocks write by position, like `that is checked`. It changes no meaning and adds no word of its own. The study behind it is `docs/research/verb-forms-and-precedence.md`.

## 5. Lists and articles

- One item takes its article (`the`, or `a` after with / containing / is). A block never shows an article.
- A list writes its items bare, an item of several words in single quotes, `and` / `or` before the last (batch 31): `click 'Row containing "A"' and Cell`.
- The inside of a group reads like any slot. Its parentheses print only when dropping them would change the reading.

## 6. Normal forms: one meaning, one shape

The blocks rewrite these, so each meaning has one shape and one text:

| Written | Becomes | Why |
| --- | --- | --- |
| a plural subject of a claim | the subject inside the `all` piece: `ensure all Rows are checked` | batch 31; before, a drop-down and the piece both said "all" |
| a value with a type chosen on it | the value, then a type-word piece | `"order" key` had two shapes |
| "every" on a position | a position leading a `for` set means every Nth | batch 27 with batch 31 |

## 7. Steps

Every step is built from the same parts, in this order: `try`, an actor, `do not`; the verb and its slots; optional parts added from the end menu (N times, limits, `as`); the end mark (`.` `,` `;` `->` `:`); the next phrase on the line; the steps nested under a colon.

- Every action takes `try`, an actor and `do not`. A check takes an actor; it has no `do not`, since it negates its claim instead.
- `as` goes on any step that ends in a colon (batch 31).
- `else:` and `else if` pair with the step before them when it handed a condition down through its colon; elsewhere they are flagged (batch 31).

## 8. Decisions made, and what each rests on

1. **One table, one reading** replaces the two join tables and ten rules. *Principle 24.*
2. **A slot's sort governs every unit in its list**, not only the first. *Consistency; no example needed the looser rule.*
3. **A state binds forward when a type follows, else back.** *Batches 19 and 24.*
4. **A group is a unit by itself:** nothing goes in front of it. *It kept `"A" "B" and ("C" or "D")` a list (batch 31).*
5. **A list item may carry its own filters.** *Batch 31's list rule; before, only the last item could.*
6. **A type word comes before the filters**, after-states included. *The 2026-12-10 14:03 hold for relations, made general.*
7. **else: replaced by Dan's hold (2026-12-11 08:32).** else if and else are sections of the line's C shape, added with a second, vertical plus on the line's first block; see the held line in `docs/design.md`. Built 08:40: the separate else lines of 05:30 are gone; such a line dropped under an open-if line is taken in as a section.
8. **all: one shape.** The plural subject goes inside the `all` piece, in every block that takes a claim. *Batch 31's own example: `ensure all Rows are disabled`.*
9. **`for no` stays.** *Batch 28 locked it; batch 31's list of replaced locks does not name it.*
10. **`is` never takes a value;** a value is compared with `equals`. *Lexicon 5 changed `the Textbox is "Ada"` to `equals`. Batch 36's `is about navy` was an example of `about`, not a decision about `is`; it reads `color equals about navy`.* Colour names stay available as states.
11. **Articles** are printed by one rule and never shown on a block; the position block no longer shows "the".
12. **Every Nth** is a position leading any `for` set; the for word (every, any, no) only decides what happens on none.
13. **One position, two places.** `#` takes `from last` and a range, like the position in front.
14. **that-clauses** for a nested thing with two or more filters, in place of parentheses. *Batch 19's "joins like with like"; batch 24's `that is` precedent.*
15. **A claim's object starts a new phrase.**
16. **Every action takes `try`**, `wait` included.
17. **A type word makes the subject one value:** `the Rows count equals 5`, not "equal".
18. **Menus ask the grammar about every entry.** No menu has rules of its own.
19. **"No greater than for a type with no order" is part of the grammar**, not only of a menu, so a drop is refused the same way. *Batches 33 and 37.*

## 9. What proves it

Scripts in `sandbox/grammar/checks/`. All pass on the published page.

| Check | What it proves | Result |
| --- | --- | --- |
| `locked.mjs` | 79 sentences from the locked batches print exactly | 0 mismatches |
| `uniq.mjs` | about 3,600 accepted small shapes, in four kinds of slot: no two shapes read the same | 0 |
| `nest.mjs` | every tree of nested filters, 3 things deep and 2 filters each (1,012 texts); and 2 deep with states (180) | 0 two-trees-one-text |
| `legalall.mjs` | all 680 examples pass the grammar's own reading | 0 refused |
| `menus.mjs` | nothing a menu offers is refused | 0 |
| `deep.mjs` | nothing accepted is missing from a menu; no odd readings | 0 |

Limits:
- The checks cover block to text. There is no typed-text reader yet, so "every text has one parse" is shown by "no two shapes share a text", not by parsing.
- The table covers the pieces of a description and a claim. The rules for whole steps on a line (which phrase may follow which, where an else may sit) are few but still written as code.
- A plural target of an action (`click the Rows`) is left as written; only a plural subject of a claim is rewritten with `all`.

## 10. How to add something

| To add | Do this | Rules to change |
| --- | --- | --- |
| an element type | one row in the type list (name, plural, tags) | none |
| a state | one word in the state list | none |
| a relation | one row: filter form, claim forms, negated forms | none |
| a value type or variant | one row in the value-type catalogue (word, parent, group, written form) | none |
| a new kind of piece | one row in `KIND` and its place in `PLACE`; if it wraps, a sort for its inside in `SORT` | none |
| a new sort of slot | one row in `SORT` | none |
| a verb | one step block from the shared parts (section 7) | none |

A new piece inherits everything: drops, menus, roles, list rules, the text checks.

## The how-many words: one table (added 2026-12-11 19:45, chat `build-sandbox-1211`)

Dan's holds of 2026-12-11 (15:56, 16:05, 16:14, 17:42, 18:25, 18:45) made the quantifiers, the counts, the loop words, `the only` and the group's front word one kind of word. In the sandbox they are one table, `QUANT`, with one row per word, and nothing else in the page names a how-many word. Each row says: the word; its shape (it wraps what it counts, or stands in front with a number); the noun's number after it; whether it is offered where a word tests (a claim's subject, a relation's object) and where it acts (an action's target, a context, a loop); what a back reference says after it; and the same word in front of a group.

What reads the table: what may be dropped where, the drop-down (one list, shown on both pieces), the menus, the loop, the group's front word, the noun's and the verb's number, `it` / `them`, and the notes in the Reading panel. A loop has no column of its own: it is an action's scope stretched over nested steps, so it takes what an action takes. To add a how-many word is to add one row.

Rows 104 and decision 8 above now read `every` for `all` (`ensure every Row is checked`), and the rewrite covers a plural that is acted on as well as one that is judged.
