# Open items: one ordered list

Dan, voice, 2026-12-06 12:20: one master list of everything still open, easiest to close first, each tagged with its section, so the next item is always at hand. Claude keeps it current: an item closed in a talk or a build is struck from here in the same commit that records the decision. Sources: `docs/review/gaps.md` (G numbers), `docs/review/held-decisions-2026-12-05.md`, `docs/plan.md`, `docs/research/composite-deep-research.md`, the judgment-call files.

Dan, 2026-12-06 21:27: the open items are now in groups by what they touch, so each group can be reviewed, locked and sent to a build while the next group is reviewed. Item 11's judgment calls are split into the groups they belong to: "CS" is `docs/review/judgment-calls-clean-sheet.md`, "D5" is `docs/review/judgment-calls-2026-12-05.md`. Most calls describe something already built: reviewing one means confirm, change or undo (each call names its undo). Groups are ordered by what builds on what (Dan, 21:33): element types and matching first, since step words, profiles, the page and the desktop rest on them; data any time, its build in parallel; the desktop after the Casita retest and scaling run (items 28, 29); the Workbench next to last; step words moved to the end (Dan, 02:02), since their build shares `src/steps` with batch 5's. When a locked group's build has no conflict on the board, it starts at once without asking (Dan, 02:02). When a group is locked, its row moves to "Closed" and its build is claimed on the board; a build that touches `src/steps` checks the board first.

## Groups to review, lock and build

### Group 1. Seeing the page: visibility, reveal and speed on big pages

