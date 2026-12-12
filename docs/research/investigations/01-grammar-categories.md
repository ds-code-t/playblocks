# Investigation 1: The category breakdown of the grammar

Status: findings written 2026-12-11 16:35 (chat `investigations-1211`); waiting for Dan's walk-through. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then docs/research/grammar-model.md; docs/research/grammar-changes-log.md; docs/research/lexicon.md; design.md held entries of 2026-12-11.

## The question

(Dan, 2026-12-11 11:00).
- **The categories:** element types (capital), value types (lowercase), a value's source (typed in, reference, sealed slot, expression), members (original, text, content, value, label, name, attribute), states, relations and comparison words (`is` and `equals` now separate), quantifiers (some, all, no; every and any), count words, the group's joiner, tags (raw, mask), contexts, verbs and the ensure / verify / try slot.
- **Questions:** do these categories make sense, and do any overlap or merge? Is each word in exactly one category? Is the whole elegant and cohesive, so that a new word fits by adding one row?
- **The output** is a short map of the categories and how they relate, with anything that should merge or split, for Dan to walk through.

## Changed since it was written

Since this item was written (11:00), several holds changed the categories: `every` replaces `all` (15:56, item 9); `then` is a stored keyword (15:26); `the only` and the four loop words (16:14); the value-type core (15:44, item 8); text words on an element read the label (16:01). Use the current holds, not the list above, where they differ.

## Output

A short map of the categories and how they relate, what should merge or split, and whether a new word fits by adding one row. For Dan to walk through. Write it under "Findings" below, with the date and the chat name.

## Findings

Written 2026-12-11 16:35 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and nothing was built or changed in the sandbox.

### Short answer

- **The description level is cohesive.** One table and one reading already decide drops, menus, roles and text (`grammar-model.md`), and its checks pass.
- **The list of thirteen is uneven** because it mixes four different things: kinds of word (element types, states, verbs), roles a word takes from where it sits (contexts), a property of a value (its source), and a slot (ensure / verify / try). The lexicon's own rule is "one fixed kind per word, and a role from where it sits" (lexicon, section 2). Sorted by that rule, the thirteen become **eight kinds of word in a description and three at the step level**.
- **Two merges, one missing kind:** value types, members and tags are one kind (type words); quantifiers, count words, the group's joiner, the loop words and `the only` are one kind (quantity); contexts are a role, not a kind; and modifiers (`not`, `immediately`, `ignoring case`, `exactly` / `about` / `within`) need a row of their own, because today they have none.
- **Is each word in exactly one category?** Not yet: five spellings sit in two lists (section 4). Both merges remove them.
- **Does a new word fit by adding one row?** Yes for element types, value types, states and relations. Not yet for a quantity word, a modifier, or anything at the step level (section 5).

### 1. The map

Each kind is named by what its words take and what they give back (principle 22: every definition is a function). A new word belongs to a kind when it has that shape.

**In a description (words that find or name; they never act):**

| # | Kind | Takes → gives | Words | In Dan's list as |
| --- | --- | --- | --- | --- |
| 1 | **Thing** | nothing → every element of that kind | `Button`, `Row`, `Element` (capital) | element types |
| 2 | **Value** | nothing → one piece of data | `"Save"`, `5`, `{{x}}`, `'{{x}}'`, `({{n}} + 1)` | (the source axis sits here) |
| 3 | **Type word** | the thing or value on its left → a value | `number`, `hex`, `text`, `value`, `label`, `attribute`, `raw`, `mask` | value types, members, tags |
| 4 | **State** | one thing → yes or no | `checked`, `visible`, `blank`, `has a value` | states |
| 5 | **Relation** | two sides (owner, other) → yes or no | `contains`, `equals`, `is`, `greater than`, `with` / `of`, `in`, `above`, `between` | relations and comparison words |
| 6 | **Modifier** | a state or relation → the same test, changed | `not`, `immediately`, `ignoring case`, `exactly`, `about`, `within N` | (not in the list) |
| 7 | **Quantity** | a set → how many must pass, or which to act on | `every`, `some` / `any`, `no`, `3`, `at least 3`, `the only 3`; on a written list `and`, `or`, `none of`, `2 of` | quantifiers, count words, the group's joiner |
| 8 | **Position** | an ordered set → which ones | `2nd`, `last`, `#2`, `1st to 3rd`, `every 2nd` | (not in the list) |

