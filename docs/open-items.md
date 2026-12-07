# Open items: one ordered list

Dan, voice, 2026-12-06 12:20: one master list of everything still open, easiest to close first, each tagged with its section, so the next item is always at hand. Claude keeps it current: an item closed in a talk or a build is struck from here in the same commit that records the decision. Sources: `docs/review/gaps.md` (G numbers), `docs/review/held-decisions-2026-12-05.md`, `docs/plan.md`, `docs/research/composite-deep-research.md`, the judgment-call files.

Dan, 2026-12-06 21:27: the open items are now in groups by what they touch, so each group can be reviewed, locked and sent to a build while the next group is reviewed. Item 11's judgment calls are split into the groups they belong to: "CS" is `docs/review/judgment-calls-clean-sheet.md`, "D5" is `docs/review/judgment-calls-2026-12-05.md`. Most calls describe something already built: reviewing one means confirm, change or undo (each call names its undo). Groups are ordered by what builds on what (Dan, 21:33): element types and matching first, since step words, profiles, the page and the desktop rest on them; data any time, its build in parallel; the desktop after the Casita retest and scaling run (items 28, 29); the Workbench last. When a group is locked, its row moves to "Closed" and its build is claimed on the board; a build that touches `src/steps` checks the board first, since `build-batch-3-4` holds it now.

## Groups to review, lock and build

### Group 1. Element types, names and matching

| # | Item |
| --- | --- |
| 14 | G72: name sources versus comparison words, per element type (label, own text, placeholder, value, in order) and what is, starts with, ends with, contains and matches mean; "contains" for a Section. |
| 13 | G31 tables: rows answering to their first cell; lookalike rows whose text changes completely. |
| 18 | Element types as flows that receive the whole description (draft, Dan still thinking). |
| 19 | One predicate language under selection filters and checks (to investigate). |
| calls | CS 25 (markers by link or by place), CS 26 (attributes named in so many words), CS 27 (what "under the hood" means), CS 28 ("filled" and "empty"), CS 34 (the built-in Section found two ways), CS 36 (a type built on another keeps its looks), CS 49 (parent and grandparent Sections), D5 15 (names from content spaced by block), D5 16 (lookalikes told apart by their row), D5 35 (deep-test items closed; G31 left for Dan, item 13). |

Held for Group 1, waiting for "lock" (Dan, 2026-12-07 01:12, "fourteen is good"):

