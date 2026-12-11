# Sandbox review against the locked batches (2026-12-11, chat review-1209)

Dan asked (02:05 to 02:07): review every block and slot in `sandbox/grammar` against everything locked, including what nests and what chains, and make every example buildable without new steps. Checked against batches 18 to 37 in `docs/design.md`. All 537 portfolio and gallery examples pass the grammar's own `legal()` check (script `legalall.mjs`), so each one can be built by dragging.

## Fixed in this pass (published)

1. **The toolbox showed every optional part at once.** The rules that hide parts ran only on the bench, so the toolbox showed things like `repeat N times 3 times`, a claim slot and limits on "repeat N times", `else:` on every if, an empty `as` everywhere, `times` on click, and "immediately" on every relation. One function now shapes blocks on the bench, in the toolbox and in the examples.
2. **Optional parts follow "+ adds, × takes away".** These parts are off until you add them from the step's end menu (the `·` / `:` drop-down), and each shows a × once on: N times on an action, a name (`as …`), a nested `else:`, and a repeat's time limit and try limit (these are empty by default now, not `3 minutes` and `5 tries`).
3. **Inline if showed `else:`.** A chained (inline) if now shows no nested else and prints `then`, not `then:`. Batch 31: the body runs to `else` / `else if` or a period, so `else …` and `else if …` are offered as phrases on the same line, and only after an if on that line (they used to be offered after any phrase).
4. **else if could not be chained.** The nested form now offers `+ else if …:` and `+ else:` from the end menu, and an `else if` can take its own `else if` or `else`, as often as needed (batch 30: one chain of else if / else). An `else:` holding only an `else if` hides its `else:` label, so it reads as an `else if` line.
5. **Positions.** A position starts as just `the 2nd` (no `to 3rd`); `to` and `from last` are added from its drop-downs and removed with ×; the number reads as one word (`2nd`); `1 from last` reads `the last` (batch 27: first and last are choices); an empty position takes the thing inside it; the position itself has a × and a right-click "remove, keep what is inside".
6. **enter and select took plain text.** Their value is now a slot that takes a value piece (text, number, a reference, a typed value) or an element read as a value (batch 37), so `enter {{password}} in the Password Textbox` reads as a reference, not quoted text.
7. **Value blocks** show one tolerance drop-down in front (exactly / about / within …); `within` moves its number after the value with a ×. Quotes only for text and key.
8. **Lists:** the `and` joiner no longer shows on a fresh block.
9. **Toolbox notes** sit in one caption line under the blocks instead of between them.

## Still not matching what is locked (to build next, or for Dan)

*Items 1 to 5 below were built at 02:25 (see "Judgment calls"); 6 and 7 stay open.*

1. **`if able to` holds its step in a nested box.** Batch 30: a complete step drops into a slot as a pill. To build: a pill slot that takes one whole step.
2. **Type bubbles** (batch 37): a slot that needs one type shows that type's bubble (enter's value slot once the target is a Date textbox); the ambiguity pop-up; one side of a comparison setting the other (a colour on the left of `equals` brings a colour bubble). Not built.
3. **Saved queries** (batch 37): `query` is in the value-type menu, but `save … as query x` is not built.
4. **A plural in a check** prints `all` in the text (batch 31), but the block shows no all / some / no drop-down.
5. **The slot inside a position** has no hint of what goes there (the thing being counted). Batch 32 allows a faint placeholder; Claude's suggestion: a placeholder reading "a thing".
6. **Menu organisation** (Relations split dropped; "Measures", step rows) is parked for the end, as Dan asked.
7. Dan saw a × remove a whole block. Not reproduced: a × on an empty position removes the position (there is nothing inside to keep). To check with Dan which block it was.

## Judgment calls while Dan was away (02:14 to 02:30; Dan: "do your judgment call on everything … list your judgment calls")