A **group** `( … )` is structure, not a word: a list in its own slot.

**In a step (words that act or judge):**

| # | Kind | What it does | Words | In Dan's list as |
| --- | --- | --- | --- | --- |
| 9 | **Verb** | takes slots (queries and values), has an effect and gives a result | `click`, `enter … into`, `save … as`, `wait for`, `run flow`, `run test` | verbs |
| 10 | **Step mode** | says who performs the step, whether it acts at all, and what a failure does | an actor (`User Alice clicks`), `do not`, `ensure` / `verify` / `try` (`if able to`, `if verified` inside a condition) | the ensure / verify / try slot |
| 11 | **Flow word** | says which steps run, how often and where, and what they hand down | `if` / `then` / `else`, `for`, `repeat`, `always on`, `as`, the end marks `.` `,` `;` `->` `:` | (`then` and the loop words) |

**Not kinds:**
- **The source** (typed in, reference, sealed slot, expression) is an axis of a head, as held at 11:00. It applies to things as well as values: `it`, `them` and `{{row}}` are references that stand for a thing.
- **Contexts** are a role. `in the Table,` is the relation `in` placed in front of a step; `for every Row` is a quantity placed there; `repeat 3 times` is `3 times` placed there. Batch 28 and the 15:56 hold already say it: the scope comes from where the word sits (inside a phrase: that phrase; in front: what follows; with a colon: the nested steps). One rule, no context words of their own.
- **Name, claim, object, filter** are roles too (lexicon, section 2).
- **`the`, `a`, `that`** are printed forms, never built (batch 29).

### 2. How the kinds relate

- **One unit, one order** (grammar model, section 2): a quantity or position wraps the whole list; then count, states, name, **head** (a thing or a value), `#` pick, margin, type words, filters. Modifiers sit on the state or relation they change.
- **Two ways to answer "which of them":** a position says *which ones* (the 2nd, the last three); a quantity says *how many* (every, none, at least three). They meet in one place: in `every 2nd Row` (the 2nd, 4th, 6th …) a position steps through the set under a quantity word (grammar model, decision 12; the 15:56 hold), while a position after `the` picks. If the two stay separate kinds, the other quantity words take a stepping position by the same rule (`no 2nd Row is checked`); item 9 checks the wording.
- **A type word is a function of what is on its left; a state is a test of one thing; a relation is a test of two.** Every filter has a filter form and a claim form, and the claim is the last filter (locked, "everything is a filter").
- **A step mode and a flow word never look inside a description.** They only ask the step for its result (true, false, an error).

### 3. What should merge

**M1. Value types, members and tags → type words (small; the sandbox already does this).**
- All three sit in one place (after the head, before the filters) and do one thing: read what is on the left as something. The sandbox keeps them in one list, `VCAT`, with a group column (`type`, `member`, `tag`).
- With the 15:44 core (item 8), `text`, `content` and `value` stop being a class apart: each is a value type any type may override. What is left of "members" is a type's own parts (`label`, `attribute`, a zip code).
- `raw` and `mask` are type words that wrap a value instead of converting it, each with a reverse (`resolve`, `unmask`). They need no category of their own.
- **This also clears a naming clash.** "Tag" means two things today: `raw` / `mask` (batch 16) and the tags put on words to group menus and drive rules, such as `metadata` (batches 32 and 33). If `raw` and `mask` are simply type words, "tag" keeps only the second meaning.

**M2. Quantifiers, count words, the group's joiner, the loop words and `the only` → quantity (large; for a walk-through).**

