# Investigation 9: Quantifiers: `every` in place of `all`

Status: findings written 2026-12-11 17:15 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md held entries of 2026-12-11 15:46, 15:56 and 16:14; docs/research/grammar-model.md; sandbox/grammar/checks/locked.mjs.

## The question

(Dan, voice, 2026-12-11 15:56, held and put into the elegance checks). The hold: `every` replaces `all` everywhere: claims, filters, actions and the plural quantifier drop-down (every, some/any, no, counts). One rule for the empty set: `every` assumes at least one and fails on none; `any` is the forgiving one and does nothing on none; `no` passes on none. The scope comes from where the word sits: `click every Button` applies that one phrase to each, `for every Button:` carries the whole nested block for each. `for every`, `for any`, `for no` are single loop tokens (under the hood: `for` plus a quantifier). Position patterns fill the quantifier slot: `every 2nd Row`, `every 3rd`, `every 2nd from last` (`ensure every 2nd Row is checked`, `for every 2nd Row:`), counting restarting within the set given. A count straight after `for` is left out (unclear which members to run on); counts inside the query stay (`for every Row with at least 3 Cells`). Since 16:14 `for every` warns on none instead of failing: check whether `every` in a claim on an empty set should fail, pass or warn, so the word stays consistent. To check: every place `all` appears today (grammar model, sandbox, locked sentences, lexicon) and that each reads well with `every`; the singular verb after `every` (`every Row is checked`); `some` against `any` in claims; that nothing else depended on the old split.

## Output

A list of every place `all` appears and its `every` form; the empty-set rule for `every` in claims; anything that breaks. Write it under "Findings" below, with the date and the chat name.

## Findings

Written 2026-12-11 17:15 (chat `investigations-1211`). Investigation only: nothing here is held or locked. The sandbox page was opened read-only and its 680 examples were read through its own text writer; nothing was saved or changed.

### Short answer

- **`every` reads well where `all` is printed today, with one exception.** The sandbox's examples print `all` in 15 different sentences: 13 take `every` directly, one is the group's joiner (already replaced at 10:54), and one has no good form (section 4, point 3). The page already has the singular forms it needs (it uses them for `no`).
- **The empty-set rule for `every` in a claim: it is false.** So `ensure` fails, `verify` records a failure, and `if` takes the else. It should not pass and should not only warn (section 3).
- **Six things break or need a rule** (section 4). The two that matter most: a plural that means "the set as a whole" must not turn into `every`, and `every` inside a filter needs a test after it or it means nothing.
- **The application already says `every`.** `src/lexicon` was built from batch 25 (`every`, `any`, `no`), never moved to `all`, and already rewrites a typed `all` to `every` with a hint. The hold brings the sandbox back in line with it.

### 1. Where `all` is printed today, and the `every` form

