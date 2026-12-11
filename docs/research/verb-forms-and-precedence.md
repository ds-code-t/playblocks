# Verb forms, order of operations and parentheses

Written 2026-12-11 05:20 (chat `review-1209`). Dan, 04:40: "Investigate whether using different verb tenses could reduce ambiguity in order of operations and nesting and reduce the amount of parenthesis necessary … for example `2nd Row containing "A"` versus `2nd Row that contains "A"`."

**Status: held by Claude at Dan's request, not locked.** The part that worked is built in the sandbox.

## Short answer

Yes for nesting, no for order of operations.

- **Order of operations** (does the filter come before or after the pick?) is better carried by *where the word sits*, which the grammar already does. Using the verb form for it would make a sentence mean the opposite of how it reads.
- **Nesting** (which thing does a filter belong to?) is where a second verb form pays. It removes every parenthesis in phrases two things deep and nearly half of those three deep. This is built.

## 1. The example itself: `2nd Row containing "A"` against `2nd Row that contains "A"`

The two readings in play:

- **Filter first:** the 2nd of the Rows that contain A.
- **Pick first:** the 2nd Row, kept only if it contains A.

The idea would give one form to each. It fails on three counts:

1. **English reads both forms the same way.** "The second row that contains A" means the second of the rows containing A. The lexicon already says so (held 16:30, batch 18): "`the 2nd Link that contains "A"` is the second of the Links containing A, as English reads it." Giving `that contains` the pick-first meaning would make a step click the wrong thing while reading correctly, which is the worst kind of error for a test.
2. **It contradicts batch 26:** "`3 Cells that are checked` … means the same as the state in front."
3. **It is not needed.** The grammar already has a form whose plain reading is pick-first: `Row #2 containing "A"` (batch 19).

**What carries order instead: placement.** Stated as one rule (now in `docs/research/grammar-model.md`, section 3): pieces after the type apply in reading order; a determiner in front is applied last; the claim last of all.

| Want | Write | Parentheses |
| --- | --- | --- |
| filter, then pick | `the 2nd Row containing "A"` | none |
| pick, then filter | `the Row #2 containing "A"` | none |
| pick, then judge | `verify the 2nd Row contains "A"` | none |
| filter, then count | `the count of the Rows containing "A"` | none |
| count, then convert | `the Rows count text` | none |

**The verb form already does one job here, and it is the right one:** the plain verb (`contains`) is the claim, and the claim is always the last operation. So "tense" already fixes the outermost step of every check.

**What was missing, now built:** `#` only took a number, so a range or "from last" had no pick-first form and needed a group. `#` now takes both: `Row #2 from last`, `Rows #1 to #3`. With that, no order between a determiner and a filter needs parentheses.

## 2. Nesting: where a second form does help

The real source of parentheses was this:

- `the Row with a Cell containing "A" and containing "B"`

Does B belong to the Cell or to the Row? Until today the sandbox read it as the Row and wrote the other meaning with parentheses: `the Row with (a Cell containing "A" and containing "B")`.

English solves this with **parallel forms**: a conjunct joins the earlier phrase that has the same form. Batch 19 already says "`and` … joining like with like". Made exact:

- On the head of a phrase a relation is a participle: `containing`. `and containing` returns to the head.
- A nested thing with two or more filters writes them as that-clauses: `that contains … and that contains …`. `and that` joins the nearest that-clause.

| Meaning | Before | Now |
| --- | --- | --- |
| B on the Row | `the Row with a Cell containing "A" and containing "B"` | unchanged |
| B on the Cell | `the Row with (a Cell containing "A" and containing "B")` | `the Row with a Cell that contains "A" and that contains "B"` |

Why this is safe where section 1 was not: the that-clause reads the same as the participle (both filter), so no sentence changes meaning. The form only says where the `and` belongs, which is what an English reader already takes from it.

**It adds no word.** `that contains` is `that` plus the claim form, written by the blocks by position, exactly like `that is checked` (batch 24). A typed `that contains` on a thing with one filter is still read as `containing` (batch 20).

## 3. Measured

Every tree of nested filters was printed and compared (`sandbox/grammar/checks/nest.mjs`): things up to 3 deep, up to 2 filters on each.

| | Trees | Needed parentheses before | Need them now |
| --- | --- | --- | --- |
| two things deep | 20 | 8 | **0** |
| up to three deep | 506 | 476 | 266 |

- No two trees print the same text: 1,012 texts checked (as an action and as a claim), plus 180 with states mixed in.
- In the sandbox's own 680 examples, one sentence still prints nesting parentheses, and it was written to show the third level.

## 4. Weighed and not taken

- **`that` on every head filter** (`the Row that contains "A"` everywhere). It also works, but it lengthens the commonest phrases, makes prepositions clumsy (`the Link that is in the Row`), and changes the text of most locked examples. Batch 19 dropped `that` for good reasons.
- **A third form, `which`**, for a third level (`… a Link which starts with "x" and which ends with "y"`). It would remove most of the remaining 266. Not taken: a `that` / `which` difference is too fine to rely on, three-deep double filters are rare, and a `where` block names such a branch more clearly (batch 17).
- **Passive or inverse forms** (`a Cell contained in a Row`). The inverse pairs already exist as words (`with` / `of`, `containing` / `in`), so nothing new is gained.
- **Changing the default so a bare `and` stays on the nearest thing.** Batch 19 says "`and` climbs back up"; kept.

## 5. What is left for Dan

1. Lock or change the that-clause rule (section 2). It touches batch 19's line "`that` carries no meaning": still true of the word alone, but `that` + verb is now a form the blocks write in one more place.
2. Lock or change `#` with `from last` and ranges (section 1).
3. Whether a third level should use `which`, a `where` block, or parentheses as now.
