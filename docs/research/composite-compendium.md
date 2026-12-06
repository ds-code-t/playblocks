# The composite compendium

Everything we have learned about the composite snapshot, in one place: the research, our own experiments, and Grok's rounds. It records:
- what was measured;
- what is interesting;
- what contradicts what;
- what works well together;
- a master list of every protocol and interface used to gather inputs.

Dan asked for it on 2026-12-05 (15:38) so nothing is lost between sessions.

Status: research only. Two locked items touch all of this: AGENTS.md principle 19 (tiers of intrusiveness, and Workbench-only capabilities never saved into tests), the complete offline copy with human levels on live and copy (`docs/design.md`, locked 2026-12-05 15:56, gap G37, to build), and explaining failures with that copy (locked about 16:00, gap G38, to build). Nothing else here is locked or built unless it says so.

When this compendium and a detailed document disagree, the detailed document is right about its own measurements, and this compendium needs fixing. Keep it up to date when new findings land.

## Contents

1. What the composite is
2. The master list: protocols and interfaces
3. The master list: approaches and methods
4. Key results, with numbers
5. What works well together
6. Contradictions and corrections
7. Dead ends
8. The theory
9. Open questions and next tests
10. Where everything lives

## 1. What the composite is

The composite is one map of what is on screen, for web pages and desktop apps, fused from many sources. It answers one query language (CSS, XPath, role and name, descriptions) at three levels:
- **visible**: what a person sees now;
- **reachable**: what a person can get to by scrolling, expanding or hovering;
- **under the hood**: everything else in the source.

It has four parts:
- **Sources**: structure, accessibility, geometry, pixels, text from pixels, native hints, network data. Each is pluggable and the same idea on every surface.
- **Provenance**: every field records which source gave it (`data-pb-from`), and disagreements become `suspect` reasons. This is built in part.
- **Laziness**: cheap sources first, deeper ones only as far as the question needs. Change counters reuse the last capture when nothing changed.
- **Tiers** (principle 19): how far each source reaches into the app, from outside only up to anything. Defaults are the least intrusive tier that works.

What exists today:
- **Browser:** an in-page walk in the page's own (main) world, with a five-point hit test, colours, closed roots handed over by DevTools, canvas notes, accessibility names for unnamed controls (C8), top-layer marks, and grafted embedded web content (C11).
- **Desktop:** UI Automation (Windows), AX (Mac), AT-SPI (Linux), plus window classes, MSAA names, OCR fallbacks and overrides.

What the research changes: much of the browser side can move out of the page entirely, and a **copy** of the page opens a second world where anything can be measured without risk.

## 2. The master list: protocols and interfaces

The most basic level: every protocol, API and interface we used or examined to gather inputs.

- **Tier:**
  - **out**: from outside; nothing runs in the page;
  - **iso**: our script in an isolated world;
  - **page**: our script in the page's own world;
  - **any**: changes the app;
  - **copy**: only on our own copy of the page.
- **Status:**
  - **built**: in PlayBlocks;
  - **ran**: measured by us;
  - **Grok**: measured by Grok and checked;
  - **source**: documented only;
  - **dead**: does not work.

Full detail per call, with catches, is in `composite-building-blocks.md`.

### 2.1 Chrome DevTools Protocol (Chrome, Edge, Electron, WebView2)

One WebSocket protocol; one session per page or frame.

