# The grammar backbone: report (2026-12-13, completed)

By chat `grammar-review-1213`, on Dan's brief of 13:24 (the plan: `docs/research/grammar-ground-up-plan.md`) and his word at 15:45: "Complete the work make an judgement calls and record for future review". This replaces the first report of the same day; nothing from it is lost, and what changed is marked.

**How I read "complete the work".** Finish everything that is inside the standalone backbone, answer the first report's questions myself where I have a clear view, and record every call here. Putting the backbone into the running project is still not done: your brief says "Do not integrate it into PlayBlocks", and your earlier word was "that waits for my word". The step reader (`src/steps/grammar.ts`) and the running project are untouched.

**What exists now.** A standalone module, `src/backbone/`, that nothing in the running project reads.

- **The proof passes:** 18 kinds, 115 templates, 321 words (755 written forms), no conflict, in both sizes of table (1,756 and 76,311 states). Every line has at most one reading. 256 example sentences read; 37 that must be refused are refused.
- **Commands:** `npx playblocks grammar.prove`, `grammar.lookup <word>`, `grammar.read '<line>'`, `grammar.templates`, `grammar.keep <file>`. Each takes `--definitions file.json` to read with a project's own words on top. After changing a shipped definition: `npm run backbone`.
- **On paper:** `docs/research/grammar-backbone-math.md` (how it works and why it is a proof) and `docs/research/grammar-backbone.md` (generated: every kind, template and word, every example with its one reading, every refused line with the nearest line that reads, the word inventory against the backbone, and the older reader's forms).
- **Tests:** 59 unit tests in 7 files in `src/backbone/`, about 20 seconds together.

**New since the first report:** the how-many rules for actions and checks; all 122 catalog types; the 50 older step forms sorted or left out; a loader for a project's own definitions; what each step stands under (openers, conditions, mode words); hints on a refused line; a cross-check with the word inventory; groups of states and claims; `or` between filters; and five forms of the record that the first version missed (section 2, B76).

Nothing here is held or locked. Part 1 is what is not finished, part 2 the judgment calls, part 3 the questions only you can answer, to go through one at a time.

## 1. Not finished, and why

1. **Not integrated.** By the brief. The reader, the Workbench and the definition files of the running project do not use the backbone.
2. **18 older step forms are left out**, each with its reason, and none of them was ever decided: `check the clip … 80% alike`, the browser's settings and cookies (the possessive is parked), `press … for Mac`, `scroll down by 600`, `when the page calls …`, `stop answering`, the passkey steps, `track … as a "case"`, `repeat`, `has finished`, `horizontally first`, `under the hood,`, `save … to the test`, short unit names (`ms`), and a few more. The full table, with what reads instead, is on the generated page ("The older reader's forms"); a test checks every line of it.
3. **`about` has no template.** It is open in the word inventory itself: nobody has said what it means (question 8).
4. **`end the test here` has no word** (question 6), and **the answer to a dialog that is not there yet has no word** (question 7).
5. **No groups for filters or for steps.** Items, states and claims can be grouped with parentheses. For filters, that-clauses and the one-joiner rule cover what the record shows; for steps, lines and blocks do the grouping (question 14).
6. **A verb that fills two action templates is not joined with other verbs in a list.** Today that is `run` only. The engine cannot join such a verb without knowing first which template the list is for.
7. **Singular and plural are not checked against each other.** By the record (2026-12-12 15:38: agreement is English, not meaning). The reading keeps the number as written, because with no how-many word it is the meaning (B48).
8. **The two records of words are checked against each other, not merged.** The word inventory (by meaning, with where each word was decided) and the backbone's definitions (by form, with templates) are kept in step by a test. One should be made from the other when the backbone is integrated.
9. **The catalog lists one name twice** (`Sort Button`: a type of its own, and another name of `Sort Control`). The backbone's copy leaves the second out; the catalog itself is part of the running project and is not changed (question 13).
10. **Hints are simple.** A refused line gets the line with one small change that reads. Two mistakes in one line get no hint.
11. **The four out-of-date documents have a note at the top, not a rewrite** (`lexicon.md`, `grammar-dictionary.md`, `quantifiers-worked-examples.md`, the grammar sandbox README). Each now says where the current state is.
12. **Today's voice holds are in `docs/design.md` as held, not locked.** You have not said "lock".
13. **Nothing runs.** The backbone says what a line is. What each word does when it runs is the running project's, and behaviour is looked up by template and word (plan, section 3).

## 2. Judgment calls

Each has its reason. B1 to B42 are from the first report, corrected where the work since changed them (marked "changed"). B43 on are new.

### How the proof works

- **B1. The grammar is over written words.** A two-word form (`greater than`) is a rule over two words, not one glued token. Reason: then the proof itself covers multi-word forms and fixed words, and no "longest match" step can hide a clash.
- **B2. One spelling is one word.** A form spelt like a form of another word is refused, even when the grammar could tell them apart by position. Reason: your rule that every word is in exactly one category. One word may still have one spelling in two of its own forms (`at least` as a claim and as a count).
- **B3. The proof is a parser with no conflict, in two sizes** (numbers changed). The small tables (1,756 states) are the default and build in a fifth of a second. The exact tables (76,311 states) are built in a test, in three seconds. Reason: both prove the same thing; the small ones are fast enough to run on every change.
- **B4. Four pairs of words are read together** (changed: one addition): `and` / `or` with the kind of word after it; a comma with the `and` after it; a number with `of`; `#2` with `from last` or `to #3`. Reason: each is a place where one word of look-ahead cannot decide and two can. New: the joiner looks past an opening parenthesis as it looks past an adverb, so a group joins like its first word.
- **B5. Where a filter belongs is a fixed rule applied after the parse, not part of the parser.** Nearest noun; after `and` or `or`, the first noun of the phrase; `and that`, the same noun as `that`. Reason: it is your 09:22 rule of 2026-12-11 word for word, it gives one answer for one parse, and it avoids a second copy of every filter and claim template.
- **B6. `else` is read where it stands and then paired by rule** with the nearest `if` before it that has none. Reason: same as B5; one rule, no nesting templates.
- **B7. The prover is checked a second way.** A test makes 400 sentences at random from the rules and counts their derivations with a plain counter that uses no tables: each has exactly one. Reason: a bug in my table builder could hide a conflict.
- **B8. Text that only explains is not part of the hash** (`what`, `note`, `example`). Reason: rewording a description should not ask for a new proof.
- **B9. A word of a kind that no template is bound to fills nothing.** A new state, type or value type gets every template of its kind by being defined. Reason: your 12:37 hold, that every type is a filter with both forms.
- **B10. Completeness is checked per kind.** A relation and a claim verb must each make a claim and a filter. Reason: your rule that a query word is not complete until both forms exist.
- **B11. The template language got a few things beyond plain patterns**, each because a rule of the record needed it: a template that stands in two shapes (a claim with a list at the top of a check, with one object inside `that`; a noun in an action and in a check, B45); a list of words in a verb's place; a list whose comma is required; a run whose first noun is not written (the opener); a fixed word or phrase that a word brings itself (B49).

### The rules of the grammar

- **B12. A joiner goes on with the list it is in; a check with its own subject comes after a comma.** So `ensure the Row is checked, and the Cell is visible`, and `contains a number or a date` is a list. Reason: your rule of 2026-12-12 19:01 and 20:00.
- **B13. A comma always ends a piece.** Reason: one job for the comma (the record says the same since 2026-12-03).
- **B14. Every two items of a list have a joiner between them.** Reason: side by side, an item cannot be told from a count after it (`enter 5 3 times`). Cost: `"Red" "Blue" and "Green"` (question 4).
- **B15. One joiner per list; a group mixes them** (changed: more groups). `visible and (checked or enabled)`, `is not (checked and enabled)`, `(contains "A" or contains "B") and is enabled`. Reason: held 2026-12-11 15:28. The first version had groups for items only (B63).
- **B16. Inside `that`, one claim with one object.** A second claim repeats `that`. A group of states may stand there: `that is (checked or enabled)`. Reason: a list or a second claim there would be taken for the one around it.
- **B17. An ordering word after a noun takes `that is`.** Reason: `at least` and `at most` also count things in front of a noun. As bare filters, `and at least …` could not be told from a second thing. The engine reports exactly this clash; it is one of the tests (question 3).
- **B18. After `is`, a noun needs `the`, `a` or `an`.** Reason: `is at least 3 Rows` read two ways.
- **B19. A noun with no how-many word starts with its name or its type.** Reason: a state in front (`checked Rows`) made `and visible …` read two ways. `click the checked Rows` reads.
- **B20. An adverb stands before a verb or after `is`, not in a bare filter.** Reason: right after a noun it could belong to a filter or to the claim. With `that` it reads: `the Row that loosely contains "A"`.
- **B21. Verbs are a list only when they fill their template alike, and only when something follows them.** `hover over and click the Button` is a list. `go back and reload the page` is two steps.
- **B22. An opener is a filter with nothing before it; it describes `anything`.** So `in the Table and above the Footer, click the Link` puts both on anything, as held 2026-12-12 20:12.
- **B23. With an actor, the mode word of a check follows it** (`User "Bob" verifies the Row is checked`); for an action it comes first (`verify User "Alice" clicks …`). Reason: both are in the record (batch 28, confirmed 09:59).
- **B24. The margin is part of the value it follows:** `equals 5 within 1`. Reason: as a part of the claim, `… that is 5 within 1` read two ways.
- **B25. `return` always names what it returns** (changed: a thing too). `return {{total}}`, `return the Price`. Reason: `return 3 times` read two ways if it could stand alone. The first version took values only and refused `return the Price`, which batch 33 has.
- **B26. `press`, `select`, `attach`, `run` and `call` take written or stored values only** in their first slot. Reason: for `select … from` and `attach … to` the fixed word would be read as a filter after a described thing.
- **B27. Names are in double quotes and in front:** `User "Alice"`, `the Link "href" attribute`. Reason: a bare capitalised word is a type; the grammar cannot know a name it was never given (questions 1 and 2).
- **B28. What follows a part describes the thing, not the part:** in `the Button label in the Table` the Button is in the Table.
- **B29. A check with no claim takes whatever a check's subject takes**, so `ensure "Save"` reads. Reason: your rule not to refuse a form that follows the rules but looks pointless.
- **B30. A variant is checked four ways:** a narrower slot only, no template its parent lacks, the same fixed words, the same kind.

### Where the words were put

- **B31. Words are sorted by form, and labelled by meaning.** `relation` (needs `is`: `in`, `before`, `near` …), `claimverb` (a verb of its own: `contains`, `equals`, `overlaps`, `has`), `order` (needs `is`, takes a value, has a count form: `greater than`), `state`. The meaning groups (identity, order, inclusion, place) are the label `group`. This is your 11:35 hold seen from the side of form: one category of predicate words, grouped by meaning; the three kinds only say which forms a word has.
- **B32. `with` and `has` are one claim verb** (filter `with`, claim `has`, `have`, `had`).
- **B33. `exists` is a claim verb with no object**, not a state. Reason: it has verb forms (`exist`, `existed`, `does not exist`) and no `is`.
- **B34. `exactly` is a count word only** (`exactly 3 Rows`).
- **B35. Time units are their own kind** (`second`, `minute` …), and `times` is a fixed word.
- **B36. `Root Context`, `Default Context` and `Active Element` are types**, marked fixed. Reason: they stand exactly where a type stands. The inventory has the two contexts as structure; the cross-check accepts a structure word in a vocabulary kind only when it is marked fixed (B74).
- **B37. `the`, `a` / `an` are the kind `article`; `every`, `any`, `some`, `no` the kind `quantifier`** with a second form before `of` (`all of`, `none of`).
- **B38. Keys are the inventory's keys** (`contains`, `with`); the other forms are made from them by rule.
- **B39. `enter`, `paste`, `scroll`, `release the mouse` and `take a screenshot` fill one template whose second slot may be left out** (`enter "Dan"`, `enter "Dan" into …`).
- **B40. `move the mouse` takes `to`; `wait for` is the verb** (the review's F2).

### Housekeeping

- **B41. Touches outside `src/backbone/`** (changed: three more, all text): registration in `src/cli/catalog.ts`, `src/modules.json`, `package.json` (`npm run backbone`) and `src/cli/ops.ts`, as before. New: the voice holds in `docs/design.md`, and the note at the top of four documents (B75). Nothing that runs was changed. The guide for agents in consumer projects (`guide/`) does not list the grammar commands: they are research, not yet something a consumer project uses.
- **B42. The reference page is generated** (`npm run backbone`), like the word inventory page.

### Completing the work (after 15:45)

**How many**

- **B43. What "complete the work" covers** is at the top of this report. Integration waits.
- **B44. I answered the first report's 12 questions myself.** The table at the end of this part says how. The four that change a locked sentence are still questions 1 to 4 in part 3, because only you lock.
- **B45. Acting and asking take different how-many words.** `click 3 Buttons`, `click every Row`, `click the only Row`; `ensure exactly 3 Rows are visible`, `ensure some Rows are checked`. Refused: `click at least 3 Buttons`, `click some Rows`, `ensure 3 Rows are visible`. Reason: your holds of 2026-12-12 23:36, 23:41 and 23:45. Built as one set of noun templates in two shapes, so no rule is written twice.
- **B46. `the only` reads in an action and in a check.** `ensure the only Row is checked`. Reason: the record has it in an action (23:15) and says nothing against a check; one rule for both is simpler (question 9).
- **B47. After `for`, the acting rule holds:** `for 3 Buttons:`, `for every Row:`; `for at least 3 Rows:` is refused. Reason: 23:41. A filter inside an action asks: `click every Row with at least 2 Cells`.
- **B48. A reading keeps the number of a type as written** (`the Rows` reads `number=many`). Reason: held 23:38, a plural with no how-many word is every one and a singular the first found, so there the number is the meaning. Where a how-many word owns the form (`every Row`), both forms read (15:38).
- **B49. A reading names the fixed words a verb brings:** `enter "Dan" into …` reads `link=into`. Reason: a verb with two phrases of its own would otherwise have two sentences with one reading.

**Types**

- **B50. The catalog's 122 element types are words of the backbone**, with their plurals and other names (`Date Picker` is the `Date Box`). The backbone holds a copy of the names, so that it reads nothing of the running project; a test fails when the copy and the catalog differ. 22 more types are there for the grammar and the examples: the fixed ones (`Match`, `Data`, the two contexts) and `Parent`, `Child`, `Ancestor`, `Descendant`, `App`, `Browser`, `Page`, `Clock`, `Download`, `Request`, `Profile`, `Step`, `Record`, `Header`, `Footer`, `Address`, `Price`, `Status`.
- **B51. `Sort Button` is kept as the type, and dropped as another name of `Sort Control`.** Reason: one spelling is one word; the proof found it (question 13).
- **B52. `Parent`, `Child`, `Ancestor` and `Descendant` are types:** `the Parent of the Cell`, `a Row with a Child that is a Cell`. Reason: your idea in the plan talk (not held); as types they need no rule of their own.

**The older reader's forms**

- **B53. Each of the 50 forms the older reader still reads, with no entry in the inventory, is sorted by the rules or left out.** 31 read in some form, 18 are left out, one is not a written word. None was decided by you; every row and its reason is on the generated page and checked by a test. The ones that read: `middle-click`, `shift-click`, `control-click` (variants of `click`); `run test`, `run flow` (variants of `run`, held 2026-12-11 15:20); `next`, `previous`, `new`, `other` in front of a type (positions, like `last`); `the title`, `the url` (value types); `log in` with no place; `go offline`, `go online`, `audit the page`, `block requests to`, `forget`, `pause the Clock at`, `resume the Clock`, `fail the test`; `open the "Notepad" App`; `wait for the Download`.
- **B54. Where the older reader has two spellings for one step, one goes:** `click … holding "Shift"` (the prefix stays), `onto` and `over` (`to` stays), `let the clock run` (`resume the Clock` stays), `says` (`contains` stays), lowercase `group` and `parent` (the types `Group` and `Parent` stay), `and then` (`then` stays).
- **B55. `end the test here` is refused.** Reason: a verb `end` would begin both a claim (`ends with`) and a step after `and`; the proof reports it, and it is a test. `fail the test` reads, with a reason after `with` (question 6).
- **B56. `accept the next Dialog with "Ava"` reads, but as "the Dialog that has Ava"**, not as the answer to give. Reason: `with` is a filter word everywhere. This is the one line that reads with another meaning than in the older reader (question 7).

**Steps and lines**

- **B57. Any action step may end with a name:** `click the Row as "r"`. And `save` is a verb like any other: `save the "Total" Text as "t"` is that verb with that name, and `save the "Total" Text` is named after what it found. Reason: held 2026-12-11 09:36 (`as` names anything, with or without `save`) and 2026-12-13 02:05. The template that only `save` filled is gone: no action template belongs to one verb.
- **B58. `then` stands between two steps, with or without a comma.** `and then` is refused. Reason: batch 31; a joiner and a mark for one job would be two spellings.
- **B59. A step that ends with a colon opens the lines under it:** `wait for the Dialog as "d":`. Reason: the record's rule that a step's end closes its scopes unless it ends with a colon.
- **B60. An opener or a condition may stand after a step, for the rest of the sentence:** `click the Row, in the Table, click the Cell`. Reason: batch 31 ("no starter-only words"), and the 20:57 example `in the Table, verify the "Total" Text exists, in the Row:`. The first version refused it.
- **B61. A mode word with a colon holds for the lines under it:** `verify:`, `try as "login":`. Reason: batch 31. The first version refused it.
- **B62. `or` joins filters and that-clauses as `and` does:** `the Row in the Table or above the Footer`. All that describes one thing is one list with one joiner; `… and with a Link or in the Table` is refused. Reason: batch 31 allows `or` between filters, and the 20:00 rule gives a joiner one meaning everywhere. The first version had `and` only.
- **B63. States and claims can be grouped, like items.** Reason: B15. No groups for filters and steps (part 1, item 5).

**Values, time and `run`**

- **B64. A value noun takes its name in front:** `has an "is required" error`. Reason: held 01:17.
- **B65. A count may have a margin:** `exactly 3 Rows within 1`. Reason: the inventory has `within N` after a compared value; a count is one.
- **B66. A time window is a noun (`the last 5 seconds`), and a claim that takes no object may end with one filter:** `was displayed in the last 5 seconds`, `exists in the Table`. Reason: the record has the first sentence. The filter narrows the claim. After a claim with an object, a filter describes that object, as everywhere (question 10).
- **B67. `run "Checkout" using the "admin" Profile` and `run "Checkout" passing the current context`.** The second is a phrase that belongs to the verb, written whole (locked 2026-12-12 23:48). The first makes the profile a thing with a name (question 5).
- **B68. `within 5 seconds` as a time limit is dropped.** Reason: it was my own guess in the first report; the record has `within` as the margin only.

**A project's own definitions**

- **B69. A project writes its kinds, templates and words in a JSON file, in the same shape as the shipped ones**, with lines of its own that must read and lines that must stay refused. The whole set goes through the same proof; a set that does not pass never loads. Reason: your 13:02 point that a project defines templates the way PlayBlocks does.
  - It may add anything. It may take a shipped word out, and replace one by taking it out and giving it again. Nothing is replaced unless it is named, so a project never loses `contains` by defining a state called `contains`.
  - It may not take out or replace a word marked fixed (`is`, `does`, `it`, `anything`, `return`, `fail the test`, and seven types), nor give a kind or template under a name that is taken (question 11).
  - Shipped example lines whose outcome the project changed are listed for it, not failed.
  - Its passing proof is kept beside its file (`grammar.keep`), under a hash of the whole set and its lines.
- **B70. A claim verb is written in its form that ends in `s`** (`outweighs`); the other forms are made from it. A key without it is reported with the fix.

**Reading on from one line**

- **B71. What each step stands under is worked out from the reading**, by your rule of 20:57: a comma opener reaches its sentence, a colon opener the line and the lines under it; a period ends a sentence's comma openers and its conditions; `else` turns the nearest `if` that has none. An opener remembers the openers it was itself opened under. An `else` at the start of a line says it needs the `if` of the line before.
- **B72. A refused line comes with up to three near lines that read.** Each is the line with one small change, checked by reading it: `ensure the Row is checked and the Cell is visible` gets `ensure the Row is checked, and the Cell is visible`. A hint puts in only words with no meaning of their own, never a relation, a name, `not` or `as`. The reader never applies a hint.

**Records**

- **B73. The word inventory and the backbone are checked against each other by a test**: every category has its place, every form is carried (64 of them by a line that reads), written another way (`User Alice`) or left out with its reason (`about`), and every dropped word stays dropped. Not merged (part 1, item 8).
- **B74. A structure word may be carried by a vocabulary kind only when it is marked fixed.** Reason: the two contexts are types by where they stand, and fixed like the rest of the structure.
- **B75. The voice holds of today are written into `docs/design.md` as held**, from my notes of the talk, with your words and times (11:33, 11:35, 12:37, and the principles of 13:11 and 13:17). The four out-of-date documents got a note at the top saying where the current state is. Reason: both were on the first report's not-finished list, and neither changes a decision.
- **B76. I read the record's own example sentences with the backbone** (the grammar decisions in `docs/design.md` from batch 31 to today). That is how B25, B57, B60, B61 and B62 were found. What is still refused there is a fragment (`wait for`), a wording the record itself dropped (`click on`, `wait until`), or a line the record refuses (`click at least 3 Buttons`).

### The earlier review, tested against the backbone

Unchanged from the first report. Most of the review's calls stand, or are about what a word means and not where it stands. Six come out differently or get settled:

| Review call | Under the backbone |
|---|---|
| J3: action, outcome, data and flow verbs are four categories | One kind, `verb`: they stand in the same places and have the same forms. The four names are kept as the label `group`. |
| J5: `overlaps` is a relation | A claim verb by form (it needs no `is`), with the label `place`. |
| J6: `contains` and `with` are similar words in two categories | Both are claim verbs now, so the pair is in one kind. |
| J7: two kinds of word stand in the count position (`exactly`, `at least`) | One kind, `order`: `exactly` has only the count form, the others a claim form too. |
| J16: `first` and `1st` are two forms of one position | Both read. `1st` is a place by number like `2nd`; `first` is a word. They are not tied together in the grammar. |
| J17: `within N` is the one adverb after the value | It is part of the value it follows (`5 within 1`), not an adverb. |

### The first report's 12 questions, as answered

| First report | My call | Now |
|---|---|---|
| 1. Actor names in quotes | Yes: `User "Alice"` | question 1 (it changes a lock) |
| 2. A part's name in front | Yes: `the Link "href" attribute` | question 2 |
| 3. `that is` for an ordering after a noun | Yes | question 3 |
| 4. A joiner between every two items | Yes | question 4 |
| 5. May `return` stand alone | No. It names what it returns, a value or a thing | closed (B25) |
| 6. `the` after `is` | Yes: `is the Row #2` | closed (B18) |
| 7. A how-many word when a state is in front | Yes: `the checked Rows` | closed (B19) |
| 8. Inside `that`: one claim, one object | Yes; a group of states may stand there | closed (B16) |
| 9. Check singular and plural | No, by 15:38; the reading keeps the number, by 23:38 | closed (B48) |
| 10. `or` between verbs and between steps | Both read; the first that works, by 20:00 | question 12 (your note: "look deeper") |
| 11. Words sorted by form, meaning as a label | Yes; it fits your 11:35 hold | closed (B31) |
| 12. Five forms with no sentence | `using` and `passing the current context` read; a count takes a margin; the time limit is dropped; `about` is open | questions 5 and 8 |

## 3. Questions only you can answer, one at a time

The first five change a sentence that is locked. For each: the wording, why, and my view.

**1. Actor names in quotes?**
`User "Alice" clicks the "Save" Button`, where the lock has `User Alice clicks …`.
Why: a bare capitalised word is read as a type, and the grammar has never seen "Alice".
My view: quotes, like every other name.

**2. A part's name in front?**
`the Link "href" attribute`, where today it is `the Link attribute "href"`.
Why: every other name stands in front (`the "Save" Button`).
My view: in front.

**3. `that is` for an ordering after a noun?**
`the Cell with a number that is greater than 5`, where the lock has `the Cell number greater than 5`.
Why: `at least 3 Rows` counts things, so `… and at least …` after a noun could be a second filter or a second thing.
My view: `that is`, for all four ordering words.

**4. A joiner between every two items?**
`select "Red" and "Blue" and "Green" from …`, where batch 29 has `"Red" "Blue" and "Green"`.
Why: in `enter 5 3 times`, 3 would be an item or the count.
My view: a joiner between each.

**5. `Profile` with a capital?**
`run "Checkout" using the "admin" Profile`, where the lock has `run "Checkout" using "admin" profile`.
Why: then the profile is a thing with a name, like every other thing. Lowercase, `profile` would be a word that only `run` knows.
My view: the capital.

The rest are open, with no clear answer in the record.

**6. Which word ends a test early without failing it?**
The older reader has `end the test here`. `end` cannot be a verb: after `and`, `ends` would start a claim (`ends with`) or a step.
My view: another verb, for example `stop the test`. Your choice of word.

**7. Which word gives the answer to a dialog that is not there yet?**
The older reader has `accept the next Dialog with "Ava"`. Here `with "Ava"` means "the Dialog that has Ava".
My view: the answer first, as with `enter`: `answer "Ava" to the next Dialog`. Your choice of word.

**8. What does `about` mean?**
`ensure about 3 Rows exist`. It is open in the inventory, and it is the only word of the inventory with no template.
My view: drop it. `exactly 3 Rows within 1` says it with a number.

**9. May `the only` stand in a check?**
`ensure the only Row is checked` reads today: there is one Row, and it is checked.
My view: yes, one rule for actions and checks.

**10. After a claim with no object: any filter, or only a time?**
`ensure the Toast was displayed in the last 5 seconds` is in the record. By the same rule `ensure the Row is checked in the Table` reads too.
My view: any filter. A rule for time alone would be an exception.

**11. What may a project change?**
Today a project may replace any shipped word that is not marked fixed, `contains` included, if it names it. Fixed are `is`, `does`, `it`, `anything`, `return`, `fail the test` and seven types.
My view: keep it open, as you said for templates at 13:02. Tell me if more words should be fixed.

**12. `or` between verbs and between steps?**
`click or hover over the "Menu" Button` and `click the "A" Button or click the "B" Button` both read, as "the first that works". You held the first on 2026-12-12 with "we need to look deeper into it".
Do you want both?

**13. `Sort Button` in the catalog?**
It is a type of its own and also another name of `Sort Control`.
My view: take the other name off `Sort Control`. It is a change to the running catalog, so it waits for you.

**14. Groups for filters and for steps?**
`click the Row (with a Cell or with a Link) and in the Table` does not read. That-clauses and the one-joiner rule cover what the record shows.
My view: leave them out until a real sentence needs one.

**15. When does the backbone go into the project?**
Everything above is standalone. Integration is phase work of the core redesign, and it waits for your word.
