# Grammar changes since the review runs: a running list

Started 2026-12-11 08:40 (chat `review-1209`). Dan, voice, 08:33: "keep … a running list of any grammar rule changes or changes to keywords and connectors and all these things and how they relate to each other since those several reviews … everything related to the change … the need for parentheses and nesting."

**Scope.** Every change to a grammar rule, a keyword or a connector since the review runs began (2026-12-11 02:56, "Deep passes over the grammar"). Interface-only changes (layout, colours, the profile editor) are left out.

**Status.** Most of these are Claude's calls, made while Dan was away or when he said to make them. They are held, not locked. Only the entries marked **Dan** are his own holds.

**Keep this list current.** Every chat that changes the grammar adds a line here, in the section it belongs to, with its date.

The full reasoning lives in:
- `docs/research/sandbox-review-2026-12-11.md` (the passes, calls 1 to 46)
- `docs/research/grammar-model.md` (the one model, decisions 1 to 19)
- `docs/research/verb-forms-and-precedence.md` (parentheses and nesting)

**Principle (Dan, 09:56):** the grammar does not police wording. Anything that follows the rules and has one meaning is allowed; interventions are for ambiguity and errors only.

## 1. How the pieces relate: the one model (05:30)

Everything below hangs on one rule set. Read this first.

- **A slot holds a list of units.** A unit is written in one order: **count, states, name, head (a type), `#`, margin (`within`), type words, filters.**
- **A determiner** (a position such as `2nd`, `some` / `all` / `no`, `count of`) wraps a whole list and is a unit by itself.
- **A group** `( … )` is also a unit by itself. Type words and filters may follow it.
- **After a complete unit**, anything that can start a unit starts the next list item (`and` / `or` before the last).
- **The claim slot** holds states and relations in their claim form only.
- **One reading.** The same reading decides what can be dropped, what menus offer, which role a piece plays and what the text says. It replaces the earlier two join tables and ten special rules.
- **To add a block** you add one row in a table and change no rule.

## 2. Order of the work, and parentheses (05:30)

| Rule | Example | Before |
| --- | --- | --- |
| Before the head, pieces narrow what it names | `3 checked "Save" Buttons` | same |
| After the head, pieces apply in reading order | `the Row #2 containing "A"`: pick, then filter | same, now stated |
| A determiner in front is applied last | `the 2nd Row containing "A"`: filter, then pick | same, now stated |
| The claim is applied last of all | `verify the 2nd Row contains "A"` | same |
| `#` takes "from last" and a range | `Row #2 from last`, `Rows #1 to #3` | `#` took only a number, so these needed a group |
| Nothing but the next list item may follow a determiner | `the 2nd Row containing "A"` has one meaning | could mean two things (03:45 fix) |
| To filter a determiner's result, use a group or `#` | `(the 2nd Row) containing "A"` or `Row #2 containing "A"` | (03:45 fix; "the" inside since 05:30) |
| A type word applies before the filters | `the Cell number greater than 5` | (05:30) |
| A type word makes the subject one value | `the Rows count equals 5` | read "equal" |

**Result:** order between a pick, a filter, a count and a claim never needs parentheses.

## 3. Nesting: where a filter belongs (05:30)

| Rule | Example |
| --- | --- |
| A filter belongs to the thing just before it | (batch 19, unchanged) |
| On the head of a phrase a relation is a participle; `and containing` returns to that head | `the Row with a Cell containing "A" and containing "B"`: B is on the Row |
| **New:** a nested thing with two or more filters writes them as that-clauses, so their `and` stays with it | `the Row with a Cell that contains "A" and that contains "B"`: both on the Cell |
| A second that-level inside takes parentheses | `… a Cell that contains (a Link starting with "x" and ending with "y") and that contains "B"` |
| **Dan, 09:22:** a filter (`with` included) attaches to the nearest thing; after `and` it goes back up a level; `that` is written by the blocks, never typed | `the Row with a Cell containing "A" with a Button` (Button in the Cell) / `… and with a Button` (Button in the Row) |
| A claim's object starts a new phrase | `ensure the Table contains a Row containing "A" and containing "B"`: both on the Row |
| A state after its thing reads `that is …`; a state with a type after it is a front state | `the Checkbox #2 that is checked`, `checked Rows` |

