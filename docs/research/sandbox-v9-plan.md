# Sandbox v9: a strict block grammar (plan)

Started 2026-12-09 09:51 (Dan, voice): hold what was agreed about Fable's block model, write the plan for the sandbox, fill in every gap, then go through the open gaps one at a time. Scope: the sandbox only (`sandbox/grammar/`), the step-sentence grammar only. Definition steps (`where`), `run scenario` / `run flow` and run-time behaviour (exactly one match, waiting) are outside it.

**Locked 2026-12-09 10:30 as batch 29** (`docs/design.md`; gap G178): every [held] line and the 10:04 to 10:24 talk. The open gaps are built in the sandbox as Claude's recommendations, marked [R] there, to go through.

Marks: **[held]** agreed with Dan; **[proposed]** Claude's fill-in, to go through; **[open]** a choice still to make, with Claude's recommendation.

## 1. What is held (Dan, 2026-12-09 09:38 to 09:51)

- **[held] Fable's block model** (Dan's review with Fable, 09:38), on Part B's vocabulary:
  - One **check** block with one dropdown: `ensure`, `verify`, `wait until`, `wait for`. `if` is the same layout plus a body.
  - One **repeat** block: `N times`, `until`, `while`.
  - The **`every` / `any` / `no`** block holds the description; what it holds narrows. What joins on its right is said about that same set, as a comma list: `every Row is disabled, is red, click them`.
  - **`for` has no block:** the quantifier block prints it when it has a body.
  - **The claim pops out** onto the right of the block; an empty claim reads `exists`.
  - One **context** block with a dropdown: `in`, `near`, `before`, `after`, `between`.
  - **Actions:** one block per slot layout; verbs that work the same way share a dropdown, so a new verb is a new entry.
  - **Words:** Part B's vocabulary, unchanged. No `whose`.
- **[held] Rules agreed with Fable:**
  - One block per slot layout; every word sharing the layout is a dropdown entry.
  - A word with no meaning of its own in a position (`for`, `and` between tests) is printed by the block, never built.
  - Inside a quantifier narrows; after it is judged. In `Row with every Cell checked`, `checked` must hold for all of that Row's Cells; a state that only narrows goes in front (`every checked Cell`).
  - Each part of a comma list applies to the whole set, not to what the previous part left.
- **[held] `where` is not part of the sentence grammar** (09:40): it stays a definition step of its own under a step, as locked in batch 17. The same goes for `run scenario` and `run flow`.
- **[held] `of` and `with` are inverses** (09:44): one relationship between a whole and a part or an associated thing, read in two directions. `the Label of the Textbox` and `the Textbox with a Label` name the same link. Each type defines what the link means, with "inside" as the default. `in` stays plain containment.
- **[held] Exactly-one is run-time behaviour** (09:46), out of the grammar review.
- **[held] Lists by chaining** (09:47 to 09:48):
  - Two pieces of the same kind side by side make a list, and no list block is needed.
  - `and` prints before the last item; a dropdown switches it to `or`. This is the locked "last joining word decides" rule.
  - Precedence comes first: a value right before a type binds as one unit, so `"Save" Button` is one item and `"Save" Button and "Cancel" Button` is a list of two.
- **[held] The plus sign offers every legal join** (09:51): on any piece, the plus offers what may legally come on that side, adding to a list included. Pressing Enter on a piece adds a list sibling. Dropping a piece where it cannot legally go is refused, or rewritten into the legal form (section 3).

## 2. The kinds of piece (the typing discipline)

Each piece has a kind; a slot accepts kinds, and a join produces a kind. This is what makes an illegal combination impossible to build.

| Kind | Examples | Produces |
| --- | --- | --- |
| **Thing** | `Row`, `Rows`, `"Save" Button`, `it` | a set |
| **Value** | `"Paid"`, `5`, `/\d+/`, `{{x}}` | a value |
| **Value type** | `number`, `count`, `content`, `times`, `seconds` | a value (reads its left side) |
| **State** | `checked`, `visible`, `empty` | a filter (one side) |
| **Coupling** | `containing`, `equals`, `with`, `of`, `near`, `before`, `after`, `between`, `greater than` | a filter (two sides) |
| **Position** | `2nd`, `last`, `1st to 3rd`, `every 2nd`; `#2` | a set (wraps a Thing); a pick |
| **Count** | `3`, `at least 2` | binds to the Thing after it |
| **Quantifier block** | `every`, `any`, `no` | a judged set (holds a description; has a right-side list and an optional body) |
| **Check block** | `ensure`, `verify`, `wait until`, `wait for`; `if` | a step (holds a description; claim on the right) |
| **Action block** | one per slot layout (section 4) | a step |
| **Repeat block** | `N times`, `until`, `while` | a step with a body |
| **Context block** | `in`, `near`, `before`, `after`, `between` | frames what follows |

