# Review of the core grammar, syntax, lexicon and word categories, 2026-12-13

Asked by Dan, typed, 2026-12-13 03:42: a deep review of the grammar, its words and the category of every word, so that the grammar is strict and can be extended by adding a word to a category that already exists. "Make judgment calls and fix what needs fixing … record every judgment call and every fix … do not build the grammar into the code." Chat `grammar-review-1213`.

**Nothing here is held or locked.** A fix (F) brings the record in step with a decision of yours that was already in it. A call (J) is mine, made by the guiding principles, and waits for your yes. Every call is marked in `src/inventory/words.ts` (`review: 'J3'`), and `npx playblocks grammar.check` lists the marks until they are taken off.

Where things are:

- This report: what is not finished, the fixes and calls, the questions for you.
- `docs/design.md`, the entry "The grammar review of 2026-12-13": each fix and call in one line.
- `docs/research/grammar-changes-log.md`, section 18: the same, in the log.
- `docs/review/word-inventory.md`: every word by category, made from `src/inventory/words.ts`.

## Part 1. Not finished, and why

1. **The older reader was not gone through line by line.** I read its word tables, its state lists, its table of example sentences (165 of them) and the patterns of its main function. That gave about fifty step forms that no grammar decision covers. They are listed, with where the locked rules would put each, and not decided (call J19). Sorting them is phase 1 of the core redesign, which you plan first.
2. **The sandbox was checked through its notes and word tables, not its whole page.** It is at version 13 (the night of 2026-12-12). It holds none of the four locks of the call, so it differs from the record in every place those locks changed. I did not run its checks.
3. **The older batches (15 to 27), batch 32 and the holds of 2026-12-11 were read in summary.** I cross-checked them only where a later lock touches them. The holds of 2026-12-11 before 23:10 were never locked (the 01:45 lock says so); I treated them as held.
4. **Four documents are still out of date** and I left them: `docs/research/lexicon.md` (last changed 2026-12-11), `docs/research/grammar-dictionary.md`, `docs/research/quantifiers-worked-examples.md` and the sandbox README. Phase 0's written spec replaces them.
5. **Only the tests the change touches were run** (the inventory's, the coverage map's, the gaps list's and the agent guide's, with the type check, lint and the boundary check), as you asked for builds. The inventory is a list beside the reader; the reader is not changed. One thing found on the way and fixed: the two inventory operations of the 02:41 build had no test, so the coverage test (`src/cli/coverage.test.ts`) was failing on main. Both now have one.
6. **26 questions are open** (part 4). Fourteen are new from this review; the rest were open already.

## Part 2. The words, in two lists

You asked whether 157 words was too many (the inventory had 156). Most of them are vocabulary, as you guessed. The inventory now says, for each category, which of three layers it is in.

| | Categories | Words | What it is |
| --- | --- | --- | --- |
| Grammar words: structure | 7 | 21 | Each mark or word is a rule of the grammar by itself. Fixed. Adding one changes the grammar. |
| Grammar words: words in a fixed slot | 9 | 53 | The slot is fixed. The word's meaning is a default a project may override. A project may add a word with no new rule. |
| Vocabulary | 7 | 113 | Open sets. A project adds and redefines them like any definition. |

So the grammar is **74 words**, 21 of them fixed outright. The other 113 are vocabulary. (187 in all: 31 more than before, because locked words that were missing are now listed. See F5.)

The test for structure is the one held at 12:56: if a project changed it, would its sentences read differently from everyone else's? A colon passes that test. `every` does not: a project that changes what `every` does on an empty set still reads the sentence the same way.

### Grammar words: structure (21)

| Category | Words |
| --- | --- |
| mark (7) | `,` `:` `.` `;` `->` `then` `that` |
| delimiter (6) | `"…"` `'…'` (and runs of it) `/…/` `{{…}}` `(…)` `[~raw: …~]` / `[~mask: …~]` |
| member (1) | `.name` (and `.1g`) |
| negation (1) | `not` (forms `does not`, `do not`) |
| naming (2) | `as`, `given` |
| reference (2) | `it` / `them` / `they`, `anything` (also unwritten) |
| context (2) | `Root Context`, `Default Context` |