| Domain and calls | Gives | Tier | Status |
| --- | --- | --- | --- |
| `DOMSnapshot.captureSnapshot` | The whole page in one call: nodes, boxes, chosen styles, paint order, text boxes, scroll rects, typed values and checked states, closed shadow roots, same-process frames, `isClickable`, blended background and text colours. | out | ran |
| `DOM.getDocument` (with `pierce`), `describeNode`, `getOuterHTML`, `getBoxModel`, `getContentQuads`, `querySelector(All)`, `resolveNode` | Tree, markup and boxes of any node, closed shadows included. | out | ran |
| `DOM.getNodeForLocation` (and `ignorePointerEventsNone`) | Hit test at a point; integers only. | out | ran |
| `DOM.getTopLayerElements` | Modal dialogs, popovers, full screen, backdrop. | out | ran; empty on one Chromium build |
| DOM change events (`childNodeInserted` and others) | A change log from outside. | out | source |
| `DOMDebugger.getEventListeners` | Listeners on a node. | out | ran |
| `Accessibility.getPartialAXTree`, `getFullAXTree`, `queryAXTree` | Accessible role and name. Per node is cheap; the whole tree is expensive and collapses under a modal. | out | built (partial), ran |
| `CSS.getStyleSheetText`, `getComputedStyleForNode`, `forcePseudoState` | Constructed style sheets, all styles of one node, forced hover and focus. | out (forcing is visible) | ran |
| `Page.captureScreenshot` (viewport, clip, beyond viewport) | Pixels. A beyond-viewport shot fires `resize` events. | out | built, ran |
| `Page.printToPDF` | Every rendered word with a box. The page sees print events. | page on live, free on copy | ran |
| `Page.captureSnapshot` (MHTML) | A one-file archive with shadows and frames; no typed values, no canvas. | out | Grok |
| `Page.createIsolatedWorld` and `Runtime.evaluate` there | Our scripts, invisible to page JavaScript. | iso | built (detector), Grok |
| `Page.startScreencast` | A frame stream (too slow: one frame in 400 ms). | out | Grok |
| `Emulation.setVirtualTimePolicy` | Stops timers and clocks. | visible | ran |
| `Emulation.setPageScaleFactor` | Pinch zoom (breaks Playwright clicks). | visible | ran |
| `Emulation.setEmulatedMedia`, `setEmulatedVisionDeficiency` | Media and vision lenses. | visible on live, free on copy | ran |
| `Animation.setPlaybackRate`, `setPaused` | Freezes CSS animations (playback rate 0 works; paused does not). | visible | ran |
| `LayerTree` | Composited layers and reasons (coarse). | out | Grok |
| `Overlay` | Drawing in the browser's own overlay. | out | source |
| `Target` (sessions per frame, auto-attach) | Cross-origin frames, workers. | out | ran |
| `Network`, `Fetch` (`getResponseBody`) | Every request and response: the data the screen was built from. | out | ran |
| `Log`, `Runtime` console events, `Audits` | Errors and security-policy reports. | out | source |
| `PerformanceTimeline`, `Tracing` | Layout shifts, long tasks, full traces. | out | built (diagnosis) |
| `Input.dispatchMouseEvent`, `dispatchKeyEvent` | Real input. | (action) | built |
| `HeadlessExperimental.beginFrame` | Frame control. | | dead |

### 2.2 Playwright's public API (Chromium, Firefox, WebKit)

| Interface | Gives | Tier | Status |
| --- | --- | --- | --- |
| Locators, registered selector engines (`pb=`) | Queries, run in Playwright's utility world. | iso | built |
| `page.ariaSnapshot()` | Role and name tree; open shadows only. | iso | source |
| `page.content()`, `content({ includeShadow })` | Serialized DOM; open shadows only; no typed values. | iso | ran |
| `inputValue`, `isChecked`, `boundingBox` | Form state and boxes. | iso | ran |
| `screenshot()` (viewport, element, `fullPage`, `mask`) | Pixels. `fullPage` fires `resize` on Chromium only; `mask` adds an element to the page. | out (mask: page) | ran |
| `recordHar`, `routeFromHAR`, `route`, `routeWebSocket`, `serviceWorkers` | Recording, offline serving, stubbing. | out | ran |
| Contexts: `viewport`, `deviceScaleFactor`, device profiles, `locale`, `timezoneId`, `javaScriptEnabled`, `emulateMedia` | The lenses: shape, resolution, device, language, scripts, media. | copy | ran |
| Events: `console`, `pageerror`, `request`, `response`, `dialog` | Monitoring. | out | built in part |
| Tracing with snapshots | DOM over time; adds a main-world global. | page | Grok |
| `evaluate`, `addInitScript`, `exposeBinding`, the clock | Scripts in the page's own world. | page | built |
| `newCDPSession` | The whole of 2.1, on Chromium only. | out | ran |

### 2.3 Other browser protocols