## 3. Join rules

**Precedence first:** a value right before a Thing or a value type binds first, as one unit.

| On the left | On the right | Result |
| --- | --- | --- |
| Value, Count, State (front), Position | Thing | names, counts, narrows or wraps that Thing |
| Thing | State | the state after the Thing, printed `that is …` (`that are …` for a plural) |
| Thing | Coupling | a filter on the Thing; the Coupling's object follows it |
| Coupling | Thing or Value (or a list of them) | the object |
| Thing | `#n` | a pick first; what follows filters the pick |
| Thing or Value | Value type | reads it as that type (`Rows count`, `Price number`) |
| a piece | a piece of the same kind | a list; `and` printed before the last item, switchable to `or` |
| Coupling or State | Coupling or State on the same Thing | both filter that Thing; `and` printed between them (it climbs back to the Thing, batch 19) |
| Quantifier or check block | Claim (State or Coupling), Action | the right-side list, judged or done on the set |

**Refused or rewritten:**

| Dropping | What happens |
| --- | --- |
| a verb on a verb, for example `save` after `click` | **[proposed]** a new phrase: the blocks print a comma, and the new verb's object slot starts as `it` (a dropdown pill that can be changed to any Thing): `click the Button, save it as "x"` |
| a Value on a Value with a value type between them, or anything inside a bound unit | refused; the two stay one unit |
| a second Position on a Position | refused (one ordinal, never two stacked) |
| a quantifier into a second slot of the same verb | refused: one quantified slot per step |
| a Thing beside a Value, as a list | refused: a list holds one kind |

**The claim slot:**
- **[held]** The claim pops out onto the block's right.
- **[held, gap 2]** Only the subject's own last piece pops out; nested pieces stay put; no placeable `exists`.

**Printed, never built:**
- `for` (a quantifier block with a body);
- `and` / `or` in lists and between filters;
- list commas;
- `that is` / `that are` after a pick or a noun;
- the claim forms and the plural agreement;
- `exists` in an empty claim;
- `is not` / `does not` before a negated claim.

**`not`:** **[proposed]** a toggle on a State or Coupling piece, not a block. It prints `not`, `that is not`, `is not` or `does not` by position.

## 4. The blocks

| Block | Layout | Dropdown entries |
| --- | --- | --- |
| Check | `[verb] [description] [claim]` | `ensure`, `verify`, `wait until`, `wait for` |
| If | check layout plus a body | `if` (**[proposed]**: `else` as an optional second body) |
| Quantifier | `[every / any / no] [description] [right-side list]`, optional body | prints `for` when it has a body; **[held]** `as "name"` field |
| Repeat | `repeat [N times / until / while] [slot] [limits]`, body | slot: a number for times, a claim for until/while |
| Context | `[in / near / before / after] [Thing]`, body | `between` takes a list of exactly two (**[proposed]**) |
| Action: one thing | `[verb] [Thing]` | `click`, `double click`, `right click`, `hover over`, `check`, `uncheck`, `clear`, `focus` |
| Action: value into a thing | `[verb] [Value] in [Thing]` | `enter`, `type`, `append` |
| Action: value from a thing | `[verb] [Value] from [Thing]` | `select` |
| Action: thing to thing | `[verb] [Thing] to [Thing]` | `drag` |
| Action: save | `save [Thing or Value] as ["key"]` | `save` (with `as mask`, `as raw`) |
| Action: key | `press [key]` | `press` |
| Action: no slot | `[verb]` | `wait N seconds` (duration slot), `pause`, `go back`, `refresh` (**[open]**) |

## 5. The plus sign and the keyboard

- **The plus on a piece's right** lists exactly the legal right-hand joins from section 3 for that piece: on a Thing, a State, a Coupling, `#n`, a value type, or another Thing (a list). Picking one inserts it.
- **The plus on a piece's left** lists the legal left-hand joins: on a Thing, a Value (its name), a Count, a State, a Position, a Quantifier.
- **Enter on a selected piece** adds a sibling of the same kind: a list.
- **[proposed] Backspace on an empty piece** removes it, and the chain closes up.
- **[proposed] Dropping** shows the join's printed words, `and`, `that is`, a comma or `it`, as a ghost before release, so what will happen is visible.

## 6. Layout: no gaps by design