Grammar page:
1. **if able to** takes one whole step as a pill in its line (`if able to [click the Accept Button] then:`); the step's own ending is hidden inside the pill. Older examples with a nested step are moved into the pill automatically.
2. **Type bubbles, one rule:** a slot shows a typed bubble when exactly one value type fits it. Enter into an element whose type declares an entry (Date textbox: us-date) shows that type's bubble; raw text dropped there takes that type. In a check's claim, `equals`, `greater than` and `less than` show a bubble of the subject's value type once the subject has one (a type word after it, or a typed value); an element on its own gives no bubble, since several types fit. The bubble cannot be dragged out or deleted; its value is edited in place. Ambiguity pop-up: not built (no ambiguous case exists in the sandbox yet).
3. **Operations a type cannot do are not offered:** a value type without an order (colour, boolean, key) gets no `greater than` / `less than`, in the drop-down and in the menus. Read from one table of value-type facts (family, order), not per example.
4. **save … as query "x"** is the `query` choice on save's `as` drop-down; it reads `save the 3rd Row containing "Late" as query "red"`.
5. **A plural subject in a check** shows an `all` drop-down; picking some or no wraps the subject in that quantifier block (one representation for quantifiers), and the drop-down hides again.
6. **Slot hints:** an empty slot's menu says what goes there (a position's slot: "what the position counts: a thing, with its filters"; enter's: "the value to put in"; if able to: "the step to attempt"), instead of a placeholder block.
7. **Positions:** `1 from last` reads `last`; `first` stays `1st` (batch 27 lets both be choices; one of them changed only).
8. **Value blocks:** one tolerance drop-down in front (exactly, about, within …); within puts "within N" after the value.

Profile editor (rebuilt as a dashboard, Dan asked for one):
9. **No floating blocks:** a fixed three-part layout. Left: the kinds as tabs (Element, Value, Relations, States, Tags) and the list of definitions, each marked "here", "override" or the profile it comes from. Middle: the definition as one card. Right: the query box, the tag library and how to read it.
10. **Required first:** each kind lists its required fields first (element type: find; value type: recognise; relation: owner and input; state: means; a value-type variant: recognise, to parent, from parent), marked red while empty. Optional fields are added with + buttons for the known fields of that kind, or any other name.
11. **Inherited values are readable:** full-strength text with a dashed grey outline and "from <profile>", not faded. Typing makes this profile's override; × puts the inherited value back.
12. **Variants nest inside their type's card** as folding sections with their own required fields and the "in the lookup" box; they cannot come apart.
13. **A Desktop apps profile** was added beside Web pages to show a second branch (Textbox found as a UIA Edit control).
14. Value types added to the examples: number and query. Relations: equals. The example data moved to `profiles-example.js`, shared with the project views; older saved profiles are replaced once.

Project views (new page, "Project" tab):
15. **Profiles and flows:** the profile tree top to bottom, each profile with its flows in a column to its right, so inheritance lines never cross them; counts of what each profile defines; "you are here" on the bench flow. Zoom with the wheel or buttons, drag to move, ⤢ to fit. Clicking fades everything outside the selection's scope.
16. **Files and references:** data files on the left, flows by profile in the middle; a dashed line is a flow reading a data file, an arrow is a flow running another flow.
17. **Which flows a flow can run:** those in its own profile and the profiles above it; a sibling branch is out of reach (its words may mean something else). Data files belong to the project, so any flow can read them. Both are Claude's calls, to confirm.
18. A file tree on the left (profiles, flows by profile, data) selects the same items. The flows and data files are a mock; the profiles are the editor's.

## Second review and UI polish (02:37 to 02:45; Dan: "review the whole thing again … then polish the UI")

Review: every check script passes (bench, menus, toolbox, folding, two-slot checks, placeholders, define-in-profile, the new items); all 545 examples pass the grammar's own check; the example readings show no stray words. One more grammar fix: the claim placeholder read "truthy" instead of "is truthy" (its position was not known to the block); it now reads "is truthy".

