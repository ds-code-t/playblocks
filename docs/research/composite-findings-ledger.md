# Composite and capture research: findings ledger

One running list of what we found, what Grok found, and how each item stands. Started 2026-12-05 (Dan: "keep track of your own findings and evaluate Grok's findings as they reach you"). Research only: nothing here is locked or built.

Status words:
- **ours, run**: we ran it ourselves (script named).
- **Grok, rerun**: Grok reported it and we reran it ourselves.
- **Grok, checked**: Grok reported it with a source; the source was checked (by Grok Bot), not rerun by us.
- **Grok only**: a lead, not a fact.
- **wrong**: shown false.

## Our findings

| # | Finding | Status |
| --- | --- | --- |
| M1 | A DevTools-only capture (DOMSnapshot, `DOM.getNodeForLocation`, screenshots) gives the same role, name and level as today's capture for every element on the test page (838, 8,038 and 32,038 elements), and is a little faster. | ours, run (`scripts/nonintrusive-probe.ts`) |
| M2 | Today's capture runs in the page's main world. About 6,000 page-visible calls on 200 rows, and two `Symbol` globals on `window`. The DevTools-only path left nothing the page could see. | ours, run |
| M3 | A cross-origin frame needs its own DevTools session. | ours, run; Grok, rerun |
| M4 | Offline replay from a HAR (scripts on) reloads the page in about 0.1 to 0.2 s in Chrome, Firefox and WebKit, but only as it first loaded. Clicks and typing are lost; dates and random values change. | ours, run (`scripts/replay-probe.ts`) |
| M5 | A static copy (serialized DOM, assets from the HAR, scripts off) keeps the state the test reached, in all three browsers. It loses typed values; closed shadow roots and canvas pixels need extra steps. | ours, run |
| M6 | An unfolded copy (scroll boxes opened, hidden panels shown, fixed header made static) gives one tall picture of everything, in all three browsers. | ours, run |
| M7 | Chrome's full-page screenshot fires `resize` on the live page (raw `captureBeyondViewport`: 2 `resize` and 2 ResizeObserver). Firefox and WebKit fire nothing. | ours, run; Grok, rerun (same numbers) |
| M8 | Neither path reads text drawn on a canvas; a screenshot plus OCR gives approximate words. | ours, run |
| M9 | The probe's "open popover reads hidden" was not a reader bug. The probe's `page.check` click light-dismissed the popover, as a real click would; `fill` and `selectOption` did not. | ours, run (`.tmp` check, 2026-12-05 13:10); answers Grok open question 6 |

## Grok round 1: five tracks (PR #1, `docs/research/non-intrusive-capture-grok-2026-12.md`, based on commit 640dd68)

Overall: a careful report. Grok Bot checked sources and ran its own experiments, and it marks Grok-only claims honestly. It predates our replay and copy work (M4 to M6), so Track 6 is still to come.

| # | Grok finding | Our verdict |
| --- | --- | --- |
| G1 | The classic `Runtime.enable` detection stopped working after V8 changes in May 2025 (Chrome 137). Newer variants exist, and other Playwright marks remain: `__playwright__binding__`, the utility world name, and a `__playwright_mark_target__` event on every action. | Grok, checked. Accept. Our doc's "since 2024" wording is out of date; corrected. |
| G2 | Playwright tracing with snapshots puts a main-world global in the page, so it is not "from outside". | Grok, checked (Playwright source). Accept; our table was wrong. Corrected. |
| G3 | Playwright's `mask` adds an `<x-pw-glass>` element, so the page sees DOM changes. | Grok, rerun: 6 mutations seen during one masked screenshot. Masking must be pixel blanking on our side. |
| G4 | With a modal dialog open, a hit test outside it returns `::backdrop`, which DOMSnapshot does not contain, so a cover map built from the snapshot misses the backdrop. `DOM.getTopLayerElements` lists it. | Grok, rerun. Accept: an outside capture must read the top layer each time. |
| G5 | Opening a modal dialog closes an open auto popover. | Grok, rerun in its own script; consistent with M9 (light dismiss). |
| G6 | Children of `content-visibility: auto/hidden` have no layout box in DOMSnapshot but are in the DOM. | Grok, rerun in Grok's script. Accept; a real gap for M1, because our probe page had no `content-visibility`. Today's capture uses `checkVisibility`, so the two paths would disagree there. Needs a rule and a test. |
| G7 | DOMSnapshot bounds are page coordinates, also for fixed and top-layer boxes. | Grok, rerun. Matches what the probe does. |
| G8 | 140,005 elements: 2.3 to 2.5 s and about 25 MB per snapshot; the page's `longtask` observer saw nothing. | Grok, run (one headless run). Accept as one data point; a 2 s stall could still show up through animation-frame gaps. Keeps the case for a viewport walker on huge pages. |
| G9 | `DOMSnapshot`, `getTopLayerElements`, `Page.captureSnapshot` and `PerformanceTimeline` are experimental. | Grok, checked. Accept: a test on each new Chrome stable should guard them. |
| G10 | Through Playwright's public API, Firefox and WebKit offer no DevTools-style access: `newCDPSession` is Chromium only. `outside` is not possible there; `isolated` is the floor. | Grok, checked (1.65.2 types). Accept. Our static copy (M5, M6) is a way to get the unfolded and measured view on those browsers anyway, since the measuring happens in our copy. |
| G11 | `accessibility.snapshot()` is gone from Playwright; `page.ariaSnapshot()` exists. | Grok, checked. Accept. |
| G12 | Patched Playwright forks (rebrowser-patches, Patchright) lag our pin and break console capture. Document them; don't bundle. | Grok, checked. Agree. |
| G13 | No surveyed tool has one inherited "how far into the page" setting. Per-feature switches (Puppeteer stealth `enabledEvasions`) and inheriting profiles (Katalon) are the nearest models. | Grok, checked in part. Fits our cascade. |
| G14 | Proposed defaults: `pageAccess` outside / isolated / page / any; change log by snapshot comparison; masks as pixels; viewport shots by default; no in-page observer at `outside`. | Our view: sound. One change: Grok puts agents at `page`; Dan agreed (14:21) agents may go as far as they need, at a declared tier that is recorded (AGENTS.md principle 19). |
| G15 | Claims it marked wrong in its own Grok sessions: "can appear as a long task", `__pwInitScripts`, Cypress's override order, OpenAI "watch mode". | Noted; not used. |

## Changes made to our own research doc after round 1

- `Runtime.enable`: the classic check is dead on Chrome 137 and later; other Playwright marks remain (G1).
- Failure recording: Playwright tracing with snapshots is not from outside (G2).
- Masked screenshots: Playwright's `mask` is not an alternative (G3).
- The popover note is resolved (M9).

## Still open

- Grok round 2 (Track 6, copying the page out) has not arrived.
- Dan's calls: `outside` as the default for plain runs; moving masks to our side; capture from a static copy; agents at `any` (agreed: principle 19, locked 14:21; the exact level names are still open).
- To test next, on our side:
  - `content-visibility` in both capture paths (G6);
  - the backdrop cover (G4) in the DevTools path;
  - typed values and closed shadow roots in the static copy (M5).
- PR #1 is ready to merge as a research doc; it is left for Dan.
