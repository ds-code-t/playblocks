# Contradictions in the plan

A check of all rulings on 0.1 and 0.2 against each other, `docs/principles.md`, `AGENTS.md`, the held calls of 2026-12-18, `docs/plan.md`, `docs/open-items.md` and main, by reading (main as described under "As built" in each part; nothing was run again). **Nothing here is resolved.** The recommendations are the chat's, for Dan to take or leave. Parts are those of 0.2 in `docs/review/2026-12-24-open-items-decisions.md`.

**35 in all:** 19 within the plan, 9 with the principles, 6 with the held calls, 1 with the open items. The most important are 1 to 6, 20 and 21.

# Within the plan

## 1. A plural needs two, and `count` may be one or none

- Part 8: a plural "needs at least two", and "the same for a value found in a text".
- Test cases of part 35: `in "no address here", ensure the emails' count is 0` passes, and `ensure the Rows' count is 1` passes.

```
ensure the emails' count is 0
```

- **Recommendation:** a member of the whole set is asked before the how-many word, so `count` is 0, 1 or more. It is the first open point.

## 2. `using Alice:` switches Shop off, and Shop is where Alice is defined

- Part 45: "Only the profiles in it are in effect in the block." Part 47 says so of `using the 2nd Row:`.
- Part 48: under `using Alice:`, `log $companyId` gives 200.

```
using Alice:
    log $companyId
```

- By the first, Alice is not even defined there. **Recommendation:** keep 200, since Alice is opened as data, and offer `for Alice:` in the workbench, which switches nothing off.

## 3. `$` has one meaning, but `$QUERY` is an exception

- Part 48: "Every variant inherits it or gives its own", and it cannot be left out.
- Part 48: a variant never gets `$QUERY` from its parent, and `Card` has none at all.

```
define Card:
    define Product Card:
        $QUERY: "div.product"
```

- **Recommendation:** let the definition of a `$` name say whether variants inherit it and whether it may be missing. Then `$QUERY` is one such definition and no exception.

## 4. A nested value is replaced whole, and a `$` name inside it cannot be removed

- Part 45: "A field that holds fields of its own is replaced whole and never merged."
- Part 48: a setting "can be changed and not removed", and "only what is changed is replaced".

```
define $SETTING:
    $TIMELINE:
        $DIAGNOSIS: "on"
```

- By part 45 the other settings in `$TIMELINE` are gone. **Recommendation:** `$` names are put together one by one at every level; plain fields as in part 45. It also has to be said that `null` for a `$` name is an error.

## 5. Nothing to check: does an `if` fail, or is it skipped?

- Part 6: with no such Checkbox, `if the Checkbox is checked` fails.
- Test case of part 27: `if at least 1 Checkbox is checked, …` with no Checkbox "clicks nothing and passes". Part 23: `in a "Contact" Section, if the Checkbox is checked, …` is skipped with no Section.

| No Checkbox on the page | Result |
|---|---|
| `if the Checkbox is checked, …` | fails |
| `if every Checkbox is checked, …` | fails, by parts 6 and 15 |
| `if at least 1 Checkbox is checked, …` | skipped |

- **Recommendation:** keep all three, and say why once: a word that counts (`at least`, `at most`, `exactly`) and `a` ask a question that "none" answers, the others name a thing that has to be there.

## 6. A missing place: passes, or fails

- 0.1 part 1: a check that something is absent passes where the place is missing.
- Part 23, read from the ruling and not asked: with `a`, it fails.

| No such Section | Result |
|---|---|
| `ensure no "Go" Button in the "Contact" Section` | passes, with a warning |
| `in a "Contact" Section, ensure no "Go" Button exists` | fails |
| `ensure the "Save" Button in the "Contcat" Section is checked` | fails, by part 6 |

- **Recommendation:** keep both; `a` asks whether there is such a Section. Then ask Dan whether a no in an `if` warns of the missing place too.

## 7. What is built in has a `$`, but `count`, `label` and `text` have none

- Part 44: "What is built in cannot be removed, so every built-in name has it, a member too."
- Parts 41 and 48: `the Rows' count`. Part 31: `the Step's round`. In references: `$loop`, `$status`.
- **Recommendation:** `count` stays without. It is a default on the root that a type can give another meaning or a field of its own, so it is no reserved name. Say so in the rule: the built-ins branch has the `$`, not everything PlayBlocks ships. Only Dan can say; it comes with `count`.

## 8. Two ways to write the address

- Part 35: `ensure the Page's url is "https://shop.com"`.
- Part 44: `ensure $URL is "https://shop.com"`, and "one thing has one name".
- **Recommendation:** `the Page's url` goes (asked, not answered).

## 9. No word means the first, but a `$` name alone is an error with several

- Part 2: with nothing written, the first that fits. Part 45: `the User` is the first one, Alice.
- Part 48: `log $companyId` with Alice and Bob is an error, "whose?".

```
log the User's $companyId
```

```
log $companyId
```