**How these relate:**
- **`that` as a word** still carries no meaning (batch 19). **`that` + the claim verb** is now a form the blocks write by position, like `that is checked` (batch 24).
- **Parentheses** before: 8 of 20 two-deep cases needed them. Now 0. At three deep, 476 of 506 needed them; now 266.
- **Verb form for order of operations** (Dan's question at 04:40) was studied and not used. English reads "the 2nd Row that contains A" as filter-first, so giving it a pick-first meaning would mislead. Placement carries order instead (section 2).
- **Open for Dan:** for a third level, keep parentheses as now, use a `where` block, or use `which`.

## 4. Keywords added or changed

| Keyword | Change | When | Rests on |
| --- | --- | --- | --- |
| `label`, `raw`, `mask`, `resolve`, `unmask` | added as type words | 02:56 | batches 16, 18 |
| `ignoring case` | added after the object of text relations | 02:56 | batch 17 |
| `has a value` / `has no value` | added, claim only | 02:56 | batch 33 |
| `has a value` / `is blank` | works on any thing, filter and claim. No value: unset, null, empty text (0, false, spaces have a value); a container has a value only if something inside does, a control (Textbox, button) always does; blank: no text inside after trimming, Textbox reads what is typed; both overridable | 15:08 | Dan, voice, held |
| `for no` | added; kept at 05:30 | 02:56 | batch 28 |
| `for no` | stays legal, loops over zero items so its steps never run; no warning; in the every/any/no drop-down "no" is shown in a slightly different colour, fully selectable, and picking it shows a short note that the loop runs nothing | 15:13 | Dan, voice, held |
| dead-code shading | steps the editor knows for certain never run (fixed values only) are shaded with all nested and chained steps; colour only, hover gives the reason | 15:13 | Dan, voice, held |
| count words `at least`, `at most`, `more than`, `fewer than`, `about` | all offered | 02:56 | batches 18, 36 |
| `run flow`, `run scenario`, `where` | steps of their own | 02:56 | batch 29 |
| `run scenario` → `run test`; `run flow`, `run test` | renamed; ordinary steps (slot, as, nesting, condition); take the usual reference | 15:20 | Dan, voice, held |
| `float`, `duration`, `regex`, `times`, `name`, `attribute`, `eu-date`, `seconds`, `minutes` | value types; `seconds` and `minutes` are variants of `duration` | 03:45, 04:30 | lexicon, batch 37 |
| `color` | the type word is spelled `color`, not `colour` | 04:30 | lexicon |
| `'{{x}}'` sealed slot, `( … )` expression | written forms of a value; the sealed slot (an entity slot: whatever x holds goes in as one entity, never read as grammar) **confirmed by Dan, 10:57**; the expression **confirmed, 11:00**; the four are one category, the value's **source**, a separate axis from its value type (Dan, 11:00) | 03:45 | batch 16 |
| `is` | **Dan, 10:06:** `is` with a state or type as before; `is` with a value is its own comparison word, equal to `equals` by default, each overridable separately; `is a <Type>` allowed in filters too (replaces 05:30's "never a value", "claim only") | 10:06 | |
| `is a` (one keyword), `the` after `is`, **Dan 10:49** | `is a` / `is an` / `is not a` = type check, no search; `a` alone is only the article; `the` after `is` = a found element (`is the 2nd checked Row`); `some` on the subject side, not `a` | 10:49 | |
| `Element` (capital), **Dan 10:49** | the general element type to search for, parent of every element type; the profile decides page or desktop | 10:49 | |
| lowercase `element` | kept, strict (the reference must already hold an element); `{{x}} Element` falls back to a label search | 10:49 | batch 37 |
| group joiner, **Dan 10:54** | one drop-down: `or`, `and`, `none of`, `2 of`, `at least 2 of` …; `or` / `and` between items, the rest in front of the group; `any of` / `all of` (03:45) dropped | 10:54 | batch 31 |
| actor (`User Alice clicks`) | in front of a step; the verb takes its -s form; checks take one too (`User Bob verifies …`). **Confirmed by Dan, 09:59** | 03:45 | batch 28 |
| `do not` / `does not` | a switch on actions | 03:45 | batch 28 |
| `within N` | after a counted thing: `3 Rows within 1` passes on 2 to 4. **Confirmed by Dan, 10:02:** no margin type; `within` already marks the number as a margin, in the type's unit, which may be written for readability (`3 Rows within 1 Row`) | 03:45 | batch 36 |
| colour states (`is red`) | stand-ins for colour names a profile defines | 03:45 | batch 33 |
| `a` / `an` | before a relation's object in claims as in filters; written by the text, never a block. **Confirmed by Dan, 10:02** | 03:45 | batch 19 |

**Dan, 09:30:** units that say how a value is written are variants of its type (`duration`: milliseconds, seconds, minutes, hours, days); the default unit stays only for margins (`within 3` on a color). A pass over every value type is in `docs/plan.md`.

## 5. Connectors

| Connector | Rule now | When |
| --- | --- | --- |
| `and` / `or` between filters and between claims | one joiner per level; a mixed list needs a group | 03:45 |
| `and` / `or` between list items | before the last item; an item of several words in single quotes | (batch 31) |
| `that` | see section 3 | 05:30 |
| `as` | on every step that ends in a colon (press, run, wait, the plain verbs included) | 02:56, 04:30 |
| **`as`, Dan 09:36** | after anything, with or without `save`: writes the name into the current step's map, for the rest of the line and the nested steps; `save … as` writes to the flow's map; an unused name is flagged as unused; the blocks show the name as a small tag (subscript), the text keeps `as "d"`; a single-quoted shorthand was dropped (09:39) | 09:36 |
| `then` | closes the condition of an if | (unchanged) |
| `try` | in front of the actor; on every action, `wait` included | 03:45, 05:30 |
| **ensure / verify / try, Dan 09:44** | one family in one slot (stop / soft failure / ignore); in a condition the same slot is `if able to` (try) and `if verified` (verify), on `else if` too; `ensure` not offered in a condition | 09:44 |
| **`do not`, Dan 09:53** | confirmed as a switch on an action; for run-time negation the switch is a slot filled by a true / false reference | 09:53 |
| **raw phrase, Dan 09:56** | opt-in phrase with template text and no grammar in the editor, filled then parsed at run time, marked with a warning outline | 09:56 |
| `,` ending | a line left after its if is dragged away goes back to `.` | 08:40 |
| **`else if` / `else`** | **Dan, 08:32:** sections of the line's C shape, added with a vertical plus at its bottom; see section 6 | 08:40 |
| inline `else` | still a phrase on one line after an inline if: `if … then click OK, else click Retry` | (unchanged) |

## 6. Normal forms: one meaning, one shape

| Meaning | Shape now | Was | When |
| --- | --- | --- | --- |
| a typed value (`"order" key`, `5 seconds`, `{{row}} element`) | a value in its written form, then a type-word block | the value block could also carry the type | 04:30 |
| plural subject of a claim | inside the `all` piece: `ensure all Rows are checked`, in every block that takes a claim | a drop-down that printed `all the Rows` | 05:30 |
| every Nth | a position leading a `for` set: `for every 2nd Row:` | an "every" choice on the position | 04:30, 05:30 |
| a name before a type | quoted text, a pattern, a reference, a sealed slot or an expression; a bare number there is a count | a number could be a name | 04:30 |
| **else** | **Dan, 08:32:** sections of the C shape hanging off the line's **first** block; the trigger is an open if at the **end** of the line | the else mouth on the if (until 03:45), then else as separate lines (05:30) | built 08:40 |

**Dan, 09:51 (held, not built yet):** every step can nest, colon or not: drag a step under any line and it nests, and the text adds the colon. The toolbox needs one if, the phrase. When a line ends with an if, its nested steps are the then-body; while dragging there a faint "else if / else" shadow appears below the body; drop into it for a section, or past it for an ordinary nested step.

How the else sections behave (built 08:40):
- **The vertical plus** is a green dashed "+ ↓ else" at the bottom of the C. It offers "else if …" and "else"; an else if goes before the else, and there is one else, last.
- **Each section has a ×**, which takes it off with its steps.
- **Drag the if away** and the body and sections travel with it; the line it left goes back to a plain line.
- **Drop the if on another line** and that line grows the C.
- **Undo** takes each of these back in one step.
- **An `else:` or `else if` line** dropped right under such a line is taken in as a section.
- **A section left on a line with no open if** is flagged.
- **A closed line takes nothing more after it** (08:55). Once steps or sections hang under a line's colon, its last phrase takes no further phrase: its + and its phrase menu are gone, and a drop there is refused. Adding one would turn the open if into an inline if and strand the steps.
- **The toolbox** (09:00) no longer has else blocks of their own. Conditions shows the if as a step (with a C and an else section), the if as a phrase, and a whole one-line `if … then …, else …`.
- **A faint C** (09:00) appears under a line while an if is dragged near its end, so you see the shape before you drop.
- **The vertical plus** (08:55, Dan: "something more explanatory … that looks cool") shows a small C with a plus, then "else if / else" and a drop arrow, and glows on hover.

## 7. Rules that moved into the grammar from the menus

- A type with no order (color, boolean, key) takes no `greater than` / `less than` (05:30).
- Every menu entry is checked against the grammar before it is offered (05:30).

## 8. Checks that hold these rules

All in `sandbox/grammar/checks/`; all pass as of 08:40.

| Check | What it proves |
| --- | --- |
| `locked.mjs` | 100 sentences print exactly: 79 from the locks, 21 held on 2026-12-11 (since 19:40; `all` is `every` in five of the first 79) |
| `uniq.mjs` | no two block shapes read the same, across about 3,600 shapes |
| `nest.mjs` | no two nesting trees read the same (1,192 trees) |
| `legalall.mjs` | the grammar accepts all 739 examples |
| `uniq.mjs … quant` | the same for the how-many words: about 9,700 shapes, none read the same (since 19:40) |
| `menus.mjs` | nothing a menu offers is refused |
| `deep.mjs` | nothing accepted is missing from a menu |

## 9. Parked for Dan (come back after the rest of the grammar)

- **2026-12-11 09:10: any / every in a context, and what the last element needs.** Settled in the call (no change): as a context, `in every Table` and `in any Table` both go through all the tables; `every` fails on none, `any` does nothing on none (locks of 2026-12-03 and the every / any rule for actions). Open: whether `in any Table, click the Row #2` should skip tables without a row 2 (today it fails on such a table; `click any Row #2` is what skips), and whether a plain singular (`the Row #2`) should need exactly one match instead of taking the first (locked: the first match). **The singular part was settled at 16:03 (first match, exactly-one as a setting); the `in any Table, click the Row #2` part is still open.**
- **2026-12-11 10:11 to 10:49: `a` / `the` after `is`,** reopened and then held in a new form (`is a` as one keyword), with capital `Element` added and lowercase `element` kept. **Where the review paused:** next after this is `any of` / `all of` on the group, then sealed slots and expressions, the words added from earlier locks, the one-joiner-per-level rule, the four one-shape rules, and the two parked questions.

## 10. Held in the call, 15:08 to 16:17

The 15:08 to 15:20 holds (has a value / is blank, for no, dead-code shading, run test) are rows in the tables above; the rest follow.

**15:26 (Dan, voice, held):** `then` becomes a stored keyword marking where a condition ends and the action begins (`if A is visible then click B`), and is written too when the if ends a line with a nested body (`if A is visible then:`). Changes batch 30 (then as a view word only).

**15:28 (Dan, voice, held):** one joiner per level confirmed (`and` or `or`, never both; mix by grouping). In the blocks, "make a list" on one item turns it into a one-item list to add to, with its own joiner.

**15:32 (Dan, voice, held):** typed value has one shape: the value plus a type-word piece, travelling as a pair; changing the type swaps the word.

**15:44 (Dan, voice, held as a proposal, investigation 8):** value-type core: `original` is the only stored member; `text` its simplest conversion; `value` and `content` value types defaulting to text; a member sharing a type's name is that conversion; type words keep chaining, lazily.

**15:46 (Dan, voice, held):** every plural, top or nested, gets the quantifier drop-down (all, some, no, "2 of" …), always written out, `all` by default.

**15:56 (Dan, voice, held; investigation 9):** `every` replaces `all` everywhere; `every` fails on none, `any` does nothing on none; `for every` / `for any` / `for no` are loop tokens; `every 2nd` (from last) fills the quantifier slot anywhere; no count straight after `for`, counts in the query stay. Changes batch 30 and the 15:46 default word.

**16:01 (Dan, voice, held):** the name slot before a type takes plain text only (quoted or a reference); a bare number is a count; regex goes through `matching`. On an element the text words (matching, containing, starting with, ending with) read the label; other parts are named (`content matching`). Narrows the 04:30 "name before a type" row.

**16:03 (Dan, voice, held):** a plain singular takes the first match by default; exactly-one is an overridable setting. Parked question (a) settled.

**16:05 (Dan, voice, held):** a bare count means exactly that many (`1 Save Button` = `exactly 1`); `at least` is the loose form. Exactly-one is never written into an action; it is a setting or a separate check.

**16:14 (Dan, voice, held):** `the only` asserts the exact count (`click the only Save Button`, `for the only 3 Rows:`). Loop words: `for any` silent on none, `for every` warns on none, `for no` runs nothing, `for the only N` exact. Wrapping a whole unit (loop, flow) in ensure / verify / try / if is not chaining; truth-judging wraps accept anything; other wraps may restrict.

**16:17 (Dan, voice, held):** deep nesting: a filter attaches to the nearest thing by default; the blocks write parentheses only when the meaning is otherwise. Parked question (b) settled. Review list complete.

## 11. Held in the walk-through of the investigation findings, 17:30 to 18:51

Full wording: `docs/design.md`, the entry "Held in the walk-through of the investigation findings". The findings behind each: `docs/research/investigations/`.

**About 17:35 (Dan, voice, held; changes the 16:01 hold):** the comparison words (`equals`, `contains`, `starting with`, `ending with`, `matching`) read what the element holds by default; only the name in front of a type and `labelled` read the label. A pattern on a name names the part: `label matching /…/`.

**About 17:42 (Dan, voice, held; changes the 16:14 hold):** `every` on nothing is a hard failure in an action and in a loop alike, settable down to a warning or silent; `any` on nothing is silent; in a claim `every` on nothing is false.

**18:25 (Dan, typed, held; changes the 15:56 hold):** a count may follow `for`: `for 3 Buttons:` with steps nested, meaning the first three, as `click 3 Buttons`.

**About 18:45 (Dan, voice):** the "how many" words are one kind of word (quantity), defined once and read by the quantifier drop-down, the loop and the group's joiner.

**From investigation 9, built in the sandbox as Claude's recommendations until Dan reviews them:** `some` where a word tests (claims and filters) and `any` where it acts (actions and loops); `them` after `every`; no count after `every` (`the only 3` says "exactly 3, and each passes").

## 12. Built in the sandbox, version 11 (2026-12-11 18:55 to 19:45, chat `build-sandbox-1211`)

`sandbox/grammar/index.html` is rebuilt from sections 4 to 11; `v10.html` is the version before. Its README lists what is built, what is held and not built yet, and Claude's ten calls for review. In short:

- **Built:** the how-many words as one table (`every` for `all`; `some` where a word tests, `any` where it acts; `them` after `every`; `the only`; a loop that starts with any how-many word an action takes, so `for 3 Buttons:` and `for the only 3 Rows:`; no count after `every`; `every 2nd` outside a loop; one drop-down on the wrapping piece and the count piece); the group's front word (`none of`, `2 of`, `at least 2 of`; `any of` / `all of` gone); `is` with a value, `is a`, `is the`, `is a` as a filter; `labelled`; the comparison words read what the thing holds (the Reading panel says so); `has a value` as a filter; a plain-text name in front of a type; `milliseconds`, `hours`, `days`; `run test`; shading under `for no`; a flag on a misplaced `->`.
- **Not built yet:** `as` after anything (09:36), ensure / verify / try as one slot (09:44), every step can nest (09:51), `do not` as a slot (09:53), the raw phrase (09:56), the value's source drop-down (11:00), "make a list" (15:28), the value-type core (15:44).
- **Grammar rules this build added, all following from the table** (none is a special case): one how-many word to a unit; a position right after a how-many word steps; a how-many word stands only where its row offers it, and the inside of a relation or of `count of` is a test; a loop's set starts with a how-many word; a type after `is a` takes nothing else; `has a value` never stands in front of the thing; a group with a how-many word in front takes parentheses only when something follows the whole group.
- **All checks pass** (section 8). The uniqueness check found one real clash while building (`none of Row content` read two ways), fixed by the last rule above.

## 13. Built in the sandbox after Dan's "keep going" (2026-12-11 20:35 to 20:52, chat `build-sandbox-1211`)

Dan, typed, 20:33: "I can't review it right now. If it looks good to you then just keep going". Nothing below is locked; it is built from the holds for review afterwards.

- **Looked over first:** all 739 example cards read through the page's own writer. One fault found and fixed: a loop on one line printed `them` (`for every Row, check the Checkbox in them`); it is `it`.
- **ensure / verify / try as one slot (09:44):** one table, `FAILMODE`. In front of an action and its actor (`verify User Alice clicks …`); the verb of a check (`try the Toast is hidden`); a wrapper (`ensure:` added); after `if` and `else if` (`else if verified`, `else if able to` added).
- **The raw phrase (09:56):** a step block that keeps its template text, with a warning outline.
- **The source of a value (11:00):** its own drop-down on the value block; the saved shape is unchanged.
- **Small:** "Make a list of its own" on the right-click menu (15:28); `no` drawn apart in the how-many list (15:13); the `run test` block's own label.
- **Not built, with the reason** (sandbox README): `as` after anything collides with the line's own `as` and needs a rule from Dan (proposed: nearest thing, parentheses otherwise); `do not` as a slot has no text form yet; nesting by dropping is drag-code work; the modes on else-if sections.
- **Checks:** section 8, all passing; `locked.mjs` now holds 107 sentences.

## 14. `is`, defined; a kind of value after a comparison word (Dan, typed, 2026-12-11 22:06 to 22:09; locked, voice, 23:08)

Full wording: `docs/design.md`, the entry "`is`, defined". In short: `is` with a value means what `equals` means unless defined otherwise; with a state it asserts the state; `is a <type>` asserts what the owner itself is (an element type for an element, a value type for a value: `{{total}} is a number`, `the Cell content is a number`). What an element holds is asked with a comparison word and a kind of value: `the Cell contains a number`, `equals a number`, `starting with a number`, `ending with a number`, `contains a number or a date`. New keyword shape: `a` / `an` and a value type as the object of a comparison word. Built in the core; not in the sandbox yet.

## 15. Locked, Dan, voice, 2026-12-12 01:45 ("with all the other ones we held, let's lock them all in")

Everything held in the call of 2026-12-11 23:10 to 2026-12-12 01:45, as written in `docs/design.md`: the label as a part and `labelled` dropped; the identifier (the text in front of a type), a list each type defines, a definition that can do anything, a Cell's identifier its column or row header and with none its content; an empty Textbox has no value; a pattern in front of a type (`the /^Case/ Field`); what a type name may hold; `do not` dropped; the part word `name` dropped; `where` compares a part with the comparison always written, `with` relates things, `which` and the description `where "…"` dropped, the `where` block renamed `given`, `of` only between element types; two queries per definition and a phrase's exception to human mode; in human mode what is not shown is not there. (`is`, with `is the …` and `that is a <Type>`, was locked at 23:08 and 01:37.) Parked, not locked: the possessive. Holds of 2026-12-11 before 23:10 are not part of this lock.

## 16. Held, Dan, voice, 2026-12-12 02:03 to 03:25 (the review walk-through), and what the builds did with it; locked 23:48

**Locked, Dan, voice, 2026-12-12 23:48 ("Yes"), after a check that they fit the call's locks:** every hold of this section; `as written` is replaced by the adverb `precisely` (13:00). (Recorded 23:48 by `hold-1212b`.)

Added 11:31 by `audit-1212`: these lines were missing; the night build (`night-1212`) and the morning chat (`day-1212`) changed the grammar and did not write here. Full wording of each hold: `docs/design.md`, the entries dated 2026-12-12 02:05 to 03:24. What the builds did, with their judgment calls: `docs/review/build-2026-12-12-night.md`. What is not built as held: `docs/review/audit-2026-12-12-elegance.md`, finding 7.

- **Similar words** (**Dan**, 02:12): two words with one default, each with its own meaning and its own override (`is` / `equals`, `with` / `containing`, `every` / `any`); they stay. A duplicate is a second spelling with no meaning of its own, and goes.
- **Dropped with no hint** (**Dan**, 03:15, 03:18): `go to`, `visit`, `open "url"`, `otherwise`, `softly`, `try to`, `choose`, `upload`, `hover`, `move to`, `is present`, `readonly`, `shown`, `that contains`, `that is containing`, `named` / `called` / `labeled`, `has text`, `has value`, `the number of`, `count of`, `which`, `within` / `inside` as a place, `under`, `to disappear`, `gone`. Hints stay only for forms that are legal but pointless. Built, except `gone` after `wait until`.
- **`exactly`** is a count only (**Dan**, 02:14); `the exactly "Save" Button` goes. Built.
- **`within`** is the margin of a comparison only (**Dan**, 02:16). Built as a drop; the margin itself is read only between two values.
- **Outcome verbs** (**Dan**, 02:27 to 02:28): `open`, `close`, `expand`, `collapse`, `minimize`, `maximize`, each ending in its state; `check`, `uncheck` and `open "url"` dropped as verbs; the states `open` / `closed` dropped, `minimized` / `maximized` added. Built, with the ways written in the runner (calls 27 and 47), not yet in the types.
- **`using the "admin" profile`**, not `with "admin"` (**Dan**, 02:30 to 02:33); **`passing the current context`** replaces `as if nested` and `passing the parent's map` (02:37). Built; `with "admin"` still reads.
- **`as` only names; a value's type goes after the value** (**Dan**, 02:39): `save "hunter2" mask as "pw"`. Built for `save` only.
- **`type` dropped as a verb; `enter` with or without a target; the Active Element** (**Dan**, 02:43). Built.
- **A pattern is compared with the ordinary comparison words; `matches` / `matching` are no longer comparison words** (**Dan**, 02:51): `the Price is /\d+/`, `contains /\d+/`; what a pattern finds is `the /…/ matches in …` (every one) and `the /…/ match in …` (the first). **Every value type has a pattern and a check** (02:53 to 02:56), so a value type stands where a pattern stands (`the phone matches in …`). Built; the older recognising rules still answer `is a number` beside the new list.
- **Any set works the same way** (**Dan**, 03:00): `for every zip-code match in "…":`. Built.
- **`visible`, `invisible`, `hidden`** (**Dan**, 03:03) and **`displayed` beside `visible`; `shown` dropped; auto-scroll a setting** (03:10 to 03:11). Built; they agree by default, and `visible` means in view only with `autoScroll` off (call 46).
- **`empty`, `blank`, `has a value`; what a container has** (**Dan**, 03:06). Built; `blank` does not answer for an element on a page (audit, wrong today 1).
- **`first` and `1st` both stay** (**Dan**, 03:13). Not built: the writer still turns `first` into `1st`.
- **`if <step>` and `if able to <step>` differ** (**Dan**, 03:20). Built.
- **Claude's calls on forms, for Dan** (night calls 1, 2, 4, 9, 13, 14, 22, 38, 48): `where the query is "css=…"`; `is "x"` for what an element shows (`was "x"`, `has become "x"`); `equals`, `is at least`, `is at most`, `is greater than`, `is less than` as the one spelling each; `(the Cells containing "5") count`; a `where` filter never the claim; a part's claim as `the Textbox label is "Name"`; `save "x" mask as "pw"`; `under the hood, …` in front of a sentence; and the comparison word `as written` (no clean-up of spacing), added the morning after.

## 17. Held, Dan, voice, 2026-12-12 12:21 to 21:24 (the call on the audit); locked 21:30

**Locked, Dan, voice, 2026-12-12 21:30 ("lock everything prior to this"):** every line of this section, except what it marks as not settled, parked, left out or talked over, and except `or` between verbs (Dan's note at 20:00 that it needs a deeper look). Nothing is built; the build waits for Dan's word, phase 0 first. Asked of Dan: whether the lock also takes in section 16. (Recorded 21:32 by `hold-1212b`.)

- **Delimiters sit on word boundaries** (**Dan**): an opening delimiter after a space, a line start or the grammar's punctuation; a closing one before a space, a line end or the grammar's punctuation; for every delimiter, now and later. Full wording: `docs/design.md`, the entry of the same time. Not built. (Recorded 12:22 by `hold-1212b`.)
- **A run of single quotes is a fence** (**Dan**, 12:23): a value opened by a run of single quotes closes only at a run of the same length (`''it's 'x' here''`); the length means nothing else; what a value is stays a word after it (`raw`, `mask`, `key`); double quotes keep one level. Not built. (Recorded 12:23 by `hold-1212b`.)
- **Scopes, the colon and the period; quotes only where the slot does not say** (**Dan**, held for the plan, 12:30): a colon opens a scope inline or at a line's end; a period (followed by a space or the line's end) closes every scope back to the start of the step; `then` is not a closer; a scope is one concept, whatever an opener provides. Part of the core redesign plan held in `docs/design.md` (one registry of the grammar, kinds, rules as data, the effective view). Not built. (Recorded 12:30 by `hold-1212b`.)
- **Adverbs** (**Dan**, 12:56): a kind that says how something is done, right before the word it changes (`literally equals`, `numerically equals`, `diagonally drag`); each verb and comparison word lists the adverbs it takes and names its default. A type word after a value says what the value is; an adverb how the comparison is made. **Typed side wins** when text meets a typed value. Plan additions: phase 0 (one written spec), nothing in the grammar unless in the registry, the structure fixed. Full wording: `docs/design.md`. Not built. (Recorded 12:57 by `hold-1212b`.)
- **`loosely` and `precisely`** (**Dan**, 13:00): three levels of comparison, `precisely equals` (nothing tidied), `equals` (the default clean-up), `loosely equals` (case, spacing and accents ignored); they replace `as written` and `literally`. Finer control (case only) through a value type after the value; its name open. Not built. (Recorded 13:00 by `hold-1212b`.)
- **Conversions touch one side; adverbs decide how to compare** (**Dan**, 13:03): `lowercase` and `uppercase` convert one value to plain text and never spread; case is an adverb's job; no case-only adverb shipped (a project may define one). Not built. (Recorded 13:03 by `hold-1212b`.)
- **Converting the other side is each value type's own rule** (**Dan**, 13:08): not a blanket default; `number` converts text compared with it (whole text only), wherever the text comes from; an adverb forces the other way. Not built. (Recorded 13:08 by `hold-1212b`.)
- **Literals** (**Dan**, 13:14): one root, the raw literal, keeping its delimiter; text literal and number literal as its built-in variants, the implicit kinds that may be converted; the declared `text` and `number` as variants of them, never converted silently; projects may extend or add literal variants but not remove them; a value fitting two variants follows the project's order, else fails. Not built. (Recorded 13:14 by `hold-1212b`.)
- **Delimiters are one kind** (**Dan**, 13:16): quotes, parentheses and curly braces share the boundary and fence rules; each declares its contents (a literal, a group, a reference); only quotes produce literals. Not built. (Recorded 13:17 by `hold-1212b`.)
- **The pattern literal** (**Dan**, 13:19): `/…/` is a literal, beside text and number; a reference inside is resolved first; `'/abc/'` reads as a pattern, `"/home/"` as text. Not built. (Recorded 13:19 by `hold-1212b`.)
- **Three literal delimiters; shaped values always quoted** (**Dan**, 13:22): double quotes, single quotes, slashes; single quotes read by the value types' shapes and extend by runs; every shaped value (colour, date, decimal, pattern) single-quoted; only a plain whole number bare. Not built. (Recorded 13:23 by `hold-1212b`.)
- **Written forms belong to the value type** (**Dan**, 13:29): the literal layer stays small; `number` lists the forms it accepts and a project may add `'2,5'`; one value underneath, the original kept; any literal may still be modified, none removed. Open: `2,5` by default. Not built. (Recorded 13:30 by `hold-1212b`.)
- **The number's default form** (**Dan**, 13:32): US form, thousands grouped by commas in threes, an optional decimal part (`'1,000.0'`); the same shape when text is converted; anything else with a comma does not convert; a decimal comma is a project's switch. Not built. (Recorded 13:32 by `hold-1212b`.)
- **The literal layer is the first pass** (**Dan**, 13:36): delimited parts become raw literals before the grammar reads anything; bare words never do; an unshaped single-quoted value stays raw and its slot decides; double quotes alone say text. Not built. (Recorded 13:36 by `hold-1212b`.)
- **Who converts in a comparison** (**Dan**, 13:45): the target type owns it, written once on the number literal and inherited by the declared `number`; only literals convert on their own; two different declared types are not equal (an adverb forces); any variant may add, override or switch off the rule; the editor flags a mismatch it can see. Not built. (Recorded 13:45 by `hold-1212b`.)
- **Kinds settled, 13:45 to 14:22** (**Dan**): colour its own type; bare digits always a number; a type word converts and chains; the dot reads a stored member, the type word goes through the type; conditions, failure modes, `run` a verb, `return` structure; no loop kind (`for` and `in` are openers, the how-many word repeats, the colon carries); one `it` rule; settings are definitions; log blocks call lower-level actions; `given` lines are steps before the step they serve (changes 01:45); units are duration variants. Full wording: `docs/design.md`. Not built. (Recorded 14:23 by `hold-1212b`.)
- **Opposites are one rule** (**Dan**, 14:27): a named opposite means there, in the other state; `not` is plain negation, also true when gone. Not built. (Recorded 14:27 by `hold-1212b`.)
- **The older spellings are gone too** (**Dan**, 15:34): `all`, `none of`, `without`, `repeat for every`, `click on`, `refresh the page`, bare `reload`, `double click`, `right click`, `is on`, `is off`, `is in error`, `is filled` are dropped with no hint; `whose` loses its explanation. Not built. (Recorded 15:35 by `hold-1212b`.)
- **Agreement is cosmetic** (**Dan**, 15:38): each how-many word owns its noun form (`some` plural, `every` / `any` / `no` singular); the blocks print it; typed text in the other number reads the same. The group's front words (`none of (A, B)`, `2 of`) are meaning and stay; only `none of` before a type was dropped at 15:34. Not built. (Recorded 15:39 by `hold-1212b`.)
- **A how-many word is one identity with two written forms** (**Dan**, 16:22): before a type `every Row` / `some Rows` / `no Row` / `2 Rows`; before a list, group or reference `all of …` / `some of …` / `none of …` / `2 of …`; the blocks pick the form. Changes the 10:54 hold of 2026-12-11 (`any of` / `all of` gone) and the 15:34 drop of `none of the Rows`. A form is the same key in a different position; a duplicate is a second word in the same position. Not built. (Recorded 16:25 by `hold-1212b`.)
- **Comparison words are one identity with a count form and a value form** (**Dan**, 17:13): `more than 3 Rows` / `is greater than 3`, `fewer than 3 Rows` / `is less than 3`; `at least` and `at most` in both positions; chained comparison words left out for now. Not built. (Recorded 17:13 by `hold-1212b`.)
- **A chain of claims is a list** (**Dan**, 19:01): several claims on one subject follow the list rules (one joiner per level, parentheses to mix, `or` only in checks and conditions); no comma inside the chain (changes batch 32's `contains "Dan", and is enabled`); an `or` chain stops at the first that holds, an `and` chain at the first that fails. Not built. (Recorded 19:02 by `hold-1212b`.)
- **A list is a core rule, one rule for every kind** (**Dan**, 20:00): any slot holds a list of pieces of one kind joined by `and` (every item, in order) or `or` (the first that holds); the test is that every item takes the exact same rest of the phrase; targets, claims, filters, openers and verbs alike; `or` on an action's target is the first that is there (changes batch 29's "actions offer only `and`"); `or` between verbs held with a deeper look wanted. Not built. (Recorded 20:00 by `hold-1212b`.)
- **`it`, `them` and `they` are one word** (**Dan**, 20:03): one key, the most recent subject; `it` for one thing in either position, `them` for several as the thing acted on, `they` for several as the subject of a claim (`ensure they are disabled`); the form follows what it points back to and the blocks print it. Adds `they` to batch 32's one block. Not settled: a typed `it` after two subjects joined by `and` (refused today by the references hold, read as `them` by the 15:38 rule). Not built. (Recorded 20:06 by `hold-1212b`.)
- **A form of `it` that does not agree reads the same** (**Dan**, 20:08): `it`, `them` and `they` never differ in what they do; a typed `it` after several things reads as `them` and the blocks correct it, like an autocorrect. Changes the references hold (a typed `it` after two subjects joined by `and` was refused with a hint): no refusal. Settles the open point of the 20:03 line above. Not built. (Recorded 20:09 by `hold-1212b`.)
- **An opener is a relation word standing in front** (**Dan**, 20:12): a filter on the current context (everything by default), applied to every thing named after the colon; `in the Table: click the Cell` is `click the Cell in the Table`; a second opener narrows again; one identity per relation, so every relation can open a scope (`with a Checkbox: click the Row`), not five words; `for` stays the neutral opener. Talked over, not held: a comma carrying context silently, a period closing to the last colon, a capitalised opener as a reset. Not built. (Recorded 20:13 by `hold-1212b`.)
- **The opener's starting set has a name with an empty form** (**Dan**, 20:15): `anything` is every element in the current context; an opener is that word and a relation (`anything with a Checkbox: click the Row`), and its other written form is nothing (`in the Table:`); the blocks print the empty form before a preposition and `anything` before `with` and `containing`; no `for` in front. Not settled: `anything` as a new word, or as the form the general type `Element` takes there. Not built. (Recorded 20:17 by `hold-1212b`.)
- **The mark after an opener says how far it reaches** (**Dan**, 20:57): a comma, the rest of its sentence (`in the Table, click the Cell.`); a colon, the rest of the step across periods and the nested steps (`in the Table: click the Cell. click the Link.`); a period ends the sentence (its comma openers, the condition, `it`), not a colon opener; a colon opener ends with its step. Getting out while inside: name the `Main Area` or a type that looks anywhere (Loading, Dialog, Modal, Alert, Popup), or write a step outside. `from` and `in` are similar words with one default. Changes the 12:30 colon and period. The same marks for `for`, `if` and `as` follow from 12:30. Not built. (Recorded 21:02 by `hold-1212b`.)
- **Each failure mode is one word with a form inside a condition** (**Dan**, 20:59): `verify` / `if verified`, `try` / `if able to`, `ensure` unwritten in both places; forms of one key, not similar words. Not built. (Recorded 21:02 by `hold-1212b`.)
- **`Default Area` and `Root Area`** (**Dan**, 21:14): `Root Area` is the top context on any platform, always there, not shrunk by any setting; `Default Area` is where steps start, set by a project, the Root Area when unset (renames the reserved `Main Area` of batch 10); an Area is always found from the whole and never sits inside something else (`the Default Area in the Table` is an error); a project may define its own Areas or add an alias to the Root Area; their names end in `Area`. Not settled: the shipped `Text Area` also ends in `Area`. Not built. (Recorded 21:16 by `hold-1212b`.)
- **The word is `Context`, not `Area`** (**Dan**, 21:19): `Root Context` and `Default Context` (the shipped `Text Area` already ends in `Area`); the rest of the 21:14 line stands under the new names. No rule hangs on the name; asked, not confirmed: overriding the current context is the setting types already have (looks anywhere), given to these two and to any type a project chooses. Not built. (Recorded 21:20 by `hold-1212b`.)
- **Overriding the context is a setting; on the two shipped Contexts it is structure** (**Dan**, 21:21): the name plays no part; any type may be given the setting types already have (looks anywhere); the `Root Context` cannot be set or redefined, only given an alias; the `Default Context` is pointed by a project, but that it breaks out of the current context is fixed. Not built. (Recorded 21:22 by `hold-1212b`.)
- **Two tenses, `is` and `was`** (**Dan**, 21:21): on every claim; `was` reaches back to the last phrase or step by default, or over a named window (`in the last 5 seconds`); `has become` and `has appeared` are dropped. Changes the three-tense lock of 2026-12-04. Put to Dan after his yes: the new tense was the only check that a thing showed up since the last block and was not already there (a second toast while the first fades). Not built. (Recorded 21:23 by `hold-1212b`.)
- **The two-tense hold stays** (**Dan**, 21:24, after the lost case was put to him): "was not there and is now" is two checks, one before the step (`is not visible`) and one after (`is visible` or `was visible`). (Recorded 21:24 by `hold-1212b`.)
- **`wait`, paused** (**Dan**, 21:30: "I want to revisit the current one … later"): not held. Talked over: whether `for` is needed at all beside `until`, or could be the only word; Claude's view, a time (`wait 2 seconds`) or `until` and a claim, with `for` dropped. Notes in `docs/research/word-identities-2026-12-12.md`, candidate 5. (Recorded 21:32 by `hold-1212b`.)
- **`the only` and `exactly` are one how-many word** (**Dan**, 23:15): `the only` in an action, `exactly` in a check or filter, a bare number unwritten; not `equals`. Not built. (Recorded 23:15 by `hold-1212b`.)
- **`the` and `a` carry no meaning** (**Dan**, 23:27): the written forms of the default how-many word, first found in an action, at least one in a claim or relation; `the` as a step's subject, `a` inside a relation; exactly one is written `the only`. Changes `the` failing on two. Not built. (Recorded 23:28 by `hold-1212b`.)
- **Counts stay out of actions** (**Dan**, 23:36): `at least`, `at most`, `more than`, `fewer than`, `exactly` in checks and queries only; check a count before acting. The how-many words in an action confirmed as locked (no word first found, `any` each one or nothing, `every` each one or fail, `the only` exact). Never held before in so many words; the core lets every count act. Not built. (Recorded 23:37 by `hold-1212b`.)
- **A plural with no word is `every`** (**Dan**, 23:38): `click the Buttons` is printed `click every Button`; a singular with no word is the first found; `all` stays dropped. Not built. (Recorded 23:38 by `hold-1212b`.)
- **A plain number in an action** (**Dan**, 23:41): `click 3 Buttons` clicks the first three found and fails on fewer; `the only 3` adds no others. Changes 15:56 (no count after `for`). Not built. (Recorded 23:41 by `hold-1212b`.)
- **No plain number in a check or a relation** (**Dan**, 23:45): only in an action (the first that many found); in a check or a relation the count word is always written (`exactly`, `at least`, `at most`, `more than`, `fewer than`); a plain number typed there is refused and the editor asks which. Changes 16:05 and 23:15. Not built. (Recorded 23:45 by `hold-1212b`.)
- **`no` in an action reads and does nothing, with no hint** (**Dan**, 23:47): the word may come from a template; no exceptions for forms that look pointless. Not built. (Recorded 23:47 by `hold-1212b`.)
- **A Workbench notice for a pointless literal** (**Dan**, 23:47): when `no` (or another legal but pointless form) is written as a literal, not from a template, the Workbench may say the step does nothing; the step still reads and runs. (Recorded 23:47 by `hold-1212b`.)
- **`anything` is its own word** (**Dan**, 23:50): whatever the current context holds, of any kind (elements, records, matches in text); not a form of `Element`. Not built. (Recorded 23:50 by `hold-1212b`.)
- **Value types take aliases** (**Dan**, 23:53): a second name meaning the same; which short unit names the core ships is decided per unit in the phase 1 audit. Not built. (Recorded 23:53 by `hold-1212b`.)
- **Value types have plurals, as forms** (**Dan**, 23:56): spelled the same as the singular or differently; the blocks print the one that agrees. `'1h 30m'` is one duration in a written form, not unit words. Not built. (Recorded 23:56 by `hold-1212b`.)
- **Ordinal words go** (**Dan**, 23:57): `second` to `tenth` dropped; a position is `2nd`; `first`, `1st` and `last` stay. Not built. (Recorded 23:57 by `hold-1212b`.)
- **`there is` goes** (**Dan**, 2026-12-13 00:03): a one-off sentence shape; `no "Error" Text exists` stays. Not built. (Recorded 00:03 by `hold-1212b`.)
- **One how-many word per noun; `no` is zero** (**Dan**, 2026-12-13 00:07): no stacking (`no at least 3`); the reverse of a count is a count; `not` reverses a claim; `if no "Error" Text` is a bare query judged by its set. Not built. (Recorded 00:07 by `hold-1212b`.)
- **`present` replaces `exists`** (**Dan**, 2026-12-13 00:08): `exists` goes; opposite `not present`; reverses the night's drop of `is present`. Not built. (Recorded 00:08 by `hold-1212b`.)
- **`present` and `exists` are similar words** (**Dan**, 2026-12-13 00:10; replaces 00:08): same default, `present` for the screen, `exists` for data; elements are usually checked with `is displayed`. Not built. (Recorded 00:11 by `hold-1212b`.)
- **No adverb for comparing as text** (**Dan**, 2026-12-13 00:17, after an example): held; quotes and type words already cover it. (Recorded 00:15 by `hold-1212b`.)
- **`literally` comes back; `loosely` / `precisely` belong to each value type** (**Dan**, 2026-12-13 00:40): `literally` compares each value's original written form, no conversion, no tidying; every value keeps that form as a member. Changes 13:00. Not built. (Recorded 00:40 by `hold-1212b`.)
- **`enter` types; `clear` and `overwrite` are outcome verbs** (**Dan**, 2026-12-13 00:46): an action verb names the input, an outcome verb the end state; `enter` adds to what is there (changes `enter` replacing it). Not built. (Recorded 00:46 by `hold-1212b`.)
- **`set … to` replaces `overwrite`** (**Dan**, 2026-12-13 00:53): an outcome verb, element first then `to`; each type defines how. Asked: `set` on a saved name. Not built. (Recorded 00:53 by `hold-1212b`.)
- **`set` on a saved name writes it clean** (**Dan**, 2026-12-13 00:57): history wiped, one value; `set "a.b"` changes only `b`. Asked: `a` missing. Not built. (Recorded 00:57 by `hold-1212b`.)
- **`set` builds a missing path** (**Dan**, 2026-12-13 00:58): `set "a.b" to 5` creates `a`, as `save` already does; a query path writes only into its matches. Not built. (Recorded 00:59 by `hold-1212b`.)
- **The raw page query goes** (**Dan**, 2026-12-13 01:01): `where the query is "css=…"` dropped as locked; `where` stays for comparing a part. Not built. (Recorded 01:01 by `hold-1212b`.)
- **`with` takes parts; `where` freed** (**Dan**, 2026-12-13 01:09, unsure): `the Textbox with a label containing "Na"`; lowercase marks a value type; changes the 01:45 lock. Not built. (Recorded 01:09 by `hold-1212b`.)
- **No `value` word to mark a part** (**Dan**, 2026-12-13 01:10). (Recorded 01:10 by `hold-1212b`.)
- **The colour states go** (**Dan**, 2026-12-13 01:14): `is red` and `the red Button` dropped; `the Button with a colour equaling 'red'`. Raised: `with 'red' colour`. Not built. (Recorded 01:15 by `hold-1212b`.)
- **A value in front of a part's type is the short form of equals** (**Dan**, 2026-12-13 01:17): `the Button with 'red' colour`; the long form for other comparisons; the blocks print the shortest. Not built. (Recorded 01:17 by `hold-1212b`.)
- **`get … matching` folds into the pattern match** (**Dan**, 2026-12-13 01:18): `save the /…/ match in … as "name"`. Not built. (Recorded 01:18 by `hold-1212b`.)
- **`Match` is an element type** (**Dan**, 2026-12-13 01:20 to 01:52): what a pattern or a value type's pattern finds in text (`every phone Match in the Address`); with no context it searches the page's text; read as its text; named groups by name, numbered groups `.1g`; a value type can be written as a literal, an element type can only be found. Replaces lowercase `match` (02:46, 01:18). Not built. (Recorded 01:53 by `hold-1212b`.)
- **A member holding a list is plural** (**Dan**, 2026-12-13 ~01:31): `.phone` / `.phones` one member. Not built. (Recorded 01:53 by `hold-1212b`.)
- **Looping over Matches** (**Dan**, 2026-12-13 01:54): `for every phone Match in the Address:`; `save every phone Match … as "phones"`. Not built. (Recorded 01:54 by `hold-1212b`.)
- **`data` value type with JSON, YAML, XML variants** (**Dan**, 2026-12-13 02:03): the original form kept; conversion drops extras in the copy only; file editors edit the file. Not built. (Recorded 02:04 by `hold-1212b`.)
- **A save with no `as` is named after what it found; `get` is a similar word to `save`** (**Dan**, 2026-12-13 02:05). Asked: the name for a raw pattern or literal. Not built. (Recorded 02:05 by `hold-1212b`.)
- **The default name falls back to the type's own name** (**Dan**, 2026-12-13 02:06): `match`, `text`; no general key. (Recorded 02:06 by `hold-1212b`.)
- **`get` fetches without saving** (**Dan**, 2026-12-13 02:08): gives `it` / `them`, no saved name; changes 02:05 (`get` no longer a similar word to `save`). Not built. (Recorded 02:08 by `hold-1212b`.)
- **`Data` element type with Table, Row, Cell variants; `query` value type** (**Dan**, 2026-12-13 02:16): `get every 'users[active].name' query Data in {{data}}`. Not built. (Recorded 02:16 by `hold-1212b`.)
- **A query in front of `Data` needs no type word** (**Dan**, 2026-12-13 02:18): `get every 'users[active].name' Data in {{data}}`; a query shaped like a number or date takes `query`. Not built. (Recorded 02:18 by `hold-1212b`.)
- **`wait for` takes the meaning the type defines** (**Dan**, 2026-12-13 02:24): element until displayed, Loading until gone, a duration that long; a state in front to be explicit; no `to be checked`. Asked: `wait until` with a claim. Not built. (Recorded 02:24 by `hold-1212b`.)
- **`until` is an opener that loops; `wait until` dropped** (**Dan**, 2026-12-13 02:26): `until {{count}} is greater than 5, wait 1 second` polls; with a colon it loops over nested steps. Not built. (Recorded 02:26 by `hold-1212b`.)
- **`while` goes; a loop's limit is an `or` condition** (**Dan**, 2026-12-13 02:29): `until … or the step's duration is greater than 30 seconds`; a project setting caps loops overall. Raised: `until` ending its condition like `if`. Not built. (Recorded 02:30 by `hold-1212b`.)
- **`until` ends its condition with `then`** (**Dan**, 2026-12-13 02:30). For the research: naming a step's running time and pass count, assumed to exist. Not built. (Recorded 02:31 by `hold-1212b`.)

**Locked, Dan, voice, 2026-12-13 02:31 ("let's lock in everything we held today"):** every line of this section recorded after the 21:30 lock, from 23:15 to 02:30, except what a line marks as asked, raised, not settled or for the research. (Recorded 02:31 by `hold-1212b`.)
- **`color` and `regex`** (**Dan**, 2026-12-13 03:16): the value types' spellings, as in the code; `colour` and `pattern` in earlier entries mean these. (Recorded 03:16 by `hold-1212b`.)
- **`has` is the claim form of `with`; `has a value` is `has` with the part `value`** (**Dan**, 2026-12-13 03:19): claims are `is` with the filter form, or a word's own claim form; no exceptions. Not built. (Recorded 03:19 by `hold-1212b`.)
- **An opener is a position; `for` is a relation** (**Dan**, 2026-12-13 03:25): sorting only; an action with a colon hands its result down. (Recorded 03:25 by `hold-1212b`.)
- **`that` turns any claim into a filter** (**Dan**, 2026-12-13 03:28): a structure word; every claim has a filter form (`the Cell that was displayed`); changes batch 19. Asked: which form the blocks print. Not built. (Recorded 03:28 by `hold-1212b`.)
- **The blocks print the shortest filter form** (**Dan**, 2026-12-13 03:29). **`wait for 1 second`; bare `wait 1 second` goes** (03:31). **`for` is a similar word to `in`** (03:35): the thing is the context and `it`; no loop without a how-many word; replaces 20:12. Not built. (Recorded 03:35 by `hold-1212b`.)

**Locked, Dan, voice, 2026-12-13 03:36 ("lock everything"):** every line of this section from 03:15 to 03:35. Open questions stay open (`docs/review/handover-2026-12-13-grammar.md`). (Recorded 03:37 by `hold-1212b`.)

## 18. The grammar review, 2026-12-13 03:42 onward (chat `grammar-review-1213`): fixes to the record, and Claude's calls

Asked by Dan, typed, 03:42: a deep review of the core grammar, syntax, lexicon and every word's category; "make judgment calls and fix what needs fixing … record every judgment call and every fix". **None of this is held or locked.** The fixes (F) bring the record in step with a decision already in it. The calls (J) are Claude's and wait for Dan's yes. Full wording: `docs/design.md`, the entry "The grammar review of 2026-12-13"; reasons, and the questions for Dan: `docs/review/grammar-review-2026-12-13.md`. Nothing is built into the reader.

**Fixes to the record**

- **F1** `for` as the "neutral opener" (14:22, 20:12, 20:15, 03:25) now points at 03:35 (`for` is a similar word to `in`).
- **F2** `wait 1 second` in the 02:26 example reads `wait for 1 second` (03:31).
- **F3** "`precisely` never converts" (13:45) points at 00:40 (`literally` has that job).
- **F4** Inventory: the similar words `invisible` / `hidden` and `with` / `containing` were locked and not listed.
- **F5** Inventory: locked words that were missing (ten states of 2026-12-05, `true` / `false` / `truthy` / `falsy` of batch 32, `;`, `->`, `given`, the range `to`, `does not`, `boolean`, `element`, `lowercase`, `uppercase`, `times`, the tagged literals, `run`'s slot words).
- **F6** Inventory: `not in` is `not` and `in`, not a word.
- **F7** Inventory: `#2` is the after-the-type form of the position `2nd`; `every 2nd` is `every` and a position.
- **F8** Inventory: `raw`, `mask`, `key` are value types; the category "value word" is gone.
- **F9** Inventory: every relation has the same three positions.
- **F10** `loose-address` is a variant of `address` (02:56).
- **F11** The 02:05 default save name changes batch 31's "keys are always explicit".
- **F12** Inventory: ten dropped spellings that were missing from the list.
- **F13** The inventory check follows the case rule (`Data` / `data`).
- **F14** "`or` only in checks and conditions" (19:01) points at 20:00 (`or` on an action's target).

**Claude's calls (for Dan)**

- **J1** Three layers: structure (fixed), grammar words in a fixed slot (meaning overridable, a word can be added), vocabulary (open).
- **J2** `then` and `that` are marks.
- **J3** `select`, `attach`, `switch to`, `accept`, `dismiss`, `wait for` are outcome verbs; `take a screenshot` a flow verb.
- **J4** `return` is a verb by position, marked fixed.
- **J5** `overlaps` is a relation.
- **J6** `contains` stays a comparison word, similar to `with`; the family is a question for Dan.
- **J7** The count position takes a how-many word or an ordering comparison's count form; both locks stand.
- **J8** `append` goes (`enter` adds since 00:46).
- **J9** `equals … exactly` goes (`precisely equals`); `about` is open beside `loosely`.
- **J10** A bare `User` goes (`I`).
- **J11** The mark after `for`, `if`, `until`, `as`: follows from 20:57, 02:26, 02:30 and batch 31.
- **J12** Past forms of the claim words with their own verb (`contained`, `had`, `existed` …).
- **J13** A plural with no word is `every` only where members are acted on or judged.
- **J14** `ensure` takes a bare query, as `if` does.
- **J15** The `given` line: `given "x" is <thing>`.
- **J16** `first` / `1st`: two written forms of one position.
- **J17** `within N` is an adverb that stands after the value.
- **J18** The similar-word pairs checked; `every` / `any` are two words, not similar words.
- **J19** The older forms the code still reads are listed apart, undecided, for phase 1.
- **J20** Actors (`I`, `User Alice`) are a category.
- **J21** `error`, `warning`, `info` are parts.
- **J22** `close` ends in `not visible`, not `hidden` (`hidden` needs the thing there since 03:01 and 14:27).

## The grammar at the core (2026-12-13, chat `grammar-review-1213`; calls C1 to C37 of `docs/review/grammar-core-2026-12-13.md`, none held)

- **C1** The backbone is the only reader of steps; the older reader is kept for migration only.
- **C11** Two shared option templates (`action.options`, `action.options.after`) replace five that each served one verb; each verb narrows the option slot to its own kind.
- **C13 to C21** New wordings for older forms: run options with the profile last; `open a new Browser having … set to …`; `take a screenshot of … reaching N pixels around it`; the end step as `pass` / `fail` / `soft-fail the test`, `leave` / `fail this flow`, `leave` / `fail the "X" Step because …`; log levels as verbs; `… options equal / contain …`; `under the hood,` as an opener; named selectors (`the @ui.nameBox`); `for all of {{orders}}:`.
- **C22** `as written` and `ignoring case` are the held adverbs `literally` and `loosely`.
- **C27** Lists join by `and` or `or` without commas; a check after a comma says its own `ensure` (changes the comma rule of 2026-12-03 14:59).
- **C28, C29** `the "Save" Element`; `the Item of`, `the Parent of` and `Group` as types.