| # | Item |
| --- | --- |
| calls | Visibility: CS 29 (slide-out menu off the page is closed), CS 50 (`zoom: 0`), CS 51 (filter opacity and blend modes), CS 52 (background images measured), CS 53 (`contain: paint`, closed popovers, tabs paired by order), CS 56 (human mode skips transparent elements), CS 70 (W27 and empty variants are right), D5 14 (a modal dialog comes first), D5 17 (the frozen snapshot). Reveal and messages: CS 45 (steps choose sources with the recipe), CS 54 (a step reveals what the composite says), CS 55 (a timed-out step says what the composite knows). Big pages: CS 65 (an element found once), CS 66 (finding counts toward the budget), CS 67 (filters run on candidates), CS 68 (labels found from the labels' side), CS 69 (the frozen page reused). |

Held for Group 1, waiting for "lock":

- **CS 29, a slide-out menu pushed off the page's edge counts as not visible** (the step fails naming the control that opens it, or opens it when the reveal setting allows): confirmed as built (Dan, 02:29).
- **CS 45, how a step's snapshot is gathered:** held with a change (Dan, 02:30): the cheapest sources first, reading never probing, browser-only parts kept where a browser gives them, each capture records its sources: kept. The step-down to a lighter recipe on a page over budget is removed (batch 4: no light version); giant pages are handled instead by reading the inside of huge containers only when a step looks there (the cut walk, research M45) and batch 5's sub-composites. Pages that large are unusual anyway. To build: remove the step-down in `src/steps/capture.ts` and the recipe budgets' step-down.
- **CS 50, zoom and "too small to read":** held with a change (Dan, 02:31 to 02:33): `zoom: 0` draws at full size, so visible; text drawn under 4 px after zoom and scaling counts as not visible. Displayed means a person with normal eyesight could see and read it: on screen or reachable by scrolling, not hidden or covered, not nearly transparent, text not microscopic. The 4 px floor becomes an ordinary inherited setting. Present, visible and displayed mean the same in every mode, so a check gives the same answer in human and full mode; full mode only lifts the rule that a step may not act on or read what a person could not see.
- **CS 51, faint text** (filter opacity counts as opacity; separable blend modes worked out before the ink check; others as painted): held with a change (Dan, 02:35): the "stands out enough" threshold becomes an ordinary inherited setting, like the 4 px floor.
- **CS 52, background pictures measured, not guessed** (average colour, 40 at most, 300 ms, never changing the page; other sites' pictures use the colour under them): confirmed as built (Dan, 02:36).
- **CS 53, clipping by `contain: paint`, closed popovers opened by their button when reveal allows, tabs paired by order up to two levels above:** confirmed as built (Dan, 02:36).
- **CS 54 and CS 55, revealing and timeout messages:** confirmed (Dan, 02:40), with a note: a step does not open tabs, panels, popovers or menus by itself; it fails and says what a person would do first ("open the Shipping tab first"), so the test opens it explicitly. Each reveal kind is an inherited setting: scrolling into view on by default, opening tabs, panels, popovers and menus off by default. A timed-out step says what the composite knows (hidden and why, not shown yet, covered by what). Turning auto-opening on shows a warning on the settings block (unreliable on many apps; explicit steps are better); each time it opens something by itself the run log says so, and a failed attempt says it tried (Dan, 02:41).
- **CS 56 (no clicking a fully transparent element in human mode; a fade-in is waited for), D5 14 (an open modal dialog comes first), D5 17 (a saved copy keeps scroll and window size):** confirmed as built (Dan, 02:43).
- **CS 70:** not a decision (Dan, 02:43): a test fixture expected a tab panel to show from a tab button wired to nothing; PlayBlocks was right. Off the list; any test still expecting otherwise is corrected in the next build.
- **CS 65 to 69, big-page speed stopgaps** (an element found once and held, finding counted toward the step budget, filters run on candidates, labels found from the labels' side, the frozen page reused when nothing changed): confirmed as stopgaps (Dan, 02:44); kept until batch 5's words-first locator is in, then the build removes whichever it makes unnecessary.

### Group 2. Data, service calls and network (has the design sessions)

| # | Item |
| --- | --- |
| calls | CS 39 (network entries found by name), CS 40 ("system" reads the standard variables), CS 47 (the network doctor registered), D5 8 and 9 (unfilled templates: Grok's design, steps 1 to 6), D5 12 (health probes allow unfilled templates). |
| 20 | Design session. G23: expressions beyond plain JSONata, get-and-save chaining, calls 39, 47, 56 and 57 of the 2026-12-02 overnight list (where the paused review resumes; not the CS calls of the same numbers). |
| 23 | Design session. G24: WSDL SOAP calls; GraphQL, gRPC and queue adapters (not locked). |

### Group 3. Desktop: reading Windows apps

| # | Item |
| --- | --- |
| 22 | G22: overlays on desktop apps through a transparent window (not locked). |
| calls | D5 1 (MSAA roles for bare panes), D5 2 (documented provider registration first), D5 3 (cached patterns), D5 4 (same-row labels win), D5 5 (not done: Status label, tab pages, `paint~`, dropped characters), D5 13 (a document's children go after it), D5 18 (a label's caption is its text), D5 19 (selected state from the live element), D5 25 (classic dialog boxes are dialogs), D5 28 (`paint~` with 7 matches), D5 29 (picture operands on the desktop), D5 33 (grid cells), CS 58 (a raw desktop dump stays raw), CS 61 (desktop boxes never shifted by the window's place). |

### Group 4. Desktop: launching apps and acting on them

| # | Item |
| --- | --- |
| calls | D5 11 (Mac probe), D5 20 (URIs open through Explorer), D5 21 (plain `type` read back), D5 22 (DPI trial, off by default), D5 24 (not done: foreground failure, Notepad's tabs), D5 26 (disabled means wait, then fail), D5 27 (URIs and an app already open), D5 30 (foreground in three tiers), D5 31 (a Store app already in front), CS 59 (mouse paths on desktop apps), CS 62 (desktop steps wait for what they look for), CS 63 (wait up to 5 s for embedded web content). |

### Group 5. Workbench (its own session)

| # | Item |
| --- | --- |
| 17 | Still to talk over: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness. |

Item 11's judgment calls are spread over the groups above (those of the old Group 1 are locked in batch 5).

### Group 6. Step words: quantities, relations, quoting (moved to the end, Dan 2026-12-07 02:02: its build shares files with batch 5)

| # | Item |
| --- | --- |
| 12 | Zero matches: `every`, `all`, `any` and `none` with nothing found, `any` with a plural, the "if any" comma, and where the list pill's brackets sit (parked; Dan's rule: words map to fixed logic). |
| calls | D5 6 (`every` and `all` need at least one element; reverses part of the 2026-12-04 lock), D5 7 (left for Dan: a plural after `any`, the `if any` comma, `no X` on an undrawn page), D5 23 (the clock starts a second early), D5 32 ("the next Dialog" versus "the Dialog"), CS 30 (an arrow joins page actions only), CS 31 (mouse paths written at the end), CS 32 ("between A and B"), CS 33 (lowercase group), CS 35 ("the item of"), CS 64 (double quotes keep case, with the case hint). |

## Not a decision: checks and runs under way

| # | Section | Item | Who | Group |
| --- | --- | --- | --- | --- |
| 48 | Remote | Attended: remote machines on real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner (G80, G81). | Dan, then Grok | none |
| 28 | Composite | Grok's round 4 Casita retest of the six round-3 fixes, at 100%, 125% and 150% (`docs/review/grok-prompt-casita-retest-3-2026-12-06.md`). Round 3 is done; its six findings are fixed on main (below). | Grok, when Casita is back | 3 and 4 |
| 29 | Composite | Real OS display scaling at 125% and 150% (G5, G29): needs your permission to sign out on Casita. | Dan, then Grok | 3 |
| 30 | Desktop | Tech debt (13:06; Firefox's closed shadow roots, item 24 / G73, added 21:02): Mac and Linux desktop control, above all security and permissions. Attended: C6 per-node pixel check and C7 desktop events (G32); the Mac backend's first real run; Mac and Linux full regression (G21, G35). | Grok or a Mac | 4 |
| 31 | Project | Tech debt: split `src/steps/run.ts` and `grammar.ts` by verb family; 129 features short of a test on every surface (G36). | Claude | 6 and batch 5's build (same files) |

## Closed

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

From batch 7 (locked 2026-12-07 02:27; gaps G120 to G122): hiding secret-looking fields as an inherited setting, off by default, defined in blocks; a neutral "Possible cause:" line instead of "Fix:"; clean-up on a utilities block with triggers. Starts after batch 5's build (shared files).

From batch 6 (locked 2026-12-07 02:12; gap G119): trust in attributes as a setting on the profile's block instead of `structure.yaml`, fallback lines and the evaluation setting. Starts after batch 5's build (same files).

From batch 5 (locked 2026-12-07 02:00; gaps G105 to G118): the words-first locator as a query operand with its routes; element types as definition blocks with routing slots and references instead of `extends`/`also`/`only`; the default type catalog (look-named buttons, linked names, attribute-name cleaning, SVG icon names and fingerprints, reference icons and name maps, platform packs); rows by label clues and by neighbours; Column header, Row header, Cell and Field; present, visible, displayed; the under-the-hood outline; profiles as folders with includes; the coverage report.

Built 2026-12-07 (`docs/review/build-2026-12-07-batches-3-4.md`; G76 not built, G92, G101, G98 and G32's C7 in part, said first there). From batch 4 (locked 2026-12-06 21:11; gaps G96 to G103, with G37, G38, G32's C7 and G76 in the same build as batch 3's G82 to G95): Playwright defaults dropped, every Playwright option findable, the trace research, settings blocks of a project's own, streaming back from whole-run mode, the picture's reach, screen sharing, the agent trial set. Next build: long-term per-test history (G104).

Built 2026-12-07 (same report). From items 32 to 43 (locked 2026-12-06 19:57; `docs/design.md`, "batch 3"; gaps G82 to G95): single-test exports carry their pictures; the perceptual hash library and the style fingerprint in the dashboard's index; switches for pictures and scoring; part-of-screen pictures; plain setting labels and the stale `visual` help text; a worked search example in the guide; `log cut`; the one timeline per test (deltas, notable appearances, the input track) with heavy research and testing; one capture with many views; clips; the flipbook block; a raw switch on every picture view.

Fixed 2026-12-06 afternoon from Grok's round 3 Casita retest, with tests on Linux (round 4 checks them on Casita): the CLI's failure line keeps its `Fix:` line; a failing desktop step no longer waits 5 s for web content when the DevTools port answers with no page or not within about a second; a fresh window that was replaced at once is read again from the program's main window (the run log says so); a page whose finds are held says so once in the run log, apart from the over-budget line; the desktop snapshot records its scale (`frame.scale`, `frame.screen`, `meta.dpi`, `meta.dpiAware`); the window's picture is the window's own (PrintWindow with full content, in a per-monitor DPI aware context, scaled to the boxes' pixels), and the viewer marks boxes past the screen's edge as off screen.

Built 2026-12-06 afternoon (`docs/review/build-2026-12-06-afternoon.md`): re-finding by score (item 2), the DOMSnapshot base (item 3), the Pega-style torture page; health checks, the ledger with its admin page, crash-safe publishing, retention, launch names, the two proxy entries, the "failure diagnosis" name, opt-in Pages publishing with the coloured strips (batch 2); layered logs, pictures stored once with change scores, signals, the failure scan, the tools, the unified search and the analysis (design part 6 and "Unified search for agents"; items 32 to 45 and 47 decided by judgment calls 90 to 112, Dan to review). Area 3 (layered logs, pointers, screenshots, signals, the failure scan, the MCP log tools) was paused by Dan at 13:09 for a new research pass and unpaused at 13:20 when it came back (`docs/research/ai-efficient-logs-deep-research.md`); the ReportPortal block's repeated-picture detail waited with it. The ReportPortal block is built too (judgment calls 117 to 125: an optional peer dependency, pictures `failure` | `failureOnly` | `every` | `none`, each distinct picture once per launch). Remote machines (design part 7) moved at the coordinator's request to a second builder working in its own clone; not built in this pass.

Health checks, the ledger with its admin page, crash-safe publishing, launch names, the two proxy entries, opt-in dashboard publishing (batch 2). A Pega-style torture page (Dan, 12:24): deeply nested, role-less, re-rendering enterprise UI (Pega and its like), built from public knowledge of such UIs, for re-finding, scoring and the composite, plus improper UIs in general: duplicate `id`s, lookalikes across iframes, lookalike and differently nested groups (12:27). The ReportPortal block, agent logs and signals (design part 6), the profile builder learning structure and attribute reliability.
