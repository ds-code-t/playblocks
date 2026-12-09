# Judgment calls for the build of 2026-12-09 (for Dan to review)

Dan, voice, 2026-12-09 02:58: "make your best judgment call on your own … build everything we locked and everything you know that needs to be built … make sure you save what judgment calls you made, so we can review them. But fully build it so the application is complete by tomorrow." This lifts the 15:30 hold of 2026-12-08 ("no build until the grammar is complete").

This file holds the calls made before the build started (by `planning-1206b`). Each builder adds its own calls to its build report: `docs/review/build-2026-12-09-grammar.md`, `build-2026-12-09-data.md`, `build-2026-12-09-pages.md`. Every call says what, why, and how to undo.

## Scope

1. **Built:** every locked gap not yet built: G149, G150 (batch 11 test pages), G153, G154 (batch 13 desktop), G161 (batch 15), G162 to G165 (batch 16), G166 to G177 (batches 17 to 28). G152 stays attended (it needs the Casita machine). Batches 10 to 14's other gaps were already on main (checked 03:05).
2. **The provisional fill-ins P1 to P10** (`docs/research/lexicon.md`, section 7) are built as the defaults, each marked in the code with a `// provisional P<n>` comment and listed in the grammar report, so each is one place to change after the talk. Why: Dan asked for a complete application and for calls to be made; leaving them out would leave holes (what `click` alone does, what `else` does).
3. **The names `.live` and `.query`** go in as they are (Dan, 23:04); revisited after this build.

## Calls on open grammar points

4. **The claim pops only from the subject's level** (the gap found building the sandbox, lexicon "Open, next"). In a check, the claim is the last state or coupling word that is not inside a coupling word's object: `verify the Row with every Cell checked` keeps `checked` as the in-chain test of `every Cell` (an object of `with`), so the claim is `exists`; `verify the Row #3 containing "Done" is checked` still claims `checked`. A state written right after an object's thing belongs to that object (nearest-thing attachment, batch 19). Why: it is what an English reader means, and it follows batch 19's "a filter attaches to the nearest thing". Undo: the claim splitter in the grammar.
5. **Old sentence forms keep working where no lock removed them.** The parser accepts the forms built before batch 17 (`that`, `whose`, `without`, `repeat for every`, `is "x"`) and normalises them to the locked forms with a quiet hint, as batch 26 locks for typed text; nothing in existing features or tests breaks. Removed forms (`all`, `a` as quantifiers, `none of`) are read as their replacements with a hint. Why: projects already written must not break overnight. Undo: the normaliser's table.
6. **The dictionary of English word forms** (batch 20) ships as a compact list of the irregular forms and PlayBlocks' own words, with rules for the rest, not a full English word list: the vocabulary is closed and the forms are stored in each definition once saved, so a full list adds megabytes for no run-time use. Guesses are marked unsure by the save check, as locked. Undo: swap in a full list behind the same lookup.
7. **The sandbox stays the visual reference;** the Workbench's own Blockly blocks get the claim slot and position-dependent text where its blocks already show steps. A full redesign of the Workbench's blocks to the sandbox's pills is not part of this build (it is item 17's own session).