One verb is fixed too: `return` (J4).

### Grammar words: words in a fixed slot (53)

| Category | Words |
| --- | --- |
| how-many (7) | `the` / `a` (the default), `every` / `all of`, `any`, `some`, `no` / `none of`, `exactly` / `the only`, a plain number |
| position (5) | `2nd` / `#2`, `first` / `1st`, `last`, `from last`, `to` (a range) |
| comparison (9) | `equals`, `is`, `contains`, `starts with`, `ends with`, `greater than` / `more than`, `less than` / `fewer than`, `at least`, `at most` |
| relation (14) | `with` / `has`, `in`, `from`, `for`, `of`, `near`, `before`, `after`, `between`, `above`, `below`, `left of`, `right of`, `overlaps` |
| adverb (8) | `loosely`, `precisely`, `literally`, `immediately`, `within N`; open: `numerically`, `about`, the default adverb's name |
| joiner (2) | `and`, `or` |
| condition (3) | `if`, `else`, `until` |
| failure mode (3) | `ensure`, `verify` / `verified`, `try` / `able to` |
| actor (2) | `I`, `User Alice` |

### Vocabulary (113)

| Category | How many | Examples |
| --- | --- | --- |
| action verb | 16 | `click`, `enter`, `press`, `drag`, `navigate to` |
| outcome verb | 14 | `open`, `close`, `set`, `select`, `wait for` |
| data verb | 3 | `save`, `get`, `insert` |
| flow verb | 6 | `run`, `call`, `log`, `return` |
| state | 35 | `visible`, `checked`, `empty`, `invalid`, `truthy` |
| value type | 34 | `number`, `date`, `color`, `label`, `mask` |
| element type | 5 | `Element`, `Active Element`, `Match`, `Data`, `Loading` (the ones the grammar relies on; the catalog is ordinary) |

The full lists are on the inventory page.

## Part 3. The fixes and the calls

### What the review found, in short

- **Contradictions between decisions: 7.** All were an earlier line left standing after a later lock changed it. Fixed with a pointer to the later lock: F1, F2, F3, F11, F14, and two that needed a call (J9, J22).
- **Words the record names that the inventory lacked: 34.** Added: 24 by F5; the actors (J20); the three markers (J21); `within` (J17); and four listed as open (`about`, `resolve`, `unmask`, the default adverb). Two similar-word pairs were missing too (F4).
- **Words listed that are not words: 3** (`not in`, `every 2nd`, and a whole category, "value word"). Removed (F6, F7, F8).
- **Words in the wrong category: 14.** Moved (F7, F8, J2, J3, J5).
- **Duplicates, two words in one position: 4 clear ones** (`append`, `equals … exactly`, a bare `User`, and `about` beside `loosely`). Three are dropped by call (J8, J9, J10); `about` is a question. Three more are for you: `present` / `exists`, `first` / `1st`, `select` / `set … to` (questions 7, 8, 9).
- **Gaps no rule covered: 9.** Four are closed by a rule already locked (J11, J12, J13, J14). Five are questions (4, 11, 12, 13, 16).
- **Exceptions, a rule bent for one case: 5**, all inherited: the attribute's name after its word (question 14), `within N` after the value (J17), `User Alice` with a bare name (question 18), `equals` with no count form (question 2), and the older steps that give `with`, `as` and `for` a second job (question 19).
- **Words the code reads that no grammar decision covers: about 50 forms** (J19).

### Fixes: the record brought in step with a decision already in it

