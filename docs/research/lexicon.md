# The lexicon: every word kind of a step, and its role (running document)

Started 2026-12-08 11:05 (Dan, voice). A running record of the English grammar of PlayBlocks steps, settled one word kind at a time, before any blocks or code. Dan, 10:40: closing gaps and other open items are paused while this is worked out; once the English is pinned down, the blocks only draw it. **Locked (Dan, 15:30): everything marked held here up to 15:30 is locked as batch 17** (`docs/design.md`; gap G166; no build until the grammar is complete), with batches 15 and 16 and AGENTS.md principles 22 and 23 before it. Lines marked "proposed, not held" stay proposals; categories not yet gone through stay open.

Three pieces, named apart (10:45):
- **Grammar:** the rules for how words combine.
- **Lexicon:** every word, with its kind and its default meaning (this document).
- **Parser:** the engine that reads a step using the two; designed later.

Guiding principle (held, 10:04 to 10:05; `everything-a-filter.md`, section 14): every keyword is overridable, with no exceptions. Each word below ships with a default meaning that a type, variant or profile can redefine.

**Guiding principle (held, Dan, 14:25 to 14:27): nothing resolves, evaluates or runs until it is needed to execute.** Templates, expressions, phrases, steps and branches alike. Resolution starts outside and goes left to right; an inner piece finishes first but never starts first, like a function call that begins and then waits for the calls it makes. A branch that is never reached is never touched, splices included.
In technical terms this is **lazy evaluation** (held, 14:31). Laziness decides *when* something resolves; **caching** is separate (14:32): set per source or definition, it decides whether that moment returns a stored value or looks it up again, and the trace says which (cached or fresh). Revisiting the resolution and caching rules as a whole (Dan, 14:32), one clash at a time (clashes 1 and 2 and the tagged literals **locked 15:01 as batch 16**, G162 to G165; clash 3, caching, open):
- **Clash 3, what exists (checked 15:03):** the **Remember** toggle (locked 2026-12-04, built in `src/steps/remember.ts`): on any block that works out a value (a GUID), the value is worked out once and reused within a chosen block (the nearest loop, the parent step, or the whole test), worked out fresh the next time that block starts, with an optional maximum age (`30s`, `5m`) after which it is worked out again. It is separate from the save options: those say where a value lives, Remember says when it resets. Besides it: the data catalog built once per worker, `$SYSTEM` once per run, `$BROWSERS`/`$BROWSER` live with `liveCache` (250 ms), `defineConstant` and `defineLive`. Also already there: PlayBlocks' own `$default`, `$ifEmpty` and `$required` functions, and a false-values rule for conditions, to reconcile with the `??` rewrite and the truthiness default.
- **Clash 3, held (Dan, 15:05 to 15:20): caching lives in the definition.** A value that is worked out (a timestamp, a GUID, a call) is a definition whose own logic decides, each time its name is used, whether to hand back its last value or make a new one: it sees its last value and when it was made, and the step and loop it is running in (keys, the pass number). PlayBlocks ships ready-made ones (once per loop pass, once per test, for 5 minutes) and generators with options (a GUID's digits, letters, dashes); a project writes its own in a profile or in place. Saving the value again under another key freezes it. No special syntax (a `{{#A}}` re-run form was weighed and dropped). Replaces the Remember toggle (built, `src/steps/remember.ts`) once locked.
- **`where` blocks (held, 15:10 to 15:18):** a definition can sit in place, as a `where` block nested under a step: it never runs on its own, it holds definitions (which may be whole subflows), and its names belong to that step and its nested steps only, gone when the step finishes; they are referenced the normal way (`{{A}}`) and, like every definition, worked out only when used. There is one kind of definition block: a profile is a collection of them, a `where` block the same thing under one step. `where` itself is overridable.
- **Clash 1, settled (Dan, 14:35):** today's resolver looks up every template in a step before the step starts, so a skipped branch is looked up too. It changes to lazy resolution, keeping the same layer order (override, step and its parents, test, run, data files, the template's default), since lazy evaluation is the guiding principle of the whole project.
- **Clash 2, the core held (Dan, 14:38 to 14:52):** **everything resolves by default**, wherever a value came from (a data file or a value saved during the run): a reference whose value holds another reference resolves that one too. A **cycle is a hard error** the moment one reference repeats in the chain, naming the cycle (never silent); a depth limit backs it up for chains that grow without repeating. **Secrets are masked** (the masked keys already in place). Literal braces from an app are mostly filtered by the strict reference rule (no space just inside the braces, no line break), and a reference that does not resolve is a warning and a flag, not an error.
- **Clash 2, tagged literals (held, Dan, 14:45 to 14:57).** A syntax that attaches an attribute to a piece of literal text, anywhere inside a longer string: `[~raw: …~]` (the opening `[~`, a tag and a colon, the text, the closing `~]`), unlikely to match by accident; backticks stay free for later. Nothing inside is ever resolved; the value is stored with its wrapper, so it stays protected however often it is saved, copied or joined into other text. **The wrapper stays** whenever a value is only saved, copied, concatenated or combined; **it comes off** whenever an action uses the value: typed or entered, compared or matched against, written to a file, sent in a service call. An explicit operation unwraps or unmasks a value on purpose (its word still to name). The same form carries other tags: `mask` stores the secret under a unique key (a time stamp plus random characters), so the text carries only the key. **Text holding `~]`** needs no escaping: the closing uses as many tildes as the opening (`[~~raw: …~~]`), so nothing inside is ever changed (backslashes in Windows paths or regexes stay as they are). **Display:** in the logs a raw span shows as written, wrapper included; a masked span shows only its key or dots, never the secret; in the Workbench each span is a small pill labelled with its tag. **Tags as value types, with reverses (15:00 to 15:01):** `raw` and `mask` follow a value like any value type and can be save targets (`save … as mask`); each has a reverse block, `resolve` for raw and `unmask` for mask. Mask means hidden from view for any reason, not only secrets; unmasking leaves a plain note in the run log. A one-off is unwrapped explicitly before saving.

