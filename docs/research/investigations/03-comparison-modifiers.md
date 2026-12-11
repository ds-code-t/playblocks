# Investigation 3: Comparison modifiers: the set, and how they are named

Status: findings written 2026-12-11 16:50 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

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

Written 2026-12-11 16:50 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and nothing was built or changed.

### Short answer

- **One pattern:** the word `ignoring`, after the object, followed by a list of things to ignore: `contains "save" ignoring case and punctuation`. Every loosening is one more item in that list. No modifier has another shape.
- **Ship four items:** `case`, `spaces`, `punctuation`, `accents`. The clean-up that is on by default gets a name too (`spacing` is proposed), so it is a definition like the rest.
- **The strict direction is `exactly`**, the word that already means "tolerance zero" (batch 36). On text it means nothing is ignored, not even spacing.
- **Each item is a cleaner: text in, text out, run on both sides before the comparison word.** That is what lets a list combine, and it is the mechanism batch 33 already locked as "format for comparison". It changes batch 17's wording, where a modifier is a flow that returns true or false (decision 1).
- **`whole word` is not a modifier.** It does not ignore anything; it changes what `contains` looks for. A pattern does it today (`matching /\bcat\b/`).

### 1. The model: two things a step can say about a comparison

Every comparison already runs in two stages (batch 33, "format for comparison" and "tolerance"; "one rule for every comparison"):

1. **Clean both sides.** The value's type has a list of things to ignore. For text the list is the default clean-up: leading and trailing spaces, runs of spaces, unusual spaces.
2. **Compare, within a tolerance.** Zero for text and other exact types; a band for numbers, times, colours.

A step can change each stage, and that is all a comparison modifier is:

| Stage | Looser | Stricter |
| --- | --- | --- |
| what is ignored | `ignoring <list>` adds items | `exactly` empties the list |
| how close is close enough | `about`, `within N` | `exactly` sets it to zero |

So `exactly` has one meaning on every type: nothing is forgiven. This gives four ways to write a text comparison, and they are the four match modes locked on 2026-12-03 and still in the application (`src/describe/match.ts`), which were lost when quote styles were replaced by modifiers (batch 17 shipped only `ignoring case`):

| Written | Ignored | The 2026-12-03 mode |
| --- | --- | --- |
| `equals exactly "Save"` | nothing | exact (backticks) |
| `equals "Save"` | spacing | normal |
| `equals "save" ignoring case` | spacing, case | ignore case (single quotes) |
| `equals "City" ignoring punctuation and spaces` | spacing, punctuation, spaces | letters only (tildes), with one difference below |

`exactly` and `ignoring` can be used together: `exactly "Save" ignoring case` means "as written, except for case". That also covers a project whose default list is looser than PlayBlocks' (a profile that ignores case everywhere): one step can start from nothing with `exactly` and add back only what it wants.

### 2. The items to ship

| Item | Both sides are compared after | Example that then matches |
| --- | --- | --- |
| `spacing` (on by default, not written) | trimming the ends, turning runs of spaces and unusual spaces into one space | `"Save"` and `"  Save "` |
| `case` | lower-casing | `"Save"` and `"SAVE"` |
| `spaces` | removing every space | `"Jo Ann"` and `"JoAnn"` |
| `punctuation` | removing punctuation and symbols | `"City"` and `"City:"`, `"e-mail"` and `"email"` |
| `accents` | removing accent marks | `"José"` and `"Jose"` |

