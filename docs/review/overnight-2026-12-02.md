# Overnight build, 2026-12-02 to 03: calls for Dan to review

Dan asked for everything locked down to be built overnight, with every judgment call listed here for review in the morning. Each entry says what was decided, why, and where to change it.

## Summary

- **Built:** Phase 25 (reusable steps: the grammar as data, the new vocabulary, `pb.test`, actors, the phrase block, desktop parity), Phase 22 (the query language, end to end, including pictures and XPath 3), and Phase 23 (the data model: catalog, layers, history, expressions, named steps, the run step, records, pills, data editing, the log view, the flow map, step kind and tags).
- **Regression:** every check and unit test, and all end-to-end tests, pass locally (Linux) and in CI on Ubuntu (Node 22 and 24) and Windows. Windows CI caught one path-separator bug in the data view, fixed.
- **Not built (listed under each phase in `docs/plan.md`):** desktop actors inside tests; drag, tabs and dialogs on the desktop driver; `keys rename`; dragging layers into a custom order in the pill editor; nested-pill resolution and earlier-run comparison in the log view; a real nested workspace under the run step; actor restore at the end of groups and components.
- **Needs your eyes first:** items 10 (sentences stay the spec format), 13 (unknown subjects are errors), 15 (login reuse), 18 (`I` needs the page fixture), 37 (`file:` keeps path reading), 38 (history indexes), 50 to 53 (pills, data view, log view, run step UI).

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
29. **Picture operands (Phase 22.4).** `image=icons/save.png@0.8` scores each candidate with structural similarity per colour channel, times a colour factor, so the same shape in another colour scores lower (an icon in red does not match a black template). Candidates must be roughly the template's shape (aspect within 2x) and size (0.15x to 9x area), which covers other screen scalings. Nested elements over the same picture count once (best score). `paint~#d32f2f>40%` keeps elements where at least that share of pixels is within colour distance 10 (or `<N`). PNG decoding is built in (8-bit, not interlaced), so no new dependency. Explain output lists the scores.
30. **On a live page,** a query with picture operands (or XPath 3) captures a snapshot and a full-page screenshot, runs there, then walks back to an ordinary Playwright locator: a test id or unique attribute, then role and exact name, then a structural CSS path. The `pbref=` page helper from decision 5 was not needed: when none of those is unique the step fails with a clear message. It works in sentences (`click the Button where "paint~#d32f2f>60%"`) and through `locatePicture(page, query)`.
31. **Elements a person can scroll to are scored on live pages** (the screenshot is full-page), while saved snapshots score only what was visible in their screenshot. Elements drawn in the same colour as their background count as hidden, as everywhere in human mode.
32. **XPath 3 (Phase 22.5)** uses `fontoxpath` as an optional dependency (MIT), loaded only when an XPath 3 query runs; without it the error says `npm install fontoxpath`. The engine is chosen from the syntax (XPath 3 functions such as `matches(`, `let $`, `||`, `=>`, maps, arrays), never by retrying; `xpath1=` and `xpath3=` force one. HTML element names need no prefix (the XHTML namespace is the default).
33. **Desktop picture operands (22.6):** the agent `find`/`act`/`step` path scores picture operands on the session's own screenshot (the browser viewport, or the desktop window, whose boxes are window-relative). Checked offline only; the attended Windows check is pending.
34. **Query blocks (22.7):** a "Query" button and a phrase-block menu item ("Narrow the element with a query…") open a query builder: operand blocks (element, role, text, css, xpath, colours, image, painted, named), "all of" (AND) and "any of" (OR) groups, NOT, and "inside … find …" stages. A typed query opens as blocks and the blocks write the same text. "Check on the session" runs `find.explain` and shows each block's count. Categories and named selectors become editable as blocks once they live in data files (Phase 23); until then they are defined in code with `registerCategory` and `registerSelector`.

## Data model (Phase 23)