- **[proposed] One geometry for every join:** each pill has the same tab and notch, at the same height from its top. A wrapper's inner row starts at a fixed inset, and its right edge uses the same tab.
- **[proposed] The chain reflows after every change:** after a drop, a removal or a claim moving, the whole chain is laid out again from its first piece. Positions are recomputed, never nudged. Blockly's "bump" of disconnected blocks is turned off during the claim move, which is where the gaps in v8 come from (to confirm in v8's code when building).
- **[proposed] A wrapper sizes to its contents** plus the fixed inset, never stretched.
- **[proposed] Movement:** a piece moving between the set and the claim slides (about 150 ms, or none with reduced motion) and keeps its glow. Nothing else moves except what has to reflow.
- **[proposed] Shape shows the kind** (section 2), so what fits is visible before dropping:
  - Things: rounded;
  - Values: pill with quote marks;
  - States and Couplings: flat sides;
  - wrappers: a bracketed outline;
  - blocks: square-cornered.

## 7. Open gaps, one at a time (each with Claude's recommendation)

1. **[held, Dan 09:55] A comma list runs member by member,** as English reads it: `ensure every Row is enabled, click them` goes to each Row, checks it, clicks it, then the next. The quantifier on the left sets the context; the list is done for each member. To check them all first, write two sentences (`ensure every Row is enabled, then click every Row`). Each part still applies to the member, never to what a previous part left. **Guiding principle (held): the grammar follows how the sentence reads in English; the order and efficiency of the work is the writer's choice, never re-planned by the engine.** (Claude's part-by-part recommendation was not taken.)
2. **[held, Dan 09:58] Only the subject's own last piece pops out.** In a check, the last state or coupling word at the subject's level becomes the claim (`every Checkbox is checked`: `every` is at the top, so `checked` applies to each one). A piece nested inside a coupling word's object stays put (`verify the Row with every Cell checked`: `checked` belongs to the Cells in each Row). No placeable `exists` block: with nothing to claim, the block only prints a faded `exists` (the set is not empty).
- **[held, Dan 10:24] `or` lists belong to checks and conditions; actions offer only `and`.** `A is less than B, C and D` must beat all three; `A is less than B, C or D`, any one. After an action (`click any …`) a list means each item that is there, so the block offers no `or`.
- **[held, Dan 10:29] Lists in text need no commas or brackets:** items are separated by spaces, with `and` or `or` before the last (as locked for values: `"B" "C" or "D"`). An item with a space in it is wrapped in single quotes (`'Column Header Cell'`, `'"John's orders" Cell'`): inside single quotes a space never separates items. A single quote inside double quotes is just a character (an apostrophe), never a delimiter, so nothing is escaped. Single quotes keep their one job: they wrap an entity (as with `'{{x}}'` slots).
- **[locked 10:30] Talked through 10:04 to 10:24:** `exists` is not a claim (every member exists), so the faded `exists` goes, and an empty set is only the quantifier's empty-set rule; checks use `some`, `all`, `no` as ordinary query words that work anywhere (`Row with some Cells containing "A"`), with no special dropdown on the check block; actions and loops use `every` and `any` (`click some …` is too vague); `click any Checkbox` means each one that exists, none does nothing, and `click Checkbox` means one; loops back as their own `for every` / `for any` block; no `that exist` wording.
3. **A verb dropped on a verb:** a new phrase with a comma and `it` in the new verb's slot (section 3)? Recommendation: yes.
4. **`not` as a toggle on a filter** rather than a block? Recommendation: yes.
5. **`between`** takes a list of exactly two? Recommendation: yes.
6. **Limit words:** `or 3 minutes or 5 times` overloads `or`. Recommendation: `for up to 3 minutes` and `at most 5 times`; `within` sounds like a requirement that fails.
7. **`refresh`:** keep it if it means reloading the page. Recommendation: keep.
8. **`else` on the if block** as an optional second body. Recommendation: yes, as built today.
9. **A template takes the type of its slot.** Recommendation: yes; a bare `{{x}}` stays untyped (it is spliced in before reading).
10. **`in each`** for per-member positions. Recommendation: no; `the 2nd Cell in every Row` already says it.
11. **The shapes and the layout model** of section 6. Recommendation: as written.

### Held in the voice talk with Dan, 2026-12-09 11:05 to 13:20 (chat `review-1209`; **locked 14:23 as batch 30**, with the holds in `grammar-ambiguities.md`)

Scope is the sandbox and the grammar; how the app does it is compared afterwards (Dan).

