# Review of the grammar: duplicates, ambiguities, exceptions (2026-12-12)

Asked by Dan, voice, 2026-12-12 01:45: "a deep review of all the grammar … for any duplications and ambiguities … redundancies … sloppiness … stuff that breaks the pattern … exception to the rule". Review only: nothing here is held, locked or built.

**The yardstick** (Dan's words and earlier locks): one form per meaning; every word has one job; rules every case follows, so a new block needs no new rule (principle 24). Two words for one meaning are fine only when they are *defined* the same by default and *can* differ by an override, the way `is` and `equals` do (Dan, 01:45: "is and equal makes sense to me because … they default to the same thing. It allows the user to define differences").

**How it was checked:** the word lists of the core (`src/lexicon/words.ts`: coupling words, states, value types, structure words, how-many words), the action verbs and their other spellings (`VERBS` in `src/steps/grammar.ts`), the sentence normaliser's rewrites (`src/lexicon/steps.ts`), the older description reader (`src/describe/parse.ts`), the sandbox's tables, and 90 probe sentences read by the core, each written back to see which ones turn into another form.

## Walk-through with Dan (voice, 2026-12-12 from 02:00)

- **B6 `and`: closed, not an issue** (02:03): one meaning, "both of these", on different things.
- **B2 `containing`: closed, not an issue** (02:06): it means "has this inside it", text or an element; `with` is the owner's relation to any related part (a label need not be inside). The two are **similar words** (held 02:12, `docs/design.md`), not duplicates.
- **B1 `exactly`: held** (02:14): a count only; `the exactly "Save" Button` goes. Not `exactly` for switching off the default clean-up (02:14); some other mechanism, after the next build.
- **B3 `within` and A6 `inside` / `within`: held** (02:16): `within` is the margin only; the place is `in`; `in` as context and as relation is one meaning.
- **B4 `under` and A7: held** (02:17): `under` is dropped, `below` stays.
- **B5 `open`, A12 and A22: held** (02:27): `open` for addresses dropped; `check` / `uncheck` dropped as verbs; outcome verbs `open`, `close`, `minimize`, `maximize`, `expand`, `collapse` (02:28), each type defining how, each with its matching state; states `open` / `closed` dropped for `visible` / `hidden`; `expanded` / `collapsed` kept; `minimized` / `maximized` added; `minimized` and `collapsed` similar words.
- **B7 `with`, first part: held** (02:30): a flow's defaults are `using "admin" profile` (maybe a phrase of its own); a flow's set of defaults is a profile that may hold a map of values (02:32); `overwrite … with "x"` stays, unambiguous now (02:31).
- **B8 `as`, first part: held** (02:37): `as if nested` and `passing the parent's map` become `passing the current context`.
- **B8 `as`: held** (02:39): `as` only names (a found thing, a saved value, a loop's item are one use); `mask` / `raw` / `key` go after the value (`save "hunter2" mask as "pw"`).
- **A8 `type`: held** (02:43): dropped as a verb; `enter` with or without a target; no target: the context's, else the Active Element.
- **B10 `matches`: held** (02:51): no longer a comparison: a pattern is compared with `is` / `equals` (full) and `contains` / `starts with` / `ends with`; what a pattern finds is `the /…/ matches in the Price` (every one) or `the /…/ match in the Price` (the first).
- **A2 `hidden` / `invisible`: held** (03:03): `visible` there and showing; `invisible` there, not showing; `hidden` there, inside something collapsed or minimized; similar words; both asked outside human mode.
- **A21 `empty` / `blank` / `has no value`: held** (03:06): all three stay; a control has a value when something is set; a container when any text or any control is inside (empty Cells and Rows do not count).
- **A1 `visible` / `displayed` / `shown`: held** (03:10): `displayed` (rendered, maybe scrolled away) and `visible` (in the viewport) are similar words, both human mode; `shown` dropped.
- **A5 `first` / `1st`: held** (03:13): both stay, no hint; similar words. Auto-scroll is an ordinary setting (03:11).
- **Section A, the plain second spellings: held** (03:15): dropped with no hint (A3, A4, A9 to A13, A16, A17, A19, A20, A23); hints only for legal but pointless forms. A24: `to disappear` and `gone` dropped too (03:18; the review had wrongly kept `gone`); `wait until` takes any condition. A14: held (03:20): not a duplicate: `if able to` catches the failure (false); a bare step runs for real and its result is the condition (its returned value, else true). The review is finished.
- **Similar words** (held 02:12): two words with the same default, each with its own meaning and its own override; they stay. First pairs: `is` / `equals`, `with` / `containing`, `every` / `any`.

## A. Two forms for one meaning, with no reason for both

Each is a second spelling the core reads and rewrites into the other. The recommendation in each case: keep one form; a typed second spelling is read with a quiet hint, as `all` → `every` already is.

| # | Forms | What the core does today | Recommended form |
| --- | --- | --- | --- |
| A1 | `is visible`, `is displayed`, `is shown` | `displayed` and `shown` are written back as `visible` | `visible` |
| A2 | `is invisible`, `is hidden` | two states, kept apart since batch 5, item 19 (`invisible` keeps those present but not shown; `hidden` passes when missing too) | keep both only if the difference stays; otherwise `hidden` |
| A3 | `exists`, `is present` | `present` written back as `exists` | `exists` |
| A4 | `the Button named "Save"`, `called "Save"`, `labeled "Save"` (older reader) | read as `the "Save" Button` | drop: the text in front, or `where the identifier …` |
| A5 | `the first Row`, `the 1st Row` | `first` written back as `1st` | one of them; `1st` is what the writer prints |
| A6 | `in …`, `inside …`, `within …` (place to look) | `inside` and `within` written back as `in` | `in` (see B3 for `within`) |
| A7 | `below`, `under` | `under` written back as `below` | `below` (see B4 for `under`) |
| A8 | `enter "x" into`, `type "x" into` | `type … into` written back as `enter … into`; `type "x"` alone is its own verb (keys at the focus) | `enter … into`; `type` only without a target |
| A9 | `select … from`, `choose … from` | `choose` written back as `select` | `select` |
| A10 | `attach … to`, `upload … to` | `upload` written back as `attach` | `attach` |
| A11 | `hover over`, `hover`, `move to` | all written back as `hover over`; `move the mouse` is a separate verb | `hover over` |
| A12 | `navigate to`, `go to`, `open`, `visit` | all written back as `navigate to`; `open the …` is also a separate verb (B5) | `navigate to` |
| A13 | `softly …`, `verify …`; `try to …`, `try …` (in front of a step) | both pairs run the same; the older ones are locked (2026-12-02), the new ones held and locked (09:44, 23:33) | `verify` / `try` (call 5 of the build) |
| A14 | `if <step> then …`, `if able to <step> then …` | the same condition | `if able to` (call 6) |
| A15 | joining two phrases: `,`, `then`, `, then`, `and`, `and then` | all written back as `, then` | the comma and `then` only (and see B6 for `and`) |
| A16 | `otherwise`, `else` | `otherwise` written back as `else` | `else` |
| A17 | `the Row that contains "x"`, `which contains`, `that is containing`, `containing` | all read as `containing`; `which` dropped (locked 01:45) | `containing` |
| A18 | `the Row with "x"` (older reader) | read as `containing "x"` | drop: `with` relates things only (locked 01:45) |
| A19 | `has text "x"`, `has value "x"` (older reader), `equals "x"`, `where the text is "x"` | four ways to compare a part | `equals` for what it holds; `where the <part> is …` for a named part |
| A20 | `the number of Rows`, `count of Rows`, `the Rows count` | the first two read; the third is the form locked at 01:45 and is not read yet | `the Rows count` |
| A21 | `is empty`, `is blank`, `has no value` | three checks with three meanings (batch 24, 15:08): empty is no text, blank is no text after trimming, no value is unset or empty | keep, they differ; but say so in one place |
| A22 | `is open` / `is closed` and `is expanded` / `is collapsed` | four states | keep `expanded` / `collapsed` for things that fold; `open` / `closed` for a dialog or a window; one type should not answer to both |
| A23 | `is readonly` / `is read-only` / `is not editable` | `readonly` written back as `read-only`; `editable` is the opposite state | `read-only`, and `editable` as its negation only if a type needs it |
| A24 | `wait for … to disappear`, `wait until … is hidden`, `wait until … is gone` | three ways | `wait until … is gone` (gone means removed or hidden) |
| A25 | the sandbox's states `truthy`, `falsy`, `true`, `false` | the core has none of them; a value test is `is false` | one place: the core's |

## B. One word with two jobs

These are the ambiguities: the same word means two things, told apart by what follows or where it stands.

| # | Word | The two jobs | Risk | Recommendation |
| --- | --- | --- | --- | --- |
| B1 | `exactly` | a count (`exactly 2 Buttons`) and, in the older reader, a case-sensitive name match (`the exactly "Save" Button`) | `click exactly "Save" Button` is read as the name match and written back `the exactly "Save" Button` | `exactly` is a count only; case goes through the long form (`where the identifier is "Save"`; case-sensitive is the default) |
| B2 | `contains` / `containing` | a comparison (`containing "x"`) and a relation to a thing (`containing a Link`); decided by what follows | `containing {{x}}`, when `x` holds an element, reads either way | keep `containing` for comparisons only; a thing inside is `with a Link` (locked 01:45: `with` relates things) |
| B3 | `within` | the place to look in (`within the Table,`) and the margin of a comparison (`equals 5 within 1`, batch 36) | the margin form is not read today (`is 5 within 1` is refused) | `within` is the margin only; the place is `in` (A6) |
| B4 | `under` | a context (`under the "Orders" Table,`) and a spelling of `below` | the two mean different areas | drop `under` as a spelling of `below`; decide whether the context needs it at all (it equals `below`) |
| B5 | `open` | a state (`is open`), a verb that navigates (`open "https://…"`), and a verb that opens a thing (`open the Menu`) | three readings, told apart by the next word | the verb `open the …` stays; navigating is `navigate to` (A12); the state stays |
| B6 | `and` | joins two filters, joins items of a list, joins two phrases (`click X and accept the Dialog`), and is part of `between … and …` | `click the Row with a Cell and click …` is split by guessing | `and` joins filters and list items only; phrases are joined by the comma or `then` |
| B7 | `with` | relates things (locked 01:45), a flow's defaults and map (`run "X" with "admin"`), and the new text in `overwrite the Textbox with "x"` | `overwrite the Row with a Cell with "x"` is read as `the Row containing a Cell`, then the text | give the run step and overwrite their own word (`using`, or `to`: `overwrite the Textbox to "x"`) |
| B8 | `as` | names a thing (`as "d"`), saves (`save … as`), a loop's name, a saved value's type (`save … as mask`), and a run option (`run "X" as if nested`) | five jobs | `as` names; `as mask` / `as key` become a type word on the value (`save "x" mask as "pw"`, the way value types already work); `as if nested` becomes a run option word |
| B9 | `in` | a relation and a place (one job, fine), plus `in the background` and `in Alice's Browser` | the last two read as a place called "background" or "Alice's Browser" by luck of the patterns | fine as long as they stay whole fixed phrases; write them down as such |
| B10 | `matches` | a comparison (`matches /…/`) and a value type (`the Rows matches`, `matches of /x/ in …`) | needed a special case tonight (slice 8) | drop `matches` as a value type; with `of` gone for parts (locked 01:45) `matches of` has no form left anyway |
| B11 | `label`, `Label` | the part (lowercase) and the element type (capitalised) | rare | fine: case is a rule (design, "Case is a rule") |
| B12 | `key` | a value type, the save type (`as key`), and the word set aside for an attribute's name | the attribute question | settled by `where the attribute "href" …` (01:35) |
| B13 | `times` | a value type and the repeat word (`click the Button 3 times`) | low | fine: the repeat word is the value type used as a count |
| B14 | `any` | acts (each one that exists, silent on none); typed in a test it is read as `some` with a hint | not two meanings, one word moved by position | fine (held and built); it is the rule, not an exception |

## C. Exceptions to the rules

Places where one case does not follow the rule every other case follows.

| # | Exception | Rule it breaks | Recommendation |
| --- | --- | --- | --- |
| C1 | `that is checked` after a pick (`the Row #2 that is checked`), while states otherwise go in front (`the checked Row`) | one place for each piece | needed: a state in front of `#2` would apply before the pick. Keep, but call it what it is: `#2` closes the description, so anything after it needs `that`. Then it is a rule, not an exception |
| C2 | `that` carries no meaning except in C1 | one job per word | follows from C1 |
| C3 | `the Row #1` picks first then filters; `the 1st Row` filters first then picks | two ways to say "first", two orders | needed (batch 19); keep, since the order differs. But then `first` and `1st` (A5) should be one |
| C4 | a bare count in an action takes that many (`click 3 Buttons`: the first three), in a check it means exactly (`3 Buttons are checked`) | one meaning per word | the how-many table has one row per word with an "act" and a "test" column; keep, it is the table's rule |
| C5 | a Cell is called by its header, every other type by its own words | one default | locked (23:29, 01:12); it is the type's definition of its identifier, so not an exception in the rule, only in the shipped default |
| C6 | `is a` takes a type or a value type, `is the` takes a found element, `is` + value compares | `is` has three objects | locked by Dan (23:08, 01:37) on purpose |
| C7 | the older reader and the lexicon read different sentences (`with the text`, `has text`, `named`, `exactly "x"` only in the older one; `where`, parts, `has a value` only in the lexicon) | one grammar | the largest item: one reader. Every form in sections A and B that only the older reader has is a candidate to drop when the two readers become one |
| C8 | `matches` right before a value is the claim, otherwise a type word (built tonight, slice 8) | no special cases | goes away with B10 |
| C9 | a type word applies before the filters that compare a value, but not before the others (built tonight, slice 5) | one order | keep; it is batch 31's "type word before filters" written out for both kinds |
| C10 | `softly` / `try to` are read only by `pb()`, not by the sentence reader | one reader | goes with A13 |

## D. Left over in the code from tonight's locks

Not review findings, a list of what the code still has that the locks of 01:45 remove: `labelled` (gone), `with the label` / `with the identifier` / `has the label` (built tonight; to become `where …`), the description `where "…"`, `which`, `do not` / `does not` with an action, the part word `name`, `label of` / `count of` (the `of` wrapper for parts), the `where` block's name (to become `given`), `with the text "Ann"`.

## The short list for Dan

1. Drop the second spellings in section A (A1, A3 to A12, A15 to A20, A23 to A25), each read with a hint. No meaning changes. Recommended.
2. Decide A2 (`hidden` vs `invisible`), A21 (keep three emptiness checks), A22 (open / expanded).
3. B1 `exactly` as a count only; B3 `within` as the margin only; B4 `under`; B6 `and` between filters and list items only; B7 a word other than `with` for run defaults and overwrite; B8 `as` names only, types go on the value; B10 `matches` not a value type.
4. C7: one reader for steps. Most of sections A and B fall away with it.
