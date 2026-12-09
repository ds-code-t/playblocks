# The grammar reviewed after batch 30 (2026-12-09 14:30)

Written by `review-1209` at Dan's request (14:23): with batch 30 locked (control words start a sentence, their body is nested, the stored text is always nested), go through everything again. Say what that settles, what it now clashes with, and give a recommendation or judgment call for each point. Scope: the sandbox and the grammar. None of this is held; go through it one at a time.

## 1. Closed by batch 30 (no decision needed, confirm only)

- **Ambiguity 1** (inline `if` and commas): the stored form is nested, so the body is always clear. The one-line form is only a view.
- **Ambiguity 12** (`ensure` inside an `if`): control words only start a sentence, so `if ensure …` cannot be built. A plain claim goes in the condition.
- **Ambiguity 14** (trailing `if` on an action): gone; `if` only starts a sentence.
- **R8's inline form:** a collapsed view only.

## 2. Clashes with earlier locks: recommendation for each

1. **Batch 29's comma list after a quantifier with actions** (`every Row is disabled, is red, click them`, run member by member). Under batch 30, per-member work is a `for every` with a nested body, and a check is a sentence of its own.
   *Recommendation:* a check's comma list holds only claims about its subject (`ensure the Button is visible, contains "A" and is disabled`). Per-member work is written `for every Row:` with the check and the action nested. A check line may still be joined to an action by a trailing comma (R3), and that action acts on what passed (ambiguity 2), once. This keeps batch 29's guiding principle (the writer decides the order): "check each, then act on each" is a `for every`, and "check all, then act" is two lines.
   **[held, Dan 14:37] Not a clash; the one-line form stays.** `ensure every Row is disabled, click them` reads in order: the check, then the action. `them` simply searches leftwards (batch 26) and finds every Row, so it has nothing to do with looping or scope. A check line never makes what follows on it conditional: after `verify` the action always runs, and after `ensure` it runs only because a failure has already stopped the test. A step that should depend on the result is nested (`if`, or a `verify` body). The only source of confusion was `then` after a check, which reads as "later", not "because it passed"; the comma is used there. **Confirmed (Dan, 14:39):** a quantifier inside a phrase is just a set: `ensure every Row is disabled` checks the set, and `, click them` then clicks them all. Only a sentence that starts with `for every Row` runs what follows once per Row (`for every Row:` › `ensure it is disabled, click it`). This replaces batch 29's member-by-member comma list (09:55); its guiding principle stands (English reading order, the writer chooses the order).