- **R3, joining lines:** a line ending in `,`, `;` or `->` joins the next line, and the two are read as one sentence, so `it` reaches back by the ordinary rule (batch 26), with no special case. Comma and semicolon are both phrase separators; they differ only in settings such as the pause between them.
- **R3, an empty slot:** `Active Element` is a built-in element type (browser and desktop alike), written out (`enter "A" in the Active Element`) or filled in implicitly. Each verb's definition may give a default for its empty slot (a global default, overridden through the usual inherited scope): typing → Active Element, `close` → the current window, `refresh` → the current page or app. With no default, the slot shows an open notch and the step cannot run until something legal goes in.
- **R4 held:** `ensure` stops on failure, `verify` records it and goes on; a description of the words' meaning only (overridable), the check block unchanged.
- **R5 held:** `between` takes exactly two.
- **R6 changed:** limits are ordinary conditions in the same list, no special words: `repeat until the Case ID is visible or 3 minutes or 5 times`. The grammar describes the flow neutrally and builds in no idea of failure; the step reports which item ended it. Principle behind it (Dan): a new word only needs a category, and every join and embedding follows from that category's rules, with no special cases.
- **R7 changed:** `refresh` (like `close`) is not an exception but a built-in definition, the browser profile's reloading the page, overridable; see the empty-slot default above.
- **R8 held:** `else` on `if`, in two forms: nested (`if X:` … `else if Y:` … `else:`) and inline on one line (`if X, click A, else if Y, click B, else click C`). The colon only decides whether the condition's subject is handed down as `it`; which branch runs always applies to what is nested.
- **R9 held, widened into a template block:** a template is its own block, like a variable. It can be declared as any kind (verb, context, value, element type, coupling…) and narrowed (tick the verbs allowed, a regex, a list of quoted strings); declared, it joins and is checked like that kind, so a sentence with a placeholder is still checked. The declaration lives in the key's definition (beside masking). The text form gets a separator (maybe `::`), to settle later. Builds on the locked `'Category: {{x}}'`; a lowercase category is a value type.
- **Complete sentences as pills (held):** a complete sentence (a check, an action, a phrase, a flow) can be dragged into a slot and shows as a pill; fragments cannot. As a condition: `any` is always true; `every` on none throws like any error; only `try` turns an error into false. `try` works like `if` (no error = true, error suppressed = false) and chains (`try …, else try …, else …`); on its own it runs the step and swallows the error.
- **R10 held:** no `in each`.
- **Minimal parentheses (held, Dan: "definitely hold that"):** the blocks add parentheses only where the text would otherwise read differently, at any depth, by one rule from the nesting (a coupling word's object that has its own `and` between filters), with a write-then-read-back check; nowhere else.
- **Everything is a filter (held):** a claim is the same filter applied after the pick; a check is false when nothing is left. `the` means one, the first match by default (more than one is run-time behaviour); the subject's dropdown offers the / some / all / no. A trailing claim judges the main subject however deep the description; a filter in front or after `that is` attaches to the nearest thing.
- **Printed forms (held):** a state has three forms (`checked Checkbox`, `that is checked`, `is checked`), a coupling word two (`containing`, `contains`), plus plural agreement and `not` forms, all from the dictionary (batch 20). An ordinal is one block; the blocks print `the 2nd Row containing …` when what follows is inside its wrapper and `Row #2 …` when it is outside (first, last, from last and ranges alike).
- **`immediately` modifier (held):** on above, below, before, after, left of, right of: relatively close, with no visible text or control in between; decorations, borders, outlines and wrapping containers do not count. That is the default definition, overridable.
- **Not held:** `under` against `below`, `next to` against `near`; the step text block; R11; single quotes only inside lists; `not` as a switch. Further ambiguities to close: `docs/research/grammar-ambiguities.md`.

## 8. Building it

**Built 2026-12-09 11:10 (Dan 10:30: build it with the recommendations, then go through them):** `sandbox/grammar/index.html` v9, published to the same artifact. Checked in a browser: every example reads as intended, illegal joins are refused (every/any in a check, some/all first in an action, #N after a coupling word, a thing as a claim), the + menus offer only legal joins, Delete closes the chain, Enter adds a list item, the claim moves in and out, and every join in a chain overlaps by exactly the tab (no gaps). Recommendations still to go through: R3 to R11, single quotes only inside lists, `not` as a switch.

### Original plan

- The sandbox only: `sandbox/grammar/index.html` becomes v9, with v8 kept as `v8.html`.
- The typing table drives the plus menus, the drop checks and the printed words, from one place.
- Each example from v8 rebuilt in the new blocks.
- A test page runs every join rule and round-trips text to blocks and back.
- Published to the same artifact.
