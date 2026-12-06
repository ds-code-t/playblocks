# Open items: one ordered list

Dan, voice, 2026-12-06 12:20: one master list of everything still open, easiest to close first, each tagged with its section, so the next item is always at hand. Claude keeps it current: an item closed in a talk or a build is struck from here in the same commit that records the decision. Sources: `docs/review/gaps.md` (G numbers), `docs/review/held-decisions-2026-12-05.md`, `docs/plan.md`, `docs/research/composite-deep-research.md`, the judgment-call files.

Sections: **Composite**, **Grammar** (step words), **Data** (values, expressions, tables), **Desktop**, **Network**, **Remote** (machines), **Reporting**, **Workbench**, **Agents**, **Project** (publishing, process).

## 1. Quick: one answer each

| # | Section | Item | Claude's suggestion |
| --- | --- | --- | --- |
| 4 | Composite | Wayland, Firefox BiDi, Mac CI permissions: now or later? | Later, each a spike |
| 5 | Composite | Native helpers (Swift on macOS, maybe C# on Windows), prebuilt and signed, or scripts only? | Spike on a Mac first |
| 6 | Composite | Name of the setting that explains a failure from the complete copy (G38). | `explain` |
| 7 | Network | G75: read the Windows and Mac proxy panels (WinHTTP, Internet Options, PAC, Mac network settings) for "system", or keep the standard variables only? | Build Windows first, behind "system" |
| 8 | Reporting | G19: Playwright's own trace stays as the config sets it (a test cannot change it). Confirm. | Confirm |
| 9 | Project | Publish the dashboard to GitHub Pages (needs your approval and Pages turned on). | Your call |
| 10 | Agents | Profiles, the upgrade check, the profile-making protocol, variants with their own actions, the verb override cascade with "do the usual", the "depending on" block: agreed in talk, "keep it open, I just want to review it". Lock? | Lock after a short review |
| 32 | Agents | Logs research Q1: decode JPEG for change scores with a small decoder of our own (8 by 8 block averages only), `jpeg-js`, or store PNG? | Our own small decoder |
| 33 | Agents | Q2: Playwright attachments for repeated pictures: attach only new ones, or every step as today (shared only inside PlayBlocks' files)? | Only new ones |
| 34 | Agents | Q3: default log depth for Workbench runs: `normal`, or `deep` kept only on failure? | `deep`, kept on failure |
| 35 | Agents | Q4: scan passed tests for signals at the end of each attempt, or only on a later scan (off by default)? | Later scan only |
| 36 | Agents | Q5: starting thresholds (a cell changed at 24 brightness or 36 colour, noise up to 2 cells, big change at 30%), tuned later on Casita? | Yes |
| 37 | Agents | Q6: first signals version reads PlayBlocks' log and the browser's watch stream; server logs later? | Yes |
| 38 | Agents | Q7: setting names `logDepth`, `keepDeep`, `signals`, `signalScan`, `visual` (`bigChange`, `keepExact`, `ignore`)? | Keep |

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
| 25 | Remote | Where exactly to cut the layers for the machine server (investigation, first item of the remote build). | Claude |
| 26 | Remote | Whether a run-wide map exists in the build today; whether one path selector is used everywhere. | Claude |
| 28 | Composite | Grok's round 3 Casita retest (`docs/review/grok-prompt-casita-retest-2-2026-12-06.md`). | Grok, when Casita is back |
| 29 | Composite | Real OS display scaling at 125% and 150% (G5, G29): needs your permission to sign out on Casita. | Dan, then Grok |
| 30 | Desktop | Attended: C6 per-node pixel check and C7 desktop events (G32); the Mac backend's first real run; Mac and Linux full regression (G21, G35). | Grok or a Mac |
| 31 | Project | Tech debt: split `src/steps/run.ts` and `grammar.ts` by verb family; 129 features short of a test on every surface (G36). | Claude |

## Closed

- 2 (2026-12-06 12:24): finding an element again scores every candidate with the signature clues and takes one only when it clearly beats the runner-up; a single exact match still wins outright; no clear winner stops and says so. Locked, to build.
- 3 (12:24): the browser snapshot reads DevTools' DOMSnapshot on ordinary pages and PlayBlocks' viewport walker on huge ones. Locked, to build.
- 1 (2026-12-06 12:21): item 8, the front method "j2", locked and built, with the earlier tiers as a fallback when its check fails.

## Locked, to build (not open, listed so nothing is lost)

A Pega-style torture page (Dan, 12:24): deeply nested, role-less, re-rendering enterprise UI (Pega and its like), built from public knowledge of such UIs, for re-finding, scoring and the composite, plus improper UIs in general: duplicate `id`s, lookalikes across iframes, lookalike and differently nested groups (12:27). Remote machines (design part 7), the ReportPortal block, agent logs and signals (design part 6), the profile builder learning structure and attribute reliability.