- **Item 13.** Part 1 (rows answering to a label cell): as in item 14's row rule below (Dan, 01:13). Part 2 (lookalike rows whose text changes completely), held 01:16, also for the general identity rule of item 2: a stable key (row id, `data-key`, the grid's row index) keeps a row the same row whatever its text says. Beyond keys, a found element also remembers its siblings in order; after a re-render the old and new lists are lined up like a text diff, anchored where neighbouring rows differ and on the first and last rows (never on one neighbour, which a row edited to equal the next would fool). Anchors all moved by one: a row was removed or inserted. Anchors in place and only this row changed: the same row, renamed. This is one clue weighed with key, own text and position in item 2's scoring, and decides only when it clearly beats the alternatives; a re-sort, a new filter or repeated values that leave the alignment unclear give no clear winner, and the step says so rather than guessing.
- **CS 25, markers by link or by place:** confirmed as built (Dan, 01:20). Error, Warning and Info are ordinary element types (the old fixed looks are their default definition), overridable per app, and a project's definition may use picture or colour operands; the built-in default uses colour only as backing evidence.
- **CS 26, attributes named in so many words:** confirmed as built (Dan, 01:22). "is checked" and "has value" read the live state; "has the checked attribute" and "has the value attribute" read the markup. An attribute check is one more filter, combined with and/or like any other.
- **CS 27, "under the hood":** confirmed (Dan, 01:24), with a change (01:25). An attribute check (step wording such as `has the value attribute "Ada"`), a raw page query (`where "[data-test=save]"`) or a named selector is noted in the run log. In the blocks, its pill gets a light bluish outline instead of the italic "under the hood" text label; no such text on the pill. Hovering it shows a tooltip explaining that this checks something not visible in the app's interface (and what: the attribute, the query, the selector). To build: change `hoodOf` in `blocks.js`.
- **CS 28, "filled" and "empty":** confirmed as built (Dan, 01:26). A field's current value (typed text, chosen option), not the markup's starting value; for anything else, whether it has text; read in the isolated engine.
- **CS 34, the built-in Section found two ways** (a named landmark or region, or the label rule): confirmed as built (Dan, 01:27).
- **CS 36, a type built on another:** held with a change (Dan, 01:30). Drop the `extends`, `also` and `only` keywords; a type built on a built-in one uses principle 20's references instead (the locked built-in block placed in the project's own definition, "do the usual", conditionals for variants: if this holds, use the built-in, else the project's own). Kept: a reference carries all of the definition's settings (state looks, the hidden-name rule, the mouse path), so nothing is silently dropped. To build: replace the keywords (in `src/describe/categories.ts` and the `*.selectors.yaml` form) with references, migrating existing uses.
- **CS 49, parent and grandparent Sections:** confirmed as built (Dan, 01:31).
- **D5 15, names from content spaced by block:** confirmed as built (Dan, 01:32).
- **D5 16, lookalikes told apart by their row:** confirmed as built (Dan, 01:33), with item 13's update: a complete rename no longer means gone when a key or the neighbour line-up keeps the row.
- **D5 35, deep-test items:** confirmed as closed (Dan, 01:34): canvas text in agent sessions and hit tests in frozen pages are built; its G31 questions are item 13; the publish block (G26) has since been built.
- **Item 18, element types as flows:** held (Dan, 01:34): the 2026-12-04 draft (`docs/plan.md`, "Element types": a type is a flow that receives the whole description and returns a node set, for page, browser or desktop; a base plus default meanings for the words in front, contains, starts with, ends with, matching; position, context and attribute reading as outer pills; named selectors merge with types; categories share defaults), with tonight's additions: a definition takes a node set as its context and returns one, so types nest; a routing slot per comparison word, empty slots falling back to the built-in; names and routes as listed data; built-ins as references with conditionals for variants (CS 36); the words-first locator as each type's default route (item 14).
- **Item 19, one predicate language:** held (Dan, 01:35 to 01:38): the 2026-12-06 model (`docs/plan.md`, "To investigate"): every filter and check is one predicate on an element (a selector is the elements for which it holds, a check is this element holds it, an `if` either); everything is a filter on a set; an empty set is false, not an error, and what uses it decides (`ensure` fails, `if` is false, `save` keeps it, `click` needs exactly one, with an error naming the filter that emptied the set); context phrases are filters, applied lazily; types' node-set nesting (item 18) is this chain. New words: **present / not present** (exists at all, shown or not), **visible / invisible** (exists and is or is not shown; invisible needs present), **displayed** = present and visible, so **not displayed** holds when the element is missing or hidden (`the "Error" Text is not displayed` passes with no error at all), and as a filter (`the Links that are not displayed`) gives the hidden ones of the set. PlayBlocks' "invisible" is stricter than Playwright's "hidden" (which also passes when missing). Suggested and held with it: a context matching several elements takes the first (as with no position elsewhere); `in every Row` applies the steps to all.
- **Item 14, names and matching.** Each element type lists its name sources and routes; every element matching by any source is in one set, page order, no ranking; a type can redefine each comparison word (the words in front, contains, starts with, ends with, matches) as a routing block (item 18's first form); "contains" is also a relation ("the Section that contains the "Total" Text"), and a bare "contains" checks the element's own text; states stay separate. Finding is words-first on the live page (the programmatic locator, one more operand kind in the query language), with the composite deciding among the last candidates (boxes, levels, cover); sub-composites of a region when needed. Normal quotes match exactly ("City:" is not "City"; the letters mode covers that). With no position given, the first match on the page (no ambiguity failure). Flat runs pair by order and the drawn boxes win when they disagree. Rows (also item 13): a label column is recognised only by a clue (header cells, the row-header role, an `aria-label`, numbering running down it, or a style that differs from the other cells and stays the same down the column) and then names the row; otherwise a row is named by its whole text ("contains" for part), with no guessing; "the Row containing the first Cell with the text "Ann"" counts first then filters, "the first "Ann" Cell" filters first. Header cells are their own types (Column header, Row header); Cell is a value cell only; Field is a value named by its label (a control, a read-only value beside its label, or a table cell under its column header). The default type catalog ships whole (overridable, removable, resettable), with look-named buttons (hidden names allowed, logged), linked names for frames and containers, attribute-name cleaning (platform prefixes dropped), SVG icon names and fingerprints, reference icons and name maps (permissive licences only; others by name), and platform packs switched on by page markers. Coverage reports: consumer agents make them (guide page plus `report coverage`), anonymous technical problems in isolation, a generic skeleton at most, posted publicly by hand. Research: `docs/research/programmatic-locator.md`, `element-type-catalog.md`, `element-names-tables-pickleball.md`, `icon-libraries-and-platforms.md`, `coverage-reports.md`, `coverage-report-agent-instructions.md`.

### Group 2. Step words: quantities, relations, quoting

| # | Item |
| --- | --- |
| 12 | Zero matches: `every`, `all`, `any` and `none` with nothing found, `any` with a plural, the "if any" comma, and where the list pill's brackets sit (parked; Dan's rule: words map to fixed logic). |
| calls | D5 6 (`every` and `all` need at least one element; reverses part of the 2026-12-04 lock), D5 7 (left for Dan: a plural after `any`, the `if any` comma, `no X` on an undrawn page), D5 23 (the clock starts a second early), D5 32 ("the next Dialog" versus "the Dialog"), CS 30 (an arrow joins page actions only), CS 31 (mouse paths written at the end), CS 32 ("between A and B"), CS 33 (lowercase group), CS 35 ("the item of"), CS 64 (double quotes keep case, with the case hint). |

