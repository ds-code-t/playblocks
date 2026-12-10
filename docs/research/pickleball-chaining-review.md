# Older consumer features: chaining and nesting review

Review by review-1209, 2026-12-09. Source: the 54 feature files in the older pickleball repo's `maven-consumer-project` (5,876 lines, 3,435 step lines). This review looked at the shapes of the chaining and nesting only. Pickleball's syntax was not copied: every shape below is rewritten in our locked grammar (batches 1–31). Each "Built" item is a card in the sandbox Portfolio, mostly in "Chained like real tests" and "More from the consumer features".

## Built in the sandbox (our grammar)

| Shape in the consumer features | How it reads in ours |
|---|---|
| Several actions on one line | `click the "A" Button, enter "x", click the "Save" Button` |
| A comma or semicolon between phrases | `save "one" as "a", save "two" as "b"` and `…; …` |
| A period splitting a line, then a colon on the last phrase | the period ends the first sentence; the colon nests under the last phrase |
| Contexts chained up to three deep | `in the "records" Data Table, in the 1st Data Row, in the 1st Data Entry, save the last Data Value as "lastValue"` |
| Spatial contexts (above, below, left of, right of, after) | `above the "Spatial Anchor" Button, click the "Above Target" Button` |
| Inline if that acts on "it" | `if the "Submit Form" Button is visible then click it, wait 1 second` |
| Inline if, else if, else on one line | `if "" then save "no" as "q", else if "abc" then …, else save "else" as "q"` |
| A separate-line else or else if after an inline if | `if 1 == 2 then save "A" as "d"` / `else if 2 == 2 then …` / `else:` |
| A single value as a condition (text, false, 0, a missing value) | `if "abc" then …`, `if false then …` |
| Expressions as conditions | `if {{A}} > 5 then …`, `if 1 < 4 and true and 6 and "A" then:` |
| Two or more conditions with and/or before a nested block | `if "1" equals "2", "3" equals "4", or {{N}} equals "2" then:` |
| Text checks (ending with, matching, blank) | `if "Phoenix" ends with "nix" then:` |
| Element states in conditions (selected, enabled) | `if the "Phone" Radio Button is not selected then:` |
| Nested if blocks up to five deep, with else | Portfolio card "Five levels of if" |
| "it" reaching an outer level | `if the … Button is visible then:` / `in the … Panel:` / `click it` |
| Repeat until, inline and as a block, with or-clauses and a limit | `repeat until {{flag}} equals "go" or 1 minute:` |
| Data table loops with filters and every 2nd | `in the Data Table, for every Data Row starting with "valA": …` |
| Comparing a data entry value | `verify the "score" Data Entry number is greater than 9` |
| Saving cells by their text | `save the Data Cells ending with "tail" as "tailCells"` |
| for any list whose first item matches | `for any "lists" List with the 1st Item equaling "missing":` |
| press a key in a field, click the 2nd or last of a kind | `press Enter in the "Search" Textbox`, `click the last "Save" Button` |
| Hover, double click, right click | the action blocks' dropdowns |
| Cleanup that runs on pass, soft fail, hard fail or always | `on soft fail:`, `on hard fail:`, `on pass:`, `always on:` |

## New in the sandbox for this review (judgment calls for Dan)

- An `else` phrase and an `else if` phrase join an inline if on the same line, and a line that is just `else:` can follow an inline if on the line above. The locks did not cover an inline else; the consumer features use it often.
- New value type `expression`, printed raw (`1 < 4 and true`). The consumer files use `&&` and `||`; ours spells them `and` and `or`.
- New element types: Data Table, Data Row, Data Cell, Data Entry, Data Value, Data Header, List, Map, Item, Alert, Textarea, Radio Button and others.
- `press K in …`, and the spatial words added to the context dropdown.

## Not built (out of scope, or not in our grammar yet)

- Calling other flows or scenarios (RUN, CALL) and mapping data (MAP).
- Logging levels (WARN, TRACE) and the assert/soft-assert log forms; ours has verify and ensure.
- navigate to a URL, accept the Alert, overwrite a field.
- Numeric "at least" and "at most".
- The "?" parent lookup.
- Limits counted in step repetitions or a step duration.
- "is true" / "is false" as states (ours uses a value or expression as the condition).
