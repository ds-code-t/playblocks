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
| M7 | Chrome's full-page screenshot fires `resize` on the live page. `fullPage`: 1 `resize` and 1 visual-viewport `resize` every run; raw `captureBeyondViewport`: usually 1 `resize` and 0 ResizeObserver, 2 and 2 only in some first runs (corrected after G17 and G28). Firefox and WebKit fire nothing (M18). | ours, run; Grok, rerun |
| M8 | Neither path reads text drawn on a canvas; a screenshot plus OCR gives approximate words. | ours, run |
| M10 | Virtual time paused (`Emulation.setVirtualTimePolicy`) stops page timers but not CSS animations: two shots 300 ms apart differed. `Animation.setPlaybackRate` 0 froze CSS animations (shots identical, no DOM change), though the page sees its animation clock stop. With both on, `Page.captureScreenshot` failed. | ours, run (2026-12-05 14:40) |
| M11 | (Copy and throwaway pages only: M58) Freeze in sequence works on Chromium: animations to rate 0, then virtual time paused; snapshot, accessibility tree and one screenshot ran; no timer ticks; pictures identical. A second screenshot while frozen hangs (M50). | ours, run (`scripts/composite-experiments.mjs`, E1) |
| M12 | A 374-point hit-test grid costs about 0.6 ms per call; normal and pointer-events-ignoring answers differ only on click-through layers; a modal shows as 368 of 374 backdrop hits. | ours, run (E2) |
| M13 | Recorded REST data (Network domain) shows a virtual list's true length (200) against 8 drawn rows, with no page call. | ours, run (E3) |
| M14 | A patched static copy differs from the live viewport by 0.31% of pixels, a raw copy by 2.95%. | ours, run (E4) |
| M15 | `Page.printToPDF` gives every rendered word with a box (closed shadows, typed values, below-the-fold text; not canvas) in 38 ms, but the page sees `beforeprint`, `afterprint` and a print media change. | ours, run (E5) |
| M16 | OCR on a 2x canvas clip read the drawn words exactly in 125 ms. | ours, run (E6) |
| M17 | Scored identity matching found 4 of 4 changed targets; first exact hit found 1 of 4. | ours, run (E7) |
| M18 | Firefox and WebKit: a live `fullPage` shot fires no resize events; `content({ includeShadow })` leaves out closed roots. Copies must be checked with scripts stripped. | ours, run (E8); confirms G22's Build result for events |
| M19 | White-on-white and transparent text are found from one snapshot (text colour against the parent's blended background). | ours, run (E9a) |
| M20 | An evidence matrix (six sources against ten tokens) tells apart visible, off screen, invisible colour, assistive-technology hidden, closed shadow, typed value, canvas-only and virtual-not-drawn. | ours, run (E9b); theory in `own-experiments-2026-12-05.md` |
| M21 | Unfolding a virtual list in a copy gives a tall blank (6 rows, 4,800 px) in Chrome, Firefox and WebKit. | ours, run (`scripts/viewport-experiments.mjs`); closes G22's virtual-list item: confirmed |
| M22 | A lazy image never scrolled into view is missing from the HAR in all three browsers (Build said Chromium had it). | ours, run; closes G22's lazy-image item: confirmed, and wider |
| M23 | Service workers under HAR replay differ by browser, and blocking them broke the page's own code that waited for the worker. | ours, run; closes G22's service-worker item: confirmed |
| M24 | One copy at six viewport shapes (0.1 to 0.35 s each): giant widths show text the page cut off with an ellipsis, and content shown only at extreme sizes; phone widths show the collapsed menu. A giant viewport does not open scroll boxes or hidden panels. | ours, run (V1) |
| M25 | Pinch zoom (`Emulation.setPageScaleFactor`) made Playwright's own click miss and fired a visual-viewport `resize`. CSS zoom kept clicks working but is a page change. A device scale factor of 2 gave 2x pictures with no effect on clicks or the page. | ours, run (V2) |
| M26 | From outside, the DOM domain gives each same-origin frame, cross-origin frame (own session) and closed shadow root (21 ms for all); each renders alone at full size in 70 to 90 ms, scroll boxes unfolded. | ours, run (V3) |
| M27 | From outside: `getEventListeners`, `isClickable` and the cursor style find a `<span>` acting as a link; `isClickable` reflects listeners, so a native button with no listener reads "no". | ours, run (`scripts/probe-experiments.mjs`, P1a) |
| M28 | Click-everything in fresh replayed copies (scripts from the HAR, REST stubbed): 0.4 s per element, with an effect map: state change, a hidden API call, revealed content, address change, or nothing. | ours, run (P1b) |
| M29 | In context against alone: a covered button is not on top in context but is on top alone, so "exists, works, covered" is measurable. | ours, run (P1c) |
| M30 | Phone and tablet modes show hover-only menus as lists and touch-only controls; phone user agents show sniffed content (replayed copy only). | ours, run (P2) |
| M31 | Reduced motion stopped the animation and showed mode-only content; forced colours turned a faint grey button black; more contrast showed mode-only content. | ours, run (P3) |
| M32 | Stripping CSS, or a reveal sheet, lists everything the styles hide (six texts here, the same six both ways). | ours, run (P4) |
| M33 | With scripts off, a client-drawn React toolbar does not exist; in a replayed copy React's internal fields give component names and handler names. | ours, run (P5) |
| M34 | Effect-map cost: 363 ms per element with a fresh context, 236 ms reloading one context, 142 ms on four parallel contexts. | ours, run (`scripts/probe-experiments-2.mjs`, R1) |
| M35 | Breadth-first states to depth 2: 17 states in 154 clicks (28 s); features behind tabs and dialogs appear only at depth 2. Dispatched clicks ignore a modal dialog, so probes need both "alone" and "in context" modes. | ours, run (R2) |
| M36 | `CSS.forcePseudoState(hover)` on every element (2 ms each) found the hover menu and tooltip without knowing where to hover; real hovers found the same at 66 ms each. | ours, run (R3) |
| M37 | Vue 3: development builds give component name, state and handlers; production builds keep handlers (`Symbol(_vei)`) but lose the component instance on elements. | ours, run (R4) |
| M38 | Breaking one REST call at a time gives a call-to-content dependency map. | ours, run (R5) |
| M39 | Time zone and language lenses find text that is unstable (dates, prices); masking it is required before state hashing or identity, or every reload looks like a new state. | ours, run (R6) |
| M40 | OCR of faint 10 px text: 53% of words right plain, 65% with forced colours, 100% at a 3x device scale (with or without forced colours), at similar cost. Qualified by M56: scale is not always the lever; the OCR mode and borders matter, and 3x made one bordered button unreadable. | ours, run (`scripts/lens-experiments.mjs`, Q1) |
| M41 | Breakpoints by a coarse sweep plus bisection on a layout signature: all four found exactly in 40 renders (168 ms), against 1,280. | ours, run (Q2) |
| M42 | Overlays: a uniform 64 or 32 px grid missed a 22 px badge; 16 px found all at 3,072 calls; a blind adaptive quadtree found none (5 calls); five points per control found all three in 480 calls and named the 10 controls they cover. | ours, run (Q3) |
| M43 | On the 60-query corpus with harder changes (reorder, twins, moves, banners, rename and reorder), the built C9 matcher made no wrong picks except where a twin kept the renamed element's old name (ill-posed); it refused 57 times rather than guess. The old first-hit way picked wrong 54 times. | ours, run (`scripts/identity-stress.ts`); confirms C9 as built |
| M44 | A complete offline copy built from outside in 52 ms holds every frame (a cross-origin one included), every closed shadow root (one inside the cross-origin frame included), typed values, scroll positions and the canvas as a picture; it differs from the live viewport by 0.24% of pixels. Human levels (visible, covered, reachable by scrolling, hidden): 19 of 19 right from outside on the live page, and 19 of 19 on the copy. Locked by Dan (design, gap G37). | ours, run (`scripts/full-copy.mjs`) |
| M45 | A walk that cuts any node with more than 500 children reads the rest of a page in 10 to 23 ms at 1k to 50k rows (a small page around the table; on the bigger page of round 9 the walk took 450 ms), against 0.3 to 6.8 s for a full DevTools read (`getDocument` plus DOMSnapshot with rects). The cut container copies as plain markup in 65 ms at 50k rows (`DOM.getOuterHTML`). A node-count and height fingerprint stays put when idle, moves when text wraps, and misses a same-line text change inside the cut table. | ours, run (`scripts/scale-experiments.mjs`); refines G33 |
| M46 | DOM change events: 0 before `DOM.getDocument`, 4 after. | ours, run; confirms G34 |
| M47 | Full outside read for the complete copy: `getDocument` 38 / 340 / 675 / 1,825 ms and DOMSnapshot with rects 67 / 775 / 1,991 / 5,007 ms at 1k / 10k / 20k / 50k rows. | ours, run; with G39 |
| M48 | The budgeted complete copy end to end at 50,000 rows: 832 ms with typed values from an isolated world, 2,078 ms with values from the accessibility tree (its first read costs about 1 s on a big page), against 7,517 ms for the full copy. That is 3.6 to 9 times cheaper, not the 100 times estimated from parts in round 8. All content checks passed, the copy's levels were 19 of 19, and the self-check was 0.24%. | ours, run (`scripts/full-copy.mjs`, `BUDGET=1`) |
| M49 | Playwright's default `page.screenshot()` made 2 page-visible mutations (it hides the caret with an injected style); `caret: 'initial'` and DevTools' `Page.captureScreenshot` made none. The default after-step evidence screenshot now uses `caret: 'initial'` (`src/steps/run.ts`, principle 19). | ours, run; confirms G52 |
| M50 | With animations at rate 0 and virtual time paused, the first screenshot took 25 to 45 ms and the second hung (4 s), in either order. The freeze allows one screenshot; release virtual time before another. | ours, run; confirms G53, qualifies M11 |
| M51 | Firefox (Playwright's binary, started with `--remote-debugging-port`), raw BiDi `locateNodes` with `maxDomDepth: 20` and `includeShadowTree: "all"`: a closed shadow root's text in 33 ms; with either flag alone, none; `"open"` returns open roots only; the page saw 0 mutations. | ours, run (`scripts/round3-reruns.mjs`, B1); confirms G56 |
| M52 | `DOM.getTopLayerElements`: an error before the DOM agent is enabled, 0 after `DOM.enable` alone with a modal open, 2 after a shallow or deep `getDocument`. | ours, run (B2); confirms G57 |
| M53 | `CSS.forcePseudoState(hover)`: 0 page mutations, but the page's `getComputedStyle` reads the forced display and `matches(':hover')` is true. | ours, run (B3); confirms G58 |
| M54 | WebKit through Playwright: a screenshot makes 6 page mutations by default and 2 with `caret: 'initial'`, with a clip, or with animations allowed. | ours, run (B4); confirms G59 |
| M55 | `isClickable`: true for a button with a click listener, a text input, a check box, a summary and a link; false for a plain button with no listener. | ours, run (B5); refines G60 and M27 |
| M56 | Tesseract on a bordered 11 px button: exact only with PSM 11 at 1x, nothing at 3x in any mode; faint 10 px plain text: exact in PSM 6, 7 and 11 at 1x and 3x. | ours, run (B6); qualifies M40, confirms G61 |
| M57 | Raw BiDi beside Playwright's own Firefox connection (Firefox launched by Playwright with `--remote-debugging-port`): `locateNodes` found the closed shadow text in Playwright's page in 6 of 6 runs. When BiDi read the page before Playwright had run any script in it, Playwright's `evaluate` on that page broke ("utilityScript is undefined") in 3 of 3 runs, also after `session.end`; when Playwright had run one script first, everything kept working in 3 of 3. New pages were unaffected. | ours, run (`scripts/bidi-beside-playwright.mjs`) |
| M58 | After `Emulation.setVirtualTimePolicy` has paused a page and released it (`advance`, with or without a budget first), the page's clock runs far ahead of real time: in 1 s of real time `Date.now()` moved 13.7 to 16.3 million ms and a 50 ms timer fired 273,117 to 326,024 times (20 expected). There is no policy that returns to real time. **Virtual time must never be used on a live page under test**; it is for copies and throwaway pages only (`any` tier). | ours, run (`scripts/freeze-experiments.mjs`, F1); answers Grok's open question 2 |
| M59 | A second screenshot while frozen (animations at rate 0, virtual time paused) hung, also with a 1 ms budget advance between the shots. With `pauseIfNetworkFetchesPending` three shots returned, but timers ran (31,625 ticks): it is not a freeze. | ours, run (F2); answers Grok's open question 1 |
| M60 | Visibility torture test (`scripts/fixtures/visibility/index.html`, 52 elements, plain HTML plus React 18, Vue 3 and Angular 19): today's composite got 30 of 52 right. Wrong: a visible child of a `visibility: hidden` parent was hidden; opacity 0.01, screen-reader-only clip, clip-path, a zero-size clipping parent and a box off the page's left edge counted as reachable; hover menus, unselected tabs, height-zero collapses and framework panels with no `aria-controls` were hidden instead of reachable. | ours, run (K0) |
| M61 | After the fix (capture writes facts: own visibility with a "shows again" mark, own opacity, clipped-to-nothing, the `:hover` rule's host, zero-size clipping boxes; the snapshot works out the chain): 52 of 52 right, and every reveal done on a fresh page made its element visible (16 of 16; two need a second round, as steps do). Corpus metrics unchanged (59/2/2, re-finds 295/0/0). | ours, run (K0, K4) |
| M62 | A plain painted cover (a white div on top) is not dismissible, but calling covered elements hidden broke two end-to-end tests and gave "nothing matches" instead of the better "still not visible, close it with its own button". Covered stays reachable with the cover named until a covered level exists. | ours, run; judgment call 4 |
| M63 | The torture test grown to 62 elements (parent scale 0, text-indent, hidden until found, a collapsed table row, a closed shadow panel, an off-canvas menu, z-index behind a parent, sideways scroll boxes, two closed details deep): 61 of 62 at first (the off-canvas menu was "off the page"), then 62 of 62 in Chromium and in Firefox and WebKit, where closed roots are not read (expected absent). Every reveal made its element visible (20 of 20 in Chromium). | ours, run (stress pass) |
| M64 | An outline line ends with `fp:<12 hex>` (role, name, structure, test id). The same page snapped twice keeps the fingerprint; a renamed control drops it. `ax-cdp` is derived from `dom`. A picture beside a snapshot is `img:<hash>` on the timeline. A background change is one `~ colour` line on the diff. | built (Phase 68, 2026-12-14); Chrome e2e in `src/agent/phase68.e2e.ts` |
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

## Grok round 1, Track 6: copying the page out (PR #1, second commit)

| # | Grok finding | Our verdict |
| --- | --- | --- |
| G16 | Scripts off does not stop CSS animations; a copy needs a freeze sheet. | Grok, rerun; matches M10. Our "time stops in the copy" was wrong for CSS. Corrected. |
| G17 | Chrome's live full-page event counts vary: `fullPage` is 1 `resize` and 1 visual-viewport `resize`; `captureBeyondViewport` is usually 1, 1, 0, sometimes 2, 2, 2. | Grok, rerun. Accept: M7's numbers are one run, not a constant. The finding (the page sees it) stands. |
| G18 | A multi-channel copy: DOMSnapshot or `content({ includeShadow })`, values written in, constructed stylesheet text, canvas clips, freeze sheet, then a viewport self-check. | Grok, partly rerun. Accept as the recipe for the static copy. |
| G19 | `page.content()` runs in Playwright's utility world (main-world hooks saw nothing). | Grok, checked in source. Accept: it is `iso`, not `page`. |
| G20 | MHTML writes `shadowmode`, not `shadowrootmode`, and drops values and canvas. | Grok, rerun. Accept. |
| G21 | Mozilla bug 293834 was the wrong citation (fixed long ago). | Grok, checked. Accept; citation removed. |
| G22 | Virtual lists unfold into blank space; `<details>` needs `open` written in for Firefox and WebKit; lazy images may be missing from the HAR; service workers make HAR replay unstable. | Build only at first. Now rerun by us: virtual lists, lazy images and service workers confirmed (M21 to M23); `<details>` not yet rerun. Firefox and WebKit full-page events confirmed in M18. |

## Grok round 2: wild experiments (PR #2, `docs/research/wild-experiments-grok-2026-12.md`)

| # | Grok finding | Our verdict |
| --- | --- | --- |
| G23 | Sources disagree, and the disagreement is data: `aria-hidden` and `inert` text is in layout and pixels but not the accessibility tree; `visibility: hidden` text is in layout only; canvas ink is in pixels only. | Grok, rerun. Accept. It fits the composite's provenance. |
| G24 | With a modal open, the full accessibility tree collapses to the dialog (`activeModalDialog`). | Grok, rerun. Accept: a cheap modal signal, not a page source. |
| G25 | `getNodeForLocation` takes whole numbers only; fractions fail. | Grok, rerun. Accept: round before calling. |
| G26 | Virtual time pause is a cheap freeze, and captures still work while paused. | Grok, rerun. Accept for timers. **Our rerun: it does not freeze CSS animations** (M10). |
| G27 | Closed shadow roots: locators find nothing; snapshot, accessibility tree and `pierce` walks see them. | Grok, rerun. Confirms M1. |
| G28 | M7's "2 and 2" is a first-run number; usually 1 `resize` and 0 ResizeObserver. | Grok, rerun. Accept (same as G17). |
| G29 | `backendNodeId` stays the same while a modal opens and closes. | Grok, rerun within one page. Accept within a page only. |
| G30 | LayerTree, the screencast, `Animation.setPaused`, begin-frame control and WebAudio failed or were weak. | Build only; begin-frame is missing in full Chrome (Grok, rerun). Recombined in `composite-building-blocks.md`. |
| G31 | Desktop and platform ideas (AT-SPI bulk, screen readers, window capture, Java Access Bridge, Wayland capture) are untested. | Source checks only. In the master list. |
| G32 | Hacks (render hooks, memory reads, provider injection) are top tier only. | Agree; listed at `any`, not recommended. |

All blocks from both rounds are in one master list: `docs/research/composite-building-blocks.md`. Everything is summarized in `docs/research/composite-compendium.md`.

## Grok round 3, session 3: the lazy engineer (PR #3, `grok-round3-lazy-engineer.md`)

Grok Bot reran its five cheapest results on Chrome 156: 4 held and 1 held only at larger sizes. Rows with output but no code are marked UNVERIFIED in its file, and stay leads here. Our verdicts below; our own reruns are round 8 in `own-experiments-2026-12-05.md`.

| # | Grok finding | Our verdict |
| --- | --- | --- |
| G33 | Cut any node with too many children (500) and keep the top of a 20k-row page in about 20 to 50 ms; a fingerprint (node count, content height) stays put when idle and moves on a text edit. | Grok, rerun; **ours, rerun (M45)**: the cut walk takes 10 to 23 ms at 1k to 50k rows. Refined: the fingerprint did **not** move on a same-line text change inside the cut table (same node count, same height). It needs DOM events or a screenshot hash beside it. |
| G34 | DOM change events stay silent until `DOM.getDocument` has been called. | Grok only at first; **ours, rerun (M46)**: 0 events before, 4 after. |
| G35 | The first partial accessibility call on a 10k-row page is slow (200 to 300 ms), then 1 to 13 ms; at 50k it stays about 140 ms (Build only). | Grok, rerun at 10k. Accept: C8's per-candidate naming should warm up once and stay capped on huge pages. |
| G36 | `display:none` on a huge table you are not photographing makes later screenshots 3 to 5 times faster (50k and 100k rows; not at 10k). | Grok, rerun. It is a page change on a live page, so it belongs on the copy, where it is free. |
| G37 | A full accessibility tree at 50k rows: 15.5 s and 550,000 nodes; a second one killed Chrome on a 4 GB machine. `printToPDF` fails at 20k rows there. | Build only. Consistent with M15 and `composite-deep-research.md` (the full tree is the wrong bulk source). |
| G38 | `printToPDF` at 1k rows works; the page sees print events per call. | Grok, rerun. Confirms M15. |
| G39 | DOMSnapshot costs: bare about linear (4.8 s at 800k nodes); with rects about twice that, and it ran out of memory at 100k rows on 4 GB; paint order adds almost nothing. `computedStyles` must be passed (an empty list is fine). | Rects and `computedStyles` parts rerun (ours: 5.0 s with rects at 50k rows, M47). Accept. Resolves G8: its 2.3 to 2.5 s were with rects. |
| G40 | Adaptive hit sampling was not cheaper and found no more. | Build only; agrees with M42. |
| G41 | A frozen-animation screenshot hash stays put when idle and misses an off-screen edit. | Grok, rerun. Confirms M11. |
| G42 | The cheapest three sources (string table, a 10x10 hit grid, one hash) cannot tell ghost text, canvas words, a closed-shadow button and off-screen text apart. | Build only. Refines M20: the evidence matrix needs layout text, colours and per-element hit tests, not the cheapest three. |

## Grok round 3, sessions 1, 2 and 4 (PR #3: `grok-round3-probabilist.md`, `grok-round3-geometer.md`, `grok-round3-compositor.md`)

Grok Bot reran behaviours on full Chrome 156. Statistics and tables that came without code stay Grok-only.

| # | Grok finding | Our verdict |
| --- | --- | --- |
| G43 | (S1) Over 97 hand-labelled rows, hand rules beat naive Bayes and Dempster-Shafer (91 against 87 right; Brier 0.127 against 0.19); rules that condition on "modal open" and the hit bit do best (Brier 0.10); a bit-pattern lookup gets 94 of 97, but some patterns hold only one or two rows. | Grok only (no code, rows not rebuildable). Consistent with our evidence-vector lookup (theory point 4). A lead for a labelled corpus. |
| G44 | (S1) Asking sources in cost order and stopping at 90% confidence uses 3.1 sources instead of 6, losing 2 points; stopping at 70% loses 22. | Grok only. Supports cheapest-evidence-first with a high stop threshold. |
| G45 | (S1) Under a modal, named accessibility nodes fall from 89 to 6; the tree keeps white-on-white, off-screen and clipped text and drops `aria-hidden`, `inert` and canvas text; capture calls are silent except print-to-PDF. | Grok, rerun. Confirms G23, G24 and M15. |
| G46 | (S2) Two hit-test modes find click-through glass and inert buttons, but not a modal's backdrop (both modes return the backdrop). | Grok, rerun. Consistent with M12 and M42. |
| G47 | (S2) Predicting the hit node from snapshot boxes and paint order: Build said 90% (97% with three more rules); the rerun got 66% (97% with the extra rules). A virtual list's spacer drives the gap. | Grok rerun: the numbers did not hold, the shape did. A predictor needs special rules for spacers and backdrops; sample hits where it matters (M42). |
| G48 | (S2) Hit tests take whole CSS pixels in document space, also at device scale 2; a point above the visible document fails with "No node found". | Grok, rerun. Confirms G25 and G7. |
| G49 | (S2) With a popover open, 369 of 374 grid cells differ between the two hit modes. | Grok, rerun. Refines M12: an open popover looks like a backdrop to one mode. |
| G50 | (S2) Greedy and Hungarian matching agree on text scores and differ on position scores and a planted bait. | Grok only. Our corpus test (M43) used the built scored matcher; no change. |
| G51 | (S4) Viewport screenshots cost about 32, 80 and 138 ms at device scale 1, 2 and 3. | Grok, rerun. Prices the 3x lens (M40). |
| G52 | (S4) Playwright's default screenshot hides the caret by writing to the page (4 mutations); `caret: 'initial'` writes none. | Grok, rerun; **ours, rerun (M49)**: 2 mutations here, 0 with `caret: 'initial'`, 0 for DevTools' screenshot. Acted on: the default evidence screenshot now keeps the caret. |
| G53 | (S4) Animations at rate 0 plus virtual time paused: the first screenshot works and the second never returns, in either order. | Grok, rerun; **ours, rerun (M50)**: same. Qualifies M11: the freeze allows one screenshot. |
| G54 | (S4) A full-page shot leaves an off-screen `content-visibility: auto` box blank. | Grok, rerun. Consistent with G6. |
| G55 | (S4) Forced colours repaint CSS but not canvas pixels; the media `change` event arrives within 50 ms. | Grok, rerun. Refines M31. |

## Grok round 3, sessions 5 to 12 (PR #3, raw answers in `docs/research/grok-round3-raw/`, not checked by Grok Bot)

Grok Bot's usage ran out before checking these, so every item is Grok only unless we reran it (round 10, `scripts/round3-reruns.mjs`). Sessions 7, 8, 10 and 12 lack their second loop's code and output.

| # | Grok finding | Our verdict |
| --- | --- | --- |
| G56 | (S6; Grok Bot checked and held on Firefox 159: 2.2 ms, 0 mutations; open roots also need both flags) Firefox, raw WebDriver BiDi: `browsingContext.locateNodes` with `maxDomDepth` and `includeShadowTree: "all"` returns a closed shadow root's contents; either flag alone does not; the page sees nothing. Playwright's own Firefox binary speaks BiDi when started with `--remote-debugging-port`. | **ours, rerun (M51)**: held. The closed root's text came back in 33 ms with both flags, nothing with one flag, and 0 page mutations. This fills the Firefox hole in the complete copy (G37). |
| G57 | (S5, S8; Grok Bot checked and held) `DOM.getTopLayerElements` is empty until `DOM.getDocument` has pulled the tree. | **ours, rerun (M52)**: held, and sharper: an error before the DOM agent is enabled, 0 after `DOM.enable` alone (with a modal open), 2 after even a shallow `getDocument`. Resolves G36 / the Track 6 "empty on Chromium 159" contradiction: the document had not been pulled. |
| G58 | (S5; Grok Bot checked and held) `CSS.forcePseudoState` does not show in the page's MutationObserver, but the page's `getComputedStyle` sees the forced style. A `:hover` rule baked into a scripts-off copy paints when forced, with nothing seen. | **ours, rerun (M53)**: held; the page's `matches(':hover')` also returns true. Quiet to observers, visible to a page that reads styles: copy tier for capture, fine for agents. |
| G59 | (S6) WebKit: every Playwright screenshot path adds and removes a style element (`body {}`); no quiet path was found; `page.pdf` does not exist. | **ours, rerun (M54)**: held: 6 mutations by default, 2 with `caret: 'initial'`, with clip, or with animations allowed. On WebKit a screenshot is never invisible through Playwright. |
| G60 | (S9; Grok Bot checked and held) `DOMSnapshot.isClickable` was false for all buttons on F1 and true for the summary, checkbox and text input. | **ours, rerun (M55)**: refined: true for a button with a click listener and for native inputs, check boxes, summaries and links; false for a plain button with no listener. It reflects listeners on the element and native interactivity, not delegated listeners. Consistent with M27. |
| G61 | (S10) OCR: the page segmentation mode and a border inset matter more than scale; PSM 11 read a bordered "Pay now" at every scale, PSM 6 and 7 never. | **ours, rerun (M56)**: held, and it qualifies M40. A bordered button read exactly only with PSM 11 at 1x, and not at all at 3x; faint plain text read at every mode and scale here. No single setting wins; OCR should try more than one mode. |
| G62 | (S5; Grok Bot checked and held) Tagged PDF text equals plain PDF text; its structure tree is coarse (mostly `/NonStruct`); under a modal the accessibility tree collapses but the PDF still has the whole page. pdf.js parses it (shippable). | Grok only. Consistent with M15; a cheap "what is rendered behind the modal" lens on a copy. |
| G63 | (S5) A screenshot-category trace gives 18 frames in 300 ms, as quiet as one screenshot, but slower and larger; `--dump-dom` has no shadows or typed values; LayerTree command logs carry no text; `getLayersForNode` does not exist. | Grok only. Dead ends for capture; a trace is a frame source for diagnosis. |
| G64 | (S6; Grok Bot checked and held) A Playwright selector engine registered with `contentScript: true` runs in a separate realm on all three browsers: page patches do not run, reads match the main world, a 40x40 hit grid agrees 99.9%; it can return only nodes. | Grok only. The likely `iso` path on Firefox and WebKit (open question in G10). |
| G65 | (S6; Grok Bot checked and held for F1 on all three browsers) Firefox and WebKit static copies are about 3% off; putting the missing closed-shadow button back drops it to 0.02%; with a modal open the copy is about 90% off because the backdrop is not in the markup. | Grok only. Consistent with M14 and M44: the copy needs closed shadows (now possible on Firefox, G56) and the top layer drawn in. |
| G66 | (S7, Linux) AT-SPI: GTK `GetItems` returns fewer nodes than a walk (list boxes manage their descendants); a GTK modal grows the tree while a browser modal collapses it; Chrome joins AT-SPI only with accessibility enabled before launch and `--force-renderer-accessibility`; `xwd` of a covered window returns the cover or black. | Grok only (no desktop here). Leads for the Linux driver (G35). |
| G67 | (S8) The REST body had 200 orders, the DOM 8, the printed PDF 7; DOMSnapshot bounds follow CSS transforms, `offsetRects` don't; setting `.value` or redrawing a canvas changes pixels but no mutation; dHash of a control's box survives dimming and renames but can't tell twins apart; `backendNodeId` changes after reload. | Grok only. Consistent with M13, M45 and M43. |
| G68 | (S9; Grok Bot checked in part: forced hover 2.1 against 66.7 ms, in-page 1,000 clicks 5.5 ms, the search needs a blur; the click-channel table and keyboard rows not rerun) Click channels disagree: DOM `click()` runs handlers on covered, hidden and zero-size controls; a pointer click does not; keyboard activates covered and off-screen buttons; a blur before each probe is needed or focus effects move targets; forced hover is 3.4 ms against 66.7 ms per real hover; in-page `click()` of 1,000 buttons is 5 ms. | Grok only. Matches M35 and M36; the "alone" and "in context" probe modes need a third, keyboard. |
| G69 | (S10) A breakpoint signature built from offset boxes invents edges on animated elements; a key with transforms, `offsetTop` and `scrollHeight` found the real wrap; real sites (TodoMVC, Shoelace) changed no text at 390 px or in forced colours. | Grok only. Refines M41: freeze or exclude animations in the signature. |
| G70 | (S11; Grok Bot checked the write-up and package licences, but nothing was rerun) Frameworks: `displayName` survives minification, `function.name` does not; React 19 removed `findFiberByHostInstance`; Vue and Angular component data are development-only; Svelte production keeps only comments; Lit prop keys survive; MUI production fibres say `Styled(button)`. | Grok only. Consistent with M33 and M37: framework names are a development-build lens. |
| G71 | (S12) A 500 that still carries the JSON draws the list (only a console error); `[]` draws nothing; bad JSON never gets ready; Playwright's clock `install` freezes nothing, `pauseAt` freezes timers but not CSS; scripts off, a canvas is 0x0 and a closed shadow host is 0 high. | Grok only. Matches M38; supports drawing canvases and shadows into the copy from outside, not relying on scripts-off layout. |

## Changes made to our own research doc after round 1

- `Runtime.enable`: the classic check is dead on Chrome 137 and later; other Playwright marks remain (G1).
- Failure recording: Playwright tracing with snapshots is not from outside (G2).
- Masked screenshots: Playwright's `mask` is not an alternative (G3).
- The popover note is resolved (M9).

## Still open

- Grok round 3 (eight parallel experiment sessions in isolation, plus four add-on sessions) was sent; prompts in `grok-prompt-round3-2026-12-05.md` and `grok-prompt-round3b-2026-12-05.md`. All 12 sessions are in (PR #3): Grok Bot checked 1 to 6 and 9 (37 reruns, 33 held, none contradicting this ledger) and 11 (not rerun); 7, 8, 10 and 12 stay raw. Grok's summary (`grok-round3-summary.md`) says Dan ended the composite research round at 19:46 and handed the findings to Claude.

- Done: the freeze sequence, hit-test grid and REST counts (M11 to M13). Next: desktop rows on Dan's PC or Casita (window capture behind other windows, the UIA cache, AT-SPI `GetItems`).
- Dan's calls: `outside` as the default for plain runs; moving masks to our side; capture from a static copy; agents at `any` (agreed: principle 19, locked 14:21; the exact level names are still open).
- To test next, on our side:
  - `content-visibility` in both capture paths (G6);
  - the backdrop cover (G4) in the DevTools path;
  - typed values and closed shadow roots in the static copy (M5).
- Grok's pull requests #1 to #3 (research notes only) were merged with Dan's go on 2026-12-05 at 20:26; every Grok file cited here is on main.