| | What was wrong | What it says now | The decision behind it |
| --- | --- | --- | --- |
| F1 | Four lines still said `for` is "the neutral opener" that "filters nothing". | Each points at the later lock: `for` narrows like `in`. | 03:35 |
| F2 | The 02:26 example read `wait 1 second`. | `wait for 1 second`. The inventory's open question on it is closed. | 03:31 |
| F3 | "`precisely` never converts." | Never converting is `literally`; `precisely` is each value type's own. | 00:40 |
| F4 | The inventory lacked two similar-word pairs. | `invisible` / `hidden` and `with` / `containing` are recorded. | 03:01, 02:12 |
| F5 | The inventory lacked locked words. | Added: the states `invalid` / `valid`, `inert` / `interactive`, `pressed` / `unpressed`, `busy`, `current`, `unselected`, `optional`, and `true`, `false`, `truthy`, `falsy`; the marks `;` and `->`; `given`; the range word `to`; `does not`; the value types `boolean`, `element`, `lowercase`, `uppercase`, `times`; the tagged literals; `run`'s words `using` and `passing the current context`. | 2026-12-05 22:16; 2026-12-03; 13:45 to 14:22; batches 16, 17, 28, 32, 33, 37; 13:03; 02:30 |
| F6 | `not in` was listed as a relation "because the code keeps it". | Gone from the list. It is `not` and `in`, as `without` became `not with`. It still reads, by the general rule. | 14:27, 15:34 |
| F7 | `#2` was filed as a member mark, and `every 2nd` as a word. | `#2` is the form `2nd` takes after a type: one position, two written forms. `every 2nd` is `every` and a position. | batch 30, batch 27 |
| F8 | `raw`, `mask`, `key` had a category of their own, "value word". | They are value types. The category is gone. | 02:39 ("type words, like `number` or `date`") |
| F9 | Some relations listed an opener form and some did not. | Every relation has the same three positions: filter, opener, claim. | 20:12 |
| F10 | The handover said `loose-address` has no decision behind it. | It has: a variant of `address`. | 02:56 |
| F11 | Nothing said the default save name changes an earlier lock. | The 02:05 entry says it changes batch 31's "keys are always explicit". | 02:05 |
| F12 | The dropped list lacked ten spellings. | Added: the states `open` and `closed`, `hover`, `labelled`, `do not` in front of an action, `Main Area`, `as if nested`, `passing the parent's map`, `run … with`, `where the query is`. | 02:27, 03:15, 01:45, 21:19, 02:37, 02:30, 01:01 |
| F13 | The check flagged `Data` / `data` and `Matches` / `matches` as one spelling. | It follows the case rule: a capital makes a different word. | batch 18 |
| F14 | "`or` only in checks and conditions." | Points at the line an hour later that lets `or` join an action's targets. | 20:00 |

### Calls: mine, for you to confirm or undo

Each is one line to undo in `src/inventory/words.ts`.

