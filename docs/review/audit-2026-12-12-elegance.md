# Elegance audit: the grammar, the lexicon and the code (2026-12-12)

Asked by Dan, 2026-12-12 11:08: "a careful elegance audit of grammar, lexicon, and code in general. Focus on compliance with the guiding principles and reducing complexity. Identify duplication and unnecessary exceptions to rules. Also focus on reviewing all the open judgment calls." Chat `audit-1212`, written 11:31. **Review only: nothing here is held, locked or built.** It follows the word review of 01:45 (`docs/research/grammar-review-2026-12-12.md`), which looked at the words; this one looks at how the rules are built, and at what the builds since then left behind.

## The short answer

1. **The grammar is built three times and the runner twice.** The older sentence reader, the lexicon and the sandbox each hold their own copy of the rules, and a step runs through one runner on a page and another in an app. Most of the duplication, most of the exceptions and most of what is wrong today come from this one fact. Principle 24 says "no second logic space"; today there are three.
2. **"Everything is a definition" is built four different ways**, and a project's own definition reaches some uses of a word and not others (tested: a project's change to `every` and to `number`, and a project's own comparison word, are each ignored somewhere).
3. **Ten things are simply wrong today**, each shown below with the sentence that shows it. The plainest: `is blank` never holds for a box on a page, `is red` never holds for anything, and `has the attribute "href"` is read as an attribute called "the".
4. **The night build's report says more is built than is.** Seven items locked at 01:45 or held after it are not built as written, and the report did not say so. That report is mine; the list is in section 7.
5. **Of the 100 judgment calls from the last three builds:** 60 to keep as built, 17 I would change, 9 need your decision, 10 are already closed by a later hold, 4 disappear when there is one reader. They are in part 2.

The one recommendation that matters most: **make the lexicon the only reader, and give it one more adapter so it runs in apps too.** The lexicon is already built the right way (see "What is in good shape"); the rest is older code standing beside it.

## How it was checked