- The first gives 200, the second stops. **Recommendation:** keep it: the second names no User at all, so nothing is picked.

## 10. Defined or found: nothing says which

- Part 45: which of the two a type is "follows from the branch, so it needs no mark".
- Part 48: data types are of two sorts, `Alice` (defined) and `Order` (found), in one branch.

```
define data type:
    define Order:
```

- Empty like this, `the Orders' count` would be 1. **Recommendation:** `$QUERY` tells them apart: with it, or with a parent that has it, the data is found; without it, the definition is the thing. The workbench warns of an empty one.

## 11. A thing found twice in a list

- Part 4: "each thing is in it once, however many ways the wording reaches it."
- Part 32 leaves open whether a thing that two items name is used once.

```
click (the 1st Checkbox, and the "Terms" Checkbox)
```

- **Recommendation:** part 4 answers it: once.

## 12. A disabled "Save": passed over, or an error?

- Part 22: `a` is "one that works", and "what does not work is passed over".
- Part 31: in a list of steps, a "Save" that is there but disabled stops the step.
- Part 32 (open): a list of things looks for all at once, a list of steps in turn.

```
click a "Save" Button
```

- With the 1st disabled and the 2nd not, is the 2nd clicked? Not said. **Recommendation:** no: what "works" is that it fits the words, as in part 31; whoever wants the other writes `an enabled "Save" Button`.

## 13. Where `label` stands

- Part 41: `label` is a default on `Thing`, "so every thing has it, on a page, on a desktop or in data".
- Part 48: `Thing` goes; the proposal puts `label` on element types and `key` on data types.
- **Recommendation:** ask it with the table of members.

## 14. Part 7 is open, though later parts use `every` in a check

- Part 7: `every` in a check or an `if` "stays open".
- Part 27's table: `ensure every Checkbox is checked`.
- **Recommendation:** close part 7.

## 15. `in any "Contact" Section`: parked and used

- Part 11: `any` in a context phrase is parked (with a place word).
- Part 27: `in any "Contact" Section, click the "Go" Button` is ruled.
- **Recommendation:** what holds for `any` holds for `any 3rd`, by part 9. A quick yes.

## 16. `every` later in a phrase

- Parts 15 and 28: a later `every` only filters, so this finds nothing:

```
click the 1st Checkbox in every "Contact" Section
```

- Dan hears one in each Section, and main does that. **Recommendation:** `every` stands first only, as `any` does, and the comma form is written. Parked, with the how-many words.

## 17. The editor has no rules, yet some things are only suggested or only warned of there

- Part 12: "Wording, order and suggestions are never decided in the editor."
- Part 3: unusual forms are allowed and "the editor does not suggest them". Part 47: "The warning is in the workbench only."

```
click the 3rd 2 Checkboxes
```

- **Recommendation:** the grammar gets one mark, "reads, but is not suggested", and one for a hint, and the editor shows them.

## 18. A profile that inherits: said in its definition, but there is no form

- Part 46: where data inherits from "is said in its definition".
- Part 48 has a form for variants only, and Bank as a variant of Shop would make Shop a parent, which is not found.
- **Recommendation:** `$INHERITS`, the second open point.

## 19. Test cases that prove little

- Part 48: "on a page with 1 `select` and 1 `div.map`, `ensure the Dropdown's count is 1`". `the Dropdown` is one by itself (part 2), so it may say 1 however many there are.
- **Recommendation:** `every Dropdown's count`, once point 1 is settled.

# With the principles

## 20. A name that nothing saved is typed into the page

- `docs/principles.md`, Never guess: "it fails where the value leaves PlayBlocks (typed, selected, sent), naming each unfilled template."
- Part 36: in double quotes it is a text, and the step goes on with a warning.

```
enter "{{nmae}}" into the "Name" Textbox
```

- The page gets the letters `{{nmae}}`. **Recommendation:** the ruling is the later one, so the principle needs new words, which Dan has not seen.

## 21. A bare reference is pasted into the sentence

- `docs/principles.md`: "a reference holds an object, never words pasted into the sentence." `AGENTS.md` 24: "A sentence that breaks the grammar cannot be built at all."
- Parts 30 and 33: a bare reference can be built nearly anywhere, and the line is read again with what it holds.

```
click {{n}} Cells
```

- **Recommendation:** `AGENTS.md` 24 has a clause for "a bare reference whose type is known only when it runs". Widen that clause, and the line in the principles with it.

## 22. A variant "may only be stricter"

- `docs/principles.md`: "A variant is accepted wherever its parent is and may only be stricter."
- Part 48: Combo Box, `div.combo`, is not among what Dropdown's own `select` finds.
- **Recommendation:** new words: a parent finds all its variants. "Stricter" stays true for value types.

## 23. Only the listed profiles count, and pinned settings

- `AGENTS.md` 18: a setting is "set higher up, inherited below, overridden or pinned at any level".
- Part 45: only what the list names is in effect, whatever is around it.

