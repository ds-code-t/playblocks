# The grammar backbone: report (2026-12-13)

By chat `grammar-review-1213`, on Dan's brief of 13:24 (the plan: `docs/research/grammar-ground-up-plan.md`).

**What exists now.** A standalone module, `src/backbone/`, that nothing in the running project reads. The step reader (`src/steps/grammar.ts`) is untouched.

- **The proof passes:** 18 kinds, 102 templates, 186 words (316 written forms), no conflict. Every line has at most one reading. 204 example sentences read; 30 that must be refused are refused.
- **Commands:** `npx playblocks grammar.prove`, `grammar.lookup <word>`, `grammar.read '<line>'`, `grammar.templates`. After changing a definition: `npm run backbone`.
- **On paper:** `docs/research/grammar-backbone-math.md` (how it works and why it is a proof) and `docs/research/grammar-backbone.md` (generated: every kind, template and word, and every example with its one reading).
- **Tests:** 25 unit tests in `src/backbone/backbone.test.ts`.

Nothing here is held or locked. Part 1 is what is not finished, part 2 the judgment calls, part 3 the questions for you, one at a time.

## 1. Not finished, and why

1. **Not integrated.** By the brief. The reader, the Workbench and the definition files of the running project do not use the backbone.
2. **About fifty older step forms are not covered.** They are the forms the review listed as covered by no grammar decision (`UNCOVERED` in `src/inventory/words.ts`): `forget`, `track … as`, `when the page calls …`, `on the desktop, …`, `press … for Mac`, `end the test here`, `says`, `accept the next Dialog with …`, `wait until … has finished` and the rest. No decision says what kind each is, so I did not guess. Sorting them is still phase 1 of the core redesign.
3. **Six forms of inventory words have no template yet:** `run … using …`, `run … passing the current context`, `within N` as a time limit (`within 5 seconds`), a margin on a count (`3 Rows within 1`), `about` (open), and a named time window (`was displayed in the last 5 seconds`). The first five need you to say what the sentence looks like (question 12); the time window has its sentence in the record and no template yet. The margin on a value is covered: `equals 5 within 1`.
4. **Which how-many word may stand where is not checked.** The record keeps counts out of actions (`click at least 3 Buttons` is not allowed; held 2026-12-12 23:36), has `the only` in an action and `exactly` in a check, and `some` only where something is tested. The backbone reads all of them everywhere. It would be a narrower slot for an action's targets; I left it out because it is a rule about what a word may do, not about one reading.
5. **Agreement is not checked.** `the Rows is checked` reads like `the Rows are checked` (question 9).
6. **Only sample element types.** The seven types the grammar relies on (`Element`, `Active Element`, `Match`, `Data`, `Loading`, `Root Context`, `Default Context`) and twenty page types for the examples. A project's types are more lines of the same shape; nothing loads them from a project yet.
7. **No loader for a project's own definitions.** `build(definitions)` proves any set, and the tests add words, templates and variants to the shipped set. Reading them from project files, and saying which shipped words a project may not change, is integration work.
8. **Two records of the words now exist:** the word inventory (`src/inventory/words.ts`, by meaning, with where each word was decided) and the backbone's definitions (by form, with templates). I did not merge them. Once you have answered part 3, one should be made from the other.
9. **How far an opener or a condition reaches is recorded, not built.** The reading says which mark followed it (comma or colon), as held on 2026-12-12 20:57. Applying it across sentences and to the lines under it is the reader's job.
10. **A verb that fills two action templates would be left out of verb lists.** None of the shipped verbs does. The engine cannot join such a verb with others without knowing first which template the list is for.
11. **Error messages stop at "where and what could stand there".** They do not yet suggest the fix (`did you mean ", and the Cell is visible"?`).
12. **The four out-of-date documents from the review** (`lexicon.md`, `grammar-dictionary.md`, `quantifiers-worked-examples.md`, the sandbox README) are still out of date.
13. **Today's voice holds are not written into `docs/design.md`.** The backbone covers them (every type is a filter with both forms; `before` and `after` on the page, in a Data list and in a written list), but you have not said "lock", so the decision record does not list them.

## 2. Judgment calls

Each has its reason. A call that changes a locked sentence is also a question in part 3.