**J1. Three layers.** Described in part 2. I filed joiners, conditions, failure modes and how-many words as words with a default meaning, since principle 22 covers every keyword ("quantifiers and acting words included", the lexicon's change table, row 7), and `not`, `as`, `it` and the marks as structure. Example: a project may make `every` warn on an empty set; it may not change what `not` or a colon does.

**J2. `then` and `that` are marks.** The inventory had `then` with the conditions and `that` with `as`, each noted as provisional. A condition word opens a branch; `then` ends one. `as` names; `that` names nothing. Both only say where a piece starts or ends, which is a mark's job. Example: `if the "Save" Button is visible then click it`; `the Checkbox that is checked is displayed`.

**J3. Six verbs are outcome verbs, one is a flow verb.** Your line at 00:46: an action verb names the input itself; an outcome verb names the end state, and each type says how. By that line:

- `select "Large" from the "Size" Dropdown`: the option ends selected; a dropdown and a list do it differently. Outcome.
- `attach`, `switch to`, `accept`, `dismiss`: the same reasoning.
- `wait for`: you held at 02:24 that it takes the meaning the thing's type defines. Outcome.
- `take a screenshot` reports, like `log`. Flow verb.

Left as action verbs: `navigate to`, `go back`, `go forward`, `reload the page` (an input to the browser itself). I am less sure of these four.

**J4. `return` is a verb by its position and is marked fixed.** The record calls it "structure". It stands where a verb stands, so that is its category; "structure" is the fact that a project cannot redefine it. The inventory now has a place for that: a fixed mark on one word.

**J5. `overlaps` is a relation.** It relates two things. It was with the comparisons only because it has a verb form, as `contains` does.

**J6. `contains` stays a comparison word, now recorded as the similar word of `with`.** You named the pair at 02:12. `with` is a relation, so the pair spans two categories and the check flags it. I did not move `contains`: the record calls it a comparison word in some locks and a relation in others. Question 1.

**J7. Two kinds of word stand in the count position.** `exactly 3 Rows` is a how-many word (23:15: "not `equals`"). `at least 3 Rows` is the count form of a comparison word (17:13). Both locks stand as you made them. They treat like words differently. Question 2.

**J8. `append` goes.** Batch 30 said "`append` stays". Since 00:46, `enter` adds to what is there, which is what `append` did. Two words in one position.

**J9. `equals … exactly` goes; `about` is open.** Batch 36 had four margins: `exactly`, plain, `about`, `within N`. At 02:14 you said `exactly` is not the word for a strict comparison; at 23:15 it became a how-many word, which stands in front of a type and never after `equals`; at 00:40 `precisely` and `loosely` became each value type's own (for a number, its margin). So `equals exactly 5` is `precisely equals 5`. By the same reasoning `about` is `loosely`; I listed `about` as open and did not drop it, because it is also a count word (`about 3 Rows`). Question 15.

**J10. A bare `User` goes.** `User clicks the "Save" Button` and `I click the "Save" Button` mean the same; so does writing no actor. `User` stays for a named actor (`User Alice clicks …`).

**J11. The mark after `for`, `if`, `until` and `as`.** Open since 20:57. It follows from what you locked:

- `for` is a relation (03:35), so the 20:57 rule covers it. `for every Row, click it.` repeats the sentence; `for every Row:` the rest of the step and the nested steps.
- `until` has both marks (02:26). `if` is the same word without the loop (02:29).
- After a condition the mark is `then`, and `then:` nests. A comma or a bare colon typed there reads the same, and the blocks print `then` (batch 31).
- `as` is not an opener. The name lasts for the step and the steps nested under it (2026-12-11 09:36). In `for every Row as "r":` the colon belongs to `for`.

**J12. Past forms.** You held that every claim takes both tenses (21:21). Batch 20 says forms come from the dictionary. So each claim word with its own verb has a past form: `contained`, `equaled`, `started with`, `ended with`, `had`, `existed`, `overlapped`. Example: `ensure the Row contained "Dan"`.

**J13. A plural with no word.** At 23:38 you held that it is `every` (`click the Buttons` is `click every Button`). `the Rows count` must stay one number. So: it is `every` where the members are acted on or judged. A slot that takes the set as one thing (a type word after it, `save`, `get`, `in the Rows`) takes the set. This is how the sandbox already works.

**J14. `ensure` takes a bare query, as `if` does.** You held `if no "Error" Text` (00:07). Nothing said whether `ensure no "Error" Text` reads. You held that words that judge truth take anything (2026-12-11 16:14, 03:20), and batch 32 says a check's empty claim slot holds `is truthy`. So it does.

**J15. The `given` line.** The lock's example is `given x is the Row with the red Cell`. I wrote the form as `given "x" is <thing>`: the name in double quotes, like every other name that is given (`as "x"`, `set "x" to 5`), and the `is` as `given`'s own word. A bare `x` would be the one bare word that is not in the registry. Question 13.

**J16. `first` and `1st` are two written forms of one position.** The lock (03:13) calls them similar words. By your test a similar pair needs a case where a type would define them apart, and I could not find one. Question 8.

**J17. `within N` is an adverb.** It says how the comparison is made (`equals 5 within 1`). It is the one adverb that stands after the value and takes a number.

**J18. The similar-word pairs, by your test** (one default meaning; apart only where a type defines them so):

| Pair | Verdict | The reason to differ |
| --- | --- | --- |
| `is` / `equals` | pass | on a Status, `is` may read the label and `equals` the stored value (the 10:06 hold's example) |
| `with` / `containing` | pass | a label belongs to a Textbox and is not inside it |
| `visible` / `displayed` | pass | scrolled out of view: displayed, not visible |
| `invisible` / `hidden` | pass | `hidden` is tucked inside something collapsed |
| `collapsed` / `minimized` | pass | a window minimizes; a section collapses |
| `in` / `from` / `for` | pass | a Dropdown's options drawn elsewhere on the page; data |
| `every` / `any` | not similar words | they differ by default, on nothing; they are two different words |
| `present` / `exists` | no reason on record | one reads better on screen, one for data. Question 7 |
| `first` / `1st` | no reason on record | filed as forms (J16). Question 8 |

**J19. The older forms.** About fifty step forms from before the grammar talks are still read. The inventory lists them apart, with where the locked rules would put each. None is decided. The ones that break a rule you have since locked:

| The older form | The rule it breaks |
| --- | --- |
| `forget "token", "orderId"`; `select "Red", "Blue" from …` | a list takes `and`, never a comma (19:01) |
| `track "{{id}}" as an "order"`; `save … as "rows" as one entry` | `as` only names (02:38) |
| `press "Meta+A" for Mac, "Control+A" for Windows` | `for` is a relation (03:35) |
| `accept the next Dialog with "Ava"`; `fail the test with "…"` | the `with` clash that `set … to` was given `to` to avoid (00:53) |
| `hover over the Menuitem horizontally first` | an adverb stands right before its verb (12:56) |
| `wait until the "Upload" step has finished` | two tenses, `is` and `was` (21:21) |
| `ensure the Dialog says "Saved"` | `says` is a second word for `contains` |
| `drag … to` / `onto`; `release the mouse on` / `over` | two words in one position (16:22) |
| `when the page calls "/api", answer with …` | `when` is an opener no rule covers |
| `on the desktop, click …` | `on` is not a relation |

**J20. Actors are a category.** `I` and `User Alice` stand in one slot, between the failure mode and the verb (`verify User Alice clicks …`). The inventory had no place for them.

**J21. `error`, `warning` and `info` are parts.** Locked on 2026-12-05 as markers on a field (`the Email Textbox has an error`). Since `with` takes parts (01:09), they are parts like `label`: `the Textbox with an error`.

**J22. `close` ends in `not visible`, not `hidden`.** At 02:27 you paired `open` / `close` with `visible` / `hidden`. At 03:01 `hidden` became "there, tucked inside something collapsed", and by the opposites rule a named state needs the thing still there. A closed dialog is usually gone. So after `close the Dialog`, `is hidden` would fail and `is not visible` holds.

### Proposals for items already open (not calls)

- **`every` inside a relation** (parked 15:17). `where` was freed at 01:09 "for a later use". Proposed: `where` takes a whole claim with its own subject, read inside the thing: `the Row where every Cell is checked`. Then `that` is a claim about the thing itself, `with` a thing it has, `where` a claim about what is inside it.
- **`times` and `repeat`.** Proposed: `3 times` is one identity in two positions. After a phrase it repeats that phrase (`click the "Add" Button 3 times`). In front, with a comma or a colon, it repeats what follows (`3 times: click the "Add" Button`). `repeat` goes: `until` and the how-many words already loop.
- **A reference that fills in empty inside single quotes.** Proposed, as a general rule and not for one case: a single-quoted value that holds a reference is never read by its shape. Its slot, or a type word after it, says what it is (`'{{x}}.1' number`). It follows from "parse before resolve" (batch 37): a shape can only be read from text that is known before the step runs.
- **A step's running time and pass count.** Proposed: a thing and a part word, with no possessive: `the Step duration`, `the Step pass`. `Step` is a shipped type found by its own query, like `Active Element`.

## Part 4. Questions for you, one at a time

Each has my view, so a yes is enough.

**1. Is `contains` a comparison word or a relation?**
`the Row contains "Dan"` compares text. `the Row contains a Link` relates two things. You paired it with `with` as similar words, and `with` is a relation. It decides which family's rules it follows.
Batch 33 called the whole family "Relations" and left splitting it open; the 12:30 lock names both kinds without saying where `contains` goes.
My view: a relation, beside `with`. Similar words do the same job, so they belong in one category.

**2. Is `at least 3 Rows` a how-many word, like `exactly 3 Rows`?**
At 17:13 `at least` in a count became a form of the comparison word. At 23:15 `exactly` in a count stayed its own how-many word, "not `equals`". (Batch 33's menu lists the five count words together.) The difference shows when a project redefines `at least`: does `the Row with at least 3 Cells` change with it?
My view: yes, it changes, as you held at 17:13. Then `exactly` is the odd one, and that is fine because it has its own form in an action (`the only`).

**3. Are `some`, `any` and the unwritten default one word?**
In a check, `ensure the Row is checked`, `ensure a Row is checked` and `ensure some Rows are checked` all mean at least one. `any` typed in a check already reads as `some`. You left this unsettled at 23:27.
My view: `some` and `any` are one word, `some` where it tests and `any` where it acts. The default stays its own entry, since in an action it means the first found and `any` means each one.

**4. `the Row where every Cell is checked`?**
The proposal above. It uses the freed `where`.

**5. Does `repeat` go?**
`repeat 3 times: click the "Add" Button` would be `3 times: click the "Add" Button`.

**6. `the only` and `exactly` are one word (23:15). One meaning is then written as two checks. Is that right?**
Before, `ensure the only 3 Rows are checked` meant there are three Rows in all and each is checked. `ensure exactly 3 Rows are checked` means three of the Rows are checked. With one word, the first is `ensure exactly 3 Rows exist, and every Row is checked`.
My view: yes. One word, one meaning in a check.

**7. Keep both `present` and `exists`?**
`ensure no "Error" Text is present`; `ensure the "Dan" Record exists`. By your test a similar pair needs a case where a type would define them apart. The reason on record is that one reads better on screen and one for data.
My view: keep both only if you see such a case. Otherwise keep `exists`, which has the plain claim form.

**8. Are `first` and `1st` two spellings of one position?**
`click the first Row`; `click the 1st Row`. If so, a project that redefines one redefines both.
My view: yes, one position with a word form and a number form.

**9. Is `select` still needed beside `set … to`?**
`select "Large" from the "Size" Dropdown`; `set the "Size" Dropdown to "Large"`. You held that `set` chooses for a dropdown.
My view: keep both, with one difference written down: `select` adds an option to what is chosen (it matters in a list that takes several), and `set` makes the choice exactly that. The same line as `enter` and `set`.

**10. `or` between verbs.**
`click or hover over the "Menu" Button`: the first action that works. You held it at 20:00 and wanted a deeper look.
My view: keep it, by the list rule, which has no exception for any kind. It behaves as `try` on the first verb.

**11. A single-quoted value with a reference inside is never read by its shape?**
`'{{x}}.1'` with `x` empty would otherwise turn into the number `.1`.

**12. `the Step duration` and `the Step pass`?**
`until {{count}} is greater than 5 or the Step duration is greater than 30 seconds then wait for 1 second`.

**13. How is the name written on a `given` line?**
`given x is the Row with the red Cell` (the lock's example) or `given "x" is the Row with the red Cell`.
My view: in double quotes.

**14. Where does an attribute's name go?**
Today `the Link attribute "href"`: the one part whose name follows it. Every other identifier stands in front (`the "Save" Button`), which would give `the Link "href" attribute`.
My view: in front. It is also the order the parked possessive has (`the Link's "href" attribute`).

**15. Four small ones on adverbs.**
- `numerically` (`{{a}} numerically equals {{b}}`): keep, or drop since `{{a}} number equals {{b}} number` says it? My view: drop, by your 00:17 reasoning for the text one.
- The default adverb's name, so a reference can choose it. The code says `normal`. My view: `normally`.
- `about` (`equals about 5`, `about 3 Rows`) beside `loosely`. My view: `loosely` for comparisons; `about` goes.
- `within N` stands after the value (`equals 5 within 1`), where every other adverb stands in front. My view: accept it as the one exception, since it takes a number.

**16. What are the level words of `log`?**
You held that the level is an adverb. The words were never written.

**17. Which of `visible` and `displayed` is `invisible` the opposite of?**
It matters only where a type tells them apart: a Row scrolled out of view is displayed and not visible.
My view: of `visible`. `displayed` has no named opposite; `not displayed` says it.

**18. Should a named actor follow the identifier rule?**
Today `User Alice clicks the "Save" Button`: the name after the word, with no quotes. It is the one bare word in a sentence that is not in the registry. The rule everywhere else gives `the "Alice" User clicks the "Save" Button`.
My view: I lean to the rule, but `User Alice` reads better. Yours to weigh.

**19. May a verb use a grammar word as its own slot word?**
`set` got `to` so it would not clash with `with`. Older steps still do it: `accept the next Dialog with "Ava"`, `track it as a "case"`, `press … for Mac`.
My view: no. A verb's slot word is never a relation, `as` or a how-many word. Then these older forms get new words in phase 1.

**20. Is `return` the only verb a project may not redefine?**
`end the test here` and `fail the test with "…"` end the run the same way.
My view: all three are fixed.

**21. Does `falsy` need the value to be set?**
Batch 33 counts an unset value as falsy. Then `ensure {{flag}} is falsy` and `ensure {{flag}} is not truthy` are the same check. By the opposites rule (14:27) a named opposite means the thing is there, in the other state.
My view: `falsy` follows the rule: set, and not truthy. An unset value is `not truthy`.

**Still parked or waiting, nothing new:**

- 22. The possessive (`the Link's "href" attribute`), parked at 01:26.
- 23. The time window after `in` (`was visible in the last 5 seconds`): `last` stands in front of a value there, which no rule covers.
- 24. `in any Table, click Row #2`: skip the Tables with no second Row? Parked on 2026-12-11.
- 25. A query in front of `Data`: always say `query`? After the next build.
- 26. The ZIP code list. A licence choice, not grammar.

## How it was checked

- Read in full: `AGENTS.md`; the handover; the entries of `docs/design.md` from "The word inventory" down to "`is`, defined"; batches 28 to 31 and 33 to 36, and the index of batch 32; all of `docs/research/grammar-changes-log.md`; `docs/research/word-identities-2026-12-12.md`; the inventory and its review; the elegance audit.
- Read for their words: `src/lexicon/words.ts` and `quantity.ts`, the verb table, the example table and the state lists of `src/steps/grammar.ts`, `src/describe/states.ts` and `parse.ts`, the sandbox README.
- Every word of the inventory was held against the decision it names, and every similar-word pair against your test.
- After the changes: `npm run inventory`; the type check, lint and boundary check; the inventory's tests, the coverage test, the gaps test and the agent guide test pass. `grammar.check` reports nothing malformed, no spelling shared by two words, no dropped word still listed as live, and one similar-word pair across two categories (J6).

Sources: `docs/design.md`, `docs/research/grammar-changes-log.md`, `docs/review/handover-2026-12-13-grammar.md`, `docs/review/inventory-review-2026-12-13.md`, `docs/review/audit-2026-12-12-elegance.md`, `docs/research/word-identities-2026-12-12.md`, `src/inventory/words.ts`, `src/steps/grammar.ts`, `src/lexicon/words.ts`, `src/lexicon/quantity.ts`, `src/describe/states.ts`, `sandbox/grammar/README.md`.
