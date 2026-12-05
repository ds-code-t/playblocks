# Any, all and none when nothing matches: the independent answer

Written 2026-12-05. This is an independent answer to `docs/research/zero-matches.md`, Parts 1 and 2. It was written before Part 3 (Claude's recommendation) was read. Sections 1 to 4 were saved first and are not changed by section 5.

## 1. Method

Four research sessions each looked at the question from one angle:

- **Formal logic:** existential and universal claims, vacuous truth, the empty set, strict readings.
- **Prior art:** SQL, XPath, CSS, Playwright, Cypress, Gherkin, JSONata, and plain English.
- **Filter consistency:** whether "everything is a filter" holds when checks, quantities, plurals, lists and nesting combine.
- **Blockly readability:** how each option looks as blocks a non-programmer reads correctly.

Each session got the same packet. It held Part 1 and Part 2 of the research file, the Tech debt item on any/all/none, the two "To investigate" items on one predicate language, the plural lock under "Element types", and a short neutral summary of the step language. It held nothing else. Part 3 was left out.

The answers below are a synthesis. Where the four angles disagreed, the text says so. The prior-art claims about Playwright and Cypress come from the sessions' memory. They have not been checked against current docs. The SQL and XPath claims are standard.

## 2. The cases and questions

### The one real split

Three of the four angles agree on almost everything. The split is one rule: what `every` or `all` does when there is nothing to check (case 3, question A, case 8).

- **Formal logic and filter consistency:** pass. "Nothing fails" is true. A check is a statement, and a statement about no elements is vacuously true. A loop is a command, and a command with nothing to do can fail.
- **Prior art and Blockly readability:** fail. People who write tests expect the things to be on the page. A pass with nothing found surprises a non-programmer and matches no tool testers know. It also matches `repeat for every`, which already fails.

Everything else below is settled or nearly settled.

### Case 1. One unchecked checkbox, `ensure any Checkbox is checked`

Fails. All four angles agree. `any` means at least one, and none passes. Keep today's result.

### Case 2. No checkboxes, `ensure any Checkbox is checked`

Fails. All four agree. There is no element that could pass. Keep today's result.

### Case 3. No checkboxes, `ensure every Checkbox is checked`

**The angles disagree.** Logic and filter consistency say pass, as today. Prior art and Blockly readability say fail.

Synthesis: this is a choice, not a fact of logic. Logic allows both, because a check can be read as a statement or as a demand that something be there. See the recommendation in section 4. A point none of the four made is in section 3: the check retries until the timeout, so a pass on zero elements can happen before the page has drawn them.

### Case 4. Two checkboxes, one checked, `ensure every Checkbox is checked`

Fails. All four agree. One counter-example is enough. Keep today's result.

### Case 5. One unchecked checkbox, `ensure any of (Checkbox is checked)`

Fails if the form is allowed at all. All four agree on this. Read the pill as a filter. The filter keeps checked checkboxes, and there are none. `any` of nothing is false. Dan's reading (true, because the unchecked box "is not one we look for") would give `any` a second meaning, "no counter-example", which is what `every` means. Nobody found support for it in logic, in prior art, or in how a person reads the blocks.

Where the angles differ is only on whether to allow the form. Logic and Blockly readability prefer not to allow a pill around a whole check. Filter consistency would allow it as a plain nested filter with no new meaning. Prior art would allow it too.

### Case 6. One checked button, `ensure any Buttons are displayed`

Should fail. All four agree. This changes today's result. The plural lock says a plural means at least two, and the quantity word should not cancel that. Today the grammar reads `any Buttons` as `any Button`.

The four sessions did not say what the two are. The wording of the lock leaves it open whether two buttons must exist, or two must pass. See section 3.

### Case 7. No checkboxes, `ensure no Checkbox is checked`

Passes. All four agree. This is the way to say "zero is fine". Keep today's result.

### Case 8. No checkboxes, `repeat for every Checkbox` against `ensure every Checkbox is checked`

**The angles disagree, for the same reason as case 3.** Logic and filter consistency keep the split: the repeat fails, the check passes. Prior art and Blockly readability make both fail, so the same word does one thing.

Synthesis: the split is defensible but is a surprise the blocks cannot show. If case 3 changes to fail, case 8 goes away.

### Question A. Should `every` or `all` with nothing to check pass?

The same split as case 3. Two angles say pass for checks and fail for loops. Two say fail for both.

A point from the plan itself leans toward fail. Dan's model says an empty set is false, like zero or an empty string, and `ensure` fails on false. Read that way, "every Checkbox" with no checkbox is an empty set, so the check fails.

### Question B. Should `any` with a plural need two?

Yes. All four agree. The grammar should stop writing `any Buttons` back as `any Button`. The block should show the plural, so `any Button` and `any Buttons` look different. A hint alone is not enough if both forms look the same.

### Question C. Should the pill hold a whole check? What if nothing passes?

If it is allowed, it means only "keep the elements that pass". `any` of that set still needs one member. An empty result fails. The brackets set what the outer word judges. They do not change what `any` means.

On whether to allow it, the angles split two against two (see case 5). The safer course is to keep pills on elements and filter chains, and not to add a free-standing check inside a pill.

### Question D. Is there a reading of `any` where zero is fine?

No. All four agree. `any` is at least one. The way to ask for "zero is fine" is `no X`, `none of (...)`, or `exactly 0`. For actions, `click any (...)` already does nothing when it finds nothing, and `if` treats an empty set as false. A special "any or none" word would be easy to misread.

## 3. Missed cases that break the model

These are cases the write-up did not list. Most come from the four sessions. Items 1, 2 and 9 came from reading their answers together.

1. **A pass before the page has drawn.** The check retries until the timeout, and `every` with no element passes at once. So `ensure every Checkbox is checked` can pass on a page that has not yet rendered its checkboxes. Today's passes on zero are immediate, so a slow page gives a false green. This is the strongest practical argument against a vacuous pass. None of the four sessions raised it. It also affects `no`: `ensure no Error Text is displayed` passes on a page that has not loaded yet. That case is harder to fix, because absence is the thing being checked.
2. **Does the plural count what exists or what passes?** `any Buttons are displayed` with three buttons, of which one is displayed. Two must exist, or two must pass? Today's bare plural (`Checkboxes are checked`) needs two or more elements and all passing. For `any Buttons`, the natural reading is two or more exist and at least one passes. That is a new rule and it needs a decision.
3. **Empty lists and counts.** `ensure all of () are visible`, `none of ()`, `any of ()`, and `exactly 0 Checkboxes`. All follow whatever rule cases 3 and 7 settle. They should be tested.
4. **Actions with nothing to act on.** `click every Button` and `click all Buttons` with none present. The plan says `click` needs exactly one, and `click all` clicks each. With none, the sensible result is a clear error, the same as a repeat. `click any` with none is fine, as locked.
5. **Context that matches nothing.** `in the "Orders" Table, ensure every Checkbox is checked` with no table. The context is a filter, so it hands on an empty set. Under a vacuous rule the check passes because the table is missing. This is item 1 above in a different form, and it is the worst version of it. The plan also leaves open what a context that matches several elements means.
6. **Statement-level "not" and filter-level "not".** `the "Error" Text is not displayed` should hold when there is no error. That is the same rule as `no`. `the Links that are not displayed` is a filter and gives the hidden ones. The model survives, but only because the two are kept apart. A block that shows both must make clear which is which.
7. **Mixed list items.** `any of (Link, Buttons, Dropdown)`: the Buttons item counts only with two or more. A person who writes `Buttons` meaning "some buttons" gets a silent surprise. The `plural-means-two` hint covers a plural that matched one. The hint does not cover this item inside a list.
8. **A saved empty set.** `save the Checkboxes`, then `if` on it, or `ensure any of` it later. An empty set is false, so the `if` skips and the `ensure` fails. This is consistent. It is listed so a test pins it.
9. **Two readings of "every" in two blocks.** A check row and a repeat block both say `every`. If their results differ on zero, the language has one word with two meanings that only the place of the block explains.

## 4. Recommendation

The aim is a rule a tester reads correctly on first sight, with no logic course.

**1. Best: a positive claim needs something to claim about.**

- `any` passes with at least one element that passes. Zero fails.
- `every` and `all` pass with at least one element, and every element passing. Zero fails.
- `no`, `none` and `exactly 0` pass when no element passes. Zero elements passes. This is the way to ask for "zero is fine". It also answers `the "Error" Text is not displayed`.
- A plural means at least two, also after `any`, `every` and `all`. For `any Buttons`, two must exist and one must pass.
- `repeat for every` fails with none. `repeat for any` allows none. This is today's rule.
- `click every` and `click all` fail with none. `click any` does not.
- A pill holds elements and filter chains. Do not add a pill that holds a free-standing check. If one is ever added, it is a plain filter and an empty result fails.

What changes: case 3 becomes a fail, case 6 becomes a fail, case 8 becomes consistent, and the grammar stops writing `any Buttons` as `any Button`. Cases 1, 2, 4 and 7 stay as they are. The cost: a check on a "nothing left" state must be written with `no`, for example `ensure no Checkbox is unchecked`. The benefit: the same word means the same thing in a check, a repeat and an action, a slow page cannot produce a green on "every", and the blocks need no explanation.

This option rests on prior art, Blockly readability, and Dan's own "an empty set is false". It goes against the pure-logic reading that the other two sessions preferred. It still keeps `no` as the vacuous, logical form.

**2. Runner-up: keep today's pass for `every` and `all` on zero, with a visible cue.**

- Everything is as in option 1 except case 3, which stays a pass, and case 8, which keeps the split.
- The `every` block must always say "passes even if none found", or change colour when it found none. A hint when it passed on zero elements is also needed.
- A zero-element pass must not be immediate. It should wait out the timeout first, so a page that has not drawn is not a false green.

Cost: more rules and more cues for one word, and the split between check and repeat stays. Benefit: nothing existing changes.

**3. Not recommended: let `any` pass on zero.** No angle found support. Case 2 would pass for "ensure any Checkbox is checked" with none, and `any` would become two different words depending on where the brackets sit.

Two questions remain for Dan, and neither is settled by logic: whether `every` on zero should fail (option 1) or pass with cues (option 2), and whether a pill may ever hold a whole check.

## 5. Comparison with Claude's Part 3

This section was written after sections 1 to 4 were saved. Those sections are unchanged.

### Where we agree

- **Question A.** `every` and `all` should fail with nothing to check, the same as `repeat for every`. The reason is the same too: a test that passes on an empty page is a silent false green. This is our option 1.
- **Cases 1, 2, 4 and 7.** They stay as they are.
- **Case 8.** It becomes consistent. Both forms fail with no checkbox.
- **Questions C and D.** The pill holds elements only, not a whole check. `any` keeps one meaning: at least one passes, never zero. Dan's reading of case 5 is not adopted as a meaning of `any`.
- **Case 6, if the plural keeps its meaning.** Both of us accept that `any Buttons` then needs two, and that the grammar must change.
- **The cost list.** One rule change, one grammar fix, and a hint on the failure. Our section 4 has the same changes.

### Where we differ

**1. The `, if any,` phrase.** Part 3 adds `ensure every Checkbox, if any, is checked` for when zero is fine. We did not think of it. We pointed to `no X` forms instead, such as `ensure no Checkbox is unchecked`. The `if any` form is better in one way. It works for every check, including ones with no natural opposite, such as `every Textbox has value "a"`. With `no`, the writer has to turn the sentence round. We would adopt `if any`. One point to add: it passes at once on a page that has not drawn yet, which is the false-green risk in section 3, item 1. We would have it wait out the timeout before passing on zero.

**2. Dan's reading of case 5.** Part 3 says it equals the `, if any,` form. We do not think it does. In case 5 a checkbox is there and it is unchecked. Dan's reading calls that true. `every Checkbox, if any, is checked` fails, because the box exists and is not checked. The `if any` form covers zero checkboxes. Dan's reading covers one checkbox that fails the test. It needs "a result emptied by the filter counts as a pass", and that is what we rejected. So Part 3 and we both say no to Dan's reading, but Part 3's phrase does not give him what he asked for in case 5. If Dan still wants that reading, it needs its own phrase, and it must not be `any`.

**3. Case 6 and the plural.** Part 3 leans to keeping the grammar and writing "at least two" as `2 or more Buttons`, because English reads "are any buttons displayed?" as one or more. It follows Dan's 02:13 reading only because Dan chose it. Our four sessions took the plural lock as given and did not weigh Part 3's option (a). On the English point, Part 3 is stronger than our sessions. "Any buttons" in everyday English does not need two. Our Blockly session said the two forms must look different, with a visible "s" and a colour, if the lock stays. Our view: if Dan keeps (b), the plural must show in the block, and a hint must say "at least two". If the comparison changes his mind, option (a) is cheaper and reads better.

**4. What Part 3 does not cover.** Part 3 does not mention the cases in section 3 of this file: a page that has not drawn yet, whether the plural counts what exists or what passes, empty lists and `exactly 0`, `click every` with none, a missing context, and a plural item inside a list. The missing-context case matters most. Under a `, if any,` rule, `in the "Orders" Table, ensure every Checkbox, if any, is checked` passes when there is no table. That may hide a real failure. It needs an explicit decision.

**5. A fallback.** Part 3 gives one recommendation. We give a runner-up: keep today's pass for `every` on zero, with a cue on the block and a wait before the pass. We would use it only if Dan thinks failing on zero is too strict for his own tests.

### What we took from Part 3

- The `, if any,` phrase, with the wait.
- The hint on a failed `every` with no match: "no Checkbox was found; add `if any` if none is fine." Our recommendation had no hint for this.
- The point that case 6 has two options. We would have stated only one.