Polish:
19. **Grammar page on a computer** (at least 1000 by 600 pixels): one 48-pixel bar holds the pages (Grammar, Profiles, Project), the views (Bench, Portfolio, Gallery, Rules), an Examples menu and the current step's text; the reading sits in a panel beside the bench instead of in the drawer; examples open at the top left at 85% zoom. Phones and small screens keep the drawer layout.
20. **Portfolio and Gallery cards** draw their blocks the bench's way (thin walls, dark text) instead of solid colour with dark text; the portfolio uses two columns on wide screens.
21. **The + menu** has a styled filter box, folding groups with ▸ / ▾ and indented items.
22. **Profile editor and Project** share the grammar page's bar colours; a field's × shows on hover; more field hints; the tag box no longer clips its Add button.
23. The drawer's description is current (locked through batch 37; "relation" for coupling; dashed = a reference).

## Deep passes over the grammar (02:56 to 03:20; Dan: "several passes … ensure the blocks are perfectly analogous and reflect all our locked decisions")

Every locked batch from 15 to 37 in `docs/design.md` was read again, newest wins, and checked against the blocks in five passes. Each pass ended with every check script, all 563 examples against the grammar's own `legal()` check, and a new menu check (`menus.mjs`): every entry each slot menu offers is one that slot accepts (0 offered but refused, across 9 kinds of slot and about 800 entries).

**Pass 1, the words.** Locked but missing, now added:
- `label` as a value type (batch 18; it had been dropped by mistake on 12-10), and `raw`, `mask` with their reverses `resolve`, `unmask` as type words after a value (batch 16).
- `ignoring case`, the built-in comparison modifier on the text words (containing, equals, starting with, ending with, matching; batch 17), printed after the object, with a × to take it off.
- `has a value` / `has no value` (batch 33), as a claim only: it asks about a reference, so it cannot go in front of a thing.
- `for no` (batch 28) beside for every and for any.
- The count words in the menu: all five plus about (batch 18 and 36); the menu offered only three.
- `run flow`, `run scenario` and `where` as steps of their own (batch 29).

**Pass 2, structure and the printed order.** Batch 31's "one printed order (position, count, states, name, type)" is now grammar, not habit: nothing but a state, a name, a type, a relation, a type word or a group can follow a state, and a name cannot be followed by a state (a state on a value belongs in the claim slot). No example used the refused orders. "a" before a vowel now prints "an" (`with an expanded Panel`).

**Pass 3, steps.** Made consistent across the step blocks:
- `as` goes on any line that hands something down (batch 31): checks and actions now take it too, from the end menu, when they end in a colon.
- `wait until` and `wait for` take limits in the same or-list as repeat (batch 31: `wait for the "Done" Text or 20 seconds`).
- `try` is on every action that can fail (save, get, run, refresh, close and the rest), each with a ×.
- An `else:` line after a step that does not end in a colon, or an inline `else` with no if before it on the line, is now flagged as a save error (batch 31).
- The check tooltip still said a claim "moves to the claim slot"; batch 32 replaced that (nothing moves by itself).

**Pass 4, menus and toolbox are one catalogue.** Batch 32 locked "the same tag groups as the menus, one catalogue everywhere" for the toolbox; it still had the old kind rows. Its piece rows now follow batch 33's menu tree (References, the element tag groups with variants after their parent, Other elements, Value types, Counts, States, Relations, Order, Quantifiers, Group); the step rows stay as they were (parked with menu organisation).