They are one idea written in five places. Each word answers the two questions batch 22 set (is the set empty; how do the members tally), and each is a rule over two numbers: how many there are, and how many pass.

| Word | Passes when | Nothing found | On a written list |
| --- | --- | --- | --- |
| `every` | all pass, and there is at least one | fails (a loop warns, 16:14; a claim: item 9) | `and` |
| `some` / `any` | at least one passes | a check is false; an action or loop does nothing | `or` |
| `no` | none passes | true; an action or loop runs nothing | `none of` |
| a count: `3`, `at least 3`, `at most 3`, `more than 3`, `fewer than 3`, `about 3`, `3 within 1` | that many pass | compared like any number (0 against 3) | `3 of`, `at least 3 of` |
| `the only`, `the only 3` | there are exactly that many, then all of them | fails | (none) |

- `some` is "at least 1" and `no` is "0", so the quantifier words are counts with names; only `every` needs the total as well. The 15:46 hold already puts counts in the quantifier drop-down, and the 10:54 joiner list (`or`, `and`, `none of`, `2 of`, `at least 2 of`) is this same table read for a list that is written out instead of found.
- Position decides the job, by the scope rule above: inside a description it tests (`Row with no Cells`, `Row with 3 checked Cells`); in front of a claim's subject it counts who passes the claim (`ensure 2 of the Rows are checked`); in an action or after `for` it says which members to act on and what happens on none.
- **What it buys:** a new quantity word (`most`, `half of`, `at most 2 of`) is one row with its tally rule, its empty-set rule and its written forms. Today it would mean touching four lists: the some / all / no drop-down, the count words, the joiner drop-down and the loop tokens.
- **It changes no held meaning.** It puts the 10:54, 15:46, 15:56, 16:05 and 16:14 holds in one table. Doing so shows two cells where the holds disagree or say nothing (decisions 2 and 3 below).

**M3. Relations and comparison words stay one kind.** The split still open from batch 33 ("Text, Placement, Other") should be menu groups made with tags, which every kind of word already has (batch 32): text (`contains`, `equals`, `starting with`, `ending with`, `matching`, `labelled`), order (`greater than`, `less than`), structure (`with` / `of`, `in`), placement (`above`, `below`, `left of`, `right of`, `near`, `before`, `after`, `between`), identity (`is`, `is a`). A new relation then gets its group from its tag and no rule changes. `is` is one relation that branches on its right side (a state, a type, a found element, a value), the same way `contains` branches (batch 37).

**The name "Measures"** (open since batch 33) is not needed. `count of the Rows` is the type word `count` written in front so that it is applied last (grammar model, section 3); `matches of` is the same shape. They are type words in the wrapping position.

### 4. Is each word in exactly one category?

A read-only script over the sandbox's word lists (47 element types, 33 type words, 20 states, 19 relations, the count words, the tolerance words, the quantifiers and the joiner) found these spellings in more than one list:

| Spelling | Lists | Verdict |
| --- | --- | --- |
| `exactly`, `about` | count words; tolerance words | one meaning (batch 36: "tolerance zero, one meaning"). One modifier, used on any comparison of numbers, a count included. |
| `at least` | count words; the joiner (`at least 2 of`) | one meaning. Gone with M2. |
| `more than` / `fewer than` and `greater than` / `less than` | count words; relations | two spellings of one comparison, one for counts and one for values (decision 4). |
| `Label` / `label`, `Text` / `text`, `Element` / `element` | element types; type words | told apart by case, which is a locked rule (batch 18). No change. |
| `in`, `near`, `before`, `after`, `between` | relations; contexts | one word, two scopes. Not a double once contexts are a role. |

Also checked by hand, and fine as they are: `no` (quantity), `not` (modifier) and `do not` (step mode) are three different things with three different words; `with` and `within` never collide (`within` is matched whole, batch 33); `of` appears inside `count of`, `2 of` and `none of`, each a fixed token.