From the page as it is on main, plus two sentences from the locked list. For the 11 sentences built with the quantifier piece, the right column was made by the page itself (the same blocks with the singular noun, so the verb forms are the page's own); the others follow the same forms.

| Printed today | With `every` | Note |
| --- | --- | --- |
| `ensure all Rows are checked` | `ensure every Row is checked` | also what a plain plural subject is rewritten to (grammar model, normal forms) |
| `ensure all Checkboxes are checked` | `ensure every Checkbox is checked` | |
| `ensure all Rows are disabled` | `ensure every Row is disabled` | |
| `ensure all Rows are red` | `ensure every Row is red` | |
| `if all Rows are selected then:` | `if every Row is selected then:` | |
| `repeat until all Spinners are hidden:` | `repeat until every Spinner is hidden:` | |
| `if the Dialog is visible, and all Rows are checked then:` (locked list) | `… and every Row is checked then:` | |
| `verify all Cells are not red` | `verify every Cell is not red` | batch 25's own wording for the strict form |
| `click all Links` | `click every Link` | |
| `click all Links in the Table` | `click every Link in the Table` | |
| `drag all Cards to the "Archive" Panel` (locked list) | `drag every Card to the "Archive" Panel` | batch 28's original wording |
| `drag the "Report" Card to all Panels` | `drag the "Report" Card to every Panel` | |
| `ensure all Rows are disabled, click them` | `ensure every Row is disabled, click them` | the page wrote `click it` here: section 4, point 1 |
| `click the 2nd Cell in all Rows` | `click the 2nd Cell in every Row` | each Row's 2nd Cell, as batch 26 locked it |
| `click the Row with all checked Cells` | (no good form) | section 4, point 3 |
| `a query: all Rows` | `every Row` | |
| `contains all of "terms" "privacy"` | `contains "terms" and "privacy"` | the group's joiner; already replaced by the 10:54 hold |

**Every other place the word stands:**

| Where | What is there | Change |
| --- | --- | --- |
| `sandbox/grammar/index.html` | the quantifier piece's drop-down (two lists: some, all, no); the note "all: each one passes …"; the rewrite of a plural subject into the `all` piece; 11 example builders; `all of` on the group (2); the toolbox label | the word and its singular forms; `all of` goes with the 10:54 hold |
| `sandbox/grammar/checks/locked.mjs` | 5 expected sentences with `all` | the sentences above |
| `docs/research/grammar-model.md` | 7 lines: the determiner row (some / all / no), three slot rows, the normal form, decision 8, the last limit | wording |
| `docs/research/grammar-changes-log.md` | a handful of lines | wording; the 15:56 line is already there |
| `docs/research/lexicon.md`, section 8; `docs/design.md`, batches 29 to 31 | the locked text of those batches | history: left as written, with the hold named as what replaces it |
| `docs/research/quantifiers-worked-examples.md` | written with `every` / `any` / `no`; its header says it is out of date since batch 29 | **becomes current again**, except that a check now says `some` where it has `any` |
| `docs/handover.md` (2), `docs/open-items.md` (3), `sandbox/grammar/README.md` (1) | passing mentions | wording |
| the application (`src/lexicon`) | `every`, `any`, `no`; a typed `all` becomes `every` with a hint (`query.ts`) | nothing for this word |

### 2. The singular verb, and `some` against `any`

- **`every` takes the singular** (`every Row is checked`, `every Row contains "A"`, `every Row does not contain "A"`), exactly as `no` does in the page today (`ensure no Row is checked`). `some` takes the plural (`ensure some Rows are checked`). The forms exist; nothing new is needed.
- **`some` and `any` are not the same word, and each belongs to one kind of position.**
  - `some` is a test: at least one passes. It fits a claim and a filter (`ensure some Row is checked`, `if some Row is checked`, as the 10:49 hold already writes it).
  - `any` is a choice of what to act on: whichever exist, and none is fine. It fits an action and a loop (`click any unchecked Checkbox`, `for any Row:`).
  - In a claim, `any` reads two ways in English ("at least one" in `if any Row is checked`; "whichever you take" in `ensure any Row is checked`). In an action, `some` is vague (`click some Links`: which?), which is why batch 29 kept it out of actions.
  - **Rule:** the one slot shows `some` where it tests and `any` where it acts. Neither is offered in the other's place; a typed `any` in a claim is rewritten to `some` with a hint. "Every one that exists, and none is fine" as a claim is already `ensure no Row is unchecked`.

### 3. The empty set

**In a claim, `every` on nothing is false.**
- It is what was locked (batches 21 and 25: `every` assumes there is at least one) and built: one setting, `emptyEvery`, with fail as its default, used for checks, filters, actions and loops alike (`src/lexicon/evaluate.ts`).
- "Pass" is the trap the rule was made against: `ensure every Row is checked` would pass on a table that never loaded.
- "Warn" does not fit a claim. A claim has to answer true or false (batch 22: "a question needs an answer"), and `if every Row is checked` needs one to choose a branch.
- The forgiving claim already has its own words: `ensure no Row is unchecked` passes on nothing.

**What is not consistent today is the action against the loop.** The 15:56 hold says `click every Button` fails on none. The 16:14 hold says `for every Button:` warns on none. The 15:56 hold also says these are the same thing in two scopes ("the scope comes from where the word sits"). They have to agree. Two ways:

| | A claim | An action | A loop |
| --- | --- | --- | --- |
| **A. One default everywhere** | false | fails | fails |
| **B. A question against a job** | false | warns and moves on | warns and moves on |

- **A** keeps the built setting and its one default. The gentler loop is `for any`; a warning instead of a stop is asked for with `verify` in front (the 09:44 family) or with the setting. It takes back the "warns" of 16:14.
- **B** keeps 16:14 and changes 15:56 for actions. The three loop words then run from silent (`any`) through a warning (`every`) to a failure (`the only`). The setting gets two defaults, one for claims and one for the rest.
- Either is consistent. Recommended: **A**, because it is one rule with no split by position, and what a failure does is the job of the word in front (`ensure`, `verify`, `try`), not of the quantity word.

### 4. What breaks, or needs a rule

1. **`it` and `them` after `every`.** The page picks `it` or `them` from the noun before it. With `ensure every Row is disabled, click …` the noun is singular, so the page wrote `click it`, though the check named many Rows and batch 31 says the back reference is "what passed". The choice has to follow how many things the quantity word names, not the form of the noun: after `every Row`, `them`. Inside `for every Row:`, `it` stays right, since the loop hands down one Row at a time.
2. **A plural that means the whole set must stay a plural.** Of the plurals in the 663 example lines, 22 follow a quantity word, and about 50 do not and should not: 34 inside `the count of …` and its kind (`the count of the Rows`), 10 after a count (`at least 2 Cells`), 3 before the word `count` (`the Rows count`), 3 inside a range (`the 1st to 3rd Rows`), and a few saved or acted on as one set (`save the Data Cells ending with "tail" as "tailCells"`). `all Rows` could be read as the whole set; `every Row` cannot, it always means each one. So the 15:46 rule ("every plural gets its quantifier written") has to say which plurals: the ones that are judged or acted on member by member. Batch 26 depends on the difference: `the 2nd Cell in every Row` is one Cell from each Row, `the 2nd Cell in the Rows` is one Cell in all.
3. **`every` inside a filter needs a test after it.** `the Row with all checked Cells` cannot become `the Row with every checked Cell`: with the state in front there is nothing left to test, so it only says the Row has a checked Cell. Of all the quantity words, only `every` compares against the total, so only `every` needs a test. Batch 23 wrote it `Row with every Cell checked`; the page today prints a state after the noun as `that are checked`, a filter, so the form cannot be built. The 15:46 hold's example uses another form, `a Table whose all Rows are checked`, and batch 19 turned `whose` down. One of the two forms has to be chosen:
   - `a Table with every Row checked`: short and already locked once; but with a relation the test and the filter look alike (`with every Row containing "A"`).
   - `a Table whose every Row is checked`: the claim form (`is checked`, `contains`) marks the test every time; it brings `whose` back for this one job.
4. **A count never follows `every`.** `ensure all 3 Rows are checked` builds today. `every 3 Rows` reads as "every third Row", two letters from the real `every 3rd Row`. The meaning "there are exactly 3 and each passes" is `the only 3 Rows` (16:14), so nothing is lost.
5. **`every 2nd Row` outside a loop.** The hold wants `ensure every 2nd Row is checked`; today the page refuses a position inside the quantifier piece. A build item, not a conflict. If position and quantity stay two kinds (item 1), the other quantity words take a stepping position by the same rule (`no 2nd Row is checked`: none of the 2nd, 4th, 6th …). It is legal and reads poorly, so it need not be offered in the menus until someone wants it.
6. **The 16:05 and 15:46 examples use words the grammar does not have** (`exists`, `whose`). Noted in items 1 and above; the sentences need rewording whichever way those are settled.

Nothing else depended on the old split. `for every` already used the word, the slot rule "no quantity word at the start of a loop's set" stays as it is, and the group's joiner had its own change at 10:54.

### 5. The quantity words after the hold, in one table

This is item 1's quantity table with the positions filled in. Cells marked "decide" are section 3 above and item 1's decisions 2 and 3.

| Word | In a claim or filter (a test) | In an action | In a loop |
| --- | --- | --- | --- |
| `every` | each passes and there is at least one; nothing found: false | each one; nothing found: decide (A or B) | the same as the action |
| `some` | at least one passes; nothing found: false | not offered | not offered |
| `any` | not offered | each one that exists; nothing found: nothing happens | the same |
| `no` | none passes; nothing found: true | acts on nothing | runs nothing |
| a count (`3`, `at least 3` …) | that many | a bare count takes the first that many (batch 31); the rest: decide | not after `for` (15:56) |
| `the only`, `the only 3` | exactly that many, and each passes | exactly that many, then each; otherwise it fails | the same |

### 6. For Dan to decide

1. **`every` on nothing, in an action and in a loop: A (fails in both) or B (warns in both)?** In a claim it is false either way. Recommended: A.
2. **`every` inside a filter** (section 4, point 3): `with every Row checked`, or `whose every Row is checked`.
3. **Which plurals get a quantity word written** (point 2): the judged and acted-on ones only; a set as a whole stays `the Rows`. Recommended.
4. **`some` where it tests, `any` where it acts,** never both in one place. Recommended.
5. **`them` after `every`** (point 1). Recommended.
6. **No count after `every`;** `the only 3` for "exactly 3, and each passes" (point 4). Recommended.

### Dan's answers (2026-12-11, walk-through)

- **Decision 1 (`every` on nothing, in an action and a loop): A.** A hard failure in both, which a project can turn down to a warning or to silent; `any` on nothing is silent (voice, about 17:42). Dan first said "warn in both" and then chose the hard failure as the start.
- The other points are still to go through; the sandbox builds decisions 3 to 6 as recommended, for review. Recorded as held in `docs/design.md`.
