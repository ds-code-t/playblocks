# Open items: Dan's decisions

Dan's rulings on `docs/review/2026-12-24-open-items-triage.md`, one heading per review chat. They are binding for the later chats. `L706` is line 706 of `docs/open-items.md` at `798e0ee`, as on the triage page.

## Category 0: the cornerstones

### What is settled now, and what waits

**Dan's direction, by voice, 2027-01-01.** He wants a working copy of PlayBlocks first.

- **Settled now, the core:** what would have to be taken back and thought over again if it changed later, and what a project needs as its basic minimum. By name: the grammar with its verbs, the how-many words, what a step asserts without saying so, how settings are given, that everything can be overridden, and the guiding principles.
- **Waits:** what is not needed right now and adds to the core without changing it, such as the caching block.
- **Three piles** (Dan, the same day), for order more than anything else:
  1. **Core, built now.**
  2. **Core, later:** it belongs to the core, but adds work, and coming later it breaks nothing.
  3. **Experimental:** extras such as the caching block, also where part of one is there on main. They are left out of the main documentation, of the consumer projects and of what they are told.
- **The sort** of all that is ruled and all that is open is in `2027-01-01-piles.md`. It is the chat's, for Dan to correct.
- **What waits stands in no menu, by a tag in the grammar** (Dan, 2027-01-01). The tag is part of the one source, and the editor only reads it. Main has it for single words (`menus: false` of a tag, which `reserved` carries, `src/backbone/definitions.ts`). **A whole phrase carries it in the same way as a word** (Dan, the same day), which it can't on main. Follow-up work: code: the tag on a form of the grammar, read by the menus; tests.
- **Not ruled:** whether such a line is refused when it is typed by hand, and whether a line that meets something from the second pile is refused for now (the chat's recommendation for the second).

### 0.1 When a check cannot be sure

**Part 1, the place is missing: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** a check that something is absent still passes when the place it looks in is not there (`ensure no Button in the "Contcat" Section`). It gives a warning, never a hard failure, and the warning can be overridden.
- **Why:** failing would mean guessing what the writer had in mind, which PlayBlocks does not do. Whoever wants to know that the place is there writes a separate check for it.
- **Against the triage lean:** (b), stopping, is turned down.
- **The override** (Dan, by voice, 2026-12-25): the usual way, nothing special to this warning. So it is an ordinary setting like `namedFallback` and `emptyEvery`: warn by default, or an error, or silent; set on the root profile, in a named profile, for one run, or on any block down to one step, and pinned like any other. Its name is not chosen.
- **Read from it by the chat, for Dan to correct:** `if` and `wait for` ask the same question and follow the same rule: the answer stays as it is, with the warning.
- **Settles:** L547 and L706 keep their answer, and so do L627 and L777. L626 did too, until 0.2 part 6 rewrote it. The missing-place half of A1, B5, D6, E6, F4 and K4 stays as built.
- **Not closed by it:** bugs L2643, L2720 and L2766, which (b) was expected to close, stay open for chat N.
- **Follow-up work:** code and tests: the warning on every such line (L706: the Button line says nothing today, the email line warns), and the setting (none covers this warning today: `src/lexicon/evaluate.ts` always gives it).
- **Principle wording:** none changed by this ruling. The reworded "Never guess" line ("No" is an answer where nothing is in doubt; L1539, L1566) is not yet put to Dan.

**Part 2, whether a person can see it cannot be told: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** keep as built. Words whose background cannot be told (on a photo, a gradient) count as visible, even where they may be camouflaged.
- **Why:** it is an edge case, and too complex to be worth handling.
- **Against:** (c), stopping on doubtful sight, is turned down.
- **Settles:** L538, L2329 and L2330 as built, and with them the doubtful-sight half of C1 and F4.
- **Not touched by it:** words in the very colour of a plain box behind them still count as not there (L1137); that stays with C1.
- **Follow-up work:** none in code.
- **Principle wording:** that doubtful sight counts as seen is written in no principle. Dan has not been asked for a line that says so.

### 0.2 How many

**Part 1, the words an action takes: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** there are four: `the`, `the only`, `every` and `any`. Of these words only `the only` takes a number of its own (`the only 2`); a number elsewhere makes groups (part 3).
  - `the only`: exactly that many, or the step stops.
  - `every`: all of them, and it needs at least one (the setting `emptyEvery` changes that).
  - `any`: all there are, and none is fine.
  - `the`: the first that fits (part 2).
- **Place words are separate** (part 3): `the 2nd`, `the last`, `the first 2`.
- **`a` has a meaning of its own** (Dan, by voice, 2026-12-28): one that works, part 22. It takes the place of what Dan ruled on 2026-12-25, that `a` is only a filler as `the` is.
- **A plain number** (`click the 2 Checkboxes`): see part 3.
- **Why:** the Blockly editor offers the choices, so they can be few and fixed.
- **Settles:** the open question of L873. The half of L22 on `a` is settled by part 22. `the first 2` still wants two (L42, L376).
- **Follow-up work:** code, the grammar's definitions, generated docs, tests and examples: the meaning of `a` (part 22).
- **Principle wording:** none changed.

**Part 2, what `the` does where two fit: decided** (Dan, by voice, 2026-12-25)

- **Ruling:** `the` is the first that fits. One or twenty makes no difference; it is an error only where there is none.
- **`the` is only a spacer** (Dan, 2026-12-25): it carries no meaning of its own. Where no how-many word and no place word is written, the default is the first match.
- **Overrides:** L22 as a whole (the recommendation of 2026-12-21, exactly one) and the triage lean; held call 49 stands.
- **Settles:** the stops where two fit `the` go (L871, L872, L1306, and those in B5, B7 and F1). Two rows that both fit (L1345) give the first, on a page of plain boxes as in a table.
- **Read from it by the chat, for Dan to correct:**
  - It holds in a check as in an action: `ensure the "Save" Button is visible` asks the first one.
- **Follow-up work:** code, the note on `the` in the grammar, generated docs, tests and examples.
- **Principle wording:** none changed. "Never guess" says that finding again "never takes the first fit"; that is about a kept thing (0.5), not about `the`.

**Part 3, place words, numbers, lists and ranges: decided** (Dan, 2026-12-25)

- **One rule:** a number makes groups of that size, and a place word picks a group. With no number a group is one thing; with no place word it is the first group.
  - Of 6 Checkboxes, `the 2nd Checkbox` is 2, `the first 2 Checkboxes` is 1 and 2, `the 3rd 2 Checkboxes` is 5 and 6.
- **An incomplete group is no match:** of 5 Checkboxes, `the 3rd 2 Checkboxes` fails as any missing thing does.
- **`last` counts its groups backwards, from the last thing:** of 5 Checkboxes, `the last 2 Checkboxes` is 4 and 5.
- **A list picks several groups:** `the (2nd, and 4th) Checkboxes`; of 8, `the (1st, and 3rd) 2 Checkboxes` is 1, 2, 5 and 6.
  - **It is written as every other list** (Dan, by voice, 2026-12-29), with parentheses and a comma after each item but the last (parts 14 and 21), so that the list rule has no exception. With three: `the (1st, 3rd, and 5th) Checkboxes`.
  - Refused: `the 2nd and 4th Checkboxes`. As built neither form reads, so no line already written changes.
  - Where one of them is missing, the step fails and acts on none of them.
  - What two of them share is acted on once: of 3 Checkboxes, `click the (first, and last) 2 Checkboxes` clicks 1, 2 and 3.
- **`through` is the word for a range**, both ends included, and takes the place of `to` in every range: `the 2nd through 4th Checkboxes`, `the 2nd through last Checkboxes`.
- **`the 2nd to last Checkbox` is the one before the last**, as in everyday English: 7 of 8.
- **Only `last` and `to last` count backwards** (Dan, by voice, 2026-12-27): `to last` takes the place of `from last`, which goes, and there is no other wording for it. It is said of the whole range it ends: of 8, `the 2nd through 4th to last Checkboxes` is 7, 6 and 5.
- **What is counted backwards is acted on in that order:** `click every 3rd to last Checkbox` clicks 6, then 3.
- **Unusual forms** (`the 3rd 2 Checkboxes`) are allowed when written, and the editor does not suggest them.
- **Why:** one rule with no exceptions, clean in the logic, comes before keeping a writer from an odd line.
- **Settles:** L42 and L376 as built: `the first 2` wants two. The range `the 2nd to last` of L376 goes, with every range written with `to`.
- **Read from it by the chat, for Dan to correct:** `click the 2 Checkboxes` is the first group, 1 and 2.
- **Follow-up work:** code, the grammar's place words (`to` as a range, `through`, `from last` to `to last`, the list of places), a message for `the 2nd and 4th` that offers the list, the editor's menus, generated docs, tests and examples.
- **Principle wording:** none changed.

**Part 4, one selection logic: decided** (Dan, 2026-12-25)

- **A selection is a set:** each thing is in it once, however many ways the wording reaches it.
  - Things are compared by themselves, not by their text: two Checkboxes both called "Yes" are two.
  - It holds for one selection, not for repeated steps or the rounds of a loop: `click the "Add" Button, then click the "Add" Button` clicks twice, and `for every Row:` does its steps for each Row, even where two rounds reach the same Button.
- **A list acts in the order it is written:** `click the (4th, and 2nd) Checkboxes` clicks 4, then 2. A repeat is skipped.
- **The same logic everywhere the context reaches:** frames, frames of another site, closed shadow roots, and what is selected in an app, on a desktop or on any other platform, not only a page.
- **One part of its own:** the rules for place words, numbers and ranges (part 3) are one encapsulated selection logic, the same in an action, a check, a condition and a context. The how-many words belong to it as well (part 9).
- **Settles:** the general form of "acted on once" in part 3.
- **How it goes inside:** by the order of the words (part 5), not in a fixed order. It only reports what is missing; the words round it say what that means (part 6).
- **Follow-up work:** code: one selection part that every surface and every kind of phrase uses, with tests on plain inputs.
- **Principle wording:** none changed. It follows `AGENTS.md` 21 (a core takes generic inputs) and 25 (one master).

**Part 5, the order words narrow in: decided** (Dan, 2026-12-25)

- **Ruling:** start at the noun and go right to left, each word narrowing what stands to its right.
  - `the 4th checked Checkbox`: the checked ones, then the 4th of those; it may be the 6th on the page.
  - `the checked 4th Checkbox`: the 4th on the page, and only if it is checked.
  - `the 3rd 2 Checkboxes`: groups of two, then the 3rd group.
- **What Dan asks of it:** source first and elegant, and intuitive to build in the Blockly editor, above all for close pairs such as the first two.
- **In the editor** (Dan, by voice):
  - Right-click a piece and choose a state, and the word goes directly in front of that piece: on `Checkbox` it gives `4th checked Checkbox`, on `4th` it gives `checked 4th Checkbox`.
  - Dragging a piece into its place works as well.
  - Both edit the same thing and are always in step: the menu shows as ticked what is there, whichever way it came.
  - The grammar comes first: the stored text is the state, and the editor shows what it says.
- **A state before the noun and after `that is` both stay** (Dan, by voice, 2026-12-27): `the checked Checkbox` and `the Checkbox that is checked` are one word in two positions and mean the same, so neither is a duplicate or an exception.
  - No form is marked as preferred. Before the noun it reads `checked`, after it `that is checked`. The person picks the state and where it goes; the editor writes `that is` (part 13).
  - Why: `that` turns any check into a filter, so refusing a single state after it would be the exception. `that is checked or disabled` and `that is not checked` have no form before the noun.
- **A state after `that`, with a place word** (Dan, 2026-12-27): `the 4th Checkbox that is checked` is the 4th of the checked ones, the same as `the 4th checked Checkbox`. So it is as built. The 4th only if it is checked is `the checked 4th Checkbox`.
- **Not covered yet:** whether everything else after the noun narrows before the place word picks (`the 4th Button containing "Save"`, `the 4th Checkbox in the "A" Section`), as it does as built; and which noun `that` belongs to where nobody nested blocks (a typed line).
- **Follow-up work:** code: the grammar takes a state after a place word but not before it (`noun.core`), and the reading keeps the states and the place apart, without their order. Then the editor: each word in front of the noun a piece of its own (a state shares the type's menu as built), the right-click menu on each, generated docs, tests and examples.
- **Principle wording:** none changed. The editor half follows `AGENTS.md` 13, 14 and 25; the two places of a state follow "A form is the same word in another position" (`docs/principles.md`).

**Part 6, what a missing thing means: decided** (Dan, 2026-12-25)

- **Ruling:** the verb decides, in a check and in an `if` alike.
  - `is displayed` asks whether the thing is there. With no 4th Checkbox, `if the 4th Checkbox is displayed, …` is a no, and the test goes on.
  - `is checked` takes it that the thing is there. With no 4th Checkbox, `if the 4th Checkbox is checked, …` fails.
- **Rewrites:** L175, L557 and L626, by which a missing thing is a no in an `if`, whatever the line asks of it.
- **Read from it by the chat, for Dan to correct:** the words that ask whether it is there are `is displayed`, `is visible`, `exists`, their opposites and `is hidden`; every other state and comparison takes it as there, with `not` too (`is not checked`).
- **Beside 0.1 part 1:** that one is about a missing *place* where a line asks that something is absent (`if no Button in the "Contcat" Section, …`): it holds, with the warning. This one is about a missing *thing* a line says something of. For Dan, not settled here:
  - `if the "Save" Button in the "Contcat" Section is checked, …`: the thing is missing because its place is. By this part it fails; 0.1 part 1 says that a missing place never fails, but of a line that asks for absence.
  - `if the "Save" Button in the "Contcat" Section is displayed, …` is a no. Whether it warns of the missing place, as 0.1 part 1 has it, is not said.
- **Follow-up work:** code, generated docs, tests and examples: which words ask whether a thing is there, stated once on their definitions.
- **Principle wording:** none changed. "An empty set is a value (false), never an error by itself. The step that uses it decides" (Never guess) fits it.

**Part 7, a how-many word in a check or a condition, with none there: decided** (Dan, by voice, 2026-12-29)

- **Ruling:** `every` needs at least one there, in a click, in an `ensure` and in an `if`. The words that count only say how many pass, so with none there they simply have an answer.

| With no Checkbox on the page | What happens |
|---|---|
| `if every Checkbox is checked, click the "Go" Button` | fails |
| `if at least 1 Checkbox is checked, click the "Go" Button` | a no: the click is skipped |
| `if at most 3 Checkboxes are checked, click the "Go" Button` | a yes: it clicks |
| `click at least 1 Checkbox` | fails, since fewer than 1 got the click |

- With Checkboxes there and not all of them checked, `if every Checkbox is checked, …` is a no, and the rest is skipped.
- It is a default that can be changed, as with every other (Dan). For `every` there is the setting `emptyEvery`.
- **Why `every` fails:** a wrong name would go unseen. With `at most` it can, and that is fine with Dan, as the line does what it says.
- `any` does not stand in a check or an `if` (part 27), and `some` goes (part 10).
- **Principle wording:** none changed.


**Part 8, a plural with no how-many word: decided** (Dan, 2026-12-26)

- **Ruling:** a plural takes all there are, and needs at least two: `click the Checkboxes` clicks them all, and fails with one or with none. `every` takes one as well, and `any` takes none too.
- **Only where no number and no place word is written** (Dan agrees). Those already say which ones: `click the (2nd, and 4th) Checkboxes` clicks 2 and 4, and `click the 2nd through 4th Checkboxes` clicks 2, 3 and 4.
- **The same for a value found in a text:** `save the emails in "{{note}}" as "x"` takes all there are, and fails with one email or with none.
- **What the message says when the number is wrong** (Dan): the count the line needed, and which how-many words would let other counts pass. For `click the Checkboxes` with one Checkbox: it needs at least two; `every` passes with one or more, `any` with none too.
- **Why none fails:** a wrong name would go unseen (`click the "Delete" Buttons` where the Button is called "Remove"). With `any` the writer says that none is fine.
- **Beside part 2:** the singular takes the first, the plural takes all; `the` adds nothing in either.
- **The failure is a default, not a fixed rule:** Dan holds that everything can be overridden but for some core grammar logic (`AGENTS.md` 22). How this one is overridden is open; only `every` has a setting for none today (`emptyEvery`).
- **Rewrites:** L1929 (an action took no plural alone). **Confirms** L1488 and L1923, by which a plural wants two.
- **Read from it by the chat, for Dan to correct:** it holds for a save, an action, a loop and a context (`for the Rows, …`). In a check or a condition it waits with part 7.
- **Follow-up work:** code, the messages for a wrong number, the override once it is settled, generated docs, tests and examples.
- **Principle wording:** none changed.

**Part 9, every word in front of the noun is a filter: decided** (Dan, 2026-12-26)

- **Ruling:** each word takes a set and hands back a set. It may also say how many it expects. Only what the first how-many word of the phrase expects goes along with the set, for the word that uses it (`click`) to check; the others only filter (part 15).
  - `checked` keeps the checked ones and expects nothing.
  - `2nd` keeps the 2nd and expects one.
  - `every 2nd` keeps the 2nd, 4th, 6th and so on, and expects at least one.
  - `any 2nd` keeps the same and expects nothing.
- **A how-many word modifies the place word,** and that is `1st` where none is written. So `every Checkbox` is every 1st: all of them.
- **`every 2nd` is one filter, not two, and not a loop** that finds one at a time (Dan: "very important"). `click every 2nd Checkbox` of 8 clicks 2, 4, 6 and 8: the set is made first, then used.
- **Why:** elegant and simple under the hood, with no logic apart for the how-many words.
- **With part 6:** where the expectation is not met, the word that uses the set says what it means: `click` fails, `is displayed` is a no.
- **One rule for every how-many word, and for none** (Dan agrees): it says two things of its place word, whether it repeats and what has to be true of the result.
  - None written: does not repeat; the result is there.
  - `every`: repeats; at least one is there.
  - `any`: repeats; nothing has to be true.
  - None written, before a plural with no number and no place word: repeats; at least two are there (part 8).
  - `only 4`: repeats; exactly four are there. It fails with 3 and with 5.
  - `at least 3`: repeats; three or more are there. `click at least 3 Checkboxes` of 8 clicks all 8.
  - A new how-many word is one more such row, with no code of its own.
- **What a number means** (Dan agrees, 2026-12-27): after a how-many word it is only the count that is fine (`only 3`, `at least 3`). By itself it is the size of a group (part 3): `click the 3 Checkboxes` of 8 clicks 1, 2 and 3.
- **A plural that comes with a number or a place word does not repeat:** `the 2 Checkboxes` is the first two, since the number is what makes it plural.
- **One identical, reusable logic** (Dan): the words chain by the same rule however odd it sounds (`click the only 3 2nd Checkboxes`). Nothing is refused for that; whether to write it is left to the user.
  - **`click the only 3 2nd Checkboxes`** (Dan agrees, 2026-12-27): `only 3` is said of the 2nd ones, as any how-many word is of its place word. With 6 or 7 Checkboxes it clicks 2, 4 and 6; with 8 it fails, since there is a fourth.
  - **An edge case of Dan's:** `click the only 3 every 2nd Checkboxes` passes with 6 or 7 Checkboxes and fails with fewer than 6 or more than 7. `every 2nd` hands on 2, 4 and 6, and `only 3` sees just those; with 8 there is a fourth, with 5 there are two.
  - **`click any every 2nd Checkbox`** with one Checkbox passes and clicks nothing: `any` is first and none is fine, and `every` behind it only filters (part 15).
- **How it picks: one picker, by position** (Dan agrees, 2026-12-27):
  - The things found are a list in order, and the picker keeps places of it; no pairs are made. For a place n: the one at n, or, where the how-many word repeats, each whose place n divides. `last` and `to last` count backwards from the last one.
  - A range asks for the places between its two ends. A bare number numbers the groups in place of the things.
  - States and `in the "Orders" Table` filter before the pick, as they do now.
  - The short way that simple lines take and the full one share this picker, so the logic is written once.
  - `any 2nd` repeats as `every 2nd` does: of 8, it is 2, 4, 6 and 8 (today only the 2nd).
- **Open:** how what has to be true is overridden.
- **Follow-up work:** code: one picker in place of `pickPosition` and `everyNth` (`src/lexicon/evaluate.ts`) and `atPlace` (`src/element-types/description.ts`, asked by `src/snapshot/query.ts` and `src/steps/finder.ts`); the place, the states and the how-many words as one kind of filter on their definitions, the expectation kept with the set, tests on plain inputs. As built, `every`, the place and the states are read into separate fields.
- **Principle wording:** none changed. It follows `AGENTS.md` 22 (a definition is a function) and `docs/principles.md`, "The program is the design" (special cases are combinations of general blocks).

**Part 10, three how-many words go: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** `some`, `more than` and `fewer than` go as how-many words, since each says what another already does. Written instead:
  - for `some`: `at least 1 Checkbox`
  - for `more than 3`: `at least 4 Checkboxes`
  - for `fewer than 3`: `at most 2 Checkboxes`
- **Confirmed** (Dan, by voice, 2026-12-28): `ensure more than 3 Rows are displayed` is refused, and written `ensure at least 4 Rows are displayed`. `ensure fewer than 6 Rows are displayed` is refused, and written `ensure at most 5 Rows are displayed`. Things come in whole numbers, so the two can never differ.
- **`greater than` and `less than` stay, for comparing a value** (Dan, by voice, 2026-12-28). A value can fall in between: with 9.5 in the Cell, `ensure the number in the Cell is greater than 9` passes and `… is at least 10` fails.
- **To compare how many there are with a value, the member `count` is used** (Dan, by voice, 2026-12-28): `ensure the Cells' count is greater than {{n}}` takes the place of `more than {{n}} Cells`. `count` goes with a value type as with an element type: part 35.
- **With a saved number, a sum inside the reference says the same as well** (Dan, by voice, 2026-12-28), in an assertion and in a filter:
  - more than `n`: `ensure at least {{(n + 1)}} Cells are displayed`, `click every Row with at least {{(n + 1)}} Cells`
  - fewer than `n`: `ensure at most {{(n - 1)}} Cells are displayed`
  - One reference inside another, as Dan put it: `{{({{n}} + 1)}}`
- **A reference is resolved in place** (Dan, by voice, 2026-12-28): with 3 saved as `n`, `at least {{n}}` sees only the number 3, and works as `at least 3` does.
- **The number is a slot of its own** (Dan, by voice, 2026-12-28), one and the same for every how-many word that takes a number: `at least`, `at most`, `exactly`, `the only`.
  - `at least` is built with a number inside it. That number can be swapped for a reference, and `at least` stays as it is.
  - The slot says what it accepts, so a reference there is expected to give a number.
- **A sum in a reference works as built:** `ensure {{(n + 1)}} is 4` and `ensure {{({{n}} + 1)}} is 4`, with 3 saved as `n`. It stands in parentheses; `{{n + 1}}` is refused, and the message says so. Where `n` is the text "3", `{{(n + 1)}}` fails and `{{({{n}} + 1)}}` works.
- **As built:** the line with `count` runs, with `less than` as well. `is more than 3` and `is fewer than 3` are refused already. In a filter no way was found to compare a count with a value by its member: `click every Row whose Cells' count is greater than {{n}}` does not read.
- **As built, `at least {{n}}`** works in part. The grammar has no place for a reference after `at least`, `at most` or `exactly`. When a line does not read, its bare references are filled in and it is read again (`readFilled` in `src/steps/slots.ts`), before any of its phrases runs.
  - Saved by an earlier step, it works: `ensure at least {{n}} Cells are displayed`, the same with a sum, and in a filter.
  - Saved earlier in the same line, it is refused: `save 3 as "n", ensure at least {{n}} Cells are displayed`
  - Where `n` already holds 3, `save 9 as "n", ensure at least {{n}} Cells are displayed` passes with 5 Cells: it takes the old 3, and says nothing.
  - The check before a run (`playblocks check`) refuses it always, since nothing is filled in there.
- **Open, with Dan:** the full list of how-many words, and the forms each takes in the middle of a longer line (`all`, `exactly 3`; part 26 has `exactly` in an assertion and in an action). A count in the middle only filters (part 15).
- **Follow-up work:** code, the grammar's definitions, generated docs, tests and examples. The message for a refused `more than 3` offers `at least 4`, and for `fewer than 6` offers `at most 5`. The number after `at least`, `at most` and `exactly` takes a reference in the grammar itself: one place (`order.count`), and it reads with no conflict (tried in a copy). The value is then looked up when its phrase runs, which was not tried.
  - A bug as built, to be mended with it: a value saved earlier in the same line is not seen there. Where an older one stands under the name, the old one is used and nothing says so (`save 9 as "n", ensure at least {{n}} Cells are displayed`, above).
  - In the editor: the number as a block inside the how-many word's, to be swapped for a reference, made from the grammar's slot. As built `at least 3 Checkboxes` stands whole in the menu of element types, and so does `the only 3 Checkboxes`; a line with `at least {{n}}` is no blocks at all, only a text.
- **A saved number right before an element type** is written with its kind, and a saved name in double quotes: part 33.
- **Principle wording:** none changed. It follows "There is one way to write each thing".

**Part 11, a context phrase in front: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** what a context names is selected by the same logic as what a step acts on. A context phrase of its own makes its own set, and the phrase after it works on that set.
- **The phrase after it holds in each of them:** `in every 3rd "Contact" Section, click at least 3 Checkboxes`
  - The first phrase fails where there is no 3rd "Contact" Section.
  - The second fails where even one of the Sections found has fewer than 3 Checkboxes.
- **In each one in turn, nothing counted ahead** (Dan agrees, 2026-12-27): the first phrase makes its set, then the next phrase is done in each of that set, one after the other. So the 3rd Section may already be clicked when the 6th fails.
  - **Why:** it follows from the first phrase making the set and the second acting on it; and a click in one Section can change what is in the next, so a count taken before would not hold.
- **With `a`,** the phrase after it is done in one of them: part 23.
- **With `any`: parked by Dan** (2026-12-27), to come back to soon, once the forms of the how-many words are settled. Not binding until then. What Dan had said yes to: `in any 3rd "Contact" Section, click at least 3 Checkboxes`
  - Where there is no 3rd Section, the first phrase accepts that: the step passes and clicks nothing.
  - Each Section it does find still needs its own 3, or the step fails.
- **Open, parked by Dan** (2026-12-28): one phrase with no comma, `click the 1st Checkbox in every "Contact" Section`. See the note on looking at the how-many words again, after part 37.
- **Follow-up work:** code: a context uses the one picker of part 9; tests.
- **Principle wording:** none changed.

**Part 12, the grammar is the one source and the editor has no rules of its own: decided** (Dan, by voice, 2026-12-27)

- **Ruling, a hard rule:** the grammar comes first and is the single source. The editor offers and builds exactly what the grammar's templates allow. Wording, order and suggestions are never decided in the editor.
- **Where a reference leaves something unknown,** more can be built than is suggested, with a warning (part 30).
- **Order of work:** the grammar is agreed first. After that comes a deep investigation of the whole editor, and a correction wherever it does not reflect the grammar.
- **Major violation, as built** (`src/workbench/site/sentence.js`, lines at `db03d781c`). The words mostly come from the grammar; these do not:
  - Order (1864): `the`, place, name and type are joined in a fixed order, with no slot for a state. The menus could not build `the checked 4th Checkbox` even once the grammar reads it (part 5).
  - What is offered (1867-1870, 2006): the editor's own list of a place, a name and a type. Right-clicking a `Checkbox` offers neither `checked Checkbox` nor `Checkbox that is checked`, though the grammar reads both.
  - How-many words: `the only 3 Checkboxes` is drawn as one lump in the type field, with no piece for `only 3`.
  - Places (228): `1st` to `5th` are typed in; the other place words come from the grammar.
  - `is` (211-213): put in front of each state by the editor, as in `is checked`.
  - `whose` (1873): the editor writes `whose label is "…"`; only the names of the members come from the grammar.
  - `then` and `:` (2497-2498): added by the editor's own test for a line that starts with `if`, `in` or `else`.
  - Lines to start from (2161-2164, 2664-2670): typed in, such as `click the "Save" Button`. The least serious, being examples.
- **Not fully looked at, for the investigation to cover:** the menu code of `sentence.js` was read and the rest of it only searched by pattern; so were `app.js`, `blocks.js`, `flowblocks.js`, `pills.js` and `defeditor.js`. The recorder, which writes steps too, was not checked. There may be more.
- **Open, with Dan:** part 3 has the editor not suggest unusual forms (`the 3rd 2 Checkboxes`), and a template says only what fits. How the grammar would say "reads, but is not suggested" is not settled.
- **Follow-up work:** later, once the grammar is agreed: the investigation, then the corrections, with tests. No code changes now.
- **Principle wording:** none changed. `AGENTS.md` 24 and 25 already say that the menus and editors read the one model. A line that names order and suggestions as well may be worth adding; Dan has not been asked.

**Part 13, `that` and parentheses are written by the editor, from the grammar: decided** (Dan, by voice, 2026-12-27)

- **`that` is never picked by a person.** They pick the check, and the grammar gives its form for the place it is put in, in the same way that `contains` becomes `containing`.
  - In a filter, `that` is written: `click the Checkbox that is checked`. A check with a filter form of its own takes that form, `click the Cell containing "A"` (part 17).
  - At the end, as an assertion, it is not: `ensure the Checkbox is checked`, `ensure the Cell contains "A"`
- **Nesting blocks sets the grouping,** and the text must mean what the blocks show. The line is written as plain text and read back; where it means something else than the blocks show, parentheses are written (part 17). A list always has them (part 14). The grammar tells whether it is, never the editor.
- **Example:** a Cell block with `contains "A"` and `contains "B"`, put inside a Row block.
  - Written as a list, since both are values of one check (part 14): `click the Row with a Cell containing ("A", and "B")`
  - Where the checks differ, parentheses go around the Cell and all that belongs to it: `click the Row with (a Cell containing "A" and that is enabled)`
  - Wrong: `click the Row with a Cell containing "A" and containing "B"`. After `and`, a filter goes back to the Row, so "B" is said of the Row.
- **It agrees, but for `and that`** (part 17), **with** what Dan held on 2026-12-11 (in the design notes of commits `8bdc2fc38` and `4d2f66027`, a page since deleted): a filter belongs to the nearest thing, `and` goes back up, `that` and parentheses are written by the blocks, and parentheses only where the meaning is otherwise.
- **Second major violation, as built** (`src/workbench/site/sentence.js`, lines at `ccff8bccf`):
  - The texts of the blocks are joined end to end (147-173), and no parentheses or `that` are ever added. The example above, made in the editor, gives the wrong line. It gives no warning, and the blocks go on showing "B" on the Cell.
  - The line is sent to the grammar only to ask whether it reads (1695-1723), not whether it means what the blocks show.
  - Read in the code, not clicked: what is added to a thing goes at the end of its text (1872). `containing …` added to the Button of `the Button in the "Main" Section` gives `the Button in the "Main" Section containing the "…" Text`, where it is said of the Section.
- **What is there to build on:** the grammar's own writer (`src/backbone/write.ts` 742) writes a reading as text, reads it back and refuses a line that means something else. It does not then try parentheses, and the editor does not use it.
- **Which form a filter takes after the noun** is said by part 17: `the Cell containing "A"`. The editor has nothing to choose.
- **Follow-up work:** with the editor work of part 12, later: code, tests and generated docs.
- **Principle wording:** none changed. It follows `AGENTS.md` 24 and 25.

**Part 14, a list is written in parentheses: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** a list has parentheses of its own, in general and not only inside a filter. Saying it outright comes before working around an ambiguity. The editor writes them. Each item but the last has a comma after it (part 21).
  - Values: `click the Row with a Cell containing ("A", and "B")`
  - With a thing in it: `click the Row containing ("A", and the Checkbox)`
- **At the end of an assertion too** (Dan, by voice, 2026-12-28): `ensure the Cell contains ("A", and "B")`. `ensure the Cell contains "A" and "B"` is refused.
- **It follows for states;** Dan was not asked about them by themselves:
  - `ensure the Row is (checked, and enabled)`, and `is checked and enabled` is refused.
  - In a filter: `click the Row with a Cell that is (enabled, and displayed)`, and `that is enabled and displayed` is refused.
- **Two checks on one thing are a list too** (Dan, by voice, 2026-12-28): `ensure the Cell (is displayed, and contains "A")`.
  - `ensure the Cell is displayed and contains "A"` is refused. As built it reads, and the list reads without its comma only.
- **A list can be a whole selection by itself,** as what a step acts on.
- **What a step acts on is written as a list too** (Dan, by voice, 2026-12-28): `click (the "Save" Button, and the "Cancel" Button)`.
  - `click the "Save" Button and the "Cancel" Button` is refused: it looks like two phrases.
  - Two actions are no list: `click the "Save" Button, click the "Cancel" Button`. Each has its own `click`.
  - It follows for `or`, and for each thing an action takes: `drag the "A" Row to (the "B" Section, and the "C" Section)`.
- **The long way stays too** (Dan, by voice, 2026-12-27): the comparing word may be written again for each value, also where a list would be shorter. These two mean the same, and both are allowed:
  - `click every Row with a Cell containing ("A", and "B")`
  - `click every Row with (a Cell containing "A" and containing "B")`
  - Dan's reason: any word can be a template reference, so whoever writes the line cannot know whether it comes out as `containing` twice, or as `containing` and `starting with`, which no list can say.
- **After a comma with no parentheses, the next part is complete** (Dan, by voice, 2026-12-28). If it is only a thing, it belongs in a list.
  - Refused: `click the "Save" Button, and the "Cancel" Button`. One knows that it is a click only by looking back. In a list `click` carries forward (part 20), and the parentheses show how far.
  - Dan was shown why: `drag the "A" Row to the "B" Section, and the "C" Section` could mean either end of the drag.
  - Refused: `ensure the "A" Row is checked, and the "B" Row`. Written: `ensure (the "A" Row, and the "B" Row) are checked`.
  - Stays: `ensure the "A" Row is checked, and the "B" Row is enabled`. The second part has its own thing and its own check. The same after `if`. With `or` it is a list in parentheses: part 31.
  - Stays: `click the "Save" Button, click the "Cancel" Button`, and with `, and` between them.
  - As built the refused lines are refused, and those that stay read.
- **Two whole steps have a comma between them** (Dan, 2026-12-28): `click the "A" Button, and click the "B" Button`, or the comma alone.
  - Refused: `click the "A" Button and click the "B" Button`. As built it reads.
  - With `or`, and for `and` in a list of steps, see part 31.
- **Open, with Dan:** what else is joined by `and` or `or` with no parentheses.
  - What a step is given: `open a new Browser having "Device" set to "iPhone 13" and "Locale" set to "fr-FR"`
- **A how-many word with `of` in front of a list** (Dan, by voice, 2026-12-28): `at least`, `at most` and `exactly`, for values and for things.
  - `ensure the Row contains at least 2 of ("A", "B", and "C")`
  - `click every Row containing exactly 2 of ("A", "B", and "C")`
  - `ensure at least 2 of (the "A" Row, the "B" Row, and the "C" Row) are checked`
  - What stands before the how-many word carries forward to every item (part 20): `contains "A"`, `contains "B"`, `contains "C"`. The how-many word is not carried. It counts how many of them are true, as it does everywhere else.
  - So the three lists differ in the last step only: `("A", "B", and "C")` needs all, `("A", "B", or "C")` needs one, `at least 2 of ("A", "B", and "C")` needs two.
  - `at least 1 of ("A", and "B")` and `("A", or "B")` always mean the same, and both stay: they are two ways of building it (part 19), and in the first the 1 can be changed to a 2.
  - An item that is a list, or has a how-many word of its own, counts as one. That is as built; Dan was not asked.
  - **The list always has `and`** (Dan, by voice, 2026-12-28): `at least 2 of ("A", "B", or "C")` is refused. `at least 2` says that two are needed, and `or` sounds as if one is enough. As built it reads, and means the same as with `and`.
  - Where a reference holds the how-many word, `{{howMany}} ("A", "B", or "C")`, part 30 applies.
  - `any of` goes by part 27, and `some of` with the word `some` (part 10). `all of` and `none of` are for the review of part 16.
  - As built all this reads and runs, with a list that has no commas. `is greater than at least 2 of (5, 8, and 20)` is refused, and so is `of` after `equals` and `starts with`.
- **Without `of`, a how-many word in front of a list that counts what is found: still parked by Dan** (2026-12-27): `ensure at least 3 (Buttons, or Checkboxes) exist`. Background, not a ruling: Dan sees `every` and `any` standing in front of a list too; one flat list, counted over the whole mix, is the likely default. A word `each`, for a count of each kind, was floated and may be overcomplicating things.
- **As built:** inside a filter a list of values reads only with parentheses. At the end of an assertion, and as what a step acts on, a list reads without them as well, and so do states. In front of a list, `every` and `any` are refused (`click every (Button and Checkbox)`).
- **Follow-up work:** code: the grammar as ruled, with a message that offers the list in parentheses. `of` and its list after every comparing word, `greater than` among them; in a copy of the grammar this and the commas made no conflict. In the editor work of part 12, later: "turn into a list" in the right-click menu of a value or a thing, with `and` or `or` to choose and each item a piece of its own; as built there is no such choice, and a list opens as one fixed text. Then the lines already written, by a rough count: about 30 with a list of values or things at the end of an assertion, about 40 with a list of states, and some 100 where a step acts on a list, as `click the "Save" Button and the "Cancel" Button`.
- **Principle wording:** none changed.

**Part 15, only the first how-many word can fail a phrase: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** the first how-many word of a phrase does two things the later ones do not.
  - It can carry an assertion that is not written: `every` needs at least one; `any` has none by default.
  - It wraps the filters that follow, but not an assertion at the end of the phrase. In `ensure every checked Checkbox is displayed`, `every` wraps `checked Checkbox`, and `is displayed` is then asked of each.
- **A later one, inside what the first wraps, only filters:** where no Row has 3 Cells,
  - `click any Row with at least 3 Cells` passes and clicks nothing
  - `click every Row with at least 3 Cells` fails, by its `every`
- **The same word, first:** `click at least 3 Rows` fails with two Rows.
- **The first one stands outside what it wraps**, as a piece of its own: part 28.
- **Each phrase has a first one of its own:** in `in every 3rd "Contact" Section, click at least 3 Checkboxes` either can fail (part 11).
- **Open, with Dan:** `click any Checkbox in the "Contact" Section` where there is no such Section. By this part it passes, if `in …` is a filter like the others; whether a plain `in` is a filter or the place to look is not settled.
- **Follow-up work:** code, with the one picker of part 9; tests. Whether it holds as built was not checked.
- **Principle wording:** none changed.

**Part 16, a review of unnecessary forms, at the end: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** once the grammar is settled, and beside the editor investigation of part 12, the whole grammar is gone through for unnecessary forms: wordings that do the same thing in the same place and are somehow available. They are a gap that causes confusion.
- **What is not one:** two forms for two uses, such as `with` as a filter and `has` as an assertion (`click any Row with at least 3 Cells`, `ensure the Row has at least 3 Cells`). A state before the noun and after `that is` both stay (part 5).
- **`has` is refused in a filter, also when typed** (Dan): it is the assertion, and `with` is its filter form. After what an action acts on there is only a filter, so no assertion form stands there.
  - Reads: `click any Row with at least 3 Cells`, `ensure the Row has at least 3 Cells`
  - To be refused: `click any Row that has at least 3 Cells`, which reads as built; `click any Row has at least 3 Cells`, which is refused as built, but the message offers the line with `that has`.
  - A state has no form of its own after the noun, so `the Checkbox that is checked` stays (part 5).
- **`that is in` is refused, also when typed** (Dan, by voice, 2026-12-28): `is in` is the assertion, and `in` is its filter form, as `with` is of `has`.
  - Reads: `click any Checkbox in the "Contact" Section`, `click any Checkbox not in the "Contact" Section`, `ensure the Checkbox is in the "Contact" Section`
  - To be refused, and read as built: `click any Checkbox that is in the "Contact" Section`, `click any Checkbox that is not in the "Contact" Section`
- **The rule behind both** is what `that` is for: see part 17. By it `that contains` goes too, and `that` before every other check that has a filter form.
- **What stays: `is` and `equals`** (Dan, part 42), and with them `every Cell equaling a date` beside `every Cell that is a date`.
- **What stays: a comparing word written twice** (Dan, part 14), `(a Cell containing "A" and containing "B")` beside `containing ("A", and "B")`.
- **The test for the whole review** (part 19): a second word for the same piece in the same place, with the rest of the line built alike, is unnecessary. Another way of building the step is not, even where the two always mean the same.
- **Found so far, for the review** (each pair reads the same as built, but where said):
  - `every Checkbox` and `all of the Checkboxes`.
  - `'~position: {{p}}'` and `'position: {{p}}'` where `p` holds `first` or `last` (part 33). The first takes `next`, `previous`, `new` and `other` as well.
  - `all of ("A", and "B")` and `("A", and "B")`.
  - `none of ("A", and "B")` and `not ("A", or "B")`. `none of (…)` stands about 80 times in the repository.
  - `at least 2 of the Rows` and `at least 2 Rows`.
  - `the Checkbox in the 2nd Section` and `the Checkbox in (the 2nd Section)`: parentheses that change nothing.
  - `the unchecked Checkbox` and `the Checkbox that is not checked`: two states to the grammar, so whether they always find the same is to be checked.
- **Follow-up work:** code: the grammar refuses `has`, `have` and `does not have` after `that`, and its message offers `with`; the past keeps its `that` (`that had a Link`, part 17). The same for `that is in` and `that is not in`, where the message offers `in` and `not in`; the past keeps its `that` (`that was in`, part 17), and `that is immediately in` has no short form as built. At the end the review, then code, generated docs, examples, guide and tests for each form that goes.
- **Principle wording:** none changed. It applies "There is one way to write each thing".

**Part 17, `that` only marks a filter, and `and` sets the level: decided** (Dan, by voice, 2026-12-27)

- **What `that` is** (Dan, by voice, 2026-12-28, who wants it stressed): **`that` marks a check as a filter. It is written only where the check would otherwise look the same as an assertion, and there it is always written.**

| The check | As an assertion | As a filter | Refused, also when typed |
|---|---|---|---|
| a state | `is checked` | `that is checked` | `is checked`, `checked` after the noun |
| a comparison | `is greater than 9` | `that is greater than 9` | `is greater than 9` |
| `contains` | `contains "A"` | `containing "A"` | `that contains "A"` |
| `is in` | `is in the "Contact" Section` | `in the "Contact" Section` | `that is in the "Contact" Section` |
| `has` | `has a Link` | `with a Link` | `that has a Link` |

  - A check with a filter form of its own uses that form, and `that` in front of it is refused. The same goes for `equaling`, `starting with`, `ending with`, `overlapping` and `existing`, and for the place and order words: `near`, `above`, `below`, `left of`, `right of`, `before`, `after`, `between`, `of`, `from`, `for`. A `between` that compares a value takes `that is` (part 50).
  - With `not` as well: `click every Cell not containing "A"`, and `that does not contain "A"` is refused. `click every Checkbox that is not checked` stays.
  - It goes by the word, not by the step: `click the Checkbox that is checked` has its `that`, though a click has no assertion to mix it up with.
  - A how-many word needs no `that`: `click any Row with at least 3 Cells`. Its place says which one is the first (part 15).
- **A filter about the past has its `that`** (Dan, by voice, 2026-12-28), since `contained`, `had` and `was in` have no filter form of their own, and look the same as the assertion.
  - `click the Row that contained "Pending"`, `click the Row that had a Link`, `click the Button that was in the "Contact" Section`
  - The assertion has none: `ensure the 2nd Row contained "Pending"`
  - It asks what was so before, as the assertion does. Where a click on "Pay" turns the 2nd Row from "Pending" to "Paid", `click the Row that contained "Pending"` clicks the 2nd Row.
  - **As built it reads, but asks the page as it is now.** There it finds nothing; and where another Row says "Pending" by now, it clicks that one, the wrong Row, and says nothing (`case 'that'` in `src/steps/bind.ts`).
- **`that` never says which thing the filter belongs to.** What follows it is part of the filter group, and no more.
- **`and` before a filter always goes back up,** also before `that`. Without `and`, a filter belongs to the nearest thing, and may only be its first (part 24).
  - `click the Row with a Cell that is enabled and that is displayed`: the Cell is enabled, the Row is displayed.
  - `click the Row with a Cell with a Link`: the Link is in the Cell.
  - Three ways to write two filters after an inner thing, side by side: part 21.
- **Where it could go back to more than one thing,** parentheses are required: part 29.
- **`or` does the same as `and`** (Dan, by voice, 2026-12-27): it goes back up in the same way, and only its meaning differs, either one in place of both.
  - `click every Section with a Button containing "A" or containing "B"`: a Button with "A", or "B" anywhere in the Section.
  - `click every Section with (a Button containing "A" or containing "B")`: both are said of the Button.
- **To keep both on the inner thing, parentheses go around it:** `click the Row with (a Cell that is enabled and that is displayed)`. More parentheses are fine with Dan, and the editor writes them (part 13).
- **With one thing there is nothing to go up to,** so `click the Checkbox that is checked and that is enabled` keeps its meaning.
- **It replaces** the point held on 2026-12-11 that `and that` stays on the inner thing, and the use of `that … and that …` to do without parentheses.
- **As built:** `and that` and `or that` stay on the thing the `that` before it describes (`link.andthat` in `src/backbone/definitions.ts`); in every other place `or` goes back up as `and` does. The two joiners side by side in what describes one thing are refused (`containing "A" and containing "B" or containing "C"`): parentheses say which belong together. The line with parentheses already reads as ruled.
  - A check with `that` in front reads for each of the words refused above.
- **Now is part of the past** (Dan, by voice, 2026-12-28). A Cell says "Pending", and a click on "Pay" turns it to "Paid". Right after that click `ensure the Cell contained "Paid"` passes, though the Cell says it only now. It is how the assertion works as built.
  - Dan was asked of the assertion. That it holds for a filter about the past too follows from the ruling above, that the filter asks what the assertion asks.
- **How far back the past looks** (Dan, by voice, 2026-12-28): to the start of the step before, whatever that step was, a click or an assertion. It is how the assertion works as built.
  - With one more step between, `ensure the Cell contained "Pending"` fails. So an old value from much earlier does not make a step pass by accident.
  - `in the last 1 minute` looks further back: `ensure the Cell contained "Pending" in the last 1 minute`. That goes over a page load too.
  - A step with several phrases counts as one, and the phrases before the assertion in its own step are looked at as well: `click the "Pay" Button, ensure the Cell contained "Pending"` passes. In the first step of a test, which has none before it, it looks back to the start of that step.
  - A filter about the past looks as far back as the assertion, by the same ruling as above.
- **Open:**
  - An adverb in a filter: `that immediately contains "A"` reads as built, and `immediately containing "A"` does not.
- **Follow-up work:** code, tests, generated docs, and every step that counts on `and that` staying on the inner thing. The message for a refused `that` offers the filter form. Of the lines already written, at least 27 in some 16 files have a `that` that goes. A filter about the past has to look at the past, from the record of the page that the assertion uses; until it does, it clicks the wrong thing without a word.
- **Principle wording:** none changed.

**Part 18, `not` and lists: decided** (Dan, by voice, 2026-12-27)

- **In front of a list in parentheses, `not` negates the whole list:**
  - `ensure the Cell is not (displayed, and checked)`: not both.
  - `ensure the Cell is not (displayed, or checked)`: neither.
- **Inside the list, `not` negates only its own item:**
  - `ensure the Cell (is displayed, and is not checked)`: displayed, but not checked.
- **It agrees with** what Dan held on 2026-12-09 (commit `fb3a688eb`): `not (containing "A" and "B")` is missing at least one of them. The line without parentheses held with it, `not containing "A" or "B"` (has none of them), is written `not containing ("A", or "B")`, since a list has parentheses (part 14). That follows from part 14; Dan was not asked about it by itself.
- **As built:** all of the lines above mean this, and read without the comma of part 21, but for `not (containing "A" and "B")`, with `not` in front of a whole filter: the grammar reads `not containing ("A", and "B")`, which means the same.
- **Follow-up work:** none in the code for `not` itself; tests for the cases below.
- **Principle wording:** none changed.

**Part 19, what "no duplication" means: decided** (Dan, by voice, 2026-12-27)

- **A duplicate is a second word for the same piece in the same place,** and goes. It is a difference of looks only: `click the Row that has a Cell` beside `click the Row with a Cell`.
- **Different ways of building a step are not duplicates,** and stay even when they mean the same. A step is built like a formula, and there is more than one way to write one; what is put into it can make the two differ.
  - A list of values, or a list of checks: `ensure the Cell contains ("A", and "B")` and `ensure the Cell (contains "A", and contains "B")`. With another word in the second, `(contains "A", and starts with "B")`, the first cannot say it.
  - `not` in front of a list, or on each item: `ensure the Cell is not (displayed, and checked)` and `ensure the Cell (is not displayed, or is not checked)`. These two always agree, and both stay.
- **It changes** the test of part 16, which now follows this.
- **Principle wording: a new text is approved** (Dan, by voice, 2026-12-27). `docs/principles.md` says now: "There is one way to write each thing. A form is the same word in another position; a second word in the same position is a duplicate and goes." Approved in its place: "There is one word for each piece of the grammar. A form is the same word in another position; a second word for the same piece in the same position is a duplicate and goes. Different ways of building a step are not duplicates, even when they mean the same, because each piece can be swapped for another."
- **Follow-up work:** the new text in `docs/principles.md`, under "The grammar", not yet put in; `AGENTS.md` does not state the rule. Then the places that lean on the old wording are read again: parts 10 and 16 here, `docs/review/2026-12-21-calls-grammar.md` (12), `docs/review/2026-12-21-calls-runner.md` (15), `docs/review/2026-12-24-open-items-triage.md`, and `docs/open-items.md` (`no {{b}}`).

**Part 20, what stands before the parentheses carries forward: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** what stands in front of a list in parentheses carries forward to every item, and each item must be legal right after it. Lists can stand in lists. It is one rule, for checks and for filters, after a thing and after `not`.
  - A check: `ensure the Cell (is displayed, and contains ("A", or "B"))` says both of the Cell.
  - After `is`: `ensure the Cell is (displayed, and checked)`
  - A filter after a noun: `click every Row (containing "A", and starting with "C")`
  - After `not`: `click every Row not (containing ("A", and "B"), and starting with "C")`. `not` in front is about the whole list (part 18).
  - Refused, since `is contains` is not legal: `ensure the Cell is (displayed, and contains "A")`
- **What carries forward is the thing itself,** not its words written again before each item. So `ensure every Cell (contains "A", or contains "B")` asks each Cell by itself, and each may have either.
- **States keep `that is` after a noun,** in a list as outside it: `click every Row (that is checked, and with a Link)` is legal, `click every Row (checked, and with a Link)` is refused.
- **As built:** the first two read and run, without the comma of part 21. The two filter lists are refused at the `(`. Tried in a copy of the grammar, they read with no conflict, as does a list after a noun beside `ensure the Cell (is displayed, and is enabled)`, where the word after the `(` tells a filter from a check. `and` and `or` are read by the word after them in the same way.
- **Commas in a list:** part 21. A how-many word in front of a list has `of` (part 14).
- **Follow-up work:** code: the filter lists in the grammar, and what they mean when a step runs; then the editor, generated docs, examples and tests.
- **Principle wording:** none changed.

**Part 21, a comma in every list: decided** (Dan, by voice, 2026-12-27)

- **Ruling:** in a list in parentheses a comma follows every item but the last, and `and` or `or` stands before the last one. Two items have it as well. The comma says "the next item of this list".
  - Two values: `ensure the Cell contains ("A", and "B")`
  - Three values: `ensure the Cell contains ("A", "B", and "C")`
  - Checks: `ensure the Cell (is displayed, and is enabled)`
  - Filters: `click every Row (with a Cell containing "A", starting with "B", and with a Link)`. All three are said of the Row: the comma ends the item, so "B" is not said of the Cell.
- **No comma in the parentheses: one item. Commas: separate items** (Dan, by voice, 2026-12-28). A grouping is the same as a list with one item, so there are not two kinds to tell apart.
  - One item: `click the Table with (a Row with a Cell and with a Link)`. It is one Row, and it has both.
  - Three items: `click the Table with (a Header, a Footer, and a Caption)`. The Table has each of them.
- **What stands before the parentheses applies to every item, and one item never applies to the next** (Dan, by voice, 2026-12-28). To say several things of a Row, the Row stands outside: `click the Row (with a Link, and with a Header)`. The first item of a list is never what the others are said of.
- **A list keeps its parentheses with one item** (Dan, by voice, 2026-12-28), from the moment it is made, so that the stored text and the blocks match both ways. No extra comma marks it.
  - `click every Row with (a Cell containing "A")` comes back as a list with one item, ready for the next.
- **Parentheses around one described thing take no comma.** Dan settled it with these three (by voice, 2026-12-27), which all stay:
  - `click every Row with a Cell containing "A" and containing "B"`: "A" in a Cell, "B" anywhere in the Row (part 17).
  - `click every Row with (a Cell containing "A" and containing "B")`: both in the same Cell. The parentheses hold one thing, a Cell.
  - `click every Row with a Cell (containing "A", and containing "B")`: both in the same Cell. The parentheses hold a list of two items, so it has the comma.
  - The last two mean the same and are two ways of building it, so neither is a duplicate (part 19), and the list is not forced. The words inside the second are legal by themselves, `click every Cell containing "A" and containing "B"`, so refusing them in parentheses would be an exception.
- **A comma inside parentheses always signals a list of several items, and parentheses without one hold one item** (Dan, by voice, 2026-12-27 and 28). The comma has one meaning there, "next item", and is never written only to separate. So a described thing takes none, however many filters it has, with `and` or with `or`:
  - `click every Row with (a Cell containing "A" and containing "B" and containing "C")`: all three in the same Cell.
  - `click every Row with (a Cell containing "A" or containing "B" or containing "C")`: at least one of them in the Cell.
  - A list, since the comma ends the Cell: `click every Row with (a Cell containing "A", and a Link)`. The Row has a Cell with "A", and the Row has a Link. The Link is not said of the Cell. Dan finds such a line, where the first item has a filter, confusing to read; as an example it is better left out.
  - Refused, since `with containing "B"` is not legal: `click every Row with (a Cell containing "A", and containing "B")`
  - A long run reads better as a list after the Cell: `click every Row with a Cell (containing "A", containing "B", or containing "C")`
- **A comma after the `)`** starts the next phrase, as before: `if the Cell (is displayed, and is enabled), click the "Go" Button`.
- **As built:** the first two of the three read and run as said; the third is refused at the `(`. The described Cell with three filters reads and runs as said, with `and` and with `or`. Two things without a comma, `with (a Cell containing "A" and a Link)`, read as a list today. A comma in a list is refused, and `("A" and "B")` reads. Tried in a copy of the grammar, the lists with commas read with no conflict.
- **A filter after the closing parenthesis,** and a how-many word inside: part 32.
- **As built, one item in parentheses** reads everywhere a list does: `click (the 2nd Row)`, `ensure the Cell contains ("A")`, `ensure the Cell (is displayed)`. The grammar has one piece for both.
- **Follow-up work:** the editor shows parentheses as a list, also with one item, and writes them back. Code: the grammar takes the comma in every list and refuses a list without it, and the editor writes it. Then the lines already written: at least 160 in some 37 files of tests, examples and the guide, each a comma more, with the grammar's own examples and the generated docs. `click every Row (containing "A" and with a Link)`, one item whose `and` goes back up to the Row, would still read without an extra rule, and means the same as the list.
- **Principle wording:** none changed.

**Part 22, `a` is one that works: decided** (Dan, by voice, 2026-12-28)

- **Ruling:**
  - `the`, or no word: the first match. More than one is fine (part 2).
  - `a`: one that works, and at least one has to be there. What does not work is passed over.
  - `at least 1`: all of them, counted (part 9).
- **In an action, one is taken:** `click a checked Checkbox` clicks the first that is checked, `click at least 1 checked Checkbox` clicks each that is.
- **In an assertion, one has to pass:** in "3 apples and 15 pears", `ensure a number in "{{note}}" is greater than 9` passes: 3 does not work, 15 does.
- **No duplicate of `at least 1`** (part 19): the two are different pieces, and meet only in an assertion, where the count is 1.
- **It replaces** the ruling of 2026-12-25 in part 1, `a` as only a filler.
- **As built:** `a` looks further for a value read from a text, in filters and inside an inner thing. In an assertion about an element it takes the first (`ensure a Checkbox is checked` fails where only the 2nd is), and so it does in a context phrase.
- **In a context phrase:** part 23.
- **Follow-up work:** code, the grammar's definitions, generated docs, tests and examples.
- **Principle wording:** none changed.

**Part 23, `a` in a context phrase: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** `in a "Contact" Section, …` picks the first Section, in page order, in which the next phrase finds something or, where that phrase is a check (`ensure`, `verify` or `if`), in which the check passes. It is picked before anything is clicked, and all that follows stays in it.
  - `in a "Contact" Section, click the "Go" Button`: the first Section that has a "Go".
  - `in a "Contact" Section, click any "Go" Button`: each "Go" in that one Section, and none in the others. Finding none does not count as finding, with `any` too.
  - `in a "Contact" Section, click the "Go" Button, click the "Save" Button`: "Go" picks the Section, and "Save" is looked for only there.
  - `in a "Contact" Section, ensure the Checkbox is checked`: the first Section whose Checkbox is checked. A Section where it is not checked is passed over.
- **The next phrase's how-many word is not looked at on the way.** A Section where nothing is found is no match and no failure yet, and an assertion that fails in one Section is held back until all are tried. Only where no Section fits does that word decide, once, at the end:
  - `in a "Contact" Section, click the "Go" Button` fails.
  - `in a "Contact" Section, click any "Go" Button` passes, with nothing clicked.
- **The same before `ensure`, `verify` and `if`** (Dan, by voice, 2026-12-28). In plain English each asks: is there a "Contact" Section where the Checkbox is checked? The first such Section is taken, and all that follows stays in it.
  - `in a "Contact" Section, if the Checkbox is checked, click the "Go" Button` clicks "Go" in the first Section whose Checkbox is checked, and only there.
  - They differ only where no Section fits: the `if` is skipped and nothing fails; `ensure` fails and stops the test; `verify` fails, the failure is noted and the test goes on.
- **With no "Contact" Section on the page at all, the answer is no as well** (Dan, by voice, 2026-12-28). So the `if` is skipped and nothing fails, while `ensure` and `verify` fail.
- **For a check, passing is enough** (Dan, by voice, 2026-12-28); that something is found is asked of an action only. So `no` needs no exception. `in a "Contact" Section, ensure no "Go" Button exists` asks: is there a "Contact" Section where there is no "Go" Button?
  - It takes the first Section with no "Go", and passes.
  - Where every Section has a "Go" it fails.
  - To say that none of them may have it: `in every "Contact" Section, ensure no "Go" Button exists`
- **`ensure`, `verify` and `if` are consistent with each other in almost all things,** since each one checks something (Dan's general rule, 2026-12-28). Part 27 already treats an `if` as an assertion.
- **To mean the first Section that has a Checkbox,** the filter goes in the first phrase, with `the`: `in the "Contact" Section with a Checkbox, ensure the Checkbox is checked` fails where that Checkbox is not checked.
- **Beside the other words:** `in the …` takes the first Section, whatever is in it; `in every …` goes through all of them, one after the other (part 11).
- **It is no exception to part 11:** the choice is part of what `a` means, one that works (part 22), and is made once, by the phrase right after it. No later phrase changes the place.
- **Read from it by the chat, not asked of Dan:**
  - With no Section at all an action fails, since `a` needs one.
  - `in a "Contact" Section, ensure no "Go" Button exists`, with no Section at all, fails by the same question. Beside it stands 0.1 part 1: `ensure no Button in the "Contcat" Section` passes, with a warning, where the Section is missing. For Dan, not settled here.
  - Of Sections inside one another the outer comes first in page order, so it is the one picked.
  - A next phrase that looks for nothing (a key pressed) has nothing to pick by, and takes the first Section.
- **As built:** `a` takes the first Section. Tried in a copy, not built.
- **Follow-up work:** code, tests, generated docs. It has to work the same on web pages and in desktop apps, and to be fully tested once built, as all of this grammar (Dan, 2026-12-28).
  - A possible way: what the next phrase looks for is given to the context as a `with` filter, so that the line runs as `in the "Contact" Section with a "Go" Button, click the "Go" Button`. In the copy this was one small change where a line is read, for pages and for a made-up desktop window alike, with one wait. A real Windows app was not tried.
  - It does not cover a Tab: `in a Tab, click the "Go" Button` finds nothing where only the 2nd Tab has the Button, since a Tab takes no `with` filter for what is on its page.
  - It covers finding only: for an assertion or an `if`, the check has to hold in the Section too.
  - Where no Section fits, that line fails at its context; the next phrase's own word has to decide instead.
- **Principle wording:** none changed.

**Part 24, a second filter on the same thing always has `and` or `or` before it: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** of the filters written after a noun only the first stands with nothing before it. Each one after it, said of the same thing, has `and` or `or`. That goes for every kind of filter.
  - `click the Button containing "Save" and in the "Contact" Section`: `in` is a filter as the others are.
  - `ensure every number in "{{note}}" and that is greater than 9 exists`: looking inside a text is one too.
  - Refused: `click every Cell containing "A" containing "B"`, and `click the Button containing "Save" in the "Contact" Section`
- **Nothing between goes down to a new noun:** `click every Row with a Cell with a Link containing "B"`. Each noun has one filter, its first.
- **What stands before the noun is no filter after it:** `click the "Save" Button in the "Contact" Section` and `click the checked Checkbox in the "Contact" Section` stay as they are.
- **Two filters on an inner thing** need parentheses with it, since `and` goes back up (part 17): `click every Button in (the Row containing "Di" and in the "People" Section)`. Without them the Button is what is in the Section.
- **A context phrase of its own needs none:** `in the "Contact" Section, click the Button containing "Save"`.
- **With three nouns, one inside the other,** the parentheses are always required: part 29.
- **It replaces** what part 17 had on leaving out `and` to keep two filters on the inner thing.
- **A filter after parentheses** is said of what they hold, with nothing between: `click (the 2nd Row) containing "A"` stays, since there the parentheses say what comes first (part 32). It follows that `click every Row with (a Cell containing "A") containing "B"` reads, with "B" said of the Cell; Dan was not asked about that line.
- **As built:** the lines with nothing between read. The first line above reads and runs; `and that` is refused where no `that` stands before it.
- **Follow-up work:** code: one check where a filter is given to its noun, the same for all of them (tried in a copy); and `and that` has to read with no `that` before it. Then the lines already written: about 35 in some 24 files, at least; some need parentheses as well. Generated docs and tests.
- **Principle wording:** none changed.

**Part 25, `and` mixed with `or` takes a list: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** neither `and` nor `or` goes first. A mix of the two with no parentheses is refused, everywhere: in filters, states, values, things and checks. Each list has one of them, and a mix is a list in a list:
  - "A", or both "B" and "C": `click every Cell (containing "A", or (containing "B", and containing "C"))`
  - "A" or "B", and also "C": `click every Cell ((containing "A", or containing "B"), and containing "C")`
  - Refused: `click every Cell containing "A" or containing "B" and containing "C"`, and the same inside one pair of parentheses.
- **Why:** "A or B and C" is read one way in mathematics and the other way in English. With a list there is one way to read it.
- **It fits part 20:** what stands before the parentheses carries forward into the inner list too. A list may begin with a list, as the second line does.
- **As built:** a mix of filters, of states, of values or of checks is refused. A mix is read where the two join different kinds: `ensure the Cell contains "A" or "B" and contains "C"` is taken as ("A" or "B"), and "C"; so are `click every Row that is displayed or enabled and containing "C"` and `click every Row with a Cell or a Link and containing "C"`. By this ruling they are refused as well, and the list in them takes its parentheses (part 14).
  - Lists in lists read and run for values, states, things and checks, without the comma of part 21, and one may come first. The two filter lists of the ruling are refused at the `(`, as all filter lists (part 20). Tried in a copy of the grammar, both read with no conflict.
- **Follow-up work:** code: the three lines above are refused, and the message offers the two lists; the filter lists come with part 20. Generated docs and tests.
- **Principle wording:** none changed.

**Part 26, `the only` counts the things, `exactly` counts how many pass: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** both words stay, since they count at different moments.
  - `the only 3` is said of the filter group, and of nothing outside it: there are three of them, and no more. The check comes after that. `ensure the only 3 Checkboxes are checked` fails where there are 5, whichever are checked.
  - `exactly 3` is said of the group together with the check: three pass, not more and not fewer, however many there are. `ensure exactly 3 Checkboxes are checked` passes with 5 Checkboxes of which 3 are checked, whichever 3.
- **In an action, `the only 3` works as before:** `click the only 3 Checkboxes` fails where there are 5.
- **In an action, `exactly` is refused:** `click exactly 3 Checkboxes`. The plain number says it already, `click 3 Checkboxes`: three get the click, and it does not matter that there are more. So `exactly` would be a duplicate there (part 19), and it is not offered.
- **A plain number does not stand in an assertion:** `ensure 3 Checkboxes are checked` is refused (part 27).
- **As built:** simple, and there already. Each how-many word is one row of one table (`src/lexicon/quantity.ts`), which is given how many there are and how many passed. An assertion and an `if` with either word run as ruled, and `click exactly 3 …` is refused.
- **`the only` is a first how-many word, and never one inside a filter** (Dan, by voice, 2026-12-28).
  - Refused: `click every Row with the only 3 Cells`. Written: `click every Row with exactly 3 Cells`. Inside a filter the two say the same, so one of them would be a duplicate (part 19).
  - `the only 3` stays where it is first: `click the only 3 Checkboxes`, `ensure the only 3 Checkboxes are checked`, and in a context phrase `in the only 3 Rows, click the "Go" Button`.
  - It comes from the word's own list of the places it can stand in, as in part 27, and not from a rule beside it.
- **Follows from the rule, not asked of Dan:**
  - `in exactly 3 Rows, click the "Go" Button` is refused, and written `in the only 3 Rows, …`. Nothing passes or fails in the phrase itself, so `exactly` would be the duplicate there, as in an action.
  - `the only` with no number goes from a filter too: `click every Row with the only Link` is written `with exactly 1 Link`.
  - After the assertion's own word it is not first either: `ensure the Row has the only 3 Cells` is written `ensure the Row has exactly 3 Cells`.
- **As built:** all of these read, with either word.
- **Open:** `click the "Go" Button in the only Row`, a filter with `in`. By the rule it is refused, and `in exactly 1 Row` is what the rule offers in its place.
- **Follow-up work:** code: the lists of `the only` and `exactly` as ruled, with an assertion, a filter and a context phrase as places of their own (part 27); the messages offer the other word. The lines already written with either in the refused place: a few, in tests (`src/lexicon/lexicon.test.ts`, `src/steps/placecount.test.ts`, `src/steps/placecount.e2e.ts`, `src/steps/themturns.e2e.ts`). Generated docs, and tests.
- **Principle wording:** none changed.

**Part 27, `any` and a plain number do not stand in an assertion: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** both say how many to take, so they belong to an action. In an assertion a word says how many have to pass.

| | In an action | In an assertion |
|---|---|---|
| `every` | `click every Checkbox` | `ensure every Checkbox is checked` |
| `any` | `click any Checkbox` | refused: `ensure any Checkbox is checked` |
| a plain number | `click 3 Checkboxes` | refused: `ensure 3 Checkboxes are checked` |
| `at least 1` | `click at least 1 Checkbox` | `ensure at least 1 Checkbox is checked` |
| `exactly 3` | refused (part 26) | `ensure exactly 3 Checkboxes are checked` |

- **Why not `any`:** it takes what is there, and none is fine. In English `ensure any Checkbox is checked` asks for at least one, so the two clash. `at least 1` says it.
- **With a number too:** `ensure any 3 Checkboxes are checked` is refused, and written `ensure at least 3 Checkboxes are checked`: 3 of them, wherever they stand on the page.
- **Why not a plain number:** `ensure 3 Checkboxes are checked` could mean the first 3, or that 3 of them are. `ensure 3 Checkboxes are displayed` could mean at least 3, or exactly 3. The writer says which: `exactly 3` or `at least 3`.
- **No exception, and one source** (Dan's condition): each word has its own list of the places it can stand in. The grammar, the editor and the messages all read that list, and no rule beside it refuses anything.
- **An `if` is as an assertion** (Dan, by voice, 2026-12-28): neither stands in front of what is checked there.
  - Refused: `if any Checkbox is checked, click the "Go" Button`, and `if 3 Checkboxes are checked, …`
  - Written: `if at least 1 Checkbox is checked, click the "Go" Button`. Where none is checked, the click is skipped and nothing fails.
- **A context phrase is not touched:** `in any "Contact" Section, ensure the Checkbox is checked`. The first how-many word there is of the context (part 15).
- **`any` is only ever the first how-many word, of an action or of a context phrase** (Dan, by voice, 2026-12-28): `click any Checkbox`, and `in any "Contact" Section, click the "Go" Button`. Further along it is refused, in an assertion and in a filter.
  - Refused: `ensure the Row contains any Link`. Written: `ensure the Row contains at least 1 Link`.
  - Refused: `click every Row with any Link`. Written: `click every Row with at least 1 Link`. By what `any` means, a Row with no Link would do too.
  - Refused: `ensure the "Color" Dropdown is any of ("Red", and "Green")`. Written: `ensure the "Color" Dropdown is ("Red", or "Green")`. The same for `contains any of`.
- **Open:** `any of` in front of a list that is not written out: `ensure "Red" is any of (the "Color" Dropdown's options)`. There is no `or` to put in it. `ensure the "Color" Dropdown's options contain "Red"` says the same, and reads as built.
- **As built:** a plain number is refused in an assertion, and `any 3` everywhere. `ensure any Checkbox is checked` reads and means at least one: it fails with none checked, and with no Checkbox. `if any Checkbox is checked, …` reads with the same meaning.
  - A word's forms in the grammar are the start of such a list: `exactly`, `any` and the others each say there which form they have for an action. But one form serves an assertion, a filter and a context phrase alike (`word` in `src/backbone/definitions.ts`, `Det` in the templates). Taking it from `any` would take `in any "Contact" Section, …` away too. The assertion needs a place of its own in that list.
  - A second list stands beside it, `test` and `act` in `src/lexicon/quantity.ts`.
- **Follow-up work:** code: the assertion as a place of its own for how-many words, and `any` not in it; the message for a refused `any` offers `at least 1`. The rules for counting, which the check of the principles found in two places in the code, become one. The lines already written: at least 89 in 19 files have `any` in front of what an assertion is about, and some 40 have it further along, most of them as `any of (…)`. Generated docs, guide, and thorough tests once it is built (Dan).
- **Principle wording:** none changed. It follows `AGENTS.md` 24 and 25.

**Part 28, the first how-many word, the filter group and the assertion are three pieces: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** the first how-many word and the assertion at the end both stand outside the filter group, and act on it. All that stands between them is the group. Dan wants this distinction made clear wherever the grammar is explained.

`ensure at least 2 Rows with at least 1 Link are displayed`

| Piece | In this step | What it does |
|---|---|---|
| the first how-many word | `at least 2` | says how many must pass |
| the filter group | `Rows with at least 1 Link` | describes what matches |
| the assertion | `are displayed` | says what must be true |

- **The group is a real piece**, in the grammar and in the editor. It can be moved from one step to another, and the first how-many word stays where it was: `Checkbox in the "Contact" Section` is the same group in
  - `click any Checkbox in the "Contact" Section`
  - `ensure every Checkbox in the "Contact" Section is checked`
- **No marker word is needed**, since each piece already shows what it is:
  - The first how-many word follows the step's own word (`click`, `ensure`, `if`, `in`). A later one follows a filter word, as in `with at least 1 Link`, and belongs to the group.
  - The assertion shows by its form: `is checked` is the assertion, `that is checked` is a filter in the group (part 17).
- **With parentheses:**
  - Reads: `click every (Row with at least 1 Cell)`
  - Refused: `click (every Row) with at least 1 Cell`, since the first how-many word cannot be inside the group. Looked at again on 2026-12-28, and kept (part 32).
- **As built** it behaves so (part 15), but is not made so. The how-many word is part of the noun, and in the editor a dropdown inside the element's block, so it moves along with the block. Of the two lines above, the first is refused and the second reads.
- **Follow-up work:** code: the group as a piece of the grammar, the how-many word outside it, and the editor's blocks made from that; generated docs, guide, and tests.
- **Principle wording:** none changed. It follows `AGENTS.md` 24 and 25.

**Part 29, parentheses where `and` could go back to more than one noun: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** where a filter after `and` or `or` could be said of more than one noun further up, the line is refused, and the message shows each way to write it.

| Step | The Button is in |
|---|---|
| `click the Table with a Row with a Cell and with a Button` | refused: the Row, or the Table? |
| `click the Table with (a Row with a Cell and with a Button)` | the Row |
| `click the Table with (a Row with a Cell) and with a Button` | the Table |

- **With two nouns nothing changes:** in `click the Row with a Cell and with a Button` there is only the Row to go back to.
- **Only where the line could mean two things.** Parentheses round every noun with a filter were weighed and are not wanted (Dan): `click the Row with a Cell` stays as it is.
- **The rule stands in the grammar only** (Dan's condition). The editor takes its parentheses from there and has no rule of its own (part 13).
- **As built:** all four lines read. The two with parentheses mean what the table says. The first gives the Button to the Table, since `and` goes back to the first noun of the phrase (`link.and` in `src/backbone/definitions.ts`). `and that` stays on the inner thing (part 17).
- **Follow-up work:** code: `and` goes back to the one noun further up, and where there are more, the line is refused, in the one place where a filter is given to its noun (tried in a copy, `attach` in `src/backbone/engine.ts`); the message with each way to write it; the editor's parentheses from the grammar. Generated docs and tests. Among the lines already written one was found that is refused by it, an example in `docs/reference/grammar-backbone.md` with `and that`.
- **Principle wording:** none changed. It follows `AGENTS.md` 24 and 25.

**Part 30, what a reference leaves unknown can be built, with a warning: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** a rule is checked as soon as everything it asks about is known. With no reference that is while writing. With a reference it is when the step runs, once the reference is filled in.
- **In the editor, where a reference leaves something unknown:** it can be built, also with blocks that are not suggested there, and the editor shows a warning. It is not refused.
- **When the step runs:** the same rule is checked on the line as filled in. Where it does not fit, the step stops, and a clear message says what does not fit.
- **A raw reference** (Dan, by voice, 2026-12-28), one written bare where the grammar has no place for it, is tied to no template, since what it will hold is not known. So the editor lets nearly anything stand around it.
  - The warning in the editor can be ignored.
  - When the step runs, the log mentions it only where the step fails or stops with an error. Where the step works, the log says nothing of it.
  - It is so for every raw reference. Right before an element type, for one: `click {{n}} Cells` (part 33).
  - Read from it by the coordinating chat and this one, for Dan to correct: where the grammar does have a place for a reference (`enter {{x}} into the "Name" Textbox`, and the number of `at least {{n}}`, part 10), nothing is unknown about the line, and there is no warning.
- **Beside 0.1 part 1:** the two do not meet. That warning is about the page, a place that is not there when the step runs, and it is given though the check passes. This one is about how the line is written.

| Step | While writing | When it runs |
|---|---|---|
| `ensure the Row contains at least 2 of ("A", "B", and "C")` | allowed | runs |
| `ensure the Row contains {{howMany}} ("A", "B", and "C")` | allowed | checked with what `howMany` holds |
| `ensure the Row contains {{howMany}} ("A", "B", or "C")` | allowed, with a warning | with `at least 2 of` it stops: use `and` |
| `ensure the Row contains at least 2 of ("A", "B", or "C")` | refused | does not run |

- **Dan's words** cover references and what is not known. That a step which is fully known and wrong shows an error in the editor is the coordinating chat's reading of them, for Dan to correct.
- **One rule in one place:** the check when it runs is the grammar's own, the same as while writing. The editor has no list of its own of what gets a warning (part 12).
- **As built:**
  - When it runs, it works that way in the main: a line that does not read has its bare references filled in and is read again (`readFilled` in `src/steps/slots.ts`). `ensure the 1st Row contains {{howMany}} ("A" and "B")` runs with `at least 2 of` saved as `howMany`, and `{{verb}} the 1st Row` with `click`.
  - Where the filled line does not read either, the message shows the line as written, and not what the reference held: `"{{bad}}" cannot stand here`.
  - A reference that nothing saved is filled in as nothing. So `ensure the 1st Row contains {{nope}} ("A" and "B")` passes, as `contains ("A" and "B")`. By part 36 it stops.
  - While writing, a line with a reference in a place that the grammar has none for is an error, the same as a misspelt word, in `playblocks check` and in the editor. In the editor it is one block of text.
  - There is a second, milder level already: hints (`src/steps/hints.ts`). `click {{which}} Row` reads, and has the hint that nothing saves `which`.
- **Follow-up work:** code: the grammar tells apart "wrong" and "not known yet" for a line with references, and `playblocks check` and the editor show the second as a warning; blocks for such a line; the message when it runs names what the reference held. Generated docs, guide, and tests.
- **Principle wording:** none changed. It follows `AGENTS.md` 24 and 25.

**Part 31, `or` between steps, and between assertions, is a list in parentheses: decided** (Dan, by voice, 2026-12-28; the assertions on the coordinating chat's recommendation, to be looked at again after the next build)

- **Ruling:** steps to choose from are written as a list in parentheses, as every other list: a comma after each item but the last, and one `or` before the last.
  - `(click the "Save" Button, click the "OK" Button, or click the "Done" Button)`
  - Among other steps, the parentheses show where the choice begins and ends: `click the "Edit" Button, (click the "Save" Button, or click the "OK" Button), click the "Close" Button`
  - Refused: `click the "Save" Button, or click the "OK" Button`, and the same without the comma. The message says to put the steps in parentheses.
- **The items are tried one after the other,** each with the normal wait. They are not looked for all at once. The first that is found is done, and the rest are left out.
- **It moves on only where the thing to act on does not exist.** Any other error stops the step and is shown: with a "Save" Button that is there but disabled, the step fails, and "OK" is not tried.
- **Where none exists, the step fails,** and the message names every missing thing: "Save", "OK" and "Done".
- **`and` is allowed in such a list too:** `(click the "Save" Button, and click the "Close" Button)`. Dan sees no clear purpose for it yet, perhaps in a `try`, and keeps it since it is still a list.
- **The same between assertions,** after `ensure`, `if` and `until`:
  - `ensure (the "A" Row is checked, or the "B" Row is enabled)`
  - `if (the "A" Row is checked, or the "B" Row is enabled), click the "Go" Button`
  - `until (the "Done" Text is displayed, or the Step's round is greater than 5), click the "Add" Button`
  - Refused: `ensure the "A" Row is checked, or the "B" Row is enabled`
  - It moves on where an assertion is not true. A real error stops it.
  - With `and` the line without parentheses stays: `ensure the "A" Row is checked, and the "B" Row is enabled` (part 14).
- **What a step gives back** stays as Dan locked it on 2026-12-02 and 2026-12-03 (commits `e4294d10a`, `999a52a87` and `663a467d4`; no page holds it today): a check gives true or false, a save what it saved, a click the element. A step gives true or false for whether it worked only inside a `try` or an `if`, and there its error stays on its record. Elsewhere a click that fails stops the test.
- **The coordinating chat's reading, not Dan's words:**
  - An assertion in a list says something about its thing, so `ensure (the Row)` holds a thing and no assertion.
  - In a mixed list, `(ensure the Row is checked, or click the "Go" Button)`, each item goes by its own rule: the assertion moves on where it is not true, the action where its thing does not exist.
- **As built:** steps in parentheses are refused, and `or` between steps reads without them.
  - It moves on after nearly any failure: with "Save" disabled or covered it clicks "OK". It stops at a wrong count (`the only "Save" Button` where there are two).
  - It does wait for each in turn. Where none is there, the message names the last only.
  - Assertions in parentheses are refused, and `or` between them reads without: after a comma, `ensure the "A" Row is checked, or the "B" Row is enabled`. It waits for the first in full before it looks at the second. In the copy a list of assertions read after `ensure`, `if` and `until`, with one conflict, at `ensure (the Row)`; the reading above should settle it, which was not tried.
  - A thing that is hidden, or whose Section is missing, counts as not there. Dan was not asked about these by themselves.
  - Tried in a copy of the grammar, lists of steps read with no conflict, with `or` and with `and`, also one in the other. After `try` and as the condition of an `if` they were still refused.
- **Follow-up work:** code: the list of steps in the grammar, after `try` and `if` too, the refusal with its message, moving on only from a missing thing, and the message that names all. The editor: one list block with a step in each slot, its `or` or `and` set once. Then the lines already written, by a rough count about 12 with `or` between steps, some of which expect the next step after another failure than a missing thing, and about 12 with `or` between assertions, more than half of them after `until`. Generated docs, guide, and tests.
- **Principle wording:** none changed.

**Part 32, a filter after a list, and no first how-many word inside: decided** (Dan, by voice, 2026-12-28, on the coordinating chat's recommendations, to be looked at again after the next build)

- **A list of things may have a filter after it, and the filter applies to every item.** What does not fit is left out.
  - `click (the "Save" Button, or the "OK" Button) containing "A"`: the first of the two that contains "A".
  - `click (the 2nd Row, and the 7th Row) containing "A"`: each of the two that contains "A".
  - `click (the 2nd Row) containing "A"`: fails where the 2nd Row does not contain "A", since nothing is left.
- **So may a list of values, with every filter there is** (Dan, by voice, 2026-12-31): the same words as for things, and the same as in an assertion, a comparison, a pattern and "is not empty" among them. States such as `displayed` and `checked` go with things only.
  - No words of their own for "the first that is not empty" and the like. As with things, `or` gives the first item that fits, and `and` all that fit. Read from the ruling above by the chat, for Dan to confirm:

```
save ("", "Shop", or "Slow") that is not empty as "name"
```

```
save ("", "Shop", and "Slow") that is not empty as "names"
```

  - The first saves "Shop", the second "Shop" and "Slow". In the workbench it is in the right-click menu of the list, from the grammar.
  - **A step that finds and gives back is `get`,** and there is no word `find` beside it (Dan, the same day, who had thought of `find`). It takes every how-many word, place and filter, also after a list: `get ("", "Shop", or "Slow") that is not empty`.
    - On its own it hands what it read to the next phrase, `get the "OK" Button, then save it as "a"`. `save` reads what it names by itself, so there no `get` is needed: `save every Checkbox that is checked as "a"`.
    - Inside a reference it can stand wherever a value is wanted, in a setting, in data and in a service call: `{{step: get …}}` (Dan).
    - **It takes the place of the functions made for such things** (Dan): `$default`, `$ifEmpty`, `$firstNonNull`, `$firstNonBlank`, `$lastNonEmpty` and `$required` go. The references come first in the list, and a value written out stands last, so there is always one to fall back on: `{{step: get ('{{env: DIALOG_WAIT}}', or 8000) that is not null}}`. It is longer, and in the workbench it is built and not typed.
      - A reference in such a list stands in single quotes, since by part 36 a bare one that finds nothing stops the step. The workbench writes them.
      - The examples of part 55 that have `$default` are not respelled yet.
    - **`using` can take what `get` gives back,** all of a list (Dan): one item from outside that is missing is dropped by the filter, so `OMIT` has nothing to do in a list. `OMIT` takes a property away, key and all.
    - **What a save does with a value that is not there** (Dan, 2026-12-31), with `nickname` as "Al" before it:

| What is saved | `nickname` after it |
|---|---|
| the reference itself, and it finds nothing | `null`, as it is saved as it is |
| what is left after a filter such as `that is not null`, and nothing is left | "Al" still: as if nothing had been saved. With no `nickname` before, there is none |
| `OMIT` | none |

    - **How the second row comes about is being talked about, not decided.** Dan's thoughts, in the order they came: a value of its own beside `OMIT` (`SKIP`); that `get` turns an empty result into it; that the key it is saved to decides, by its own definition, what it takes. He leans to the last, and asks whether the key throws an error, filters or converts.
      - The chat agrees with the last. A key that says what it takes, a number for example, converts what it can, `"8000"` to 8000, stops with an error at what it cannot, "abc", and stays as it is where nothing is left. It does not filter by itself, since a wrong value would then go unseen. A key that takes a list takes an empty one.
      - As built (tried): each of PlayBlocks' own settings says what it takes. `PLAYBLOCKS_DIALOG_WAIT` as "5000" becomes 5000, "abc" and "null" stop with "is a number of ms", and an empty text counts as not given. `save "5x" number as "a"` fails, and `save any Checkbox that is checked as "a"` with none leaves the old value.
      - **A saved name can have limits already, as Dan remembered** (tried; the chat had told him that there are none). They are said where it is saved, and **the map keeps them, and not the value**, so no data is touched, at a path either (`marks` in `src/data/save.ts`):
        - `save "1" kept constant as "id"`: a later `save "2" as "id"` stops, "is a constant (set in …) and cannot change". So does it with `order.id`, while `order.other` can be saved.
        - `save "1" kept single as "one"`: a later save replaces it, and one value is there.
        - `save "Al" keeping non-null only as "nick"`: a later plain save of a `null` leaves "Al". That is the second row of the table above.
        - `keeping numbers only`: a later "abc" is dropped with no error, and a text "6" stays a text.
      - Dan's thought: the limit belongs to the map, which reserves a key or decides what goes under it, and not to a value deep inside data. The chat agrees, and sees no need to refuse it at a path, as the map holds that one too. A definition says it for a member, and a save for a saved name, in the same words.
      - To be looked at with it: `keeping numbers only` and the like beside a filter on a list, `that is a number`, are two ways for one thing where nothing is saved later.
      - The workbench shows an inherited value in gray with its source, and one of the project's own otherwise. It is there for settings and definitions.
      - **Ruled of it** (Dan, by voice, 2026-12-31):
        - **The limits are the map's and stand in no data.** A JSON file never carries one. They are said in a definition, at any depth, or by the save, and the map remembers them.
        - **A value of the wrong kind stops with an error by default.** That can be changed, for one name too, so that it is dropped with no error.
        - **To take only some of several values, the step has the filter,** and not the key: `save every value that is a number as "prices"`. So what is dropped is seen in the step. The line is the chat's, and is not checked against the grammar.
        - Nothing found leaves the old value. There is no `SKIP`.
      - **A key rule** (Dan, 2026-12-31) says what a key does when something is saved to it. It is about the key and not about its value, so it is no defined type, and it is not called a definition. Nickname is "Al", and a `null` is saved to it:

        | the key rule says | nickname after it |
        | --- | --- |
        | keep the old value | "Al" |
        | remove itself, as a save of `OMIT` does (part 55) | is not there, key and all |
        | stop with an error | "Al", and the step fails |

        - **It can hold any code,** and a project can override a shipped one or write its own, as with everything that PlayBlocks ships. The chat's view that a few fixed words do is withdrawn: a value read can run anything too.
        - What is there on main becomes shipped key rules: a constant, one value, and what is kept, with the rest dropped (`keeping non-null only`, and so for numbers, texts and blanks) or refused (`requiring non-null`). So of the table only "remove itself" is new. Now they are fixed words of the grammar (`src/backbone/definitions.ts`).
        - Follow-up work: code: key rules as a kind a project can add to and override, the same for a saved name, a setting and a member of a definition, with the word `OMIT` and the error as shipped ones. The `!` of part 54 is a rule of a key as well: to be looked at whether it is one of them. Generated docs, guide and tests.
        - Open: "key" is also the name for what part 52 puts on a step, a file or data (`{{key: shop.orders}}`), so the word has two meanings. With the names table.
      - Open: how a key rule is written in a definition, and which one a `null` gets where a key names none: that the old value stays where nothing was found, as built, can be taken for a new one.
    - As built (tried): `get every Checkbox that is checked`, `get the 2nd to last Checkbox` and `save {{step: get every Checkbox that is checked}} as "a"` work. `get any "Nope" Button` gives an empty list, `get the "Nope" Button` and `get every "Nope" Button` fail, by parts 6 and 7. `click {{step: get the "OK" Button}}` is refused.
    - Open: one thing or nothing, with no failure.
    - **What a filter can't say is said with `if` and `else`, and `it` stands for what the `if` asked about** (Dan, by voice, 2026-12-31), so that it is not written twice:

      | line | "Lee" is there | nothing is there |
      | --- | --- | --- |
      | `if Alice's middleName has a value, return it, else return "NMN"` | "Lee" | "NMN" |
      | `save {{step: if Alice's middleName has a value, return it, else return "NMN"}} as "middle"` | saves "Lee" | saves "NMN" |

      - No new syntax and no `get` around it: the reference takes the `if` itself (`get (if …)` is refused on main). "NMN" is a value as any other.
      - **Nothing found is a no, and so is an empty collection of any kind** (Dan: "an empty set would be a false", "empty collections of any kind"): a list and a map with nothing in them. It is one rule, whichever way the line asks:

        | | `if {{x}}` | `if {{x}} has a value` | `if {{x}} is empty` |
        | --- | --- | --- | --- |
        | an empty list | no | no (main: yes) | yes |
        | an empty map | no | no (main: yes) | yes (main: no) |
        | an empty text, `null`, not there | no | no | yes |
        | 0, `false` | no | yes | no |
        | a list with one thing in it, a `null` too | yes | yes | no |
      - A filter covers only what its parentheses hold (parts 14 and 17), so a value to fall back on that does not fit the filter stands outside them: `{{step: get (("abc", or 42) that is a number, or "none")}}` gives 42, and "none" where no number is there. Gone through with Dan, and built with the filter on a list of values.
      - As built (tried): with a thing of the page it works, `if the "Middle" Textbox has a value, return it, else return "NMN"`, in `{{step: …}}` too. **With data `it` fails:** `if {{alice.middleName}} has a value, return it` says "the phrase before returned nothing, so there is no "it" here". After `get {{alice.middleName}}, then if it has a value, return it` the answer is `true`, which is what the `if` found out. An empty list and an empty map count as having a value, and an empty map is not `is empty`, as the table above has it. 0 and `false` are values, and stay so: whether one is there and whether it is true are two questions (the chat's recommendation, told to Dan).
      - Follow-up work: code: `it` after an `if` is what it asked about, for data as for things; `has a value` and `is empty` by one rule with the bare `if`, for an empty list and an empty map. Generated docs, guide and tests.
      - **It is the same for every kind** (Dan, 2026-12-31): an element type, a data type, a defined type, a saved value or one written out. **`it` is the subject of the condition**, as the line names it, and never the answer yes or no. So where the line asks about a part, `it` is that part: after `if the 1st Row's label is "Ada"` it is the label, as it is the middle name and not Alice above.

        | after this `if`, `return it` gives | ruled | main |
        | --- | --- | --- |
        | `if the "Middle" Textbox has a value` | the Textbox, which reads "Lee" | the same |
        | `if the "Middle" Textbox's label is "Middle"` | the label, "Middle" | `true` |
        | `if the 1st Data Row in {{users}} exists` | that Data Row | `true` |
        | `if the Page's url contains "about"` | the url | `true` |
        | `if {{alice.middleName}} is "Lee"`, `if "abc" is "abc"` | the value | fails, there is no "it" |
      - Open, from the chat: what `click it` does after a condition on a part, as a label can't be clicked. On main it fails, "it" has nothing to refer to. After a `get` of a value, a press goes to the thing from before it (a call of the chats, open-items 405). With 0.4.
      - Open: which one is `it` where the `if` asks about two (`if {{a}} has a value or {{b}} has a value`).
  - As built (tried): for things it works, `click (the "Save" Button or the "OK" Button) that is displayed` clicks "OK" where "Save" is hidden. A list of values with a filter is refused: "what is said here describes a thing, and this is a value". In a reference there are `$firstNonBlank` and `$firstNonNull`.
- **A list of steps or of assertions may not.** It holds no things, so there is nothing to filter:
  - Refused: `(click the "Save" Button, or click the "OK" Button) containing "A"`
- **No first how-many word inside a list of things** (part 28 stands):
  - Refused: `click (every 2nd Row, and any 3rd Checkbox)`. Written as two steps: `click every 2nd Row, click any 3rd Checkbox`
  - It follows for a list with one item: `click (every 2nd Row)` and `click (every 2nd Row) containing "A"` are refused. A place word is no how-many word, so `(the 2nd Row)` stays.
  - It stays in front of a list: `at least 2 of (the "A" Row, the "B" Row, and the "C" Row)` (part 14).
  - It is about the first one only. A later one, which filters (part 15), may stand in a list: `click every Row with (at least 2 Cells, and exactly 1 Link)`. In a list of steps or assertions each item has a first one of its own: `(click every Row, or click any Checkbox)`. Both are read from the ruling by this chat; Dan was not asked.
- **Open, for when it is looked at again:**
  - Whether a thing that is found twice in one list is used once. As built, `click (the 1st Checkbox and every Checkbox)` clicks the first twice, which leaves it not checked. By this part that line is refused, but two items can still name one thing: `click (the 1st Checkbox, and the "Terms" Checkbox)`.
  - A list of things looks for all its items at once, and a list of steps for one after the other (part 31). So where "Save" comes later than "OK", `click (the "Save" Button, or the "OK" Button)` clicks "OK", and `(click the "Save" Button, or click the "OK" Button)` clicks "Save".
- **As built:** the filter after a list of things reads and runs as said, without the comma of part 21. `click (every 2nd Row)` reads, with and without a filter after it.
- **Follow-up work:** code: a how-many word is refused as the first of an item in a list of things, from the word's own list of places (part 27), with a message that says how to write it. Then the lines already written, not counted. Generated docs, guide, and tests.
- **Principle wording:** none changed.

**Part 33, a saved number, name or position before an element type: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** right before an element type it is written which of them is meant. With 3 saved as `n`, and `Total` saved as `name`:

| Step | Means |
|---|---|
| `click {{n}} number Cells` | `click 3 Cells` |
| `click 'number: {{n}}' Cells` | `click 3 Cells` |
| `click the {{n}} position Cell` | `click the 3rd Cell` |
| `click the 'position: {{n}}' Cell` | `click the 3rd Cell` |
| `click "{{name}}" Cells` | `click "Total" Cells` |
| `click {{n}} Cells` | a raw reference: a warning while writing (part 30), and when it runs `click 3 Cells` |
| `click {{name}} Cells` | a raw reference: a warning while writing, and when it runs it stops with an error, since `Total Cells` is nothing the grammar reads |

- **The word after converts, there as everywhere** (Dan, 2026-12-28): `{{n}} number` is the number that `n` is read as. So where `n` holds the number 3 or the text "3", `click {{n}} number Cells` does in all things what `click 3 Cells` does.
- **Both ways of writing it stay** (Dan), since they have different jobs, the same for every value type:
  - `{{n}} number`, the word after, converts what `n` holds.
  - `'number: {{n}}'`, the label, says what is expected there, so a block knows it, and what does not fit is refused.
  - Where it shows, with the number 3 saved as `n`: `ensure {{n}} text is "3"` passes, and `ensure 'text: {{n}}' is "3"` fails ("takes a text"). For a number and a position no value was found where the two end otherwise; only the message is another.
- **The same wherever a number stands before an element type:** `click the first {{n}} number Cells`, `click the only {{n}} number Cells`, `click every Row with exactly {{n}} number Cells`, and each with the label. What is refused with a plain 3 (`every 3 Cell`) is refused with these.
- **Before a value type as well** (Dan, 2026-12-28): with 3 in `n`, `save {{n}} number emails in the Row as "a"` saves an array of 3 email address texts under `a`, as `save 3 emails in the Row as "a"` does. Dan wants a test of it with the build.
- **A position is a value type of its own, `position`:** it is read from 3, "3", `3rd`, `first`, `last` and `2nd to last`. With `every` it is as `every 3rd Cell`: `click every {{n}} position Cell`.
  - The place words and the value type come from one source, the grammar's.
- **In the editor:** where a number stands, the right-click menu offers a number or a reference. A reference picked there gets its `number:` by itself, from what the grammar's slot takes. The editor has no rule of its own for it.
- **The spelling** is the one of held call 27: single quotes around it all, the kind, a colon, the reference.
- **The warning names both clear forms,** `'number: {{n}}'` and `"{{n}}"`. That is the coordinating chat's wording, which Dan's answer followed.
- **`at least {{n}}`, `at most {{n}}` and `exactly {{n}}`** need no kind: only a number can stand there (part 10).
- **As built:**
  - Right before an element type every reference is the name. `click {{n}} Cells`, `click the only {{n}} Cells` and `click 'number: {{n}}' Cells` look for Cells called "3".
  - After `at least` and `exactly`, `'number: {{n}}'` is refused.
- **Tried in a copy:** a reference with `number:` is read as a number wherever one may stand, with one line changed (`src/backbone/engine.ts`) and no conflict. With the bare name taken out of the grammar's `name`, `click {{n}} Checkboxes` clicked 3 of them, by the filling in of part 30. Finding the number of `'number: {{n}}'` when the step runs is still to be built: in the copy `click the first 'number: {{n}}' Checkboxes` read, and did not run.
- **Tried in a copy, the word after:** with the form of part 34 and the bare name gone, `{{n}} number` and `{{n}} position` before an element type read with no conflict, and all the ways above ran as with the 3 or the `3rd` written out.
  - By the templates alone it does conflict, since `the only {{x}} …` is told apart only by the second word after it. So the reference and its word are read as one where an element type, or what describes it, comes next, as `3 of` is read as one now. It is one rule: a value read as a kind stands where that kind may stand. Before an element type that is `number`, for how many, and `position`, for which one.
  - Before a plural value type it reads as well, with that added to the rule in the copy: `save {{n}} number emails in the Row as "a"`. It was read there and not run, with four value types, and not held against the lines already written.
- **As built, a position:** `click the {{n}}rd Cell` runs, by the filling in of part 30, and has its warning. `'~position: {{p}}'` takes a word, `first` or `last` among them, but no number.
- **Follow-up work:** code: the changes tried, the value type `position`, and the value found when its phrase runs; the warning; the right-click menu from the grammar's slot. Of about 9,100 lines already written, three stop reading once the bare name goes: `wait for the {{name}} Download` in a test takes double quotes, `click {{which}} Button` stands in a comment, and `enter the {{cell}} text into the "Name" Textbox` in a test is about a saved Cell, not a name, and has to be looked at. Generated docs, guide, and tests.
- **Principle wording:** none changed. It follows `AGENTS.md` 24 and 25.

**Part 34, a value type does not stand right before an element type: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** `the date Cell` goes. A filter after the thing says what its date has to do with it. On a page with three Cells, "Total", "12/25/2026" and "Due 12/24/2026":

| Step | Means | Clicks |
|---|---|---|
| `click every Cell containing a date` | there is a date somewhere in it | "12/25/2026", "Due 12/24/2026" |
| `click every Cell that is a date` | the whole Cell is a date, a full match | "12/25/2026" |
| `click every date Cell` | refused | |

- **The same as an assertion:** `ensure the 2nd Cell contains a date`, `ensure the 2nd Cell is a date`. And it is so for every value type.
- **Why:** `date` in front does not say what it has to do with the Cell.
- **Beside earlier rulings:**
  - No ruling was found for the form that goes. It came with the first grammar of 2026-12-13.
  - `that is a date` is what Dan held on 2026-12-13: `the Cell is an address` is the assertion, `the Cell that is an address` the filter.
  - It turns around a call made while building (L1565, in A4 of the triage), that `is a date` of a thing is refused as it is read, since no thing is a date.
- **`is` keeps one meaning for each kind of word after it,** and the word tells which:
  - `is checked`: a state.
  - `is a Button`: what the thing itself is. An element type has a capital.
  - `is a date`: what the thing says, all of it, as in `is "Total"`. A value type has none.
- **As built:** `every date Cell` picks what the whole Cell is, and `containing a date` works as said. `is a date` and `is not a date` of a Cell read, and stop when they run ("no thing is a date"), but `is (a date or a number)` of the same Cell passes. `that equals a date` picks what `that is a date` is to pick.
- **`equals a date`** stays beside `is a date` (part 42), and as a filter it is `every Cell equaling a date`. `that equals` goes, since it has that filter form (part 17).
- **Follow-up work:** code: `ValueType:kind` goes from `noun.core`, with a message that offers both filters; `is` with a value type of a thing (`ofType` in `src/lexicon/evaluate.ts`), for every value type, with `not`, as a filter and as an assertion. One line already written has the form that goes, the grammar's example `click the number Cell`. Tests that hold the refusal, generated docs, guide.
- **Principle wording:** none changed.

**Part 35, where a phrase looks when it says no place: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** it looks in the current context. That is one rule, for value types as for element types.
  - `in the 1st Row, ensure the emails' count is 4` looks in the 1st Row, as `in the 1st Row, click the Cell` does.
- **A value type is matched against the text value of the context** (Dan, 2026-12-28), whatever the context is: an element, a whole page or document, or a text. What counts as the text of an element belongs to 0.3.
- **Data is a context as well,** also a text written on the spot. What follows is then looked for in that text:
  - `in "Write to a@x.com or b@x.com", ensure the emails' count is 2`
  - `in "{{note}}", ensure the emails' count is 2`
- **Only text is searched for a value type. Data made of properties, as a profile or a user, is no text** (Dan, by voice, 2026-12-29). A property is read by its name, `{{url}}`, and never matched. So with Shop, whose `url` is "https://shop.com", in effect:
  - `using Shop: log "{{url}}"` logs "https://shop.com".
  - `using Shop: ensure the url is "https://a.com"` looks on the page.
  - Whether data that is found, as a row of orders from a response, has a text to search belongs to 0.3, and is to be asked there.
- **The default context is a context like any other,** only one that nobody has to write.
  - The profile defines it, and nothing fixes it as "the page". For a browser it is the whole page. For the desktop or anything else it is what that profile says.
  - A profile may set data as its default too. With that text as the default, `ensure the emails' count is 2` does what the first line with the text does.
- **Dan's condition:** elegant, with no exceptions to the rule and no patches. So the default goes through the same code as a context that is written.
- **It closes** what part 10 left open, how `count` is worded: `the emails' count` beside `the Rows' count`.
- **Page and data are contexts side by side** (Dan, by voice, 2026-12-28, later the same day). They nest in each other and do not get in each other's way.
  - A thing looks in the nearest context that can hold it. If none of those written can, it looks in the default context.
  - `for every Data Row in {{orders}}: in the "Contact" Section, enter "{{name}}" into the Textbox`: the Textbox is looked for in the Section, `{{name}}` comes from the row.
  - `in "{{note}}", click the "Go" Button` clicks the Button on the page: a text can hold no Button. This replaces what stood here before, that it stops.
  - **No error for such a wording,** though nobody should write it. Dan: "we don't want to like tweak and try to force people into some things, because then we have to account for every edge case". A step can come out like that when references fill it in.
  - **What it costs, told to Dan:** with a data context written by mistake, a click goes to the page and does not stop.
- **Follows from the rule, not asked of Dan:**
  - With a context of several, `in every Row, ensure the emails' count is 4` asks it of each Row in turn (part 11).
- **A value type says what a value is,** never where it came from or whom it belongs to (Dan, 2026-12-28, as the general principle for value types). A place or an owner is said by other words of the line.
- **`the url` has no rule of its own** (Dan, 2026-12-28). It is matched in the text of the context, as `the email` is:
  - `in the 1st Row, ensure the url is "https://a.com"` looks in the 1st Row.
  - `ensure the url is "https://a.com"` looks in the text of the default context.
  - The address needs its owner named: `ensure the Page's url is "https://shop.com"`. That reads and runs as built, in a Row's context too.
- **As built, what goes against it:**
  - A value type with no place is refused when the step runs, in every context and in none: "nothing says what the email is looked for in" (`nowhere` in `src/steps/bind.ts`). `the emails' count` is refused by the grammar.
  - `the url` with no place, or with only a context, is the Page's address (`namesOwn` in `src/steps/bind.ts`). `url` is the only value type with such a rule: no other is also a member that is said with no owner.
  - A value as a context stops the step: "a value is nothing on the page" (`elementsOf` in `src/steps/lexrun.ts`). So does a row of data: `in the 1st Data Row in {{orders}}, click the "Go" Button`.
  - Page and data go side by side only in a loop over data, where the row stays at hand inside a Section, and also with the Section outside the loop. There is no general way for it.
  - The default is fixed in the code: the tab's page, or the window of the app in focus. A project that defines the type `Default Context` for itself is not refused, and nothing changes.
  - What a profile can set is another thing, the `Main Area`: an element of the page, never a text. It is no written context: the finder has a way of its own for it (`unplaced` in `src/steps/finder.ts`).
  - With a Main Area, `Default Context` means two things: `in the Default Context, click the "Publish" Button` looks in the Main Area, and `click the "Publish" Button in the Default Context` on the whole page.
- **Tried in a copy:** the grammar takes `the emails' count` with one form more and no conflict, and all of some 9,100 lines already written still read. A quoted text before the comma does not clash with a quoted name, which always has its type after it (`in the "Contact" Section, …`). With a Row, a Section, a Cell in a Row, a text and no context the counts ran as ruled. Not tried: a default set by a profile, several places at once, and a desktop app.
- **Follow-up work:** code: one list of the contexts a step is in, page and data alike, in which every phrase takes the nearest that can hold what it looks for; the default as its first entry, from the profile, in place of the fixed one; then what becomes of `Main Area` beside it. Generated docs, guide, and tests, on a page, in an app and on data. The rule for `url` goes, and the 8 lines already written with a plain `the url`, which all mean the address, take `the Page's url`.
- **Principle wording:** none changed. It follows `AGENTS.md` 22 and 25.

**Part 36, a reference that nothing has saved: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** it is never a blank, and never disappears. It stays in place as it is written. What the step does then goes by the quotes around it:

| Written | Is | The step |
|---|---|---|
| `{{nmae}}` | a piece of the grammar, with nothing there | stops with an error |
| `'{{nmae}}'`, `'number: {{nmae}}'` | a value that is `null`, with a label or without | stops with an error wherever a value is needed, and names the reference; goes on where `null` fits |
| `"{{nmae}}"` | a text, the letters `{{nmae}}` | goes on |

- **Dan's reason:** bare it is used as grammar, and is neither a keyword nor a spacer nor a thing, so it is syntax that does not exist. In single quotes it is one thing of its own, only with nothing in it. In double quotes it is a text, and one sometimes wants to save or use a reference that is not filled yet.
- **It is so for every bare one,** also where the grammar has a place for a value (Dan, asked about this very line): `enter {{nmae}} into the "Name" Textbox` stops when it runs. Curly brackets are no part of the grammar, and what is no quoted value either is nothing. In an `if` as well: it does not count as "no".
- **To ask whether something was saved,** the single quotes are written: `ensure '{{nmae}}' is not resolved` passes, and `if '{{nmae}}' is not resolved, …` goes on. Bare it stops, by the rule.
  - `is resolved` said of a text in double quotes stays (locked by Dan, 2026-12-05: `ensure "{{message}}" is fully resolved`). It asks whether every reference in the text is filled, so `ensure "{{nmae}}" is not resolved` passes too, as built. Dan finds the single quotes the better form here.
- **A comparison with nothing stops,** in an `if` too (Dan): `if '{{nmae}}' is "Done", click the "Go" Button` fails and names `{{nmae}}`. If it only skipped the click, a mistyped name would never be noticed.
- **It can be guarded** (Dan), since a condition stops at the first part that decides it: with `and` at the first that is false, with `or` at the first that is true. What comes after is not looked at, and cannot fail.
  - `if '{{status}}' (is resolved, and is "Done") then click the "Go" Button` skips the click where nothing has saved `status`.
  - The same with two whole assertions: `if '{{status}}' is resolved, and '{{status}}' is "Done" then click the "Go" Button`. With `or` they are a list in parentheses (part 31).
  - `then` marks where the condition ends and what it does begins (Dan, 2026-12-11, 15:26). As built it is optional, a comma or a colon does the same, and a comma right before `then` is refused.
  - As built, the line with two whole assertions does so, with `and` and with `or`. The list after one reference is refused: "resolved" is taken for a state of elements there, and with nothing saved the step stops before it asks.
- **Never saved and saved with nothing in it are two questions** (Dan, by voice, 2026-12-28), since a forgotten save and an empty field are two problems. `is not resolved` asks whether it was never saved, `has no value` whether there is nothing in it, for whatever reason:

| `x` was | `ensure '{{x}}' is not resolved` | `ensure '{{x}}' has no value` |
|---|---|---|
| never saved | passes | passes |
| saved as an empty text | fails | passes |
| saved as `null` | fails | passes |
| saved as "Total" | fails | fails |

  - `is resolved` and `has a value` are the opposites, line by line.
- **Not asked yet:** whether `'{{x}}' does not exist` takes `null` too, as the rule of part 6 suggests.
- **Beside earlier rulings:**
  - It replaces batch 14 (Dan, 2026-12-08: an unfilled reference that is used is a warning and a flag, not a failure) for bare references, which Dan confirmed, and for those in single quotes where a value is needed. In double quotes batch 14 stays: the step goes on, the log has the warning, and a later failure names the step.
  - It replaces the lock of 2026-12-05 that a reference which is the whole value reads as `null`, for bare ones. In single quotes that lock stays, so that a step can ask whether it is there. What else stays of it: inside a text it stays as written, and is filled in later.
  - It fits held call 27 (`'{{x}}'` is one sealed value), and parts 30 and 33: the editor's warning for a raw reference stays, and the step stops when it runs.
- **It does not guess what was meant** (Dan): with `nmae` never saved, `ensure the Row does not contain "{{nmae}}"` passes, since the Row does not say those letters. The log has the warning.
- **Inside a longer text it is the same** (Dan, on examples): a reference is filled in, one that nothing has saved stays as written, and the step goes on with a warning in the log, no error. It may be meant so, and the step does not guess.
  - Saving such a text gives no warning (Dan, by voice, 2026-12-28): nothing is wrong yet, since the reference may still be saved. The warning comes when the text is used and the reference is still unresolved. It works so as built.
  - **To come back to after the build** (Dan's idea, not ruled): a setting for a step that allows unresolved references, or makes them an error. The setting `unresolved` (`warn`, `error` or `off`) is the place to start from.
- **Where a step fails with one in double quotes,** its message says plainly that the reference is not resolved (Dan).
- **As built, what goes against it:**
  - `click the {{pso}} "Go" Button` drops the reference and looks for `the "Go" Button`, by the filling in of part 30.
  - `if {{nmae}} is "Total", …` is skipped without a word. `if 'text: {{nmae}}' is "Total", …` stops, as ruled.
  - `enter {{nmae}} into the "Name" Textbox` types `{{nmae}}`, and `save {{nmae}} as "t"` saves it.
  - `ensure the Row contains "{{nmae}}"` and `click the "{{pso}}" Button` stop. By the ruling they look for the letters.
  - `ensure {{nmae}} is not resolved` passes.
  - After `save "{{nmae}}" as "t"` and `save "Bob" as "nmae"`, `enter "{{t}}" into …` types `{{t}}`. With `save "Hi {{nmae}}" as "t"` it types "Hi Bob", as it should (Dan, 2026-12-07: a value saved with a reference in it is filled in when it is read).
- **As built, what fits:** `'{{n}}'`, `'number: {{n}}'` and `'Button: {{x}}'` stop, and name the reference: in `click '{{n}}' Cells`, `enter '{{n}}' into …`, `save '{{n}}' as "t"`, and each comparison. `ensure '{{n}}' is not resolved` passes.
- **As built, more that does not:** `ensure '{{n}}' has no value` and `ensure '{{n}}' has a value` stop where nothing was saved, and also where an empty text was ("`{{n}}` holds nothing"). `ensure '{{n}}' does not exist` stops too. The column for `is not resolved` holds, for never saved, an empty text and "Total".
- **Follow-up work:** code: the places above, and one message for all that stop, which names the reference and says that nothing has saved it; what the setting `unresolved` still covers, now that it is about double quotes only. Generated docs, guide, and tests.
- **Principle wording:** none changed.

**Part 37, what is a reference, and what is only curly brackets: decided** (Dan, by voice, 2026-12-28)

- **In a written step:** `{{name}}` is a reference, and `\{{name}}` is the letters `{{name}}`. With "Bob" saved as `name`:

| Step | Types |
|---|---|
| `enter "Hi {{name}}" into the "Name" Textbox` | `Hi Bob` |
| `enter "Hi \{{name}}" into the "Name" Textbox` | `Hi {{name}}` |

- **In the editor a reference is a pill of its own.** It is added by picking it, and only its name is typed into it, never the brackets.
- **What is typed into a text, or into any other value, is that value and never a reference.** Curly brackets typed there are escaped by the editor: it shows `Hi {{name}}` as plain text, and the written step has `Hi \{{name}}`. Nobody has to type the escape.
- **Text that comes from the page or from data is never a reference** (locked by Dan, 2026-12-05: double braces that arrive in data, a payload or page text are never taken for templates). It stays text when it is saved and read again.
- **Beside earlier rulings:** a saved text is still filled in when it is read (Dan, 2026-12-07) where somebody wrote a reference in the step: `save "Hi {{name}}" as "t"`. Part 36 is about such a reference too, where nothing has saved the name.
- **Not asked of Dan:** a reference somebody writes in a data file on purpose (`greeting: "Hi {{name}}"`). As built it is filled in when it is read. The lock is about brackets that only happen to be in the data; how the two are told apart in a file is to be settled with 0.4.
- **As built, what goes against it:**
  - With a Cell that says `Hi {{name}}`, `save the Cell text as "t"` and then `enter "{{t}}" into the "Name" Textbox` types "Hi Bob". A value saved from code does the same.
  - The escape is lost in a save: after `save "Hi \{{name}}" as "t"`, `enter "{{t}}" into …` types "Hi Bob". `[~raw: {{name}}~]` is kept.
  - In the editor `{{name}}` typed into a text becomes a reference, and a text with a backslash in it is shown as it is written, escape and all (`segmentsOf` in `src/workbench/site/sentence.js`; read in the code, not tried).
- **Follow-up work:** code: a saved value remembers which references were written in the step, and nothing else in it is ever filled in; the escape kept through a save. Generated docs, guide, and tests. With the editor investigation of part 12: the pill, the escaping both ways, also of a backslash that is itself typed before a bracket, and pasted text.
- **Dan's ideas for the editor work, not ruled** (2026-12-28):
  - The editor keeps track of the references, points out one that nothing saves, and offers a library of them, in the toolbox or beside it.
  - The pill has a drop-down of the references already defined: first those in scope, and below them those that are out of scope or not certain, which can still be picked. A new name is typed in as free text.
  - A reference is put into a text where the cursor stands, by a right-click and "insert reference". The text then holds its pieces one after the other, typed words and pills, with no `and` and no commas, unlike a list.
    - As built, much of it is there: a text value is one block with a field for each piece. `"Hi {{name}}, welcome"` shows the words `Hi `, the pill `name` and the words `, welcome`, and is written back the same (tried on screen, also with two pills side by side).
    - What is missing: "Insert a reference" is in the right-click menu, but always puts the pill at the end. A text with a backslash in it is shown as one raw field with no pills. The name in front of an element type is one field with no pills (read in the code, not tried).
  - One value block for every value: typed characters and pills in a row, and the kind (text, number and so on) set on the block. Dan's example is a number, `22` with a reference for the third digit.
    - The kind is picked from a drop-down: text unless another is picked, text and number at the top, and then every other value type defined in that scope. The list comes from the grammar and the profile, not from one of the editor's own (part 12).
    - As built, the editor has one block for a text, a number and a reference. It works out which from how the value is written, and a reference put into a number makes it a text, with a space before the pill (read in the code, not tried).
    - With 5 saved as `x`, `ensure "22{{x}}" number is 225` passes: the characters are joined first, and the word after makes it a number. `save "22{{x}}" number as "t"` works too.
    - `'number: 22{{x}}'` is refused: "single quotes hold a value or one reference, never a text around one". That is held call 27, one sealed value. So the form for this is the word after, or call 27 is opened again. For Dan.
    - `click "2{{x}}" number Buttons` is refused as built. Part 33 has the word after for a reference on its own, and does not speak of a text with one in it.
  - The editor for a profile, with what is inherited in gray, edits any data (part 46).
  - **The `using` block** (Dan's direction, 2026-12-29, for the editor work, not to be built now):
    - It is a block of its own with a color of its own, and not a choice in the drop-down of `in` and `for`, so that nobody takes one for the other.
    - Dragged in, it already holds everything in effect at that place, as pills in their order, with an arrow or the like between them for which overrides which.
    - Pills are added, taken out and replaced. To have only `the 2nd Row` in it, the others have to be taken out one by one, so nobody switches a profile off by accident.
    - A profile that holds for the whole run is shown too, but fixed, and cannot be taken out.
  - **A name with a `$`** (ruled by Dan, 2026-12-29, parts 44 and 48) is shown without the `$`, in a style of its own, and stored with it.
  - **Where a member's name gets a `$` later** (ruled by Dan, 2026-12-29): the workbench says that steps would break, shows them and offers to update them. It changes nothing by itself.
  - For a block with several profiles (part 45), the workbench shows, as information and not as an error, what in it is overridden and by which profile.
  - Open: how the scope is worked out, across profiles too, and whether a new name is typed into the pill or made in a step of its own.
- **Principle wording:** none changed.

**Part 38, no `whose`: decided** (Dan, by voice, 2026-12-28)

- **`whose` goes.** A member of a thing is asked of with `with`, in the same filter forms as everywhere else, so `containing` is always the filter and `contains` always the assertion. A Row has the label "Tax A" and says "B one":

| As built | As ruled |
|---|---|
| `click the Row whose label contains "A"` | `click the Row with a label containing "A"` |
| `click the Row whose label is "Tax A"` | `click the Row with a label that is "Tax A"` |
| `ensure the Row whose label contains "A" contains "B"` | `ensure the Row with a label containing "A" contains "B"` |

- **A small letter is a member, a capital is an element:** `with a label` asks the thing's own label, and `with a Label` is about a Label element. That is Dan's call of 2026-12-13 (01:09, held with a doubt).
- **`with` does not mean "inside"** (Dan): a label may stand outside the thing it names. Which Label elements `with a Label` finds is in part 40.
- **Beside earlier rulings:** the same as Dan's lock of 2026-12-08 (no built-in `whose`; a project may define it). `whose` came back with the build of 2026-12-22, and no ruling was found behind that. It closes the open point on `whose` in part 17.
- **As built:** `with a label containing "A"` is refused: "label" is a member, and the line has to say whose it is. The grammar has the form; a later check (`memberMisfit` in `src/backbone/fits.ts`) stops it. With that check off, in a copy, the line reads and then stops when it runs, since `with` does not hand the Row on to its label.
- **`not` after the label, or in front** (Dan, by voice, 2026-12-28). `a label not containing "Apple"` is a group of its own and says two things: there is a label, and it does not contain "Apple". Of three Rows, the 1st has the label "Apple", the 2nd "Banana" and the 3rd none:

| Step | Clicks |
|---|---|
| `click every Row with a label not containing "Apple"` | the 2nd Row |
| `click every Row not (with a label containing "Apple")` | the 2nd and the 3rd Row |

  - This is ordinary filtering, with no rule of its own. As built it works so with an element: on Rows that hold a Label element, `with a Label not containing "Apple"` clicks the 2nd, and `not with a Label containing "Apple"` the 2nd and the 3rd. With parentheses after `not` the line is refused as built.
  - `whose label does not contain "Apple"` clicks the 2nd and the 3rd as built. So a line that has it becomes the one with `not` in front, to keep its meaning.
- **Follow-up work:** code: `with` takes a member of the thing before it, for every member and in one general way, and `whose` is taken out; the message for a typed `whose` is to be settled with the build. The editor writes `whose` itself (part 12). Of the lines already written, 72 in 23 files use it. Generated docs, guide, and tests.
- **Principle wording:** none changed.

**Part 39, fewer done than the line says: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** `click 3 "Pick" Buttons`, where one of the three goes away before its turn, clicks the two others and then fails, and the message says "2 done, and it needs 3". It fits part 3, by which too few is no match.
- **As built:** it does so where the page has just the three, and with `the only 3` too. `every` and a plural with `any` click what is left and pass; Dan was not asked about these two.
- **As built, not so:** with a 4th "Pick" Button on the page, `click 3 "Pick" Buttons` clicks the 1st and then stops, since "element 2 of 3 cannot be told apart since the page changed". The 3rd is not clicked.
- **Follow-up work:** code: the case with a 4th Button. Tests.
- **Principle wording:** none changed.

**Part 40, two pairs of opposites, `containing` and `in`, `with` and `of`: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** `containing` and `in` are about nesting, one thing inside the other, seen from each side. `with` and `of` are about belonging, seen from each side, and what belongs to a thing need not be inside it.
- **What belongs to what is said once,** in the definition of the owner's type, and both words read it, from opposite ends. `of` goes from the owner to the part, `with` from the part to the owner. A Label "Name" stands beside a Textbox:

| Step | Clicks |
|---|---|
| `click the Label of the "Name" Textbox` | the Label |
| `click the Textbox with a Label` | the Textbox |

- **A Label that is only somewhere inside** is not the thing's own. A Row holds a Textbox with a Label: `the Row containing a Label` finds the Row, and `the Row with a Label` does not.
- **Where a type says nothing about a part,** it belongs by being inside, as for `of` today (Dan, 2026-12-09). So `the Row with a Button` and `with at least 3 Cells` stay as they are.
- **`has` goes with `with`,** as its assertion form (part 16): `ensure the "Name" Textbox has a Label` passes.
- **Beside earlier rulings:** it is what Dan locked on 2026-12-09 ("`of` and `with` are inverses … `in` is plain containment") and 2026-12-12 (`with` for a part "such as its label, which need not be inside it; `containing` is only what is inside").
- **`Label` and `label`** have a default each, and a type can set its own (Dan; held calls 39 and 40): `of` for which Label elements belong to it, `members` for the text of its label.
- **As built, what goes against it:**
  - `with` and `has` look only inside. `click the Textbox with a Label` finds nothing where the Label stands beside it, and `the Row with a Label` finds a Row for any Label in it.
  - A type can only choose among a few built-in ways for `of`. A query of its own (`of: { Label: 'css=.title' }`) is taken without a word and then means "inside". That a type cannot define it freely goes against Dan's rule that everything can be overridden, and is for the talk on overriding that Dan parked.
- **Follow-up work:** code: `with` and `has` read the `of` part of the owner's type, by the same code as `of`; a query in `of` works or is refused with a message. Generated docs, guide, and tests.
- **Principle wording:** none changed.

**Part 41, members, and one root above things and values: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** one root stands above the element types and the value types, and holds what works on everything, such as `count`.

| Level | Holds | Example |
|---|---|---|
| The shared root | what works on everything, such as `count` | `the Rows' count`, `the emails' count` |
| `Thing`, the root of the element types | what only things have, such as `label` | `the Row's label` |
| The value types | no `label`, unless one is defined for a type | an address has none |

- **A member is inherited,** and any type can define its own. `label` is a default on `Thing`, so every thing has it, on a page, on a desktop or in data.
- **Locked with it,** of the calls held on 2026-12-18: 32 (a variant, a member and a conversion are three things; a member is read with a possessive), 36 (members are views of the whole, read only when asked), 39 (a label is a member: the tied label, then the name for screen readers, then a placeholder), 40 (label, error, options and the like are members; a capital and a small letter of the same spelling are two definitions).
- **37, that text is a conversion,** was left as held here, and is settled by part 53.
- **Four branches stand under this root** since 2026-12-29, and `Thing` as a level of its own goes: part 48.
- **Open:** what the shared root is called, and what else stands on it.
- **As built:** `Thing` and `data` are two roots with nothing above them. `count` is a member of `Thing`, and `the emails' count` is refused (part 35). `label` is a member of `Element`, one level below `Thing`, so what is not on a screen has none.
- **Follow-up work:** code: the shared root with `count` on it, once, and `label` on `Thing`. Generated docs, guide, and tests.
- **Principle wording:** none changed.

**Part 42, `is` and `equals` both stay: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** they are two words, each with a meaning of its own, though most of the time they give the same answer. So they are no unnecessary form of each other (part 16).
  - With a value they mean the same by default: `ensure the Status is "Done"`, `ensure the Status equals "Done"`. A type or a profile can define each by itself, so that one goes by what is shown and the other by what is stored.
  - `is` also asks for a state, `is checked`, and for what something is, `is a Dropdown`.
- **What something is goes up the line of its variants** (Dan). With Country Dropdown a variant of Dropdown, and one of them saved as `el`:

| Assertion | Result |
|---|---|
| `ensure '{{el}}' is a Country Dropdown` | passes |
| `ensure '{{el}}' is a Dropdown` | passes |
| `ensure '{{el}}' is an Element` | passes |
| `ensure '{{el}}' is a Button` | fails |

  - Not the other way round: a plain Dropdown is no Country Dropdown.
- **Beside earlier rulings:** the same as Dan's lock of 2026-12-11 (23:08, the three uses of `is`), and of 2026-12-12 (the two are similar words, no duplicate). The line of variants fits Dan's earlier lock that a variant is accepted wherever its parent is, and that being found by the parent's query is another matter. Since 2026-12-29 a parent always finds its variants (part 48).
- **As built, what goes against it:** `is a Dropdown` asks whether the query of Dropdown finds the element, and does not look at the line of variants. The table holds where Country Dropdown is a real `<select>`. With a Star Dropdown of the project's own, built on Dropdown and drawn as a plain box, `ensure the Star Dropdown is a Dropdown` fails.
- **Follow-up work:** code: `is a` with an element type goes up the line of variants, from the type the element was found as, and one that no type was said of is asked by the queries. Tests.
- **Principle wording:** none changed.

**Part 43, the states `focused`, `selected` and `active`: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** all three are general states, of the same kind as `checked`, for any type, on the page and among the built-ins. Each stands in front of a type as a filter and after `is` as an assertion. They are no part of a name.
- **They may overlap,** as `is` and `equals` do (part 42). Each type gives each word its default meaning, and a profile can define each anew. Dan: "It can have overlap, similar words, and allow us to override them in different ways for different profiles."

| Assertion | Passes by default when |
|---|---|
| `ensure the "Name" Textbox is focused` | the cursor is in it |
| `ensure the "Profile" Tab is selected` | it is the open Tab of the page |
| `ensure the "Profile" Tab is active` | the same |
| `ensure the 3rd $TAB is active` | it is the browser's tab in front |

- **They can also differ by type,** which is why there are two words (Dan: "That's the whole point of having two different words"). In an open Dropdown, where "Red" is chosen and the arrow keys have moved on to "Blue":

| Assertion | Result |
|---|---|
| `ensure the "Red" Option is selected` | passes: it is the chosen one |
| `ensure the "Blue" Option is active` | passes: it is the one highlighted |
| `ensure the "Blue" Option is selected` | fails |

- This is the last word of the day on it. It replaces two earlier ones: that `active` is for the browser only, and that a Tab of the page has `selected` only.
- **The browser's tab with nothing else said is the 1st,** as with every other type (Dan). Three Tabs on the page and three tabs in the browser, the 3rd active in both:

| Step | Takes |
|---|---|
| `click the Tab` | the 1st |
| `close the $TAB` | the 1st |
| `click the active Tab` | the 3rd |
| `close the active $TAB` | the 3rd |

  - **Dan's reason:** a tab can always be seen, active or not. What is hidden is what belongs to it: on the page the tab panel, in the browser the page of that tab. So a `$TAB` compares to a Tab on the page, and its page to the tab panel. Dan held it on this ground ("hold that"): it is the same as on the page.
  - `click the "Go" Button` clicks the one on the page of the 3rd tab, the page that can be seen, and `$URL` is the address of that page for the same reason.
  - The active tab is still the default context (part 44): it says where a thing is looked for, not which `$TAB` is meant.
- **The name `$TAB`** is part 44.
- **Still open with Dan:**
  - What becomes of the type `Active Element`, which is the element that has the focus.
  - What `active` and `selected` mean by default for the types not named here.
  - Not asked: whether a browser and an app in front are `active` as well.
- **As built:**
  - `focused` is a state: it has the keyboard focus. It works for a Textbox, a Button and a Tab on the page, and a type can define it for itself.
  - `selected` works for a Tab on the page. The Tab that is selected need not be the one with the focus.
  - `active` is not a known word.
  - A state asks for a tag of the type: `selected` is refused for a type that is not `selectable`, also where the type defines `selected` for itself.
  - `the Tab` with no place is the browser's tab the steps are in, not the 1st: `close the Tab` closes the 3rd here.
  - **A bug:** a state said of the browser's tab is not looked at. `close the disabled Tab` closes the one in front, and `close the 2nd current Tab` closes the 2nd.
- **Follow-up work:** code: the state `active`, with its default for the Tab of the page and for the browser's; which types take the three states; `the $TAB` with nothing else said is the 1st; a state said of it is used as a filter, or refused where it can't be asked of it. Generated docs and tests. How many lines already written say `the Tab` and mean the one in front is not counted.
- **Principle wording:** none changed.

**Part 44, the built-ins `$BROWSER`, `$TAB` and `$URL` in a step: decided** (Dan, by voice, 2026-12-28)

Read it with parts 49 and 54, which are later and count where they differ: `Browser` and `Browser Tab` for `$BROWSER` and `$TAB`, and a member `url` for `$URL`.

- **Ruling:** what PlayBlocks itself provides is written with `$` and capitals, in a step as in a reference. One thing has one name.

| Written | Is |
|---|---|
| `$BROWSER` | a browser |
| `$TAB` | a tab of the browser |
| `$URL` | the address of a tab |
| `$TITLE` | the title of a tab |
| `Tab` | a Tab that the page draws |

  - `switch to the 2nd $TAB` goes to the browser's 2nd tab, and `click the 2nd Tab` clicks the 2nd on the page.
- **Every built-in name is in capitals, all the way down a path** (Dan, by voice, 2026-12-28), the names after a dot too, so there is nothing to remember:
  - `{{$BROWSER.$TAB.$TITLE}}`, `{{$BROWSER.$BROWSER_NAME}}`, `{{$INITIATOR.$OS.$OS_NAME}}`.
  - Each name in a path has its `$` (Dan, by voice, 2026-12-29), since it belongs to the name. So a name is written the same way everywhere: `{{$BROWSER.$TAB.$TITLE}}`, `{{$TITLE}}`, `the $TAB's $TITLE`.
  - What a project or a profile defines itself is no built-in, and keeps its own spelling. So does what comes from outside, such as the name of an environment variable under `$INITIATOR` (follows from this, not asked).
- **A member can be named directly, without its path** (Dan, by voice, 2026-12-29), in a step and in a reference, "because they're unique and the dollar sign indicates what map they're coming from": `log $WAIT_TIME` is `log the $SETTING's $WAIT_TIME` (part 46).
  - **Every built-in name is unique,** so that the short form always works (Dan, by voice, 2026-12-29, later the same day): "give specific names so they don't conflict, like browser name versus machine name". There is no `$NAME`. A path has the same names as the short form, `log $BROWSER_NAME` and `log the $BROWSER's $BROWSER_NAME`.
  - Unique means one meaning for a name. That a tab is reached as `$TAB` and as `$BROWSER.$TAB` is no clash, and neither is that two browsers both have a `BROWSER_NAME`.
  - The short form is no path. `{{$TITLE}}` is the title of the page that can be seen, and `{{$TAB.$TITLE}}` the one of the 1st tab.
- **The `$` says that a name cannot be removed, and whoever defined it decided so** (Dan, by voice, 2026-12-29, part 48). What is built in cannot be removed, so every built-in name has it, a member too: `the $SETTING's $WAIT_TIME`, `the $TAB's $TITLE`. It is no mark for PlayBlocks' own: a project can give it to a member of its own, `$companyId` on `User`.
  - It replaces what Dan agreed to a little earlier the same day, that the `$` marks a PlayBlocks name wherever one of the project's could stand too.
  - Such a name is reserved as well (Dan, later the same day): defined in one place in the whole project, PlayBlocks' and the project's alike, and referenced from anywhere. A project's own `WAIT_TIME` without the `$` is allowed beside `$WAIT_TIME`. Its own `$` names can be in capitals too, `$VAT`. One that several things have a value for, as each user a `$companyId`, works on its own where it is clear whose it is, and is an error elsewhere. Details in part 48.
- **Some built-ins can only be read, and others can be changed during a run** (Dan, by voice, 2026-12-29), by the whole path or by the short form: `set $WAIT_TIME to "20 seconds"`. To set one that can only be read, `set $TITLE to "Hello"`, is an error. Each member says which it is.
- **They are types of a kind of their own,** built in, beside the element types, the value types and the data types under the shared root (part 48), and follow the same rules for contexts as any other type. They stand beside page and data (part 35): each thing looks in the nearest context that can hold it.

```
for every Data Row in the "Users" Data Table:
    in the 2nd $TAB:
        in the "Contact" Section:
            enter "{{name}}" into the Textbox
            ensure $URL is "https://bank.com"
```

| Thing | Kind | Found in |
|---|---|---|
| `{{name}}` | data | the Data Row |
| the Textbox | page | the "Contact" Section |
| `$URL` | built-in | the 2nd `$TAB` |

  - The one link between them: the Section is looked for on the page of the 2nd `$TAB`.
- **With no place said,** `$URL` is the address and `$TITLE` the title of the active tab, the page that can be seen, since that is the default context for the built-ins. A project can set another default, as for the page (Dan).
- **In the workbench** such a word has a style of its own, as its color, and does not show the `$` (Dan). That holds for every name with a `$`, the project's too, and the stored step has the `$` (Dan, 2026-12-29). The color comes from the grammar, not from a list of the editor's.
- **It replaces** Dan's ruling of 2026-12-03 that there is no `tab` at the top level, only the one under the browser. The `$` and the capitals of that day stay.
- **`the url` stays as it is** (part 35): `url` is a value type, found in the text of the context. `$URL` is the address.
- **Follows from "one name", to be confirmed by Dan:**
  - The plain `Browser` goes: `in the "Alice" Browser, click the "Go" Button` becomes `in the "Alice" $BROWSER, click the "Go" Button`. So does `Tab` where it means the browser's.
  - `$APP` in the place of `App`, by the same rule.
- **A path in a reference is read step by step,** with the same meaning as in a step (Dan, by voice, 2026-12-28). With three tabs, "Shop", "Bank" and "Mail", the last of them active:

| Reference | Gives |
|---|---|
| `{{$TAB.$TITLE}}` | "Shop": the 1st tab, and then its title |
| `{{$BROWSER.$TAB.$TITLE}}` | "Shop": the same tab, named from the browser down |
| `{{$TITLE}}` | "Mail": the page that can be seen |
| `{{$URL}}` | the address of "Mail" |

  - It replaces the meaning of 2026-12-03, by which `$BROWSER.tab` is the tab in front.
- **Still open with Dan:**
  - Whether small letters, `{{$BROWSER.tab.title}}`, stop with an error.
  - The new names. As built some 20 names stand in more than one place, such as `name` in five, the title of a tab and of an app, and `machines` as a built-in and as a setting.
  - Which machine a short `$OS_NAME` means: `$INITIATOR` and `$MACHINE` are both a machine, with the same members.
  - How a reference says the active tab.
  - Whether `{{$BROWSER}}` is the 1st browser too. As built it is the one in focus.
  - `$USER`: what is in it comes from the project.
- **As built, what goes against it:**
  - A `$` in a step outside a reference is refused: `"$" cannot stand here`. `$TAB`, `$URL` and `$TITLE` exist in no reference either.
  - Only the first name of a path is in capitals. The names after it are small: `{{$BROWSER.tab.title}}`, `{{$INITIATOR.os.name}}`.
  - `Tab` has both meanings. After `in`, `switch to` and `close` it is the browser's, after `click` the page's.
  - In the workbench a thing takes the color of what its phrase does with it, so a color of its own is a new rule there.
  - `{{$BROWSER.tab.title}}` gives the tab in front.
  - A `_` after the `$` reads in a reference, `{{$WAIT_TIME}}`, and finds nothing, as no built-in has that name.
  - What a browser can be given is named in quotes and in words, some by two names: `the Browser's "Locale" setting` and `"Language"` are the same.
- **Tried in a copy:** with `$BROWSER` and `$TAB` read as names of the types `Browser` and `Tab`, the lines read as with those, and `in the $BROWSER, click the "Go" Button` and `set the $BROWSER's "Screen size" setting to "390, 844"` ran the same. Not tried: `$URL`, telling `$TAB` from `Tab`, and the proof that the whole grammar stays free of conflicts.
- **Follow-up work:** code: the lexer and the rule that a type starts with a capital letter; the built-in types and their contexts in the list of part 35; `$TAB` apart from `Tab`; the references of the same names, with `$BROWSER.$TAB` as the 1st tab; the short names, and a check that every built-in name is unique, a project's own `$` names included; a member that says whether it can be set; every name in the built-ins in capitals, which touches some 70 places in 28 files outside the docs, the example project among them; the color as a role in the grammar. At most some 470 lines with `Browser`, 220 with `App` and 170 with the browser's `Tab` change, outside the docs. Generated docs, guide and tests.
- **Principle wording:** none changed.

**Part 45, a block lists the profiles in effect: decided** (Dan, by voice, 2026-12-28)

- **Ruling:** a block says which profiles are in effect in it, as an ordinary list. There is no special kind of profile, and no separate way to switch to one or to add one: to add, replace or remove one is to change the list.
- **Only `using` puts a profile in effect** (Dan, by voice, 2026-12-29, part 47). `in` and `for` open it as data, to read its plain values.
- **The list means what it says.** Only the profiles in it are in effect in the block, whatever is in effect around it.

```
using (Shop, and Slow):
    click the "Go" Button
```

| | Shop | Slow | In the block |
|---|---|---|---|
| `url` | shop.com | not defined | shop.com |
| `$STEP_PAUSE` | not defined | 1 second | 1 second |
| `$WAIT_TIME` | 5 seconds | 10 seconds | 10 seconds |

  - The order decides: where two define the same thing, the later one in the list overrides.
  - A profile brings what it defines and what it inherits by its own definition, and nothing from around the block.
  - A list can hold fewer profiles than the one around it, or none.
  - What holds for the whole run stays in effect under every list, and no step takes it out (Dan, by voice, 2026-12-29). That is the project's default profile. A profile in the list can override what it defines.
  - After the block the profiles from before are in effect again.
- **In the workbench** a new block starts with the profiles in effect at that place filled in, to add to, replace or remove from (Dan).
- **A profile that is deleted or renamed** is an error on saving wherever a list still names it, until the list is corrected (Dan). A change of the list around it is no error.
- **A user is no profile. A profile defines the type `User` and its users,** as it defines any other type (Dan, by voice, 2026-12-28, later the same day). `User` is no special word.
  - What a step reads of Alice, such as her role, is of the Alice that the profiles in effect define, also while Bob is the one who acts.
  - **Alice is a type herself, a data type (part 48), written without quotes** (Dan, by voice, 2026-12-29): the profile defines her as a kind of `User`, and what she has are her members. `User` above her is a convention only, and Alice can stand without it. Quoted text in front of a type is for finding something on a page.

| Data type | Is a kind of | Its members |
|---|---|---|
| `User` | none of the project's own | |
| `Alice` | `User` | `role` "admin", `login` "alice" |
| `Bob` | `User` | `role` "guest", `login` "bob" |

  - `log Alice's role` logs "admin", and `enter Bob's login into the "Login" Textbox` types "bob".
- **What a type finds of its kinds** (Dan, by voice, 2026-12-29):
  - **On a page** a type finds its variants too, always (Dan, by voice, 2026-12-29, later the same day). It replaces his lock of 2026-12-10, by which that was a choice. Details in part 48.
  - **A data type always finds its kinds,** and nobody has to list them. `every User`, `the Users` and `the Users' role` are about Alice and Bob.
  - **A data type that has kinds is a parent only** (Dan, a little later): it is not found itself, and its values are the defaults for its kinds. So what is found, at every level, are the ones with no kind of their own (part 48).
  - Which of the two a type is follows from the branch it starts from (part 48), so it needs no mark.
  - What is found is what the profiles in effect define.
  - **`the User`, with no `every` and no plural, is the first one,** whichever was defined first. It does not matter whether there are more.
  - **What else is decided for element types holds for data types too,** where it can. Built-ins are kept apart from it.
  - So the profiles in effect decide which users there are, and where two of them define an Alice, the later one in the list overrides, field by field (below).
  - As built, a user is a definition in a profile too, `define('user', 'Alice', { values: { … } })`, but a kind of definition of its own and not an element type. A reference reads it, `{{$USERS.Alice.role}}`, and `log Alice's role` is refused. An element type has to say how it is found on a page, and its members are read off the page and cannot be plain values. So no type goes without a query, and nothing goes through the kinds of a type.
- **Two definitions of the same thing are put together field by field, at the top level only** (Dan, by voice, 2026-12-28, later the same day). This holds for the profiles of a list, and for what a profile inherits in its own definition.
  - A field the later one gives replaces the earlier one. A field it does not give stays from the earlier one.
  - A field that holds fields of its own is replaced whole and never merged: an `address` with no `email` leaves no `email`.
  - The later one can take a field away, by giving it as `null`, and can add new ones.

| Alice's | Shop | Bank | With the list Shop, Bank |
|---|---|---|---|
| `login` | alice | not given | alice |
| `role` | admin | customer | customer |
| `password` | "abc" | `null` | none |
| `address` | city "Rome", email "a@x.com" | city "Oslo" | city "Oslo", and no email |

  - It fits what Dan held on 2026-12-07: "an empty slot falls back to the layer above" (10:09), and an inherited entry can be edited or deleted (10:28 to 10:34).
  - As built, a definition with `above: true` does just this, for a user and for an element type alike, with a profile inside another. Without `above: true` it stands alone, and nothing of the earlier one is left. So by this ruling the default is the other way round.
  - As built, `null` gives a user's value as `null`. For a part of an element type `null` is refused. A whole definition is taken away with `'off'`.
  - As built, three kinds of part are added to what was there and not replaced: the names of an icon, and the words and the verbs of a tag. By this ruling they are replaced.
- **It fits** what Dan held before: profiles have an order and the nearer one wins (2026-12-07 and 2026-12-10), and an inherited definition can be changed or removed (2026-12-07).
- **Still open with Dan:**
  - How a list with none is written, and whether what stays under every list is left out of the step's text.
  - Whether the settings that a test or a block gives without a profile's name, `profile({ waitTime: 5000 })`, and those that a step has set before, stay in effect under a list. They have no name to be listed by.
  - Which one is defined first where the types come from two profiles of a list.
  - How a user is said to act, `$USER` and `$USERS`.
  - How a definition says that it starts afresh and takes no field from the earlier one, as one without `above` does today.
  - A built-in to read which profiles are in effect.
- **As built, also in effect without being named:** the built-in profiles for a platform, such as Pega or Salesforce. Each is switched on by what a page shows, on that page only, and the setting `builtInProfiles` can pin it on or off. And the settings given for one launch, which are no profile.
- **As built, what goes against it:**
  - One profile is named at a time: `profile('Pega')` for a block, `{ profile: 'Pega' }` for a step. No line of a step does it. In the workbench a block around steps is headed `using the "Pega" Profile`.
  - In an inner block the settings of the outer block's profile still count where the inner one says nothing.
  - Where a profile includes two others that define the same element type, it fails until its settings say which one wins. With `ordered: true` the **first** in the list wins, the other way round from this part.
  - `run "Checkout" using the "admin" Profile` reads, with one profile only, and gives a flow its named set of values.
- **Follow-up work:** code: the setting `profile` as a list, the line for it, the later one overriding, `User` as a type that a profile defines, field by field as the default for every kind of definition, `null` for a field that is taken away, and the same order for `includes`; the block in the workbench and the error on saving. Generated docs, guide and tests.
- **Principle wording:** none changed.

**Part 46, everything is data, and what a thing inherits from decides how it is used: decided** (Dan, by voice, 2026-12-28)

Read it with part 49, which is later and counts where the two differ.

- **Ruling:** a profile is data like any other. It is no kind of its own, and neither is a user. What a step can do with something in it follows from what that thing inherits from. With Shop as an example:

| In Shop | Inherits from | How a step uses it |
|---|---|---|
| `Row` | element type | as a word: `click the 2nd Row` |
| `price` | value type | as a word: `ensure the price is "$5"` |
| `$WAIT_TIME`, in `$SETTING` | nothing, it is a member of a built-in | need not be written, it applies to the steps |
| `city`, "Oslo" | nothing, a plain value | with a reference: `enter "{{city}}" into the "Search" Textbox` |

- **A plain value is only a value,** whatever it is called. An Order with a plain field `waitTime` of "2 days" slows no click, since that field does not stand in `$SETTING`.
- **There is no type `Profile`** (Dan, by voice, 2026-12-29, part 47). Shop is data with a name of its own, as Alice is. What counts in the block comes from what Shop holds and from the word that opens it (part 47): with `using` all of the table, with `in` or `for` only the plain values.
- **Any data can inherit from other data,** and override, take away and add, field by field as in part 45. Where it inherits from is said in its definition, never in a step.
- **One editor for it all** (Dan): the workbench edits any data in the editor it has for a profile, with what is inherited in gray, to override or to take away.
- **Definitions are written in the project** and are never saved or changed during a run. So a step can be read and checked before it runs. Types and words that come only with data fetched in the run do not count.
  - Read with held call 65: a type stays as it is defined, and the value of a setting can still be changed by a step.
- **A value saved by a step wins over a plain value of the same name in the profile,** as the nearest one (Dan). Whoever does not want that gives the plain values names of their own.
- **A definition that starts at one of PlayBlocks' own roots names that root with a `$`** (Dan, by voice, 2026-12-28, later the same day), as nobody can remove a root. The names in this table are a sketch:

| Defined | Its parent |
|---|---|
| `Row` | `$ELEMENT` |
| `Contact Row` | `Row` |
| `price` | `$VALUE` |
| `city` | none, it is plain data |

  - Only the first step down from a root has the `$`. What is a kind of `Row` names `Row`, and has the rest through it.
  - How a definition is written since 2026-12-29 is in part 48: a line at the top says the branch. A `$` for the root is then not needed there.
  - The `$` stands in the stored definition only. It never shows in a step, and the workbench shows no symbol: the parent is picked, and one of PlayBlocks' own has a color of its own, as the built-ins have (part 44).
- **The built-ins are a group of their own,** beside the element types and the value types (Dan, by voice, 2026-12-29), and PlayBlocks alone defines them: `$BROWSER`, `$TAB`, `$SETTING`. The data types are the fourth (part 48).
- **A setting is a member of one built-in, `$SETTING`, and no kind of its own** (Dan, by voice, 2026-12-28, later the same day): "it makes more sense to think of wait time as a member of settings, not a variant of it".
  - So settings have no root of their own to start from.
  - It is written as any member of a built-in (part 44), in capitals, with a `_` between words (Dan, 2026-12-29), and read, referenced and set as one, also during a run:

| | |
|---|---|
| Read in a step | `log the $SETTING's $WAIT_TIME`, or `log $WAIT_TIME` |
| Read in a reference | `log "{{$SETTING.$WAIT_TIME}}"`, or `log "{{$WAIT_TIME}}"` |
| Set in a step | `set the $SETTING's $WAIT_TIME to "20 seconds"`, or `set $WAIT_TIME to "20 seconds"` |

  - This replaces `the "waitTime" setting`. Held call 65 stays otherwise: what a step sets holds from there to the end of the test, and the line has no colon.
  - In a profile, or in any data, the settings are an entry with that built-in name, and each is written there as in a step, `$WAIT_TIME`. Only what stands in it applies to the steps, which is how it is told from a plain value of the same name.
  - Where two profiles give settings, they are put together field by field, as two definitions of Alice are (part 45): with `$WAIT_TIME` from Shop and `$STEP_PAUSE` from Slow, both hold.
- **Member or kind, in a definition** (Dan): a member stands inside its type. A kind is an entry of its own that names its parent.
  - `Row` is an entry with the members `label` and `status`. `Contact Row` is another entry, a kind of `Row`, with `phone` as a member of its own, and it has those of `Row` too.
  - In a step: `log the 2nd Row's label` for the member, `click the 2nd Contact Row` for the kind.
- **The top of the hierarchy is PlayBlocks' own and cannot be changed** (Dan): which roots there are, and what stands above what. A definition starts at its root and need not show what is above that.
  - What a root brings along stays a default. `label` can be given another meaning for any type (part 41).
  - So it goes with principle 22 and with what Dan said on 2026-12-26, that everything can be overridden but for some core grammar logic: the shape of the hierarchy is such core logic, and what it holds is not.
- **It replaces** the line of 2026-12-07, kept on 2026-12-12, that settings stay outside profiles.
- **Still open with Dan:**
  - How a setting inside another one is written in a step. In a reference it is a path, `{{$SETTING.$TIMELINE.$DIAGNOSIS}}`.
  - The names of the roots. `Element` is a word of the steps too, `click the focused Element`.
  - The words for the three things that are all called inheritance: a type that is a kind of another, data that takes over the contents of other data, and what counts for the steps nested in a block.
- **As built:**
  - `for {{order}}, enter "{{city}}" into the Textbox` types the city of the order: the fields of data are in scope already. `in {{order}}, …` is refused, "nothing on the page".
  - A save by a step in such a block wins over the field, and one from before the block does not.
  - A profile is found by a way of its own, beside the one for data. A setting and a user are kinds of definition next to more than 30 others.
  - What is a setting is told by where it is written, `profile({ waitTime: 5000 })`.
  - `the "waitTime" setting` is read, set and cleared in steps, and a reference reads it as `{{settings: waitTime}}`, which this replaces too. `set` refuses a member: "a count is read, never changed".
  - About half of the 106 settings are named by a path, `the "timeline.diagnosis" setting`. A step has no form for that after a possessive: `log the 1st Row's Cell's label` is refused. The last names are unique but for one, `onFail`, which stands in four places.
  - Three settings have the name of a built-in: `user`, `profile` and `machines`.
  - Some settings hold for the whole run, such as `launchName`, and a step that sets one is refused: "a line does not set this setting".
  - Only a definition can start from another one (`above: true`), plain data cannot.
  - An element type names its parent in `base`, and is a kind of `Element` where it names none. A value type names it in `of`. Neither has a mark.
  - A project can give the roots themselves another parent: `define('element type', 'Element', { above: true, base: 'row' })` is taken, though a `Row` is a kind of `Element`.
- **Follow-up work:** code: one look-up for data and profiles (with the list of contexts of part 35); the settings as one built-in with members, in steps, in references and in definitions, in place of `the "waitTime" setting`, which some 155 lines have, most of them tests; a member that says whether it can be set; a path of settings in a step; the same for `the Browser's "Locale" setting`, in some 13 lines, as members of `$BROWSER`; the new spelling of every setting, in profiles too; how the other kinds of definition, such as verbs and states, stand in it; plain data that inherits; the root named in a definition, and another parent for a root refused. The editor in the workbench. Generated docs, guide and tests.
- **Principle wording:** none changed here. The lines on profiles and on users are to be read again when it is built.

**Part 47, the words that open a context, `in`, `for` and `using`: decided** (Dan, by voice, 2026-12-29)

Read it with parts 49 and 52, which are later and count where they differ: after a key comes a `#`, no dot.

- **`in` and `for` open something for the steps under it,** and mean the same by default, on the page and for data. A type can give either another meaning. It goes with what Dan locked on 2026-12-13, that `for` is a similar word to `in` and that only a how-many word makes a loop.
- **`using` does that too, and puts the definitions in it into effect:** the element types, the value types, and the settings and other built-ins.
- **With the profile Slow Shop,** which holds the plain value `city` "Oslo", a `Row` that is found in a way of its own, and a `$WAIT_TIME` of 20 seconds:

| Under | `enter "{{city}}" into the "Search" Textbox` | `click the 2nd Row` |
|---|---|---|
| `in Slow Shop:` | types Oslo | the `Row` and the `$WAIT_TIME` from before |
| `for Slow Shop:` | the same | the same |
| `using Slow Shop:` | types Oslo | Slow Shop's `Row`, and up to 20 seconds |

  - So the step shows whether anything changes in how the steps run, and data that is only opened never changes it.
  - Data fetched in the run can be opened with `in` and `for`. For `using`, what counts is written in the project (part 46).
- **Wherever data is referenced, it can be referenced in each of the three forms** (Dan, by voice, 2026-12-29). It is one rule for every reference, and none of its own for `in`, `for`, `using` or any other word. Which data it is may be known only in the run. After `using`, with Shop in `data/profiles/shop.ts`:

| The form | Written |
|---|---|
| the path through folders and files, with no file endings | `using {{profiles.shop}}:` |
| the key that the file declares with `$key` | `using {{key: shop}}:` |
| the real file path | `using {{file: profiles/shop.ts}}:` |

  - The three forms are Dan's lock of 2026-12-02 (commit `a9a503b80`): folders and files are one nested object, so `{{users.alice}}` is a file, `{{users}}` its folder and `{{users.alice.role}}` a field, and `#` reaches into a file named by its path, `{{file: users/alice.yaml#role}}`. The same lock has the drop-down for the form and a tree to click into, which is how Dan wants to pick Alice and Shop in the workbench.
  - It replaces `using the "{{which}}" Profile:`. Read from it by the chat, for Dan to correct: with the name Shop saved as `which`, `using {{which}}:` is `using Shop:`, since a bare reference is a piece of the grammar (part 36).
- **`using` with data that holds no definitions is fine,** `using the 2nd Row:`, and nothing warns of it, in the workbench either (Dan, by voice, 2026-12-29). In English it can simply mean "use this data", and the same file may hold definitions one day and not the next. Whoever wants no definitions put into effect writes `for` or `in`.
  - The profiles from around the block are not in effect under it, by part 45: only what the list names is. The block in the workbench keeps that from happening by accident (part 37).
  - **The same for data such as Alice** (Dan, by voice, 2026-12-29). Under `using Shop:`, with an `Order Row` that Shop defines:

| Inside it | Data to read | Shop's definitions |
|---|---|---|
| `using Alice:` | Alice's | off, so `click the 1st Order Row` fails |
| `using (Shop, and Alice):` | both | on |
| `for Alice:` or `in Alice:` | both | on |

- **A list after `using` is in effect all at once,** and the last one overrides (part 45): `using (Shop, and Slow):`.
- **After the action it holds for that action only:** `run "Checkout" using Admin`. It is the same word with the same meaning, as Dan held on 2026-12-12: such a profile brings its values and its definitions for that run.
  - **Only what is listed there is in effect in the flow, as in a block** (Dan, by voice, 2026-12-29). Under `using Shop:`, that line has Admin in effect in Checkout and not Shop. Whoever wants both lists both: `run "Checkout" using (Shop, and Admin)`.
  - In the workbench, a `using` added to a run starts filled with what is in effect at that place, as a block does (part 45).
- **`with` stays a filter,** and opens nothing.
- **A profile is written as any other data, by its name alone** (Dan, by voice, 2026-12-29): `using Shop:`, with no quotes and no word `Profile`, as `for Alice:`. There is nothing special about it. It is data that may hold definitions, and what puts them into effect is the word `using`.
  - A project may keep its profiles in a folder `profiles`, as a habit like `calls`, `flows` and `data`. It goes with what Dan locked on 2026-12-03: folders are plain organisation, the workbench suggests them, and nothing is required.
  - "Profile" stays a word of these notes, for data that holds definitions or settings.
- **All data is referenced in the same way, whatever file it comes from** (Dan, by voice, 2026-12-29): JSON, YAML, XML, or TypeScript that the workbench shows as blocks. Only the last can hold definitions with variants. That is inheritance, and not the plain nesting of the others.
- **The one exception: a setting for the whole run** (Dan, by voice, 2026-12-29). Data that holds one cannot stand after `using` around or inside a test or a flow. It is set at the top, for the run.
  - As built: such a setting is refused in every named profile, and is taken only on the root profile and the launch block (`refuseRunWide` in `src/settings/settings.ts`).
- **In the workbench** a `using` block has a clearly different color from the other contexts (Dan), since it changes how the steps run. The color comes from the grammar, as in part 44. The workbench suggests `using` for data that holds definitions.
- **Still open with Dan:**
  - How the steps under a reference are checked before the run, where a type or a word is there in only some of the profiles it could be.
  - Whose Alice a step under `in Bank:` reads, where another profile that defines an Alice is in effect.
  - What a list after `in` or `for` does: `in (the "Contact" Section, and the "Address" Section):`.
- **As built, what goes against it:**
  - `for` takes a reference in each of its three forms. `in` stops with each of them, "a value is nothing on the page", and `using` does not read.
  - The data tree is the folder `data`, with `apps`, `pages`, `calls` and `flows` wherever they are. A folder `profiles` outside `data` is not in it, and `{{profiles}}` gives nothing.
  - `using` opens no line. It reads after `run` only, where "admin" is a set of values of that flow and not a profile of the project.
  - No line opens a profile. `in the "Shop" Profile, …` looks for one on the page.
  - `for {{order}}, …` opens data, and `in {{order}}, …` is refused.
  - `for the Row, click the "Go" Button` clicks in all three Rows, though no how-many word is there. The same with `in` fails, "3 elements match Row"; by part 11 it is the 1st.
  - `it` is the Row after `for every Row`, and "has nothing to refer to" after `in every Row`.
  - A list after `in` or `for` fails.
  - A profile is found by its folder under `profiles/`, and only there.
  - A type that is not defined is no error: `click the 2nd Widget` says "nothing matches Widget #2", and `ensure no Widget exists` passes. A value type or a verb that is not defined is refused when the line is read.
- **Tried in a copy:** `using` as one more word beside `in` and `for` reads in front of a line, and the whole grammar stays free of conflicts. It then reads after a noun too, `click the Button using the "Shop" Profile`, as `for` does. A list with `, and` is refused after each of the three, as in every list today (part 14).
- **Follow-up work:** code: `using` as an opener, and one shared definition for the three words with what is special to each; `in` with data and with profiles; `for` without a how-many word as no loop; `it` after `in`; a flow's own sets of values as ordinary profiles; profiles found wherever they are kept. The color as a role in the grammar. Generated docs, guide and tests.
- **Principle wording:** none changed.

**Part 48, the structure of all types, one root and four branches: decided** (Dan, by voice, 2026-12-29)

Read it with part 49, which is later and counts where the two differ.

- **Ruling:** four branches stand under the root: element types, value types, data types and built-ins. A data type that has variants is a parent only, and what is found are the ones with no variant of their own.
- **It replaces** what Dan said a little earlier the same day, that `User` can count as one of the users.
- **That holds for what the project defines.** What is found in a value, such as the orders a server sends, is what is really there (Dan, by voice, the same day).
- **`Thing` goes as a level between the root and the types** (Dan, by voice, the same day), as the root does its work.
- **How a definition is written** (Dan, by voice, the same day): one form for all four branches, the settings too, with `define` for what is a type or a variant, plain names for members, and a `$` on a name that cannot be removed.
- **A parent finds its variants on a page too** (Dan, by voice, the same day): the query of an element type includes those of its variants. It replaces the lock of 2026-12-10, by which that was a choice.
- **Dan wants this structure documented clearly and in full.** The rest of this part is that text. It brings together parts 41 and 44 to 47, and says "variant" for what they call a kind.
- **Principle wording:** none changed.

**In short**

- Everything PlayBlocks can name in a step stands in one tree. The root is at the top, with four branches under it.
- The branch a type starts from decides how it is written and how it is found.

```
root
├── element types   Row, Contact Row, Button, Textbox
├── value types     price, email, date
├── data types      User, Alice, Bob, Order, Profile
└── built-ins       $BROWSER, $TAB, $URL, $SETTING
```

| Branch | What it is | Who defines it | Written | Found |
|---|---|---|---|---|
| Element types | a thing on a screen | PlayBlocks and the project | a capital first: `Row` | by its query, on the page |
| Value types | what a value is | PlayBlocks and the project | small letters: `price` | in the text of the context |
| Data types | a thing in the project's data | the project | a capital first: `Alice` | by its definition, in the profiles in effect, or in a value |
| Built-ins | what PlayBlocks itself provides | PlayBlocks only | `$` and capitals: `$TAB` | by its name, in PlayBlocks |

- **The tree itself is PlayBlocks' own.** A project cannot change which branches there are or what stands above what. What a branch brings along is a default, and can be given another meaning for any type.
- **No level stands between the root and the branches.** `Thing`, which as built is one, goes: element types and data types stand side by side.
- **What works on everything stands on the root,** such as `count`:

```
log the Rows' count
```

```
log the emails' count
```

```
log the Users' count
```

- **Plain data is in no branch.** `city` "Oslo" in a profile is only a value, and a step reads it with a reference:

```
enter "{{city}}" into the "Search" Textbox
```

**Member or variant**

- **A member** is something a type has. It stands inside the type, and a step reads it with `'s`:

```
log the 2nd Row's label
```

- **A variant** is a type of its own that is defined inside another one, its parent. It has the members of the parent too, and a step names it like any type:

```
click the 2nd Contact Row
```

- **Where the tree starts:** only the first type under a branch needs the branch. `Row` is an element type, and `Contact Row` is one through `Row`.

**How a definition is written**

- **One form for all of them,** as the block in the workbench reads. A line at the top says the branch, and the types of that branch stand under it, each with `define`:

```
define element type:
    define Row:
        $QUERY: "tr"
        define Contact Row:
            $QUERY: "tr.contact"
            phone:
                $QUERY: "td.phone"

define value type:
    define price:

define data type:
    define User:
        role: "customer"
        define Alice:
            role: "admin"
        define Bob:
            role: "guest"

define built-in type:
    define $SETTING:
        $WAIT_TIME: "20 seconds"
```

| Written | Is | Example |
|---|---|---|
| `define` under the line of a branch | a type of that branch | `Row`, `User` |
| `define` inside a type | a variant of it | `Alice` is a kind of `User` |
| a plain name | a member | Alice has a `role` |
| a name with `$` | a member that cannot be removed | `$QUERY`, how to find it (a working name) |

- **What a member holds is nested under it without `define`,** so it is never taken for a variant:

```
define Alice:
    address:
        city: "Denver"
```

- **A scalar is the value, and an object is an object** (Dan). So a plain text is never a query:

| Written | Is |
|---|---|
| `role: "admin"` | a scalar: the role is "admin" |
| `address:` with `city: "Denver"` under it | an object, which has a city |
| `phone:` with `$QUERY: "td.phone"` under it | an object, which says how the phone is found |

- **The `$` has one meaning: whoever defined the name decided that it cannot be removed** (Dan). Below that its value can still be changed. It can stand at any level, so PlayBlocks and the project use it alike:

| Name | Who decided |
|---|---|
| `$WAIT_TIME`, `$TAB`, `$QUERY` | PlayBlocks |
| `$companyId`, on `User` | the project |

```
define User:
    $companyId: "100"
    role: "customer"
    define Alice:
        $companyId: "200"
    define Bob:
        role: "guest"
```

| | `$companyId` | `role` |
|---|---|---|
| Alice | "200", her own | "customer", inherited |
| Bob | "100", inherited | "guest", his own |
| Can be removed | no | yes |

  - Every variant inherits it or gives its own, but for `$QUERY`, which a variant never gets from its parent (below). Where `User` gives no value and Bob gives none either, that is an error: Bob needs a `$companyId`.
  - The `$` belongs to the name, so `$QUERY` and a member `query` of the project are two names:

```
define Search Row:
    $QUERY: "tr.search"
    query:
        $QUERY: "td.query"
```

  - A data type can have a field `query` too, `query: "all open orders"`, and that is only its value.
- **In a step the `$` is stored, and the workbench does not show it** (Dan). It shows the word in a style of its own instead:

| Stored | In the workbench |
|---|---|
| `log Alice's $companyId` | `log Alice's companyId`, with `companyId` in that style |
- **A name with a `$` is reserved** (Dan). It is defined in one place in the whole project, across all levels and all four branches, and can have a value in many. So it always means one thing, and can be referenced from anywhere:
  - `$companyId` is defined on `User`, and Alice and Bob each have a value for it.
  - Only names with a `$` are reserved, and only among themselves. The project can still have the same name without the `$`:

| On `Order` | |
|---|---|
| `WAIT_TIME: "3 days"` | fine, a field of the project's own that has nothing to do with the setting |
| `$WAIT_TIME: "3 days"` | refused, the name is PlayBlocks' already |
| `$companyId: "300"` | refused, the name is already on `User` |

  - It is refused on saving, also where the two stand in two profiles. Two profiles that each give `User` a `$companyId` mean the same one, and the last one overrides.
  - The project writes its own names as it likes, in capitals too: `$VAT` on `User` is fine (Dan). No rule keeps capitals for PlayBlocks, since the `$` only says that the name cannot be removed.
  - Where PlayBlocks later brings a `$VAT` of its own, that is an error, "`$VAT` is already used". The workbench then lists the steps with the project's `$VAT` and offers to rename it.
- **On its own it works as soon as it is clear whose it is** (Dan). With `$companyId` "200" for Alice and "100" for Bob:

| Where | `log $companyId` |
|---|---|
| with one user only | that user's |
| with Alice and Bob | an error: whose `$companyId`? |
| under `for Alice:` | "200", Alice's |
| under `using Alice:` | "200", Alice's |

  - "One user" is one that is found: `User` itself is a parent and does not count.
  - It follows the rule for contexts, the nearest one that has it (part 35), as `$URL` does under `in the 2nd $TAB`. With an owner said, `log Alice's $companyId`, it works anywhere.
- **Where a member gets a `$` later, its name is another one,** and steps with the old name would break. The workbench says so, shows those steps and offers to update them. It changes nothing by itself (Dan): "It might affect thousands of different files".
- **A profile that inherits from another** shows the inherited definitions in gray. Bank inherits from Shop, which has `User` with Alice and Bob, and adds Carol:

| Under `define data type:` in Bank | Shown | Whose |
|---|---|---|
| `User` | gray | Shop's |
| `Alice`, inside `User` | gray | Shop's |
| `Bob`, inside `User` | gray | Shop's |
| `Carol`, inside `User` | normal | Bank's own |

  - A gray type or member can be changed or removed in Bank, and that holds for Bank only. Shop still has it. One with a `$` can only be changed.
  - To remove a type removes its variants too, since they stand inside it (Dan). With `User` removed in Bank, Alice and Bob are gone there as well, and Shop still has all three.
- **What is inherited comes in gray at every level,** and is overridden one by one: the variants of a type, its members, and its `$` names such as `$QUERY`. Only what is changed is replaced, and the last one wins.
- **It holds for what PlayBlocks ships too** (Dan, by voice, 2026-12-29): whoever changes one part of a shipped definition owns that part only, and gets PlayBlocks' updates of all the others. It is no frozen copy. Where a project gives `Row` its own `$QUERY`, and a new PlayBlocks reads a Row's `label` in another way, the project has its own `$QUERY` and the new `label`.
  - **After an update the tests that use what changed are looked at** (Dan's idea, and he took the chat's way of doing it):
    - The upgrade check lists what changed and runs only the tests that use it, as it does today.
    - From the workbench an agent can be asked to go through that list and those tests, and say what is broken and what needs a closer look. PlayBlocks gives the facts and the agent reasons.
    - Where such a test fails later on, the failure names the changed definition as a possible cause.
    - Whoever wants the old definition keeps it: pinned to its version, or copied over by choice.
  - A definition of the project that builds on a part that an update took away is to be an error as it loads, before any step runs.
  - As built: `playblocks upgrade check`, and the workbench's button for it, compare one fingerprint for each shipped type, so they say which type changed and not which part. They run the tests with a step that names the type, and do not follow a type of the project that is built on it. A later failure names a pinned built-in profile of another version, and no changed definition. No button hands the list to an agent.
  - Follow-up work: code: the changed part named, old and new; the types built on the changed one followed; the changes kept, so that a later failure can name them; handing the list to an agent, from the workbench and as an operation; the error as it loads. `guide/upgrade.md`.
  - Principle wording: `AGENTS.md` 20 ("editing makes the project's own copy", "copies never change") and held call 86 need new words. Dan has not seen them.
- **Settings have the same form.** `$SETTING` is there already, from PlayBlocks, with all its members. Shop gives `$WAIT_TIME` as in the example above, and Bank, which inherits from Shop, gives another one:

```
define built-in type:
    define $SETTING:
        $STEP_PAUSE: "1 second"
```

| In Bank | Value | Shown |
|---|---|---|
| `$WAIT_TIME` | 20 seconds | gray, from Shop |
| `$STEP_PAUSE` | 1 second | normal, Bank's own |
| all the others | as PlayBlocks has them | gray, from PlayBlocks |

  - `$WAIT_TIME` has no `define`, since it is a member, as Alice's `role` is.
  - A setting can be changed and not removed (Dan), and so it has the `$`. A profile can take back the value it gave, and the inherited one counts again: with `$WAIT_TIME` "5 seconds" given in Bank and taken back, it is Shop's 20 seconds.
  - `define` here opens what PlayBlocks has defined. A project still adds no built-in of its own this way.

**1. Element types**

- **What:** a thing on a screen, such as a Row or a Button.
- **Who:** PlayBlocks brings many, and a project adds its own or changes them.
- **Found:** by the query in its definition, on the page or in the context the step is in.

```
in the "Contact" Section, click the "Go" Button
```

- **Quoted text in front** says which one on the page: `the "Go" Button`.
- **Its members** are read off the page: `the 2nd Row's label`.
- **The query of an element type always includes those of its variants,** joined by "or", and it can add one of its own (Dan):

```
define Dropdown:
    $QUERY: "select"
    define Combo Box:
        $QUERY: "div.combo"
```

```
click every Dropdown
```

  - It finds what matches `select` or `div.combo`. Nobody repeats `div.combo` in `Dropdown`, and what matches both is found once.
- **An element type needs a query of its own or at least one variant.** With neither, it is an error. A `Card` adds nothing of its own here:

```
define Card:
    define Product Card:
        $QUERY: "div.product"
    define Order Card:
        $QUERY: "div.order"
```

```
click every Card
```

  - It finds what matches `div.product` or `div.order`.
- **A variant never gets the query of its parent** (Dan): "it cannot be the same". With the `tr` of `Row`, every Row would be a Contact Row. So a `Contact Row` with no query and no variant is an error. From one profile to another the `$QUERY` of a type is inherited as everything else is.
- **What works like another type and does not look like it is no variant of it** (Dan). A Country Picker that is a map stands beside `Dropdown`, under a parent that both share and that is not on the page itself:

```
define Dropdown Template:
    options:
        $QUERY: "option"
    define Dropdown:
        $QUERY: "select"
    define Country Picker:
        $QUERY: "div.map"
```

  - Both have `options`. `every Dropdown` finds no Country Picker, and `every Country Picker` finds no Dropdown.
- **How many:** `the Row` is the first one found, and `every Row` is all of them.

**2. Value types**

- **What:** says what a value is, such as a price or a date. It never says where the value is from or whose it is.
- **Who:** PlayBlocks brings many, and a project adds its own or changes them.
- **Found:** in the text of the context.

```
in the 1st Row, ensure the emails' count is 4
```

- **Beside an element type** it stands in a filter, never right in front of the type:

```
click every Cell containing a date
```

```
click every Cell that is a date
```

- **Its members:** it has no `label`, unless the project defines one for it.
- **Its variants:** a value type can be a variant of another one. Whether the parent finds them is open (below).

**3. Data types**

- **What:** a thing in the project's data, such as a user, an order or a profile. `User` is a type like any other, and there is none called `Profile` (part 47).
- **Who:** the project, in a profile.
- **Written** without quotes, since Alice is a type herself.
- **Its members** are written in the definition, as values or as objects.
- **There are two sorts, and they are kept apart:** what the project defines, and what a step finds.

| | Example | What counts |
|---|---|---|
| Defined: the definition is the thing | `Alice`, `Bob` | the variants |
| Found: the definition only says how to find it | `Order`, for the orders a server sends | what is really there |

**Data types that are defined**

- **Only a type with no variant of its own is found.** A type that has variants is a parent only: it is never found itself, and what stands in it is the default for its variants.
  - **Only the leaves count, always** (Dan, by voice, 2026-12-29). So a `User` with no variant, before the first user or after the last is removed, is a leaf and counts: `the Users' count` is 1. No mark says that a type is a parent only.

| Data type | Variant of | `role` | `login` |
|---|---|---|---|
| `User` | | "customer" | |
| `Alice` | `User` | "admin" | "alice" |
| `Bob` | `User` | not given | "bob" |

```
log Alice's role
```

  - "admin", her own.

```
log Bob's role
```

  - "customer", the default from `User`.

```
log the Users' count
```

  - 2: Alice and Bob, and not `User`.

```
log every User's role
```

  - "admin" and then "customer".

```
log the User's role
```

  - "admin": without `every` and without a plural it is the first one, and Alice is defined before Bob.

- **It is the same over several levels.** Alice now gets a variant `VIP Alice` with the `role` "vip":

```
User
├── Alice
│   └── VIP Alice
└── Bob
```

```
log the Users' count
```

  - 2: VIP Alice and Bob. Alice is a parent now.

```
log Alice's role
```

  - "vip", since VIP Alice is the only one found.

```
log VIP Alice's login
```

  - "alice", the default from Alice.

- **To keep Alice as well,** both stand under a parent that holds what they share. It is the same rule, and nothing new is needed:

```
define User:
    define Alice Template:
        login: "alice"
        define Alice:
            role: "admin"
        define VIP Alice:
            role: "vip"
```

  - `every User` finds both, and both have the `login` "alice".

**Data types that are found**

- **They work as element types do on a page.** The definition says how to find them, and is not one of them itself. A server sends these three, saved as `orders`:

| number | status |
|---|---|
| 101 | open |
| 102 | open |
| 103 | paid |

- `Order` finds every row in `orders`:

```
log the Orders' count
```

  - 3, what the server sent. It is still 3 where the project adds a variant `Paid Order` for the paid ones.

**4. Built-ins**

- **What:** what PlayBlocks itself provides, such as the browser, its tabs and the settings.
- **Who:** PlayBlocks only. A project gives values to settings, but adds no built-in.
- **Written** with a `$` and capitals, with a `_` between words. They have the `$` since nobody can remove what is built in.

| Written | Is |
|---|---|
| `click the 2nd Tab` | a Tab that the page draws, an element type |
| `switch to the 2nd $TAB` | a tab of the browser, a built-in |

- **Its members are written so too,** and each can be named with its path or without:

```
log the $SETTING's $WAIT_TIME
```

```
log $WAIT_TIME
```

- **Every built-in name has one meaning,** so the short form always works.
- **Some can only be read, others can be changed in a run.** To change one that can only be read is an error:

```
set $WAIT_TIME to "20 seconds"
```

- **In a reference** it has the same name, and each keeps its `$` in a path too (Dan): `{{$BROWSER.$TAB.$TITLE}}`, `{{$SETTING.$WAIT_TIME}}`, and by itself `{{$TITLE}}`.
- **A setting is a member of `$SETTING`,** and no type of its own. A plain value called `waitTime` in an order slows no click.
- **It has no variants.** A tab is a member of the browser, not a variant of it.

**What a profile does with the four**

- **A profile is data that holds definitions and values.** With the profile Slow Shop as an example:

| In "Slow Shop" | Branch |
|---|---|
| `Row`, with a query of its own | element type |
| `price`, with a format of its own | value type |
| `Alice`, with the `role` "admin" | data type |
| `$WAIT_TIME` 20 seconds, in `$SETTING` | built-in |
| `city` "Oslo" | none, a plain value |

- **`using` puts all of it into effect** for the steps under it:

```
using Slow Shop:
    click the 2nd Row
```

  - The Row is found by Slow Shop's query, and the click waits up to 20 seconds.

- **`in` and `for` only open it to be read:**

```
in Slow Shop:
    enter "{{city}}" into the "Search" Textbox
    click the 2nd Row
```

  - It types "Oslo". The Row and the `$WAIT_TIME` are those from before.

- **Several profiles** are in effect all at once, and where two define the same thing the last one overrides, field by field:

```
using (Shop, and Bank):
    log Alice's role
```

| Alice's | Shop | Bank | In the block |
|---|---|---|---|
| `role` | "admin" | "customer" | "customer" |
| `login` | "alice" | not given | "alice" |

- **Definitions are written in the project.** A step in a run can change the value of a setting, and never what a type is.

**Side by side**

| | Element types | Value types | Data types | Built-ins |
|---|---|---|---|---|
| Example | `the 2nd Row` | `the price` | `Alice` | `$TAB` |
| A member | `the Row's label` | `the emails' count` | `Alice's role` | `the $TAB's $TITLE` |
| The parent finds its variants | always | open | defined: always; found: as for element types | has none |
| The parent itself is found | yes, where it has a query of its own | open | defined: not once it has variants; found: yes | has none |
| Changed in a run | no | no | no | some members |

**Still open with Dan**

- **What a value type finds of its variants.** Proposed: always all, as an element type does. `epoch-seconds` and `epoch-milliseconds` would then stand beside `date` and not under it, or every long number would be a date.
- **A field that a server sends as `companyId`,** without the `$`, where the type has `$companyId`.
- **How a definition is saved in its file.** The held call 86 of 2026-12-18, TypeScript in a fixed shape, is not decided (Dan).
- **Which one is first** where data types come from two profiles of a list.
- **The name of the root.**
- **What becomes of the word `Thing` in a step.** As built `for every Thing in {{orders}}:` takes each item of a list, whatever it is, and no other word does that. Proposed: `Thing` is the name of the root itself, so that the line stays as it is.
- **Where the members stand that every type of a branch has.** Proposed, and any type can give its own instead:

| Member | Stands on | Example |
|---|---|---|
| `count` | the root | `log the Rows' count` |
| text | the root | `log the 2nd Row's text` |
| `label` | the element types | `log the 2nd Row's label` |
| `key`, the name in the data | the data types | `log the User's key` gives "Alice" |

  - It would change part 41, by which `label` is a default in data too, and the call of 2026-12-18 that text and `value` are conversions and no members (37, held and not locked).
  - A field of the project can have such a name, as an Order with a `count` of 5. By part 41 the type's own wins, and `the Order's count` is 5. Proposed: the workbench warns of it.
- **Whether other definitions,** such as verbs and states, have a place in the tree.
- **What is open on the built-ins alone** is in part 44, and on profiles in parts 45 and 47.

**What the code does differently today**

- **The tree:** there are two roots with nothing above them, `Thing` and `data`. `Element` stands under `Thing`, and so do `Data Table`, `Data Row` and `Data Cell`. The value types stand under `data`.
- **`count`** is a member of `Thing` only: `the emails' count` is refused.
- **Element types:** a type that names another one as its `base` is found by that one only where the parent's own query covers it. Of the types PlayBlocks ships none has another one as its parent, so none changes.
- **Value types:** a variant is found only by its own name. In a text with only a variant of `part-no` in it, `contains a part-no` fails. Of the 29 variants PlayBlocks ships, the parent misses four: `epoch-seconds` and `epoch-milliseconds` (`date`), `yaml` and `xml` (`structure`).
- **Data types:** there are none. A user is a definition of another kind, read as `{{$USERS.Alice.role}}`, and `log Alice's role` is refused. A profile is found by its folder.
- **Definitions** are each written on their own in TypeScript, `define('element type', 'Contact Row', { base: 'row', … })`, with the parent named beside the rest and no nesting.
- **A type that is taken away** leaves its variants: with `Row` switched off in a profile, a variant of it is still found.
- **A member given as a plain text** is no value: for an element type it is the query it is read by, `status: 'css=.status'`, and for a value type the kind it is, `office: 'number'`.
- **The `$`:** it stands in references only, never in a step, and nothing marks a member as one that cannot be removed. PlayBlocks has names with a `$` and small letters in references, such as `$status`, `$error`, `$loop` and `$key`, and functions such as `$count(…)`.
- **Built-ins:** only the first name of a path is in capitals and has a `$`, `{{$BROWSER.tab.title}}`. A `$` after a dot is not read as part of a name: `{{schema.$ref}}` is not filled in, and no error says so.
- **Settings** are read as `the "waitTime" setting`.
- **`using`** opens no block.
- **The roots** can be given another parent by a project.

**Follow-up work for this structure**

- **Code:** the shared root and the four branches; the query of a parent made of its own and those of its variants, over all levels; `epoch-seconds` and `epoch-milliseconds` as siblings of `date`; the variants of a type gone with it when it is removed; a plain text as the value in every member; the `$` as part of a name, in definitions and in steps, with an error where a variant neither inherits nor gives it, and one where such a name is defined twice; `$QUERY` defined at the root, since data types that are found need it too; PlayBlocks' own small names in capitals, `$STATUS`, so that a project's `$status` does not meet them; data types, found by their definitions, with the parent as the default; the built-ins and the settings as in parts 44 and 46; a refusal where a project gives a root another parent.
- **Workbench:** a style of its own for a name with a `$`, which is not shown; the list of steps that a new `$` would break, with the offer to update them; the one form for every definition, with what is inherited in gray, to change and to remove. When a type with variants is removed, it says first which ones go too (proposed). It also says so where the first variant of a data type makes its parent one that is not found (proposed).
- **Tests:** all of this is to be tested in a consumer project (Dan), once it is built. The cases are in the list for the consumer project.
- **Documents that need this structure,** none of them changed here:
  - `docs/principles.md` and `AGENTS.md`: the lines on element types and value types, with the two other branches beside them.
  - `docs/reference/element-types.md`, `value-types.md`, `definitions.md`, `settings.md` and `grammar-backbone.md`: made from the code, so their texts change at the source.
  - The guide of the grammar and the README of each module that defines types.
  - A page of its own for the structure, with the tree and one example for each branch.

**Part 49, three contexts, definitions as a kind of their own, and names without `$`: decided** (Dan, by voice, 2026-12-29)

It is the last word on what it covers, but for the kinds of definitions and the use of capitals (part 51), and for `TAB`, `BROWSER`, `TAB_URL` and what stands above the settings (part 54): those are later and count. Parts 44, 46, 47 and 48 are read with it: where they have a `$` in a name, or call a profile or Alice data, this part counts. Their examples are not respelled yet.

**The three contexts**

| Context | It answers | Put there by | Example |
|---|---|---|---|
| the screen context | where to look, in a web page or an app | `in`, `for` | the "Orders" Table, the 2nd `TAB` |
| the data context | what can be read | `in`, `for` | a JSON file, an Order, a Data Row |
| the definition context | which definitions are on | `using`, and only `using` | Shop |

```
using Shop:
    for every Data Row in the "Orders" Data Table:
        in the "Contact" Section:
            click the 1st Order Row
```

- **A step can be in all three at once, and none gets in the way of another** (Dan). Built-ins are no context of their own: a `TAB` is a place in the screen context, as a Table is, and a setting is a definition.
- **Screen and data nest,** with the nearest looked at first. **An inner `using` replaces the outer one,** since only what it lists is on (part 45).
- **`using` is for definitions only** (Dan). It opens nothing to look in or to read from.
- **Only a definition file stands after `using`** (Dan, by voice, 2026-12-29). Anything else, as `using {{users.alice}}:`, is an error that offers `for`. It replaces "fine, with no warning" of part 47, whose reason is gone: regular data can hold no definitions.
  - **It is written bare, as a plain name:** `using Shop:`. It names a definition and is not worked out to a value, so it has no curly brackets, and the three forms of a reference to data are not for it.
  - **A dot points into it,** and only what stands under that point is put into effect: `using Shop.Checkout:` has the types and overrides inside Checkout, and nothing else of Shop's.
  - **Curly brackets only where the name itself is saved,** `using {{which}}:`. In the blocks that is a reference pill, as everywhere.

**Definitions are no regular data**

- It replaces "everything is data" (part 46) and what part 47 said the same night of a profile as plain data. Regular data is JSON and the like. It is in the data context and is read with a reference.
- **A profile** is one bundle of definitions, such as Shop: a definition file, kept apart from the files of regular data and drawn as blocks. The word is only for talking about it. No step has it, and there is no type of that name.
  - **A profile can inherit from others, and that works as `using` does** (Dan, by voice, 2026-12-29): a list of them, where the last one overrides, and what the profile gives itself comes on top. The one is applied to steps, the other belongs to the definition. With Shop and Slow picked in Bank, Bank has all that both have and adds its own, and neither of them changes.
    - In the workbench they are picked in the block, and at once everything inherited from them stands there in gray.
    - How it is spelled in the file does not matter to Dan, since nobody types it. The chat's suggestion is `INHERITS: (Shop, and Slow)`.
    - Read from it by the chat, for Dan to correct: a loop, Shop from Bank and Bank from Shop, is an error on saving.
  - A value in it can run code of its own each time it is read (Dan), which regular data cannot.
  - How it is saved on disk is open (held call 86, not decided).
- **What a profile can define:**

| Kind | Is found, or stands | Example |
|---|---|---|
| element type | on the screen | `Row`, `Submit Button` |
| value type | in a text | `price`, `address` |
| data type | in data | `Order`, `Data Row`, `Data Cell` |
| entity type | in the profile itself | `User`, `Alice` |

  - As built `Data Row` and `Data Cell` are element types.
  - Defined and found data (part 48) are now two kinds. What part 48 says of defined data holds for entity types: a parent gives defaults, and only the leaves count.
- **They all have one form and one grammar** (Dan): members, variants, and a value where there is one. A definition can also hold just a value, as `URL` in Shop: `navigate to URL`. In a step it stands bare, with no braces and no quotes.
- **A name may not clash with another definition's,** of whatever kind.
- **Built-ins are definitions that are always there.** Their names are in capitals and reserved: `TAB`, `BROWSER`, `TAB_URL`, `WAIT_TIME`. Nobody can define one of them anew or remove it. A setting is one of them and can be given a value, by a profile or by a step; a read-only one such as `TAB_URL` cannot. There is no `$SETTING` above the settings: Shop gives `WAIT_TIME` as it gives anything else.
- **The address of a tab is `TAB_URL`,** with no tab named that of the active one. So `URL` is free for a profile.

**No `$` in a step, and `$_` in a reference**

| | In a step | In a reference |
|---|---|---|
| a built-in | `switch to the 2nd TAB` | `{{$_TAB_URL}}` |
| a value of a profile | `navigate to URL` | `{{$_URL}}` |
| an element type | `click the Submit Button` | `{{$_Submit_Button}}` |
| a value type | `the address` | `{{$_address}}` |
| regular data | a reference only | `{{url}}` |

- `$_` stands in front of whatever comes from a definition, the same for every kind, and a `_` in place of a space. Regular data has nothing in front.
- JSONata's own functions, `$count(…)` and `$number(…)`, have no `_`, so nothing meets them. Tried in JSONata alone, not in PlayBlocks' references: `$_TAB.TITLE`, `$_address.city` and `$_Submit_Button.label` read as variables, and `$count([1,2]) + $_n` reads both.
- **A value in front of an element type** is written as any other name there: `click the "{{$_PDF}}" Viewer`. `PDF Viewer` is one name.

**A `!` after the name, for what cannot be removed** (Dan, by voice, 2026-12-30)

- It takes over what the `$` said in part 48, and replaces the word `required` of the day before, which reads as part of the name in the stored text (Dan). It stands in the definition only and is no part of the name: every step says `Alice's companyId`. `define` stays for a type and a variant, and a member stays a plain name:

```
define User:
    companyId!
    role: "customer"
    define Alice:
        companyId: "200"
```

- It cannot be removed, and every variant has to end up with a value, its own or an inherited one. The value can always be changed. The variants inherit the mark and do not repeat it.
- It stands after the name, as in GraphQL. In front it could not be saved in YAML, where a `!` at the start is a tag (tried).
- Built-ins cannot be removed from the start.
- **In the workbench** it always shows, in gray with the value it inherits, to be given another one, and with no way to remove it. It has a style of its own (Dan), and the `!` is visible beside it, so no style stands alone. The same goes for a profile that inherits from another.

**A list after `in` and `for`**

- **With no how-many word it is one place, made of all in the list** (Dan): `in (the "Contact" Section, and the "Address" Section), click the "Go" Button` looks for one Button in the two together.
- **For data it is one context too, with no error, and the last one wins** (Dan, 2026-12-30). With 200 for Alice and 100 for Bob it logs 100:

```
for (Alice, and Bob):
    log "{{companyId}}"
```

  - It is what a name does wherever data comes together: the newest of the values saved under it, `for Bob:` inside `for Alice:`, and a list after `using`. Only what is found by its type, as a Button in two Sections, starts from the first.
  - Whose it is can always be said, inside the block too: `{{$_Alice.companyId}}` is 200. It names her definition and reads nothing from the `for`. A step can only write `for (Alice, and Bob):` where the two are in effect, so the name is there whenever the list is.
  - **A way to give what is opened keys of one's own, so that nothing meets:** a map kept in the test or the flow (part 55) can hold a defined type or data under any key. How it is written and opened is not decided.
    - The chat's suggestion: no new syntax, since a reference can make an object, `for {{({"a": $_Alice, "b": $_Bob})}}:` and then `{{a.companyId}}`, and a map block in the workbench that writes it. An element in such a map waits for 0.4, whether it is held as it was or as it is now. Not tried.
  - As built, no list of them reads after `for`. `for {{users}}`, one reference to a list, goes through its items one by one, and `{{users.companyId}}` gives them all.
  - **After `using` definitions override each other** (Dan). In `using (Shop, and Slow):` the last one that has a name counts, and the other is gone there. Alice and Bob in one Shop have two names, so neither overrides the other, and each has a `companyId` of its own.
- **A how-many word decides whether it loops** (Dan). After `every` the list is one flat list of all that match, in the order of the list and each once: `in every ("Contact" Section, and "Address" Section), click the "Go" Button` goes through all the Contact Sections and then all the Address Sections.
  - It settles, for a context phrase, what part 14 had parked. For an action and an assertion, `click every (Button, and Checkbox)`, it was not asked.

**Read from it by the chat, for Dan to correct**

- `for Alice:` and `in Alice:` open her in the data context, so `{{role}}` reads her role there. `Alice's role` works anywhere.
- The `$_` stands once, at the front of a path: `{{$_TAB.TITLE}}`.
- PlayBlocks' own names inside a definition lose the `$` too, `QUERY: "tr"`. `QUERY` has no `!`, so a type like `Card`, with none of its own, is no exception.
- What the workbench shows is what is stored. So `WAIT_TIME` of an Order and the setting `WAIT_TIME` are told apart by the owner: `log the Order's WAIT_TIME`, `log WAIT_TIME`.

- **Follow-up work:** code: the three contexts, with definitions apart from data; the five kinds of names in one grammar and the check for a clash; `$_` in references; the `!`; the settings straight in a profile; lists after `in` and `for`. The examples of parts 44 to 48 and their test cases respelled. Generated docs, guide and tests.
- **Principle wording:** none changed. `AGENTS.md` 13 ("Data is data everywhere") is to be read again with it.

**Part 50, a range is written `between 9 and 20`: decided** (Dan, by voice, 2026-12-29)

- **Ruling:** `between … and …` is a value, a range in place of one number, and no filter word of its own. Both ends count.

| Where | Written | It compares |
|---|---|---|
| a filter | `click every Cell that is between 9 and 20` | what each Cell says |
| an assertion | `ensure the Cell is between 9 and 20` | what the Cell says |
| a count, in front of the type | `if between 1 and 3 Checkboxes are checked, …` | how many are checked |

- It changes part 17, which had the filter as `every Cell between 9 and 20`. After a noun a bare `between` is a place, a thing between two others.
- The `and` in it has no comma, so it is no list and no new phrase.
- `through` stays the word for places, `the 2nd through 4th Checkboxes` (part 3).
- **As built:** the filter reads with and without `that is`, and the assertion reads, each with both ends counted in. In front of a type it is refused.
- **Not asked:** in an action, `click between 1 and 3 Checkboxes`. It goes with `at most` there.
- **Follow-up work:** code: the count, and the refusal of the filter without `that is`; the lines already written; generated docs, guide and tests.
- **Principle wording:** none changed.

**Part 51, the kinds of definitions, and what each one matches: decided** (Dan, by voice, 2026-12-30)

It is the last word on what it covers, but for browsers and tabs, which are element types by part 54. Where part 49 has entity types and built-ins as kinds of their own, or keeps capitals for the built-ins, this part counts.

| Kind | It matches | Example | First letter |
|---|---|---|---|
| element type | what is on the screen | `Row`, `Submit Button` | a capital |
| data type | structure, in data | `Data Table`, `Data Row`, `Order` | a capital |
| value type | text | `email`, `price` | small |
| defined type | nothing: it is what its definition says | `Alice`, `URL`, `WAIT_TIME`, `OS_NAME` | a capital |

- **The fourth kind takes in** what part 49 called entity types, the settings and the other built-ins (Dan). "Entity" is taken: a run's records have business entities.
  - **They are called defined types** (Dan, later the same day): what sets one apart is that it is its definition.
- **Capitals are a habit and no rule** (Dan). PlayBlocks writes its settings and built-ins in capitals, and a project can do the same. An element type may be all in capitals too. What keeps names apart is one check: every definition's name is unique, whatever its kind. So where there is a defined type `Alice`, there is no data type `Alice`.
- **A data type works as an element type does** (Dan), with a query that reads structure in place of the screen.
  - Quoted text in front finds one by its name: `the "Users" Data Table` by its property name or its key, `the "Ada" Data Row` by what the type says is its name, as a Row's label on a page. For a Data Row that can be its first cell.
  - The filters are the same: `the Data Table containing "Ada"`.
  - A Data Row is found inside a Data Table, at any depth, as a Row in a Table. It is no member of it.
- **Members, for every kind** (Dan): only what the definition of a type names. Whatever else is in the data is read by its path in a reference, `{{order.lines}}`, so the names of a project's data never fill up the names of the grammar.
- **The data context when nothing is opened is all of the project's data** (Dan), as the page is for the screen. With no how-many word it is the first in the context's own order: on a page the order of the page, in the data the file paths from A to Z.
- **Data is only values,** and at most a reference written in one (Dan). What runs code, or keeps a result, is a defined type. Since part 55 a reference in data can run a step as well, so the second sentence is the habit and no rule.
- **A plain file never becomes a definition by itself** (Dan). A definition can take its values from one.
- **A defined type can hold any structure,** a tree or a table, edited as a data file is (Dan). It is read as data once a step opens it:

```
using Shop:
    for Alice's orders:
        log the 1st Data Row
```

  - `using Shop` puts the definitions into effect. `for Alice's orders` opens what Alice holds, and puts nothing into effect or out of it.
- **The word is context,** for the screen, the data and the definitions. "Scope" is how long a saved value lasts, or where a key has to be unique (part 52). What steps save is no part of the data context; `{{city}}` reads both, the nearest first.
- **Dan's thoughts, not decided:**
  - What all kinds have from the root. `text` is one of them by part 53.
  - An editor for tables: simple, with the same number of cells in every row, and a clear difference between no entry, an empty text and an explicit nothing.
  - `Data Context` as a general type, for anything with a key.
- **Follow-up work:** code: the four kinds and the one check of names; the lexer, which keeps capitals for built-ins by part 49; `Data Table` and `Data Row` as data types with a query for structure; all of the data as the context to start from. The tree in part 48 and the table in part 49 respelled. Generated docs, guide and tests.
- **Principle wording:** none changed. `AGENTS.md` 13 ("Data is data everywhere") is to be read again with it.

**Part 52, keys, and the path after the `#`: decided** (Dan, by voice, 2026-12-30)

- **A key is a name that a thing gives itself.** A data file, a definition file, a test, a flow and a step can have one, and so can anything inside them, at any depth. Nothing has to have one.
- **Each key opens a scope** (Dan). The nearest keys under it, however deep and on every branch, have to be unique in it. The project is the outermost scope, so the key of a file is unique in the project, and that of a step in its test or flow.
- **A key path names keys and nothing else.** What has no key is left out of it, so the path still holds when the levels in between change.
- **After a `#` comes the path inside the data,** the same for a key as for a file. With `data/stores/shop.yaml`:

```
__key__: shop
city: Oslo
eu:
  orders:
    __key__: orders
    first:
      status: paid
```

| Reference | Gives |
|---|---|
| `{{stores.shop.eu.orders.first.status}}` | paid |
| `{{file: stores/shop.yaml#eu.orders.first.status}}` | paid |
| `{{key: shop.orders#first.status}}` | paid |
| `{{key: shop#city}}` | Oslo |

  - It replaces the dot after a key in part 47 and in Dan's lock of 2026-12-02: `{{key: adminUser.role}}` is written `{{key: adminUser#role}}`.
  - So a key and a property can never be mixed up, in the stored text either.
- **In the workbench** the two parts are picked one after the other and look different (Dan). The drop-down lists the keys, then what is inside the one picked. The tree of folders stands beside it, for data with no key.
- **A step's key names the step, by where it is** (Dan), so that later on something can point at it, to skip it or to go to a certain loop. What the step saved is under it.
  - It takes the place of `as` on a run: the key of the run step names its map.
- **How a step, a test and a flow get a key** (Dan, later the same day):
  - In the workbench it is a small block at the front, and looks the same on every block, a step, a test or a flow.
  - In the file it stands beside the thing it names, and not in its words: beside the step's text, a test's title or a flow's name. So the grammar never has to tell a key from the first word of a step, and a key given later changes none of its words. A test stays a plain Playwright test.

```
await pb('click the "Pay" Button', { key: 'pay' });
```

  - Several tests or flows in one file each have their own.
  - The block of a test or a flow is the root of its own unit in the tree. It is removed there as a whole, and not out of itself.
- **After `using` the key of a definition file stands bare,** as in part 49: `using Shop:`.
- **Three folders to set, each with a default** (Dan):

| Setting | What it says | Default |
|---|---|---|
| the data path | where the data context and the paths through folders start | `data` |
| the file path | the one folder that `file:` can reach into | the data folder |
| the definition path | where definition files are found | open |

  - A test, or some of its steps, can have others. `file:` can be opened up to the root of the project or to another folder. Nothing in it depends on Git.
  - The definition path only says where they are found. What puts them into effect is `using`, around a test too.
- **PlayBlocks' own names inside data have two underscores on each side** (Dan, 2026-12-31): `__key__` gives a thing its key, `__table__` marks a table, `__value__` holds a reference (part 55). One pattern for all of them, so a name that looks so is read by PlayBlocks, and every other name is the project's own data.
  - It is so for the names alone. In a reference the `$_` stays, `{{$_Alice.companyId}}`.
  - It holds in every kind of file. In XML a name can start with a letter or a `_` only, so `$key` of main is not valid there, neither as an element nor as an attribute (tried in Chrome). There the key is one more element inside what it names, `<__key__>shop</__key__>`.
- **What is a table is marked as one in the data,** by a field, and not told by its name or its shape. The workbench opens it as a table.
- **Open:**
  - How what a keyed step saved is read. In the talk it was `createOrder.id`, and by the `#` it would be `{{key: createOrder#id}}`.
  - Whether `using Shop.Checkout:` (part 49) goes by keys, as a key path does.
  - The names of the three settings.
- **As built** (tried on a small project): the first two forms read, and `file:` starts in the data folder. `{{key: shop.city}}` and `{{key: shop.eu.orders.first.status}}` read with the dot. A `$key` further down in a file is not found, and a `#` after a key gives nothing. A step takes a name beside its text, `pb('return "42"', { name: 'answer' })`, and `{{key:answer}}` reads what it returned.
- **Follow-up work:** code: keys at any depth, and the check for each scope on saving; the `#` after a key, and the references already written; the three settings; the pill in two parts; keys on steps, and `as` on a run. Generated docs, guide and tests.
- **Principle wording:** none changed. `AGENTS.md` 13 has "referenced by key, never by file path", which does not fit `file:`; it is already on the list of wordings.

**Part 53, a member and a conversion are two things: decided** (Dan, by voice, 2026-12-30)

| | Written | Who says what it is | Example, with an element type `Date` that shows December 30 |
|---|---|---|---|
| a member | with a possessive | the type that has it | `the Date's days`: what `Date` defines as its `days`, here 30 |
| a conversion | with none, right after the thing | the value type | `the Date days`: the whole date read as days, by the value type `days` |

- **They are two different pieces of the grammar,** so both stay, and neither is a duplicate of the other (part 19), also where the two have the same name.
- **A member can have any name,** the name of a value type too. Nothing is renamed for that.
- `days` is Dan's example, and no value type that PlayBlocks ships.
- **It settles** the held call 37 of 2026-12-18 as far as it says that text is a conversion: `the 2nd Row text` stays.
- **`text` is a member of the root,** as `count` is (Dan). Every type inherits it, so `the 2nd Row's text` works with nothing defined for it, and gives what the conversion gives. Any type can give its own, and so can the value type `text` say how it reads a thing. So the two can differ, each by its own definition.
- **PlayBlocks ships the root, the branches and its own types** (Dan). Which branches there are and what stands above what is fixed (part 46), and all they hold can be overridden, the `text` of the root too.
- **As built:** `the 2nd Row text` reads. `the 2nd Row's text` is refused: "`text` is a kind of value, and no member". By the code (`src/backbone/engine.ts`), not tried, it reads where a type defines a member of that name.
- **Follow-up work:** code: `text` on the root. Tests, with a member that has the name of a value type.
- **Principle wording:** none changed. It is in `docs/principles.md` already: a part takes a possessive, and a conversion takes none.

**Part 54, browsers and their tabs are element types, and the settings have a parent again: decided** (Dan, by voice, 2026-12-30)

It is later than parts 43, 44, 46, 49 and 51, and counts where they differ: where they have `BROWSER`, `TAB`, `TAB_URL` or `TAB_TITLE`, and where they say that nothing stands above the settings.

**`Browser` and `Browser Tab`**

- **They are element types that PlayBlocks ships,** written as any other. A browser or a tab is found, by looking at what is open now, and it can close. With no browser open, `the Browser` fails and `any Browser` is fine, as with a Row on a page.
- **`Tab` stays the one that a page draws:** `click the 2nd Tab`, `switch to the 2nd Browser Tab`. A Browser Tab is no variant of it, so `every Tab` finds none of the browser's.
- **The address of a tab is a member,** `the active Browser Tab's url`, and `TAB_URL` goes (Dan). It is a value within the tab, and no thing inside it. `url` is a value type as well, and the two do not meet (part 53).
- **`Page` stays an element type,** the document that a Browser Tab shows (Dan).
- **`url` is a member of both, `Browser Tab` and `Page`** (Dan). They are two things that each have an address: for the tab in front it is the same one, and a Page in a frame has its own.
  - In a reference `{{$_Page.url}}` is the address of the page in front, as `the Page's url` is in a step (part 35): `log "Opened {{$_Page.url}}"`. `{{$_Browser_Tab.url}}` is that of the 1st tab.
- **What is only a fact, there before the run and never to be set,** such as the operating system, is a defined type that PlayBlocks ships and that can only be read, `OS_NAME`. No fifth kind of definition is needed.
- **Capitals are for PlayBlocks' own defined types,** the settings and such facts (Dan). They say whose it is, and not how long it holds: `WAIT_TIME` can be set in a test.
- **Follows from it, not asked of Dan:** the title is `the active Browser Tab's title`, a browser's name `the Browser's name`, and `App` stands beside `Browser`. A frame's Page is one of its own, so `every Page` is each document, frames included.

**The settings stand under `SETTING`**

- `WAIT_TIME` is a member of `SETTING` with a `!` (Dan). As its name is unique, `log WAIT_TIME` and `set WAIT_TIME to "20 seconds"` work with no owner said.
- **They are in groups:** one for PlayBlocks, one for Playwright Test, and a project can add its own, as for ReportPortal (Dan).
- **The group for Playwright Test holds only what the project overrides** (Dan). Playwright's own config file stays the base and is not edited in a run. PlayBlocks ships no value of its own in it. The tests run with these overrides in plain Playwright Test too, without the workbench.
  - They can be set in the launch block or the root block, from environment variables too. Most hold for the whole run, since Playwright reads its config once, at the start. A few, such as the screen size, a test can change.
- **Follows from it, not asked of Dan:** a profile that gives one setting of a group leaves the others as they are, since what has a `!` is never removed. So part 45's "a nested value is replaced whole" does not hold for settings.

**A name with a `!`**

- **It is defined once in the whole project,** and anywhere else it is only given a value (Dan; so was it with the `$`, part 48).
- **No other member and no value type can have that name** (Dan), a plain member neither. It is refused on saving. Types cannot meet it, as they start with a capital.
- `text` and `count` stand on the root without a `!`, so they are not reserved.
- **Any other member always has its owner said** (Dan, 2026-12-30, later the same day). It replaces "without its owner where it is clear whose it is" of a few hours before. So no member ever stands where a value type can, and two open contexts never compete for one:

| Written | With `for Alice:` around it |
|---|---|
| `log Alice's companyId` | hers, and so anywhere else |
| `log its companyId` | hers |
| `log "{{companyId}}"` | hers: a reference takes the nearest context that has it |
| `log role`, with no owner | refused on saving |

  - A possessive reads a direct member, and goes deeper step by step, `Alice's address's city`. It never looks for one further down.
  - A name with a `!` stands alone however deep it is defined, as `WAIT_TIME` in a group of `SETTING`.
  - **Not closed:** a name with a `!` that several have a value for, as `companyId` with Alice and Bob. The chat suggests that it stands alone only where it has one value, and is refused on saving elsewhere. Dan leans to it and wants to come back to it.
- **`!!` is for a setting of the whole run:** it cannot be removed, and it can be set only at the top, in the root or the launch block. A project marks its own settings the same way, and the workbench shows them in a style of their own (Dan, confirmed later the same day).
  - The mark stands where the name is defined. Where a project gives `LAUNCH_NAME` a value it does not repeat it, and the value still holds for the whole run.
- **PlayBlocks gives each of its settings a default,** so a project runs with nothing set. The root block shows them in gray, as inherited, to be changed there or left (Dan). A project's own name with a `!` or `!!` can come with no value, and saving is an error until one is given.

- **Parked by Dan, for a later build** (2026-12-30): step words inside a reference, in parentheses after the `$_`, as a second way beside the path. Nothing is decided, and `{{$_Page.url}}` stays as ruled.

```
log "We're now at {{$_(Page's url)}}"
```

  - It would hold for element types and every other type that a step can name. The spelling is the chat's reading of what Dan said by voice.
- **Open:**
  - The names of the groups, and whether a step ever says the group.
  - What of a shipped `Browser` can be overridden. It goes with the talk on overriding.
- **As built:** `Browser` is a type, and `Tab` is one for the page and the browser alike, with no `url`. `the Page's url` and `the Page's title` give those of the tab in front, also inside a Frame, and the Pages' count is 1 with a Frame on the page. `active` is no word yet.
- **Follow-up work:** code: `Browser Tab` apart from `Tab`, with `url` and `title`; `SETTING` with its groups; the checks for a name with a `!`; `!!` in place of the list of settings for the whole run (`refuseRunWide` in `src/settings/settings.ts`). The names table is to be gone through again with it. Generated docs, guide and tests.
- **Principle wording:** none changed.

**Part 55, data kept in a test or a flow, and how data is reached: decided** (Dan, by voice, 2026-12-31)

- **A one-off map is plain data, kept in the file of the test or the flow** that needs it, with no data file for it (Dan). It is nothing of its own kind: a table, JSON, XML or YAML, in the same editors as a data file.
  - A table keeps the same number of cells in every row. A map with other shapes is JSON or the like.
  - It can be made into a file later, to be referenced from elsewhere, or become part of a definition.
- **The editor has one more choice, and it is the usual one** (Dan): what is changed from inside a step is saved in the test or the flow. Saving it to the data file is there as well, as is making a copy.
  - Read from it by the chat, for Dan to correct: a data file opened from the tree is saved to that file, as no test or flow is involved.
- **A copy keeps only what was changed,** and reads the rest from the file (Dan), as with a shipped definition (part 48). The workbench shows in gray what it inherits. A full copy, which no longer follows the file, is a choice of its own, made on purpose.
  - When copying, the test or the flow comes first in the list, and a new file second (Dan).
- **The workbench tells it in both directions** (Dan):
  - Whoever changes a file that others depend on is shown which ones, before it is saved. It is the one confirmation of held call 8, "Used in N places", for data too.
  - **All of them follow by default** (Dan), as that is what a shared file is for. One that is unticked gets the value from before this save written into it, as its own change, and follows the file in everything else.
  - **One that has changed the same thing itself keeps its own value** (Dan). It is not asked about.
  - Whoever has something that depends on a file is told when the file has changed.
- **A data file can hold references to other data,** and the editor lets one be picked there (Dan; part 51 has that data can hold a reference). So can data kept in a test or a flow.
- **How such a reference is written** (Dan, 2026-12-31): an object with one single property stands in the place of the value, and the name of that property is `__value__`. PlayBlocks looks for exactly such an object and puts what it gives in its place. The file stays valid as it is, and it is not met by accident:

```
{
  "role": { "__value__": "{{users.alice.role}}" },
  "age": { "__value__": "'number: {{users.alice.age}}'" },
  "nickname": { "__value__": "{{$default(users.alice.nickname, 'Guest')}}" }
}
```

  - **The name is `__value__`,** with two underscores on each side, the same in every kind of file (Dan, the same day). In XML the object is an element with that one element in it, `<role><__value__>{{users.alice.role}}</__value__></role>`. A tilde, as was thought of first, is not valid in a name there (tried in Chrome). JSON and YAML take both. As built an `.xml` file in the data folder is not read as data (tried).
  - **No logic and no syntax of its own** (Dan). What a value has to be, what stands in for it, and that it may not be empty are said as in a step, `'number: {{x}}'`, `$default`, `$required`. So whatever a reference can do in a step, it can do there. The workbench uses the same editor for it.
  - Read from it by the chat, for Dan to correct: the property holds the value as it is written in a step, with its quotes. So a text with a reference in it is `"\"Hi {{name}}\""` in JSON. Without that, `{{x}} number` could be a number or a text that ends in "number". Nobody types it, as the workbench writes it.
  - It settles what part 37 left open: only such an object is filled in, and brackets that happen to be in data stay text.
  - **Leaving a property out** (Dan, 2026-12-31): a value of PlayBlocks' own that is neither `null` nor empty, and stands for "as if it were not written". The property that gets it is not there at all.
    - The chat's suggestion for how it is written: one more of PlayBlocks' own defined types, `OMIT` as a placeholder, `{{$default(users.alice.nickname, $_OMIT)}}`. So no new function is needed. JSONata does the same by itself in an object and in a list it makes, where something is not found (tried).
    - **It can be saved, too** (Dan's idea, and he agreed, 2026-12-31): `save OMIT as "nickname"` writes into data, so there the name is not there, where `save null` would keep a `null` under it. By the chat: a value that was there under the name is gone then, as `OMIT` means the same everywhere, that the key is not there.
    - **In data it is always written in the reference object,** `"nickname": { "__value__": "{{$_OMIT}}" }` (Dan, 2026-12-31). There is no short form such as `"nickname": "~OMIT~"`.
    - **It is for data only** (Dan, the same day). It takes away the key together with its value, and a step has nothing like it. So the workbench does not offer it in a step.
    - Read from it by the chat, for Dan to correct: written by hand in a step, it is refused by the grammar, which is where the drop-down gets it from. An item of a list in data that gets it is not there either. And it never reaches a step through a reference: the property is not there, so part 36 counts.
  - **A step can run inside data too,** `{{step: …}}`, as in a step (Dan, 2026-12-31): no exception where none is needed, and a project may make its own choice. It is the same blocks in the workbench, with steps and flows dragged into the reference. `$_OMIT` is the only thing that data has and a step has not.
    - What is suggested is a defined type that runs it and can keep the result, with the data only naming it, `{{$_Token}}`. That is a habit and no rule.
    - The workbench shows a warning at such a step in data, and the log has none (Dan). It is as with a raw reference (part 30): the log speaks of it only where the step fails.
    - It runs when a test reads that very value, and not when it reads another one of the same file. Reading anything above it that holds it runs it too (Dan): `log "{{user}}"` with the token in it. Opening or editing the file in the workbench runs nothing (Dan). Read from it by the chat, for Dan to correct: it runs again each time it is read, and an agent that looks at the file runs nothing either.
    - **`for` reads the whole of what it opens** (Dan, the same day), since what comes after can search in all of it. So `for {{user}}:` with the token in it runs the login, also where only the role is read. That is easy to tell beforehand, and a kept result takes care of running it again. A path straight to the role, `{{user.role}}`, runs nothing.
      - Not asked of Dan: whether `for Alice:` works out every member of a defined type too. `AGENTS.md` 23 ("nothing resolves until it is needed") is to be read again with this.
    - As built (tried): in a step `save {{step: return "42"}} as "a"` saves 42, and `save {{step: ensure the "Go" Button is visible}} as "ok"` saves `true`. In a data file it is refused: "is read where a step runs, not in a value on its own".
  - As built (tried): `"{{refs.alice.age}}"` in a JSON file is filled in, and always as text. The number 42 comes out as "42", an object as JSON text that cannot be read into any further, and what is not found as nothing.
- **What comes from outside** (Dan, by voice, 2026-12-31):
  - `{{env: ACCOUNT_NAME}}` reads any environment variable, in a step, in data and in a definition, whatever its name. As built (tried).
  - The habit is as for data files: a definition reads it once, `URL: {{env: SHOP_URL}}`, and the steps use `URL`. Suggested by the chat, and Dan had the same pattern in mind.
  - **The prefix `PLAYBLOCKS_` is a habit and has no meaning of its own** (Dan). A setting of PlayBlocks reads its variable through a reference like any other, which a project can see and change. A project names its variables as it likes, with this prefix too, and nobody is warned of one. So a misspelled name does nothing, and nothing says so.
    - A project can put a plain value in place of the reference, and then nothing from outside changes it (Dan).
    - The reference stands in the launch block, `DIALOG_WAIT: {{env: $default(PLAYBLOCKS_DIALOG_WAIT, $_OMIT)}}`. That block stands inside the root block, so the nearest wins there as everywhere: with 8000 in the root block and 5000 from outside it is 5000. The chat's other idea, that a value typed in the editor lands in the fallback of the reference, is withdrawn: it would be an exception (Dan).
  - **There is no launch block** (Dan, later the same day). Every setting stands in the root block, and what comes from outside comes in through a reference in it. The settings there are shown as a table, in the editor for data tables. It is later than what follows here on the launch block, and than part 54 where it names it: a setting with `!!` is set in the root block alone.
    - **The root block shows the environment variables too, as one table** (Dan), the same whether the tests run in the workbench or not. At first it shows only those that start with `PLAYBLOCKS_`, and all of them where that is wanted. It is only what is shown: a reference can name any variable.
    - **A change to it in the workbench is for that run** (Dan): a copy that holds only what was changed, as for all data (above in this part), only that it belongs to a run and to no test or flow. A variable can be changed, added, and taken away, which blocks it for the run. What was changed so has a style of its own. The computer and the root block stay as they are, and saving it to the root block, and so to the repo, is a choice of its own.
    - **A change stays for every run until it is taken back or the workbench is closed** (Dan, the same day), as main has it.
    - **One that is taken away stays in the table and is shown as blocked** (Dan), so that it is seen and can be put back.
      - It is `OMIT` again (Dan): the table is data, where that value is at home, and it gets it. So the run gets no such variable at all, and what stands in for it counts. It is not the same as an empty value or `null`: a variable can only hold text, and an empty one is there with nothing in it.
    - **Nothing in a run knows of the workbench.** It starts the run with a set of variables, as a command line or CI does, and the tests read them as always. So they run the same without it (Dan).
    - Read from it by the chat, for Dan to correct: a value that is saved to the root block is what counts where nothing comes from outside, and one from outside still counts over it. A variable that is saved as taken away is read by nobody any more.
    - **Open:**
      - A value typed over a reference in the table of settings takes the reference away. The chat suggests a column for the variable beside the value, `DIALOG_WAIT`, 8000, `PLAYBLOCKS_DIALOG_WAIT`: the two parts of one reference.
      - A variable that holds a password is seen in the table, and saved it would be in the repo. It goes with 0.7.
    - The root block holds more than settings: whenever lines, saved values, and steps such as one for Windows only. The tables are its settings and variables, and the rest stays in blocks under them. A setting with many parts (`timeline`, `signals`) opens from its cell.
    - The question whether a definition file for one run comes beside Shop or in its place is parked by Dan with this. In the table it would be a value like the others, a list that takes one more from outside.
  - **The root block and the launch block are to be ordinary blocks, with nothing of their own that needs no reason** (Dan). What the chat found on 2026-12-31, by reading the code. What has no good reason is to be corrected (Dan, the same day), all but the definition files, which are open:

| Works in a way of its own | As built | By the rules |
|---|---|---|
| the variables with the prefix | read by code of their own, `envLayer` | references that can be seen (ruled above) |
| a reference in the launch block | refused: "it is given from outside the run already, so write the value itself" (tried) | takes one, as every block does |
| settings for the whole run | a list in the code, `when: 'run'` and `refuseRunWide` | `!!` in the definition (ruled, part 54) |
| a definition file that the launch block switches on | stands over that of the root block, and both hold | **open, for Dan:** an inner `using` replaces the outer one (part 49), so with Shop in the root block and Slow for one run, Shop would be gone. The chat suggests the same rule there, with both listed where both are wanted: `using (Shop, and Slow)`. The workbench fills in Shop |
| a run from the workbench | `timeline: dense` and `localDashboard: true` set by a rule in the settings table | values in the launch block |
| 73 `PLAYBLOCKS_` variables that are no settings | read where they are needed, such as `HEADED`, `BASE_URL`, `TAGS`; many are only for PlayBlocks' own parts | what a person sets is a setting on a block (`AGENTS.md` 18) |

    - Which of the 73 a person sets, and which only pass something between PlayBlocks' own parts, is sorted out with the build. The second kind stays as it is.
    - With a reason, so to stay: the launch block is saved in no file, as it is for one run; a setting with `!!` is set only at the top, as it is read before any test starts; Playwright's config file is the base (part 54).
- **Keeping a result, so that it is not worked out again: Dan's question, 2026-12-31. It waits, as experimental** (Dan, 2027-01-01). He asks for an easy way, as a block, to say that something is worked out the first time it is read in a test, or in the whole run, and again after a time or on a condition.
  - As built, in code only and with no block in the workbench: a value of a definition is kept for a round of a loop, a step, a test, or a time (`cache.oncePerPass`, `oncePerStep`, `oncePerTest`, `forTime` in `src/data/definitions.ts`). A named step can be kept for the run, for every worker, with a check that has to hold or it runs again (`reuse: 'run'` and `check` in `src/steps/run.ts`).
  - **Nothing is there only in code** (Dan, 2026-12-31): PlayBlocks is no library of functions to program against, and whatever can be done has a block. A block is the code, drawn. So what is above is a gap.
  - Where the talk stands, for when it is taken up again. None of it is ruled:
    - It can be said with what is there: if the key has a value that is not too old, return it, else work it out and save it. A block for it is a shortcut (Dan).
    - The kept value belongs to the key, as a static property does, and not to the one time a block runs (Dan). So it is a key rule (part 32).
    - How long it holds is a condition like any other, which can ask where the step stands: inside a step above it, named by its key, or a state of the page (Dan). "Keep it for" and "run again if" are then one.
    - A key named there that is not above it gives a warning in the workbench at most, and no refusal (Dan). In the run nothing is kept then, and it is worked out each time (the chat; Dan: "I think so", and a pin on it).
  - Another idea of Dan's, parked by him the same day: several blocks made into one block of its own, closed, beside what a flow does now.
- **Data is read directly, with no definition needed** (Dan): `{{users.alice.role}}` from any step, wherever the data path and the setting for `file:` reach.
- **The usual pattern, a habit and no rule** (Dan): definitions reference the data, and the steps go through the definitions, `Alice's role`. When a file moves or changes its shape, only her definition changes.
- **Open:**
  - The keys of one's own for things opened together (part 49). A map can give them. An element in a map waits for 0.4.
- **As built:** a step takes data of its own, `pb(…, { with: { users: table([...]) } })`, and a table can stand in a test file. The data view opens a file locked and warns when it is unlocked.
- **Follow-up work:** workbench: the choice, with the test or the flow first; "make this a file"; the same editors for both. Generated docs, guide and tests.
- **Principle wording:** none changed.

**To come back to at the end: the how-many words as a whole** (Dan, by voice, 2026-12-28). Parked, nothing decided. Until then all the parts above stand as they are.

- **What Dan wants:** once the other open items are through, all the rules for the how-many words are looked at again together, so that they are consistent: no exception, and no rule that goes against another.
- **What it started from:** `click the 1st Checkbox in every "Contact" Section`, with the Checkboxes A and B in the 1st Section, and C and D in the 2nd. In plain English Dan hears A and C. As built it clicks these. By part 15 `every` only filters there, and no Checkbox is in every Section, so it would find none.
- **Three rules to choose from,** each for every how-many word that is not the first of its phrase:

| Rule | `… in every "Contact" Section` | What it costs |
|---|---|---|
| It asks something of one thing (parts 15 and 28) | finds none | not what the line says in plain English |
| `in` is always the place, also at the end of a phrase | A and C, as with `in every …` in front | changes parts 15 and 28, and 0.1 part 1 |
| It only counts, so `every` and `any` stand first only | refused; `in every "Contact" Section, click the 1st Checkbox` clicks A and C | widens part 27 from `any` to `every` |

- **The third is this chat's suggestion,** not Dan's.
- **The three hardly differ after `with` and `containing`:** `click every Section with at least 2 Checkboxes` stays the same in each.
- **As built:** `click every Checkbox in every "Contact" Section` finds none, though the line with `the 1st` finds two. So does `click the Checkbox in every "Contact" Section` (tried on 2027-01-01). Where the 2nd Section has no Checkbox, `click the 1st Checkbox in every "Contact" Section` clicks the one and passes without a word, and `in every "Contact" Section, click the 1st Checkbox` clicks it and then fails. Of the lines already written, 12 in 7 files have `in every` in the middle of a phrase, and none has `with every`.
- **Goes with it:** `every` in what an assertion says, `ensure "One, Go now" contains every Cell`; and whether a plural further along needs two, `click every Section with Checkboxes`.

**To come back to at the end: members of the whole set** (Dan, by voice, 2026-12-28). Parked, nothing decided.

- **What it is about:** a member such as `count` says something of all that is found together, and not of each one. Dan calls these static, or set, members.
- **The question:** does such a member go before what the line otherwise takes for granted? With no Button on the page, does `every Button's count` give 0, or does it fail, as `every` by itself does where there is none?
- **As built:** it gives 0. On a page with no Checkbox `ensure the Checkboxes' count is 0` passes, and so it does with `every Checkbox's count`, `the Checkbox's count` and `the only Checkbox's count`. With two Rows `every Row's count` is 2, and `the 1st Row's count` is 1.

**Cases to test in the consumer project** (Dan, by voice, 2026-12-27: test all of these edge cases there). To be written once the code follows the rulings; the page holds only as many Checkboxes as said, none checked. "Fails" means that nothing is clicked, but where the table says otherwise.

| Step | Checkboxes | Expected |
|---|---|---|
| `click the Checkbox` | 8 | clicks 1 |
| `click the Checkbox` | 0 | fails |
| `click the Checkboxes` | 2 | clicks 1, 2 |
| `click the Checkboxes` | 1 | fails: it needs at least two, and the message names `every` and `any` |
| `click every Checkbox` | 1 | clicks 1 |
| `click every Checkbox` | 0 | fails |
| `click any Checkbox` | 8 | clicks 1 to 8 |
| `click any Checkbox` | 0 | passes, clicks nothing |
| `click the 2nd Checkbox` | 8 | clicks 2 |
| `click the 2nd Checkbox` | 1 | fails |
| `click every 2nd Checkbox` | 8 | clicks 2, 4, 6, 8 |
| `click every 2nd Checkbox` | 1 | fails |
| `click any 2nd Checkbox` | 8 | clicks 2, 4, 6, 8 |
| `click any 2nd Checkbox` | 1 | passes, clicks nothing |
| `click the 3 Checkboxes` | 8 | clicks 1, 2, 3 |
| `click the only 3 Checkboxes` | 3 | clicks 1, 2, 3 |
| `click the only 3 Checkboxes` | 2, and 8 | fails |
| `click at least 3 Checkboxes` | 8 | clicks 1 to 8 |
| `click at least 3 Checkboxes` | 2 | fails |
| `click the only 3 2nd Checkboxes` | 6, and 7 | clicks 2, 4, 6 |
| `click the only 3 2nd Checkboxes` | 5, and 8 | fails |
| `click the only 3 every 2nd Checkboxes` | 6, and 7 | clicks 2, 4, 6 |
| `click the only 3 every 2nd Checkboxes` | 5, and 8 | fails |
| `click the first 2 Checkboxes` | 6 | clicks 1, 2 |
| `click the first 2 Checkboxes` | 1 | fails |
| `click the 3rd 2 Checkboxes` | 6 | clicks 5, 6 |
| `click the 3rd 2 Checkboxes` | 5 | fails |
| `click the (2nd, and 4th) Checkboxes` | 8 | clicks 2, 4 |
| `click the (2nd, and 4th) Checkboxes` | 3 | fails |
| `click the 2nd and 4th Checkboxes` | 8 | refused, and the message offers the list |
| `click the (1st, 3rd, and 5th) Checkboxes` | 8 | clicks 1, 3, 5 |
| `click the (4th, and 2nd) Checkboxes` | 8 | clicks 4, then 2 |
| `click the (1st, and 3rd) 2 Checkboxes` | 8 | clicks 1, 2, 5, 6 |
| `click the (first, and last) 2 Checkboxes` | 3 | clicks 1, 2, 3, each once |
| `click the 2nd through 4th Checkboxes` | 8 | clicks 2, 3, 4 |
| `click the 2nd through last Checkboxes` | 8 | clicks 2 to 8 |
| `click the last Checkbox` | 8 | clicks 8 |
| `click the last 2 Checkboxes` | 5 | clicks 4, 5 |
| `click the 2nd to last Checkbox` | 8 | clicks 7 |
| `click at least 3 last Checkboxes` | 8 | clicks 8, then back to 1 |
| `click at least 3 last Checkboxes` | 2 | fails |
| `click every 3rd to last Checkbox` | 8 | clicks 6, then 3 |
| `click at least 3 every 3rd to last Checkboxes` | 8 | fails: only 6 and 3 are found |
| `click at least 3 every 3rd to last Checkboxes` | 9 | clicks 7, 4, 1 |
| `click the 2nd through 4th to last Checkboxes` | 8 | clicks 7, 6, 5 |

- **Two that need more on the page:** of 8 Checkboxes where 2, 4, 5, 6 and 8 are checked, `click the 4th checked Checkbox` clicks 6, and `click the checked 4th Checkbox` clicks 4; where 4 is not checked, the second fails. `click the 4th Checkbox that is checked` clicks 6, as the first does.
- **One state, two places:** on the same page, `click the checked Checkbox` and `click the Checkbox that is checked` both click 2.
- **Nested blocks** (part 13), on a page where Row 1 has the Cells "A" and "B", and Row 2 has one Cell "A B":
  - `click every Row with (a Cell containing "A" and containing "B")` clicks Row 2 only.
  - `click every Row with a Cell containing "A" and containing "B"` clicks Rows 1 and 2: `and` goes back up to the Row (part 17).
  - `click every Row with a Cell containing ("A", and "B")` clicks Row 2 only, and so it does where that Cell says "B A".
  - `click every Row with a Cell containing ("A", or "B")` clicks both.
  - In the editor: a Cell block with both in one list, put inside `every Row with …`, writes the line with the list; with two checks of its own, the first line, with its parentheses. Each time the blocks and the grammar's reading agree.
  - In the editor: `contains "Total"` added to the Button of `the Button in the "Main" Section` is said of the Button, not the Section.
  - In the editor: `checked` picked for a Checkbox after its noun writes `that is checked`; picked as the check of an `ensure`, it writes `is checked`.
- **The first how-many word** (part 15), on a page with two Rows of two Cells each:
  - `click any Row with at least 3 Cells` passes and clicks nothing.
  - `click every Row with at least 3 Cells` fails.
  - `click at least 3 Rows` fails.
  - `click any every 2nd Checkbox` with one Checkbox passes and clicks nothing.
- **`that` and the level** (part 17), on a page where Row 1 is displayed and has one Cell, enabled but hidden, and Row 2 is displayed and has one Cell, enabled and displayed:
  - `click every Row with a Cell that is enabled and that is displayed` clicks Rows 1 and 2.
  - `click every Row with (a Cell that is enabled and that is displayed)` clicks Row 2 only.
  - With `or`, where Section 1 has the Button "A", Section 2 has the Button "z" and the Text "B", and Section 3 has neither: `click every Section with a Button containing "A" or containing "B"` clicks Sections 1 and 2, and `click every Section with (a Button containing "A" or containing "B")` clicks Section 1 only.
  - With one thing: of 4 Checkboxes where 2, 3 and 4 are checked and 3 is disabled, `click every Checkbox that is checked and that is enabled` clicks 2 and 4.
- **What `that` is for** (part 17), on a page with the Cells "A", "a" and "12", and one checked Checkbox:
  - `click the Checkbox that is checked` clicks it. `click the Checkbox is checked` is refused, and the message offers `that is checked`.
  - `click every Cell that is greater than 9` clicks "12" only, and `click every Cell greater than 9` is refused.
  - `click every Cell containing "A"` clicks "A" only. `click every Cell that contains "A"` is refused, and the message offers `containing`.
  - `click every Cell not containing "A"` clicks "a" and "12". `click every Cell that does not contain "A"` is refused, and the message offers `not containing`.
  - `click every Cell equaling 12` clicks "12", and `click every Cell that equals 12` is refused.
  - `click every Cell that is between 9 and 20`, with Cells that say 5, 9, 12, 20 and 30, clicks 9, 12 and 20, and `ensure the 3rd Cell is between 9 and 20` passes. `click every Cell between 9 and 20` is refused, and the message offers `that is`.
  - `if between 1 and 3 Checkboxes are checked, click the "Go" Button`, with 4 Checkboxes: clicks with 1, 2 and 3 of them checked, and not with none or with 4.
  - `ensure the 1st Cell contains "A"` passes.
- **A filter about the past** (part 17), on a page where a click on "Pay" turns the 2nd Row from "Pending" to "Paid" and the 3rd from "New" to "Pending", takes the Link out of the 4th Row, and moves the "Go" Button from the "Contact" Section to the "Footer" Section. Each is the step right after that click:
  - `click the Row containing "Pending"` clicks the 3rd.
  - `click the 1st Row that contained "Pending"` clicks the 2nd.
  - `click the Row that contained "Paid"` clicks the 2nd.
  - `click the Row that contained "New"` clicks the 3rd.
  - `click the Row that had a Link` clicks the 4th.
  - `click the Button that was in the "Contact" Section` clicks "Go".
  - `ensure the 2nd Row contained "Pending"` passes.
  - `ensure the 2nd Row contained "Paid"` passes: it says so now, and now counts.
  - `click the Row contained "New"` is refused, and the message offers `that contained`.
- **How far back the past looks** (part 17), on a page where a click on "Pay" turns the one Cell from "Pending" to "Paid", and a click on "Close" changes nothing. One line is one test, and `;` parts its steps:
  - `click the "Pay" Button` ; `ensure the Cell contained "Pending"` passes, and so does `contained "Paid"`.
  - `click the "Pay" Button` ; `click the "Close" Button` ; `ensure the Cell contained "Pending"` fails.
  - The same three steps with `ensure the Cell contained "Pending" in the last 1 minute` pass.
  - `click the "Pay" Button, ensure the Cell contained "Pending"` passes, and so does `contained "Paid"`, as the first step of a test and after another step.
  - `click the "Pay" Button, click the "Close" Button, ensure the Cell contained "Pending"` passes: it is all one step.
  - `click the "Pay" Button` ; `click the "Close" Button, ensure the Cell contained "Pending"` passes. With one more step between the two it fails.
  - `ensure the Cell contained "Pending"` as the first step passes, and `contained "Paid"` there fails.
- **`not` and lists** (part 18), on a page with one Cell that says "A", is displayed and is not checked:
  - `ensure the Cell is not (displayed, and checked)` passes.
  - `ensure the Cell is not (displayed, or checked)` fails.
  - `ensure the Cell is not (hidden, or checked)` passes.
  - `ensure the Cell (is displayed, and is not checked)` passes, and `ensure the Cell (is not displayed, and is not checked)` fails.
  - `ensure the Cell does not contain ("A", and "B")` passes, and `ensure the Cell does not contain ("A", or "B")` fails.
- **What carries forward** (part 20), on a page where Row 1 says "A B", Row 2 says "C A" and Row 3 says "C A B", each in one Cell:
  - `click every Row (containing "A", and starting with "C")` clicks Rows 2 and 3.
  - `click every Row not (containing ("A", and "B"))` clicks Row 2 only.
  - `click every Row not (containing ("A", and "B"), and starting with "C")` clicks Rows 1 and 2.
  - `ensure the 1st Row (is displayed, and contains ("A", or "Z"))` passes.
  - `ensure every Row (starts with "A", or starts with "C")` passes: each Row is asked by itself.
  - `ensure the 1st Row (is displayed, and contains "A")` passes, and `ensure the 1st Row is displayed and contains "A"` is refused, with the first offered. The same after `if`, and with `or`.
  - `ensure the 1st Row is (displayed, and contains "A")` and `click every Row (displayed, and containing "A")` are refused.
- **A comma in every list** (part 21), on a page with two Rows of one Cell each: the Cell of Row 1 says "A B", the Cell of Row 2 says "A", and all is displayed and enabled:
  - `ensure the 1st Cell contains ("A", and "B")` passes, and `ensure the 2nd Cell contains ("A", and "B")` fails.
  - `ensure the 1st Cell contains ("A", "B", and "C")` fails.
  - `if the 1st Cell (is displayed, and is enabled), click the 1st Row` clicks Row 1.
  - `ensure the 1st Cell contains ("A" and "B")` is refused, and the message offers the line with the comma.
  - `ensure the 1st Cell contains "A" and "B"` is refused, and the message offers `contains ("A", and "B")` (part 14).
  - `ensure the 1st Cell is (displayed, and enabled)` passes, and `ensure the 1st Cell is displayed and enabled` is refused.
  - `click every Row with a Cell that is (displayed, and enabled)` clicks both Rows, and `click every Row with a Cell that is displayed and enabled` is refused.
- **A list as what a step acts on** (part 14), on a page with a "Save", a "Cancel" and a "Go" Button:
  - `click (the "Save" Button, and the "Cancel" Button)` clicks "Save", then "Cancel".
  - `click (the "Save" Button, the "Cancel" Button, and the "Go" Button)` clicks all three, in that order.
  - `click the "Save" Button and the "Cancel" Button` is refused, and the message offers the list.
  - `click (the "Save" Button and the "Cancel" Button)` is refused, and the message offers the line with the comma.
  - `click the "Save" Button, click the "Cancel" Button` clicks "Save", then "Cancel".
  - `click the "Save" Button, and the "Cancel" Button` is refused, and so is the line without its `and`. The message offers the list.
- **A how-many word in front of a list** (part 14), on a page where Row 1 says "A" and "B", Row 2 says "A", Row 3 says "A", "B" and "C", the Checkboxes 1 and 2 of 3 are checked, and the "Total" Cell says 10:
  - `ensure the 1st Row contains at least 2 of ("A", "B", and "C")` passes, and `ensure the 2nd Row contains at least 2 of ("A", "B", and "C")` fails.
  - `click every Row containing at least 2 of ("A", "B", and "C")` clicks Rows 1 and 3; with `exactly 2 of` Row 1; with `at most 2 of` Rows 1 and 2.
  - `ensure at least 2 of (the 1st Checkbox, the 2nd Checkbox, and the 3rd Checkbox) are checked` passes, and with `exactly 3 of` it fails.
  - `ensure the number in the "Total" Cell is greater than at least 2 of (5, 8, and 20)` passes, and with `at least 3 of` it fails.
  - `ensure the 3rd Row contains at least 3 of ("A", ("B", or "C"), and "Z")` fails: the inner list is one item, and "Z" is not there.
  - `ensure the 2nd Row contains at least 1 of ("A", and "Z")` passes, and so does `ensure the 2nd Row contains ("A", or "Z")`.
  - `ensure the 1st Row contains at least 2 of ("A", "B", or "C")` is refused, and the message offers `and`.
- **A reference that leaves something unknown** (part 30), on a page where Row 1 says "A" and "B", with `howMany` saved by an earlier step:
  - `ensure the 1st Row contains {{howMany}} ("A", "B", and "C")` has no error while writing. With `at least 2 of` it passes, and with `exactly 1 of` it fails.
  - `ensure the 1st Row contains {{howMany}} ("A", "B", or "C")` has a warning while writing, and no error. With `at least 2 of` the step stops, and the message says to use `and`.
  - With `banana` saved as `howMany` the step stops, and the message names `banana`.
  - In the editor, a block that is not suggested can be dropped beside the reference. It stays, with the warning.
  - `playblocks check` and the editor say the same of each of these lines.
- **A saved number or name before an element type** (parts 30 and 33), on a page with 4 Checkboxes, and 5 Cells of which one says "3" and one "Total"; an earlier step saved 3 as `n` and `Total` as `name`:
  - `click 'number: {{n}}' Checkboxes` and `click the first 'number: {{n}}' Checkboxes` click 1, 2, 3. `click the only 'number: {{n}}' Checkboxes` fails, since there are 4.
  - `click the "{{name}}" Cell` clicks the one that says "Total", and `click the "{{n}}" Cell` the one that says "3".
  - `click {{n}} number Checkboxes` clicks 1, 2, 3, the same with the text "3" saved as `n`, and with "3" saved from the Cell. With `Total` it stops, and the message says that it is no number.
  - Each of these does what the line with 3 written out does: `click the first {{n}} number Checkboxes`, `click the last {{n}} number Checkboxes`, `click the only {{n}} number Checkboxes`, `ensure at least {{n}} number Checkboxes are displayed`, `ensure exactly {{n}} number Checkboxes are displayed`.
  - `click the {{n}} position Checkbox` and `click the 'position: {{n}}' Checkbox` click 3, with 3, "3" and `3rd` in `n`; with `last` they click 4, and with `Total` they stop.
  - `click every {{n}} position Checkbox` with 2 in `n` clicks 2 and 4.
  - With 4 email addresses in the Row and 3 in `n`, `save {{n}} number emails in the Row as "a"` saves an array of the first 3 under `a`, each an email address text (Dan's own case, 2026-12-28).
  - `ensure {{n}} text is "3"` passes, and `ensure 'text: {{n}}' is "3"` fails.
  - `click {{n}} Checkboxes` has a warning while writing that names both clear forms, and no error. It clicks 1, 2, 3, and the log says nothing of the reference.
  - `click {{name}} Cells` has the same warning. The step stops with an error, and the log mentions the reference.
  - `ensure at least {{n}} Checkboxes are displayed` has no warning, and passes.
  - In the editor, a reference picked for the number of `click 3 Checkboxes` writes `click 'number: {{n}}' Checkboxes`, and the stored line opens as the same blocks.
- **A thing and a kind of value** (part 34), on a page with three Cells, "Total", "12/25/2026" and "Due 12/24/2026":
  - `click every Cell containing a date` clicks the 2nd and the 3rd, and `click every Cell that is a date` the 2nd only.
  - `click every Cell that is not a date` clicks the 1st and the 3rd.
  - `ensure the 2nd Cell is a date` passes, and `ensure the 3rd Cell is a date` fails. `ensure the 3rd Cell contains a date` passes, and `ensure the 1st Cell contains a date` fails.
  - `click the date Cell`, `click every date Cell` and `click the 2nd date Cell` are refused, and the message offers `containing a date` and `that is a date`.
  - `ensure the 1st Cell is a Cell`, `ensure the 1st Cell is visible` and `ensure the 1st Cell is "Total"` pass.
  - The same with `number`, `money` and `email`, on Cells that say one alone and one among other words.
- **A complete part after a comma** (part 14), on a page where the "A" Row is checked and enabled, and the "B" Row is enabled and not checked:
  - `ensure the "A" Row is checked, and the "B" Row is enabled` passes.
  - `ensure the "A" Row is checked, and the "B" Row is checked` fails.
  - `ensure the "A" Row is checked, and the "B" Row` is refused, and the message offers `(the "A" Row, and the "B" Row) are checked`.
  - `ensure (the "A" Row, and the "B" Row) are enabled` passes, and `ensure the "A" Row and the "B" Row are enabled` is refused.
  - `drag the "A" Row to the "B" Section, and the "C" Section` is refused.
- **Two whole steps** (part 14), on a page with an "A" and a "B" Button:
  - `click the "A" Button, and click the "B" Button` clicks "A", then "B".
  - `click the "A" Button and click the "B" Button` is refused, and the message offers the comma.
- **A list of steps** (part 31), on a page with an "Edit", an "OK" and a "Close" Button, and no "Save":
  - `(click the "Save" Button, or click the "OK" Button)` clicks "OK", after the normal wait for "Save".
  - `(click the "Save" Button, click the "Done" Button, or click the "OK" Button)` clicks "OK".
  - `(click the "OK" Button, or click the "Close" Button)` clicks "OK" only.
  - `(click the "Save" Button, or click the "Done" Button)` fails, and the message names "Save" and "Done".
  - `click the "Edit" Button, (click the "Save" Button, or click the "OK" Button), click the "Close" Button` clicks "Edit", "OK", "Close".
  - `(click the "OK" Button, and click the "Close" Button)` clicks both, in that order.
  - `click the "Save" Button, or click the "OK" Button` is refused, and the message offers the parentheses.
  - With a "Save" Button that is disabled, `(click the "Save" Button, or click the "OK" Button)` fails with that error, and "OK" is not clicked. The same where it is covered.
  - With a "Save" Button that comes half a second later, the same line clicks "Save".
- **`or` between assertions** (part 31), on a page where the "A" Row is not checked, the "B" Row is enabled, and there is no "C" Row:
  - `ensure (the "A" Row is checked, or the "B" Row is enabled)` passes, and so does `ensure (the "C" Row is checked, or the "B" Row is enabled)`.
  - `ensure (the "A" Row is checked, or the "B" Row is checked)` fails, and the message names both.
  - `if (the "A" Row is checked, or the "B" Row is enabled), click the "Go" Button` clicks "Go". With `and` it is skipped.
  - `until (the "Done" Text is displayed, or the Step's round is greater than 3), click the "Add" Button`, with no "Done" Text, ends by the round.
  - `ensure the "A" Row is checked, or the "B" Row is enabled` is refused, and the message offers the parentheses.
  - `ensure (the "A" Row, and the "B" Row) are displayed` is a list of things, and passes.
- **A filter after a list** (part 32), on a page with a "Save" Button, an "OK A" Button, and 7 Rows of which 1, 4 and 7 contain "A":
  - `click (the "Save" Button, or the "OK A" Button) containing "A"` clicks "OK A", and so does the line with `and`.
  - `click (the 2nd Row, and the 7th Row) containing "A"` clicks Row 7; `click (the 4th Row, and the 7th Row) containing "A"` clicks both; `click (the 4th Row, or the 7th Row) containing "A"` clicks Row 4.
  - `click (the 2nd Row) containing "A"` fails, and `click (the 4th Row) containing "A"` clicks Row 4.
  - `(click the "Save" Button, or click the "OK A" Button) containing "A"` is refused.
  - `click (every 2nd Row, and any 3rd Row)`, `click (every 2nd Row)` and `click (every 2nd Row) containing "A"` are refused.
  - `click every 2nd Row, click any 3rd Row` clicks Rows 2, 4 and 6, then 3 and 6.
- **One item and several** (part 21), on a page with two Tables. Table 1 has a Header, a Footer and a Caption, and one Row with a Cell and a Link. Table 2 has a Header, one Row with a Cell only, and one Row with a Link only:
  - `click every Table with (a Row with a Cell and with a Link)` clicks Table 1 only: in Table 2 no one Row has both.
  - `click every Table with (a Header, a Footer, and a Caption)` clicks Table 1 only.
  - `click every Table with (a Header)` clicks both, as `click every Table with a Header` does.
  - `click every Row (with a Cell, and with a Link)` clicks the one Row of Table 1.
  - In the editor, `click every Table with (a Header)` opens as a list with one item, and is saved as the same text. With a Footer added it is saved as `click every Table with (a Header, and a Footer)`; with the Footer taken out again, as `(a Header)`.
- **The three side by side** (parts 17 and 21), on a page where Row 1 has one Cell "A B", and Row 2 has the Cells "A" and "B":
  - `click every Row with a Cell containing "A" and containing "B"` clicks Rows 1 and 2.
  - `click every Row with (a Cell containing "A" and containing "B")` clicks Row 1 only.
  - `click every Row with a Cell (containing "A", and containing "B")` clicks Row 1 only.
- **`a`** (part 22), on a page with 3 Checkboxes where only 2 and 3 are checked, and `note` saved as "3 apples and 15 pears":
  - `click a Checkbox` clicks 1, and `click a checked Checkbox` clicks 2 only.
  - `click at least 1 checked Checkbox` clicks 2 and 3.
  - `ensure a Checkbox is checked` passes, and `ensure the Checkbox is checked` fails: `the` is the first.
  - `ensure a number in "{{note}}" is greater than 9` passes, and `ensure the number in "{{note}}" is greater than 9` fails.
  - `ensure a number in "{{note}}" is greater than 20` fails.
  - `click a Link` and `ensure a Link is displayed` fail: there is none.
- **`a` in a context phrase** (part 23), on a page with three "Contact" Sections: the 1st has a "Save" Button, the 2nd two "Go" and a "Save", the 3rd a "Go". The same in a desktop app:
  - `in a "Contact" Section, click the "Go" Button` clicks the first "Go" of the 2nd Section.
  - `in a "Contact" Section, click any "Go" Button` clicks both in the 2nd, and none in the 3rd.
  - `in a "Contact" Section, click the "Go" Button, click the "Save" Button` clicks the first "Go" and the "Save" of the 2nd.
  - `in the "Contact" Section, click the "Go" Button` fails: the 1st has none.
  - `in every "Contact" Section, click the "Go" Button` fails at the 1st.
  - `in a "Contact" Section, click the "Nope" Button` fails once, after the last Section, with nothing clicked.
  - `in a "Contact" Section, click any "Nope" Button` passes, with nothing clicked.
- **`a` in a context phrase before an assertion** (part 23), on a page with two "Contact" Sections: the 1st has a Checkbox that is not checked and no "Go" Button, the 2nd a checked Checkbox and a "Go". The same in a desktop app:
  - `in a "Contact" Section, ensure the Checkbox is checked` passes, on the 2nd Section.
  - `in the "Contact" Section with a Checkbox, ensure the Checkbox is checked` fails, on the 1st.
  - `in a "Contact" Section, click any "Go" Button` clicks the "Go" of the 2nd.
  - `in a "Contact" Section, verify the Checkbox is checked` passes, on the 2nd.
  - `in a "Contact" Section, if the Checkbox is checked, click the "Go" Button` clicks the "Go" of the 2nd. With a 3rd Section that has a checked Checkbox and a "Go" too, only the 2nd is clicked in.
  - On a page with no "Contact" Section, but with a checked Checkbox and a "Go" elsewhere, `in a "Contact" Section, if the Checkbox is checked, click the "Go" Button` is skipped: nothing is clicked and nothing fails. `in a "Contact" Section, ensure the Checkbox is checked` fails there, and so does `verify`.
  - `in the "Contact" Section, if the Checkbox is checked, click the "Go" Button` is skipped: the 1st is not checked.
  - With neither Checkbox checked, `in a "Contact" Section, ensure the Checkbox is checked` fails once, after both are tried. With `verify` the failure is noted once and the next step runs. With the `if` nothing is clicked and nothing fails.
- **`a` in a context phrase before `no`** (part 23), on a page with three "Contact" Sections, of which the 1st and the 3rd have a "Go" Button:
  - `in a "Contact" Section, ensure no "Go" Button exists` passes, on the 2nd, and so does `verify`.
  - `in a "Contact" Section, if no "Go" Button exists, press "a"` presses the key once.
  - `in every "Contact" Section, ensure no "Go" Button exists` fails, on the 1st.
  - With a "Go" in the 2nd too, the `ensure` with `a` fails once, after all three are tried; `verify` notes one failure and the test goes on; the `if` is skipped.
- **A second filter on the same thing** (part 24), on a page where Row 1 has one Cell "A B C", Row 2 has the Cells "A", "B" and "C", Row 3 has one Cell "A" with a Link "B" in it, and Row 4 has one Cell "A B" with a Link "k" in it:
  - `click every Row with a Cell containing "A" containing "B" containing "C"` is refused, and the message offers `and`.
  - `click every Row with a Cell containing "A" with a Link containing "B"` is refused: the Link is a second filter on the Cell.
  - `click every Row with (a Cell containing "A" and with a Link containing "B")` clicks Row 3 only: "B" is said of the Link.
  - `click every Row with a Cell with a Link containing "B"` clicks Row 3 only.
  - With `note` saved as "3 apples and 15 pears", `ensure every number in "{{note}}" and that is greater than 9 exists` passes, and without its `and` it is refused.
- **`and` with more than one noun to go back to** (part 29). Dan wants many levels and arrangements of nesting tested once it is built:
  - Two levels, with no parentheses: `click the Row with a Cell and with a Button` reads.
  - Three levels: `click the Table with a Row with a Cell and with a Button` is refused, and the message shows the two ways. Each of the two clicks only the Table that fits it, on a page with one Table that has the Button in the Row and one that has it beside the Row.
  - Four levels, the Button in the Row, in the Table and in the Section:
    - `click the Section with (a Table with (a Row with a Cell and with a Button))`
    - `click the Section with (a Table with (a Row with a Cell) and with a Button)`
    - `click the Section with (a Table with (a Row with a Cell)) and with a Button`
    - With no parentheses it is refused, and the message shows all three.
  - Each of these with `or` in place of `and`, and with a list inside, as `with (a Cell, and a Link)`.
  - Each of these built in the editor: it writes the same parentheses.
- **`in` as a second filter** (part 24), on a page where the "Contact" Section has the Buttons "Save" and "Other", and a "Save" Button stands outside it:
  - `click every Button containing "Save" and in the "Contact" Section` clicks the "Save" in the Section only, and so does `click every "Save" Button in the "Contact" Section`.
  - `click every Button containing "Save" in the "Contact" Section` is refused.
- **Counting and comparing** (part 10), on a page with 5 Cells, the 1st with "9.5" in it, and the number 3 saved as `n`:
  - `ensure more than 3 Cells are displayed` is refused and the message offers `at least 4`; `ensure fewer than 6 Cells are displayed` is refused and the message offers `at most 5`. Both offered lines pass.
  - `ensure the number in the 1st Cell is greater than 9` and `… is less than 10` pass; `… is at least 10` fails.
  - `ensure the Cells' count is greater than {{n}}` passes; `ensure the Cells' count is less than {{n}}` fails.
  - `ensure at least {{(n + 1)}} Cells are displayed` and `ensure at least {{({{n}} + 1)}} Cells are displayed` pass; `ensure at most {{(n - 1)}} Cells are displayed` fails.
  - `n` saved earlier in the same line gives the same: `save 3 as "n", ensure at least {{n}} Cells are displayed` passes. With 3 in `n` before, `save 9 as "n", ensure at least {{n}} Cells are displayed` fails.
  - With 3 Cells in Row 1 and 2 in Row 2, and the number 2 saved as `m`, `click every Row with at least {{(m + 1)}} Cells` clicks Row 1 only, and `click every Row with at most {{(m - 1)}} Cells` fails, since there is none.
- **No place said** (part 35), on a page whose 1st Row has 4 email addresses, 2 of them in its 2nd Cell, and 8 in all, with "a@x.com and b@x.com" saved as `note`:
  - `in the 1st Row, ensure the emails' count is 4` passes, and so does `ensure the emails' count is 8`.
  - `in the 1st Row, in the 2nd Cell, ensure the emails' count is 2` passes.
  - `in "Write to a@x.com or b@x.com", ensure the emails' count is 2` passes, and so does `in "{{note}}", ensure the emails' count is 2`.
  - `in "no address here", ensure the emails' count is 0` passes.
  - `in "{{note}}", click the "Go" Button` clicks the "Go" Button on the page, with no error.
  - With a profile whose default context is the "Contact" Section, `ensure the emails' count is …` counts there only, and `click the "Go" Button` finds only its Button. The same lines with that Section written in front give the same.
  - With a profile whose default context is the text "Write to a@x.com or b@x.com", `ensure the emails' count is 2` passes.
  - In a desktop app, with no context, it counts in what that profile defines.
- **Page and data side by side** (part 35), on a page with a "Search" Textbox first and then a "Contact" Section with a "Name" Textbox and a "Go" Button, with two rows saved as `orders`, whose `name` is "Ada" and "Bo":
  - `for every Data Row in {{orders}}: in the "Contact" Section, enter "{{name}}" into the Textbox` types "Ada" and then "Bo" into "Name", and nothing into "Search".
  - `in the "Contact" Section: for every Data Row in {{orders}}: enter "{{name}}" into the Textbox` does the same.
  - `in the 1st Data Row in {{orders}}, click the "Go" Button` clicks it.
- **`the url`** (part 35), on a page at "https://shop.com" whose 1st Row says "https://a.com", the only url in the page's text:
  - With the profile Shop, whose own `url` is "https://b.com": under `using Shop:`, `ensure the url is "https://a.com"` passes, and `log "{{url}}"` logs "https://b.com".
  - `in the 1st Row, ensure the url is "https://a.com"` passes, and so does `ensure the url is "https://a.com"`.
  - `ensure the url is "https://shop.com"` fails, with a context and without one.
  - `ensure the Page's url is "https://shop.com"` passes, and so does the same after `in the 1st Row, …`.
  - `in "see https://b.com", ensure the url is "https://b.com"` passes.
- **A reference that nothing has saved** (part 36), on a page with two "Go" Buttons, a "Name" Textbox and a Row that says "Total". Nothing is saved as `nmae`:
  - `click the {{nmae}} "Go" Button` stops, clicks nothing, and the message names `{{nmae}}`.
  - `click 'number: {{nmae}}' Buttons` and `click '{{nmae}}'` stop in the same way.
  - `if {{nmae}} is "Total", click the "Go" Button` stops, and is not skipped.
  - `if '{{nmae}}' is "Done", click the "Go" Button` stops too, and the message names `{{nmae}}`.
  - `if '{{nmae}}' (is resolved, and is "Done") then click the "Go" Button` clicks nothing and does not fail. With "Done" saved as `nmae` it clicks "Go", and with "Open" it does not.
  - `if '{{nmae}}' (is not resolved, or is "Done") then click the "Go" Button` clicks "Go" with nothing saved, and with "Done". With "Open" it does not.
  - `enter {{nmae}} into the "Name" Textbox` stops and types nothing. `enter "{{nmae}}" into the "Name" Textbox` types `{{nmae}}`, with a warning in the log.
  - `ensure the Row does not contain "{{nmae}}"` passes, with a warning in the log.
  - `ensure the Row contains "{{nmae}}"` fails, since the Row does not say those letters, and the message says that `{{nmae}}` is not resolved. On a page whose Row says `{{nmae}}` it passes.
  - With "Bob" saved as `name`, `enter "Hi {{name}}, welcome" into the "Name" Textbox` types "Hi Bob, welcome".
  - `enter "Hi {{nmae}}, welcome" into the "Name" Textbox` types `Hi {{nmae}}, welcome`, with a warning in the log.
  - `enter "Hi \{{name}}, welcome" into the "Name" Textbox` types `Hi {{name}}, welcome`, without a warning.
  - `save "Hi {{nmae}}" as "note"`, then `save "Ann" as "nmae"`, then `enter "{{note}}" into the "Name" Textbox` types "Hi Ann".
  - `save "Hi {{nmae}}" as "note"` with `nmae` never saved: no warning in the log. Then `enter "{{note}}" into the "Name" Textbox` types "Hi {{nmae}}", and the log has the warning.
  - `ensure '{{nmae}}' is not resolved` passes, and so does it with double quotes. `ensure {{nmae}} is not resolved` stops.
  - `if '{{nmae}}' is not resolved, click the "Go" Button` clicks "Go".
  - The table of part 36, each line of it: with `x` never saved, saved as an empty text, saved as `null` (by a value that comes from code or data, since `save null as "x"` does not read) and saved as "Total", `ensure '{{x}}' is not resolved` and `ensure '{{x}}' has no value`, and their opposites `is resolved` and `has a value`.
  - `save "{{nmae}}" as "t"`, then `save "Bob" as "nmae"`, then `enter "{{t}}" into the "Name" Textbox` types "Bob". With `save "Hi {{nmae}}" as "t"` it types "Hi Bob".
- **Curly brackets that are only text** (part 37), on a page with a "Name" Textbox and one Cell that says `Hi {{name}}`, with "Bob" saved as `name`:
  - `enter "Hi {{name}}" into the "Name" Textbox` types "Hi Bob", and `enter "Hi \{{name}}" into the "Name" Textbox` types `Hi {{name}}`.
  - `save the Cell text as "t"`, then `enter "{{t}}" into the "Name" Textbox` types `Hi {{name}}`. So does the same text from a response.
  - `save "Hi \{{name}}" as "t"`, then `enter "{{t}}" into the "Name" Textbox` types `Hi {{name}}`. With `save "Hi {{name}}" as "t"` it types "Hi Bob".
  - `ensure the Cell is "Hi \{{name}}"` passes.
  - In the editor: `Hi {{name}}` typed or pasted into a text stays plain text, is written `Hi \{{name}}`, and shows as `Hi {{name}}` again when the step is opened. A pill with `name` typed into it is written `{{name}}`.
- **No `whose`** (part 38), on a page with a Row labelled "Tax A" that says "B one", a Row labelled "Total" that says "A two", and a Row labelled "Other" with a Label element "A three" in it:
  - `click the Row with a label containing "A"` clicks the 1st Row, and not the 3rd, which only has a Label element in it.
  - `click the Row with a label that is "Total"` clicks the 2nd Row.
  - `ensure the Row with a label containing "A" contains "B"` passes, and with `contains "two"` it fails.
  - `click the Row whose label contains "A"` is refused.
- **Fewer done than the line says** (part 39), on a page with three "Pick" Buttons, where a click on the 1st takes the 2nd off the page:
  - `click 3 "Pick" Buttons` clicks the 1st and the 3rd, then fails, and the message says "2 done, and it needs 3".
  - The same with a 4th "Pick" Button on the page, which is not clicked.
- **`not` and a member** (part 38), on a page with three Rows, the 1st with the label "Apple", the 2nd with "Banana", the 3rd with none:
  - `click every Row with a label not containing "Apple"` clicks the 2nd.
  - `click every Row not (with a label containing "Apple")` clicks the 2nd and the 3rd.
- **The two pairs** (part 40), on a page with a Label "Name" beside its Textbox, a Textbox "Mail" inside its Label, and a Row with a labelled Textbox and a "Go" Button in it, where no Label belongs to the Row:
  - `click the Label of the "Name" Textbox` clicks the Label, and `click the Textbox with a Label containing "Name"` clicks that Textbox.
  - `ensure the "Name" Textbox has a Label` passes, and `ensure the "Name" Textbox contains a Label` fails.
  - `click the Label in the "Name" Textbox` finds nothing. `click the Textbox in the "Mail" Label` clicks "Mail", and `click the Label containing a Textbox` clicks the Label of "Mail".
  - `click the Row containing a Label` clicks the Row, and `click the Row with a Label` finds none.
  - `click the Row with a Button` and `click the Row containing a Button` click the Row.
  - With a type of the project's own that says which Label belongs to it, `with` and `of` both go by that.
- **Members, and the shared root** (part 41), on a page with a Row labelled "Total" that has 2 email addresses in it, the only ones on the page:
  - `ensure the Rows' count is 1` and `ensure the emails' count is 2` pass.
  - `ensure the Row's label is "Total"` passes. With a type of the project's own that defines its `label`, that one is read.
  - A value type has no `label`: `ensure "{{home}}" address's label is "Home"` is refused, until the project defines one for it.
- **What something is** (part 42), on a page with a `<select>` that is a Country Dropdown, another that is a plain Dropdown, and a plain box that is a Star Dropdown, both types of the project's own built on Dropdown:
  - `save the Country Dropdown as "el"`, then `ensure '{{el}}' is a Dropdown` and `is a Country Dropdown` pass, and `is a Button` fails.
  - `ensure the 2nd Dropdown is a Country Dropdown` fails.
  - `ensure the Star Dropdown is a Dropdown` passes.
  - With a Status type whose `equals` goes by the stored value "done_1", `ensure the Status is "Done"` and `ensure the Status equals "done_1"` pass, and `ensure the Status equals "Done"` fails.
- **`focused`, `selected` and `active`** (part 43), in a browser with three tabs, the 3rd in front. Its page has the Textboxes "Name" and "City", with the cursor in "Name", and the Tabs "Profile" and "Billing", with the panel of "Profile" showing:
  - `close the active $TAB` closes the 3rd.
  - `switch to the 1st $TAB, close the active $TAB` closes the 1st.
  - `ensure the 3rd $TAB is active` passes, and `ensure the 1st $TAB is active` fails.
  - `close the disabled $TAB` closes nothing.
  - `ensure the "Name" Textbox is focused` passes, and `ensure the "City" Textbox is focused` fails.
  - `ensure the "Profile" Tab is selected` passes, and `ensure the "Billing" Tab is selected` and `ensure the "Profile" Tab is focused` fail.
  - `ensure the "Profile" Tab is active` passes, and `ensure the "Billing" Tab is active` fails.
  - With a profile that defines `active` for a Tab by a mark of its own, `active` goes by that mark, and `selected` stays as it was.
  - With an open Dropdown on the page, "Red" chosen and "Blue" highlighted with the arrow keys, `ensure the "Red" Option is selected` and `ensure the "Blue" Option is active` pass, and `ensure the "Blue" Option is selected` and `ensure the "Red" Option is active` fail.
  - `close the $TAB` closes the 1st tab.
  - With three Tabs on the page, the 3rd active, `click the Tab` clicks the 1st and `click the active Tab` clicks the 3rd.
- **The built-ins** (part 44), in a browser with two tabs, the 1st in front at "https://shop.com" and the 2nd at "https://bank.com". Each page has two Tabs of its own and a "Contact" Section with one Textbox, and the page in the 2nd has a Textbox before the Section too. "Users" is a Data Table with a "name" column that holds "Ann" and "Bob":
  - The nested example of part 44 types "Ann" and then "Bob" into the Textbox of the Section in the 2nd tab, and nothing anywhere else. Both assertions pass.
  - `ensure $URL is "https://shop.com"` passes with no place said, and `in the 2nd $TAB, ensure $URL is "https://bank.com"` passes.
  - `switch to the 2nd $TAB, ensure $URL is "https://bank.com"` passes.
  - `click the 2nd Tab` clicks the page's own, and the browser stays in its 1st tab.
  - With three tabs, titled "Shop", "Bank" and "Mail", and "Mail" active, `log "{{$TAB.$TITLE}}"` and `log "{{$BROWSER.$TAB.$TITLE}}"` both log "Shop", `log "{{$TITLE}}"` logs "Mail" and `log "{{$URL}}"` its address.
  - In the same browser `ensure $TITLE is "Mail"` passes, and `in the 2nd $TAB, ensure $TITLE is "Bank"` passes.
  - In the workbench the word for `$TAB` shows no `$` and has another color than `Tab`, and the step is stored with `$TAB`.
- **The profiles in effect** (part 45), with the profiles Shop (`url` shop.com, `$WAIT_TIME` 5 seconds), Slow (`$WAIT_TIME` 10 seconds, `$STEP_PAUSE` 1 second) and Phone (`device` "iPhone 13"), each list after `using`:
  - With the list Shop, Slow: the `url` is shop.com, the `$STEP_PAUSE` 1 second and the `$WAIT_TIME` 10 seconds.
  - With the list Slow, Shop: the same, but for the `$WAIT_TIME`, which is 5 seconds.
  - A block with Shop, Slow inside a block with Shop, Phone has nothing of Phone's. After it, the `device` is "iPhone 13" again.
  - A block with Shop, Slow inside a block with another profile uses Shop and Slow, and gives no error.
  - With the Shop profile renamed, saving a test that lists "Shop" gives an error that names it.
- **Everything is data** (part 46), with an Order "Rush" that has the plain fields `city` "Oslo" and `waitTime` "2 days", opened with `in` or `for`:
  - `enter "{{city}}" into the "Search" Textbox` types "Oslo". After the block `city` is not known.
  - A click on a Button that is not there fails after the time of `$WAIT_TIME`, not after two days.
  - After `set $WAIT_TIME to "20 seconds"`, `ensure the $SETTING's $WAIT_TIME is "20 seconds"` passes for the rest of the test, and `log "{{$SETTING.$WAIT_TIME}}"` and `log "{{$WAIT_TIME}}"` log the same time. Set by the whole path, it is the same.
  - `set $TITLE to "Hello"` fails, as it can only be read. With a browser "Alice", `in the "Alice" $BROWSER, log $BROWSER_NAME` logs "Alice".
  - With the list Shop, Slow, where Shop's settings give only `$WAIT_TIME` and Slow's only `$STEP_PAUSE`, both hold.
  - `save "Bergen" as "city"` in the block, and then `enter "{{city}}" into the "Search" Textbox` types "Bergen". Saved before the block, it types "Oslo".
  - A definition that gives one of PlayBlocks' own roots another parent is refused, and one that gives a type another meaning of `label` is taken.
  - With an Order "Fast Rush" that inherits from "Rush" and gives only `city` "Rome", its `waitTime` is "2 days".
- **The words that open a context** (part 47), with the profile Slow Shop of part 47, on a page with 3 Rows with a "Go" Button in each:
  - Under `in Slow Shop:` and under `for Slow Shop:`, `enter "{{city}}" into the "Search" Textbox` types "Oslo", and `click the 2nd Row` finds the Row as before the block and waits as long as before.
  - Under `using Slow Shop:` the same line types "Oslo", and `click the 2nd Row` finds Slow Shop's Row and waits up to 20 seconds.
  - `for the 2nd Row, click the "Go" Button` and `in the 2nd Row, click the "Go" Button` click the 2nd. With `every Row` both click all three.
  - `for the Row, click the "Go" Button` clicks the 1st only.
  - Where Shop defines `Order Row`, Admin has the `login` "admin", and the flow "Checkout" types `{{login}}` and clicks the 1st Order Row: under `using Shop:`, `run "Checkout" using Admin` types "admin" and fails at the click. With both in the list it types and clicks.
  - In the workbench, a `using` added to that run starts with a pill for Shop.
  - With Alice in `data/users/alice.yaml`, whose `$key` is `alice`: under `for` and under `in`, each of `{{users.alice}}`, `{{key: alice}}` and `{{file: users/alice.yaml}}` opens her, and `log "{{role}}"` logs her role.
  - Inside `using Shop:`, where Shop defines `Order Row` and has the `city` "Oslo", and Alice has the `role` "admin": under `for Alice:`, under `in Alice:` and under `using (Shop, and Alice):`, `click the 1st Order Row` clicks, and `{{city}}` and `{{role}}` give "Oslo" and "admin". Under `using Alice:` the click fails.
  - `using the 2nd Row:` is an error that offers `in` and `for` (part 49).
  - Data that holds a setting for the whole run is refused after `using`, around a test, in a test and in a flow.
  - The same `city`, kept in a JSON, a YAML, an XML and a TypeScript file, is read by the same `{{city}}` under `for` with each of them.
  - In the workbench a `using` block put inside `using Shop:` holds a pill for Shop, and a fixed one for the project's default.
- **Variants on a page** (part 48):
  - With 1 plain Row and 2 Contact Rows, which the own query of `Row` does not cover, `ensure the Rows' count is 3` and `ensure the Contact Rows' count is 2` pass.
  - With `Dropdown` and `Combo Box` as in part 48, on a page with 2 of `select` and 1 `div.combo`, `ensure the Dropdowns' count is 3` and `ensure the Combo Box's count is 1` pass. One that matches both queries is counted once.
  - With `Card` as in part 48, on a page with 2 of `div.product` and 1 `div.order`, `ensure the Cards' count is 3` passes. With neither variant, saving `Card` gives an error.
  - With `Dropdown Template` as in part 48, `log the Country Picker's options` works, and on a page with 1 of `select` and 1 `div.map` `ensure the Dropdown's count is 1` passes.
- **Users in profiles** (part 45), where Shop defines the users Alice (`role` admin) and Bob (`role` guest), and Bank defines Alice (`role` customer), all as kinds of `User`:
  - With Shop in effect, `log every User's role` logs "admin" and then "guest", and `log the User's role` logs "admin", as Alice is defined before Bob. It is the same with the `role` "customer" on `User`.
  - With Shop in effect, `ensure Alice's role is "admin"` passes, also while Bob is the one who acts.
  - With Bank in effect, `ensure Alice's role is "customer"` passes, and `ensure Bob's role is "guest"` fails, since there is no Bob.
  - With the list Shop, Bank, Alice's `role` is customer and Bob's is guest.
  - With the fields of the table in part 45 and the list Shop, Bank, Alice's `login` is alice, `password` has no value, and the `address` has the city "Oslo" and no `email`.
  - With the list Bank, Shop, the `role` is admin, the `password` "abc", and the `address` has the city "Rome" and the `email` "a@x.com".
  - The same for an element type: where Shop defines one by its `css` with `where: 'anywhere'`, and Bank gives only the `css`, the later `css` finds it, still on the whole page.
- **Data types with variants** (part 48), with `User` (`role` "customer"), and its variants Alice (`role` "admin", `login` "alice") and Bob (`login` "bob"):
  - `ensure the Users' count is 2` passes, `log every User's role` logs "admin" and then "customer", and `log Bob's role` logs "customer".
  - With neither Alice nor Bob, `ensure the Users' count is 1` passes, and `log every User's role` logs "customer".
  - With VIP Alice (`role` "vip") as a variant of Alice, `ensure the Users' count is 2` still passes. `log Alice's role` logs "vip", and `log VIP Alice's login` logs "alice".
  - With Alice and VIP Alice under an `Alice Template` as in part 48, `ensure the Users' count is 3` passes, `log Alice's role` logs "admin", and `log VIP Alice's login` logs "alice".
- **How a definition is written** (part 48), in the workbench, with the profile Shop as in the example of part 48 and a profile Bank that inherits from it:
  - Under the line for data types, Bank shows `User`, Alice and Bob in gray. With Carol (`role` "guest") added inside `User`, and Bank in effect, `ensure the Users' count is 3` passes.
  - With Bob removed in Bank, `ensure the Users' count is 2` passes with Bank in effect: Alice and Carol. With Shop in effect Bob is still there.
  - With `User` removed in Bank, `log Alice's role` fails with Bank in effect, as there is no Alice, and logs "admin" with Shop.
  - With Alice's `role` changed in Bank, `log Alice's role` logs the new one with Bank in effect, and "admin" with Shop.
  - With Shop in effect, `click the 2nd Contact Row` finds it by `tr.contact`, and `log the 2nd Contact Row's phone` logs the text of its `td.phone`, and not "td.phone".
  - With `$STEP_PAUSE` given in Bank, `log $WAIT_TIME` logs "20 seconds" and `log $STEP_PAUSE` logs "1 second" with Bank in effect. With `$WAIT_TIME` given in Bank as well, Bank's counts with Bank in effect, and "20 seconds" with Shop.
  - With the `$WAIT_TIME` of Bank taken back, `log $WAIT_TIME` logs "20 seconds" with Bank in effect. The workbench offers no way to remove `$WAIT_TIME` itself.
  - With no `$QUERY` on `Contact Row`, saving gives an error that names it. In Bank, which inherits it from Shop with its `$QUERY`, there is none.
  - With the `$QUERY` of `Contact Row` changed in Bank, that one finds it with Bank in effect, and its other members stay Shop's.
- **A shipped definition that an update changes** (part 48), in a project that gives `Row` its own `$QUERY` and nothing else, with a PlayBlocks update that changes the `label` of `Row`:
  - After the update a Row is found by the project's `$QUERY`, and `log the 1st Row's label` logs the new label.
  - The upgrade check names `Row` and its `label`, and runs the tests that use a Row, also those that name only `Contact Row`, a variant of the project's own.
  - A test with a Row that fails later on names the changed `label` as a possible cause.
  - With `Row` pinned to the old version, the old label is logged.
  - A definition of the project that uses a part of `Row` that the update took away gives an error as it loads, and no step runs.
- **A name that cannot be removed** (parts 44 and 48), with `User`, Alice and Bob as in part 48, `$companyId` "100" on `User` and "200" on Alice:
  - `log Alice's $companyId` logs "200", and `log Bob's $companyId` logs "100".
  - With no value on `User`, saving gives an error that names Bob and `$companyId`, and Alice is fine.
  - In a profile that inherits it, the workbench lets `$companyId` be changed and offers no way to remove it. Alice's `role` can be removed there.
  - The step is stored as `log Alice's $companyId`. The workbench shows the word without the `$`, in a style of its own.
  - An `Order` with a field `WAIT_TIME` "3 days" is taken: `log the Order's WAIT_TIME` logs "3 days", and `log $WAIT_TIME` still logs the setting.
  - An `Order` with `$WAIT_TIME` is refused on saving. So is one with `$companyId`, which `User` has, in the same profile or in another one.
  - `log $companyId` fails with Alice and Bob in effect, and the message asks whose. Under `for Alice:` and under `using Alice:` it logs "200", and under `for Bob:` "100".
  - With Bob removed, `log $companyId` logs "200" with nothing around it.
  - `$VAT` on `User` is taken. With a PlayBlocks that has a `$VAT` of its own, the project gets the error "`$VAT` is already used", and the workbench lists the steps that have it and offers to rename it.
  - With `companyId` on `User` renamed to `$companyId`, the workbench lists the steps that have `companyId` and offers to update them. Until that is accepted, no file has changed.
- **Names of PlayBlocks' own beside those of the project** (part 48):
  - On a page with a `tr.search` that holds a `td.query` with the text "shoes", and `Search Row` as in part 48, `log the Search Row's query` logs "shoes".
  - With a data type `Report` that has `query` "all open orders", `log the Report's query` logs "all open orders".
  - With `$WAIT_TIME` "20 seconds" under `$SETTING`, `log the $SETTING's $WAIT_TIME` and `log $WAIT_TIME` both log "20 seconds".
- **Three contexts, and names without `$`** (part 49), with Shop, which defines `Order Row`, `URL` "https://shop.com" and `WAIT_TIME` "20 seconds", in a browser with two tabs:
  - Under `using Shop:`, `for {{users.alice}}:` and `in the "Orders" Table:`, `click the 1st Order Row` clicks in the Table, and `log "{{role}}"` logs Alice's.
  - With Bank inheriting from Shop and Slow, in that order, where both give a `WAIT_TIME`, `log WAIT_TIME` under `using Bank:` logs Slow's, and Bank's own once it gives one.
  - With Bank inheriting from Shop, and adding Carol (`role` "guest") under `User`: under `using Bank:`, `click the 1st Order Row` clicks and `log Carol's role` logs "guest". Under `using Shop:`, `log Carol's role` is an error.
  - `using {{users.alice}}:` is an error that offers `for`. With the name Shop saved as `which`, `using {{which}}:` does what `using Shop:` does.
  - Where Shop holds a Checkout that defines `Pay Row`, beside its own `Order Row`: under `using Shop.Checkout:`, `click the 1st Pay Row` clicks, and `click the 1st Order Row` is an error, as no such type is in effect.
  - `navigate to URL` goes to "https://shop.com", and `ensure TAB_URL contains "shop.com"` passes after it. `log "{{$_URL}}"` logs "https://shop.com", also with "x" saved as `url`, and `log "{{url}}"` logs "x".
  - `switch to the 2nd TAB` goes to the browser's 2nd tab, and `click the 2nd Tab` clicks one on the page.
  - `log WAIT_TIME` logs "20 seconds". A profile that defines a type `WAIT_TIME`, and one that defines two things with one name, are refused on saving. `set TAB_URL to "x"` is an error.
  - With `companyId!` on `User`, given as "100" there and as "200" on Alice, `log Alice's companyId` logs "200" and `log Bob's companyId` "100". With no value on `User`, saving gives an error that names Bob. The workbench offers no way to remove it, in Shop and in a profile that inherits from Shop.
  - On a page with 2 "Contact" Sections and 1 "Address" Section with a "Go" Button in each: `in (the "Contact" Section, and the "Address" Section), click the "Go" Button` clicks one, and `in every ("Contact" Section, and "Address" Section), click the "Go" Button` clicks all three.
- **Kinds of definitions** (part 51), with Shop, which defines `Alice` with a table `orders` of two rows, and a data folder with `a.yaml` and `b.yaml`, each with a table that has a row "John Smith":
  - `log the "John Smith" Data Row`, with nothing opened, logs the one in `a.yaml`.
  - Under `using Shop:` and `for Alice's orders:`, `ensure the Data Rows' count is 2` passes.
  - A project's element type `PDF` works as any other. A second definition of the name `Alice`, of any kind, is refused on saving.
- **A member and a conversion of one name** (part 53), with an element type `Date` that shows "12/30/2026" and defines a member `text` as "30":
  - `log the Date text` logs "12/30/2026", and `log the Date's text` logs "30".
  - With a 2nd Row that shows "Bo guest" and nothing defined for its text, `log the 2nd Row's text` and `log the 2nd Row text` both log "Bo guest".
- **Browsers and tabs** (part 54), in a browser with two tabs, the 2nd in front, and a page there that draws two Tabs of its own:
  - `ensure the Browser Tabs' count is 2` and `ensure the Tabs' count is 2` pass, each for its own.
  - `log the active Browser Tab's url` logs the address of the 2nd, and `log the Browser Tab's url` that of the 1st. `log TAB_URL` is refused, and the message offers the member.
  - `log "Opened {{$_Page.url}}"` logs the address of the 2nd tab, and with `{{$_Browser_Tab.url}}` that of the 1st.
- **Settings and names with a `!`** (part 54):
  - A profile that gives only `WAIT_TIME` leaves every other setting as it was.
  - With `companyId!` on `User`, a member `companyId` on `Order`, and a value type `companyId`, are each refused on saving.
  - Under `for Alice:`, `log its companyId`, `log Alice's companyId` and `log "{{companyId}}"` log "200". `log role` is refused on saving, and the message offers `its role`.
  - Under `for (Alice, and Bob):`, `log "{{companyId}}"` logs "100", and `log "{{$_Alice.companyId}}"` logs "200".
  - A setting with `!!` given in a test, a flow or a step is refused, and the message names the root and the launch block.
- **A reference inside data** (part 55), with Alice's age 42 as a number in `users.json`:
  - `{ "age": { "__value__": "{{users.alice.age}}" } }` gives the number 42, and with a whole object behind the reference its parts can be read, `{{order.address.city}}`.
  - With `{{$default(users.alice.nickname, $_OMIT)}}` and no nickname, the object has no `nickname` at all: `'{{user.nickname}}' is not resolved` passes. `log $_OMIT` and `log OMIT` are refused.
  - With `{{step: return "42"}}` as the value of `token`, `log "{{user.token}}"` logs `42`. With a click in it, reading another property of the same object clicks nothing.
  - `{ "text": "Hi {{name}}" }`, with no such object around it, stays the text `Hi {{name}}`. So does an object with a second property beside `__value__` stay as it is.
- **A key rule** (part 32), on `nickname`, which is "Al", with a `null` saved to it: "Al" stays with the rule that keeps the old value, the key is gone with the one that removes it, and the step fails with the one that stops. A rule of the project's own, with code, is used in the same way, and an override of a shipped one holds for every key that has it.
- **`it` after an `if`** (part 32), with Alice's middle name "Lee", Bob's `null`, and a saved empty list `none`:
  - `if {{alice.middleName}} has a value, return it, else return "NMN"` gives "Lee", and the same line with Bob gives "NMN".
  - `save {{step: if {{alice.middleName}} has a value, return it, else return "NMN"}} as "middle"` saves "Lee".
  - `if the "Middle" Textbox's label is "Middle", return it` gives "Middle", `if the 1st Data Row in {{users}} exists, return it` the Data Row, and `if 5 is greater than 3, return it` gives 5. None of them gives `true`.
  - `if {{none}} has a value, return "yes", else return "no"` gives "no", the same for an empty map, and "yes" for 0 and for `false`. `if {{none}} is empty` holds for both.
- **A filter after a list of values** (part 32): `save ("", "Shop", or "Slow") that is not empty as "name"` saves "Shop", the same with `and` saves both, and `("", or "") that is not empty` fails, since nothing is left. `("A", or "B") that is displayed` is refused.
- **Data kept in a test** (part 55), with a data file `users.yaml` where Alice's role is "admin":
  - A map in the test file, with no data file for it, is read as any other data, by a reference and after `for`, and no other test sees it.
  - Alice's role changed to "guest" from a step, and saved in the test: this test reads "guest", every other one "admin", and `users.yaml` is as it was.
  - Then "admin" becomes "owner" in the file: that test still reads "guest", and the others "owner". One that was unticked reads "admin", and a new email of Bob's in the file.
- **Keys** (part 52), with `data/stores/shop.yaml` as in part 52:
  - `log "{{key: shop.orders#first.status}}"` and `log "{{file: stores/shop.yaml#eu.orders.first.status}}"` log `paid`, and `log "{{key: shop#city}}"` logs `Oslo`.
  - With `orders` moved out of `eu`, the line with the key still logs `paid`, and the one with the file does not.
  - A second `orders` key under `shop`, on another branch, is refused on saving. An `orders` key in another file with a key of its own is fine.
  - `file:` with a path outside the data folder is refused, and reads once the setting is opened up to the root of the project.
- **Data types found in a value** (part 48), with three rows saved as `orders`, one of them with the `status` "paid", a type `Order` that finds every row in it, and `Paid Order`, a variant that finds the paid ones:
  - `ensure the Orders' count is 3` and `ensure the Paid Orders' count is 1` pass.
- **`the only` and `exactly`** (part 26), on a page with 5 Checkboxes, of which 2, 3 and 4 are checked:
  - `ensure exactly 3 Checkboxes are checked` passes. With 1 checked as well it fails, and with only 2 and 3 checked it fails.
  - `ensure the only 3 Checkboxes are checked` fails: there are 5. With 3 Checkboxes, all checked, it passes, and with one of the 3 not checked it fails.
  - `ensure the only 3 checked Checkboxes are displayed` passes: `the only` counts the filter group.
  - `click the only 3 Checkboxes` fails and clicks nothing, and `click the only 3 checked Checkboxes` clicks 2, 3 and 4.
  - `click 3 Checkboxes` clicks 1, 2 and 3.
  - `click exactly 3 Checkboxes` is refused, and the message offers `click 3 Checkboxes` and `click the only 3 Checkboxes`.
- **`the only` and `exactly` inside a filter and in a context phrase** (part 26), on a page with 3 Rows, of 2, 3 and 5 Cells, each with a "Go" Button:
  - `click every Row with exactly 3 Cells` clicks the 2nd Row.
  - `click every Row with the only 3 Cells` is refused, and the message offers `with exactly 3 Cells`.
  - `in the only 3 Rows, click the "Go" Button` clicks all three. With a 4th Row it fails and clicks nothing.
  - `in exactly 3 Rows, click the "Go" Button` is refused, and the message offers `in the only 3 Rows`.
  - `ensure the 2nd Row has exactly 3 Cells` passes, and `ensure the 2nd Row has the only 3 Cells` is refused.
  - The editor offers `the only` as the first how-many word, and not inside a filter.
- **`any` and a plain number** (part 27), on a page with 5 Checkboxes, of which 2, 3 and 4 are checked, and on a page with none:
  - `click any Checkbox` clicks all 5; with no Checkbox it passes and clicks nothing.
  - `ensure any Checkbox is checked` is refused, and the message offers `at least 1`. So is `ensure any 3 Checkboxes are checked`, and the message offers `at least 3`.
  - `ensure at least 1 Checkbox is checked` passes; with no Checkbox it fails, and with 5 that are not checked it fails.
  - `ensure at least 3 Checkboxes are checked` passes, and `ensure at least 4 Checkboxes are checked` fails.
  - `ensure 3 Checkboxes are checked` and `ensure 3 Checkboxes are displayed` are refused, and the message offers `exactly 3` and `at least 3`.
  - `ensure at least 3 Checkboxes are displayed` passes, and `ensure exactly 3 Checkboxes are displayed` fails.
  - `ensure every Checkbox is checked` fails; with no Checkbox it fails.
  - `if any Checkbox is checked, click the "Go" Button` is refused, and the message offers `at least 1`. `if 3 Checkboxes are checked, …` is refused as well.
  - `if at least 1 Checkbox is checked, click the "Go" Button` clicks "Go". With none checked, and with no Checkbox, it clicks nothing and passes.
  - `click any "Go" Button`, as the step under an `if`, reads: it is an action.
  - In the editor: the how-many words offered for a click have `any` and a plain number and no `exactly`; those offered for an assertion have `exactly`, `at least` and `at most`, and neither `any` nor a plain number. An `if` offers the same as an assertion.
- **`any` further along** (part 27), on a page where Row 1 has 2 Links, Row 2 has none, and the "Color" Dropdown is at "Red":
  - `ensure the 1st Row contains at least 1 Link` passes, and `ensure the 2nd Row contains at least 1 Link` fails.
  - `ensure the 1st Row contains any Link` is refused, and the message offers `at least 1`.
  - `click every Row with at least 1 Link` clicks Row 1 only, and `click every Row with any Link` is refused.
  - `ensure the "Color" Dropdown is ("Red", or "Green")` passes.
  - `ensure the "Color" Dropdown is any of ("Red", and "Green")` is refused, and the message offers the list with `or`. So is `contains any of`.
  - `click any Link in the 2nd Row` passes and clicks nothing.
- **The three pieces** (part 28), on a page with 3 Rows, of which the 1st and the 2nd have a Link:
  - `ensure at least 2 Rows with at least 1 Link are displayed` passes; with `at least 3` in front it fails
  - `click every (Row with at least 1 Link)` clicks the 1st and the 2nd, as `click every Row with at least 1 Link` does
  - `click (every Row) with at least 1 Link` is refused
  - In the editor: the group moved from `click any Checkbox in the "Contact" Section` into an `ensure every … is checked` leaves `any` behind
- **`and` mixed with `or`** (part 25), on a page with three Cells: "A", "B" and "B C":
  - `click every Cell (containing "A", or (containing "B", and containing "C"))` clicks "A" and "B C".
  - `click every Cell ((containing "A", or containing "B"), and containing "C")` clicks "B C" only.
  - `click every Cell containing "A" or containing "B" and containing "C"` is refused, and so is `click every Cell (containing "A", or containing "B", and containing "C")`.
  - `ensure the 1st Cell ((contains "A", or contains "B"), and contains "C")` fails, and `ensure the 1st Cell (contains "A", or (contains "B", and contains "C"))` passes.
  - `ensure the 1st Cell contains "A" or "B" and contains "C"` is refused.
- **A comma signals a list** (part 21), on a page where Row 1 has one Cell "A B C", Row 2 has the Cells "A", "B" and "C", Row 3 has one Cell "z", and Row 4 has a Cell "A" and a Cell with a Link "k":
  - `click every Row with (a Cell containing "A" and containing "B" and containing "C")` clicks Row 1 only, and so does `click every Row with a Cell (containing "A", containing "B", and containing "C")`.
  - `click every Row with (a Cell containing "A" or containing "B" or containing "C")` clicks Rows 1, 2 and 4, and so does `click every Row with a Cell (containing "A", containing "B", or containing "C")`.
  - `click every Row with (a Cell containing "A", and a Link)` clicks Row 4 only.
  - `click every Row with (a Cell containing "A", and containing "B")` is refused, and so is `click every Row with (a Cell containing "A" and a Link)`, a list without its comma.
- **`has` and `with`** (part 16):
  - `click any Row with at least 3 Cells` reads, and `ensure the Row has at least 3 Cells` reads.
  - `click any Row that has at least 3 Cells` and `click any Row has at least 3 Cells` are refused, and the message offers `with`.
- **`is in` and `in`** (part 16), on a page with one Checkbox in the "Contact" Section and one outside it:
  - `click any Checkbox in the "Contact" Section` clicks the first, and `click any Checkbox not in the "Contact" Section` the other.
  - `ensure the 1st Checkbox is in the "Contact" Section` passes.
  - `click any Checkbox that is in the "Contact" Section` and `click any Checkbox that is not in the "Contact" Section` are refused, and the message offers `in` and `not in`.
- **With a context in front** (part 11): `in every 3rd "Contact" Section, click at least 3 Checkboxes`; the same with `any` is parked

| "Contact" Sections | Checkboxes in them | With `every` | With `any` (parked) |
|---|---|---|---|
| 6 | 4 in each | clicks all 4 in the 3rd and all 4 in the 6th | the same |
| 6 | 4 in each, but 1 in the 1st | the same: the 1st is not one of those found | the same |
| 6 | 4 in each, but 2 in the 6th | clicks all 4 in the 3rd, then fails at the 6th and clicks nothing in it | the same |
| 2 | 4 in each | fails at the first phrase, clicks nothing | passes, clicks nothing |

- **Not in it yet:** one phrase with no comma, and checks and conditions (part 7).

**Still to ask:** how a failure on none is overridden for a plural, for `the` and for `any`; whether `(the emails in "{{note}}")'s count` answers 0 where there are none; whether a line that did fewer than it says fails (L284).
