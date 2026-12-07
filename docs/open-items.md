# Open items: one ordered list

Dan, voice, 2026-12-06 12:20: one master list of everything still open, easiest to close first, each tagged with its section, so the next item is always at hand. Claude keeps it current: an item closed in a talk or a build is struck from here in the same commit that records the decision. Sources: `docs/review/gaps.md` (G numbers), `docs/review/held-decisions-2026-12-05.md`, `docs/plan.md`, `docs/research/composite-deep-research.md`, the judgment-call files.

Dan, 2026-12-06 21:27: the open items are now in groups by what they touch, so each group can be reviewed, locked and sent to a build while the next group is reviewed. Item 11's judgment calls are split into the groups they belong to: "CS" is `docs/review/judgment-calls-clean-sheet.md`, "D5" is `docs/review/judgment-calls-2026-12-05.md`. Most calls describe something already built: reviewing one means confirm, change or undo (each call names its undo). Groups are ordered by what builds on what (Dan, 21:33): element types and matching first, since step words, profiles, the page and the desktop rest on them; data any time, its build in parallel; the desktop after the Casita retest and scaling run (items 28, 29); the Workbench next to last; step words moved to the end (Dan, 02:02), since their build shares `src/steps` with batch 5's. When a locked group's build has no conflict on the board, it starts at once without asking (Dan, 02:02). When a group is locked, its row moves to "Closed" and its build is claimed on the board; a build that touches `src/steps` checks the board first.

## Groups to review, lock and build

### Profiles and the hierarchy (talked over with Dan, 2026-12-07 from 10:15)

Held, waiting for "lock":