| Protocol | Gives | Status |
| --- | --- | --- |
| WebDriver BiDi: `browsingContext.locateNodes` (CSS, XPath, inner text, accessibility, `includeShadowTree`), `script` sandbox realms, `captureScreenshot` | Finding nodes and isolated scripts on Firefox (127+) and WebKit (2026). No boxes or styles. | source. Playwright's Firefox uses Juggler by default. |
| Juggler (Playwright's Firefox protocol), WebKit's inspector protocol | Playwright's internals; not reachable from user code. | source |
| Firefox Marionette accessibility messages | Walking the accessibility tree. | source |
| WebDriver classic | The old standard. | idea (Grok round 3) |
| Chrome extension APIs (`chrome.debugger`, `chrome.automation`) | DevTools from an extension; Chrome's own accessibility tree. | idea (Grok round 3) |

### 2.4 Inside the page

All **page** tier, all built today.

| Interface | Gives |
| --- | --- |
| `getComputedStyle`, `checkVisibility`, `getBoundingClientRect`, `elementsFromPoint`, `elementFromPoint` | The current capture (about 6,000 calls on a 200-row page). |
| `MutationObserver`, `PerformanceObserver`, event listeners | Change log, failure recording, watch stream. |
| Canvas method patch | Exact canvas text. |
| `getHTML({ serializableShadowRoots })` | Shadow markup, only for roots marked serializable. |
| Framework internals: React fibres (`__reactFiber$`, `__reactProps$`), Vue (`__vueParentComponent`, `Symbol(_vei)`, `__vue_app__`) | Component names, state, handlers. Free in a replayed copy. |

### 2.5 Desktop

| Platform | Interfaces | Gives | Status |
| --- | --- | --- | --- |
| Windows | UI Automation (tree, patterns, `CacheRequest`, events) | Main desktop structure; the cache is the big speed-up. | built (tree), source (cache) |
| Windows | MSAA / `IAccessible` | Second opinion on names. | built |
| Windows | Win32 (`EnumWindows`, class names, style bits, `WM_GETTEXT`, `WindowFromPoint`, `SendInput`, `keybd_event`) | Cheap roles, hit tests, input, focus. | built |
| Windows | `PrintWindow` (full content), Windows.Graphics.Capture, DWM thumbnails | Pixels of a window behind others. | source |
| Windows | Windows.Media.Ocr | OCR. | source |
| Windows | Java Access Bridge | Swing and JavaFX trees. | source |
| Windows | ETW | System traces. | idea |
| macOS | AX API (`AXUIElement`, batched reads, `ElementAtPosition`, `AXObserver`); JXA through System Events | Tree, hit tests, changes. | built (JXA, slow) |
| macOS | `AXManualAccessibility` | Wakes Chromium and Electron trees. | source |
| macOS | ScreenCaptureKit (`CGWindowList` is obsolete); Vision OCR | Pixels, OCR. | source |
| Linux | AT-SPI over D-Bus (walk, `Cache.GetItems`, events) | Tree in one call. | built (walk) |
| Linux | X11 capture, Xvfb; Wayland `ext-image-copy-capture`, portals | Pixels. | built (X11) |
| Any | Electron `--remote-debugging-port`, `webContents.debugger`; WebView2 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`, `CallDevToolsProtocolMethod`; Tauri WebDriver | Section 2.1 inside desktop apps. | built (graft, C11) |
| Any | Flutter semantics identifiers through UIA | Stable ids. | source |
| Any | Screen readers (NVDA, Orca) | A third opinion. | idea |

### 2.6 Pixels, text and side channels

| Interface | Gives | Status |
| --- | --- | --- |
| tesseract (CLI) | OCR with boxes. | ran (125 to 230 ms) |
| PP-OCR in ONNX (Apache-2.0), tesseract.js | Shippable OCR. | source; built path C10 |
| `pdftotext -bbox` (Poppler) | Words with boxes from a printed PDF. | ran (research tool only; check its licence before shipping) |
| PIL / pixel maths | Colour counts, diffs, self-checks. | ran |
| UI detectors (OmniParser), grounding models (UI-TARS) | Controls from pixels. | source; AGPL or too heavy |
| REST and SOAP calls (HAR, our `calls` module), SQL (our `calls` module) | The data behind the screen. | built (calls); ran as a source |
| Console, page errors, app logs | Why something is missing. | built in part |

## 3. The master list: approaches and methods

How the interfaces above are put to work. Grouped by what they are for.

### 3.1 Capture paths

| Approach | What it is | Status and key number |
| --- | --- | --- |
| In-page walk | Today's capture, in the page's own world. | built. About 6,000 page-visible calls on 200 rows. |
| DevTools-only (outside) | DOMSnapshot plus hit tests plus screenshots, rebuilt on our side. | ran. Identical role, name and level on 32,038 elements; nothing page-visible; somewhat faster. |
| Isolated world | Our scripts hidden from page JavaScript; layout still forced. | built for the detector; Firefox and WebKit floor. |
| Static copy | The live DOM serialized, assets from the HAR, scripts off. | ran in all three browsers. |
| Patched static copy | Plus typed values, ticks, selections, closed shadows (DOM domain), constructed sheets (CSS domain), canvas as a picture, a freeze sheet. | ran. 0.31% of pixels differ from live, against 2.95% raw. |
| Replayed copy ("mini server") | The page's own scripts from the HAR, REST stubbed. | ran. Gives the first load, not the test's state; the place to probe. |
| Lifted parts | Each frame (same- and cross-origin) and shadow root as its own full-size page. | ran. 21 ms to gather all, 70 to 90 ms each to render. |
| Budgeted copy for big pages | A cut walk (nodes with too many children cut) plus plain markup for the cut containers. | ran (M45, M48). End to end at 50,000 rows: 0.8 s (values from an isolated world) or 2.1 s (values from outside), against 7.5 s for the full copy. |
| **Complete offline copy (locked)** | Every frame (cross-origin, nested), every shadow root (closed too) as open declarative shadow DOM, state kept, scripts removed, built from outside; human levels worked out on live and copy. | ran (M44). 52 ms to build; 0.24% pixels off; levels 19 of 19 on both. |

### 3.2 Lenses (views made on request, on the copy)

| Lens | Reveals | Key number |
| --- | --- | --- |
| Viewport shapes (phone, giant, tall, short) | Responsive variants; full text of lines cut off with "…"; content only at extreme sizes. | 0.1 to 0.35 s per shape |
| Breakpoint search | The widths where the layout changes. | all 4 found in 40 renders |
| Device scale 2x or 3x | Sharp close-ups. | OCR of faint text 53% to 100% |
| Device modes (phone, tablet) | Hover menus as lists, touch-only controls, user-agent content. | |
| Accessibility modes (reduced motion, forced colours, more contrast) | A free freeze on respectful pages; faint controls readable; mode-only content. | |
| CSS stripped, or a reveal sheet | Everything the styles hide, in reading order. | 6 of 6 hidden texts |
| Unfold sheet | Scroll boxes opened, hidden panels shown, fixed parts made static: one tall picture. | Virtual lists unfold to blank space |
| Scripts off | What the server sent against what the browser drew. | A client-drawn React toolbar vanishes |
| Time zone and language | Unstable text (dates, prices). | |

### 3.3 Probes (only on copies)

| Probe | Gives | Key number |
| --- | --- | --- |
| Click everything | Effect map per element: changes, calls, navigation, revealed text. | 0.14 s per element on 4 parallel copies |
| State exploration (breadth first) | Features reachable only after another action. | 17 states, 28 s, depth 2 |
| Alone (dispatched) against in context (hit-tested) | What an element can do at all, against what a person can do now. | Dispatched clicks ignore modals |
| Forced hover on every element | Hover menus and tooltips without guessing. | 2 ms per element |
| Break one REST call at a time | Which content each call feeds. | |
| Listeners, `isClickable` and cursor (from outside, on live) | Controls not marked up as controls. | |

### 3.4 Freezes

| Freeze | Stops | Catch |
| --- | --- | --- |
| `Animation.setPlaybackRate` 0, then virtual time paused | CSS animations and timers; the snapshot, the accessibility tree and **one** screenshot still work. | A second screenshot while frozen hangs, in either order (M50, G53); release virtual time before the next. The page sees time jump. |
| Reduced-motion lens | Animations, where the page respects it. | Only respectful pages. |
| Freeze sheet on the copy | CSS animations. | Copy only. |
| Scripts off | JavaScript timers only. | Not CSS. |

### 3.5 Cross-checks and detectors

| Check | Finds | Key number |
| --- | --- | --- |
| Evidence matrix (one bit per source per item) | Visible, off screen, invisible ink, assistive-hidden, closed shadow, typed value, canvas only, virtual not drawn. | 10 tokens, 6 sources |
| Ghost text (text colour against blended background) | White-on-white and transparent text. | one snapshot |
| Exact colour count, ink without layout text | Painted content no text source has. | 2,304 pixels found |
| Hit tests guided by controls (5 points each) | Overlays that block controls, and which controls. | 3 of 3 in 480 calls |
| Copy self-check (pixel difference) | When a copy cannot be trusted. | 0.31% against 2.95% |
| REST data against drawn rows | Virtual lists and their true length. | 200 against 8 |
| Top layer plus hit test | Modal backdrops (missing from DOMSnapshot). | 368 of 374 points |

### 3.6 Identity and laziness

| Approach | Key number |
| --- | --- |
| Scored matching, all targets at once (name, neighbour text, position) | 4 of 4 right after a page change; first exact hit 1 of 4 |
| Built C9 matcher (exact stable hit, then scored with a margin) on the 60-query corpus with harder changes | 285 right, 18 wrong (all ill-posed), 57 refused, against 278 / 54 / 28 for first hit (M43). Already locked and built: confirmed, no change needed. |
| Margin between best and second best as confidence | 1.8 to 3.1 here |
| Unstable-text masking before hashing | Without it, every reload looked like a new state |
| Change counter (0.7 ms) gating recapture; viewport-first; frames in parallel | Earlier research, `composite-as-default.md` |
| Outside change gate: node-count and height fingerprint, plus DOM events (only after the tree is pulled) or a frozen screenshot hash | The fingerprint alone misses same-size text changes (M45); DOM events are silent until `getDocument` (M46). |

## 4. Key results, with numbers

The measurements worth remembering. Single runs unless stated; Chrome on Linux, headless.

1. **Outside capture matches today's capture.** Role, name and level were identical on 838, 8,038 and 32,038 elements. Today's capture made about 6,000 page-visible calls on 200 rows and left two globals; the outside path left nothing. Time at 8,000 rows: 1,314 ms in the page, about 1,014 ms outside.
2. **Today's capture is in the page's main world, not an isolated one.** This corrects an earlier statement.
3. **DOMSnapshot gaps:**
   - no `::backdrop` node;
   - `content-visibility` children have no box;
   - cross-origin frames need their own session;
   - passwords come back as raw text;
   - about 2.4 s at 140,000 elements (Grok).
4. **Chromium's live full-page screenshot fires `resize`** (1 `resize`, 1 visual-viewport `resize`; counts vary by run). Firefox and WebKit fire nothing.
5. **Playwright's `mask` changes the page** (6 mutations), its **default screenshot hides the caret by writing a style** (2 to 4 mutations; `caret: 'initial'` writes none), and **tracing with snapshots** puts a global in the page.
6. **The classic `Runtime.enable` detection is dead since Chrome 137**; other Playwright marks remain (Grok, checked).
7. **A patched copy is nearly the live page:** 0.31% of pixels differ, against 2.95% for a raw copy.
8. **Replay restores the first load, not the state:** clicks, typing, dates and random values are lost. Lazy images and service workers make replay uneven across browsers.
9. **Print to PDF** gives every rendered word with a box in 38 ms, closed shadows and typed values included, but not canvas. The page sees print events.
10. **OCR:**
    - on a canvas clip, exact in 125 ms;
    - on the whole viewport, about 210 ms;
    - on faint 10 px text, 53% plain, 65% with forced colours, 100% at 3x.
11. **Hit tests** cost about 0.6 ms each.
    - A modal shows as near-total backdrop.
    - Blind grids miss small overlays.
    - A blind quadtree never starts refining.
    - Five points per control found every blocking overlay.
12. **The complete offline copy (locked):** built from outside in 52 ms with a cross-origin frame and closed shadows inside it; 0.24% of pixels off the live view; human levels 19 of 19 right on the live page from outside and on the copy (M44). With a 50,000-row table the full copy took 7.5 s; a budgeted copy (huge containers as plain markup) took 0.8 s with values from an isolated world, or 2.1 s with values from outside (M48). The earlier estimate of about 80 ms from parts was wrong.
13. **Identity:** the built C9 matcher never picked a wrong element on reorders, moves, banners, or renames with reorders. It refuses where twins can't be told apart. The old first-hit way picked wrong 54 times over the same changes.
14. **Effect maps:** 0.36 s per element with fresh copies, 0.24 s reloading, 0.14 s on four parallel copies. Depth-2 exploration: 17 states in 28 s.
15. **Lenses:**
    - giant widths show truncated text in full;
    - phone and tablet modes show hover menus as lists;
    - forced colours make faint buttons readable;
    - reduced motion freezes respectful pages;
    - stripping CSS lists hidden content;
    - breakpoint search finds every breakpoint in 40 renders.
16. **Frameworks:** React fibres and Vue instances give component names, state and handlers in a replayed copy. Vue production builds keep handlers and lose names. Scripts off removes client-drawn UI entirely.
17. **Pinch zoom breaks Playwright's own click.** A device scale factor is harmless and sharper.
18. **Earlier research** (`composite-as-default.md`, `obscured-contexts.md`):
    - the in-page composite costs 18 ms on a small page against a 36 ms screenshot;
    - a change counter costs 0.7 ms;
    - real input at DevTools-mapped positions reaches closed shadows and sandboxed frames;
    - canvas stays opaque to every DOM path.

## 5. What works well together

Combinations that are stronger than their parts.

- **DOMSnapshot + top layer + hit tests guided by controls.** Structure from one call, the backdrop and overlays the snapshot misses, and per-control reachability. That is the whole outside capture on Chromium.
- **Patched copy + pixel self-check.** The copy is trusted only when it matches the live viewport, so every copy-side lens and probe has a safety check.
- **Replayed copy + REST stubs + click everything + unstable-text masking.** A full effect map and state graph without touching the app or its backend. The masking makes the state hashes meaningful.
- **Network data + DOMSnapshot.** True list lengths, virtual lists detected, and which call feeds which content (with fault injection).
- **3x device scale + OCR, only where ink has no text.** The colour-count or ink detector picks the spots, and the 3x copy makes them readable. OCR then runs rarely and reads well.
- **Breakpoint search + viewport lenses.** The search picks the widths, and the lenses show each variant.
- **Lifted frames and shadow roots + the 3x lens.** Each component becomes its own sharp, full-size picture and text: Dan's component capture.
- **Freeze sequence + snapshot + one screenshot.** A consistent capture of a moving page from outside; release virtual time before any second screenshot.
- **Listeners + `isClickable` + cursor + role + framework handlers + effect map.** Six signals for "is this interactive?", with the effect map as the truth to score the others against.
- **Accessibility tree per candidate + modal collapse as a signal.** Names where markup has none, and "a modal is open" for free.
- **Evidence matrix + position.** The yes-or-no pattern across sources tells most hidden mechanisms apart; position separates "off screen" from "invisible ink".
- **Desktop window capture behind other windows + OCR + UIA cache.** Proposed: removes most reasons to bring a window to the front (Windows' most intrusive habit). Not yet tested.

## 6. Contradictions and corrections

Places where one finding overturned another, kept so they are not repeated.

| Earlier claim | Corrected to | By |
| --- | --- | --- |
| Today's capture runs in an isolated world | It runs in the page's main world | our probe |
| `Runtime.enable` is a live detection signal since 2024 | The classic check died in Chrome 137; other marks remain | Grok, checked |
| Playwright tracing is "from outside" | It adds a main-world global | Grok, checked |
| Playwright's `mask` is a non-intrusive mask | It adds an element to the page | Grok, rerun by us |
| Full-page screenshots are invisible to the page | Chromium fires `resize`; Firefox and WebKit don't | ours and Grok |
| Chromium's tall shot fires 2 `resize` and 2 ResizeObserver | Usually 1 and 0; 2 and 2 only in some first runs | Grok, rerun |
| Scripts off freezes time in the copy | Only JavaScript timers; CSS animations keep running | Grok, rerun by us |
| Virtual time is a full freeze | Timers yes, CSS animations no; animation rate 0 first, then virtual time, works | ours |
| The combined freeze allows any number of screenshots | Only one; the second hangs | Grok round 3 and ours (G53, M50) |
| Playwright's screenshot is invisible to the page | Its default hides the caret by writing a style into the page; `caret: 'initial'` or DevTools' screenshot write nothing | Grok round 3 and ours (G52, M49); the default evidence screenshot changed |
| Predicting hit tests from boxes and paint order works 90% of the time | 66% on a rerun, 97% only with special rules for spacers and backdrops | Grok round 3 (G47) |
| An open popover reads hidden through DOMSnapshot (a reader bug?) | Our probe's own click had closed it (light dismiss) | ours |
| `getTopLayerElements` always lists the backdrop | Empty on one Chromium 159 build; use hit tests too | Grok |
| Playwright's Chromium fetches lazy images into the HAR | No browser did in our run | ours |
| `content({ includeShadow })` includes closed shadows (our first check in Firefox and WebKit) | It doesn't; the text was in the page's own script | ours |
| Mozilla bug 293834 explains lost typed values | Wrong source; `outerHTML` has no typed values | Grok, checked |
| Grok's sessions: "DOMSnapshot can show as a long task", `accessibility.snapshot()`, Cypress's override order | Not shown, removed API, unsupported | Grok Bot's own check |
| A node-count and height fingerprint moves on any text edit (Grok round 3) | Not on a same-size change inside a cut table | ours (M45) |
| G8: 2.3 to 2.5 s per snapshot at 140,000 elements | Correct with rects; a bare snapshot is about half | Grok round 3 (G39) |
| A budgeted copy is about 100 times cheaper on big pages (round 8, added up from parts) | 3.6 to 9 times, measured end to end; each DevTools call costs more on a big document | ours (M48) |

A general lesson from three of these: **check copies with scripts stripped, and check fixtures for rule order.** Inline scripts contain the page's text, and a CSS rule written before its override silently does nothing. Both fooled us once.

## 7. Dead ends

Things that do not work, so they are not retried:
- `HeadlessExperimental.beginFrame` as a freeze (missing in full Chrome; hangs the headless shell);
- `Animation.setPaused` as a clock stop;
- the screencast as a frame source;
- WebAudio as a checksum;
- LayerTree boxes as element boxes;
- blind adaptive sampling for overlays;
- replay as the capture path on every step;
- pinch zoom on a live page;
- unfolding virtual lists into rows;
- patched Playwright forks in core (they lag our pin and break console capture);
- the whole accessibility tree as the bulk source.

Several of these live on in recombined form (`composite-building-blocks.md`, "Recombining"):
- the LayerTree as a hint for where pixels must be trusted;
- the screencast as an "is anything moving" signal;
- the accessibility tree as a modal detector.

## 8. The theory

From `compositing-principles.md` (outside research) and our own experiments, in plain terms.

1. **Many trees, one frame.** Mature systems keep layers separate and linked: browsers keep DOM, layout, paint and compositor trees; documents keep text and structure apart; medical imaging keeps segmentations beside images. Keep one frame of reference and the transform to each picture. Allow several geometries per node, each labelled by source. Store orders (paint, reading) as explicit relations.
2. **Fusion is three jobs: align, resolve, report.** Deciding that a DOM node, an accessibility node and an OCR span are the same thing is the hard part. Resolve per field with a known rule. Record conflicts instead of hiding them. Beware Dempster's rule when sources strongly disagree.
3. **Every source is a partial view, joined by who, then where, then text.** Each step is less certain than the one before.
4. **The evidence vector is the classification.** One bit per source per item. The pattern names the level and the reason, and explains itself.
5. **Levels form a chain, and sources give bounds:** exists, rendered, on screen, painted, reachable.
   - Markup proves "exists".
   - Layout text proves "rendered".
   - Pixels prove "painted".
   - A hit test proves "reachable".
   - A covering backdrop refutes "reachable".
   - A colour match refutes "painted".

   The level is the highest bound proved and not refuted.
6. **Disagreement is information.** Click-through glass, invisible ink, assistive hiding, closed roots and virtual lists were all found where sources disagreed.
7. **Confidence can be counted.** Measured error rates per source and field, added on a log-odds scale. Needs a fixture corpus with hidden truth.
8. **Identity is an assignment problem.** Match all targets at once (the Hungarian method); the margin is the confidence. Mask unstable text first.
9. **The screen is a function from a point to the top node.** Boxes and paint order predict it, and hit tests sample it. Sample where it matters (controls), not blindly.
10. **Pixels test the tree; they should not rebuild it.** Pixel-only parsing is good at leaves and weak at hierarchy, so use pixels to add or flag leaves and states.
11. **Laziness is cheapest-evidence-first, with dirty marking and lazy repair.** This is the theory from incremental computation (Adapton, Salsa): stop as soon as the answer cannot change. Mark what changed eagerly; recompute only what a query asks.
12. **The copy is a second world.** Anything intrusive moves there. The self-check guards it, and the live page is touched only from outside.

## 9. Open questions and next tests

For Dan (from the detailed documents):
- the page-access level names and defaults;
- moving masks to our side;
- capture from a copy;
- the change-log default;
- headed-Chrome timing for very large pages.

Next tests:
- the lenses in Firefox and WebKit (no forced hover there);
- the evidence-to-level rules scored against hidden truth;
- a lifted component at 3x against an in-page crop for OCR;
- Angular, Svelte and Lit internals (Grok round 3 add-on);
- the desktop rows on Dan's PC or Casita: window capture behind others, the UIA cache, AT-SPI `GetItems`.

Waiting on Grok: the rest of round 3 and its add-on. Sessions 1 to 4 are in and evaluated (G33 to G55).

### When Grok's round 3 is complete (Dan, 2026-12-05 18:23)

Do one full re-review of everything (ours and Grok's) and decide how each piece can be used. Do not drop anything for being heavy, slow or impractical on most pages. Ask where it still earns a place:
- as a lazy view made only on request;
- as an agent or Workbench investigation tool;
- for one element type or one kind of edge case;
- inside failure explanation (gap G38).

Consider whole different kinds of composite for different situations rather than one composite for everything. Examples:
- a light one for plain test steps;
- a deep one for failures;
- a full one for agent investigation;
- a budgeted one for huge pages;
- one per surface.

Write the result here and in the findings ledger.

## 10. Where everything lives

| What | Where |
| --- | --- |
| Every source and tool, in detail, with the "Recombining" section | `docs/research/composite-building-blocks.md` |
| Every finding with its verdict (M1 to M50, G1 to G55) | `docs/research/composite-findings-ledger.md` |
| Our experiment rounds 1 to 9 | `docs/research/own-experiments-2026-12-05.md` |
| Non-intrusive capture and the copy | `docs/research/non-intrusive-capture.md` |
| Grok reports | PR #1 (`non-intrusive-capture-grok-2026-12.md`), PR #2 (`wild-experiments-grok-2026-12.md`), PR #3 (round 3: `grok-round3-lazy-engineer.md`, `-probabilist.md`, `-geometer.md`, `-compositor.md`, summary stub) |
| Grok prompts | `grok-prompt-round3-2026-12-05.md`, `grok-prompt-round3b-2026-12-05.md` |
| Earlier composite research | `composite-universal.md`, `composite-as-default.md`, `composite-deep-research.md`, `compositing-principles.md`, `obscured-contexts.md`, `devtools-for-agents.md`, `screen-blocks.md` |
| The design as built | `docs/design.md`, "Composite snapshots" |
| Scripts | `scripts/nonintrusive-probe.ts`, `replay-probe.ts`, `composite-experiments.mjs`, `viewport-experiments.mjs`, `probe-experiments.mjs`, `probe-experiments-2.mjs`, `lens-experiments.mjs`, `identity-stress.ts`, `full-copy.mjs`, `scale-experiments.mjs`; `docs/research/composite/` and `docs/research/obscured/` |