Two smaller doubles to note:
- **A value used as a state.** `is true` and `is red` are states; `true` and `red` are also values. Since 10:06 `is` takes a value, so `is red` has two readings that give the same answer. Harmless, but it is two shapes for one meaning.
- **`exists`.** The 16:05 hold's example reads `ensure 1 Save Button exists`, but batch 29 dropped `exists` as a claim and the sandbox has no such word. Either the example is loose wording (the text would be `ensure 1 Save Button`), or `exists` comes back as a state.

### 5. Does a new word fit by adding one row?

| To add | Today | Why |
| --- | --- | --- |
| an element type, a value type or variant, a relation | one row | `TYPES`, `VCAT`, `CPL` |
| a part of a type (`zip`) | one row in that type's definition | after M1 |
| a state | one row, **unless its forms are irregular** | `STATES` is a list of bare words. `has a value` is kept there as `a value`, with code of its own for its forms. States need the same forms row relations have (filter form, claim form, negated form), with `checked`, `that is checked`, `is checked` as the default. |
| a modifier (`ignoring accents`) | **no** | each modifier is its own drop-down on a block: `not` on states and relations, `immediately` on six placement words (a hard-coded set), `ignoring case` on five text words (another set), `exactly` / `about` / `within` on values, and again on counts. A modifier table (the word, which states and relations take it, by tag, and where it prints) would make it one row. Item 3 needs this. |
| a quantity word | **no** | four lists, see M2 |
| a verb | one block from the shared parts | grammar model, section 10 |
| a flow word or step mode | **no** | the grammar model says so itself (section 9, limits): the rules for whole steps on a line are "still written as code". Item 7 is the place to put them in the same kind of table. |

### 6. For Dan to decide

One at a time, largest first. None of these has been acted on.

1. **Quantity as one kind (M2). Large.** Treat `every` / `some` / `no`, the counts, the joiner, the loop words and `the only` as one table, so they can never drift apart and a new one is one row. Recommended.
2. **A count in an action against a count after `for`.** Batch 31 (locked): `click 3 Buttons` takes the first three and fails only on fewer. The 15:56 hold: no count straight after `for`, because it is unclear which members to run on. The two slots take the same quantity words in every other case (`click every Button`, `for every Button:`), so they should agree here too. Either `for 3 Rows:` means the first three, as the action does, or an action stops taking a bare count and "the first three" is always written `the 1st to 3rd Buttons`. The second is stricter (a count always tests, a position always takes), but it changes batch 31, which Dan decided on purpose ("actions act and checks check").
3. **Count words in an action.** `click at least 3 Buttons` and `click at most 3 Buttons` have no stated meaning. Either give them one (all of them, failing on fewer than 3; up to 3) or do not offer them there.
4. **One list for comparing numbers.** The sandbox has `at least` and `at most` for counts only, and `greater than` / `less than` for values only. The application already has all four for values (`is at least`, `is at most`, and `is more than` / `is fewer than` as other spellings of greater and less; `src/steps/grammar.ts`). Recommended: one list of four comparisons, each with its count spelling and its value spelling.
5. **Modifiers as a kind**, with a table. Small in the grammar, and item 3 depends on it. Recommended.
6. **Type words as the one name** for value types, parts and `raw` / `mask` (M1), keeping "tag" for the tags on words. Small. Recommended.
7. **Contexts as a role**, not a category. A wording change only. Recommended.
8. **States get a forms row**, so `has a value` is an ordinary state. Small. Recommended.
9. **`exists`:** loose wording in the 16:05 example, or a state that comes back?

### Dan's answers (2026-12-11, walk-through)

- **Decision 1 (quantity as one kind):** yes; Dan, voice, about 18:45: it follows from the strict grammar and needs no decision.
- **Decision 2 (a count after `for`):** `for 3 Buttons:` is allowed, with steps nested, meaning what `click 3 Buttons` means (typed, 18:25). Batch 31 stands.
- The other points are still to go through. Recorded as held in `docs/design.md`.