### How the proof works

- **B1. The grammar is over written words.** A two-word form (`greater than`) is a rule over two words, not one glued token. Reason: then the proof itself covers multi-word forms and fixed words, and no "longest match" step can hide a clash.
- **B2. One spelling is one word.** A form spelt like a form of another word is refused, even when the grammar could tell them apart by position. Reason: your rule that every word is in exactly one category. One word may still have one spelling in two of its own forms (`at least` as a claim and as a count).
- **B3. The proof is a parser with no conflict, in two sizes.** The small tables (1,411 states) are the default and build in a tenth of a second. The exact tables (48,665 states) are built in a test. Reason: both prove the same thing; the small ones are fast enough to run on every change.
- **B4. Four pairs of words are read together:** `and` / `or` with the kind of word after it; a comma with the `and` after it; a number with `of`; `#2` with `from last` or `to #3`. Reason: each is a place where one word of look-ahead cannot decide and two can. `#2 from last` is already in the record; the other three are new.
- **B5. Where a filter belongs is a fixed rule applied after the parse, not part of the parser.** Nearest noun; after `and`, the first noun of the phrase; `and that`, the same noun as `that`. Reason: it is your 09:22 rule of 2026-12-11 word for word, it gives one answer for one parse, and it avoids a second copy of every filter and claim template.
- **B6. `else` is read where it stands and then paired by rule** with the nearest `if` before it that has none. Reason: same as B5; one rule, no nesting templates.
- **B7. The prover is checked a second way.** A test makes 400 sentences at random from the rules and counts their derivations with a plain counter that uses no tables: each has exactly one. Reason: a bug in my table builder could hide a conflict. (It had one bug, of another kind: with more than 31 words its sets of next words never settled and it did not finish. Fixed, with a test.)
- **B8. Text that only explains is not part of the hash** (`what`, `note`, `example`). Reason: rewording a description should not ask for a new proof.
- **B9. A word of a kind that no template is bound to fills nothing.** A new state, type or value type gets every template of its kind by being defined. Reason: your 12:37 hold, that every type is a filter with both forms.
- **B10. Completeness is checked per kind.** A relation and a claim verb must each make a claim and a filter. Reason: your rule that a query word is not complete until both forms exist.
- **B11. The template language got four things beyond plain patterns**, each because a locked rule needed it: a template that stands in two shapes (a claim with a list at the top of a check, with one object inside `that`); a list of words in a verb's place; a list whose comma is required; a run whose first noun is not written (the opener).

### The rules of the grammar

