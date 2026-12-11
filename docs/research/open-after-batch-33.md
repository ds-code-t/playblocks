# Open after batch 33: to go over with Dan

Saved 2026-12-10 19:44 (chat `review-1209`) at Dan's request ("I also [want] everything you said in this message later"). Nothing here is held or locked.

## 1. The fields of a value type (Claude's proposal, 19:12)

**Locked in batch 37 at 01:01; held (Dan, voice, 2026-12-11 00:18), to go into batch 37 when the batch is done.** The split below stands: required are name, recognise (the pattern that finds the value in text) and, for variants, maps-to-parent; everything else is optional with defaults. Every type also has the four members (original, text, content, value) with defaults, so none of them needs defining. Two optional fields are added: a short description (for menus and tooltips) and example values (documentation that also serves as built-in tests for the recognise rule).

Note: the "normal form" below was later named **format for comparison** and locked in batch 33; this list keeps the earlier wording.

**Mandatory:**
- **Name:** lowercase, one word or joined with dashes.
- **Recognise:** what counts as this type, as a regex, a list, or "anything" for text.
- **Maps to parent:** variants only. How it converts to the parent's form and back.

**Optional, with an implicit default:**
- **Normal form** (now "format for comparison"): its meaning, used for comparing. Default: the value as written.
- **Tolerance:** default zero, meaning exact.
- **Converts from:** default: text, through recognise and normal form.
- **Converts to text:** default: the value as written.
- **Order:** whether "greater than" and "less than" make sense. Default: no. Numbers, dates and money would say yes; a state or an ID wouldn't, so "greater than" is refused for them by the grammar.
- **Word meanings:** equals, contains and so on. Default: compare the normal forms, within tolerance.
- **Entry:** how you type it. Default: a plain field, or a drop-down if recognise is a list.
- **Default literal:** default: empty, or the first item if it's a list.
- **Tags:** default: none.

So the smallest possible value type is just a name and a recognise rule; everything else falls back to defaults.

Question for Dan: hold this mandatory / optional split?

## 2. Calling value-type variants "formats" (Claude's proposal, 19:40; Dan asked for a review). Resolved 2026-12-10 ~19:55: "variant" stays the one name; formats are variants; "formats" is only a menu hint (held).

The proposal: for value types, variants are called "formats" (hex, RGB, ISO date, on-off are ways of writing the same data); "format as" is a conversion to that format. Element types keep "variants". Same mechanism under both names.

