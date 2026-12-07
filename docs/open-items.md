# Open items: one ordered list

Dan, voice, 2026-12-06 12:20: one master list of everything still open, easiest to close first, each tagged with its section, so the next item is always at hand. Claude keeps it current: an item closed in a talk or a build is struck from here in the same commit that records the decision. Sources: `docs/review/gaps.md` (G numbers), `docs/review/held-decisions-2026-12-05.md`, `docs/plan.md`, `docs/research/composite-deep-research.md`, the judgment-call files.

Sections: **Composite**, **Grammar** (step words), **Data** (values, expressions, tables), **Desktop**, **Network**, **Remote** (machines), **Reporting**, **Workbench**, **Agents**, **Project** (publishing, process).

## 1. Quick: one answer each

| # | Section | Item | Claude's suggestion |
| --- | --- | --- | --- |
| 10 | Agents | (Paused by Dan, 13:06.) Profiles, the upgrade check, the profile-making protocol, variants with their own actions, the verb override cascade with "do the usual", the "depending on" block: agreed in talk, "keep it open, I just want to review it". Lock? | Lock after a short review |
| 32 | Agents | Logs research Q1: decode JPEG for change scores with a small decoder of our own (8 by 8 block averages only), `jpeg-js`, or store PNG? | Our own small decoder |
| 33 | Agents | Q2: Playwright attachments for repeated pictures: attach only new ones, or every step as today (shared only inside PlayBlocks' files)? | Only new ones |
| 34 | Agents | Q3: default log depth for Workbench runs: `normal`, or `deep` kept only on failure? | `deep`, kept on failure |
| 35 | Agents | Q4: scan passed tests for signals at the end of each attempt, or only on a later scan (off by default)? | Later scan only |
| 36 | Agents | Q5: starting thresholds (a cell changed at 24 brightness or 36 colour, noise up to 2 cells, big change at 30%), tuned later on Casita? | Yes |
| 37 | Agents | Q6: first signals version reads PlayBlocks' log and the browser's watch stream; server logs later? | Yes |
| 38 | Agents | Q7: setting names `logDepth`, `keepDeep`, `signals`, `signalScan`, `visual` (`bigChange`, `keepExact`, `ignore`)? | Keep |
| 39 | Agents | Deep research Q1 (`docs/research/ai-efficient-logs-deep-research.md`): dashboard engine `sql.js` → official `@sqlite.org/sqlite-wasm` (Apache-2.0, FTS5, 3 MB)? | Switch |
| 40 | Agents | Q2: `jpeg-js` (BSD-3, already installed through Lighthouse) as a direct dependency? | Yes (answers Q32) |
| 41 | Agents | Q3: trigram index only on short text, body index built on first use? | Yes |
| 42 | Agents | Q4: live flipbook default: off, Workbench only, or record always and keep on failure? | Record always, keep on failure |
| 43 | Agents | Q5: volatile screen regions learned from quiet frames, or only a project's `visual.ignore` list? | Learned, reported in the log, plus the list |
| 44 | Agents | Q6: nothing neural now; one optional Workbench-only "similar failures" provider later (`onnxruntime-web`, 23 MB model)? | Yes |
| 45 | Agents | Q7: MCP replies plain text by default, structured on request? | Yes |
| 46 | Reporting | Q8: ReportPortal: one APNG flipbook per failed test; check it animates inline and whether links to earlier attachments work on your instance | Try on your instance |
| 47 | Agents | Q9: baseline = the last 10 passing runs of the same test (any branch, any machine)? | Yes |

## 2. Short talks

| # | Section | Item |
| --- | --- | --- |
| 11 | Project | Judgment calls 25 to 70 (`docs/review/judgment-calls-clean-sheet.md`), and the 2026-12-05 calls not yet reviewed (`judgment-calls-2026-12-05.md`). Can be taken in batches. |
| 12 | Grammar | Zero matches: `every`, `all`, `any` and `none` with nothing found, `any` with a plural, the "if any" comma, and where the list pill's brackets sit (parked; Dan's rule: words map to fixed logic). |
| 13 | Data | G31 tables: rows answering to their first cell; lookalike rows whose text changes completely. |
| 14 | Grammar | G72: name sources versus comparison words, per element type (label, own text, placeholder, value, in order) and what is, starts with, ends with, contains and matches mean; "contains" for a Section. |
| 15 | Reporting | Live reporting beyond the ReportPortal block (other portals, a live view in the dashboard). |
| 16 | Reporting | The video or light video recording idea (paused by Dan, 11:56). |
| 17 | Workbench | Still to talk over: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness. |
| 18 | Grammar | Element types as flows that receive the whole description (draft, Dan still thinking). |
| 19 | Grammar | One predicate language under selection filters and checks (to investigate). |

## 3. Big: design sessions

