# Investigation 3: Comparison modifiers: the set, and how they are named

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then docs/research/lexicon.md, "Quote styles and comparison modifiers"; design.md, comparison rules (batch 36).

## The question

(Dan, voice, 2026-12-11 11:24)
- **Today** (lexicon, "Quote styles and comparison modifiers", locked in batch 3):
  - How a comparison is done is a modifier chosen beside the comparison word, never a quote style.
  - Each modifier is a definition (a small flow returning true or false) that shows up in the drop-down once defined; profiles define their own and override the defaults.
  - The default, when none is given, is whitespace-normalised and case-sensitive.
  - PlayBlocks ships one modifier, `ignoring case`.
- **To investigate:**
  - Which modifiers should ship: ignoring case, ignoring spaces or punctuation, ignoring accents (Unicode normalising), whole word …
  - One naming pattern for all of them: `ignoring …` reads best after the object (`contains "save" ignoring case`), against `case-insensitive` or similar. Whatever pattern is chosen, every modifier follows it.
  - Where they apply: every text comparison word (contains, equals, starting with, ending with, matching, labelled), and the name match through an override.
  - How they show in the blocks and when the text switches to the explicit `labelled` form.
  - **`ignoring` as one word that takes a list** (Dan, 11:30): `ignoring case and punctuation`. Each item loosens the match further, so the items are joined by `and`. How this sits in the category breakdown (item 1) is part of the question.
  - **The opposite direction:** a way to make matching stricter than the default. One option is reusing `exactly` (already "tolerance zero"), so that `equals exactly` also switches off the whitespace clean-up.
  - **The split between modifiers and value types:** a modifier only changes how two things are compared, and neither value changes. Pulling something out of text (the digits in `Order #A-1234`, a number written with dashes) is reading a value, so it belongs to a value type: a lenient variant whose recognise rule takes what it needs and ignores the rest instead of failing.

## Output

The modifier set to ship, one naming pattern, where each applies, how they show in the blocks, and the strict direction. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)