- **Everything named lives in a profile** (Dan, 10:16 to 10:34). A profile is a folder that can hold any definition looked up by name: element types and their variants, action words (verbs, operations), keyboard shortcut names, desktop program names, health checks, template functions, possible causes, secret-field definitions, icon name maps, packs and the rest. The default profile is simply the one always loaded first; profiles may nest, each narrowing the one above. Verbs live in a profile's own verbs section, and also inside element types and their variants (a click that differs for a type or variant). Precedence (batch 10's rule): how specific first (variant over type over the default element), then source (PlayBlocks' default profile, the project's default profile, a loaded profile, nested profiles, the project's edits). So a variant's own click in the default profile beats a general click in the Pega profile; where the variant's click builds on a general click, it references it, and that reference resolves to the click in force (Pega's when Pega is loaded). Settings (execution scope), reserved template names (`it`, `today`) and adapters (code plugins) stay outside profiles.
- **The effective view of a profile** (Dan, 10:28 to 10:34): every profile opens in the Workbench as its full effective state: every inheritable entry shown, inherited ones greyed with their source (which profile, which layer). Each entry can be copied and edited, deleted so it is not there at all, wrapped in a conditional, or re-pointed to inherit from a different layer (skipping one, going straight to the default). Wherever a definition builds on an inherited one, the view shows the inherited one's actual blocks, greyed, exactly as they will run, expandable, not a pointer: there is no "do the usual" block (it replaces the "do the usual" wording of 2026-12-05 and batch 5). Any definition or flow can be referenced by name from anywhere, shown greyed and locked until copied.
- **Platform research Q1, colour and severity** (Dan, 10:35 to 10:37; `docs/research/platform-element-patterns.md`): colour never makes something a status message or icon on its own; once other clues (place, shape, the library's known icons, markup) have identified it as one, colour may decide which severity it is, everywhere, not only for Fluent. Fluent v9's pack ships its error, warning and info icon shapes (MIT), so no per-app capture is needed. Refines batch 5's "colour as backing evidence only".
- **Platform research Q2, packs per frame and their Main Area** (Dan, 12:17): each frame switches on the packs its own markers call for (a Pega app inside a Salesforce page gets both, each in its frame), counted inside shadow roots too; a pack that ships a Main Area (Pega's work-item frame, ServiceNow's `gsft_main`, the WordPress editor canvas, Power Apps' app host) has it on as soon as the pack switches on. A project can pin packs off or replace the Main Area. Guard against wrong detection: markers that collide (the research's list) need a second clue, and the run log names the packs switched on per frame.
- **"Built-in profiles", not "packs"** (Dan, 12:18): what were called platform packs are ordinary profiles that PlayBlocks ships; they are called built-in profiles everywhere (docs, settings, run log, Workbench, guide), to avoid a second term. To build: rename `platformPacks` and the packs wording (the setting keeps an alias for old files).
- **Platform research Q3, naming built-in variants** (Dan, 12:41 to 15:53): named by what a person sees on the screen, never by the library or the markup: `searchable_Dropdown` (type to filter the list), `multiselect_Dropdown`, `editable_Dropdown` (type your own value), plain `Dropdown` for every kind. How each library builds that shape (native `select`, an ARIA combobox, Ant Design's separate shown value, UI5's list inside the control) is a further sub-definition inside the variant, matched by itself and never named in steps. A project or profile may still name its own variants however it likes.
- **Platform research Q5, hover-only content** (Dan, 16:03): content that only appears on hover (row actions, tooltips) counts as not displayed until the mouse is over it, since hovering is something a person does; a step that hovers first reaches it as usual; a step aiming at it without hovering fails with the possible cause "appears on hover".
- **Platform research Q6, the test pages** (Dan, 16:04): all ten proposed in `docs/research/platform-element-patterns.md` section 5 (Pega, Salesforce, ServiceNow, WordPress, Dynamics 365, SAP Fiori, Workday, Oracle Redwood, a grid zoo, a component zoo), plus more that are very popular or unusual in their own way: Shopify Polaris (web components), Atlassian/Jira-style (Atlaskit), Odoo (open-source ERP), Drupal admin, an Ext JS classic page (`x-` everywhere, one table per row), and a canvas-rendered app (Flutter-web style, no DOM to read, so pictures and OCR only). Each written from scratch, no logos, branding or copied markup, under `scripts/fixtures/platforms/<platform>/`, all carrying the same element and state list so one set of steps runs on every page and the differences show as a coverage table.

### Group 1. Data design sessions (parked for a fresh session, Dan 02:57)

| # | Item |
| --- | --- |
| 20 | Design session. G23: expressions beyond plain JSONata, get-and-save chaining, calls 39, 47, 56 and 57 of the 2026-12-02 overnight list (where the paused review resumes; not the CS calls of the same numbers). |
| 23 | Design session. G24: WSDL SOAP calls; GraphQL, gRPC and queue adapters (not locked). |

### Group 2. Desktop: reading Windows apps

| # | Item |
| --- | --- |
| 22 | G22: overlays on desktop apps through a transparent window (not locked). |
| calls | D5 1 (MSAA roles for bare panes), D5 2 (documented provider registration first), D5 3 (cached patterns), D5 4 (same-row labels win), D5 5 (not done: Status label, tab pages, `paint~`, dropped characters), D5 13 (a document's children go after it), D5 18 (a label's caption is its text), D5 19 (selected state from the live element), D5 25 (classic dialog boxes are dialogs), D5 28 (`paint~` with 7 matches), D5 29 (picture operands on the desktop), D5 33 (grid cells), CS 58 (a raw desktop dump stays raw), CS 61 (desktop boxes never shifted by the window's place). |

### Group 3. Desktop: launching apps and acting on them

| # | Item |
| --- | --- |
| calls | D5 11 (Mac probe), D5 20 (URIs open through Explorer), D5 21 (plain `type` read back), D5 22 (DPI trial, off by default), D5 24 (not done: foreground failure, Notepad's tabs), D5 26 (disabled means wait, then fail), D5 27 (URIs and an app already open), D5 30 (foreground in three tiers), D5 31 (a Store app already in front), CS 59 (mouse paths on desktop apps), CS 62 (desktop steps wait for what they look for), CS 63 (wait up to 5 s for embedded web content). |

### Group 4. Workbench (its own session)

| # | Item |
| --- | --- |
| 17 | Still to talk over: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness. |

Item 11's judgment calls are spread over the groups above (those of the old Group 1 are locked in batch 5).

### Group 5. Step words: quantities, relations, quoting (moved to the end, Dan 2026-12-07 02:02: its build shares files with batch 5)

| # | Item |
| --- | --- |
| 12 | Zero matches: `every`, `all`, `any` and `none` with nothing found, `any` with a plural, the "if any" comma, and where the list pill's brackets sit (parked; Dan's rule: words map to fixed logic). |
| calls | D5 6 (`every` and `all` need at least one element; reverses part of the 2026-12-04 lock), D5 7 (left for Dan: a plural after `any`, the `if any` comma, `no X` on an undrawn page), D5 23 (the clock starts a second early), D5 32 ("the next Dialog" versus "the Dialog"), CS 30 (an arrow joins page actions only), CS 31 (mouse paths written at the end), CS 32 ("between A and B"), CS 33 (lowercase group), CS 35 ("the item of"), CS 64 (double quotes keep case, with the case hint). |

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
