# Investigation 2: `label` and `name`: do we need both?

Status: findings written 2026-12-11 16:40 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md: name match (11:15), `labelled`, the 16:01 hold (name slot is plain text; text words read the label); item 8.

## The question

(Dan, voice, 2026-12-11 11:12)
- **Today:** both are members. On the web, `name` would be the accessible name and `label` the visible label text. For most DOM elements the accessible name is what a person reads (a button's text, a link's text, an input's label; never a URL), so the two usually give the same thing.
- **Option to weigh:** keep both, with `name` defaulting to `label` and either one overridable per type or profile. Since 11:22 the name match and `labelled` read `label`, so the question is whether `name` earns a place of its own.
- **Also to settle — which members every type must have, and whether each must have a value.** The four with defaults on every type are `original`, `text`, `content` and `value`. `original` cannot be overridden, and `value` falls back to `original`. `label`, `name` and `attribute` are optional members a type defines when it has them.
- **Related:** a name in front of a type (`"Save" Button`) matches the type's name sources (label, accessible name, visible text …), while `contains`, `starting with` and `ending with` read the text member. Since 11:15 that comparison is the "name match" definition block (`docs/design.md`); making it ignore case is an override of that block. Whether an inline form is also wanted is still open.

## Changed since it was written

Since 16:01 the name slot and the text words (matching, containing, starting with, ending with) read the label. Item 8 proposes that only `original` is stored and text/value/content are conversions; settle `label` and `name` inside that model.

## Output

A recommendation: keep or drop `name`, and the final list of members every type has, consistent with item 8. Write it under "Findings" below, with the date and the chat name.

## Findings

Written 2026-12-11 16:40 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and nothing was built or changed.

### Short answer

- **Drop `name` as a shipped member. Keep `label` as the one word for "what this thing is called".**
- **The members every type has** are `original`, `text`, `value` and `content`. Every element type also has `label`, because `Element` defines it and every type inherits it. Everything else is a part a type defines for itself (a zip code, an area code).
- **`attribute` is not a member.** It needs a name (which attribute), and a member is a reading of the thing alone. It fits a form that is already locked (section 4).
- **Found on the way, for Dan:** the 16:01 hold makes `contains` and `equals` read different parts of the same element (section 5). This is the largest point here.

### 1. Why `name` does not earn a place of its own

1. **Nothing reads it.** Since 11:22 the name match and `labelled` read the label, and since 16:01 so do the text words. No word of the grammar reads `name` by default.
2. **"Defaults to `label`" makes it a second word for the same thing.** The grammar keeps one shape per meaning (grammar model, section 6), and batch 25 dropped the extra quantifier forms for the same reason ("extra words only confuse the syntax").
3. **The one thing it could mean on its own, the accessible name, is not "the label by default".** A read-only run of the snapshot's own name function (`nameOf` in `src/snapshot/roles.ts`, the simplified accessible name the snapshot records) on ten small snippets:

   | Element | What a person reads | The name the snapshot records |
   | --- | --- | --- |
   | a button with text, a link, a field with a tied label, a field with a placeholder | Save, Orders, Email, Search | the same (4 of 10) |
   | `<button aria-label="Close">×</button>` | × | Close |
   | `<button aria-label="Submit order">Go</button>` | Go | Submit order |
   | a field with only a tooltip (`title="Phone"`) | nothing until hovered | Phone |
   | an image with alt text | a picture | Company logo |
   | a field with the word "Phone" beside it and no label tag | Phone (matched by layout) | nothing |
   | a table cell holding $5 under the header "Price" | $5, and Price above it | $5 only |

   The two differ in both directions. The accessible name can hold words nobody sees, and it misses names a person reads from the layout, which PlayBlocks' label matching does find (label-to-control matching by distance and alignment; a Cell that also answers to its column header, batch 5).
4. **The line between seen and hidden names is already drawn elsewhere.** Locked (design.md, "Decisions from the review, part 5", call 15): "Names in human mode are what a person sees"; an icon button with only a hidden label is not "the Settings Button" unless a profile says so; full mode keeps hidden names; a type may allow hidden names, and the log says so (batch 5). So whether a hidden name counts is a matter of the label's sources and of the mode, not of a second word.
5. **"Name" already means four other things:** the text in front of a type (`"Save" Button`), the name match, the name given with `as` (a `key`), and the HTML `name` attribute. The application's `name` member reads that attribute today (`aria-label`, then the `name` attribute, then the text; `src/steps/lexrun.ts`), which is a fifth reading again.

**If the accessible name is wanted** (an accessibility check such as "the icon button has a name a screen reader can say"), it should be a part named for what it is, for example `accessible-name`: it reads what the platform computes (the browser, UI Automation on Windows), and it is marked as "under the hood" like an attribute check (batch 5, CS 27), since it can read words nobody sees. It is optional: shipped in the page and desktop packs, or left to a project. It is not a default that every type carries.

**Nothing is lost.** A project that wants a part called `name` defines one (principle 22). The snapshot keeps its own internal `name` field; it is one of the facts the label reads.

### 2. The label, in one place

- **One definition, on `Element`.** Every element type inherits it and can override it (the 11:22 hold).
- **It is a list of sources** (batch 5: each type lists its name sources): a tied label, the element's own drawn text for a button or link, a shown placeholder, the column header for a Cell, the system's equivalent on desktop.
- **Each source is either seen or hidden.** Human mode uses the seen ones. Hidden ones (`aria-label`, alt text, a tooltip) count in full mode, or when the type allows hidden names, and the log says which one named the element.
- **It ends in the text**, so every element type always has a label, possibly an empty one. No "required member" rule is needed: inheritance gives it.
- **One point the holds leave open: any source, or the first one.** Batch 5 (locked) says an element matches by any of its name sources, in one set with no ranking. A Cell is built that way: it answers to its own text and to its column header (`src/describe/catalog.ts`), so `"$5" Cell` and `"Price" Cell` both find it; a Textbox answers to its label and to its placeholder. The 11:22 hold describes the label as one value, the first source that exists, compared exactly. Read literally, that drops the second name. A way to keep both: the label is the list of names the type's sources give, in the type's order. A comparison with it passes when any of them passes (the ordinary list rule), and where one value is needed (`the Textbox label` typed into another field) it gives the first.
- **The inline form is settled.** Item 2 asked whether an inline form of the name match is wanted. The 11:22 hold already gives it: `the Button labelled "save" ignoring case`, written by the blocks when an option is added.

### 3. The members, consistent with item 8

| Word | Who has it | Default | Can a type override it? | Always gives something? |
| --- | --- | --- | --- | --- |
| `original` | every value | exactly what was typed or read | never | yes |
| `text` | every type | the simplest reading of the original; for an element, its drawn text | yes | yes (it may be empty) |
| `value` | every type | the original, read the way its type reads it (batch 37; item 8 keeps this and explains why it cannot be the text) | yes | yes |
| `content` | every type | the text | yes | yes |
| `label` | every element type, through `Element` | its sources, ending in the text | yes | yes |
| a type's own parts (`zip`, `area-code` …) | only the types that define them | none | yes | only when the type sets it |

- **"Must each have a value?"** The first five always answer, because each has a default that ends in the original or the text. Whether the answer counts as empty is the job of `has a value` and `is blank` (held 15:08). A type's own part may be unset.
- **Value types have no `label`.** A number or a date has nothing it is called; only things that are found do.
- **Gone from the earlier list:** `name` (dropped) and `attribute` (below).

### 4. `attribute`

- Every other type word reads the thing on its left and needs nothing else. An attribute needs to be told which one.
- How it is written was never set: the sandbox lists the word with no example, and the application has its own forms (`has the value attribute "Ada"`, batch 5, CS 26).
- **A form that needs no new rule:** treat `attribute` like `key`, a value type that is the name of something, read through `of`. The lexicon already locks `the "Name" key of the Data Row`; the same shape gives `the "href" attribute of the Link`, and its inverse `with` / `has` gives `the Checkbox has the "checked" attribute`. The Link owns `of` and decides what an attribute name means for it (the whole defines the relation).

### 5. Found on the way: which part the text words read

**The 16:01 hold:** on an element, `matching`, `containing`, `starting with` and `ending with` read the label, falling back to the text. `equals` is not in that list.

**What it does next to the earlier decisions:**
- `equals` on an element reads its default value: a Textbox gives what is typed, a Dropdown its selected option (lexicon, section 5: `the Textbox equals "Ada"`; batch 37).
- So on a field labelled "Name" with Ada typed in it, `ensure the "Name" Textbox equals "Ada"` passes and `ensure the "Name" Textbox contains "Ada"` fails, because `contains` now looks at the word "Name".
- A Cell is named by its own text or by its column header (batch 5). `the Row with a Cell containing "A"`, the grammar model's own worked example, would then also match every Cell under a header such as "Amount".
- `the Dialog containing "Are you sure"` would look only at the Dialog's title.
- Earlier wording says the opposite for `contains`: "a bare contains checks the element's own text" (batch 5), "a value on the right means text" (batch 37), and the 11:15 and 11:22 holds ("`containing "Save"` reads the text").
- Batch 33 sets "one rule for every comparison … so the words always agree".

The hold was made so that a pattern can still match a name once the name slot takes plain text only (`Button matching /Save|Submit/`). For a Button, a Link, a Tab or a Heading the label is its own text, so that example works under either reading. The readings part ways only where a thing is named by something other than its text: a Textbox, a Checkbox, a Dropdown, a Cell, a Table, a Dialog, a Section.

**Two rules that are each consistent:**
- **A. Every comparison word reads the element's default value** (`equals`, `contains`, `starting with`, `ending with`, `matching` alike). Only the name slot and `labelled` read the label. A pattern on a name is written with the part named, the form the 16:01 hold already gives for other parts: `the Textbox label matching /Name|Email/`. Recommended: it keeps every earlier lock and every worked example.
- **B. Every comparison word reads the label, `equals` included.** What a field holds is then always named: `the "Name" Textbox value equals "Ada"`. Consistent, but it changes the locked `the Textbox equals "Ada"` and makes the commonest check longer.

### 6. For Dan to decide

1. **Which part the text words read (section 5): A or B.** The large one.
2. **Drop `name`.** Recommended.
3. **The label: any of its names, or only the first** (section 2). Recommended: any, as batch 5 has it, with the first as the value when one is needed.
4. **The accessible name:** ship an optional `accessible-name` part, or leave it to projects.
5. **`attribute` written through `of`** (`the "href" attribute of the Link`), as `key` is.
6. **The member list in section 3.** Item 8 looks at `value` and `content` more closely and comes to the same list.

### Dan's answers (2026-12-11, walk-through)

- **Decision 1 (which part the text words read): A.** Every comparison word reads what the element holds; only the name in front of a type and `labelled` read the label (voice, about 17:35). On a plain element label, text, value and content are the same thing, and a type overrides the ones that differ.
- The other points are still to go through. Recorded as held in `docs/design.md`.