**Pass 5, words in the interface.** "Coupling word" is "relation" everywhere the page shows it (batch 33's rename).

Still open, unchanged: menu organisation (the step rows, "Measures"), the `action` value type and templates standing in for a verb, and Dan's review of the judgment calls above.

## Keyword and block-configuration pass (03:15 to 03:45; Dan: "go through every keyword and block configuration we agreed on and make sure the playground reflects it")

How it was done: the lexicon (`docs/research/lexicon.md`), the grammar papers (`grammar-standalone.md`, `grammar-dictionary.md`, `grammar-ambiguities.md`, `grammar-review-after-batch-30.md`) and batches 15 to 37 in `docs/design.md` were read word by word, and every locked word and block shape was looked up in the page. Three new checks keep it honest from here on:
- `locked.mjs`: 61 sentences taken from the locked examples, each built from blocks and compared with the exact text the grammar prints. 0 mismatches.
- `deep.mjs`: every drop-down choice on every block has an example (only the plural type names and one retired field do not); no example reads oddly (doubled words, "a" before a vowel, stray spaces); nothing the grammar accepts is missing from the menus.
- `legalall.mjs` and `menus.mjs` as before: all 635 examples pass the grammar's own check; nothing a menu offers is refused.

**Locked words that were missing or wrong, now in:**
- Value types `float`, `duration`, `regex`, `times`, `name`, `attribute`; a sealed value `'{{x}}'` (batch 16: single quotes stop resolving) as an entry type.
- `Close Button` and `Dismiss Button` element types (the consumer-feature examples used them).
- `is a <Type>` (`ensure the Active Element is a Textbox`), claim only, and its object is a type and nothing else.
- `any of (…)` and `all of (…)` as choices on the group, beside plain brackets.
- An actor in front of a step (`User Alice clicks the "Save" Button`), with the verb taking its -s form, and `do not` / `does not` on actions (`User Alice does not click the "Delete" Button`; batch 28).
- A step used as a condition or as the subject of a claim, as a pill (`if run flow "login" then:`), wherever a claim is taken: checks, if, repeat until, clauses.
- `within N` after a counted thing (`verify the Table has 3 Rows within 1`) as its own piece.
- Colour states (`is red`), shown with red, green and navy as stand-ins.
- `repeat N times` takes a value slot, so a reference or a count can drive it (`repeat Rows count times:`).
- An expression prints in its brackets (`if ({{n}} > 3) then:`), and `key` sits under `text` in the value types.
- One and/or joiner between filters on one thing and between claims, instead of a fixed "and".
- "a" / "an" before a relation's object in claims as well as filters (`has an "Edit" Button`).
- One printed order holds after a count too: `3 checked "Save" Buttons`, never a name before a state.
- `#2` cannot be added to a thing that already sits inside a position (batch 19: never two picks on one thing).
- The Rules tab lists batches 32 to 37; the profile editor's state and relation lists match the grammar page.

**Judgment calls in this pass (Claude's, for Dan to confirm):**
24. A check can take an actor too (`User Bob verifies the Dialog is visible`), not only an action.
25. `try` goes in front of the actor: `try User Alice clicks…`.
26. `do not` / `does not` is a switch on the action, not a separate block.
27. Red, green and navy stand in for "any colour name the profile defines".
28. A step pill is allowed in the subject slot of every claim host (check, if, repeat, clause) and prints without brackets.
29. `within` on a count is a trailing piece of its own, not a field on the count.
30. There is one and/or joiner per level, so a mixed list needs a group (matches batch 31's "brackets decide").
31. An `else:` or `else if` line after an inline if is flagged as a save error; two consumer-feature examples that did this are renamed "(refused)".
32. The repeat count is a value slot; `until` and `while` can take `as`.
33. `is a <Type>` is a claim-only relation.
34. `any of` / `all of` are choices on the group block, not blocks of their own.
35. A value's type label is drawn faint when the text does not print that word (the type still applies).
36. The phrase menus list every verb, grouped the same way as the toolbox.

**One open question found, not decided:** `else` has two block shapes for the same text, the else mouth on the if block and a separate `else:` / `else if` line under it. Both print the same; one of them should probably go. For Dan.

## Deep review of the logic, the grammar, the lexicon and the blocks (03:45 to 04:30; Dan: "do another deep review of the logic, grammar, lexicon, and the blocks")

The lexicon and batch 31 were read again line by line, every block was listed with its slots and drop-downs, and one new check was written: **`uniq.mjs` builds about 7,000 small combinations of pieces, keeps the ones the grammar accepts (about 3,500), prints each, and reports any two different shapes that read as the same text.** It found real cases; each was fixed by a rule, not by patching the example. It now reports none, in an action, in a check's subject, inside a relation and in the claim slot. The checks are in `sandbox/grammar/checks/`.

**What was wrong, and the rule that fixed it:**

1. **The value-type lists had drifted apart.** Five hand-kept lists (the value block, the type word, "of", two menus, the toolbox) disagreed: the type word had no `rgb`, `us-date`, `iso-date` or `on-off`, although batch 36 says every variant converts both ways (`{{c}} hex`); "of" had ten words. *Rule:* one catalogue (`VCAT`) feeds every list (batch 32: one catalogue everywhere). Added from the locks: `eu-date` (batch 37 names US, European and ISO dates).
2. **A typed value could be built two ways.** `"order" key`, `3 times`, `2.5 float`, `{{row}} element` each had two shapes: a value block with that type chosen, or a plain value followed by the type-word block. *Rule:* a value block holds one written form (quotes, a bare number, true / false, a date, a colour, a pattern, a reference, a sealed slot, an expression) and never prints a type word; a type word is always its own block after it. The block now shows the same marks as the text (`{{ }}`, `/ /`, `( )`).
3. **A filter after a wrapper read the same as the filter inside it.** `the 2nd Row containing "A"` came from "2nd of the Rows containing A" and from "the 2nd Row, if it contains A"; the same for some / all / no and for count of. One example (`List with the 1st Item equaling "missing"`) relied on the second reading. *Rule (batch 19: an ordinal wraps everything after it, no partial wrap):* nothing but a list neighbour can follow a position, a quantifier or count of; filters go inside. To filter the result, put the wrapper in a group, and the parentheses print: `(2nd Row) containing "A"`. The example now uses the locked pick form: `List with an Item #1 equaling "missing"`.
4. **A bare number could be a name.** `5 Row` (a number value before a type) clashed with a count. *Rule (lexicon 3):* the name before a type is quoted text, a pattern or a reference; a bare number, date, colour or true / false there is refused.
5. **A value before a count printed as one thing** (`the {{x}} 3 Rows`). *Rule (batch 31, one printed order):* a name comes after the count and the states, so a value followed by a count starts a new list item: `{{x}} and '3 Rows'`.
6. **"A plural means all" held in two blocks out of four.** `ensure all the Rows are checked`, but `repeat until the Rows are checked`, `…, and the Rows are checked`, and `ensure the checked Rows are visible`. *Rule (batch 31):* one test, used by every block that takes a claim (check, if, repeat until / while, each extra clause), and it looks past front states and a name; each of those blocks shows the same all / some / no drop-down.
7. **`every 2nd` was a free choice on the position**, so `for every 2nd Cell` could mean two things, and `for any` lost its word. *Rule (batch 27 with batch 31):* `every` only opens a `for`, and `every` right before an ordinal means every Nth; so a position that leads the set of `for every` is the every-Nth reading, and nowhere else. `click every 2nd Cell` is written `for every 2nd Cell: click it`. This replaces the earlier call "every Nth kept as a position form".
8. **`as` was on some steps only.** *Rule (batch 31: `as` on any line that hands something down):* every step that can end in a colon takes it: press, run flow / run scenario, wait and the plain verbs too (`run flow "login" as "session":`).
9. **`color`.** The lexicon writes the value type `color`; the page printed `colour`. The word is now `color` (prose still says colour).

**Judgment calls in this pass (Claude's, for Dan to confirm):**
37. A value block never prints a type word (item 2). The cost: `"order" key` is two blocks side by side instead of one.
38. `seconds` and `minutes` are variants of `duration`, so `5 seconds` is a number read as seconds, the way `3 times` is a number read as times.
39. `key` stays under `text`; `integer`, `float`, `count`, `times` and `regex` stay at the top level, as the lexicon lists them.
40. "of" takes every type word (`the hex of the Banner`), not a chosen few.
41. A filter on a wrapper's result needs a group (item 3); the group prints `(2nd Row)`, without "the".
42. A name can be quoted text, a pattern, a reference, a sealed slot or an expression (item 4).
43. Every Nth only as `for every 2nd …` (item 7).
44. `as` on every step with a colon (item 8), including `wait 5 seconds as "x":`, which is odd but follows the rule.
45. The value type is spelled `color` (item 9).
46. A group that does not change the reading (one item, or the whole list) prints no parentheses, so it reads the same as no group. It is counted as the same shape.

**Open questions found, not decided (for Dan):**
- **Two shapes of else** (from the pass before): the else mouth on the if, and a separate `else:` / `else if` line. Same text.
- **`all the Rows` and `all Rows`.** A bare plural subject shows `all` as a drop-down and prints `ensure all the Rows are checked`; the quantifier piece prints `ensure all Rows are checked`. Same meaning, two shapes, nearly the same text. One of them could go (for example, a bare plural in a claim becomes the `all` piece).
- **`for no`.** Batch 28 locked `for every`, `for any`, `for no`; batches 29 and 31 name only `for every` and `for any`. The page still offers `for no`.
- **`is` with a value.** Batch 36's examples say `the Banner is about navy`, `the Price is about $10`, `is exactly 10:05`; the lexicon says a value is compared with `equals` and `is` takes a state or a type. The page prints `equals about navy`.
- **Articles in lists and groups.** A list drops "the" (`click '2nd Row' and Cell`), and so does a group (`(2nd Row)`), while the position block still shows "the".

**Checks after this pass:** 72 locked sentences with exact text, 0 mismatches; all 663 examples pass the grammar's own check; nothing offered is refused; nothing accepted is missing from the menus; no two shapes read the same; every earlier check script passes; example readings changed only where listed above.

## One model, and the verb-form study (04:35 to 05:30; Dan: "make all judgment calls yourself … approach from a mathematical perspective"; and 04:40: "investigate whether using different verb tenses could reduce ambiguity …")

Two papers hold the result; this section only points to them and says what they replace above.

- **`docs/research/grammar-model.md`**: the grammar as one table and one reading of a chain, the order of the work, where a filter belongs, normal forms, steps, the 18 decisions made with the lock each rests on, the checks, and how to add a block without changing a rule.
- **`docs/research/verb-forms-and-precedence.md`**: the study Dan asked for. Verb form should not carry order of operations (it would fight how English reads, and batch 26); placement already does, and `#` now covers ranges and "from last". Verb form does help nesting: a nested thing with two or more filters writes them as that-clauses, which removes every parenthesis two things deep (8 of 20 cases before, 0 now).

**The five open questions above are closed** (Claude's calls, held, for Dan to lock or change):
- Two shapes of else: one. `else:` and `else if` are lines of their own; the else mouth is gone.
- `all the Rows` and `all Rows`: one. A plural subject of a claim goes inside the `all` piece and prints `all Rows`.
- `for no`: kept (batch 28, never replaced).
- `is` with a value: refused; `equals` compares values (lexicon 5).
- Articles: one rule; a block never shows one; a group's inside reads like any slot (`(the 2nd Row) containing "A"`).

**Earlier calls replaced by this pass:** 7 of the deep review (every Nth: now a position leading any `for`, not only `for every`); 41 (the group now prints "the" inside); 46 (unchanged, now by rule); the "plural means all" drop-down of item 6 (now the `all` piece).

**Checks after this pass** (scripts in `sandbox/grammar/checks/`): 79 locked sentences, 0 mismatches; no two shapes read the same in about 3,600 accepted small shapes and in 1,192 nested trees; all 680 examples pass the grammar's reading; nothing offered is refused; nothing accepted is missing from a menu; every earlier check script passes. Example texts changed in six places, each listed in the papers (the stray "and" in `the Cell number greater than 5` is gone; nested doubles use that-clauses; `all Rows`; the inline else example).