2. **Batch 28's leading context `in the Table, click …`.** `in`, `near`, `before`, `after` and `between` as a leading context govern the rest of the sentence, just like the control words.
   *Recommendation:* treat a leading context as a control word too: it starts a sentence, with the body nested (`in the "Orders" Table:` with steps under it), and the one-line `in the Table, click …` is the collapsed view. Inside a phrase, `the Cell in the Row` stays plain scope, as with `3 times` (14:24).
   **[held, Dan 14:50] Changes the recommendation and batch 30's starter-only rule: only a colon nests.** A context like `in the Table,` sets the scope for the rest of the line, and several chain (`in the Table, in the Row, click the Cell`). `if` need not start the sentence: `in the Table, if the Cell is red:` with steps nested under it, the Cell looked for inside the Table. *Still to ask:* whether `for every` and `repeat` likewise may come after a context (`in the Table, for every Row:`).
   **[held, Dan 14:55 to 14:57] Changes batch 30's "stored text is always nested": `if` can be inline anywhere in a sentence.** `if` opens the condition, `then` ends it, and the body runs until `else` / `else if` or a period, which is a hard cut: `if A is visible then click B, click C. click D` (B and C inside; D always runs). In the blocks the if holds its condition and body on one row, the else on the same row, with a period piece closing it. **A colon nests under whatever is still open at the end of the line:** `if A equals B then in the Row:` with steps nested under it. The Row is handed down, and the nested steps run only when A equals B. Style hint only: very long lines mixing both are hard to read.
   **[held, Dan 15:00 to 15:04] The colon hands down a state as well as the context.** Every step carries a state, true by default, and the colon passes it to the nested steps, which run only when it is true, with or without an `if` (`in the Row, if the Table exists then click Row A:` hands down Row A and the condition). **`then` is printed by the blocks, never needed in typed text:** right after a condition (`if`, `verify`, `try`) the blocks print it, and typing it is optional. A colon right after `if`, `verify` or `try` makes the nested steps its true branch (`verify the Cell is red:`, printed `verify the Cell is red then:`), and an `else:` after them runs when it was false. *This gives `verify` a body again, but only through a colon (partly reverses 14:46).* Still open: what turns a plain step's state false (a failed `verify`, an error caught by `try`, `click any` finding none?).
   **[held, Dan 15:05 to 15:08] Replaces the 15:04 `verify … then:` body:** `verify` and `ensure` stay plain checks with no body. The if block's dropdown gains **`if verified`** (`if verified the Cell is red then:`): it checks like `if`, runs the nested steps when it passes, and on a failure also records it, like `verify`. **`try` becomes `if able to`** (`if able to click the "Save" Button then:`): the nested steps run if it worked, and `else:` runs on an error. `then` is also saved in the stored text, not only shown (Dan, 15:05). A built-in `passed` state reading the previous step's result (`verify …, if passed then …`) was weighed and not taken.
   **[held, Dan 15:09] `verify` and `try` also stay as plain inline phrases with no body:** `verify the Cell is red` records a failure and goes on; `try click the "Save" Button` attempts it, swallows an error and goes on. For a result that steers what follows, use `if verified` or `if able to`. So every conditional is an `if`.
   **[held, Dan 15:10 to 15:13] Quantifiers and starter words:** `some`, `all` and `no` are the only quantifiers inside any phrase, whether filter, check or action (`click all Links`, `click some Link`). `every` and `any` only ever open a context, `for every Row` / `for any Row` (*changes batch 29, where actions used `every` and `any`*). No starter-only words are left: `for every`, `repeat`, `repeat until` / `while` and `if` can sit anywhere in a line and hand what they set forward to what follows (`in the Table, for every Row, click the Link`). *Replaces batch 30's "control words start a sentence".* **[held, Dan 15:16, corrects 15:15]** A step's passed-down state turns false only when an `if` resolves to false: plain `if`, `if verified` or `if able to`. A plain inline `verify` or `try` passes no state at all. A false state is acted on only through `else`: the steps nested under a colon run on true, and `else` takes the false branch.
   *Talked through 14:59, not held:* an `else` on its own line makes sense only after a step that hands a condition down through a colon (`in the Table, if the Cell is red:` › nested steps, then a sibling `else:`); after a step with no open condition, an `else` line is a save-time error.
3. **The 2026-12-03 joiners.** Batch 30 makes `then` a view word. That leaves the comma, the semicolon and `->`.
   *Recommendation:* in stored text, the comma and the semicolon both join phrases in one sentence (they differ only in settings such as pause and focus), and `->` is one gesture. A typed `then` between actions reads as a comma, and a typed `then` after a condition is converted to nesting.
   **[held, Dan 15:17 to 15:20]** Joiners are the comma, the semicolon (the two differ only in settings) and `->` (one gesture). `then` only closes an `if` condition, and the blocks print it there. A typed top-level `then` outside an `if` is read as a comma and disappears from the blocks. A `then` inside a step or flow wrapped as a pill (for example, dropped into a condition) stays, because it belongs to that inner `if`.
   *Clashes 6 and 8 are settled by 15:08 to 15:09:* `try` is an inline phrase, `if able to` covers "did it work", and an action as a condition goes through `if able to`.