**Guiding principle (locked, Dan, 15:21; AGENTS.md principle 22): everything is definable, and every definition is a function.** It extends "every keyword is overridable": a type returns everything of its kind, a value returns itself, a state takes one parameter, a coupling word takes its two sides and returns the narrowed set, and a named value is like a getter: each use runs its definition, which decides whether to hand back its last result or make a new one. The lazy-evaluation principle is AGENTS.md principle 23.

**Hard rule (held, Dan, 12:08 to 12:10): the whole defines the relation, never the part.** In a coupling word that joins a whole and a part, the whole owns the definition and decides by what the other side is (a string, a type, a data element). In `A contains B`, A defines `contains`; in `the "Name" key of the Row` and `the Cell in the Table`, the Row and the Table define `of` and `in`. Whichever side of the word the whole sits on owns it, like a method on its receiver; a part never decides whether it is contained.

**Coupling words without a whole (held, Dan, 12:11 to 12:14).** Each coupling word declares its whole: left, right or none. With none (`equals`, `near`, `above`, `before`, `greater than` compare two things on an equal footing), a type may still define the word from either side, since English often has a figure and a ground ("the fish is near the water": the water is the fixed reference). When both sides define it, the order is fixed: the ground first (usually the right side), then the subject, then the word's own default in the profile.

**New coupling words are allowed** (held, 12:12), as definitions like everything else, with a conflict check so a new word cannot clash with an existing word, type or value.

**What a type allows (held, 12:15).** By default a type accepts every action and query; a type may declare the ones that apply (clicking a Map does not). Nothing stops writing a step that does not fit: a health check when a file is saved flags it, the file is saved with the error, and that flow cannot run until it is fixed, while the rest of the program runs.

## 1. A step's two parts

- **The description** (held, "description group" for ease, 10:55): everything that says which thing is meant: element types, values, states, comparison words, structure words, positions. In grammar terms, the noun phrase. A description is a query: it never does anything, and it never fails on its own unless it cannot be read (bad syntax, an unknown word). Finding nothing is not a failure: it is an empty set.
- **The match set:** what a description finds.
- **The statement part:** the words that act on what a description finds. Actions (`click`, `type`), checks (`ensure`, `verify`) and control words (`if`, `else if`, `else`, `try`). `ensure` fails on an empty match set; `verify` records a failure and goes on; `if` takes the other branch. A state like `is displayed` belongs to the description, not to the statement part: it filters (held, 10:50: "it's a query").
- Set aside for now (Dan, 10:52): `else if`, `else` and `try`, which take their input from what came before.

## 2. Word kinds and roles

**Queries: the big category (held, Dan, 15:33 to 15:36; replaces "description group" and "elements" as the umbrella, since "element" clashes with element type).** Everything in a description is a query word, and every query word is a filter. Subcategories, each finished before the next:
1. **Element types** (complete).
2. **Values** (quoted text, plain numbers).
3. **Value types**, mirroring element types.
4. **States** (`checked`, `visible`, `red`): what condition a thing is in, a one-parameter filter.
5. **Coupling words** (`is`, `equals`, `containing`, `with`…), filters that join two sides.
6. **Structure words** (`that`, `with`, `and`, `or`).
7. **Positions** (ordinals), filters that pick from what is there.
Actions, checks and control words stay outside, as the verbs.

**States are filters, wherever they are written (held, 15:30 to 15:34).** `the checked Button` and `the Button that is checked` give the same set, so a state, a colour or even a type may sit anywhere in a description. A state reads like an assertion only because a verb (`ensure`, `verify`) wraps the query and asks whether anything is left; there is no separate assertion category. One line stays clear: a query only reads, a verb acts or judges. Actions change the page, so they always come last, after all the filtering (actions as filters, such as what a click affected, may come later).


Each word has one fixed **kind**, and takes a **role** from where it sits (held, 10:57).