Claude's review:
- **For:** "format" is the plain word people use for hex or ISO dates, and "{{d}} US-date" reads naturally as "format it as a US date".
- **Against, 1:** it gives one mechanism two names, which goes against batch 31's "one name per thing".
- **Against, 2:** not every value-type variant is only a way of writing. Integer versus decimal, or minute-time versus time, differ in tolerance and meaning, not just in how they are written, so "format" would be wrong for them.
- **Suggestion:** keep the single name "variant" everywhere. In the menus, a value type's variants can carry the hint "formats" where that is all they are (colour, date), so the plain word still appears without a second mechanism name.
- Also to settle: the comparison slot is locked as "format for comparison"; the 19:38 voice reply called it "compare as" by mistake, so the locked name stands unless Dan changes it. If "format" becomes the name for writing a value into a field (a date Textbox's format), the comparison slot's name may need another look to avoid two meanings of "format".

## 3. Still open from the menu tree

- ~~Split Relations into Text, Placement and Other?~~ Dropped (Dan, voice, 2026-12-11 00:25): the menu already shows only the words that fit the left side. Menu organisation, the cosmetic side, is left to the end.
- The name "Measures" for count of / matches of. Parked for the end with the rest of menu organisation (Dan, voice, 2026-12-11 00:26): organisation only, no change to how anything works.
- The step rows: Checks, Conditions, Cleanup, Actions, Logs, Loops, Context. Parked for the end with the rest of menu organisation (Dan, voice, 2026-12-11 00:26): organisation only, no change to how anything works.

## 4. Also open at the end of 2026-12-10 (Dan: "hold on to everything else we're talking about")

- **Conversion on the type or on the element?** For a date Textbox that needs a certain format: Claude's suggestion is that the conversion lives on the date type (its variants, such as US-date) and the element only says which variant it wants, so "enter" converts to that. Not discussed to the end.
  - **Locked in batch 37 at 01:01; held (Dan, voice, 2026-12-11 00:42), for batch 37 when done.**
    - Date formats are variants of date (US date, European date, ISO date and so on), each a value type of its own with the required mapping to date. A handful of common ones ship; anyone can add more.
    - An element type such as Date textbox (a variant of Textbox) declares its entry as a named value type (say US date). Enter keeps its default, which every Textbox inherits; Date textbox may override enter for itself (element override beats profile default, as locked). The type may also read clues from the real box (a standard HTML date input takes ISO; a placeholder like "MM/DD/YYYY" or a pattern attribute) and fall back to its declared variant; on desktop apps the declared variant matters more.
    - In the editor, as soon as enter's target is a Date textbox, its value slot shows a date bubble embedded in it, which cannot be dragged out, and the raw value or reference goes inside it. A value filled in first is wrapped when the target arrives. The bubble shows the slot's interface.
    - The bubble's drop-down says how to read the input (which date variant it is written in, such as Unix milliseconds); the format the box wants stays set by the element. Plain date is too vague to read raw text, but each variant maps to date, so the route is clear: raw value, to the chosen variant, to date, to what the box wants.
    - Raw values and references are their own bubbles that can be dragged. Dropped into a slot that wants another type: if only one reading fits, it is wrapped automatically, with a small badge; if several fit (a number as a plain number or Unix milliseconds; 01/02), the bubble flags it and offers only the ones that fit. The choice is written into the block as the type word after the value (`x unix-ms`), as if typed.
- **Locked in batch 37 at 01:01; held (Dan, voice, 2026-12-11 00:49), for batch 37 when done: operations branch on what fills each side.**
  - Element types are types too, with the same members. Where a slot really wants a value (`Total label is greater than 5`), an element converts like anything else, by default through its text member; an element type may override that (a Dropdown giving its selected option). Elements are read fresh from the page each time, not cached.
  - The left side owns the operation (as locked). The global definition, such as `contains`, lives in the top profile and branches on tags: two DOM elements check whether one sits inside the other (`Row contains Cell` is containment, not text); a value on the right checks the text (`Row contains "Total"`). Any element type may override it.
  - A slot's restriction says only what is allowed; the branch picks the logic from what is dropped in. When both are allowed, the slot stays open.
  - Restrictions can depend on the other side: once one side is filled, the matching branch sets the other slot. If it allows one type, that type's bubble appears (a colour on the left of `equals` brings a colour bubble with its variants: name, hex, RGB); if several, the slot stays open. Operations a type cannot do are not offered (`greater than` for colour, which defines no order). The same mechanism puts the date bubble in enter's value slot when the target is a Date textbox.
- **Parse before resolve** (Claude's answer at 20:41, to confirm): each step is parsed into its structure before any reference resolves, and a resolved value is only ever dropped into its slot, never read again as syntax. So an empty reference can never create a double colon or split a sentence, without special hidden characters.
  - **Locked in batch 37 at 01:01; held (Dan, voice, 2026-12-11 00:59), for batch 37 when done.** Parse before resolve is not a choice: in the blocks the structure is fixed before anything runs. Typed placeholders let the editor know the branch and the other slot's needs without knowing the value.
  - Strict typing where values come in: a reference that must be a certain type fails at that reference, at run time, instead of being quietly coerced and breaking later; conversions happen only where a slot asks for one.
  - A reference holds an object (a found Row), not words, so nothing is pasted into the sentence: `third Row` saved in x and used under a Row bubble never becomes "third Row Row". The bubble's type label only says what the slot needs and checks it at run time.
  - Dragging a reference into a slot that wants an element (click's hole) wraps it in an element bubble whose drop-down lists the element types that slot accepts (Button, Link), the same way raw text dropped where a date is wanted gets a date bubble. So type words rarely need typing by hand. "clickable" is a tag, not a type.
  - Saved query: a new lowercase value type, `query`. `save third Row with a red cell as query x` keeps the search's structure, not its text and not a found element; `x query` is the type word after the value, as always (it may be narrowed later, such as a query that must find Rows). Used wherever an element is needed, it searches fresh each time, as if the search were written there, and fails the same way if nothing matches; it works even if the row did not exist when it was saved. Stored as structure, it stays safe under parse before resolve. In blocks it shows as a dashed bubble.
  - A Row bubble over a reference: if x holds a found element, it checks that it is a Row; if x holds a query, it checks that the query searches for Rows, then runs it and uses the result. Either way the bubble promises the grammar "a Row goes here".
  - Settled 01:01 (locked): one general lowercase `element` type, no lowercase twins.
- **Items 1 and 3 above** (the value-type field split, Relations, Measures, step rows).
- **Build in the sandbox:** batches 33, 34 and 35 are not built yet; the profile editor still shows "builds on".

## 5. Open after the sandbox build (Dan, voice, 2026-12-11 01:03)

- **An `action` value type**, held as the item for after the build: a reference that holds a step, like a saved query but run when used.
- **Bare template references as placeholders for a verb and other kinds**: how they fit the grammar and how they look in the blocks. Related, already in the design: R9, widened ("a template is its own block, declarable as any kind (verb, context, value, element type, coupling…) and narrowable"), and parse before resolve (a resolved value is never read as grammar).
