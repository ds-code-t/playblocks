# Ambiguities still open in the step grammar (sandbox), 2026-12-09

**Locked 2026-12-09 16:45 as batch 31** (`docs/design.md`; G180): every [held] line here.

Written by `review-1209` at Dan's request (13:23: "do a deep look into any other ambiguity left, and let's come up with a list to close"). This page covers the sandbox and the grammar only. How the application does it today is checked afterwards (Dan, voice, ~11:40).

Each item gives a short example of where two readings are possible, and Claude's recommendation. **None of these is held.** Go through them one at a time. The order runs from the most likely to bite in real steps to the least.

Holds from the 11:05 to 13:20 voice talk are in `sandbox-v9-plan.md`, section 7.

## A. Where a phrase or a condition ends

1. **An inline `if` and the commas after it.** In `if the Dialog is visible, click "OK" Button, click "Next" Button`, it is unclear whether `click "Next"` is inside the `if` or runs after it. Line joining (R3, held) makes this matter more: a line ending in a comma pulls the next line into the `if`.
   *Recommendation:* a leading `if` covers the rest of the sentence up to `else`, the same as every leading context (batch 28). To run something after it, start a new line that does not join. The blocks print it that way.
   **[held, Dan 13:49] Closed:** `then` ends the condition, and the body runs to the end of the sentence. Every line ends with an implicit period; a period inside a line starts a new sentence there, which resets both the condition and the subject (`it`). Anything that should run regardless goes in a new sentence. To reach back from inside nesting, use a name (`for every Row as "order":` … `click the Link in {{order}}`; a template takes its slot's kind: the element in a thing slot, its default value in a value slot, `{{order}} content` / `value` for a part) or the Main Area for the base context; no relative jumps ("up one level" breaks when blocks are dragged). Capitals stay for element types only (all-caps types and capitalised sentence starts were weighed and dropped). Open for later: `then` may also be used as a separator in other contexts (Dan).
   *Talked through with Dan, 13:25 to 13:39 (brainstorming, before the hold):*
   - `then` ends the condition, so a long condition needs no parentheses: `if the Dialog is visible and the Button is enabled then click "OK" Button`. As a joiner, `then` is only sugar today and could be freed for this one job.
   - The body runs to the end of the sentence. A period ends the sentence and closes the `if`. Anything that should run whatever happened goes in a new sentence (a sibling step). No closing word is needed (`either way`, `anyway` and `always` were weighed). Longer cases use nested steps; a little more length now and then is acceptable.
   - Two kinds of context were named: the condition (inside the `if` or not) and the subject (what `it` points to). Whether a period closes only the condition or the subject too is still open.
   - **Sandbox ideas (Dan, 13:39: add them):** collapsing a block shows its nested steps as one line of text, inline, instead of hiding them, so the whole sentence reads in one place. A block's collapsed state is saved with the step, so it opens the way it was left. A button restores every block's collapsed or expanded state to how it was when the step was last saved (Dan, 13:40). Later, not for the current sandbox: on save, the editor asks whether to keep the collapsed or expanded layout, or just save the steps.
2. **A comma list after `some` / `all` in a check, then an action.** In `ensure some Row is red, click it`, `it` could mean the red Rows, every Row, or one Row. Batch 29's member-by-member rule was worked out for `every` with actions.
   **[held, Dan 13:51]** as recommended: `some` and `all` are filters like everything else, so `it` is what is left after the claim (`ensure the 2nd Row is red, click it` clicks that Row; `ensure` stops first if it is not red).
   *Recommendation:* after a check, `it` / `them` means what passed: the red Rows. `all` hands on all of them, `some` the ones that passed, and `no` nothing. Each member is handled in turn, as batch 29 says.
3. **`and` after a claim: a list item or a new clause?** In `ensure the Row contains a Link and the Button is visible`, it is unclear whether `the Button` is a second thing the Row contains, or the start of a new check.
   **[held, Dan 13:52]** as recommended: a new check after a claim takes a comma (`ensure the Row contains a Link, and the Button is visible`); for one Row holding both, the list (`contains a Link and a Button`); for the Button in that Row, `it` (`…, and the Button in it is visible`, `it` = the Row, by the ordinary rule).
   *Recommendation:* a claim word (`is`, `contains`) after the `and` makes it a new clause. Otherwise it is a list item. The blocks print a new clause after a comma (`…a Link, and the Button is visible`) so the text never relies on looking ahead.
4. **`and` / `or` between filters, mixed.** In `the Row containing "A" and starting with "B" or ending with "C"`, it is unclear which two go together. "Last joining word decides" was locked for value lists, not for filters.
   *Recommendation:* one joining word per level. A mix gets the minimal parentheses (held today): `the Row containing "A" and (starting with "B" or ending with "C")`.
5. **`or` between filters in an action.** Batch 29 allows `or` lists only in checks and conditions. That leaves open whether `click the Row containing "A" or containing "B"` is allowed.
   *Recommendation:* allowed. It is still one query (any Row that matches either), and the action takes one, as with `the`. Only a list of targets after an action (`click A or B`) stays refused.

## B. What a word attaches to

6. **Names before a type: a list of names.** `"Save" "Cancel" Button` (a Button named either one) clashes with the precedence rule, which binds only `"Cancel" Button`. That leaves `"Save"` as a stray value, which makes an illegal mixed list.
   *Recommendation:* values side by side directly before a type are that type's list of names (`"Save" or "Cancel" Button`, printed with `or` / `and` before the last). The type ends the unit.
7. **The order of words in front of a type.** `the 2nd 3 checked "A" Cells` and `"A" checked Cell` raise the question of which orders are allowed.
   *Recommendation:* one fixed order, which the blocks always print: position or quantifier, then count, then states, then name, then type (`the 2nd checked "Save" Button`). Typed text in another order is normalised (batch 26), never refused.
8. **`not` over a list.** `the Row not containing "A" and "B"` could mean it lacks both, or it lacks at least one. English is ambiguous here too.
   *Recommendation:* `not` over an `and` list is refused with a hint. Write `not containing "A" or "B"` (none of them), or two filters (`not containing "A" and not containing "B"`).
9. **A verb's slot word against a filter word.** In `enter "x" in the Textbox in the Dialog`, the first `in` belongs to the verb and the second is scope. In `save the Cell in the Row as "x"`, `in` is scope.
   *Recommendation:* the verb's own slot word is the first one after its first slot. Any later one belongs to the query. The blocks already make this exact, so this is only the typed-text rule.
10. **Plural with `the` in a check.** It is unclear whether `ensure the Rows are red` means all of them, some, or one (held today: `the` means one).
    *Recommendation:* a plural with `the` means all of them (as in English), the same as `all`. A singular `the` means one, the first match.

## C. What counts as a condition

11. **A duration or a count as a condition (R6 as changed).** In `wait until the Dialog is visible or 3 minutes`, `3 minutes` is now a condition. It needs a meaning: 3 minutes have passed since the step began. `5 times` means 5 passes have run.
    *Recommendation:* hold exactly that, as part of the value types `duration` and `times`. A duration or times inside a value list stays a value (`equals 5 times`, not a condition). The step reports which item ended it.
12. **`ensure` / `verify` inside a condition.** In `if ensure the Row is red, …`, a failing `ensure` throws, and only `try` turns an error into false (held today), so the `if` never gets false. The app's 2026-12-03 rule (a phrase as a condition never throws) says the opposite.
    *Recommendation:* inside a condition, a claim is the question itself (`if the Row is red`), so `ensure` / `verify` add nothing there. Refuse them inside `if` and offer the plain claim. An action inside `if` throws, as held. The app's rule is changed later to match.
13. **A check with nothing to claim.** Batch 29 dropped `exists`. Under "everything is a filter" (held today), `ensure the Row containing a red Cell` has no claim of its own.
    *Recommendation:* it passes when the set is not empty. That is the filter view, with no word printed. Confirm that this is the same as batch 29's "only the quantifier's empty-set rule".
14. **A trailing `if` on an action.** `click the "OK" Button if it is visible` is locked in the app (2026-12-03, "if on an action") but is not in the sandbox grammar.
    *Recommendation:* drop it. A leading `if` says the same, and one form is simpler. The blocks can still print it at the front.

## D. Words that overlap

15. **`below` / `under`, `near` / `next to`** (raised 13:15).
    *Recommendation:* drop `under` and `next to`. With the held `immediately` modifier, `immediately below` covers "right under", and `near` with its definition covers "next to". That leaves one word for each idea.
16. **`with` against `containing` against `of`.** They are the same by default (inside), differing only where a type defines `with`. A reader cannot tell from the text which applies.
    *Recommendation:* keep all three (held: `with` / `of` are the belonging link, and `containing` always means inside). The Workbench shows the type's own definition on hover, so nothing changes in the grammar.
17. **A word that is two kinds.** `empty` is a state, and could also be a project value type. `label` is a value type and `Label` an element. `selected` is a state and `Selection` a type.
    *Recommendation:* the conflict check on save (batch 20) refuses a word defined as two kinds in one profile. Case already separates elements from value types.
18. **Counts in actions.** `click 3 Buttons` could mean exactly three, the first three, or fail unless there are exactly three.
    *Recommendation:* a count in an action's slot means "exactly this many found, then act on each". It fails otherwise, like `every` on none. For "the first three", write `the 1st to 3rd Buttons`.

## E. Templates and pills

19. **The step text block** (raised in the R9 talk, not held). This is a whole step written as text with templates in it, read only after filling.
    *Recommendation:* keep it as the exception: amber, with a quiet hint, and the run log showing it before and after filling.
20. **A pill's truth value for each kind.** Held: `any` is always true, `every` on none throws, and `try` turns an error into false. Still open: an action and a loop.
    *Recommendation:* true when it ran without error, and a `no` action is true. A loop is true when it ran without error (zero passes with `for any` is still true). A query is true when it is not empty. A value follows the held truthiness rule.

## Raised in the talk, 13:52 to 14:05

- **[held, Dan 14:05] `type` is not a verb:** it clashes with element type. `enter` covers both cases: `enter "x" in the Textbox`, and a bare `enter "x"` goes into the Active Element. `append` stays. This changes the sandbox's `enter` / `type` / `append` dropdown and the lexicon's verb examples.
- **[talked through, not held] Joined conditions as a chain of clauses:** each condition is a full clause with its own subject and claim, chained left to right, and `then` closes the chain: `if the Button is visible, the Link is disabled or the Box is checked then click "OK" Button`. In the blocks, the `if` has one condition slot; clause pills go side by side in it, each new one printing a comma, the last getting `and` / `or` from a dropdown. Filters on one thing stay inside one phrase, without commas (`the red disabled Cell`). Several claims about one subject form one comma list (`ensure the Button is visible, contains "A" and is disabled`).
- **[talked through, not held] `ensure in the Table` with nothing judged** is refused; the blocks offer the context in front instead (`in the Table, ensure the Row contains a Link, and the Button in it is visible`).
- **[open, Dan questioning it] One list syntax instead of two?** Batch 29 held space-separated value lists (`"B" "C" or "D"`) because a comma ended a phrase. What follows a comma tells them apart anyway (a lone value or thing = a list item; a verb or a claim = a new phrase), so commas could serve both (`click "A", "B" and "C"` against `click "A", enter "B"`). The cost: typed text is read by the kind of the next piece, not by punctuation alone.

## Held 14:22 (Dan: "let's hold on to it"): control blocks and stored form

- **The stored text is always nested:** `if <condition>:` with the steps nested under it, and the colon passes the subject down. `then` is not a keyword in the stored text. It is only how the blocks print a collapsed block as one line (`if A is visible then click B, else …`), with hover showing the details. A typed one-line `if … then …` is accepted and converted to the nested form. *This narrows item 1 (held 13:49) and R8's inline form: both now describe the collapsed view, not a second stored form.*
- **One control block with a dropdown:** `if`, `verify`, `try`, chaining `else if`, `else verify`, `else try` or a plain `else`, mixed freely in one chain. **`ensure` has no else:** it passes, or the test fails.
- **Cleanup is its own block, `always on`,** standalone, with variants `on pass`, `on fail`, `on hard fail` and `on soft fail`. Steps run in order. It is judged where it sits, from what has happened so far: it runs there even when a failure has skipped the steps before it. `on fail` covers hard and soft failures. `on pass` means nothing has failed so far; to run after a full pass, put it last.
- **Starter-only words:** `if`, `for every` / `for any` and `repeat` (times, until, while) can only start a sentence. Other step syntax can follow them, and anything else chains by nesting. *Settled 14:24 (Dan): `click the Button 3 times` stays: `3 times` is a modifier inside the phrase, applying to the action beside it, not the `repeat` word (like `the Cell in the Row` inside one phrase). The app's trailing `if` (item 14) goes.*
- **Not held:** `and` as one job ("joins two of the same kind"; between filters it seems to climb back), as Claude described it. Lists: commas against spaces and single quotes is still open; how a long list displays (a small pill that expands into a frame of blocks on click, which Blockly supports) is separate from the grammar.

## Not ambiguities, still open from the list

R11 (shapes and the coupling word holding its object), single quotes only inside lists, `not` as a switch, and the provisional P1 to P10.
