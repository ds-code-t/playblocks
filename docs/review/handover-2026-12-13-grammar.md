# Handover: the grammar after the call of 2026-12-12 and 2026-12-13

Written 2026-12-13 03:40 by chat `hold-1212b`, at Dan's request (voice, 03:36): "start a brand new chat … a heavy review of just the core grammar and syntax of the language, and lexicon, and the categorization of each of the words … lock everything … make sure that another chat can take over so there's no loose ends." Read this first; where the documents it points to say more, they win.

**Done since (2026-12-13 04:15, chat `grammar-review-1213`): the review of section 2 is written, `docs/review/grammar-review-2026-12-13.md`.** Dan's request at 03:42 went further than section 2's "report, change nothing": "make judgment calls and fix what needs fixing". So the record and the inventory were changed: fixes F1 to F14 and calls J1 to J22, listed in `docs/design.md` ("The grammar review of 2026-12-13"). None is held or locked. Of section 3 below: item 2 is closed by call J11; item 9 is closed except the default adverb's name and `numerically` (question 15) and the older verbs (call J19); items 1, 3, 5 and 6 have a proposal each; items 4, 7, 8 and 10 are carried as questions. Start from the report's part 4.

## 1. Where things stand

- **Everything Dan held in the call is locked.** Four locks, all not built:
  - 2026-12-12 21:30: the call on the audit, 12:21 to 21:24.
  - 2026-12-12 23:48: the night's holds, 02:03 to 03:25 (already built by the night build; `as written` is replaced by the adverb `precisely`).
  - 2026-12-13 02:31: the holds of 23:00 to 02:30.
  - 2026-12-13 03:36: the holds of 03:15 to 03:35.
- **Where the decisions are:** `docs/design.md`, the entries from "The word inventory is kept in the program" down to "A run of single quotes is a fence", with the holds nested under "Kinds settled in the call". In time order, one line each: section 17 of `docs/research/grammar-changes-log.md`. A later entry that changes an earlier one says **Changes** or **Replaces** and names it.
- **Nothing is built.** The build waits for Dan's word, in the phases of the core redesign (`docs/design.md`, "The core redesign, planned in phases"): phase 0 a paper spec, phase 1 an audit that plans the core design (planned with Dan first), phase 2 the redesign. `docs/review/gaps.md` G196 to G198 hold the three locks of the call as one row each.
- **The word inventory** (built 2026-12-13 02:41, asked by Dan at 02:33): `src/inventory/words.ts` lists every reserved word with a meaning, in one category each, with its forms by position, similar words, opposite, status and source; `npx playblocks grammar.inventory --word <w>` looks a word up; `npx playblocks grammar.check` flags what breaks the pattern; the page is `docs/review/word-inventory.md` (`npm run inventory`; a test fails when it is stale). **A grammar decision changes `words.ts` in the same commit.** Its first review, with the findings gone through with Dan: `docs/review/inventory-review-2026-12-13.md`.

## 2. The task Dan asked for next

A heavy review of the core grammar, syntax and lexicon, and of the categorization of every word, as a document. Separate from the phases. What it should do, from Dan's words in the call:

- Check every lock against the others, against the guiding principles (`AGENTS.md`, principles 1 to 24; 22 "everything is a definition", 23 "stops early", 24 "no second logic space"), and against the code (`src/steps/grammar.ts`, `src/lexicon/`) and the sandbox (`sandbox/grammar/`).
- Find contradictions between locks (two entries that cannot both hold), gaps (a case no rule covers), leftover words (in the code, not in the decisions), duplicates (two words in one position, by the 2026-12-12 16:22 test: "a form is the same key in a different position, chosen by what follows; a duplicate is a second word in the same position"), and exceptions (a rule bent for one case). Dan's standard: "strict and mathematical … it follows the exact pattern … in order to one day extend it … just plugging in a new special word in an existing category type".
- Separate the grammar words from the vocabulary (Dan, 03:37: "157 words seems way too much … are most of them value types?"). Of the 156 entries, about 65 are grammar words (how-many words, positions, comparisons, relations, conditions, failure modes, adverbs, references, joiners, negation, naming, marks, delimiters, members) and about 91 are vocabulary that a project can override like any definition (39 verbs, 21 states, 21 value types, element types, contexts, value words). The review should say which is which, since only the first set is the fixed structure.
- Re-check the categorization in `src/inventory/words.ts`: each word in one category, by its job; a position (filter, claim, opener, after `if`) is a form, not a category (2026-12-13 03:25).
- Report, change nothing. Items for Dan go one at a time, in plain words, each with a short example (see section 4).