- **B12. A joiner goes on with the list it is in; a check with its own subject comes after a comma.** So `ensure the Row is checked, and the Cell is visible`, and `contains a number or a date` is a list. Reason: this is your rule of 2026-12-12 19:01 ("a condition with its own subject still comes after a comma") and 20:00 ("any slot can hold a list"). I first built it the other way and changed it after checking the record. The review's own `until … or …` example gets a comma: `until {{count}} is greater than 5, or the Step duration is greater than 30 seconds then …`.
- **B13. A comma always ends a piece.** Reason: one job for the comma (the record says the same since 2026-12-03).
- **B14. Every two items of a list have a joiner between them.** Reason: side by side, an item cannot be told from a count after it (`enter 5 3 times`). Cost: `"Red" "Blue" and "Green"` (question 4).
- **B15. One joiner per list.** Mixing `and` with `or` needs parentheses. Reason: held 2026-12-11 15:28.
- **B16. Inside `that`, one claim with one object.** A second claim repeats `that`. Reason: there a list or a second claim would be taken for the one around it (question 8).
- **B17. An ordering word after a noun takes `that is`.** Reason: `at least` and `at most` also count things in front of a noun. As bare filters, `and at least …` could not be told from a second thing. The engine reports exactly this clash; it is one of the tests. All four ordering words follow the one rule (question 3).
- **B18. After `is`, a noun needs `the`, `a` or `an`.** Reason: `is at least 3 Rows` read two ways (question 6).
- **B19. A noun with no how-many word starts with its name or its type.** Reason: a state in front (`checked Rows`) made `and visible …` read two ways (question 7).
- **B20. An adverb stands before a verb or after `is`, not in a bare filter.** Reason: right after a noun it could belong to a filter or to the claim. With `that` it reads: `the Row that loosely contains "A"`.
- **B21. Verbs are a list only when they fill their template alike, and only when something follows them.** `hover over and click the Button` is a list (the 20:00 rule and its test: "every item can take the exact same rest of the phrase"). `go back and reload the page` is two steps. Reason: with nothing after them there is nothing to share, and the two readings would be the same sentence.
- **B22. An opener is a filter with nothing before it; it describes `anything`.** So `in the Table and above the Footer, click the Link` puts both on anything, as held 2026-12-12 20:12. Reason: your picture of the missing asterisk. It also removed three templates.
- **B23. With an actor, the mode word of a check follows it** (`User "Bob" verifies the Row is checked`); for an action it comes first (`verify User "Alice" clicks …`). Reason: both are in the record (batch 28, confirmed 09:59).
- **B24. The margin is part of the value it follows:** `equals 5 within 1`. Reason: the review filed `within` as the one adverb that stands after the value (J17); as a part of the claim, `… that is 5 within 1` read two ways.
- **B25. `return` always takes a value.** Reason: `return 3 times` read two ways (question 5).
- **B26. `press`, `select`, `attach`, `run` and `call` take written or stored values only.** Reason: for `select … from` and `attach … to` the fixed word would be read as a filter after a described thing. For `press` it keeps it apart from `press the mouse on`.
- **B27. Names are in double quotes and in front:** `User "Alice"`, `the Link "href" attribute`. Reason: a bare capitalised word is a type; the grammar cannot know a name it was never given (questions 1 and 2).
- **B28. What follows a part describes the thing, not the part:** in `the Button label in the Table` the Button is in the Table. A value noun is different: in `with a label containing "Na"` the label contains it. Reason: your rule that the type word comes right after the noun, before filters.
- **B29. A check with no claim takes whatever a check's subject takes**, so `ensure "Save"` reads. Reason: the two cannot be told apart until the claim is or is not there; and your rule not to refuse a form that follows the rules but looks pointless.
- **B30. A variant is checked four ways:** a narrower slot only, no template its parent lacks, the same fixed words, the same kind. Reason: each of the four is a way to add sentences, and a variant may only remove them.

### Where the words were put