| # | Section | Item |
| --- | --- | --- |
| 20 | Data | G23: expressions beyond plain JSONata, get-and-save chaining, calls 39, 47, 56 and 57 (where the paused review resumes). |
| 21 | Composite | G37 then G38: the complete offline copy built from outside (every frame and shadow root, state kept, scripts removed), human levels on live and copy, then explaining failures from it. The prototype is 19 of 19; the build's design is with Dan. |
| 22 | Desktop | G22: overlays on desktop apps through a transparent window (not locked). |
| 23 | Data | G24: WSDL SOAP calls; GraphQL, gRPC and queue adapters (not locked). |
| 24 | Composite | G73: Firefox closed shadow roots through WebDriver BiDi (WebKit not possible for now). |

## 4. Not a decision: checks and runs under way

| # | Section | Item | Who |
| --- | --- | --- | --- |
| 48 | Remote | Attended: remote machines on real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner (G80, G81). | Dan, then Grok |
| 28 | Composite | Grok's round 4 Casita retest of the six round-3 fixes, at 100%, 125% and 150% (`docs/review/grok-prompt-casita-retest-3-2026-12-06.md`). Round 3 is done; its six findings are fixed on main (below). | Grok, when Casita is back |
| 29 | Composite | Real OS display scaling at 125% and 150% (G5, G29): needs your permission to sign out on Casita. | Dan, then Grok |
| 30 | Desktop | Tech debt (13:06): Mac and Linux desktop control, above all security and permissions. Attended: C6 per-node pixel check and C7 desktop events (G32); the Mac backend's first real run; Mac and Linux full regression (G21, G35). | Grok or a Mac |
| 31 | Project | Tech debt: split `src/steps/run.ts` and `grammar.ts` by verb family; 129 features short of a test on every surface (G36). | Claude |

## Closed

- 25 and 26 (2026-12-06 evening, the remote build): the layer cut is the desktop backend, the graft's launch side and Playwright's server; the run map existed for one computer and is now reachable over the machine connection; one path selector now (`docs/research/remote-machines.md`). Remote machines built (`docs/review/build-2026-12-06-remote-machines.md`).
- 4 to 9 (2026-12-06 12:29 to 13:06, locked 13:06; `docs/design.md`, "batch 2"): experiments later; no installed helpers, Mac and Linux desktop control as tech debt; "failure diagnosis"; the "system" and "environment" proxy entries; health checks; the ledger; crash-safe publishing; retention and the admin page; launch names; trace already in the master block; dashboard publishing opt-in with coloured strips.
- 2 (2026-12-06 12:24): finding an element again scores every candidate with the signature clues and takes one only when it clearly beats the runner-up; a single exact match still wins outright; no clear winner stops and says so. Locked, to build.
- 3 (12:24): the browser snapshot reads DevTools' DOMSnapshot on ordinary pages and PlayBlocks' viewport walker on huge ones. Locked, to build.
- 1 (2026-12-06 12:21): item 8, the front method "j2", locked and built, with the earlier tiers as a fallback when its check fails.

## Locked, to build (not open, listed so nothing is lost)

Fixed 2026-12-06 afternoon from Grok's round 3 Casita retest, with tests on Linux (round 4 checks them on Casita): the CLI's failure line keeps its `Fix:` line; a failing desktop step no longer waits 5 s for web content when the DevTools port answers with no page or not within about a second; a fresh window that was replaced at once is read again from the program's main window (the run log says so); a page whose finds are held says so once in the run log, apart from the over-budget line; the desktop snapshot records its scale (`frame.scale`, `frame.screen`, `meta.dpi`, `meta.dpiAware`); the window's picture is the window's own (PrintWindow with full content, in a per-monitor DPI aware context, scaled to the boxes' pixels), and the viewer marks boxes past the screen's edge as off screen.

Built 2026-12-06 afternoon (`docs/review/build-2026-12-06-afternoon.md`): re-finding by score (item 2), the DOMSnapshot base (item 3), the Pega-style torture page; health checks, the ledger with its admin page, crash-safe publishing, retention, launch names, the two proxy entries, the "failure diagnosis" name, opt-in Pages publishing with the coloured strips (batch 2); layered logs, pictures stored once with change scores, signals, the failure scan, the tools, the unified search and the analysis (design part 6 and "Unified search for agents"; items 32 to 45 and 47 decided by judgment calls 90 to 112, Dan to review). Area 3 (layered logs, pointers, screenshots, signals, the failure scan, the MCP log tools) was paused by Dan at 13:09 for a new research pass and unpaused at 13:20 when it came back (`docs/research/ai-efficient-logs-deep-research.md`); the ReportPortal block's repeated-picture detail waited with it. The ReportPortal block is built too (judgment calls 117 to 125: an optional peer dependency, pictures `failure` | `failureOnly` | `every` | `none`, each distinct picture once per launch). Remote machines (design part 7) moved at the coordinator's request to a second builder working in its own clone; not built in this pass.

Health checks, the ledger with its admin page, crash-safe publishing, launch names, the two proxy entries, opt-in dashboard publishing (batch 2). A Pega-style torture page (Dan, 12:24): deeply nested, role-less, re-rendering enterprise UI (Pega and its like), built from public knowledge of such UIs, for re-finding, scoring and the composite, plus improper UIs in general: duplicate `id`s, lookalikes across iframes, lookalike and differently nested groups (12:27). The ReportPortal block, agent logs and signals (design part 6), the profile builder learning structure and attribute reliability.