## 3. What is still open (not locked, not decided)

Bring these to Dan one at a time; none is urgent.

1. **`times` and `repeat`**: `click the "Add" Button 3 times`, `repeat 3 times:`. With `until` an opener that loops (02:26) and a loop coming only from a how-many word (03:35), is `repeat` still needed?
2. **The comma and the colon after `if` and `as`** (and `for`, now a relation): do they reach as far as after `in` (2026-12-12 20:57)? Follows from the 12:30 rule but was never said.
3. **`every` inside a relation** (parked 2026-12-12 15:17): how to say "a Row where every Cell is checked".
4. **`or` between verbs** (`click or hover over the Button`; held at 20:00 with Dan's note that it needs a deeper look; left out of the locks).
5. **A reference that fills in empty inside single quotes** can turn into another value (`'{{x}}.1'` reading as `'.1'`). The `.1g` naming fixes it for groups; a general rule is open. Dan turned down two exception-style fixes (filling a reference and its member as one piece; a digit before a decimal point).
6. **How a step's running time and pass count are named** in a claim (`until … or the step's duration is greater than 30 seconds`); assumed to exist (Dan, 02:30). For the review to propose.
7. **The ZIP code list** (audit decision 3): a licence choice (GeoNames CC BY 4.0), not grammar.
8. **To revisit after the next build** (Dan, 02:20): whether a query in front of `Data` should always say `query`.
9. **Small findings of the inventory review** not yet gone through: the name of the default adverb (the code says `normal`); the word `to` among the positions; the value type `loose-address`; the older verbs built on dropped `check` (`check the clip`, `check the frozen page`) and on `set` / `save` / `clear the browser's …`; `not in` (is `in` with plain `not`, so by the opposites rule it would go); the adverb `numerically` (named only as an example); `return` filed as a verb though the record calls it structure.
10. **Word-identity candidates not gone through** (`docs/research/word-identities-2026-12-12.md`): candidate 6 (`times`, see 1) and 11 (`a` / `some` inside a relation; largely settled by 23:27, check what is left).

## 4. How Dan wants to work (from the call; also in the project memory)

- One item at a time. Short answers on a voice call. Ask one question and stop.
- Plain words with a concrete example (a full step sentence) for every question; Dan asks "give me an example" when there is none.
- Push back when something is off; don't be a yes-man. But check the record before pushing back: twice in this call Claude raised a "problem" the record had already settled (`is` as two words; `for` filtering nothing) and had to withdraw it. Use `grammar.inventory --word` and `docs/design.md` first.
- No exceptions or tweaks for one case; consistency first. A form that follows the rules is never refused for looking pointless (it may come from a template); the Workbench may show a notice when it is written as a literal (23:47).
- "Hold" records a decision as held; "lock" is Dan's approval. Record each hold in `docs/design.md`, the log and `src/inventory/words.ts`, with the time from `TZ=America/Phoenix date +%H:%M`, and push.
- Don't start building. Dan plans first ("don't get started yet").

## 5. Board

Chat `hold-1212b` released its claims and ended at the close of this handover. A new chat starts with `node scripts/board.mjs start <chat> "<purpose>"` and claims what it changes (the review would touch `docs/review/` and `src/inventory/words.ts`).
