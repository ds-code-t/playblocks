# Overnight build, 2026-12-02 to 03: calls for Dan to review

Dan asked for everything locked down to be built overnight, with every judgment call listed here for review in the morning. Each entry says what was decided, why, and where to change it.

## Query language (Phase 22)

1. **Operator words are capital only.** Lower-case `and`, `or`, `not` are plain text inside an operand (so `the "Terms and conditions" Link` and `click the "Save" Button and ...` keep working). Change in `src/select/parse.ts`.
2. **`>>` binds loosest,** below OR: `A OR B >> C` searches for C inside (A OR B). That matches decision 7. A chain `A >> B >> C` reads left to right.
3. **The OR NOT warning fires above 50 elements** added by a NOT under an OR. Configurable per call (`wideLimit`).
4. **Colour tolerance defaults to 10** (CIEDE2000; about 2 is the smallest difference a person notices, 10 is "clearly the same colour family"). Written as `fg~#d32f2f<12` or `bg~red`; a few basic colour names are accepted.
5. **The CLI op is called `select`** (`playblocks select <snapshot> "<query>" --explain`), owned by the snapshot module.
6. **A raw XPath that starts with "(" is still XPath** when it has no operator words, so `(//a)[last()]` keeps working; a query with operators should use `xpath=`.
7. **Live pages: queries compile to native Playwright locators** wherever possible (AND is `locator.and`, OR is `locator.or`, `>>` searches inside), so auto-waiting and strict mode work. NOT and colour run in a `pb=` selector engine registered with Playwright, in an isolated world, built from the same role and colour code the snapshot uses. Inside NOT, element descriptions must be simple (category, text, states); ordinals and context go outside the NOT.
8. **New public functions:** `locateQuery(query)` returns a Playwright locator for a query (usable with `expect`), and `registerSelector(name, query)` adds a named selector used as `@Name`. A category registered with `query` can be used in step sentences like any other (`click the 2nd "View" Row Action`).
9. **Relations inside a query** (`near`, `above`, `after`) are not supported on live pages yet; they still work in step sentences. Use `>>` for "inside".

## Reusable steps (Phase 25)

All 19 recommendations of `docs/proposals/reusable-steps.md` section 6 were adopted. Beyond those:

10. **The spec keeps `await pb('sentence')`.** The grammar is now data (`VERBS`, `CHECK_STATES`, `OPS`, `SAVE_TARGETS` in `src/steps/grammar.ts`, served by `schema()`), so the Workbench builds its dropdowns from what the parser reads. A parsed sentence keeps each phrase and joiner as typed (`plan.raw`), and `writeSentence` writes unchanged phrases back exactly, new or edited phrases in canonical words. Tests prove `parse(write(x)) == x` for every phrase-table example.
11. **A project sentence that also matches a built-in step is an error** (`E_AMBIGUOUS`), unless `defineStep(pattern, fn, { override: true })`. Before, the project pattern won silently.
12. **A bare comma joins phrases only before a verb or a subject**, so `select "Red", "Blue" from ...` keeps its comma.
13. **Unknown subjects are errors.** `user enters ...` and `Alicia clicks ...` name an unknown actor and fail with the known names, instead of being ignored as pickleball did.
14. **Actors are defined in an `actors.yaml` (or `.yml`/`.json`) file found anywhere in the project** (first four folder levels, skipping `node_modules`, results and dot folders), or in code with `defineActor(key, def)`. Until the key catalog (Phase 23.1) lands, this file is read directly; afterwards it becomes ordinary data keyed `actors.*`.
15. **Login reuse "per run" is approximated:** the saved login file is reused whenever it exists and the actor's `check` sentence passes, and a fresh login runs otherwise. Logins are serialized across workers with a lock file. `reuse: test` logs in for every test; `reuse: never` never saves. The check sentence may navigate first (`navigate to ".../account", then ensure ...`), since a fresh session starts on a blank page.
16. **Saved logins live in `playblocks-results/.auth/<actor>.json`** and are never copied into run records.
17. **Saving "to the run" saves to the worker's shared scope,** because run values are read-only inside workers. Saving "to the override" layer is not supported yet (clear error).
18. **`I` needs the test's `page` fixture.** A test that only uses named actors needs no `page`; a test whose first step is by `I` must request `{ page }` (or call `usePage`), as before.
19. **The current actor sticks for the rest of the test,** and `actingAs` restores the previous actor. Groups and components do not restore the actor yet; that comes with the data-model step layers.
20. **`click every ...` acts from the last match back,** so removing an element does not shift the ones still to come.
21. **"there is no X" means no visible X** (hidden ones are allowed); "X does not exist" means not in the page at all.
22. **Custom dropdowns:** `select` on an element that is not a native `<select>` clicks it, then clicks the option (role option or menu item) with that exact name.
23. **Key names are case-insensitive** (`enter`, `ctrl+a`, `esc`), and a space separates a sequence (`press "Control+A Backspace"`).
24. **The run step (`run "key"`) parses but does not run yet**; it arrives with the data model (Phase 23.8). `open the "X" App` and closing apps need a desktop session and fail with `E_UNSUPPORTED` in a browser.
25. **The phrase block (R5).** A `pb()` sentence the grammar reads opens as a phrase block: one row per phrase with an actor dropdown, an action dropdown, and slots (ordinal, text, category for elements; text fields for values; a check dropdown for `ensure`/`verify`). Changing the action rebuilds the row. Right-click offers "Add a phrase", "Remove the last phrase", and "Edit as text"; a text step offers "Make a phrase block". The server writes the sentence (`phrases.write`), so rows nobody touched keep their exact text. A sentence the grammar does not read stays a text step with a warning icon giving the reason.
26. **What the phrase block shows as fields:** every action in its dropdown, and element checks (states, has text, contains, has value, starts with, ends with, matches, exists). Title, URL, value comparisons, counts, "there is no", dialog checks, multi-select, `press ... on ...`, and save-to targets open as a read-only row ("phrase kept as typed"); they stay valid and are written unchanged, and "Edit as text" edits them. Data pills in value slots and the `where` query slot come with Phase 23.5 and 22.7.
27. **Project categories registered in TypeScript code are not known to the Workbench** (it does not run project code). A sentence using one opens as a text step until categories move into data files (query decision 6, data-model decision 1).
28. **Desktop and agent sessions (R6):** the `step` op (sentences on any session through its driver) now reads the full description, context included (this fixes `click the "View" Link in the "Orders" Table`, which ignored the table before), leading context lines, `every`, key sequences, typing into focus, waits for loading, and the new checks. Drag, tabs, dialogs, opening apps, and the run step are refused with `E_UNSUPPORTED` naming the driver; they run in tests. Desktop actors inside Playwright tests (open question 8) are not built yet: a desktop actor fails with a clear message pointing to `playblocks step --session`.