### Group 3. Agents and profiles (small)

| # | Item | Claude's suggestion |
| --- | --- | --- |
| 10 | (Paused by Dan, 13:06.) Profiles, the upgrade check, the profile-making protocol, variants with their own actions, the verb override cascade with "do the usual", the "depending on" block: agreed in talk, "keep it open, I just want to review it". | Lock after a short review |
| 44 | (Held by Dan, 19:57.) Q6: nothing neural now; one optional Workbench-only "similar failures" provider later (`onnxruntime-web`, 23 MB model)? | Yes |
| calls | CS 44 (agent device modes: desktop, tablet, phone), CS 46 (what a profile learns, in `apps/<App>/profile/structure.yaml`), CS 48 (remote machines held: superseded, since they were built on 2026-12-06; confirm and close). | Confirm |

### Group 4. Failure capture, messages and records (confirmations; build after `build-batch-3-4` finishes, same code)

| # | Item |
| --- | --- |
| calls | CS 37 (three diagnosis depths: live, copy, quiet), CS 38 ("verify" through the same soft path), CS 41 (the still HTML viewer per snapshot), CS 42 (other sizes run on the copy), CS 43 (the copy records its engine, version and viewport), CS 57 (passwords masked in every failure file), CS 60 (the fix goes into the message), D5 10 (retention applied by a worker). |

### Group 5. Seeing the page: visibility, reveal and speed on big pages