4. **`wait until` / `wait for`:** these have no body, unlike `repeat until`.
   *Recommendation:* they stay steps (actions that block), not control words. `repeat until X:` is the control word with a body. No change.
   **[held, Dan 14:46] Changes batch 30: `ensure` and `verify` are ordinary phrases,** like any action: no body, no `else`, no nesting, and they need not start a sentence (`click the Button, verify the Dialog is visible, click "OK"`). The control block keeps `if` and `try` (`else if`, `else try`, `else`). An `on pass` label or form for `verify` was weighed and set aside, to revisit later perhaps. So clash 5 below is dropped.
   **[held, Dan 15:21] Changes the recommendation: `wait` is not special.** Like any step, it can have steps nested under a colon; they run after the pause, as its siblings would. It does not loop. The colon hands its subject down: `wait for the Popup:` › `click "OK" in it`, where `it` is the Popup. This also reverses batch 28's "`wait` has no body".
5. **(Dropped 14:46) The `verify` block with a body.** Batch 30 lets `verify` chain with `else`. That means `verify X:` with a body runs the body only when X passes, and records a soft failure when it does not.
   *Recommendation:* yes. A `verify` with no body is the plain soft check, as before. `else` under `verify` runs on the soft failure.
6. **What `try` attempts.** "No error is true" needs a thing to attempt.
   *Recommendation:* `try:` with the attempt nested under it, and `else:` runs on an error, as in code. `else try:` chains a second attempt. A one-step attempt can collapse to `try click the "Save" Button, else …` in the view.
7. **`always on` inside a nested body.**
   *Recommendation:* after a hard failure, every remaining step is skipped except `always on` blocks, at any depth, in the order they are written. A block inside a branch that never ran is not reached. `on fail` judges the whole test so far, not only its own branch.
   **[held, Dan 15:22 to 15:26]** After a failure (including an explicit `fail test` or `fail flow` step), the test walks the remaining steps without acting, and runs only the `always on` blocks it passes. It climbs out through the parents to the root, and referenced flows behave the same. A block in a branch that was never entered (the side of an `if` not taken) is not reached. Inside an `always on` block, steps run normally again, so an `if` there can branch on what happened, with all the test's data, saved values, maps and references still available.
8. **Pills: actions as conditions** (held: any complete step can be a pill). With `try` covering "did it work", `if (click the Button):` says the same thing a second way.
   *Judgment call:* keep pills for things that give a value (a check, a query, a flow or step reference that returns something). Asking whether an action worked is `try`. One way per meaning, by Dan's own principle (a word needs only its category).

## 3. Still open from the ambiguity list, after batch 30

| # | Point | Recommendation now |
| --- | --- | --- |
| 4 | Mixed `and` / `or` between filters | One joining word per level; the blocks add minimal parentheses only where they are mixed (already held as the parentheses rule). |
| 5 | `or` between filters in an action query | Allowed: it is one query, and the action takes one. |
| 6 | Several names before a type | The values directly before a type are its list of names: `"Save" or "Cancel" Button`. |
| 7 | Order of words before a type | One printed order: position or quantifier, count, states, name, type; typed text normalised. |
| 8 | `not` over an `and` list | Refused with a hint; write `not containing "A" or "B"`. |
| 9 | Verb slot word against scope (`enter "x" in the Textbox in the Dialog`) | The first slot word after the verb's first slot belongs to the verb. |
| 10 | Plural with `the` in a check | `the Rows` means all of them, the same as `all`. |
| 11 | A duration or `times` as a condition | Time passed since the step began, or passes run; inside a value list it stays a value. |
| 13 | A check with nothing to claim | Passes when the set is not empty (the filter view). |
| 15 | `under`, `next to` | Drop both: `immediately below` and `near` cover them. |
| 16 | `with` / `containing` / `of` | Keep all three; hover shows the type's own definition. |
| 17 | A word defined as two kinds | Refused by the save check. |
| 18 | A count in an action (`click 3 Buttons`) | Exactly three found, then act on each; otherwise it fails. |
| 19 | The step text block | Keep as a flagged exception (amber, quiet hint, the log shows the text before and after filling). |
| 20 | Truth of a pill | Follows point 2.8: a check or query is true when something is left; a value follows the truthiness rule; actions go through `try`. |

