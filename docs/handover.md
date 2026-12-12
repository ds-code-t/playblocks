# Handover: where the work stands (read this first in a new chat)

Written 2026-12-09 10:50 by `planning-1206b`, at Dan's request (voice, 10:45), before he starts a fresh chat. It points to the documents that hold the detail; where they say more, they win. Keep this page current: the chat that changes the state updates it, in the same commit.

## 1. What we are doing right now

**We are refining the step-sentence grammar in the sandbox, before anything goes into the application.**

- **The step-sentence grammar** is the English a step is written in, and the blocks that build it.
- **The sandbox** is `sandbox/grammar/index.html`, also published as Claude artifact `b4cb0eaf-a652-456c-89cb-b02949409893`.
- **It is the place to try the grammar.** It is a single Blockly page, and nothing in it is the real implementation.
- **Changes go to the sandbox first.** Dan looks at the sandbox, and decisions are held and then locked. Only then is a locked change built into the application, as a gap in `docs/review/gaps.md` (now G178).
- **The current version is v10** (2026-12-09 16:55, batches 30 and 31). Earlier versions are kept beside it (`v9.html`, `v8.html`, `v7.html`, `v6.html`).

**The next step:** go through Claude's recommendations for the gaps still open (section 4) with Dan, **one at a time**. They are built in the sandbox in amber, marked [R]. Each one is talked through, then held, changed or dropped. When Dan says "lock", the held ones are locked as the next batch (batch 30). Then the sandbox is updated, and when Dan asks, G178 is built in the application.

## 2. How Dan wants to work (from his own words)

- **Plain words, one item at a time.**
  - Don't push him to move on or to hold something ("don't push me").
  - Don't interrupt him while he is thinking; when he says pause, wait.
  - On a voice call, keep answers short; when he asks for yes or no, answer yes or no.
- **"Hold" and "lock".**
  - "Hold" records a decision as held. Mark it held only when he says so or clearly agrees.
  - "Lock" means he approves; locks are recorded in `docs/design.md` (a numbered batch), `docs/review/gaps.md` and `docs/open-items.md`.
  - Compare everything against earlier locks before locking, and say what changes.
- **Recommendations.** When he asks for gaps to be filled, fill them as recommendations, clearly marked and kept apart from what he agreed.
- **The repo on main is the truth:**
  - Follow `AGENTS.md` and `docs/board/README.md` (`node scripts/board.mjs`).
  - Make small commits, rebased on main, and never drop another chat's work.
  - The project memory file `areas/playblocks-open-items.md` mirrors the open list for voice calls.
- **Guiding principle of the grammar** (locked, batch 29): the grammar follows how a sentence reads in English. The order and efficiency of the work is the writer's choice, never re-planned by the engine. Don't design for the shortest form or guess what a test "should" be.

## 3. The grammar: where it is written down

| Document | What it holds |
| --- | --- |
| `docs/research/lexicon.md` | The running lexicon. Sections 1 to 6 hold the word kinds, values, structure, positions, quantifiers, word forms, the claim, references, templates and verbs. Section 7 holds the provisional fill-ins P1 to P10 from 2026-12-09 00:15, built as defaults in the application and still to review. Section 8 holds the block model of batch 29. The table "What these decisions change in PlayBlocks" lists rows 1 to 31. |
| `docs/research/sandbox-v9-plan.md` | Batch 29's plan:<ul><li>section 1, what is held;</li><li>section 2, the kinds of piece (the typing discipline);</li><li>section 3, the join rules;</li><li>section 4, the blocks;</li><li>section 5, the + menus and keyboard;</li><li>section 6, the layout;</li><li>section 7, the open gaps, with what is held;</li><li>section 8, what was built.</li></ul> |
| `docs/research/quantifiers-worked-examples.md` | The quantifier truth table. **Out of date on the words:** written for `every`/`any`/`no`. Batch 29 splits them into `some`/`all`/`no` for queries and checks, and `every`/`any` for actions. |
| `docs/design.md` | One "Decisions from the lexicon talk" section per batch, newest first, from batch 15 to batch 29. |
| `docs/research/grammar-review-prompt.md` | The standalone prompt Dan gave Claude Fable for an outside review (the language with no PlayBlocks context). `grammar-standalone.md` is the same without the sandbox part. Both describe the grammar **before** batch 29. |

**Batch 29, in short** (locked 2026-12-09 10:30):

- **Blocks:** one check block (`ensure`, `verify`, `wait until`, `wait for`); `if` is the same plus a body. One repeat block. One context block. One action block per slot layout. A word with no meaning of its own in a position is printed by the blocks, never built.
- **Quantifiers:**
  - Queries and checks use `some`, `all`, `no` anywhere in a query.
  - Actions use `every` and `any`: `click any X` acts on each X that exists (none does nothing); `click every X` fails on none by default; `click X` means one.
  - Loops are a `for every` / `for any` block.
- **The claim:** only the subject's own last state or coupling word pops out as the claim; pieces inside a coupling word's object stay put. `exists` is not a claim.
- **Comma lists** run member by member.
- **Lists:**
  - Like beside like makes a list.
  - `and` goes before the last item; `or` is allowed only in checks and conditions.
  - In text, items are separated by spaces, and an item with a space is wrapped in single quotes.
- **`of` and `with` are inverses.**
- **Outside the sentence grammar:** `where`, `run scenario` and `run flow` are steps of their own, and exactly-one matching is run-time behaviour.
- **The + on any piece** offers every legal join; blocks connect only in legal ways.

## 4. Open gaps, in order

**Progress 2026-12-09 16:55 (chat `review-1209`): batch 31 locked and sandbox v10 built and published** (same artifact; `v9.html` kept). v10 builds G179 and G180; its Rules tab lists six judgment calls to review (every Nth kept, group parentheses, line joining on drop, the end dropdown, layout in localStorage, inline `if` only as the collapsed view). Next: Dan reviews v10 and the calls; the application build of G178 to G180 when he asks. 21:50: v10 gained Portfolio and Gallery tabs, phrases on one line (every step block can follow another on the same line, from the ending dropdown, per batch 31), and a muted melded look (Dan 21:39 to 21:47). 21:57: dropping a step block at a phrase's end joins it to the line; + at each phrase's end; condition clauses; "Chained like real tests" portfolio section (patterns from pickleball's maven-consumer-project features, not its syntax).

**A. Claude's recommendations, built in the sandbox (amber [R]), to go through one at a time** (`docs/research/sandbox-v9-plan.md`, section 7; the sandbox's Rules tab lists them):

