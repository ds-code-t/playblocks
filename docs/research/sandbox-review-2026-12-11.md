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