35. **The key catalog lives in the data module** (`src/data/catalog.ts`). It scans the project up to eight folder levels deep, skipping `node_modules`, results folders, dot folders, `dist`, `build`, and well-known project files (`package.json`, `tsconfig.json`, `biome.json`, ...); `ignoreInCatalog()` adds more. Two files with one key are reported when that key is used (and by `keys list`), not on every lookup, so one clash elsewhere in a big repository does not break unrelated tests.
36. **Lookups fall through to the files layer automatically,** so `{{users.admin.name}}` and `data.get('users.admin.name')` work with no setup in a plain `npx playwright test`.
37. **`file:` keeps reading files by path when the text looks like a path** (`{{file:user.json#user.name}}`, `{{file:notes/a.txt}}`): folders, `#`, or a file extension. A plain key (`{{file:users.admin}}`) pins the files layer. Existing specs keep working; the path form can be deprecated later.
38. **History indexes:** `{{orderId[]}}` (and `| all`) gives every saved entry. A first index reaches entries only when the key was saved more than once; with one entry, `{{rows[1]}}` goes into the value as before. This keeps existing specs such as `{{orders[0].id}}` working; use `| at(0)` to always mean "entry 0".
39. **The old filters became functions** (json, text, upper, lower, trim, mask, default), with new ones: all, first, last, at, lastNonEmpty, firstNonEmpty, firstNumber, count, number, list. `registerFunction(name, fn)` adds project functions. An unknown function is an error listing the known ones.
40. **The override layer** comes from `PLAYBLOCKS_OVERRIDE` (JSON) or `setOverride(key, value)`; it beats every other layer for the run.
41. **Finished named steps form a layer** between the run and the files (`{{createOrder.id}}`, or pinned with `steps:`). A step name that is also a data key is an error naming the file.
42. **Named steps:** `pb(sentence, { name })`, `step(title, fn, { name })`, and every `component` (its own name) publish what they saved as a layer reachable by name. A component's implicit name quietly skips publishing when it clashes with a data key; an explicit name that clashes is an error. A space in a name is escaped in references (`{{Sign\ in.signedIn}}`).
43. **Permanent IDs:** `playblocks bookmark <file> <line> [--name x]` writes `{ id: 'sxxxxx' }` (and the name) into a one-line `pb()` call; existing IDs are kept. The value is reachable as `{{#sxxxxx.key}}`. Multi-line `pb()` calls are refused for now.
44. **The run step** runs a component by its name (passing the current page first when the component takes arguments, then the `with` input) or a named `pb()` sentence seen earlier in the worker. Running a test by title is not possible in Playwright, so it is not offered.
45. **Components take options** before the body: `component('Create order', { kind: 'service', tags: ['orders'] }, async (page, input) => ...)`. Kind, tags, name and ID are recorded as a `step` event in the run record. The old form without options still works.
46. **Run records** keep a `resolve` event for every reference (with the layers that answered and the value, secrets masked, long values cut at 2,000 characters) and a `save` event for every save (key, layer, value), each with its step path.
47. **`playblocks check`** lists, per spec and line, `pb()` sentences the grammar does not read (they run only as project steps) and `{{ }}` templates with bad syntax or unknown functions. `spec.save` refuses a step whose template has those errors. Keys: `keys.list`, `keys.show`, `keys.where`, `keys.explain`.
48. **Selector files:** `checkout.selectors.yaml` holds named selectors as queries (`saveIcon: image=icons/save.png@0.8` is `@checkout.saveIcon`), a `categories:` map (category name to query), and an optional `thresholds:` map for image selectors. They load for tests, agent sessions and the Workbench, so data-file categories also open as phrase blocks.
49. **A category defined by a query matches names the way a person sees them** (label, own text, placeholder, alt text, or title), not only by the text inside the element.
50. **Pills (23.5):** every value slot of a phrase block holds a pill, coloured by type (text, number, true/false, empty, list, object, key, pinned key, function) and compact: text shows quoted, a key shows the key. Clicking a pill opens its editor: type, value, and for a key the layers to look in (all ticked means the normal order; unticking writes a layer list) and what it gives back (latest, every value, first, latest non-empty, first non-empty, first number, count). Reordering layers by dragging is not built yet: the order is always the standard one, minus the unticked layers.
51. **Data behind a key (decision 11):** "Open the data" shows the key's file, where it is used, and its value, locked. "Unlock to edit the file" then "Save" writes the file through `keys.write`, which changes only the values that differ, so comments and layout stay. "Make a local copy" turns the pill into an object pill holding that value. `keys.rename` is not built yet.
52. **The log view (23.6):** a "Log" button cycles off, templates, resolved values. It reads the latest record of each test in the open spec (`runs.log`) and marks each step block green or red (a failed step shows its error). In "resolved values", each pill shows the value it resolved to; clicking it says which layer answered and where the value was saved, and selects that step. During "Run test" the view follows the live events and selects the running step. It matches blocks to steps by sentence and order. Level-by-level resolution of nested pills and comparing with an earlier run are not built yet.
53. **Run step in the phrase block (23.8):** "run" is an action in the dropdown, with a pill for what to run and a pill for its input. "Show what it runs" opens the flow's file in the editor. A real nested workspace dropping down under the block is not possible in Blockly without rebuilding its rendering, so this opens the definition instead; the log view shows what actually ran.
54. **Flow map (decision 19):** a "Map" button swaps the blocks for a Cytoscape.js graph (vendored, MIT) of tests (boxes), flows (rounded) and run steps picked at run time (hexagons, dashed edges), built by `flows.map` from every source file in the project. The last run of the open spec is highlighted in green. Clicking a test opens its spec. "Copy as Mermaid" gives the same graph as Mermaid text, and `playblocks flows.map --mermaid` prints it.

