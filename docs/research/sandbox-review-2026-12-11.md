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

1. **`if able to` holds its step in a nested box.** Batch 30: a complete step drops into a slot as a pill. To build: a pill slot that takes one whole step.
2. **Type bubbles** (batch 37): a slot that needs one type shows that type's bubble (enter's value slot once the target is a Date textbox); the ambiguity pop-up; one side of a comparison setting the other (a colour on the left of `equals` brings a colour bubble). Not built.
3. **Saved queries** (batch 37): `query` is in the value-type menu, but `save … as query x` is not built.
4. **A plural in a check** prints `all` in the text (batch 31), but the block shows no all / some / no drop-down.
5. **The slot inside a position** has no hint of what goes there (the thing being counted). Batch 32 allows a faint placeholder; Claude's suggestion: a placeholder reading "a thing".
6. **Menu organisation** (Relations split dropped; "Measures", step rows) is parked for the end, as Dan asked.
7. Dan saw a × remove a whole block. Not reproduced: a × on an empty position removes the position (there is nothing inside to keep). To check with Dan which block it was.