```
using the "Shop" Profile:
    click the "Go" Button
```

- With a pin on the test around it: does it hold? Not said. **Recommendation:** what is pinned, and what a test or a step set by itself, stays, shown as fixed in the `using` block.

## 24. Everything can be overridden, but the tree cannot

- `AGENTS.md` 22: a definition can be overridden "with no exceptions".
- Parts 46 and 48: the tree is fixed, a `$` name cannot be removed, and a project adds no built-in.
- **Recommendation:** Dan has said that some core grammar logic is outside it. The principle needs that clause; it comes with the talk on overriding.

## 25. What an entry means: from the step, or from what it inherits

- `AGENTS.md` 13: "what an entry means … comes from the step that uses it."
- Part 46: "What a step can do with something in it follows from what that thing inherits from."
- **Recommendation:** new words: plain data goes by the step, a definition by its branch.

## 26. Refusing a wording

- `docs/principles.md`: "The grammar does not police wording … never refused for looking pointless, because a template may have filled it."
- Parts 16, 17, 26 and 27 refuse lines with one clear meaning: `the Row that has a Link`, `click exactly 3 Checkboxes`.
- **Recommendation:** not in conflict where the refused word is a duplicate (part 19). Say it in the principle. And ask what happens when a reference brings in the refused form, `{{check}}` holding `contains "A"` where `containing` fits.

## 27. A click that goes somewhere else

- Never guess, against part 35: a data context that cannot hold a Button is passed over without a word.

```
in "{{note}}", click the "Go" Button
```

- **Recommendation:** keep. Dan was told the cost.

## 28. Two wordings that wait

- The approved wording of part 19 is not in `docs/principles.md`. The reworded line there, that "No" is an answer where nothing is in doubt, was never put to Dan.
- **Recommendation:** ask for the second, then put in all new wordings at once.

# With the held calls of 2026-12-18

The latest ruling counts. These calls need a note, so that no chat builds from them.

| # | The call | The ruling | Example | Recommendation |
|---|---|---|---|---|
| 29 | 10 (locked as built), 88, 89, 90: the roots are `Thing` and `data` | part 48: one root, four branches | `for every Thing in {{orders}}:` | mark as replaced |
| 30 | 49, 50: `a` goes; a count word never stands in front of an action | parts 22 and 9: `a` is one that works; it may | `click at least 3 Checkboxes` | mark as replaced |
| 31 | 43: extracting needs a how-many word | parts 2 and 35: none written is the first | `save the email in "{{note}}" as "e"` | mark as replaced |
| 32 | 37: text is a conversion and no member | the proposal puts text on the root | `the 2nd Row's text` | ask with the table of members |
| 33 | 27: single quotes hold a value or one reference | Dan's idea of one value block with its kind | `'number: 22{{x}}'` | write `"22{{x}}" number`, and keep 27 |
| 34 | 86: each definition is one file, TypeScript in a fixed shape | part 48: definitions nested in one another | `define User:` / `define Alice:` | open; the nesting can be how the block draws separate files |

# With `docs/plan.md` and `docs/open-items.md`

## 35. The open items hold calls that the rulings turn around

- `docs/open-items.md` L22: "`the` takes exactly one". Part 2: the first that fits.
- The same for L175, L557 and L626 (part 6), L871, L872, L1306 and L1345 (part 2), L1565 (part 34) and L1929 (part 8).
- `docs/plan.md` says "every step is built" and "No chat stops to ask Dan", and names none of the follow-up work of the rulings.

```
click the "Save" Button
```

- With two of them: by L22 it stops, by part 2 it clicks the first. A build chat that reads only those two pages follows the old line.
- **Recommendation:** expected, since the review does not edit those files. When Dan wants to build, the first step is to bring both in line with the decisions doc.

# With main

Main differs wherever a part says "As built". That is work to do and no contradiction, so it is not counted. These do the wrong thing **without a word**, and are worth building first:

| Step | What main does | Part |
|---|---|---|
| `click the Row that contained "Pending"` | asks the page as it is now, and can click the wrong Row | 17 |
| `save 9 as "n", ensure at least {{n}} Cells are displayed` | uses the older `n` | 10 |
| `click the {{pso}} "Go" Button` | drops the reference and clicks "Go" | 36 |
| `if {{nmae}} is "Total", …` | skips the step | 36 |
| `save the Cell text as "t"`, where the Cell says `Hi {{name}}` | fills in `{{name}}` later | 37 |
| `close the disabled Tab` | closes the one in front | 43 |
| a profile that includes two others, `ordered: true` | the first wins, not the last | 45 |
| `{{schema.$ref}}` | is not filled in | 48 |
| nesting blocks in the editor | can write a line that means something else | 13 |
| redefining `any` or `every` | is ignored on most page lines, since the counting rules stand in two places | 27 |

**A consequence to know:** since a parent finds its variants (part 48), a new variant of `Dropdown` can change which one `the 2nd Dropdown` is.