- The word lists of each reader were loaded and compared by script (states, value types, comparison words, verbs).
- About 250 sentences were put through the core's reader, each written back to see what changes; about 45 of them were run on a real Chrome page; 8 on the app path with a saved snapshot.
- The sandbox's own 83 one-line "locked" example sentences were fed to the core's reader.
- Small tests were written for each claim about definitions (an override of `every`, of `number`, a project's comparison word).
- Every open judgment call of the night build (50), the core build of 2026-12-11 (35) and the sandbox (15) was read against the holds and locks in `docs/design.md`.
- File and function sizes were measured; `npm run lint` and the boundary check were run.

Nothing in the repository's code was changed. The scratch tests were deleted.

## What is in good shape (the model to keep)

- **The lexicon module** (`src/lexicon/`, 4,655 lines) depends on nothing but the error type. Its evaluator knows no pages: it asks a small adapter (find, state, relate, text), so the same rules run on a page, on data and on plain test trees. This is principle 21 done properly.
- **The how-many table** (`src/lexicon/quantity.ts`): one row per word, read by the reader, the writer, checks, actions and loops. "To add a how-many word: one row here."
- **The Workbench's new rows** (`lexrows.js`) use the lexicon module itself, "never a copy".
- **The module boundary check passes**, lint passes (with 136 warnings), and the Workbench never leaks into the Library.

Everything below is, in one way or another, older code that has not yet been brought to this shape.

---

## Part 1: findings

### 1. One grammar, two readers, and a list of 15 patterns that picks between them

**What.** A step is read by the older reader (`src/steps/grammar.ts`, 4,284 lines, with the description reader `src/describe/parse.ts`) or by the lexicon (`src/lexicon/query.ts`). Which one is decided by `LOCKED_ONLY`, a list of 15 text patterns (`#2`, `where the label`, a `/pattern/`, the word `count` …): a sentence that matches one goes to the lexicon; any other goes to the older reader first and to the lexicon only if that fails. Each reader has its own word lists, its own way of comparing text and its own code to run the result.

**How far apart they are.** Of the 29 check examples in the phrase table, the lexicon reads 3 today; it could read 17; 12 forms exist only in the older reader. Of 36 state words, 17 are known to both readers and the description reader; 19 are known to only one or two.

**What it does to the rules.** Adding an unrelated word to a sentence changes what the rest of it means, or whether it reads at all:

| The sentence | What happens | Why |
| --- | --- | --- |
| `ensure the "Save" Button is pressed` | reads and passes | the older reader knows `pressed` |
| `ensure Button #2 is pressed` | refused: `"is" with no state … after it` | `#2` sends it to the lexicon, which does not know `pressed` (nor `busy`, `current`, `filled`, `inert`, `interactive`, `invalid`, `optional`, `unpressed`, `unselected`, `valid`, `on`, `off`, `in error`) |
| `ensure the "T" Text contains 'abc'` | compares ignoring case | in the older reader single quotes mean "any case" |
| `ensure Text #1 contains 'abc'` | compares with case, as any value | in the lexicon single quotes wrap a slot |
| `ensure the "Note" Textbox is "café"` (the é typed as e plus an accent mark; the page has the single letter) | passes | the older reader takes it; its comparer joins the two forms of é |
| `ensure Textbox #1 is "café"` and `ensure the "Note" Textbox equals "café"`, on the same box | fail | the lexicon takes them; its clean-up does not join them. So `is` and `equals`, similar words with one default, answer differently because each lands in a different reader |
| `ensure {{n}} equals 5 within 1` | reads | the older reader has the margin |
| `ensure the "Price" Text equals 5 within 1` | refused | the lexicon has no margin |
| `wait until the "Loading" Text is gone` | reads | `gone` (dropped at 03:18) is still in the older `wait until` |
| `ensure the "Loading" Text is gone` | refused | |
| `ensure all Rows are checked`, `click all Buttons` | read, unchanged | `all` (replaced by `every`, held 2026-12-11 15:56) is still a word of the older reader |
| `ensure any Row is checked` | read as it is by the older reader; rewritten to `some` with a hint by the lexicon | |

Three more of the same kind:

- **Quote styles.** The lock of 2026-12-08 15:28 (batch 17) replaced the four quote styles (`'x'` any case, `` `x` `` exact, `~x~` letters only) with comparison words after the value (`ignoring case`). The older reader still reads all four. So there are now two ways to say "any case", and since this morning two ways to say "exactly as written": the backticks, and `as written` (my judgment call 48).
- **Text clean-up is defined twice** (`normalizeText` in `src/describe/match.ts`, `norm` in `src/lexicon/evaluate.ts`) and the two disagree on accented letters and on line breaks: the older one keeps the 2026-12-03 lock ("when the expected text has a line break, line breaks are real"), the lexicon's does not.
- **The attribute has four spellings, and one is misread.** The older reader has `has the href attribute "/help"` and `has no href attribute` (name before the word, value after). The lexicon has `where the attribute "href" contains "/help"` (name in quotes after the word). The 01:45 lock adds `the Link attribute "href"` as a value, which nothing reads. And `ensure the "Help" Link has the attribute "href"`, the natural mix of the two, is read by the older reader as "the attribute called `the` has the value href": on a link that has an href it fails with `the "Help" Link has no the attribute`.

**In the Workbench** the same split shows: a step read by the lexicon opens as the new rows, any other as the older rows with their own menus (`blocks.js`, 2,994 lines). Add `#2` to a description and the row editor changes.

**Where it came from.** Three judgment calls of the 2026-12-09 build, never reviewed: "a new module holds the grammar's core, separate from the older parser; the older parser keeps reading every sentence it read before" (grammar call 1), "states are asked through `ensure it is <state>`, so a state means the same in both grammars" (call 3), and "old sentence forms keep working where no lock removed them" (planning call 5). They were sensible that night. Principle 24 was locked the next day, and the 03:15 hold ("a dropped second spelling is simply gone") points the same way.

**What I would do.** Make the lexicon the only reader of element descriptions and checks, in this order, each step testable on its own:

1. Give the lexicon the 12 check forms only the older reader has: the markers (`has an error "…"`, `has a warning`, `has info "…"`), the attribute (one form), the tenses (`was`, `has become`, `has appeared`, `in the last 5 seconds`), the page checks (`the title is`, `there is no …`, `the Dialog says`), and the margin.
2. Give it the states it lacks, from one list (finding 4).
3. Send every check and every element target through it, and delete `LOCKED_ONLY`.
4. Remove the older check reader, the quote styles and the older text comparer; the description reader stays only until the snapshot engine has its adapter (finding 2).
5. The Workbench keeps one kind of row.

The verbs that take no element (`navigate to`, `log`, `run`, `save`, `call`, `switch`) are not part of this: they are step forms, and their table (`VERBS`) can stay, but see finding 6.

### 2. Two runners: the locked grammar does not run in apps or in the step tool

**What.** A saved test on a page runs through `src/steps/run.ts` (Playwright). A desktop app, the Workbench's `step` tool and an agent's `find` run through `src/steps/ondriver.ts` and the snapshot engine, which read descriptions with the older description reader only. Every verb and every check is written out twice (`runAction`, 1,063 lines; `runOnDriver`, 616 lines).

**Tested** on the app path with a saved snapshot:

| The sentence | On a page | In an app or the step tool |
| --- | --- | --- |
| `ensure the 1st Button is enabled` | runs | runs |
| `ensure Button #1 is enabled` | runs | fails: `"assert" needs an element` |
| `ensure the Button where the label is "Save" is enabled` | runs | fails: `"assert" needs an element` |
| `click Button #1` | runs | fails: `"it" has nothing to refer to` |
| `ensure the Buttons count is at least 1` | runs | runs (written by hand for this one form: night call 50) |

So nothing the lexicon reads runs in an app, and the messages are internal ones. Principle 17 says a phrase means the same in both places; principle 24 says a sentence that can be built must run.

This morning I added to it: the outcome verbs (`expand`, `minimize` …) now exist a second time, written for apps (night call 47), beside the page version (call 27).

**What I would do.** The lexicon's evaluator already takes adapters (page, data, test trees). Write one more, for a snapshot. Then every sentence the lexicon reads runs in an app, in the step tool and in an agent's `find` with no further code, and `lexCount` and the second copy of the outcome verbs go. Longer term the two runners should share one table of verbs, each verb with a small "how" per surface.

### 3. The sandbox is a third copy, and nothing checks it against the core

**What.** The sandbox (`sandbox/grammar/index.html`, 305 KB, with seven older versions kept beside it) has its own tables of the grammar. `quantity.ts` says its rows are "the same rows as QUANT in sandbox/grammar/index.html": kept the same by hand. The sandbox's "locked" check compares the sandbox with itself.

**Tested.** Of the sandbox's 83 one-line locked examples, the core reads 65 and refuses 18. Some are forms locked in batches 30 to 37 that only the sandbox has (`verify the Table has about 3 Rows`, `… has 3 Rows within 1`, `is immediately below`, `save {{c}} hex as "h"`, `equals exactly #ff0000`, `save … as query "x"`). `docs/review/gaps.md` says the same: G179 to G186 (batches 30 to 37) are "sandbox built; the application still to build". Others go the other way: the sandbox still prints forms the night build dropped from the core (`that contains`, `save {{pw}} as "secret" as mask`).

So the grammar that is locked lives in the sandbox, the core is at batch 28 plus the holds of the last two days, and the older reader is older still.

**What I would do.** Two cheap things first: a test that feeds the sandbox's example sentences to the core's reader, so the gap is a number that every build sees; and delete `v6.html` to `v11.html` (Git keeps them). Then, once there is one reader, the sandbox loads the lexicon module the way the Workbench's rows do, and stops having tables of its own. Batches 30 to 37 need a build of their own in the core; that is a decision for you (see "For Dan to decide").

### 4. "Everything is a definition" (principle 22) is built four ways, and overrides do not reach everywhere

A word's meaning can live in four places, each with its own rule for who wins:

| Where | What it holds | Who wins |
| --- | --- | --- |
| A type's slots (`src/describe/categories.ts`) | what a state means for a type, how a type's name is matched, what `of` means, its verbs | the variant, then the type, then the default element, each by source |
| The definition maps (`src/lexicon/definitions.ts`) | comparison words over values, comparison modifiers, `every` / `some` / `any` / `no`, `ensure` / `verify` | the variant, the type, the innermost profile, the project, the shipped one |
| The value-type list (`src/lexicon/valuetypes.ts`) | a value type's pattern, check, generator, parts | one flat list for the whole project; no profile, no type |
| Fixed tables in code | the how-many table, the states of `checkState`, the outcome verbs' ways, how a value is read as a number | nobody: not definable |

What follows from it, each tested:

- **The how-many words are in three tables** (`QUANTIFIERS` and `COUNT_WORDS` in `words.ts`, the rows of `quantity.ts`, the shipped `quantifier` definitions). A project's change to `every` is used for a top-level check and an action in the lexicon, and ignored inside a relation (`the Row with every Cell checked`), in a group, and in every sentence the older reader takes, which includes the plainest one: with `every` changed to always hold, `ensure every Checkbox is checked` still failed "1 of 2". The count words (`at least`, `the only`) cannot be changed at all.
- **A value type has two definitions.** `is a number` asks an older table in `evaluate.ts` (`RECOGNISE`); `the number matches in …` asks the new list. They disagree on `5.`, `12.0` and `3.0`. A project that redefines `number` changes the second and not the first. The 02:53 hold said the older rules "become those regexes and checks"; they were added beside instead. How a value is read as a number, a date or a duration is a fixed `switch`, so a project's own `money` type cannot say how "$1,234.50" compares.
- **A project's own comparison word works on a label and not on an identifier.** With `loosely` defined to ignore case: `where the label is "NOTE" loosely` passes; `where the identifier is "NOTE" loosely` finds nothing. The shipped `ignoring case` works in both places because `lexrun.ts` names it; so does `as written`, because I named it there this morning. A special case by name is the opposite of a definition.
- **`with "x"` is hard-wired to mean `containing "x"`** in the evaluator. The 02:12 hold made `with` and `containing` similar words: the same default, each open to its own definition. `is` and `equals` are built that way (`is` asks for its own definition first, then falls back to `equals`); `with` is not.
- **States.** There are three word lists (the lexicon's 22, the older reader's, the description reader's) and one small list that carries meanings (`states.ts`, 13 newer states); the older states are `case` lines in `checkState`. `red`, `green` and `blue` are words of the lexicon with no meaning anywhere: `ensure the "Save" Button is red` on a red button fails. `blank` has a meaning for a value and none for an element: `ensure the "City" Textbox is blank` fails on an empty box, where `is empty` and `value is blank` pass. The registry's `opposite` field is read by nothing, and it calls `minimized` the opposite of `maximized`, which it is not.
- **The outcome verbs' ways are code in the runner** (a `details`, `aria-expanded`, a `dialog`, a button called Minimize). The 02:27 hold: "each element type defines how it is done … one that does not support a verb leaves it out, and a step that asks for it is refused with that reason". Today any type takes any outcome verb and the refusal comes at run time. The buttons are found by their English names, on the web and on Windows.
- **Type names.** The 01:45 lock: each word starts with a capital, names are case-sensitive. The shipped types are stored in lowercase and matched without case, so `Close Button`, `Close button`, `CLOSE BUTTON` and `Close_Button` all read as the one type, and so do `Menu item`, `Menu Item`, `Menuitem`. Only a small first letter is refused.
- **The parts** (`identifier`, `label`, `text`, `value`, `content`) are a fixed set in the reader.

**What I would do.** One registry for every kind of word (state, comparison word, how-many word, value type, part, verb, modifier), with the one rule of precedence the definition maps already have (variant, type, profile, project, shipped), and each shipped meaning stored in it as a default, readable as a block (principle 20). The fixed tables become its shipped rows. This is the largest change here after "one reader", and it is easier after it. Before that, three small repairs are worth doing on their own: route every use of a how-many word through one function; make the value-type list the only definition of `number`, `date` and the rest; apply a named modifier by its definition wherever a comparison is made.

### 5. Rules with exceptions

Each is a place where one case does not follow the rule the others follow.

1. **A part can be compared in one place and not in the other.** `where the identifier is "A"` reads; `the Button identifier is "A"` is refused, though the 01:45 lock names it. `where the attribute "href" contains …` reads; `the Link attribute "href" is …` is refused, though the lock names it. `the Button name is "A"` still reads, though the lock dropped `name`; `where the name is` does not. The rule of batch 20 (every word has a filter form and a claim form) does not hold for parts.
2. **`save` takes some values and not others.** `save the Rows count as "n"` reads (the word `count` is one of the 15 patterns). `save the "Help" Link label as "h"` and `save the "Price" Text number as "n"` are refused as unknown types called "Link label" and "Text number".
3. **The claim still pops out, for some filters.** Batch 32 (locked 2026-12-10): a check has two slots and "nothing pops out by itself"; `containing` is the subject's form and `contains` the claim's. The core still moves the last filter into the claim: `ensure every Row containing "Dan"` is read as, and written back as, `every Row contains "Dan"`, which is a different check. A state in front stays (`every checked Row`), a filter after pops, and a `where` filter stays (night call 13): three behaviours where the lock has one.
4. **`mask`, `raw` and `key` are read only after `save`.** The 02:39 hold: they are type words and work "wherever a value goes: `enter "hunter2" mask into the "Password" Textbox`". That sentence is refused; `save "x" mask as "pw"` is read by a pattern on the word `save`.
5. **The margin** (`within 1`) works between two values and not on an element (the table in finding 1).
6. **Time units are read by six pieces of code.** `wait 2 hrs` reads and `wait 2 days` does not; `is less than 2 days` reads and `is less than 2 hrs` does not; `in the last 5 seconds` reads and `in the last 5 s` does not. The `duration` value type has the full table; the others are patterns of their own.
7. **`some` in an action builds and then fails.** `click some Buttons` is read without complaint and fails when it runs ("some does not say which to act on"). Principle 24: it should not be buildable. The refusal exists, on a path the step reader does not take.
8. **The writer changes two words it should keep.** `click the first Row with a Cell` is written back as `click the 1st Row containing a Cell`. The 03:13 hold keeps `first` ("the blocks print `first` for position one"), and the 02:12 hold keeps `with` and `containing` apart. Opening such a step in the Workbench and saving it rewrites it.
9. **Opposites are a list, not a rule.** Ten pairs are separate words (`checked` / `unchecked`, `enabled` / `disabled`, `required` / `optional`, `valid` / `invalid`, `pressed` / `unpressed` …), each beside `not`. Some pairs differ from the plain "not" (`invisible` needs the thing there; `unpressed` needs a button that can be pressed), some do not, and nothing says which. One rule would cover all: a named opposite means "there, and off"; `not` is the plain "no". Then `invisible` is not a special case of it but the first example.
10. **Second spellings the 01:45 review did not list**, all still read: `click on` (`click`), `refresh the page` and `reload` (`reload the page`), `double click` beside `double-click`, `right click` beside `right-click`, `is on` / `is off` (`checked` / `unchecked`), `is in error` (`invalid`), `is not required` beside `optional`, `is filled` beside `has a value`, `the Row that is checked` with no pick beside `the checked Row`, `if some Row is` beside `if some Rows are`, every type name in four spellings (finding 4), and the four dropped before last night that still read with a hint: `all`, `none of`, `without`, `repeat for every`. `whose` is refused with an explanation of the form to use, where the 03:15 hold gives a dropped word no pointer.
11. **`try` and `verify` in front of a step are kept in two places.** On a check `verify` is part of the step; on an action it is taken off before the step is read and kept on the sentence as a whole. It works, but "one slot" (held 2026-12-11 09:44) is two fields.

### 6. The shape of the code

- **`src/steps/` is a quarter of the code base**: 30,219 of 109,323 lines, 69 files, depending on 17 other modules. It holds the reader, the runner, settings (1,607 lines), profiles (1,200), remote machines, recording, apps, triggers, hooks, the ledger, health checks and ReportPortal. Principle 1 is the top principle; this module is where it is least kept. Settings, profiles and the reader are each a module of their own in all but name.
- **`run.ts` is 7,406 lines; `runAction` is one function of 1,063 lines.** `grammar.ts` is 4,284; `parseAction` is 734 lines with 125 pattern tests. Open item 31 (split by verb family) is still open.
- **One verb is written in about ten places.** `minimize`, the newest: the verb list, the `VERBS` table, a reading pattern, the list of verbs the lexicon may take, the writer, the help text (all in `grammar.ts`); the end-state table, the big switch and the verb's own function in `run.ts`; the app runner; the Workbench's menu. The head of `grammar.ts` says "the schema is data: the parser reads its words from it", but the reader and the writer are hand-written per verb, and `run.ts` keeps five more lists of verbs by kind (`INPUT_VERBS`, `ELEMENT_VERBS`, `GESTURE_VERBS`, `TEXT_VERBS`, `PAGE_VERBS`). A verb should be one row: its words, its slots, its kind, its end state, and how each surface does it.
- **The lexicon asks the older reader to judge a state.** For each element, the page adapter writes the sentence `ensure it is <state>`, has the older reader read it, and runs that. It is how `blank` and `red` end up with no answer, and it ties the new code to the old in both directions.
- **Small things:** the Workbench's spell check keeps a word list of its own (`softly` is still in it); ordinals (`1st`, `2nd`) are worked out in five files; `read-only` is `readonly` under the hood in nine files, mapped by hand; `matches` as a comparison is still in the lexicon's reader and the app comparer though dropped at 02:51; 15 unused variables and imports among the lint warnings.

### 7. The records are out of step with the code

`AGENTS.md`: "No locked item is left unbuilt silently … a build that can't finish a locked item says so in the first lines of its report."

- **Not built as locked or held, and not said in the night report** (`build-2026-12-12-night.md` lists them as done or does not mention them; `docs/design.md` line 559 says "every hold and lock … is built"):
  1. the part word `name` is still read (locked 01:45);
  2. `the Button identifier` and `the Link attribute "href"` as values are not read (locked 01:45);
  3. type names: each word a capital, case-sensitive (locked 01:45; call 36 says "still load", which understates it);
  4. `mask` / `raw` / `key` wherever a value goes (held 02:39);
  5. `first` kept as typed and printed by the blocks (held 03:13);
  6. the older value-type rules replaced by the patterns and checks (held 02:53);
  7. `gone` after `wait until` (held 03:18).
- **The 01:45 locks have no rows in `docs/review/gaps.md`**; it ends at G186 (2026-12-11).
- **`docs/research/grammar-changes-log.md` stops at the 01:45 lock.** `AGENTS.md` asks every chat that changes the grammar to add its line; the holds of 02:03 to 03:25, the night build and this morning's `as written` and `autoScroll` are not there. `docs/research/lexicon.md`, "the running lexicon", was last changed on 2026-12-11.
- **`AGENTS.md` itself:** its example sentence, `pb('click the "Save" button')`, is refused by the grammar (small b); its list of modules does not name `lexicon`, `search`, `search-core`, `driver-mac` or `driver-linux`; and `driver-mac` and `driver-linux` have no README, which it says every module has.
- **`docs/handover.md`** opens with "the current version is v10" and a next step from 2026-12-09.
- **`docs/open-items.md` item 50** ("`npm run lint` fails on main") is out of date: lint passes.
- **Two pairs of night judgment calls shared the numbers 46 and 47.**

The records are corrected in the same commit as this audit: the seven unbuilt items now have gap rows and a note at the top of the night report, and the other lines are fixed. Left as they are: the two missing READMEs and `lexicon.md`. See "Changed with this audit" at the end.

### 8. Ten things that are wrong today

Collected from the findings above; each is small on its own. All were tested.

| # | The sentence or case | What happens | What should happen |
| --- | --- | --- | --- |
| 1 | `ensure the "City" Textbox is blank` on an empty box | fails | passes |
| 2 | `ensure the "Save" Button is red` on a red button | fails, on any element | a shipped meaning, or the three colour words go |
| 3 | `ensure the "Help" Link has the attribute "href"` | read as an attribute called "the"; fails | refused, or read as written |
| 4 | a project changes `every`; `ensure every Checkbox is checked` | the change is ignored | used |
| 5 | a project's comparison word on an identifier | ignored; finds nothing | used |
| 6 | a project redefines `number`; `is a number` | the old rule answers | the project's |
| 7 | `is a zip-code` for 20500 (the White House), 85001 (Phoenix, PO boxes), 12345 | false | true (see part 2, calls 18 and 19) |
| 8 | `ensure Button #1 is enabled` in an app or the step tool | `"assert" needs an element` | runs |
| 9 | `click some Buttons` | builds, fails at run time | not buildable |
| 10 | `click the first Row with a Cell`, opened and saved | becomes `the 1st Row containing a Cell` | kept as typed |

Found later (16:25, `hold-1212b`, `docs/research/word-identities-2026-12-12.md`): **11.** `below the "Orders" Heading, click the 1st Link` is written back as `under the "Orders" Heading, …`, and `under` no longer reads, so such a step stops reading once it is opened in the Workbench and saved. The night build took `under` out of the reader and left it in the writer.

---

## Part 2: the open judgment calls

100 calls read in full: the night build's 50 (`build-2026-12-12-night.md`; the two that shared numbers are now 49 and 50), the core build's 35 (`build-2026-12-11-core.md`) and the sandbox's 15 (`sandbox/grammar/README.md`). Each was held against the holds and locks in `docs/design.md`.

Not read one by one: the 2026-12-09 calls (111, in six files) and what is left of batches C to F of 2026-12-07 (about 65, on pictures, logs, messages and finding). Six of the 2026-12-09 calls are named below because the findings rest on them.

### The night build (50)

**Keep as built (27):** 2 (`is "x"` for what it shows), 3 (`read-only`), 4 (one spelling per comparison), 6 (ticking is a click), 9 (`(the Cells containing "5") count`), 11 (`wait until … is not displayed`), 12 and 33 (`enter "x"` with no target), 17 (the shipped value types), 21 (`passing the current context`), 23 (a nameless Text), 26 (`given`), 28 (opening what is not shown), 29 and 30 (`visible` / `displayed`, `hidden` / `invisible` agree by default), 31 (`has a value` for a container), 32 (`if <step>`), 34 (the Active Element), 35 (a row header), 37 (the presence check), 38 (`under the hood, …`), 39, 41, 42, 44 (the Project view and the Add… menu), 46 (`autoScroll`), 49 (a missing thing is `not-found`).

Notes on four of them, nothing to decide:
- 4: `more than` / `fewer than` count things and `greater than` / `less than` compare values. Fine as English; worth writing down as the rule, so they are not taken for duplicates later.
- 6: there is now no way to say "make sure it is ticked" in one step; it takes a condition (`if the "Agree" Checkbox is unchecked, click it`). That follows from your words at 02:18 ("we say click the checkbox").
- 17: `phone`, `zip-code` and `address` are United States only. Their descriptions should say so.
- 23: tested: a button's words count as a Text too (`the 3rd Text` was the "Go" button).

**I would change (13):**

| Call | As built | Why change | To what |
| --- | --- | --- | --- |
| 5 | `minimized` / `maximized` on the web are code in `states.ts` | principle 22; and they are declared opposites, which they are not | shipped definitions on the default element; no opposite |
| 7 | `that` goes with `is <state>`, `is a <Type>`, `has a value` | `the Row that is checked` with no pick still reads: a second spelling of `the checked Row` | `that is <state>` only after a pick, as the review's C1 said |
| 8 | `count of Rows` is "an error that points to the form that stays" | as built it does not point (which is what the 03:15 hold asks), but each reader words the refusal its own way, and one blames the type name | one plain refusal, one wording |
| 10 | `save` takes a count and a pattern's matches | `save the Button label as "x"` is refused (finding 5.2) | `save` takes any value the grammar reads |
| 13 | a `where` filter never pops out as the claim | an exception on a rule batch 32 already replaced (finding 5.3) | build batch 32 in the core; nothing pops |
| 14 | the claim about a part is `the Textbox label is "Name"` | right, but not for `identifier` or `attribute "x"` (finding 5.1) | every part in both places |
| 20 | `using the "admin" profile` is the flow's set of defaults | `run "X" with "admin"` still reads | drop the older form |
| 22 | `save "x" mask as "pw"` is the one form | read by a pattern on `save` only (finding 5.4) | `mask`, `raw`, `key` as type words after any value |
| 27 | the outcome verbs' built-in ways are code in the runner | the hold puts them in the types; English button names | shipped verbs on the types; a type lists the verbs it takes |
| 36, 43 | type names are checked on the first letter, only where a project writes them | the lock is stricter, and four spellings of each name read (finding 4) | see "For Dan to decide", 4 |
| 40 | a project's value types sit in a selectors file; a check is a regex | "every definition is a function"; no profile | a check or a generator may name a project function by key, as a type's verb names a flow; value types get the same scopes as other definitions |
| 47 | outcome verbs in apps, written a second time | finding 2 | one copy, through the adapter |

**For you to decide (7):** 1, 18, 19, 24, 25, 45, 48. They are in "For Dan to decide" below.

**Go away with one reader (3):** 15 (an object in the middle of an action is "read by the lexicon too"), 16 (any `/…/` sends the phrase to the lexicon), 50 (in an app only the count runs).

### The core build of 2026-12-11 (35)

**Keep as built (20):** 1, 2, 7, 9, 10, 12, 14, 15, 22, 23, 25, 26, 27, 28, 29, 30, 31, 33, 34, 35.

**Already closed by a later hold or lock (10):** 4 (by call 32), 5 (`softly`, `try to`: dropped 03:15), 6 (`if <step>`: 03:20), 8 (the Workbench wrote back the older spellings: they are gone), 11 (`with "admin"`: now `using`), 13 (`as` after a run step: reads now), 18 (`matches` as a claim: dropped 02:51; its code is still in the reader), 19 (`has a value`: 03:06), 20 (`with the <part>`: now `where`), 24 (`named`, `called`: dropped 03:15).

**I would change (4):**
- 3: a typed `any` in a check is rewritten to `some` with a hint; `some` in an action is "refused". In fact the older reader takes `any` in a check as it is, and `some` in an action builds and fails at run time (finding 5.7). Both should be refused when the step is read, in one place.
- 17: "with `empty` or `blank` it asks the value read". For an element `blank` never holds (wrong today, 1).
- 21: `name` "left as it is". Locked as dropped at 01:45; still read.
- 32: `in` and `of` carry the line's position (`click the Cell in any Row`); every other relation tests. Built as "two words in one list". The words' own rows already say it: `in` and `of` are the two relations whose whole is on the right. Read it from the row and the list goes. (The older reader also takes `click the Cell near any Row`.)

**Goes away with one reader (1):** 16.

### The sandbox (15)

**Keep (13):** 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15. One note on 5 (a plural target of `save` or `get` is the set as a whole; of `click` it is each one): it is a property of the verb (reads, or acts) and belongs on the verb's row, not in a list.

**For you to decide (2):** 1 and 4, below.

### Six calls of 2026-12-09 that the findings rest on

- Grammar call 1 (the lexicon beside the older parser), call 3 (states asked through `ensure it is <state>`) and planning call 5 (old forms keep working): the source of finding 1. I would reverse all three.
- Grammar call 6 (the capital rule checks only the first letter): replaced by the 01:45 lock, not built.
- Grammar call 9 (`all`, `none of`, `without` read with hints): the 03:15 hold drops duplicates with no hint; these three and `repeat for every` were not on its list.
- Grammar call 15 (`save X as mask "name"` in two spellings): closed by night call 22.

---

## For Dan to decide

In the order I would take them. Each stands on its own.

1. **One reader.** Retire the older sentence reader and the older description reader in favour of the lexicon (finding 1), and give the lexicon a snapshot adapter so it runs in apps (finding 2). This reverses three judgment calls of 2026-12-09. Sentences that only the older reader takes today either get a lexicon form or stop reading; I would list each before removing it. *My view: yes; it is what principle 24 asks, and most of this audit closes with it.*
2. **The page query (night call 1).** The lock dropped `the Row where "css=…"` ("patterns and named selectors cover it"). The night build kept it under a new spelling, `where the query is "css=…"`, because tests used it. It is read only by the older reader, takes only `is`, and is not a part of anything. Drop it as locked, or keep an escape hatch? *My view: drop it; a raw query belongs in a type's or a named selector's definition.*
3. **The ZIP code list (night calls 18, 19, 45).** The shipped list is the Census's 33,791 ZIP code areas. Real ZIP codes that are only PO boxes or one building have no area, so `is a zip-code` and `is an address` say no to them: tested with 20500 (the White House), 85001 (Phoenix), 10118, 12345. The hold's note on the Census data names only the military codes as missing; this is a bigger hole: the GeoNames postal list has 41,490 United States codes, about 7,700 more, and holds all of the ones tested, each with its city. The choices: (a) keep it and call the check "has a Census area"; (b) take the postal list from GeoNames (CC BY 4.0, needs your approval as a named exception; it also brings the city names the city check needs); (c) ship no list, check only the shape and the state's prefix, and let a project plug in its own source (principle 22 already asks for that door). *My view: (c) as the default, with (b) if you approve the licence.*
4. **Type names (night calls 36 and 43; 2026-12-09 call 6).** The lock says each word a capital and case-sensitive. Today `Close button`, `CLOSE BUTTON` and `Close_Button` all read. Enforce the lock (one spelling: `Close Button`; the shipped names stored that way), or loosen the lock to "the first letter is a capital"? *My view: enforce it; it is the same "one spelling" rule as the rest of last night.*
5. **The colour states `red`, `green`, `blue`.** Words of the grammar with no meaning. Give them a shipped meaning (the element's colour within the tolerance batch 36 locked), or take them out until the colour work of batches 33 to 37 is built in the core? *My view: take them out until then.*
6. **The earlier drops that still read with a hint:** `all`, `none of`, `without`, `repeat for every`, and `whose` with its explanation. Apply the 03:15 rule to them too? And the second spellings in finding 5.10 (`click on`, `refresh the page`, `reload`, `is on`, `is off`, `is in error`, `is filled`): drop them? *My view: yes to both.*
7. **`as written` (night call 48).** Is that the word? And the quote styles (`'x'`, `` `x` ``, `~x~`), replaced by the lock of 2026-12-08 but still read by the older reader: they go with decision 1; say if you want any kept.
8. **`get "ref" matching "R-(\d+)" from …` (night call 24).** The one place `matching` survives. Fold it into `the /…/ match in …`, or keep the `get` form? *My view: fold it in, once a match can hand back the part in brackets.*
9. **A saved list read as one value gives its last entry (night call 25)**, while `the /…/ match in` gives the first. Is "last" right for a list of matches?
10. **Sandbox call 1: what `the Row with every checked Cell` means.** The sandbox: the Row has every checked Cell there is. The core also reads `the Row with every Cell checked` (each of its Cells is checked), a bare state after the noun, which batch 26 said is not written. Which forms stay, and what does each mean?
11. **Sandbox call 4: the noun after `some`.** The core reads both `if some Row is checked` and `if some Rows are checked`. One of them, or both as similar words?
12. **Batches 30 to 37 in the core.** Locked, built in the sandbox, not in the application (G179 to G186). Build them into the lexicon as part of the one-reader work, or after it?
13. **Opposites as one rule** (finding 5.9): a named opposite means "there, and off"; `not` is the plain "no". Hold it as the rule?

## Suggested order of work

1. **The ten wrong things** (finding 8), smallest first. Small pieces; no decisions needed except for 2, 3 and 7 of the table.
2. **One reader** (decision 1), in the five steps of finding 1, with the snapshot adapter of finding 2. The largest piece; it removes `LOCKED_ONLY`, the second comparer, the quote styles, half of `grammar.ts`, the second copy of the outcome verbs and the Workbench's older rows.
3. **One registry of definitions** (finding 4).
4. **Verbs as rows; split `steps`** (finding 6).
5. **The sandbox reads the core** (finding 3), and batches 30 to 37.

A drift test for the sandbox and the three small repairs of finding 4 can be done at any point.

## Changed with this audit (records only, no code)

- `docs/research/grammar-changes-log.md`: section 16, the holds of 02:03 to 03:25, what the night build did with them, and this morning's two additions.
- `docs/review/build-2026-12-12-night.md`: a "not built as locked" list at the top; the second calls numbered 46 and 47 are now 49 and 50.
- `docs/review/gaps.md`: rows G189 to G195 for the seven items of finding 7.
- `AGENTS.md`: the example sentence reads (`Button`); the module list names `lexicon`, `search`, `search-core`, `driver-mac`, `driver-linux`.
- `docs/open-items.md`: a line for this audit; item 50 marked as no longer true.
- `docs/handover.md`: a dated note at the top with the state today.
- `docs/design.md`: the line that said every hold and lock of the night is built now points at the list of what is not.
- `CHANGELOG.md`: the count of the night's calls (50).
