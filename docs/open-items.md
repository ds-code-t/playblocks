# Open items: one ordered list

Dan, voice, 2026-12-06 12:20: one master list of everything still open, easiest to close first, each tagged with its section, so the next item is always at hand. Claude keeps it current: an item closed in a talk or a build is struck from here in the same commit that records the decision. Sources: `docs/review/gaps.md` (G numbers), `docs/review/held-decisions-2026-12-05.md`, `docs/plan.md`, `docs/research/composite-deep-research.md`, the judgment-call files.

Dan, 2026-12-06 21:27: the open items are now in groups by what they touch, so each group can be reviewed, locked and sent to a build while the next group is reviewed. Item 11's judgment calls are split into the groups they belong to: "CS" is `docs/review/judgment-calls-clean-sheet.md`, "D5" is `docs/review/judgment-calls-2026-12-05.md`. Most calls describe something already built: reviewing one means confirm, change or undo (each call names its undo). Groups are ordered by what builds on what (Dan, 21:33): element types and matching first, since step words, profiles, the page and the desktop rest on them; data any time, its build in parallel; the desktop after the Casita retest and scaling run (items 28, 29); the Workbench next to last; step words moved to the end (Dan, 02:02), since their build shares `src/steps` with batch 5's. When a locked group's build has no conflict on the board, it starts at once without asking (Dan, 02:02). When a group is locked, its row moves to "Closed" and its build is claimed on the board; a build that touches `src/steps` checks the board first.

## Groups to review, lock and build

### Group 0. Judgment calls from today's builds (added 2026-12-07 17:05; they were only in the build reports)

From `docs/review/build-2026-12-07-batches-3-4.md` (22), `-batch-5.md` (16), `-batch-6.md` (7), `-batch-7.md` (7), `-batch-8.md` (5), `-batch-9.md` (5): 62 calls, numbered here as B34-n, B5-n and so on. In five review batches:

| Batch | Calls |
| --- | --- |
| A. Already settled by a later lock: **closed (Dan, 17:03)** | B9-4 (frames: Main Area, batch 10), B5-9 (`usual` ways: no "do the usual", batch 11), B5-10 (the clash in a dialog: profiles shown as blocks in the effective view, batch 11), B5-16 (three icon libraries: all eight, batch 10), B8-5 (the stopgaps kept: speed accepted, batch 10) |
| B. Saved as YAML files outside the blocks: **not a decision, the build drifted from locks** (AGENTS.md principle 18; plan, "No exceptions", 2026-12-05 16:22: every setting lives on a block, editable as text and as blocks; D5 10's utilities block; CS 46's profile block; CS 57's secret fields defined in blocks; batch 11's profiles as blocks). To fix: G155 | B5-4, 5, 6, 8, 13 (profile folder, `profile.yaml`, the `profile` setting, `--copy`, `catalog-map.yaml`), B6-1, 2, 7 (trust lists on the profile block, learning, migration), B7-2, 5 (secret-field definitions as data, the utilities file) |
| C. Finding and naming details | B5-1, 2, 3, 7, 11, 12, 14, 15, B6-3, 4, 5, 6, B9-5 |
| D. Messages, checks and templates | B7-1, 3, 4, 6, 7, B8-1 to 4, B9-1, 2, 3 |
| E. Pictures, logs, capture and streaming (batches 3 and 4) | B34-1 to 22 |