## 4. Lists: commas or spaces (still open)

With conditions now a comma chain of clauses (`if A is visible, B is checked or C is red:`), commas in value lists would sit right beside clause commas: `if A equals "B", "C" or "D":` against `if A equals "B", C is red:`.

*Recommendation:* keep batch 29: lists inside a phrase are space-separated, with single quotes around an item that holds a space. Commas are only between clauses and phrases. Punctuation alone then tells the two apart, which matters most in conditions. The blocks make no difference either way.

## 5. Other things found in this pass

- **`as` names on the control line:** `for every Row as "order":` works. *Recommendation:* the same `as` on `if` and the context word (`in the "Orders" Table as "t":`), so any level can be named for a later reach-back.
- **The colon and `it`:** with every body now nested, `it` reaching a parent "only through a colon and a subject" (batch 26) is the normal case. *Recommendation:* no change.
- **`ensure` with nothing after it** (it has no body or else): a check sentence can still end with a comma that joins an action (R3). *Recommendation:* allowed; the action runs on what passed.
- **`and` between clauses without a comma** (`if the Row contains a Link and the Button is visible:`): *Recommendation:* typed, it is read by what follows (a thing followed by a claim starts a clause); the blocks always print the comma (ambiguity 3, held).

## 6. What today's holds close or change (checked 15:30, to confirm with Dan)

**Closed by later holds (confirm only):**
- **Ambiguity 4** (mixed `and` / `or`): **[closed, held, Dan 15:32]** answered by the minimal-parentheses rule. In the blocks: click any item and choose "make a group". It becomes a small group holding that item, with its own and/or, to add siblings inside. There is no separate toolbox block. It works for filters and values alike (`containing "A", "B" and ("C" or "D")`), and parentheses print only where the text needs them. Plain lists stay as batch 29 has them.
- **Ambiguity 11** (a duration as a condition): **[closed, held, Dan 15:35]** In a list of conditions, `3 minutes` means three minutes have passed since the step began. Passes are counted with a new word, `tries` (`repeat until the Dialog is visible or 5 tries`), so `times` always means "do it that many times" (`click the Button 5 times`). A count on `try` (`try 5 times`) was weighed and dropped: `repeat 5 times` with a `try` inside says it.
- **Ambiguity 13** (a check with nothing to claim): **[closed, held, Dan 15:37]** My example was wrong. In a check, the subject's own last filter pops out as the claim (batches 24 and 29), so `ensure the Row containing a red Cell` reads `ensure the Row contains a red Cell`. The `red` stays inside, with the Cell. Only a bare thing (`ensure the Row`) has nothing to claim, and it is false when nothing is found: everything is a filter.
- **Ambiguity 15** (`under`, `next to`): **[closed, held, Dan 15:38]** Both are dropped. The position words are `above`, `below`, `left of`, `right of`, `near` and `between` (plain `between`, batch 27), with the `immediately` modifier. `before` and `after` (page order, batch 27) and `in` (containment) stay alongside them.
- **Ambiguity 16** (`with` / `containing` / `of`): already as held (batch 29 and 13:20); nothing to change.
- **Ambiguity 17** (one word as two kinds): batch 20's conflict check on save already refuses it.
- **Ambiguity 20** (truth of a pill): **[closed, held, Dan 15:40 to 15:54]**
  - **Every flow or action returns something:** what it declares (a flow can say what it returns, in a step or its definition), or `true` when it runs without an error. There is never a "nothing".
  - **A plain `if` with an action or flow** runs it and judges the returned value by truthiness. An error there is not caught, so it ends the test.
  - **`if able to`** only asks whether there was an error: no error is true, and an error is caught as an error object, which always counts as false (the `else` can read it). It is always chosen on purpose, never switched to automatically.
  - **`verify:` and `try:` with the colon straight after** wrap the nested steps. Under `verify:`, any failure inside is recorded as soft and the test goes on; under `try:`, any error inside is suppressed. Neither decides whether the steps run; that is still the `if` forms. Inline, `verify` and `try` cover the rest of their line, up to a period. `try click the Button:` is an inline try on that click, and the colon hands the Button down as usual; a `try` with nothing after it covers its nested steps.
  - **Naming with `as`** (keys to revisit later): `try as "login":`. The colon hands down whatever the line ends with, here the try's own result, so inside, `it` / `{{login}}` is `true` or the error object; later, `if {{login}} is false then:`. Single quotes and `get` were weighed for naming and not taken. Dan found `as "login" try` a little clumsy but acceptable; the order is not settled.