## Regression review (pickleball's suites)

55. **PB-HCR** (`docs/regression/hcr.md`): 40 Chrome tests and 9 attended Windows tests for an agent to run in human mode, playing both sides, adapted from pickleball's HCR as ideas only. Biggest gap: an agent has no supported way to act as the person in the panel (it has to use `cdp` input with `PLAYBLOCKS_OVERLAY=open`). Fixed from the review: the agent's own input no longer counts as the person's in recording, pointing and walkthroughs. New automated tests: that fix, the panel and placements after a reload, and panel text kept out of the page. The whole catalog runs only when you ask.

## Fresh-eyes review fixes (after the regression run)

A separate review read the whole change set cold. Everything below was fixed, tested, and the full regression (unit, lint, licenses, 44 e2e) rerun green afterwards.

56. **`default` fires only when a value is missing** (not for an empty string or `0`), as before Phase 23. Use `firstNonEmpty` for "missing or empty".
57. **Key names accept any letters and digits** (`{{müller.ß}}`, `{{2fa.code}}`). When a reference does not parse as an expression but has none of `| ( ) { } [ ] " '`, it is read as a plain dotted path, so older keys with spaces keep working.
58. **History indexes (refines 38):** `{{rows[1]}}` reaches the save history only for keys saved in the step or the test. Run-level and file values always index into the value, so a worker's run data cannot change what `[0]` means between tests. `[]` and `| all` still give the whole history.
59. **Values from the files layer and from finished steps are copies,** so a test that changes an object it read cannot change it for the next test in the worker.
60. **`file:` reads a path when the text has `/`, `\` or `#`, or names a file that exists;** otherwise it is a catalog key. The text after `file:` is taken raw (no backslash escapes), so Windows paths work.
61. **Actors' `{{secret:...}}` credentials resolve** before the login steps run, and the value is masked in logs and records. Login sentences stay templates and resolve against the actor. Records mask secrets before cutting long values, so a secret split at the cut is still hidden.
62. **`keys.write` refuses `__proto__`, `constructor` and `prototype`** in a key path, and a whole-file save keeps the file's own `key:` line (YAML) or `"key"` field (JSON).
63. **A project sentence that reads like "Word verbs ..."** (`Cart totals "12"`) runs as the project sentence instead of failing as an unknown actor.
64. **Backslashes in quoted values are kept** unless they escape a quote or a backslash (`C:\temp`, `\d+`).
65. **An apostrophe inside a word is not a quote** in queries and sentences (`text=doesn't`, `O'Brien`); a `'` opens a quote only where a value starts.
66. **The JSON catalog reads only a top-level `"key"` field** as the file's key; a nested `key` is ordinary data.
67. **Actor and selector files reload when they change** (checked at most every 3 s outside test workers), and a file that failed to load is retried.
68. **`bookmark` keeps the other options as typed** (commas inside their strings too) and quotes the name safely.
69. **The log view shows each test's own last attempt** (the highest retry in the latest launch), never another test's run, and a repeated sentence takes the values of its own run, matched by time.
70. **XPath engine choice ignores words inside string literals,** and `(//li)[2]` is one operand (an XPath), not a group.
71. **Dashboard text filters treat `%` and `_` literally.**

## Morning brainstorm (not built; for discussion)

- **Agent-as-person input (HCR gap G1):** a supported way for an agent to act as the person in the panel, instead of `cdp` input with `PLAYBLOCKS_OVERLAY=open`. Needed before the HCR catalog can run unattended.
- **Log view by test ID:** the record has the test's ID; the Workbench matches by title. Two tests with one title in different `describe` blocks share a log today.
- **Multi-line `pb()` for bookmark** and `keys.rename` are the two remaining "not built yet" items in the data model.
- **Pill layer order by dragging** and **level-by-level nested pill resolution** in the log view.
- **Attended Windows checks** for desktop picture operands (33) and the 9 Windows HCR tests.

## Reviewed with Dan (voice, 2026-12-02 midday)

- **10 (sentences stay the spec format): kept.** Added: ` _ ` as an optional phrase separator (built, `SYMBOLS.separator`), and the grammar's symbols in one place in code, not configurable per project.
- **13 (unknown subjects are errors): asked, waiting for Dan's answer.**
- Items 15, 18, 37, 38 and 50 to 53 still to go through.