1. **R3:** a verb dropped after a verb starts a new phrase, and its empty object becomes `it`. A verb with no object is an error, except keyboard verbs, which act on the focused element.
2. **R4:** `ensure` stops on failure; `verify` records the failure and carries on (as built).
3. **R5:** `between` takes a list of exactly two.
4. **R6:** limit words are `for up to 3 minutes` and `at most 5 times`, instead of `or` (the locked wording is still `or …`).
5. **R7:** `refresh` exists and reloads the page.
6. **R8:** `else` is an optional second body on `if`.
7. **R9:** a template takes the type of its slot; a bare `{{x}}` stays untyped.
8. **R10:** no `in each`; `the 2nd Cell in every Row` already says it.
9. **R11:** one tab geometry for every join (no gaps), a shape for each kind, wrappers sizing to their contents.
10. **Single quotes are required only inside lists;** outside them, the longest known type name works without them.
11. **`not` is a switch** (·/not) on a state or coupling word, not a block.
12. **Sandbox design choice:** a coupling word holds its object inside it (a wrapper), so two filters on one thing print `and` and nested pieces never take the claim. Say so when going through R11.

**B. Also open on the grammar:**

- **The provisional fill-ins P1 to P10** (lexicon section 7): built in the application as defaults on 2026-12-09, never reviewed.
- **Not yet built in the application:**
  - batch 29 itself (G178);
  - the names `.live` and `.query` (Dan: talk about them again now that the build is done);
  - the quantifiers worked-examples note, which needs rewriting for batch 29's words.

**C. Not grammar, still open** (`docs/open-items.md`):

- the judgment calls of the 2026-12-09 build: 116, summary `docs/review/build-2026-12-09.md`;
- batch F groups 2 to 5;
- batches C to E of group 0;
- the Workbench (item 17's own session; it includes redesigning the Workbench blocks to the sandbox's pills);
- the data design sessions;
- the attended checks on Casita (G152, G153, G154).

## 5. Using the sandbox

- **Open it** at the link above. The examples bar loads about 22 worked examples. The Reading panel writes each step as text and says how it runs, naming the rule. The Rules tab shows the locked rules, the recommendations and the join table.
- **Build a step** by dragging from the toolbox, or with the + on any piece: left, right, or inside a wrapper or slot. Only legal joins are offered or accepted. Enter adds a list item; Delete removes a piece and closes the chain.
- **Change it:**
  1. Edit `sandbox/grammar/index.html`. It is one file: the join table `RIGHT`/`FIRST` and `legal()` drive the connection checker, the + menus and the printed words.
  2. Keep the old version as `vN.html`.
  3. Test in headless Chromium: load every example from `window.pbSandbox` and check the readings, the refused joins and the gaps between pieces (each join overlaps by exactly the tab, -8 px).
  4. Publish to the same artifact (`b4cb0eaf-a652-456c-89cb-b02949409893`), with its own files and the previous version kept.
  5. Update `sandbox/grammar/README.md`.
- **Live link.** The page has a live link through the artifact's database (`repl/cmd`, `repl/out`, `repl/state`), so a chat can load examples or blocks into the page Dan has open.

## 6. The application