- **Names** follow the value-type naming rule: lowercase, one word or dashed. One-word names keep the list free of single quotes (batch 31's list rule).
- **A project adds an item as one row:** a name and a small flow that returns the cleaned text. Examples a project might add: `digits`, `typography` (curly quotes and long dashes), `html`.
- **Other value types can have items of their own**, by the same rule: a date-time might define `time` (`equals {{due}} ignoring time`), money might define `currency`. An item belongs to a value type, so the menu offers only the items of the type being compared (principle 24).
- **Not shipped:** `whole word` (not an item, see above), and `digits` (dropping digits makes different numbers equal, see the experiment).

### 3. What the experiment showed

A read-only script, with the five cleaners above, on 24 awkward texts (accents in both Unicode forms, `İstanbul`, `Straße`, a ligature, curly quotes, a non-breaking space, phone and money formats):

- **The order the items are written in never changes the result:** 0 differences in 264 cases (every set of two or more items, every order, every text). So `ignoring case and punctuation` and `ignoring punctuation and case` are the same, as "and" promises.
- **The default clean-up must run last, after the items.** With it run first only, `"a - b"` and `"a b"` do not match under `ignoring punctuation` (removing the dash leaves two spaces). Run again at the end, they match.
- **True/false flows cannot be listed.** `"SAVE:"` against `"save"`: `ignoring case` alone says no, `ignoring punctuation` alone says no, and there is no way to combine two answers into "yes". As cleaners run one after the other, they say yes.
- **The old letters-only mode dropped digits too.** `"Total 5"` matched `"Total 6"`, and `"(555) 123-4567"` became empty text. `ignoring punctuation and spaces` keeps digits, so it is the safer successor.

### 4. Where they apply

- **Every comparison word whose right side is text:** `equals`, `is` with a value (the 10:06 hold), `contains`, `starting with`, `ending with`, `labelled`. In both forms, filter and claim.
- **`matching`:** the items clean the text being tested; the pattern is taken as written. `case` also makes the pattern itself ignore case.
- **A list on the right side:** the modifier covers the whole comparison, every item of the list (`equals "Open" "Done" or "Closed" ignoring case`).
- **The name in front of a type:** through the `labelled` form (next section), or for a whole type or profile by overriding the name match (the 11:15 hold).
- **Not offered** when the right side is an element (`Row contains a Cell`) or a value with no such items (a number, a colour).
- **As a setting:** the list that is on by default is a definition, so by principle 18 it can be set on any block (a flow, a test, the master block) and inherited below. No extra mechanism.

### 5. In the blocks and in the text

- **Text:** after the object, as built today: `the Heading containing "welcome" ignoring case`. With a tolerance too, the tolerance comes first (`… within 2 ignoring …`); both together are rare.
- **Blocks:** one added part on the relation block, from its plus (the "+ adds, × takes away" hold, 01:54). It shows `ignoring` and the chosen items; picking items is ticking them in one menu, so the writer never builds the list by hand. Its × takes the whole part off.
- **`exactly`** stays where it is, on the value's closeness drop-down (exactly, about, within), so nothing new is drawn.
- **The name match switches form by itself** (the 11:22 hold), for either modifier: `the "Save" Button` becomes `the Button labelled "save" ignoring case`, or `the Button labelled exactly "Save"`. Taking the option off brings the short form back.
- **In typed text** the list ends at the first word that is not an item, so `… ignoring case and containing "B"` reads as a new filter. Item names go through the usual clash check for new words.

### 6. Modifiers against value types

The line in the question holds, and the model above explains it. A cleaner makes a temporary form for one comparison and the value keeps what was written (batch 33). Pulling something out to keep or use (the digits of `Order #A-1234`) makes a new value, so it is a conversion by a value type or a lenient variant: `{{order}} digits equals 1234`. A quick test: if the result is ever shown, saved or typed somewhere, it is a value type; if it only decides a yes or no, it is an item for `ignoring`.

### 7. Where this sits in the category breakdown (item 1)

- `ignoring`, `exactly`, `about`, `within N` and `not` are **modifiers** (item 1, kind 6). The modifier table that item 1 asks for has one row for each, saying which relations take it.
- The things ignored are not words of the grammar. They are **definitions that belong to a value type**, in the same family as recognise, convert and generate (item 4, behaviour members). A new one is a row in its type's definition.
- The list after `ignoring` is an ordinary list whose joiner is always `and`.

### 8. Smaller things found

- **Two default clean-ups in the code.** `src/describe/match.ts` also treats the two Unicode forms of a letter such as é as one, and has a rule for line breaks; `src/lexicon/evaluate.ts` (the newer engine) only tidies spaces. The default should be defined once, as the `spacing` item, and say whether it includes the Unicode step. Recommended: yes, since a person cannot see the difference.
- **`punctuation` and symbols.** The proposal removes symbols too (`$`, `%`, `+`), so `"$5"` matches `"5"`. If that is too loose, `symbols` becomes a separate item.

### 9. For Dan to decide

1. **`ignoring` plus a list of items, each a cleaner.** Recommended. It changes batch 17's "a modifier is a flow that returns true or false"; a project that truly needs its own yes-or-no test overrides the comparison word, which is already possible.
2. **The shipped items:** `case`, `spaces`, `punctuation`, `accents`.
3. **`exactly` as the strict direction on text** (nothing ignored, not even spacing).
4. **The name of the default clean-up** (`spacing` is proposed), and whether it includes treating the two Unicode forms of a letter as one.
5. **`whole word`:** leave to a pattern, or add a relation for it later. Not a modifier either way.
6. **Does `punctuation` include symbols?**