| # | Item |
| --- | --- |
| calls | Visibility: CS 29 (slide-out menu off the page is closed), CS 50 (`zoom: 0`), CS 51 (filter opacity and blend modes), CS 52 (background images measured), CS 53 (`contain: paint`, closed popovers, tabs paired by order), CS 56 (human mode skips transparent elements), CS 70 (W27 and empty variants are right), D5 14 (a modal dialog comes first), D5 17 (the frozen snapshot). Reveal and messages: CS 45 (steps choose sources with the recipe), CS 54 (a step reveals what the composite says), CS 55 (a timed-out step says what the composite knows). Big pages: CS 65 (an element found once), CS 66 (finding counts toward the budget), CS 67 (filters run on candidates), CS 68 (labels found from the labels' side), CS 69 (the frozen page reused). |

### Group 6. Data, service calls and network (has the design sessions)

| # | Item |
| --- | --- |
| calls | CS 39 (network entries found by name), CS 40 ("system" reads the standard variables), CS 47 (the network doctor registered), D5 8 and 9 (unfilled templates: Grok's design, steps 1 to 6), D5 12 (health probes allow unfilled templates). |
| 20 | Design session. G23: expressions beyond plain JSONata, get-and-save chaining, calls 39, 47, 56 and 57 of the 2026-12-02 overnight list (where the paused review resumes; not the CS calls of the same numbers). |
| 23 | Design session. G24: WSDL SOAP calls; GraphQL, gRPC and queue adapters (not locked). |

### Group 7. Desktop: reading Windows apps

| # | Item |
| --- | --- |
| 22 | G22: overlays on desktop apps through a transparent window (not locked). |
| calls | D5 1 (MSAA roles for bare panes), D5 2 (documented provider registration first), D5 3 (cached patterns), D5 4 (same-row labels win), D5 5 (not done: Status label, tab pages, `paint~`, dropped characters), D5 13 (a document's children go after it), D5 18 (a label's caption is its text), D5 19 (selected state from the live element), D5 25 (classic dialog boxes are dialogs), D5 28 (`paint~` with 7 matches), D5 29 (picture operands on the desktop), D5 33 (grid cells), CS 58 (a raw desktop dump stays raw), CS 61 (desktop boxes never shifted by the window's place). |

### Group 8. Desktop: launching apps and acting on them

| # | Item |
| --- | --- |
| calls | D5 11 (Mac probe), D5 20 (URIs open through Explorer), D5 21 (plain `type` read back), D5 22 (DPI trial, off by default), D5 24 (not done: foreground failure, Notepad's tabs), D5 26 (disabled means wait, then fail), D5 27 (URIs and an app already open), D5 30 (foreground in three tiers), D5 31 (a Store app already in front), CS 59 (mouse paths on desktop apps), CS 62 (desktop steps wait for what they look for), CS 63 (wait up to 5 s for embedded web content). |

### Group 9. Workbench (its own session)

| # | Item |
| --- | --- |
| 17 | Still to talk over: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness. |

Item 11 (judgment calls CS 25 to 70 and the unreviewed D5 calls) is now spread over the groups above: 46 CS calls and 34 D5 calls (D5 34 was reviewed 17:48).

## Not a decision: checks and runs under way

| # | Section | Item | Who | Group |
| --- | --- | --- | --- | --- |
| 48 | Remote | Attended: remote machines on real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner (G80, G81). | Dan, then Grok | none |
| 28 | Composite | Grok's round 4 Casita retest of the six round-3 fixes, at 100%, 125% and 150% (`docs/review/grok-prompt-casita-retest-3-2026-12-06.md`). Round 3 is done; its six findings are fixed on main (below). | Grok, when Casita is back | 7 and 8 |
| 29 | Composite | Real OS display scaling at 125% and 150% (G5, G29): needs your permission to sign out on Casita. | Dan, then Grok | 7 |
| 30 | Desktop | Tech debt (13:06; Firefox's closed shadow roots, item 24 / G73, added 21:02): Mac and Linux desktop control, above all security and permissions. Attended: C6 per-node pixel check and C7 desktop events (G32); the Mac backend's first real run; Mac and Linux full regression (G21, G35). | Grok or a Mac | 8 |
| 31 | Project | Tech debt: split `src/steps/run.ts` and `grammar.ts` by verb family; 129 features short of a test on every surface (G36). | Claude | 1 and 2 (same files) |

## Closed

- 15, 16, 21, 24, 45, 46 and 47 (2026-12-06 20:14 to 21:11; `docs/design.md`, "batch 4"; gaps G96 to G104): three levels of capture (deltas, the composite at every step and appearance, the complete copy on failure, all forceable; G37 and G38's build design settled); PlayBlocks sets no Playwright option and the master block lists every option of the installed version; nothing reads Playwright's trace (research on what it holds that we don't); ReportPortal gets pictures plus a link, projects make their own settings blocks; per-run publishing, live watching on the Machines page, whole-run mode streams back, the picture's reach and desktop video research, guarded screen sharing; Firefox's closed roots are tech debt; plain-text replies with an agent trial set; the 10-pass baseline (long-term history next build). G32's desktop events and G76 go into the same build; G19 superseded.
- 32 to 43 (2026-12-06 17:28 to 18:55, locked 19:57; `docs/design.md`, "batch 3"): PNG pictures; exact repeats stored once, and anything taken out of a run carries its own pictures; log depth by inheritance scope; passed tests scanned later; no noise drop and no big-change flag by default; signals read only what passes through PlayBlocks (server logs dropped for good); setting names kept, with plain labels; the dashboard keeps `sql.js` and there is no search index at all; areas that change by themselves learned. Added in the talk, all to build (gaps G82 to G95): the perceptual hash library, the style fingerprint, two switches (pictures, scoring), part-of-screen pictures, `log cut`, a worked search example, the one timeline per test with the input track, one capture with many views, clips, the flipbook block and a raw switch on every picture view.
- 25 and 26 (2026-12-06 evening, the remote build): the layer cut is the desktop backend, the graft's launch side and Playwright's server; the run map existed for one computer and is now reachable over the machine connection; one path selector now (`docs/research/remote-machines.md`). Remote machines built (`docs/review/build-2026-12-06-remote-machines.md`).
- 4 to 9 (2026-12-06 12:29 to 13:06, locked 13:06; `docs/design.md`, "batch 2"): experiments later; no installed helpers, Mac and Linux desktop control as tech debt; "failure diagnosis"; the "system" and "environment" proxy entries; health checks; the ledger; crash-safe publishing; retention and the admin page; launch names; trace already in the master block; dashboard publishing opt-in with coloured strips.
- 2 (2026-12-06 12:24): finding an element again scores every candidate with the signature clues and takes one only when it clearly beats the runner-up; a single exact match still wins outright; no clear winner stops and says so. Locked, to build.
- 3 (12:24): the browser snapshot reads DevTools' DOMSnapshot on ordinary pages and PlayBlocks' viewport walker on huge ones. Locked, to build.
- 1 (2026-12-06 12:21): item 8, the front method "j2", locked and built, with the earlier tiers as a fallback when its check fails.

## Locked, to build (not open, listed so nothing is lost)

Built 2026-12-07 (`docs/review/build-2026-12-07-batches-3-4.md`; G76 not built, G92, G101, G98 and G32's C7 in part, said first there). From batch 4 (locked 2026-12-06 21:11; gaps G96 to G103, with G37, G38, G32's C7 and G76 in the same build as batch 3's G82 to G95): Playwright defaults dropped, every Playwright option findable, the trace research, settings blocks of a project's own, streaming back from whole-run mode, the picture's reach, screen sharing, the agent trial set. Next build: long-term per-test history (G104).

Built 2026-12-07 (same report). From items 32 to 43 (locked 2026-12-06 19:57; `docs/design.md`, "batch 3"; gaps G82 to G95): single-test exports carry their pictures; the perceptual hash library and the style fingerprint in the dashboard's index; switches for pictures and scoring; part-of-screen pictures; plain setting labels and the stale `visual` help text; a worked search example in the guide; `log cut`; the one timeline per test (deltas, notable appearances, the input track) with heavy research and testing; one capture with many views; clips; the flipbook block; a raw switch on every picture view.

Fixed 2026-12-06 afternoon from Grok's round 3 Casita retest, with tests on Linux (round 4 checks them on Casita): the CLI's failure line keeps its `Fix:` line; a failing desktop step no longer waits 5 s for web content when the DevTools port answers with no page or not within about a second; a fresh window that was replaced at once is read again from the program's main window (the run log says so); a page whose finds are held says so once in the run log, apart from the over-budget line; the desktop snapshot records its scale (`frame.scale`, `frame.screen`, `meta.dpi`, `meta.dpiAware`); the window's picture is the window's own (PrintWindow with full content, in a per-monitor DPI aware context, scaled to the boxes' pixels), and the viewer marks boxes past the screen's edge as off screen.

Built 2026-12-06 afternoon (`docs/review/build-2026-12-06-afternoon.md`): re-finding by score (item 2), the DOMSnapshot base (item 3), the Pega-style torture page; health checks, the ledger with its admin page, crash-safe publishing, retention, launch names, the two proxy entries, the "failure diagnosis" name, opt-in Pages publishing with the coloured strips (batch 2); layered logs, pictures stored once with change scores, signals, the failure scan, the tools, the unified search and the analysis (design part 6 and "Unified search for agents"; items 32 to 45 and 47 decided by judgment calls 90 to 112, Dan to review). Area 3 (layered logs, pointers, screenshots, signals, the failure scan, the MCP log tools) was paused by Dan at 13:09 for a new research pass and unpaused at 13:20 when it came back (`docs/research/ai-efficient-logs-deep-research.md`); the ReportPortal block's repeated-picture detail waited with it. The ReportPortal block is built too (judgment calls 117 to 125: an optional peer dependency, pictures `failure` | `failureOnly` | `every` | `none`, each distinct picture once per launch). Remote machines (design part 7) moved at the coordinator's request to a second builder working in its own clone; not built in this pass.

Health checks, the ledger with its admin page, crash-safe publishing, launch names, the two proxy entries, opt-in dashboard publishing (batch 2). A Pega-style torture page (Dan, 12:24): deeply nested, role-less, re-rendering enterprise UI (Pega and its like), built from public knowledge of such UIs, for re-finding, scoring and the composite, plus improper UIs in general: duplicate `id`s, lookalikes across iframes, lookalike and differently nested groups (12:27). The ReportPortal block, agent logs and signals (design part 6), the profile builder learning structure and attribute reliability.
