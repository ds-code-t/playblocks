# Any, all and none when nothing matches

Investigation parked by Dan on 2026-12-05 at 02:20 (`docs/plan.md`, Tech debt). The question is what `any`, `all`/`every` and `none` mean when a check finds no element, or finds elements that do not pass. It also asks where the list pill's brackets sit, and whether that changes the answer.

Part 1 states the facts: how the code behaves today, read from `src/steps/run.ts` (`runQuantifiedCheck` and `runAction`). Part 2 lists the cases to decide. Part 3 is Claude's recommendation. It comes last, so another reviewer can answer Part 2 first without seeing it.

## Part 1: what the code does today

A check on several elements (`runQuantifiedCheck`, line 3339) works in four steps:

1. It finds every element the description matches. Call the count **n**.
2. It tests the check on each element.
3. It counts how many pass. Call that **ok**.
4. It applies one rule per form, retrying until the timeout.

| Form | Passes when | With no element at all (n = 0) |
|---|---|---|
| `ensure every Checkbox is checked` (also `all`) | ok = n | passes (nothing fails) |
| `ensure any Checkbox is checked` | ok ≥ 1 | fails |
| `ensure no Checkbox is checked` | ok = 0 | passes |
| `ensure Checkboxes are checked` (plural) | n ≥ 2 and ok = n | fails |
| `ensure 3 Checkboxes are checked` | ok = 3 | fails |
| `ensure any Checkboxes are checked` (any + plural) | ok ≥ 1, the same as singular `any` | fails |

A list pill gives each item its own result (`runAction`, line 2572):

| Form | Passes when |
|---|---|
| `ensure all of (the "A" Link, the "B" Button) are visible` | every item passes on its own |
| `ensure any of (A, B) is visible` | at least one item passes |
| `ensure none of (A, B) are visible` | no item passes |

Each item inside a list is an ordinary description. So `any of (Link, Buttons, Dropdown)` passes on the Buttons item only when the plural rule holds: two or more buttons, all passing.

A related rule from the repeat block: `repeat for every X` fails when there is no X ("there is nothing to repeat for"), while `repeat for any X` is fine with none.

**A finding:** the last row of the first table goes against what Dan said on 2026-12-05 at 02:13, that `any Buttons` means at least two. It is not an oversight in the check. The description grammar reads a quantity word with the noun in agreement, so it writes `any Buttons` back as `any Button`, `every Buttons` as `every Button` and `all Button` as `all Buttons` (`src/describe/describe.test.ts`, "quantities in descriptions"). After `any`, `every`, `no` or a number, the plural carries no meaning today. Changing that changes the grammar, so it belongs to this decision, not to a quick fix.

## Part 2: the cases to decide

Each case gives the page, the sentence, and what happens today. Answer what it should do.

| # | Page | Sentence | Today |
|---|---|---|---|
| 1 | one checkbox, unchecked | `ensure any Checkbox is checked` | fails |
| 2 | no checkboxes | `ensure any Checkbox is checked` | fails |
| 3 | no checkboxes | `ensure every Checkbox is checked` | passes |
| 4 | two checkboxes: one checked, one not | `ensure every Checkbox is checked` | fails |
| 5 | one checkbox, unchecked | `ensure any of (Checkbox is checked)`, the pill around the whole check (Dan's reading: true, because an unchecked box "is not one we look for") | not a form the grammar has: the pill holds elements, not checks |
| 6 | one checked button | `ensure any Buttons are displayed` | passes (the plural asks for two) |
| 7 | no checkboxes | `ensure no Checkbox is checked` | passes |
| 8 | no checkboxes | `repeat for every Checkbox` against `ensure every Checkbox is checked` | the repeat fails; the check passes |

Questions:

- A. Should `every`/`all` with nothing to check pass (as in logic: nothing fails), or fail (as `repeat for every` does)?
- B. Case 6: should `any` with a plural need two, as locked?
- C. Case 5: should the pill be allowed to hold a whole check (an element and its condition)? If so, what does it mean when nothing passes?
- D. Is there a reading of "any" where zero is fine, and how would a person ask for it?

## Part 3: Claude's recommendation

Read Part 2 first if you are reviewing independently.

1. **Case 6:** two options. (a) Keep the grammar: after a quantity word, the plural is only agreement, and "at least two" is written `2 or more Buttons` (closest to how English reads "are any buttons displayed?"). (b) Follow Dan's 02:13 reading: the plural keeps its meaning after `any` (`any Buttons` needs two), which changes how the grammar reads and writes quantities. Claude leans to (a) for English, but Dan said (b), so (b) unless the comparison changes his mind.
2. **Question A:** `every`/`all` should fail when there is nothing to check, the same as `repeat for every`. A person who writes "every checkbox is checked" expects checkboxes to exist. A test that passes on an empty page because nothing could fail is the most common silent false pass in UI tests. When zero really is fine, the sentence says so: `ensure every Checkbox, if any, is checked`. Case 3 changes from passing to failing.
3. **Questions C and D:** keep the pill for elements only, not whole checks. Dan's reading of case 5 ("the unchecked one is not one we look for, so it is true") is the zero-is-fine reading of the case above. In plain words it is "every checkbox that is there is checked, even if there is none". That is the `, if any,` form from point 2, applied to checked checkboxes. So one explicit phrase covers it, and `any` keeps one meaning: at least one passes, never zero.
4. Cases 1, 2, 4 and 7 stay as they are. Case 8 becomes consistent: both forms fail with no checkboxes, unless the sentence says `if any`.

What it costs: one rule change (`every` with zero fails), one new phrase (`, if any,`), one bug fix (`any` with a plural), and the hint that explains a failed `every` on an empty page ("no Checkbox was found; add `if any` if none is fine").