- **B31. Words are sorted by form, and labelled by meaning.** `relation` (needs `is`: `in`, `before`, `near` …), `claimverb` (a verb of its own: `contains`, `equals`, `overlaps`, `has`), `order` (needs `is`, takes a value, has a count form: `greater than`), `state`. The inventory's "comparison" and "relation" are the label `group` (identity, order, inclusion, place). Reason: a kind must say which forms a word has, and those follow the form (question 11).
- **B32. `with` and `has` are one claim verb** (filter `with`, claim `has`, `have`, `had`). Reason: the inventory already has them as one word.
- **B33. `exists` is a claim verb with no object**, not a state. Reason: it has verb forms (`exist`, `existed`, `does not exist`) and no `is`.
- **B34. `exactly` is a count word only** (`exactly 3 Rows`). Reason: as a claim it was dropped for `precisely`.
- **B35. Time units are their own kind** (`second`, `minute` …), and `times` is a fixed word. The inventory has them as forms of the value types `duration` and `times`. Reason: they stand after a number, where no value type stands.
- **B36. `Root Context`, `Default Context` and `Active Element` are types**, marked fixed. Reason: they stand exactly where a type stands.
- **B37. `the`, `a` / `an` are the kind `article`; `every`, `any`, `some`, `no` the kind `quantifier`** with a second form before `of` (`all of`, `none of`). Reason: the forms differ.
- **B38. Keys are the inventory's keys** (`contains`, `with`); the other forms are made from them by rule.
- **B39. `enter`, `paste`, `scroll`, `release the mouse` and `take a screenshot` fill one template whose second slot may be left out** (`enter "Dan"`, `enter "Dan" into …`). Reason: one template per verb, so that each can stand in a list of verbs.
- **B40. `move the mouse` takes `to`; `wait for` is the verb** (the review's F2).

### Housekeeping

- **B41. Four small touches outside `src/backbone/`**, all registration: `src/cli/catalog.ts` (two lines), `src/modules.json`, `package.json` (`npm run backbone`), and a `grammar` group in `src/cli/ops.ts`. The last one also fixes a test that the inventory commands had left failing on main.
- **B42. The reference page is generated** (`npm run backbone`), like the word inventory page.

### The earlier review, tested against the backbone

The review of 03:42 was an input to test against. Most of its calls stand as they were, or are about what a word means and not where it stands. Six come out differently or get settled:

| Review call | Under the backbone |
|---|---|
| J3: action, outcome, data and flow verbs are four categories | One kind, `verb`: they stand in the same places and have the same forms. The four names are kept as the label `group`. |
| J5: `overlaps` is a relation | A claim verb by form (it needs no `is`), with the label `place`. |
| J6: `contains` and `with` are similar words in two categories | Both are claim verbs now, so the pair is in one kind. |
| J7: two kinds of word stand in the count position (`exactly`, `at least`) | One kind, `order`: `exactly` has only the count form, the others a claim form too. |
| J16: `first` and `1st` are two forms of one position | Both read. `1st` is a place by number like `2nd`; `first` is a word. They are not tied together in the grammar. |
| J17: `within N` is the one adverb after the value | It is part of the value it follows (`5 within 1`), not an adverb. |

## 3. Questions for you, one at a time

The first four would change a locked sentence. For each: the wording, why, and my view.

**1. Actor names in quotes?**
`User "Alice" clicks the "Save" Button`, where the lock has `User Alice clicks …`.
Why: a bare capitalised word is read as a type, and the grammar has never seen "Alice".
My view: yes, quotes, like every other name.

**2. A part's name in front?**
`the Link "href" attribute`, where today it is `the Link attribute "href"`.
Why: every other name stands in front (`the "Save" Button`). This was question 22 of the review.
My view: in front.

**3. `that is` for an ordering after a noun?**
`the Cell with a number that is greater than 5`, where the lock has `the Cell number greater than 5`.
Why: `at least 3 Rows` counts things, so `… and at least …` after a noun could be a second filter or a second thing.
My view: `that is`, for all four ordering words.

**4. A joiner between every two items?**
`select "Red" and "Blue" and "Green" from …`, where batch 29 has `"Red" "Blue" and "Green"`.
Why: in `enter 5 3 times`, 3 would be an item or the count.
My view: a joiner between each. The blocks can print it.

**5. May `return` stand alone?**
Today it must take a value: `return {{total}}`.
Why: `return 3 times` would be "the value 3" or "three times".
My view: keep it with a value. If a bare stop is needed, give it another word.

**6. `the` after `is`?**
`ensure it is the Row #2`, not `is Row #2`.
Why: `is at least 3 Rows` read two ways.
My view: yes.

**7. A how-many word when a state is in front?**
`click the checked Rows`, not `click checked Rows`. `click Row #2` and `click "Save" Buttons` stay.
Why: `… and visible Cells` could go on with a state or with a thing.
My view: yes.

**8. Inside `that`: one claim, one object?**
`the Row that is checked and that is enabled`, not `… and is enabled`.
`click the Row that contains "A" or the Cell` clicks the Row or the Cell. For "A" or "B" inside: `that contains ("A" or "B")`.
Why: after `and`, things go back to the top of the phrase, as filters do.
My view: yes.

**9. Should the grammar check singular and plural?**
`ensure the Rows is checked` reads today.
My view: leave it to the editor to write the right form; the grammar accepts both.

**10. `or` between verbs and between steps?**
`click or hover over the "Menu" Button` reads now, as a list of verbs. You held it on 2026-12-12 with "we need to look deeper into it".
`click the "A" Button or click the "B" Button` reads too, as two steps joined by `or`.
Do you want both? Should the second mean "the first that works"?

**11. Words sorted by form, with meaning as a label?**
`greater than` and `in` both need `is`; `contains` and `overlaps` are verbs of their own. The inventory sorts by meaning (comparison, relation).
My view: form decides the kind, meaning is the label. This is call B31.

**12. Five forms with no sentence yet.**
`run "x" using the "admin" profile`, `run "x" passing the current context`, `within 5 seconds`, `3 Rows within 1`, `about 3 Rows`.
Which do you still want, and in what form?