- **Built through batch 28:** the 2026-12-09 build, summary `docs/review/build-2026-12-09.md`. On main, the unit tests, types and lint pass, and the end-to-end suite has 196 pass, 0 fail and 6 skipped of 202.
- **The grammar core** is `src/lexicon/`. The Workbench serves it to the browser (`src/workbench/libserve.ts`).
- **Batch 29 is not built in the application yet** (G178). It waits for the recommendations to be settled in the sandbox.
- 2026-12-09 23:30 (review-1209): full review of the older consumer features done; shapes rewritten in our grammar and added to sandbox v10 (artifact version 1796883218-b7f9). Review and judgment calls in docs/research/pickleball-chaining-review.md. Inline else is a new judgment call for Dan.
- 2026-12-09 22:40 (review-1209): per Dan, phrases chain sideways (NP drawn at the right edge, like a piece's R) and tabs/notches are flat until a drag starts. Artifact version 1796884623-7ed2.
- 2026-12-10 13:43 (review-1209): held (not locked) the log and container split, in design.md under "The log block's type". Also brainstormed, in chat only and not held: look C (thin walls that thicken on click), folding nested steps behind a line, and pieces folding into pills.
- 2026-12-10 13:44 (review-1209): held (not locked) the look of nesting and folding from the chat mockup. Not built: sandbox first when Dan asks, then PlayBlocks.
- 2026-12-10 14:03 (review-1209): held (not locked) the two-slot check (subject and claim, no automatic pop-out, no third slot); it changes the earlier "claim pops out" decision. Not built.
- 2026-12-10 (review-1209): built the held two-slot check, the narrower plus after a coupling word and the clause entry in the sandbox; added Reload (keeps the bench) and Reset buttons. Artifact version 1796937113-ee69.
- 2026-12-10 13:19 PT (review-1209): sandbox: even heights in a chain, faint ▾ for options that are off, empty slots open a legal()-checked menu with typing. Artifact version 1796937841-a691.
- 2026-12-10 15:18 (review-1209): held (not locked) the allow-list idea: terms narrow what they couple with through the editor's own menus with check boxes; both sides must allow; categories are fixed grammar law. Open: profile conflicts, a type in several categories.
- 2026-12-10 15:31 (review-1209): held (not locked) tags: many per element, a tag library per profile (inherited, overridable), tags group but never filter, a removed tag in use stays as an error with its origin; variants keep one base. Next with Dan: tags on a whole profile.
- 2026-12-10 15:40 (review-1209): held (not locked) variants as a real contract: a variant allows at least what its base allows; only profiles narrow.
- 2026-12-10 15:44 (review-1209): held no tags on profiles (tags on vocabulary only) and restated the variant contract.
- 2026-12-10 15:45 (review-1209): held that every word in the lexicon is defined, overridden and can build on another the same way; flagged the clash with the 09:46 meaning of "variants".
- 2026-12-10 15:51 (review-1209): held variants (09:46 meaning) vs builds on; built the mock profile editor (`sandbox/grammar/profiles.html`). Artifact version 1796943347-2feb. Next: Dan looks at it.
- 2026-12-10 16:47 (review-1209): held the pick menus (tag groups, one filter-and-type box, define-on-the-fly at the narrowest scope with a warning for wider, undefined words marked), and one it/them block whose form follows the grammar. Next with Dan: variants (whether a profile can drop one).
- 2026-12-10 17:02 (review-1209): Dan locked every hold of the day as batch 32 (design.md, "Decisions from the voice talk, batch 32"; G181). Building it all into the sandbox now.
- 2026-12-10 17:15 (review-1209): batch 32 built in the sandbox (artifact version 1796948172-0c6c); judgment calls in design.md under batch 32. Next: Dan reviews it.
- 2026-12-10 17:19 (review-1209): held (not locked) dropping "builds on" (changes batch 32): ordinary referencing or copying instead, no contract. Profile editor still shows it.
- 2026-12-10 17:26 (review-1209): held (not locked) variants simplified: a variant = a named definition keeping its parent's contract; dragging it into the parent's lookup makes its query a subquery of the parent's; otherwise plain referencing; no "builds on" or "acts as".
- 2026-12-10 17:30 (review-1209): held (not locked) no scopes inside definitions, and variants sliding out from their type in the menus.
- 2026-12-10 17:41 (review-1209): held (not locked) who owns an override: element overrides beat the word's profile default, pair overrides beat both; at most two operands (owner and input), owner side fixed per category; lists run per item; a place like "between B and C" is one operand.
- 2026-12-10 17:43 (review-1209): held (not locked) guiding principle 24 in AGENTS.md: the grammar is the logic, not a check run afterwards (Dan stressed it).
- 2026-12-10 18:03 (review-1209): held (not locked) wildcard references (dashed, explicit run-time error, narrowable), key as a value type variant of text tagged metadata, "keyboard key", it/them skip metadata, tags with a shown switch and live rules, built-in hidden locked tags.
- 2026-12-10 18:17 (review-1209): held (not locked) the menu tree (References, tag groups at top level, Other elements, Value types, Counts, States, Relations, Order, Quantifiers, Group; three entry kinds; empty categories hidden; order by slot) and value types instead of values. Next with Dan: the rest of the menu.
- 2026-12-10 18:27 (review-1209): held (not locked) variants shown only under their parent unless tagged, and boolean as the true-or-false type with type words converting after the value.
- 2026-12-10 18:30 (review-1209): held (not locked) the lexicon rule: element types are things to find (capitalised), value types are the nature of the data (lowercase).
- 2026-12-10 18:33 (review-1209): held (not locked) dashed value type names, the on-off variant of boolean, and unset values (falsy, neither true nor false, with a clear message).
- 2026-12-10 18:46 (review-1209): held (not locked) how a value type is defined (recognise, convert, word meanings, entry, default; literal or suffix; variants map to the parent's canonical form).
- 2026-12-10 18:55 (review-1209): held (not locked) grain: per type and variant, widened by lossy conversions, combined in comparisons, overridden by `within` (one word, margins only); the value-type variant contract restated.
- 2026-12-10 19:06 (review-1209): held (not locked) grain as a band only (default), periods as ranges with exact edges, no snap-down, rounding only as a conversion, exact types with a grain of zero.
- 2026-12-10 19:18 (review-1209): held (not locked) the format-for-comparison slot (this/other, no side effects, owner's rules on both sides), definition blocks as their own family, and a return step inside definition slots. Kept for discussion, not held: the mandatory/optional field split of a value type.
- 2026-12-10 19:43 (review-1209): Dan locked everything held since 17:02 as batch 33 (design.md "batch 33" index; G182; AGENTS.md principle 24 now locked). Open: review of "formats" for value-type variants (Claude's review in the chat and design.md), Relations split, Measures, step rows, value-type field split. Batch 33 not built in the sandbox.
- 2026-12-10 20:24 (review-1209): held (not locked) "variant" as the one name for value-type formats too, and members: text, content, value as value types with a member slot on every type; raw fixed as exactly what was entered (to check against the 12-08 raw tag).
- 2026-12-10 20:36 (review-1209): Dan locked batch 34 (G183): variant for formats, members, original, values wrapped in their type, lazy members, element and value types both types. Now discussing the type word before a value (R9).
- 2026-12-10 20:40 (review-1209): held (not locked) `::` as the declaration separator (R9). Open: whether declaring and converting are one idea with different strictness, and where a date Textbox's format lives.
- 2026-12-10 20:45 (review-1209): Dan locked batch 35 (G184): value type words only after the value; `::` and the prefix form dropped. Dan paused; everything open is in `docs/research/open-after-batch-33.md`. Next chat: start there, one item at a time.
- 2026-12-10 22:09 (review-1209): held (not locked) conversions between variants: both ways to the parent (the way back may be partial), siblings through the parent, optional direct sibling conversion as an override.
- 2026-12-10 22:31 (review-1209): held (not locked) any-to-any conversion between value types: default route through the text member and the target's recognise rule, optional direct pair conversions that win, chaining.
- 2026-12-10 22:39 (review-1209): held (not locked; changes batch 33) no per-conversion loss: each type's tolerance absorbs its own rounding. Open: nearest colour name within a perceptual tolerance (OKLab, Delta E), and the fixed stored form per type (colour: RGB plus transparency).
- 2026-12-10 22:43 (review-1209): held (not locked) a fixed stored form per value type (colour: RGB plus transparency), nearest colour name within a perceptual tolerance, computed on demand, and the colour block showing a swatch editable by name or picker.
- 2026-12-10 22:47 (review-1209): held (not locked) the standard CSS name list for colour with the nearest name always returned; perceptual tolerance only for comparing. Open: `exactly` as a comparison modifier (today a count word) versus `within 0`.
- 2026-12-10 22:50 (review-1209): held (not locked) `exactly` as tolerance zero, one meaning: a count is a comparison of a number, so count words and comparison modifiers are the same words (`3 Rows within 1`).
- 2026-12-10 23:03 (review-1209): held (not locked) `within` on any comparison in the type's unit, and `about` as a second, looser tolerance slot per type (colour: Delta E about 15); four levels exactly / plain / about / within N. Open: the spoken unit name for colour distance.
- 2026-12-10 23:11 (review-1209): held (not locked) the optional default unit slot (what a bare number means for a type; independent of tolerance); no unit word for colour; within overrides tolerance and about.
- 2026-12-10 23:12 (review-1209): Dan locked batch 36 (G185): conversions, colour distance and names, exactly, within, about, default unit. Open list unchanged: `docs/research/open-after-batch-33.md`.
- 2026-12-10 23:22 (review-1209): Dan locked batch 37 (G186): `original` = the input to the last conversion, with its type; step back with `original original`; saving a text member starts a fresh chain.
- 2026-12-10 23:24 (review-1209): added to batch 37: the text member gives a plain text value with no history (like a quoted string), cutting the chain inline.
- 2026-12-10 23:26 (review-1209): held (not locked; changes batch 37 back) no value history: a conversion gives a plain new value; `original` is what was typed or read in for that value; keep earlier values explicitly by saving.
- 2026-12-10 23:28 (review-1209): Dan locked batch 38 (G187), replacing batch 37: no value history; members give plain values.

- 2026-12-10 23:33 (review-1209): batch 39 locked (G188): one conversion mechanism, in docs/design.md under batch 38. Not built.
- 2026-12-11 00:13 (review-1209): Dan dropped the old batches 37 and 38 (G186, G187). New batch 37 (G186): the value member gives the original unless the type defines its own value. Dan will add to batch 37. Batch 39 unchanged.
- 2026-12-11 00:15 (review-1209): batch 39 (G188) folded into the new batch 37 (G186). Latest batch is 37, still open.
- 2026-12-11 00:18 (review-1209): value-type fields held (required: name, recognise, maps-to-parent for variants; optional adds description and example values); goes into batch 37 when done. See docs/research/open-after-batch-33.md item 1.
- 2026-12-11 00:25 (review-1209): splitting Relations dropped; cosmetic menu organisation left to the end (Dan).
- 2026-12-11 00:26 (review-1209): "Measures" and the step rows parked for the end with menu organisation. Next design item: where a date Textbox's format lives.
- 2026-12-11 00:42 (review-1209): held the date-format and type-bubble ideas (docs/research/open-after-batch-33.md item 4), for batch 37 when done.
- 2026-12-11 00:49 (review-1209): held "operations branch on what fills each side" (item 4), for batch 37 when done.
- 2026-12-11 00:59 (review-1209): held parse before resolve, strict typing at references, element bubbles for references, and saved queries (`query` value type) (item 4), for batch 37 when done.
- 2026-12-11 01:01 (review-1209): batch 37 locked with all holds from 00:18 to 00:59 and one general `element` type. Only menu organisation (parked) stays open. Building 33 to 37 into the sandbox.
- 2026-12-11 01:30 (review-1209): batches 33 to 37 built into sandbox/grammar (index.html and profiles.html); see the README note. Checks: pf (only the 5 intended value readings changed), ph, drop, v10test, v10check, two, slot, grey, b32, defweb, prof, prof2, new b37 and prof3, all without errors.
- 2026-12-11 01:58 (review-1209): held and built "+ adds, × takes away" (docs/design.md, after batch 37); ordinal reads as one word.
- 2026-12-11 02:17 (review-1209): full sandbox review against batches 18 to 37 (docs/research/sandbox-review-2026-12-11.md); fixes published; 7 items still open there.
- 2026-12-11 02:30 (review-1209): while Dan was away, built review items 1 to 5, rebuilt the profile editor as a dashboard, added project views (project.html). 18 judgment calls listed in docs/research/sandbox-review-2026-12-11.md for Dan.
- 2026-12-11 02:45 (review-1209): second full review (all checks pass, placeholder now reads "is truthy") and UI polish: desktop layout with views and examples in the top bar and the reading beside the bench, thin-wall example cards, styled + menu, shared bar colours. Calls 19 to 23 in docs/research/sandbox-review-2026-12-11.md.
- 2026-12-11 03:20 (review-1209): five deep passes over batches 15 to 37 against the sandbox; locked words added (label, raw/mask/resolve/unmask, ignoring case, has a value, for no, run flow/scenario, where, all count words), printed order enforced, as/limits/try made consistent on steps, else pairing flagged, toolbox follows the menu tree. See docs/research/sandbox-review-2026-12-11.md.
- 2026-12-11 03:45 (review-1209): keyword and block-configuration pass: every locked word and block shape looked up in the sandbox; missing ones added (more value types, is a Type, any of / all of, actors and do not, step pills as conditions, within on a count, colour states, repeat count as a value slot, one and/or joiner). New checks locked.mjs (61 locked sentences, exact text) and deep.mjs. Calls 24 to 36 and one open question (two shapes of else) in docs/research/sandbox-review-2026-12-11.md.
- 2026-12-11 04:30 (review-1209): deep review of logic, grammar, lexicon and blocks. New check `sandbox/grammar/checks/uniq.mjs` (no two block shapes may read the same) found and fixed real cases: one value-type catalogue for every menu; a value block never prints a type word; a wrapper takes everything after it inside; a name is never a bare number; a plural means all in every claim block; every Nth only as `for every 2nd …`; `as` on every step; `color`. Calls 37 to 46 and five open questions in docs/research/sandbox-review-2026-12-11.md.
- 2026-12-11 05:30 (review-1209): at Dan's request, all judgment calls made and built: the sandbox grammar is now one table and one reading of a chain (docs/research/grammar-model.md, 18 decisions, held not locked); the five open questions closed (else as lines, the all piece, for no kept, is never takes a value, one article rule). Verb-form study (docs/research/verb-forms-and-precedence.md): placement carries order of operations (# takes ranges and from last), that-clauses carry nesting. New check nest.mjs. All checks pass.
- 2026-12-11 08:32 (review-1209): Dan held, by voice, else as sections of the line's C shape with a vertical plus on the line's first block (replaces call 7, else as lines). Recorded in docs/design.md; not built yet.
- 2026-12-11 08:40 (review-1209): built Dan's 08:32 hold, else as sections of the line's C shape with a vertical plus (check: sandbox/grammar/checks/else.mjs). Started docs/research/grammar-changes-log.md, the running list of grammar, keyword and connector changes since the review runs; every chat that changes the grammar adds to it.
- 2026-12-11 08:55 (review-1209): Dan tried the else sections. Fixed: a line with steps or sections under its colon takes no more phrases after it. The vertical plus is now a labelled "else if / else" button with a small C. Open: the trailing if looks short beside the tall C of the line's first block.
- 2026-12-11 09:00 (review-1209): toolbox Conditions shows the if as a step, as a phrase and on one line (no separate else blocks); a faint C shows under a line while an if is dragged near its end; the toolbox categories wrap onto rows and the grip under them sets the toolbox height (double-click resets). Open: tint the C green when an if at the end of the line opened it, or keep the first block's colour.
- 2026-12-11 09:02 (review-1209): Dan held, by voice, a query as one selectable entity and a separate query view that draws what a query means (editable, as an experiment). Recorded in docs/design.md; not built until he says.
- 2026-12-11 09:22 (review-1209): Dan held, by voice, the nesting rule: a filter (with included) attaches to the nearest thing, goes back up a level after and; that-clauses are written by the blocks. In docs/design.md and the changes log.
- 2026-12-11 09:26 (review-1209): Dan added to the query-view hold: a list is drawn as its own entity with its items as children; the verb agrees (contains / contain) but agreement never decides where a filter applies.
- 2026-12-11 09:27 (review-1209): Dan added to the query-view hold: the claim is drawn as the final filter.
- 2026-12-11 09:30 (review-1209): Dan held, by voice: units that say how a value is written are variants (duration: ms, seconds, minutes, hours, days); units stay only for margins. A pass over every value type is in docs/plan.md.
- 2026-12-11 09:36 (review-1209): Dan held, by voice, `as` after anything writes to the current step's map (nested steps inherit it); `save … as` writes to the flow's map. Under discussion: a single-quoted name right before a query unit as shorthand for `as`.
- 2026-12-11 09:39 (review-1209): Dan held: the text keeps one form, `as "d"`; the blocks show the name as a small subscript tag. Single-quoted name shorthand dropped.
- 2026-12-11 09:44 (review-1209): Dan held, by voice: ensure, verify, try are one slot with a drop-down; inside if / else if the same slot reads `if able to` (try) and `if verified` (verify); ensure not offered there. Sandbox not yet changed to match.
- 2026-12-11 09:51 (review-1209): Dan held, by voice: every step can nest (colon written by the text, never placed); one if in the toolbox; a line ending in an if gets a then-body and a faint else shadow while dragging. Not built yet.
- 2026-12-11 09:56 (review-1209): Dan held, by voice: the grammar does not police wording (only ambiguity and errors); `do not` confirmed, run-time negation via a true/false slot; a raw phrase as an opt-in escape hatch from parse before resolve.
- 2026-12-11 09:57 (review-1209): Dan: ambiguity from the writer's wording is flagged and theirs to fix; ambiguity the grammar forces is ours to fix. Editor-only hints stay (batch 28's literal do-not hint) and never show in the log as warnings.
- 2026-12-11 09:59 (review-1209): Dan confirmed the actor: in front of a step, the verb agrees (-s form), checks take one too.
- 2026-12-11 10:02 (review-1209): Dan confirmed `within` after a count (no margin type; the unit may be written: `3 Rows within 1 Row`).
- 2026-12-11 10:06 (review-1209): Dan held: `is` with a value is its own comparison word (default = equals, separately overridable); `is a Type` allowed in filters. Sandbox not yet changed.
- 2026-12-11 10:11 (review-1209): Dan held: after `is`, `a` = type check, `the` = found element; `a` not on the subject side (use some); a/the switch on the slot in the blocks; label an optional member.
- 2026-12-11 10:11 (review-1209): Dan reopened `a` / `the` after `is` and stepped away; review paused before `any of` / `all of`. Nothing to build until he says.
- 2026-12-11 10:49 (review-1209): Dan held: `is a` one keyword (type check), `the` after `is` a found element; capital `Element` the general type; lowercase `element` kept (strict). Review resumes at `any of` / `all of`.
- 2026-12-11 10:54 (review-1209): Dan held: the group's joiner is one drop-down (or, and, none of, N of, at least N of); any of / all of dropped. Sandbox still has any of / all of.
- 2026-12-11 11:00 (review-1209): Dan confirmed the sealed slot and the expression; held "source" (typed in, reference, sealed slot, expression) as an axis separate from value type. The next batch's instructions include investigating the category breakdown for elegance and cohesion (docs/open-items.md).
- 2026-12-11 11:01 (review-1209): Dan locked: an investigation to-do list separate from the build (docs/research/investigations.md), worked through before a build; large findings go to Dan first. First item: the category breakdown of the grammar.
- 2026-12-11 11:15 (review-1209): Dan held "name match" as the definition block for a name in front of a type (default: name member, exact; overridable to read anything). `ignoring case` itself not yet confirmed.
- 2026-12-11 11:22 (review-1209): Dan held: the name match reads the label member (label's own default logic); `labelled` is the explicit form, shown when an option like ignoring case is added; ignoring case confirmed; every comparison word is filter and claim (equaling / equals).
- 2026-12-11 11:30 (review-1209): investigations 3 and 4 added: comparison modifiers (ignoring with a list; a stricter direction; modifiers compare, value types read) and value types as a pure form with written variants (phone, SSN, zip, address, money …).
- 2026-12-11 11:33 (review-1209): investigation 4 extended: members vs variants, reading members with a dot ({{x.zip}}), and libraries to evaluate (libphonenumber-js, libpostal/node-postal, parse-address, i18n-postal-address).
- 2026-12-11 11:35 (review-1209): investigations split: 4 = the concept (pure form, variants by country, members, composite types such as `person`), 5 = specifics (libraries, concrete types, addresses worldwide).
- 2026-12-11 11:42 (review-1209): investigation 4 gains the data generator: a generate slot on every value type, a default generator, the type saying what is unique, timestamp-plus-random uniqueness (ULID / UUIDv7), small values need a record or accept rare repeats.
- 2026-12-11 11:55 (review-1209): library survey done, docs/research/value-type-libraries.md (linked from investigation 5).
- 2026-12-11 12:05 (review-1209): second survey (value-type catalogue and generation) in docs/research/value-type-catalogue.md; Dan's member consistency rule, cascading drop-downs and table-as-generator in investigation 4.
- 2026-12-11 13:43 (review-1209): Dan accepted the ~40 ship-first value types as the starting set (held); composites nest to any depth and generate through one mechanism, always valid, random by default.
- 2026-12-11 13:44 (review-1209): Dan corrected: generating is consistent by default, but overridable like everything else.
- 2026-12-11 13:44 (review-1209): Dan reaffirmed principle 22 (everything is definable and overridable) as the global guiding principle; AGENTS.md updated to name the newer cases (generators, consistency rules, recognisers, modifiers, name match, ambiguity handling, hints).
- 2026-12-11 14:04 (review-1209): investigation 4 extended (reserved values replace safe mode; generator as a slot; overriding inside a profile; data and behaviour members, all functions; caller as an argument; caching like steps with per-instance maps, one previous copy kept; lifetime by reference). New investigation 6: memory and clean-up across blocks, steps and runs.
- 2026-12-11 14:10 (review-1209): investigation 6 gains the always-on run store (disk, queryable during the run, big payloads as files with handles, one per parallel scenario, pruned at the end) and the rule that heavy things are held in memory only when asked for explicitly.
- 2026-12-11 14:34 (review-1209): investigation 6: terms memory / run store / archive; named things in memory, unnamed raw in the run store, heavy things in the run store with handles; heavy media not captured by default (conflicts with the locked screenshot-after-each-interaction default, asked Dan).
- 2026-12-11 14:38 (review-1209): Dan: logging screenshots (the locked after-each-interaction default) stay logging, fully settable; the run store holds only what the test needs, never capture-by-default. No conflict.
- 2026-12-11 14:40 (review-1209): Dan settled the run store: only saved heavy things go there (the map keeps a reference), nothing unsaved, cleaned up after the run; replay and reports stay with the run record and logs.
- 2026-12-11 14:43 (review-1209): Dan held everything agreed on value types (investigations 4, 5) and on memory / the run store (6); summarised in docs/design.md. The run store lives with the script, not the browser.
- 2026-12-11 15:08 (review-1209): held "has a value" / "is blank" on any thing (design.md). Next review item: "for no".
- 2026-12-11 15:13 (review-1209): held "for no" stays legal, runs nothing, marked in the drop-down. Dead-code shading raised by Dan, being discussed.
- 2026-12-11 15:13 (review-1209): held dead-code shading (design.md). Next review item: "run flow".
- 2026-12-11 15:20 (review-1209): held run scenario → run test, and run flow / run test as ordinary steps. Next: one joiner per level, then the four one-shape rules.
- 2026-12-11 15:26 (review-1209): held `then` as a stored keyword, written inline and before a nested body (changes batch 30). Investigation item 7 added (chaining). Next: one joiner per level.
- 2026-12-11 15:28 (review-1209): held one joiner per level and "make a list" on an item. Next: the four one-shape rules.
- 2026-12-11 15:32 (review-1209): held the typed-value one-shape rule. Dan wants to revisit something before the other three one-shape rules (plural all piece, every Nth via for, name before type).
- 2026-12-11 15:44 (review-1209): held the value-type core as a proposal, investigation item 8. Remaining one-shape rules: plural all piece, every Nth via for, name before type.
- 2026-12-11 15:46 (review-1209): held the plural quantifier drop-down on every plural, always written. Remaining one-shape rules: every Nth via for, name before type.
- 2026-12-11 15:56 (review-1209): held every-for-all, loop tokens and position patterns (investigation 9). Remaining one-shape rule: name before type. Then the parked questions (singular exactly-one; third-level nesting).
- 2026-12-11 16:01 (review-1209): held name-before-type as plain text, and text words reading the label. The four one-shape rules are done. Dan raised query evaluation order (inside-out); being discussed.
- 2026-12-11 16:03 (review-1209): investigation item 10 added (query evaluation order over the composite snapshot). Next: the parked questions (a) plain singular and exactly one, (b) third-level nesting.
- 2026-12-11 16:03 (review-1209): held first match for a plain singular (parked (a)). Next: parked (b), third-level nesting.
- 2026-12-11 16:05 (review-1209): held a bare count meaning exactly that many. Open: parked (b), third-level nesting (proposal: parentheses as the one printed form).
- 2026-12-11 16:14 (review-1209): held `the only`, the four loop words (for every warns on none), and wrapping vs chaining (truth-judging wraps take anything). Open: parked (b), third-level nesting.
- 2026-12-11 16:17 (review-1209): held nearest-attachment with parentheses only when meaning otherwise (parked (b)). The review list and both parked questions are done. Nothing built since 09:00; the build waits for Dan, and investigations.md (items 1 to 10) comes first.
- 2026-12-11 16:20 (review-1209): investigations split into one file each under docs/research/investigations/ (README has the run rules and a prompt to paste), so Dan can hand them to another model. None started.
- 2026-12-11 16:23 (review-1209): next steps written at the top of open-items.md (investigations, then the build of today's holds when Dan says, then the C-shape look and the menu organisation).
- 2026-12-11 16:26 (review-1209): loose ends gathered into open-items "Next" item 4 (the `in any Table … Row #2` question, the grammar-model and verb-form locks, the 46 judgment calls, open-after-batch-33). Chat ended on the board.
- 2026-12-11 17:25 (investigations-1211): investigations 1 to 10 run in order, each with findings written in its file (docs/research/investigations/, "Findings", ending in "For Dan to decide"). Investigate only: nothing held, locked or built; the sandbox and the code are unchanged. Largest points for Dan: quantity as one kind (1); the 16:01 hold makes `contains` read the label while `equals` reads the value (2); `ignoring` plus a list of cleaners, `exactly` as the strict direction (3); the cache and history on things that change, not on every value (4); 34 of 41 value types need no library, the rest as packs (5); "run store" is already the name of the run map's file, and finished named steps outlive their test (6); one chaining rule: an opener takes the rest of its sentence (7); yes to the small core with three corrections (8); `every` on nothing: false in a claim, action and loop to agree (9); a planned query run gives the same answer on 9,677 random queries (10).
- 2026-12-11 18:55 (build-sandbox-1211): Dan walked through the four findings that touch the day's holds (voice and typed, 17:30 to 18:51) and held: comparison words read what the element holds, only the name and `labelled` read the label (changes 16:01); `every` on nothing is a hard failure in an action and a loop alike, settable (changes 16:14); large saved values are plain files named by fingerprint with a reference in RAM, the run store stays as built (replaces the 14:40 run store); a named step's values belong to its test (a code fix); `for 3 Buttons:` is allowed (changes 15:56); the how-many words are one kind. Order of the work, Dan 18:51: notes in the repo, the sandbox rebuilt from the settled rules, Dan tries and locks, then PlayBlocks. Nothing in src/ is changed yet.
- 2026-12-11 19:45 (build-sandbox-1211): sandbox version 11 (`sandbox/grammar/index.html`; `v10.html` kept). One table of how-many words (`QUANT`) now drives the quantity drop-down on both pieces, the loop, the group's front word, legality, number and `it` / `them`: `every` for `all`, `some` tests / `any` acts, `the only`, `for 3 Buttons:`, `none of` / `2 of`. Also `is` with a value / `is a` / `is the`, `labelled`, `has a value` as a filter, plain-text names, `milliseconds` / `hours` / `days`, `run test`, shading under `for no`, a flag on a misplaced `->`. Checks: locked 100 of 100, 739 cards legal, menus and deep clean, uniqueness 0 real clashes (the how-many run included), nest, else and ghost as before. Not built: `as` anywhere, the ensure / verify / try slot, every step can nest, the raw phrase, the value source drop-down. Ten calls of Claude's are listed in the sandbox README for Dan. Nothing in src/ changed; the approved code fixes (named steps end with their test, large values as files) wait for the application stage.
- 2026-12-11 20:52 (build-sandbox-1211): Dan, 20:33: "I can't review it right now. If it looks good to you then just keep going". Looked over sandbox v11 (739 cards read back; one fault fixed: `it` inside a loop written on one line), then built from the holds: ensure / verify / try as one slot (`FAILMODE`: actions and their actor, checks, wrappers, `if` / `else if` with `verified` and `able to`), the raw phrase, the source of a value as its own drop-down, "Make a list of its own". Not built, with reasons in the sandbox README: `as` after anything (collides with the line's own `as`; proposed rule: nearest thing, parentheses otherwise), `do not` as a slot (no text form held), nesting by dropping (drag code). Checks: locked 107 of 107, 762 cards legal, menus and deep clean, uniqueness 0 real clashes. Nothing is locked. Application work that does not wait for Dan's review of the grammar: a named step's values end with their test (approved 18:03), the mask store and the compiled-expression cache getting an owner (investigation 6), large values as files (held 17:58).
- 2026-12-11 20:57 (build-sandbox-1211): built the fix Dan approved at 18:03: a named step's values end with the test that ran it (`src/data/layers.ts`, `useStepOwners` registered in `src/data/context.ts`; the owner is found from Playwright's test info, since a flow's scope is sealed). Type check clean, lint clean on the changed files, 679 unit tests pass. The end-to-end tests were not run here (no Playwright browsers in this workspace); `src/data/datamodel.e2e.ts` reads a named step inside the test that ran it, which still holds. Still open from investigation 6: the mask store and the compiled-expression cache have no owner, the save history is unbounded, and large values as files (held 17:58) is not built.
- 2026-12-11 21:22 (build-sandbox-1211): Dan, 20:58: prioritize integrating everything decided into the core; block cosmetics later. Started the core build (`docs/review/build-2026-12-11-core.md`). Found: the core's grammar module is at batch 28, and a count on a subject or target was read and not used. Built slice 1: `src/lexicon/quantity.ts`, one table for the how-many words (`some`, `the only`, counts; how each tallies as a test and what it takes as an action), read by the check, both relations, the action and the loop head (`LOOP_START`); `for 3 Buttons:` and `for the only 3 Rows:` run through the same path. The held sentences are a test in `src/lexicon` and `src/steps` (`held-2026-12-11.test.ts`): 41 of 57 read, 16 marked todo with their slice. `npm run check` passes. CI: the end-to-end job (two Firefox tests) and the desktop job were failing before tonight on every push, notes-only ones included; the same two tests fail after the named-step fix, so it added none. Next slices, in order: the group's front words; `is the` and `is a` as a filter; `labelled` and `has a value` in the lexicon reader; a unit after a number; the failure-mode slot; `run test` / `run flow` and the raw phrase; what a comparison word reads; large values as files.
- 2026-12-11 21:47 (build-core-1211): Dan, 21:43: "Don't worry about broad testing. Targeted test on chrome and Windows is fine." Recorded in the core build notes. A targeted real-page test of slice 1 in Chrome (`src/steps/lexicon.e2e.ts`, third test) found and fixed two gaps: `some` in an action is now refused where the action runs, and a loop whose set starts with a count now takes what the action would (`lexItems` in `src/steps/run.ts`). The e2e files run here with `CHR=/usr/bin/google-chrome node --test <file>`.
- 2026-12-11 22:03 (build-core-1211): core build, slices 2 to 4a pushed, each with unit tests and lines in the Chrome real-page test (`src/steps/lexicon.e2e.ts`): a how-many word in front of a list (`none of`, `2 of`, `at least 2 of`; lists tally through `quantity.ts`); `is` with a value as its own word (changes batch 17's rewrite to `equals`), `is the …`, `is a <Type>` as a filter; `labelled`. 47 of 57 held sentences read. CI for slice 1 on Windows: only the two Firefox tests that failed before. Left, in order: `has a value` (needs a line from Dan on controls), a unit after a number, the failure-mode slot, `run test` / `run flow`, the raw phrase, what a comparison word reads, large values as files. Found and not fixed: a Checkbox named only by `aria-label` is not found by its name on a bare page.
- 2026-12-11 22:16 (build-core-1211): Dan, 22:06 to 22:09, defined `is` and suggested `Cell contains a number`. Held in `docs/design.md` ("`is`, defined"). Built: `is a <type>` asks what the owner itself is (an element type for an element, a value type for a value: `{{n}} is a number`, `the Cell content is a number`; `the Cell is a number` is false); a comparison word takes a kind of value (`contains a number`, `equals a number`, `starting with a number`, `contains a number or a date`); one rule per value type (`isOfValueType`). Unit tests, Chrome real-page test and `npm run check` pass. Dan, 22:07, thought this was locked for `is`: the record has batch 17 (states and types; `is "x"` read as `equals`) as locked and the value use as held today at 10:06. Also set right in this entry's commit: the clock times in tonight's notes after 20:33, which had been written ahead of the clock.
- 2026-12-11 22:38 (build-core-1211): core build, slice 6 pushed: the failure-mode slot (held 09:44). `verify` / `try` in front of a step or its actor, `try <claim>`, `if verified`, `if able to`, both after `else if`; one reader (`failureSlot`, `src/steps/grammar.ts`) over the existing "if it fails" (stop, soft, ignore). The core reads 58 of the 62 held sentences; the four left are `has a value` (waiting for Dan: what an empty Textbox has) and `run test` / `run flow`. Next: `run test` / `run flow`, the raw phrase, then what a comparison word reads. Notes and calls: `docs/review/build-2026-12-11-core.md`.
- 2026-12-11 22:43 (build-core-1211): core build, `run test` / `run flow` (held 15:20): the existing run step with the kind said (`runs` on the action; `testNamed` in `src/steps/flows.ts` finds the one test with a title). The core reads 60 of the 62 held sentences; the two left are `has a value` (waiting for Dan). Next: the raw phrase, then what a comparison word reads.
- 2026-12-11 22:48 (build-core-1211): the raw phrase (held 09:56): the core already runs it (the dynamic step, and bare templates filled when a step does not read); built only that a failure-mode word a template supplies counts. Its block and warning outline are Workbench work. Next: what a comparison word reads (held 17:35), then investigation 6's items.
- 2026-12-11 23:06 (build-core-1211): slice 8 pushed (what a comparison word reads, held 17:35): the older check and the older finder read what a field holds (`holdsValue` in `src/describe/categories.ts`, the page-engine operand `held`, `isField` / `heldBy` in `src/steps/run.ts`); a dropdown holds its chosen option's words; `matches /…/` as a claim; a filter after a named part. One behaviour change, in the CHANGELOG. **Stopped here at Dan's request (23:02); claim released, chat ended.** Not started: investigation 6's items (large values as files, an owner for the mask store and the compiled-expression cache, a bound on save history) and the Workbench following the lexicon. Open ends of slice 8 and the 18 calls for Dan: `docs/review/build-2026-12-11-core.md`. Nothing built tonight is locked.
- 2026-12-11 23:09 (lock-1211): **Dan locked the definition of `is`** (voice, 23:08: "lock in the ideas about the is keyword"): with a value it means what `equals` means unless defined otherwise, with a state it asserts the state, with `a` and a type it asserts what the owner itself is (an element type for an element, a value type for a value); what an element holds is asked with a comparison word and a kind of value (`the Cell contains a number`). Recorded in `docs/design.md` (the entry "`is`, defined"); it replaces batch 17's reading of `is "x"` as `equals "x"`. Already built in the core (22:08 to 22:15). Still held: `is the …`, `that is a <Type>`. The sandbox does not have `is a <value type>` or `contains a number` yet.
- 2026-12-11 23:12 (lock-1211): the lock of `is` stands (Dan, 23:10: he had meant only to hold it, then "You can leave it as locked"; a commit that put it back to held was reverted). Held, Dan, voice, 23:11: **`labelled` is not kept**; the label is a part written with the ordinary comparison words (`with the label "name" ignoring case`). The written form is still to settle; `labelled` is still in the core and the sandbox until then. `docs/design.md`.
- 2026-12-11 23:15 (lock-1211): held, Dan, voice, 23:13 to 23:14: the label is written `the Textbox with the label "Name"`; `label` is a value type (the element read as a label; the element type defines the conversion). Quoted text in front of a type means however the type is found (the label by default, overridable). Open: a long form of that front text that takes options; Claude's proposal is `with the name …`. All in `docs/design.md`, the entry on `labelled`.
- 2026-12-11 23:28 (lock-1211): held, Dan, voice, 23:27 ("if we hold all of that"): the quoted text in front of a type is the type's **identifier**; long form `with the identifier …` with the ordinary comparison words and options; defaults identifier → label → text; a comparison word with no part named reads what the element holds; a Textbox and a Text Area make text, value and content what is typed. The words and syntaxes considered and not taken, and four open points, are in `docs/design.md` (the entry on `labelled`). Nothing of this is built.