- **Section 5:** the colon and `it` (15:00 hold), `ensure` followed by an action (14:37), and `and` between clauses (item 3, 13:52) are covered. Only `as` names on an `if` or context line remains.
- **Provisional P2, P3, P4, P9** (joining phrases, a missing object, `ensure` / `verify`, control words) are replaced by today's holds; P6 (verb shape) in part, through the empty-slot defaults.

**Changed by later holds, still open:**
- **Ambiguity 5** (`or` between filters in an action): **[closed, held, Dan 16:09]** Allowed. `click the Row containing "A" or containing "B"` is one query that finds either kind; `the` takes the first match, as with any single thing.
- **Ambiguity 10** (plural with `the`): **[closed, held, Dan 16:00]** A plural in a check means all of them. The blocks print the default: a plural dropped into a check shows `all` in front (`ensure all the Rows are red`), as a dropdown that switches to `some` or `no`.
- **Ambiguity 18** (a count in an action): a count is now just a filter (`click 3 Buttons` = the set of exactly three, then click them all). Recommendation unchanged: fails unless exactly three are found.

- **Ambiguity 9** (the verb's `in` against scope): **[closed, held, Dan 15:58]** This was no ambiguity: every `in` means inside by default. `enter "x" in the Textbox in the Dialog` is the same as `in the Dialog, enter "x" in the Textbox`. **Note:** a verb's (action's) definition also takes the context into account and may give its slot words, or the context around it, a meaning of its own. A project can override that like anything else.

- **Ambiguity 6** (several names before a type): **[closed, held, Dan 16:01, against the recommendation]** It is illegal: one name per thing, and the blocks refuse a second value before a type. Write an ordinary list instead: `the "Save" Button or the "Cancel" Button`.

- **Ambiguity 7** (order of the words before a type): **[closed, held, Dan 16:06]** The blocks print the front words in one order: position or quantifier, count, states, name, type (`the 2nd checked "Save" Button`, the 2nd of the checked ones). Typed text in another order is rearranged. The other meaning, pick then filter ("the 2nd Button, if it is checked"), is written `Button #2 that is checked`, so `checked 2nd` never needs a meaning of its own. The forms after the type are unchanged.

- **Ambiguity 8** (`not` over an `and` list): **[closed, held, Dan 16:06]** Write the clear forms: `not containing "A" or "B"` (has none of them), or `not containing "A" and not containing "B"`. Where no plain form says it clearly, parentheses do: `not (containing "A" and "B")` means it is missing at least one. The blocks print them by the minimal-parentheses rule. A typed bare `not containing "A" and "B"` gets a hint to choose one of these forms.

**Untouched, still open:** ambiguity 19; lists (commas or spaces; the clause chains in conditions make spaces the safer choice); R11; single quotes; `not` as a switch; `as` on `if` / context lines; P1, P5, P6 (rest), P7, P8, P10.