Second pass against the locks (Dan, 17:06: "are you sure these were not resolved already?"): besides batch B,
- B5-6 (a loaded profile above the project's own types, built-in packs below the project) is replaced by batches 10 and 11's precedence (layer, then source: PlayBlocks' default profile, the project's default profile, a loaded profile even a built-in one, nested profiles, the project's edits). To fix: G156.
- B9-1 (an unclosed `{{` on one line is an error) goes against batch 9's lock (anything that is not a whole `{{...}}` on one line, with no space just inside the braces, is plain text). To fix: G157, unless Dan wants the typo error kept.
- **Held, changes batch 9's lock (Dan, 17:08 to 17:10): an unfilled template that is used becomes a warning and a flag, not a failure, by default.** When a step types, sends or otherwise uses a value that still holds a `{{...}}` reference (the strict rule: no space or line break just inside the braces), the step goes on, the run log has a warning, and the step is flagged; if a later step fails, its failure names the flagged step as a possible cause ("the value typed at step 4 still held {{customer.id}}"), so a failure that cascaded shows where it started. Sometimes a test means to send a reference as written. Suppression: the inherited setting stays (error, warning and flag, or off), now with warning and flag as the default, and a block that means it turns it off for itself. Replaces batch 9's "fails at that step by default" (G128). Anything that is not a whole reference on one line is plain text, never flagged (G157).
- B7-4 (a remedy in brackets after the cause) sits close to CS 60 and batch 10's tentative wording; kept unless Dan objects.
- The rest of C, D and E (identity scores, coverage-report scrubbing, re-find clues, visibility floors, picture and log defaults, streaming, secrets from environment variables, the page sending no times) refine locked rules without contradicting any; they stay for review as details.

### Group 1. Data design sessions (parked for a fresh session, Dan 02:57)

| # | Item |
| --- | --- |
| 20 | Design session. G23: expressions beyond plain JSONata, get-and-save chaining, calls 39, 47, 56 and 57 of the 2026-12-02 overnight list (where the paused review resumes; not the CS calls of the same numbers). |
| 23 | Design session. G24: WSDL SOAP calls; GraphQL, gRPC and queue adapters (not locked). |

### Group 2. Workbench (its own session)

| # | Item |
| --- | --- |
| 17 | Still to talk over: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness. |

Item 11's judgment calls are spread over the groups above (those of the old Group 1 are locked in batch 5).

### Group 3. Step words: quantities, relations, quoting, and how a step sentence is built (research) (moved to the end, Dan 2026-12-07 02:02: its build shares files with batch 5)

| # | Item |
| --- | --- |
| 12 | Zero matches: `every`, `all`, `any` and `none` with nothing found, `any` with a plural, the "if any" comma, and where the list pill's brackets sit (parked; Dan's rule: words map to fixed logic). |
| calls | D5 6 (`every` and `all` need at least one element; reverses part of the 2026-12-04 lock), D5 7 (left for Dan: a plural after `any`, the `if any` comma, `no X` on an undrawn page), D5 23 (the clock starts a second early), D5 32 ("the next Dialog" versus "the Dialog"), CS 30 (an arrow joins page actions only), CS 31 (mouse paths written at the end), CS 32 ("between A and B"), CS 33 (lowercase group), CS 35 ("the item of"), CS 64 (double quotes keep case, with the case hint). |

Moved here from group 2 (Dan, 16:54: a bigger research topic, studied together with item 12's every, any and all and the rest of the step sentence; nothing in it locked). Held so far (Dan, 16:33 to 16:39), a guiding principle for every surface (page, desktop, anywhere): **an element is named by its label; its content is said with the word `content`.** Quoted text right before an element type is always its name, that is its label: `the "Address" Cell` is a value cell under the "Address" column header, `the 2nd "Address" Cell` the one below it (a header row is told apart by its clues, batch 5), just as `the "Email" Textbox` is the box labelled Email, never the box holding "Email". What is inside (typed text, a value, the selected option, a picture) is reached with the lowercase word: `the Cell with content "Tea"`, `the Textbox with content "ada@example.com"`. Where an element's name is its own visible text (a Button, a Link, Text), name and content are the same. Changes batch 5's item 14, where Cell was named by its own text and Field was the type named by its label: to compare and settle (is Field still needed?) before the lock. D5 33's Tea cell becomes `the Cell with content "Tea"` (or `the "Item" Cell` by its column).
  Added (Dan, 16:39): this is the default for every type, overridable like anything else in a type's or variant's definition and in profiles. `content` is one more slot in every type's definition map (beside the comparison words, states and verbs, batch 10's G137 and G138): each type says what its content means (a Textbox its typed value, a Dropdown its chosen option, a Cell its text, an Image its picture), PlayBlocks ships defaults, and it is one of the standard explicit words alongside the markup wording (`has the value attribute "Old"`, CS 26): no explicit word means the name, that is the label.
  Added (Dan, 16:41): Field stays, as a general term a project can define (any labelled value). Two kinds of general words, each a slot in the definition maps of types, variants and profiles: **relationship words** (`with`, and the locked `contains`, `in`, `between` and the rest) and **value words** (`content`, the `attribute` wording, `text`). `with` is the general one: `the Row with the red Cell` is a Row defined by what it holds (another element, capitalised, with its own filters), by default "inside" (the DOM, the drawn box, or ownership by link or key, as a grid row owns its cells), and a type may redefine what `with` means for it; `contains` keeps its exact meaning. Each phrase after `with` applies to that element only, as its own context.
  The data structure behind it (Dan, 16:49, held proposal, not locked): `docs/research/element-unit.md`: one element as one unit (type and variant, the name, a list of value tests, states, nested relations, picks, scope), built from pickleball's text ops, checked against every syntax so far; five questions there for Dan.
  Question 1 (Dan, 16:52): content is only meant when the word is said: `the Cell with the "Tea" content` (quoted value, then the value word, as a quoted name comes before its type).
  Added (Dan, 16:53 to 16:54): a quoted value, a number or any raw value is itself an entity, an element of no set type yet, open to its context: before a type it is the name, before `content` the content, beside `attribute` an attribute; a bare `with "Sav"` is an open value that its context settles, or the step asks. D5 33 (grid cells, the Tea cell) waits on this.

Checked against earlier locks and the Casita retests (2026-12-07 16:20):
- CS 30 to 33 and 35 are the syntax already locked in part 5 of the review (arrow joiner, mouse paths, between, group, item of), only confirming details; CS 64 matches the locked quote styles. D5 6 ("every" needs at least one) reversed part of a lock without Dan; batch 5's item 19 (an empty set is false, `ensure` fails) already points the same way.

## Not a decision: checks and runs under way

| # | Section | Item | Who | Group |
| --- | --- | --- | --- | --- |
| 49 | Profiles | Collect real Pega markers (UI-Kit/Cosmos, and Constellation if available) with a page census in an attended session; Pega is commercial, so this needs a real app or a Pega Academy practice system (Dan, 16:02: parked, never blocks a build; the Pega built-in profile ships with the markers known so far, marked to confirm). | Dan, when he has access | Profiles |
| 48 | Remote | Attended: remote machines on real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner (G80, G81). | Dan, then Grok | none |
| 28 | Composite | Grok's round 4 Casita retest of the six round-3 fixes, at 100%, 125% and 150% (`docs/review/grok-prompt-casita-retest-3-2026-12-06.md`). Round 3 is done; its six findings are fixed on main (below). | Grok, when Casita is back | 2 and 3 |
| 29 | Composite | Real OS display scaling at 125% and 150% (G5, G29): needs your permission to sign out on Casita. | Dan, then Grok | 2 |
| 30 | Desktop | Tech debt (13:06; Firefox's closed shadow roots, item 24 / G73, added 21:02): Mac and Linux desktop control, above all security and permissions. Attended: C6 per-node pixel check and C7 desktop events (G32); the Mac backend's first real run; Mac and Linux full regression (G21, G35). | Grok or a Mac | 3 |
| 31 | Project | Tech debt: split `src/steps/run.ts` and `grammar.ts` by verb family; 129 features short of a test on every surface (G36). | Claude | 5 and batch 5's build (same files) |

## Closed

- Desktop, reading Windows apps: item 22 and calls D5 1 to 5, 13, 18, 19, 25, 28, 29, CS 58, 61 (2026-12-07 16:28 to 17:01, locked 17:01; `docs/design.md`, "batch 13"; gaps G153, G154). D5 33 (table cells) moved to group 3 with the label-and-content research.

- Desktop, launching apps and acting on them: calls D5 11, 20, 21, 22, 24, 26, 27, 30 (superseded by j2), 31, CS 59 (with a change), 62, 63 (2026-12-07 16:11 to 16:26, locked 16:27; `docs/design.md`, "batch 12"; gaps G151, G152), checked against earlier locks and the Casita retests first.

- Profiles and the hierarchy, with platform research Q1 to Q3, Q5 and Q6 (2026-12-07 10:15 to 16:08, locked 16:08; `docs/design.md`, "batch 11"; gaps G142 to G150). Q4 (the Pega marker census) is check 49, parked.

- Follow-ups from the build of batches 5 to 9 (2026-12-07 09:10 to 10:12, locked 10:12; `docs/design.md`, "batch 10"; gaps G129 to G141).

- Network entries and unfilled templates: calls CS 39, 40, 47, D5 8, 9, 12 (2026-12-07 02:47 to 02:57, locked 02:57; `docs/design.md`, "batch 9"; gaps G127, G128). The data group's design sessions (items 20, 23) stay open.

- Seeing the page: calls CS 29, 45, 50 to 56, 65 to 70, D5 14, 17 (2026-12-07 02:29 to 02:44, locked 02:44; `docs/design.md`, "batch 8"; gaps G123 to G126).

- Failure capture, messages and records: calls CS 37, 38, 41, 42, 43, 57, 60, D5 10 (2026-12-07 02:13 to 02:27, locked 02:27; `docs/design.md`, "batch 7"; gaps G120 to G122).

- Agents: item 44 (dropped) and calls CS 44, 46, 48 (2026-12-07 02:04 to 02:12, locked 02:12; `docs/design.md`, "batch 6"; gap G119).

- Group 1, element types, names and matching: items 10, 13, 14, 18, 19 and calls CS 25 to 28, 34, 36, 49, D5 15, 16, 35 (2026-12-07 01:12 to 02:00, locked 02:00; `docs/design.md`, "batch 5"; gaps G105 to G118).

- 15, 16, 21, 24, 45, 46 and 47 (2026-12-06 20:14 to 21:11; `docs/design.md`, "batch 4"; gaps G96 to G104): three levels of capture (deltas, the composite at every step and appearance, the complete copy on failure, all forceable; G37 and G38's build design settled); PlayBlocks sets no Playwright option and the master block lists every option of the installed version; nothing reads Playwright's trace (research on what it holds that we don't); ReportPortal gets pictures plus a link, projects make their own settings blocks; per-run publishing, live watching on the Machines page, whole-run mode streams back, the picture's reach and desktop video research, guarded screen sharing; Firefox's closed roots are tech debt; plain-text replies with an agent trial set; the 10-pass baseline (long-term history next build). G32's desktop events and G76 go into the same build; G19 superseded.
- 32 to 43 (2026-12-06 17:28 to 18:55, locked 19:57; `docs/design.md`, "batch 3"): PNG pictures; exact repeats stored once, and anything taken out of a run carries its own pictures; log depth by inheritance scope; passed tests scanned later; no noise drop and no big-change flag by default; signals read only what passes through PlayBlocks (server logs dropped for good); setting names kept, with plain labels; the dashboard keeps `sql.js` and there is no search index at all; areas that change by themselves learned. Added in the talk, all to build (gaps G82 to G95): the perceptual hash library, the style fingerprint, two switches (pictures, scoring), part-of-screen pictures, `log cut`, a worked search example, the one timeline per test with the input track, one capture with many views, clips, the flipbook block and a raw switch on every picture view.
- 25 and 26 (2026-12-06 evening, the remote build): the layer cut is the desktop backend, the graft's launch side and Playwright's server; the run map existed for one computer and is now reachable over the machine connection; one path selector now (`docs/research/remote-machines.md`). Remote machines built (`docs/review/build-2026-12-06-remote-machines.md`).
- 4 to 9 (2026-12-06 12:29 to 13:06, locked 13:06; `docs/design.md`, "batch 2"): experiments later; no installed helpers, Mac and Linux desktop control as tech debt; "failure diagnosis"; the "system" and "environment" proxy entries; health checks; the ledger; crash-safe publishing; retention and the admin page; launch names; trace already in the master block; dashboard publishing opt-in with coloured strips.
- 2 (2026-12-06 12:24): finding an element again scores every candidate with the signature clues and takes one only when it clearly beats the runner-up; a single exact match still wins outright; no clear winner stops and says so. Locked, to build.
- 3 (12:24): the browser snapshot reads DevTools' DOMSnapshot on ordinary pages and PlayBlocks' viewport walker on huge ones. Locked, to build.
- 1 (2026-12-06 12:21): item 8, the front method "j2", locked and built, with the earlier tiers as a fallback when its check fails.

## Locked, to build (not open, listed so nothing is lost)

From batch 13 (locked 2026-12-07 17:01; gaps G153, G154): a desktop test window with several red buttons picked by ordinal; desktop overlays through a see-through window (the chat window the default), last in tonight's build.

From batch 12 (locked 2026-12-07 16:27; gaps G151, G152): desktop mouse paths as on pages (straight by default, menu items horizontally first); attended on Casita: plain `type` read back, the DPI switch on a scaled screen, `ms-settings:` with Settings behind a desktop program.

From batch 11 (locked 2026-12-07 16:08; gaps G142 to G150; built together with batch 10, same files): everything named in profiles, nested; the effective view with inherited blocks greyed (no "do the usual"); colour decides severity once identified; built-in profiles (renamed from packs) per frame with their Main Area; variants named by what is on screen; hover-only content not displayed until hovered; the sixteen platform test pages and eighteen everyday kinds of web page.

From batch 10 (locked 2026-12-07 10:12; gaps G129 to G141): Main Area; 3,000-row stress pages; the focus mode; icons from all eight libraries; the upgrade check; causes reworded and as a registry; the dropdown-label and `x-` bugs; Selection, Dropdown selection and per-type states; definitions as maps with named variants; checks and filters through one predicate with default profiles; pseudo-elements as drawn content.

Built 2026-12-07 (`docs/review/build-2026-12-07-batch-9.md`; batch 5's frame search for here-only types undone, listed there). From batch 9 (locked 2026-12-07 02:57; gaps G127, G128): the guide's advice to keep network entries on the master block; unfilled templates failing at use (an inherited setting), health checks without an exception, and the stricter template rule.

Built 2026-12-07 (`docs/review/build-2026-12-07-batch-8.md`; the stopgaps measured and kept). From batch 8 (locked 2026-12-07 02:44; gaps G123 to G126): no step-down to a lighter snapshot; the 4 px and contrast floors as settings; each reveal kind an inherited setting (scrolling on, auto-opening off with a warning); the big-page stopgaps removed where batch 5's locator replaces them. After batch 5's build (shared files).

Built 2026-12-07 (`docs/review/build-2026-12-07-batch-7.md`; G121's wording of about 190 operation, driver, calls and config texts still to do). From batch 7 (locked 2026-12-07 02:27; gaps G120 to G122): hiding secret-looking fields as an inherited setting, off by default, defined in blocks; a neutral "Possible cause:" line instead of "Fix:"; clean-up on a utilities block with triggers. Starts after batch 5's build (shared files).

Built 2026-12-07 (`docs/review/build-2026-12-07-batch-6.md`). From batch 6 (locked 2026-12-07 02:12; gap G119): trust in attributes as a setting on the profile's block instead of `structure.yaml`, fallback lines and the evaluation setting. Starts after batch 5's build (same files).

Built 2026-12-07 (`docs/review/build-2026-12-07-batch-5.md`; not built: sub-composites of a region (G105), pictures from 5 of the 8 icon libraries (G109), the upgrade check itself (G118), `report coverage --submit`). From batch 5 (locked 2026-12-07 02:00; gaps G105 to G118): the words-first locator as a query operand with its routes; element types as definition blocks with routing slots and references instead of `extends`/`also`/`only`; the default type catalog (look-named buttons, linked names, attribute-name cleaning, SVG icon names and fingerprints, reference icons and name maps, platform packs); rows by label clues and by neighbours; Column header, Row header, Cell and Field; present, visible, displayed; the under-the-hood outline; profiles as folders with includes; the coverage report.

Built 2026-12-07 (`docs/review/build-2026-12-07-batches-3-4.md`; G76 not built, G92, G101, G98 and G32's C7 in part, said first there). From batch 4 (locked 2026-12-06 21:11; gaps G96 to G103, with G37, G38, G32's C7 and G76 in the same build as batch 3's G82 to G95): Playwright defaults dropped, every Playwright option findable, the trace research, settings blocks of a project's own, streaming back from whole-run mode, the picture's reach, screen sharing, the agent trial set. Next build: long-term per-test history (G104).

Built 2026-12-07 (same report). From items 32 to 43 (locked 2026-12-06 19:57; `docs/design.md`, "batch 3"; gaps G82 to G95): single-test exports carry their pictures; the perceptual hash library and the style fingerprint in the dashboard's index; switches for pictures and scoring; part-of-screen pictures; plain setting labels and the stale `visual` help text; a worked search example in the guide; `log cut`; the one timeline per test (deltas, notable appearances, the input track) with heavy research and testing; one capture with many views; clips; the flipbook block; a raw switch on every picture view.

Fixed 2026-12-06 afternoon from Grok's round 3 Casita retest, with tests on Linux (round 4 checks them on Casita): the CLI's failure line keeps its `Fix:` line; a failing desktop step no longer waits 5 s for web content when the DevTools port answers with no page or not within about a second; a fresh window that was replaced at once is read again from the program's main window (the run log says so); a page whose finds are held says so once in the run log, apart from the over-budget line; the desktop snapshot records its scale (`frame.scale`, `frame.screen`, `meta.dpi`, `meta.dpiAware`); the window's picture is the window's own (PrintWindow with full content, in a per-monitor DPI aware context, scaled to the boxes' pixels), and the viewer marks boxes past the screen's edge as off screen.

Built 2026-12-06 afternoon (`docs/review/build-2026-12-06-afternoon.md`): re-finding by score (item 2), the DOMSnapshot base (item 3), the Pega-style torture page; health checks, the ledger with its admin page, crash-safe publishing, retention, launch names, the two proxy entries, the "failure diagnosis" name, opt-in Pages publishing with the coloured strips (batch 2); layered logs, pictures stored once with change scores, signals, the failure scan, the tools, the unified search and the analysis (design part 6 and "Unified search for agents"; items 32 to 45 and 47 decided by judgment calls 90 to 112, Dan to review). Area 3 (layered logs, pointers, screenshots, signals, the failure scan, the MCP log tools) was paused by Dan at 13:09 for a new research pass and unpaused at 13:20 when it came back (`docs/research/ai-efficient-logs-deep-research.md`); the ReportPortal block's repeated-picture detail waited with it. The ReportPortal block is built too (judgment calls 117 to 125: an optional peer dependency, pictures `failure` | `failureOnly` | `every` | `none`, each distinct picture once per launch). Remote machines (design part 7) moved at the coordinator's request to a second builder working in its own clone; not built in this pass.

Health checks, the ledger with its admin page, crash-safe publishing, launch names, the two proxy entries, opt-in dashboard publishing (batch 2). A Pega-style torture page (Dan, 12:24): deeply nested, role-less, re-rendering enterprise UI (Pega and its like), built from public knowledge of such UIs, for re-finding, scoring and the composite, plus improper UIs in general: duplicate `id`s, lookalikes across iframes, lookalike and differently nested groups (12:27). The ReportPortal block, agent logs and signals (design part 6), the profile builder learning structure and attribute reliability.