| Kind | What it is | Roles |
| --- | --- | --- |
| Element type | A common noun: names a kind of thing (`Button`, like "dog"); alone, every one of them. | **Head** (the main thing described) or **object** of a coupling word (the Cell in `the Row with a Cell`). |
| Value | Quoted text: one kind whatever is inside it (words, a number, a regex, a hex colour). | **Name** right before a type (its associated text, like a name tag: `the "Save" Button`), or **object** after a comparison word (`containing "Sa"`). |
| Value type | A word right after a value that says how to read it: `number`, `color`, `count`, `regex`… | Changes how its value is read. |
| State | `visible`, `checked`, `disabled`… | **Modifier** of a head. |
| Comparison word | `equals`, `containing`, `starting with`, `greater than`… | **Modifier**: how a value or a description is matched. |
| Structure word | `that`, `with`, `and`, `or` (section 3). | Shapes the nesting. |
| Position | An ordinal: `1st`, `2nd`, `33rd`, `first`, `last`. | **Wraps** a whole description and picks from its match set. |

### Element types: category complete (locked, Dan, 11:24; names and nesting also `docs/design.md`, "batch 15", G161)

- Element types are capitalised nouns.
- **There is no variant syntax.** A type's name is only a name; a "variant" is simply a definition that builds on another. Inheritance is declared in the definition itself ("builds on Dropdown"): what it leaves undefined falls back to its base, by the same layered lookup as profiles, and the Workbench shows what it inherits (greyed in the effective view).
- **A dash is a naming habit we recommend, not grammar:** `Searchable-Dropdown` reads as a kind of Dropdown, but `Combobox` or `E-mail` are types just the same, top-level or not.
- **Spaces, underscores, dashes (11:12):** a name may hold spaces, collapsed to one; an underscore counts as a space; a dash is part of the name; the parser takes the longest known type name, so `Column Header Cell` is never `Column` and more.
- Replaces batch 10's `lowercase_Type` form (G138) and the 09:59 variant dropdown, which now lists the types that build on the chosen one.
- **Variants (held, Dan, 11:16 to 11:20):** "variant" stays as the everyday word for a type nested under another. Nesting is what makes it inherit. The parent includes everything nested under it: on a page with three dropdowns, one searchable, `every Dropdown` finds all three and `the Searchable-Dropdown` finds one; a nested type only narrows.
- **Inheritance is never hidden (held, 11:21):** a nested type shows every part it inherits in place, greyed, as a live reference to the parent (as in a profile's effective view). Each part can be left as it is, copied locally to edit, or wrapped in a condition.
- **Creating a variant (held, 11:22):** a type block has a "create a variant" action. The new type starts as a greyed copy of the whole original, referencing it, so it acts like an alias until something in it is changed (an alias proper cannot be changed).
- **Plurals (held, 11:15):** a plural names the same type and means the whole set; a singular means one. Whether a plural fits is up to the verb (`count the Buttons` yes, `click the Buttons` no). Each type's definition may give its plural (`Checkboxes`); the default adds s or es.
- **Element is the top type**, which every type builds on: a meaning defined on Element (what `checked` means) covers every type that does not define its own (B10-7).
- **Note for the code (Dan, 11:11):** the next build updates element definitions so they can nest (a definition inside another, inheriting what it leaves undefined) and drops the variant syntax; the logic decides, and the name is only a **naming convention** (a dash recommended).

## 3. Structure: nesting without parentheses (talked through, 10:40 to 10:48)

- **`that`** opens a clause on the noun right before it, going one level down: in `the box that contains a bag that contains a stone`, the stone is in the bag.
- **`with`** makes a tight phrase that stays with the noun before it: `a bag with a stone` is one unit.
- **`and`** and **`or`** join things on the same level: `the box that contains a bag and contains a stone` (both in the box).
- **Rules:** an element's own modifiers come before its nested ones (`the red box that contains a bag that contains a stone`), so the deepest nesting comes last; positions wrap the whole description, since they count what has been filtered. Plain filters combine with `and`, so their order never changes the meaning.
- **Parentheses** are the rare fallback, for two deep branches on one element (a box holding a bag with a stone and a cup with coffee): `with` inside each branch usually suffices (`the box that contains a bag with a stone and a cup with coffee`).
- `also` (a note): could be defined as "back to the main element", but it would mean more than in everyday English; optional, not core.
- Everything else (`is`, `contains`, `equals`, `starting with`) is a comparison word, not structure.
- **No parentheses needed, even in the rare case (held, Dan, 15:40 to 15:45):** plain filters combine with `and`, so reordering never changes the result; when two branches each need to go deeper than one level, a `where` block names one of them: `the box that contains a bag with a red stone and contains B, where B is a cup with an open lid`. Parentheses stay only as an optional shortcut.
- **Where each structure word attaches (held, Dan, 15:55 to 16:27):** `that` goes right after a thing and opens a clause beginning with a coupling word or a state (`that contains`, `that is checked`), on the nearest thing; `with` goes after a thing and takes another thing as one tight unit (`a Row with a red Cell`); `and` and `or` join like with like (values, things, clauses), and in a list the last one decides any or all.
- **Negation (held, 16:05 to 16:27):** `not` goes in front of any filter and flips only the very next one (`that is not checked`, `not containing "Te"`, `not visible`): `not checked and visible` is unchecked but visible. Parentheses group it: `not (checked and visible)`, drawn in the blocks as `not` wrapping a group. `no` in front of a thing negates its existence (`ensure no Button is disabled`), a quantifier on the verb side. **No `without` keyword:** it is `not with`, two words, nothing hidden (16:15). **No `but` and no `except`** (16:20): `but` adds nothing over `and`, and `not` covers `except`. `whose` (from the earlier research: counting inside each candidate) is still to place.
- **Precedence, one rule at a time (held, Dan, 16:28 to 16:30):** a value directly before a type (an element type or a value type: `"Save" Button`, `5 number`, `"#d32f2f" color`) binds first, as one unit, as if it had parentheses around it; nothing can come between them. The rest of a precedence order is not set; it is settled piece by piece.
- **Ordinals: filter first, then pick (held, Dan, 16:30 to 16:32).** An ordinal picks from the set left after all the filters attached to it: `the 2nd Link that contains "A"` is the second of the Links containing A, as English reads it. In the blocks an ordinal is always a wrapper: it can only embed what it picks from, never clip onto a left side. Wrapping the whole description, it shows no parentheses, since that is the default. Wrapping less (only `Link`), it picks first and what follows filters the pick, joined with `that`; the text then shows the parentheses: `(the 2nd Link) that contains "A"`. Dragging a filter out of the wrapper is what makes them appear.
- **The automatic coupler (held, 16:33 to 16:34):** dropping something on an ordinal wrapper's right side inserts a coupler by itself, `that` by default, with a dropdown offering every coupler: `(the 2nd Cell) containing "x"` picks the second Cell first, then filters that pick, while `the 2nd Cell containing "x"`, all inside the wrapper, is the default.
- **An ordinal is a number and an end (held, 16:34 to 16:35):** counted from the start by default, which is never written (`2nd`), or from the end (`2nd from last`, changed 16:38 from `2nd to last`), with `first` and `last` as the plain ends. One ordinal, never two stacked (picking from a single pick means nothing). In the block, the end is a small dropdown that shows nothing until it is switched to "last".
- **Ranges (held, Dan, 16:36 to 16:39):** one ordinal wrapper with two ends joined by `to` gives a set, not one thing: `the 1st to 3rd Row`, `the 3rd to 2nd from last Row`. Written backwards it gives the set in reverse order (handy for checking order). When one end counts from the start and the other from the end, the direction depends on how many there are; the rule still reverses, and a run-time warning flags a range that came out reversed that way (five rows, `4th to 3rd from last`).
- **Position words (held, 16:38 to 16:39):** `from last` (a fixed two-word unit) and `to` belong to the positions subcategory and work only inside an ordinal wrapper; `to` is only for ranges. **Scope uses `in`** (`the 3rd Row in the Table`), so `from` appears only in `from last`, and each word has one job.
- **Counting (held, Dan, 16:40 to 16:52):** a plain number right before an element type is a count (`a Row with 3 Cells`): the ordinal has its suffix (`3rd Cell`) and quoted text before a type is its associated text, so the three never mix. A count sits in a coupling word's slot and filters like anything else: `with 3 Cells` keeps the things whose inner set has that many. Five count words go before the number: **exactly** (the default, never written), **more than**, **fewer than**, **at least**, **at most** (no "less than"). `with a Cell` stays plain existence (at least one), and `no Cells` means zero. In the blocks, dropping a number before a type makes a count slot appear beside it, set to exactly, changeable from its dropdown. **This changes batch 17's rule that a count always takes the word `count` (11:27):** inside a filter a plain number before a type now counts; to relock.
- **`is` is a coupling word (16:36):** it couples a state or a type to the thing (`is checked`, `is a Textbox`), as `equals` couples a value; `checked` is a state.
- **Reach: `that` versus a bare predicate (held, 15:47 to 15:50).** It is always a filter; the only question is which thing it filters. With `that`, it filters the nearest thing just before it; without `that`, a predicate (`is checked`, `equals "Tea"`) is the sentence's main verb and filters the main thing the sentence began with, as if everything before it were in parentheses. `the Checkbox under the Panel is checked` checks the Checkbox; `the Checkbox under the Panel that is checked` checks the Panel.
- **Showing it in the blocks (held, 15:50 to 15:53):** filters attached to the same thing share an outline or colour, so it shows what each connects to; the main predicate gets its own marker, so it reads as the thing being checked. When a query goes into an `if`, `verify` or `ensure` block with no final predicate, the block adds a predicate slot at its end, `exists` by default (something is left after filtering), switchable to `is visible`, `is checked` and the rest. The order filters are written in is about reading only: plain filters give the same result in any order and the engine may run them in the order that is cheapest; only positions and counts depend on what came before, and actions come last.

## 4. Values, numbers and ordinals (held, 11:00 to 11:04; changed 11:27)

- **Values are quoted text or plain numbers** (held, Dan, 11:25 to 11:27; replaces 11:00's "no bare numbers"). A quoted value is a **string** by default ("it's plain text, because it's quoted"); an unquoted number like `5` is a **number** by default (JavaScript's ordinary number).
- **A value type after a value says how to read it:** lowercase words like `number`, `integer`, `float`, `count`, `color` (`5 integer`, `"3" number`, `"#d32f2f" color`). A comparison word whose only sensible reading is numeric (`greater than`) reads a quoted string as a number.
- **A count always takes the word `count`**, so `5 Buttons` never comes up.
- **The value types (held, Dan, 11:28):** lowercase words after a value. Kinds of value: `number`, `integer`, `float`, `count`, `color`, `date`, `duration` (`1 second` duration), `regex` (a pattern), `text` (plain string matching, forced). Parts of an element, saying which part a value is compared against: `content`, `name`, `attribute`. Projects define their own (`phone-number`), overridable like every word. The pattern type stays `regex` (Dan, 11:29 to 11:33): `match` was weighed and dropped, since `matches` is also the comparison word and, in plain English, a match is the result of matching, not the pattern; `match`, `matches` and `matching` stay comparison words. `matching` reads its value as a regex by default, so `regex` is written only where a pattern appears elsewhere. With a regex value, the comparison word decides how much must match (held, 11:35): `equals` the whole value; `containing` anywhere (as if `.*` were on each end); `starting with` and `ending with` anchor one side. `matching` always reads a quoted string as a regex (otherwise it would only repeat `equals`); to compare literal text that holds `.` or brackets, use `equals` (11:37).

### Quote styles and comparison modifiers (held, Dan, 11:37 to 11:40)

- **Quote styles (changed, Dan, 13:55 to 14:01):** only **double quotes** make a string value, and case or normalising never depends on the quote (replaces CS 64). **Single quotes** are freed to wrap a slot, an entity of a kind named or unknown (see template references); backticks and tildes stay free for later syntax. A value type still follows a string to say how to read it: `"5" number` is a number.
- **How a comparison is done is said with a modifier**, a word chosen beside the comparison word (`equals`, `containing`…), never a quote style. Modifiers are definitions like everything else: each is a small flow that returns true or false; once defined it shows up in the dropdown (it is chosen, not typed); profiles define their own and override the defaults (Unicode normalising, conversions, anything a flow can do).
- **PlayBlocks' global default, when no modifier is given,** inherited and overridable like every setting: whitespace normalised (leading and trailing spaces trimmed, any non-regular white space turned into a plain space, runs of spaces collapsed to one), and **case-sensitive**.
- **PlayBlocks ships a case modifier** (ignoring case), since case is an important distinction for many things.
- **Ordinals** are digits joined to `st`, `nd`, `rd` or `th` (`1st`, `2nd`, `33rd`), or words (`first`, `last`). They are positions, not values: they pick from the match set.
- **Count** is a value type like `color`: `"3" count`. The grammar is the same; only the definition differs, since a count is compared against the whole match set, not against each element.

### References: `it` and `them` (held, Dan, 11:42 to 11:49; a possible fourth part of elements)

- **`it` stands for the subject of the nearest clause before it**: the left side of the nearest comparison, or the element the nearest clause is about. Chained `it`s pass the same thing along: in `A equals B or it equals C or it equals D`, every `it` is A.
- **It works across comparisons and actions:** `ensure A equals B, then enter it into the Textbox` enters A, as English reads it. This matters when the comparison is loose (`containing`, ignoring case), where A and B differ.
- **The short form joins values with `or`:** `A equals B or C or D`. `it` is for when the comparisons differ: `A starts with B or it ends with C`.
- **`them` means all of several subjects;** `it` after two subjects joined by `and` (`ensure the "Name" Textbox and the "Email" Textbox are visible, then clear it`) is refused, with a hint to name the one meant or to say `them`.
- Why it helps: `it` is the exact element just found or acted on, so a re-sorted table cannot swap it for another (`click the 2nd Row, then ensure it is selected`).
- **Reach (held, Dan, 11:50 to 11:52):** `it` reaches back through its own step and up to its parent step, at most one level (a `for every Button:` header with `click it` in a nested step), so it never loses track.
- **The verb decides what fits (held, 11:52):** the nearest subject is taken only if it fits the verb; otherwise the other side of that comparison. `if the Link contains "Help", click it` clicks the Link, since a value cannot be clicked. If neither side fits, or both do equally, the step is refused with a hint.
- **Search order and chaining (held, Dan, 11:53 to 11:54; made exact 12:17):** `it` is the **subject** of the clause nearest to its left, by default; only when the subject does not fit the verb is it the other side of that clause. So `ensure A equals B, then enter it` enters A, and `if the Button contains the Link, then click it` clicks the Button (to click the Link, name it). It looks up to the parent step only when no clause to its left in its own step gives something that fits. In two steps (held, Dan, 12:18 to 12:20): closeness picks the clause (searching left, the first clause with anything that fits the verb); inside that clause, the subject wins over the other side. A clause further back is never looked at when a nearer one has something that fits. When what it finds there is itself an `it`, it means whatever that one meant, so the chain carries down one hop at a time: `if the Link contains "A":` › `if it contains "B":` › `click it`, and every `it` is the Link.
- Later, in the Workbench (Dan, 11:49): connecting a block where `it` would be ambiguous switches it to `them`, and hovering `it` or `them` shows what it stands for.
### Template references (held, Dan, 12:40 to 13:37)

- **Four forms** (three at 13:37, the fourth split out at 14:01):
  - **Bare `{{x}}`:** a wildcard, spliced in as text; the step is read only after filling, so it can stand for anything, even two words (`is not`) or a verb. Filled with nothing, it vanishes (an optional `not` drops out).
  - **Double-quoted `"{{x}}"`:** a string value. Filled with nothing, it is the empty string, a real value: `the Textbox equals "{{x}}"` checks for an empty box, and the run log says x resolved to empty. A value type may follow (`"{{x}}" number`).
  - **Single-quoted `'{{x}}'`:** an entity slot of unknown kind (changed 14:01): filled with nothing, it stays a visible placeholder.
  - **Declared `'Category: {{x}}'`:** a slot of a named category (`Value`, `Element Type`, `Coupling`, a value type such as `number`, any category below), checked against what fills it. Filled with nothing, it stays a visible placeholder, so PlayBlocks knows what belonged there. In the blocks it shows as that category's placeholder pill, with the + menus and modifiers that category defines.
- **A variable that does not exist at all is unresolved**, apart from empty: the warning and flag of batch 14 (G158). Marking the place is what tells "empty on purpose" from "missing".
- **The run log shows the sentence before and after filling**, with the order things were resolved in, nested templates included.

- **A single-quoted slot is one sealed unit (14:03):** in `'{{x}}' number`, `number` applies to the whole slot, whatever fills it; after a bare `{{x}}` it would be unclear what `number` modifies.

### Expressions and resolution (held, Dan, 14:04 to 14:27)

- **Expressions are JSONata**, kept (14:15): an expression in parentheses inside a template is evaluated as JSONata. JSONata has no delimiters of its own; it joins with the words `and` and `or` (no `||` or `&&`), which match the lexicon. Facts checked on 1.8.7, the installed version: `()` gives no result (JSONata's empty sequence), which is neither null nor an error and is false in a condition; `??` does not exist (`$exists(x) ? x : 0` is the working form).
- **A single-quoted `'{{x}}'` in an expression is a sealed operand:** PlayBlocks hands it to JSONata as a call to its own resolver (like `$ref("x")`), never as text. It is resolved only when JSONata reaches that operand (short-circuiting holds), it is always one operand, and a filled value can never add operators. Reached and missing, it has no value: false by the truthiness rule, with a warning, not an error.
- **A bare `{{x}}` in an expression is spliced as text** when evaluation reaches that expression, before the expression is parsed, so it can supply an operator or any piece of syntax (the wildcard rule). A splice is parsed as a self-contained piece filling only its own spot; it cannot change parts already read. The log shows the expression before and after splicing.
- **JSONata's own variables never collide with references:** `$y`, assigned inside an expression, is JSONata's and scoped to it; `'{{x}}'` always goes through PlayBlocks' resolution order. The whole expression carries one resolution strategy, the layered order regular references use, and a single reference may override it for itself. Both reference forms use the same sources (`file:` and `key:` paths and the rest).
- **A default for one evaluation sits outside the slot:** `('{{x}}' ?? 0)`, in parentheses so it reads as an expression. It applies only there; nothing is written back to the data, so other steps still see x as missing. `??` replaces only a missing value; a real `0`, empty string or `false` stays. PlayBlocks handles it itself (below).
- **Pre-processing familiar syntax (held, Dan, 14:28 to 14:30):** before JSONata sees an expression, PlayBlocks rewrites familiar operators into JSONata's: ` && ` and ` || ` (with spaces around them) into `and` and `or`, and `??` into a helper, `$default(x, 0)`, which evaluates its left side once (never `$exists(x) ? x : 0`, which would resolve a lazy reference twice and could repeat a side effect). The rewriting works on the tokens of the same parser that pairs delimiters, never on plain text, so `" || "` inside a quoted string is untouched; it applies after a sealed `'{{x}}'` has become a resolver call. The trace shows the expression before and after the rewrite.
- **Nesting at any depth:** a parser pairs every delimiter (`{{ }}`, quotes, parentheses) at any depth before anything runs; a mismatch is an error. In `'{{user.{{field}}}}'` the outer reference is reached first and resolves `{{field}}` because it needs it for its key.
- **Tracing (14:22):** every resolution in PlayBlocks (templates, expressions, phrases, steps) logs what resolved to what, from which source and in what order, so it can be stepped forward and back, at least in the detailed logs.
- **Nothing resolves before running:** the save check and the Workbench's preview parse without resolving anything, so they cannot cause side effects; a preview may show values from a previous run, labelled as last seen. A custom step that truly needs everything resolved up front has to declare it.

### Categories are abstract parent types (held, 13:10 to 13:20)

- The categories that name slots are ordinary types high in the nesting: Element at the top, with DOM Element, Data Element and Desktop Element under it, and the real types under those. `'Data Element: {{x}}'` accepts anything that builds on Data Element, and its pill offers what that parent defines. What all variants share is simply their parent's definition: nothing is scanned. Profiles add or override categories like anything else.
- **The base-class rule:** a variant can add to its parent and change how something works, but never remove anything the parent offers (a Searchable-Dropdown still supports select, since anything accepting a Dropdown counts on it). Platform conditionals live inside the parent's definition of each part and are inherited whole; a variant may override one branch (only on Mac) and inherit the rest, and an override must cover every platform the parent covered, itself or by inheriting.

### Truthiness (held, 13:25 to 13:37)

A default definition shipped with PlayBlocks, simple enough to read and copy, overridable like everything (beside assertions like `has value`, all definable):
1. Trim leading and trailing white space, then peel off matching pairs at both ends, any number of them (quotes, backticks, parentheses, square brackets, braces: `"(('false'))"`), only true pairs (`(no` keeps its bracket); lowercase.
2. Empty: false.
3. Exactly one of the false words (`false`, `no`, `null`, `undefined`, `none`, `off`, `nan`): false.
4. A number: false when it equals zero (`0.00`, `-0`).
5. Anything else: true (`no no`, `Nono`, `No thanks`, `100`).
An unresolved template is false, not an error (with batch 14's warning and flag).

### Lists of values (held, Dan, 12:21 to 12:29)

- **A list stays inside one phrase,** so `or` and `and` there only ever join values: `A equals "B" "C" or "D"`. Joining two conditions takes a full clause on each side: `A equals "B" or A starts with "C"`.
- **Values side by side make a list,** separated by spaces, no commas (commas keep their clause job): since every text value is quoted, quoted values next to each other can only be a list, and the list ends at the first word that is not a value.
- **The last joining word decides:** `or` means any of them (`A equals "B" "C" or "D"`), `and` means all of them (`A contains "x" "y" and "z"`). `any of` and `all of` in front are the explicit form.
- **`equals` with `and`** can only be true when the values are template references filled in at run time; otherwise the save check flags it as a likely mistake.
- Proposed, not held: a value on its own is never a condition (`C is true`, `C exists`), so `or "C"` can only be another value. (The other proposal, templates never changing the logic, is replaced by the three template forms: only a bare template is a wildcard.)


### Elements that are not on a screen (held, Dan, 11:55 to 11:59)

- **Data entities are element types** (capitalised: `Data Row`, `List`, `Map`), only not on a screen, just as desktop types are not in the DOM. They filter like any other element; a type may declare which actions apply to it (see "What a type allows").
- **Data elements (held, Dan, 12:04 to 12:08):** a `Data Table` is a list of maps, a `Data Row` one map whose keys are the headers, a `Data Cell` one value (a type of its own, apart from a page's Cell). A container defines how it splits into parts, so `every Data Row in the Data Table` uses the table's own definition of its rows. A table's shape (a header row, keys down the side, no header, transposed) lives in its definition, so the step reads the same either way. Where text is expected (typing into a Textbox), a data element turns into its value.
- **`of`** is a definable coupling word: `the "Name" key of the Data Row`, resolved the way that Row's definition says.
- **`value` and `content`** mean the same by default and are overridable apart, since they can differ: a Textbox may show `$1,200` as its content while its value is `1200`.

## 5. Coupling words: `is` and `equals` (held, Dan, 11:14)

- `is` couples a state or a type: `is visible`, `is a Textbox`.
- `equals` compares an exact value: `the Textbox equals "Ada"` (call B10-11's `the Textbox is "Ada"` changes to this).

## Program notes: not part of the lexicon (Dan, 12:00)

Decisions reached in the lexicon talk that are about the rest of PlayBlocks, not about words: addressed when they are implemented across the program.

### The built-in profile tree (held, Dan, 11:55 to 11:59)

- **The built-in profiles form a tree**, each level inheriting from the one above unless it overrides:
  - **PlayBlocks' global profile** at the top: what exists everywhere, whatever the browser or operating system (Element, the data types).
  - Under it, a **browser profile** and a **desktop profile**. The desktop one has **Windows** and **Mac** below it; the browser one may have a sub-profile **per browser**, for browser-level things kept as element types though not in the DOM (the browser's own dialogs and prompts, tabs, differences such as Firefox's closed shadow roots).
  - Platform profiles (Pega and the like) sit under the browser profile; a project's own profiles sit under whichever fits and may build on any of them ("inherits from the Windows desktop profile").
- **The right branch switches on by itself** from where the step runs (a page, the Windows desktop), and can still be overridden like any profile.
- **A project's profiles need not follow the tree (held, Dan, 12:01):** one profile can mix anything, its own or overridden data types, browser types, page (DOM) types and operating-system types, across platforms. Within a profile, a conditional can split by platform ("on a Mac, this; on Windows, that"), or a project can keep separate profiles that switch on per platform. Either way is allowed; how neatly to organise it is the consumer project's choice.
- **The active branch is only marked (held, Dan, 12:03):** where a profile splits by platform, the effective view shows every branch in full, as written for any machine, and puts a small sign on the branch that applies on the machine it is opened on. A convenience only: it changes nothing and hides nothing.

## What these decisions change in PlayBlocks (running list, Dan, 11:41)

Every decision from this talk and the morning before it that changes existing behaviour, built or locked, so nothing slips through. Each is built when the grammar is locked, unless it is already locked on its own (marked).

| # | Decision | What it changes |
| --- | --- | --- |
| 1 | No variant syntax; names only names; definitions nest and inherit (locked, batch 15, G161) | G138's `lowercase_Type` form (built); the Workbench's variant dropdown, now the types that build on a chosen one |
| 2 | Inheritance shown in place, greyed; a "create a variant" action; plurals; Element the top type | The Workbench's type blocks and effective view; plural type names in the parser |
| 3 | Only double quotes make a string, single quotes wrap a slot; comparison modifiers as definable flows in a dropdown; default whitespace-normalised and case-sensitive; an ignoring-case modifier shipped | CS 64's quote-style case rule (built in the step grammar); the default text comparison |
| 4 | `is` for states and types, `equals` for exact values | B10-11's `<el> is "x"` (built) becomes `equals "x"` |
| 5 | Plain unquoted numbers are number values; value types `number`, `integer`, `float`, `count`, `color`, `date`, `duration`, `regex`, `text`, `content`, `name`, `attribute`, and a project's own; a count takes the word `count` | The parser's value reading; the value-type list |
| 6 | `matching` reads a regex; with a regex, `equals` whole, `containing` anywhere, `starting with` and `ending with` anchored | The comparison words' handling of patterns |
| 7 | Every keyword overridable, quantifiers and acting words included; an override of a core word noted in the Workbench and the run log | Item 12's "words map to fixed logic" (now the default only); definition maps for verbs and quantifiers |
| 8 | Associated text; content definable; every coupling word overridable per what it holds; under-the-hood naming only through definitions | The words-first locator's name sources move into the default and built-in profiles |
| 9 | Unknown type names through an explicit fallback (`Custom *`, amber); a custom type entered by right-click | The parser (no error for an unknown type when the fallback is on) and the Workbench's type block |
| 10 | Framework prefix lists in profiles, plus the consonant-pair-plus-capital pattern | B10-1's built-in `NAME_PREFIXES` list moves into the default profile |
| 11 | Close Button a default type (a whole `x` class on a real button counts); the close action looks for it; Dismiss Button its own type | B10-2's bare-`x` rule (built) |
| 12 | A build-time test of every page-script pattern, Unicode and escaping included | New test (B10-3) |
| 13 | Batch 14 (locked): template warning and flag, ancestor-key identity, version tag | G157 to G160, not built |
| 14 | `it` and `them` as references (nearest fitting subject to the left, one step up at most, chaining) | The parser; the Workbench's hover and automatic `them` |
| 15 | The built-in profile tree (global, then browser with per-browser sub-profiles and desktop with Windows and Mac), switched on by where a step runs; data types in the global profile; each type lists the actions it supports | Batch 11's single PlayBlocks default profile becomes a tree; the built-in profiles' places in the precedence |
| 16 | The whole defines the relation; data elements (Data Table, Data Row, Data Cell) with `of`; `value` beside `content` | Where relation words live in type definitions (on the whole); the data types and their coercion to text |
| 17 | Template forms (bare wildcard, quoted value, declared category slot); the run log before and after filling; categories as abstract parent types; the base-class rule; the default truthiness | The template parser and its errors (batch 9's rules, G128, G157, G158); variant checks on save; the Workbench's placeholder pills |
| 18 | Nothing resolves until needed (outside in, left to right); JSONata with sealed `'{{x}}'` operands as resolver calls; bare splices; `$y` apart from references; defaults outside the slot (`??` to add); delimiter pairing at any depth; tracing every resolution | The template resolver (today it resolves before evaluating), `src/template/query.ts`, the run log's detail; resolution keeps the layer order (clash 1, 14:35) |
| 19 | Everything is a function (AGENTS.md principle 22); caching in the definition (once per pass, per test, for a time; generators with options); `where` definition blocks under a step | The Remember toggle (built) becomes ready-made definitions; definition blocks in the Workbench and the text form; AGENTS.md principles 22 and 23 added |
| 20 | Since batch 17, held: Queries as the category; states as filters anywhere; the exists slot; `that` versus a bare predicate; negation (`not`, `not with`, no `but` or `except`); precedence of a value before a type; ordinals as wrappers, filter first, automatic coupler, `from last`, ranges with `to`; scope with `in`; counts with five count words | The parser's precedence and reach; the blocks' wrappers, slots and outlines; batch 17's `count` rule for counts inside filters |

## Open, next

- Next word kinds to settle: states and the word `is`; comparison words and what they may hold; structure words in more cases; positions.
