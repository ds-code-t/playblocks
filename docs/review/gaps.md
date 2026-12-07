# Gaps: everything written down as not built, checked against the code

Phase 60 (Dan, voice, 2026-12-04, decision 1 of `docs/proposals/desktop-coverage-trials.md`): every
"not built", "pending", "later" and "still to do" in the plan, the design, the proposals and the
review files, checked against the code on 2026-12-04. A build may not leave a locked item unbuilt
silently: when it can't build one, its report says so first. `src/cli/gaps.test.ts` fails when a row
has no status from the list below.

Statuses: **built** (in the code, with the place), **to build** (locked, missing; the phase that
builds it), **attended** (needs a real desktop or a person: Grok Bot on Casita PC), **needs Dan**
(an action AGENTS.md reserves for Dan), **not locked** (an idea never decided; stays an idea),
**superseded** (a later lock replaced it), **tech debt** (in the plan's tech debt list), **not possible** (can't be done as written; the reason given).

| Id | Item | Where it was written | Status |
| --- | --- | --- | --- |
| G1 | Desktop steps inside saved Playwright tests (desktop actors, open question 8) | plan Phase 25; reusable-steps 4.6 | built: Phase 61 (apps as contexts: `open the "X" App`, `in the "X" App, ...`, `$APPS`; consumer tests 44 and 45) |
| G2 | Drag, tabs and dialogs on the desktop driver | plan Phase 25 | built: Phase 61 (drag by offset or onto an element, tabs by click and Ctrl+Tab/W, dialogs answered with Enter or Escape) |
| G3 | Desktop picture operands checked on real Windows | plan Phase 22 | built: Phase 61 (desktop phrases use the same picture scoring on the window's screenshot; checked in tests/45 on a real desktop, since the CI runner has none: attended part with G5) |
| G4 | Real-Windows checks of the PowerShell backend | plan Phase 8; design | built: Phase 61 (the Windows CI job runs tests/45: Notepad and the WinForms test app compiled on the spot, opened, titled, listed in `$APPS`, closed). The runner's session shows UI Automation the app's window without its controls, so the controls, typing, dialogs and drag run on a real desktop: attended with G5 |
| G5 | Attended Windows checks W02, W06, W13 (display scaling), W14 (elevated window), W15 (hard-killed host), round 7 retest | hcr.md; AGENTS.md | attended (Grok Bot); W02 and W06 also automated in Phase 61 where CI allows |
| G6 | `keys rename` | plan Phase 23 | built (`keys.rename`) |
| G7 | Restoring the user at the end of groups and flows (call 6, scope by level) | plan Phase 23; overnight review 19 | built (`steps/session.ts`, users marked on scopes) |
| G8 | Dragging layers into a custom order in the pill editor | plan Phase 23; data-model decision | built (the pill editor's layer list is draggable and writes `{{a,b:x}}`; lookups follow the written order, `template/resolve.ts`) |
| G9 | Level-by-level resolution of nested pills in the log view's trace | plan Phase 23 | superseded (references became JSONata in Phase 31: no nested `{{ }}` inside a reference; the trace lists every name a reference read, with its value and layer) |
| G10 | Comparison with an earlier run in the log view | plan Phase 23 | built (the log view's Compare: changed pills marked ≠, the other value in the tooltip) |
| G11 | A nested workspace dropping down under a run step | plan Phase 23; overnight review 53 | built differently (the flow opens beside the step in a split view, read-only first); kept, listed for Dan |
| G12 | The single run block (test, flow or service call, follow-up slot, background) | build review Phase 47 | built (Phase 55) |
| G13 | Disabling groups, logs and flows in the Workbench ("Disable anything", 12:05) | build review, afternoon | built (Phase 60: groups and log blocks take `skip: true`; steps, run blocks, repeats and tests were built; a flow is disabled where it is called) |
| G14 | Fixed browser properties shown greyed out in the Workbench | plan Phase 55 | built (the value-style dictionary marks them fixed at opening and flags a change on the block) |
| G15 | Multi-line `pb()` for `bookmark` | overnight review | built (Phase 60: `bookmark` reads a call over several lines, nested options and nested steps included) |
| G16 | Screen blocks: markers on the picture, relative layout checks, masks for "looks" | build review Phase 53 | superseded (picture mode and the frozen page replaced screen pictures; markers are in picture mode); masks not locked |
| G17 | The frozen DOM for screen blocks | build review Phase 53 | superseded (the frozen page, Phase 55) |
| G18 | Event listeners of the failing element in the diagnosis | build review Phase 57 | built: Phase 61 (`diagnosis/listeners.json`: the element, its ancestors and the window, with each handler and where it is defined; a failed app phrase attaches the app's outline and window) |
| G19 | Playwright's own trace set per failure-recording level | build review Phase 57 | superseded 2026-12-06 21:04: item 16, Playwright's trace is the project's setting and nothing of PlayBlocks depends on it (design.md, batch 4) |
| G20 | Publishing the dashboard to GitHub Pages | plan Phase 9 | built: the `dashboard.publish` operation (2026-12-05, `src/dashboard/publish.ts`); its Workbench block is G26 |
| G21 | Mac and Linux desktop drivers | design; plan "Later" | tech debt: Phase 64 built both (Linux tested on real apps in CI; Mac checked on recorded trees only, its first real run is attended); their full regression and CI on a Mac stay tech debt |
| G22 | Overlays on desktop apps through a transparent window | design | not locked |
| G23 | Expressions beyond plain JSONata, get-and-save chaining, calls 39, 47, 56 and 57 | plan Phases 26 to 30; AGENTS.md | not locked (still open with Dan). Pickleball's data-table steps were settled by "Tables on blocks" (locked, `docs/review/overnight-2026-12-02.md`); confirmed with Dan 2026-12-05 18:21 |
| G24 | WSDL-generated SOAP calls; GraphQL, gRPC and queue adapters | design | not locked |
| G25 | A side-by-side view of two runs | overnight review | built differently (the Run view shows the saved page beside the run's; the log view marks changes) |
| G26 | The publish block (publishing when a run, test, flow or step finishes; adding to the target's feed); the local dashboard; the end footer | plan "Publishing"; design "Publishing at any level" (Dan, 2026-12-05 10:18 to 10:30) | built (2026-12-05: `src/steps/publishblock.ts`, the reporter, `src/dashboard/publish.ts`, the Settings dialog and footer); live reporting to an always-on server is not locked |
| G27 | Casita retests 1 to 3 (2026-12-05): picture operands, foreground with a Store app in front, `ms-settings:` already in front, open dialogs, `hwnd` conversion, labels, selected state, plain typing, message boxes, disabled elements, grid cells | `docs/review/casita-retest*-2026-12-05.md` | built (judgment calls 18 to 30); attended: Grok's retest on Casita confirms the Windows parts |
| G28 | Notepad brings back unsaved tabs after `close the App` | Casita retests | not possible (Windows 11 Notepad's own session restore; PlayBlocks does not delete another program's files): documented in `src/driver-windows/README.md`. Decided with Dan (2026-12-05 17:48): tests clean up only their own tab (test 45); attended: the next Casita retest runs it |
| G29 | `paint~` on a scaled screen (`PLAYBLOCKS_DPI_AWARE=1` trial) | judgment call 22 | attended (needs a scaled screen; the 100% case was the step path, fixed in G27) |
| G30 | Composite deep test open items: canvas text outside tests, hit tests in frozen pages, closed `<details>` boxes, covers in `at()`, modal dialogs | `docs/review/composite-deep-test-2026-12-05.md` | built (2026-12-05) |
| G31 | Rows answering to their first cell; lookalike rows whose text changes completely | composite deep test, questions 1 and 4 | needs Dan (design questions; today a row matches its whole name, and a lookalike in a renamed row is reported gone) |
| G32 | Composite C6 per-node pixel check and C7 desktop events | plan "Composite rebuild" | attended (need a real desktop to tune); C7 is built with the timeline (G90, batch 4) and tuned attended |
| G33 | Composite C8 rest: DOMSnapshot as the base, top layer, partial accessibility per candidate, paint order | plan "Composite rebuild" | built in part (2026-12-05: top layer and paint order in `at()`, unnamed controls named by Chromium's accessibility tree per candidate); to build: DOMSnapshot as the base (a second capture path; no failing case or slow page yet to justify it) |
| G34 | Composite C11: embedded web content of Electron and WebView2 apps grafted into the desktop snapshot | plan "Composite rebuild" | built (2026-12-05: `src/snapshot/graft.ts`, `src/steps/graft.ts`, the desktop driver; tested with Chrome as the app, `src/driver-windows/graft.e2e.ts`); attended: a real Electron and WebView2 app on Casita; the Mac launch path is tech debt |
| G35 | Composite C5 on Linux (`GetItems`) and the Mac helper's bulk read | plan "Composite rebuild" | tech debt (with G21: a Linux desktop to develop against, a Mac) |
| G36 | Splitting `src/steps/run.ts` and `grammar.ts` by verb family; 129 features short of a test on every surface | `docs/review/project-review-2026-12-05.md` | tech debt |
| G37 | The complete offline copy (every frame and shadow root, state kept, scripts removed, built from outside) and human levels (visible, covered, reachable by scrolling, hidden) on live and copy, compared and kept with the snapshot; its timing, budget and limits as ordinary inherited settings | design "The complete offline copy" (Dan, 2026-12-05 15:56, locked) | to build (research prototype `scripts/full-copy.mjs`: 19 of 19 right on live and copy; build design settled 2026-12-06 21:11, design.md batch 4: deltas, composite at each step and appearance, complete copy on failure, all forceable) |
| G38 | Explaining a failure with the complete copy: on by default, inherited, with its own time budget; plain runs explain why an element was not found or not clickable from the copy's views and probes; the Workbench and agents may do anything at a declared tier | design "Explaining a failure with the complete copy" (Dan, 2026-12-05, locked) | to build (after G37; the setting is `failureDiagnosis`, locked 2026-12-06 13:06; levels and defaults in design.md, batch 4) |

## From the review of the clean-sheet calls (2026-12-06)

- G72. Name sources versus comparison words: per element type, where its name comes from (label, own text, placeholder, value, in priority order) and how is, starts with, ends with, contains and matches apply; check the code splits them cleanly; what "contains" means for a Section (text inside it).
- G73 (tech debt, Dan 2026-12-06 21:02, like Mac and Linux). Firefox closed shadow roots from outside: WebDriver BiDi `browsingContext.locateNodes` with `includeShadowTree: "all"` (research M51), beside Playwright's connection only after Playwright has run a script in the page (M57). WebKit: not possible for now.
- G74 (closed 2026-12-06: boxes in the isolated engine). Area relations ("under", "not in", "near" areas) still mark elements in the page (`data-pb-area`, `data-pb-not`) for the browser's locators; move them to handles or an isolated-world engine so regular tests write nothing into the page (call 18).
- G75 (built 2026-12-06 afternoon: `src/config/sysproxy.ts`; Mac's settings are tech debt; checked on Windows only with fixtures here, attended on Casita). "system" proxy from the operating system's own panels: today "system" means the standard variables (HTTPS_PROXY, NO_PROXY, NODE_EXTRA_CA_CERTS) and each browser's own handling; reading the Windows (WinHTTP, the Internet Options panel, PAC files) and Mac (network preferences) settings for service calls and started programs is not built. Judgment call 40.
- G76 (2026-12-06, to build, with G90 in one pass): `record.json` still carries `events`; move the dashboard index and `runs log` to `log.jsonl` and drop it (judgment call 104).
- G77 (2026-12-06, attended): OCR for tier-1 picture search on Windows: wire the helper's OCR (`OcrWords`) into `registerOcr`; checked on Casita.
- G78 (2026-12-06, superseded 2026-12-06 19:57 by G90): the live flipbook (screencast, record always and keep on failure, item 42) is not built; the step flipbook is. Dan locked the one timeline instead (G90).
- G79 (2026-12-06, built): remote machines, design part 7 (`src/remote`, `src/steps/remote.ts`, `src/steps/machinesops.ts`, the Machines page); report `docs/review/build-2026-12-06-remote-machines.md`.
- G80 (2026-12-06, attended): remote machines on real VDIs (Windows desktop through the machine server, display scaling and RDP sessions in the facts), the GitHub organisation or team check with a real token, and a Selenium Grid machine counting as the desktop taken.
- G81 (2026-12-06, attended): whole-run mode with a real self-hosted runner (`machine.install`, the workflow, `machines.run` holding the run map).

## From the review of open items 32 to 43 (locked, Dan, 2026-12-06 19:57; design.md, "batch 3")

- G82 (to build): `records export` of a single test copies in the launch's `shots/<hash>.png` it points to (today only a whole launch carries them); every later report or export format does the same.
- G83 (to build): the perceptual hash per picture, worked out on the machine that took it, kept in the dashboard's `index.db` across the history; a tool answering "a screen like this was seen in these runs".
- G84 (to build): the style fingerprint (palette and background; sampled styles of common controls), same flow as G83; "same app or theme", theme-change line.
- G85 (to build): two inherited switches, both on by default: keep step pictures, and change scoring (score only = picture scored in memory and dropped, hashes kept).
- G86 (to build): pictures of part of the screen (an element, a crop, a zoom) in the screenshot sentence, the log step's screenshot and the agents' screenshot tool; extras only, never compared step to step.
- G87 (to build): a plain label per setting, shown with its description wherever settings are set (master block, Workbench settings panel); fix the stale `visual` help text in `src/steps/settings.ts` (it still names `bigChange` 0.3, `noiseCells` 2 and `keyframeAt` as defaults).
- G88 (to build): a worked example in `guide/debugging.md`: regex search, then the entry's parent and neighbours, then the entity.
- G89 (to build): `log cut --around <anchor>` with `--drop same-as-pass|noise`, on the MCP short list, in the guide as the first step.
- G90 (to build, research first): one timeline per test: deltas between steps, a picture and composite on a notable appearance (dialogs, overlays, toasts, alerts, hover pop-ups; capped), the input track, screen-recording frames when on; the flipbook plays it. Heavy testing (the Pega-style page, brief pop-ups, hover menus, canvas, Casita through Grok); judgment calls listed for Dan.
- G91 (to build): the input track (pointer path, clicks, wheel, keys and typed chunks with exact times, secrets masked), logged at the source, browser and desktop; cursor and marks drawn on the flipbook, recordings and video.
- G92 (to build, research first): one capture, many views: the frozen page, screen blocks and masked screenshots (kept apart by the C4 call) fold into the composite timeline; the human, accessibility and frozen views, report pages, the flipbook and past-tense checks read it.
- G93 (to build): clips: a stretch of the timeline kept as plain, editable project data; a Blockly step comparing the live screen with a clip as a percentage (structure and perceptual hash) and showing how it was entered; `checkPage` and screen blocks become clips.
- G94 (to build): the flipbook block in the Workbench: frame by frame, each frame labelled with step and input, steps written or inserted at a frame, a recorded session turned into a test; passive.
- G95 (to build): a raw switch on every picture view; overlays drawn as layers, never burned in; masked pictures labelled as masked.

## From the review of items 15, 16, 21, 24, 45 to 47 (locked, Dan, 2026-12-06 21:11; design.md, "batch 4")

- G96 (to build): PlayBlocks sets no Playwright option by default: drop `use.trace` and `use.screenshot` from `src/config/defaults.ts`; the plumbing it needs stays, listed as such.
- G97 (to build): the master block's Playwright slot and `config show --all` list every option of the installed version from its own type definitions, with value, source and description; setting one writes one line, reset removes it; overlap notes; the warning that Playwright's captures are not masked.
- G98 (to build, research first): what Playwright's trace holds that PlayBlocks does not (the waiting log of every action, plain Playwright calls, response bodies, source lines): public APIs first; an optional, version-checked trace reader that nothing requires.
- G99 (to build): settings blocks of a project's own (typed fields, descriptions, defaults, secrets from the environment only, inherited, readable by the project's code); the ReportPortal block rebuilt as one; failures to ReportPortal send pictures plus a link back to the dashboard run.
- G100 (to build): whole-run mode streams its timeline back to the initiator's results folder as it is written; the Actions artifact stays as the backup.
- G101 (to build, desktop video as research): the picture's reach as an inherited setting (`page`, `window`, `screen`); desktop video on the timeline's clock.
- G102 (to build): view-only screen sharing from a machine to the Machines page, with the guards in design.md batch 4.
- G103 (to build): the repeatable agent trial set (tokens, calls, time, right answers; plain against structured; with and without `log cut`), Claude and Grok; desktop and real-machine tasks attended on Casita.
- G104 (not locked, next build): long-term per-test history by run summaries (failure signatures, timing, screen hash), kept for years, intermittent failures followed over months.
