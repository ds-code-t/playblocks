# Composite building blocks: every source, call and tool we know of

Dan, 2026-12-05 14:22: "make a master list of all the different things that you could use on the basic level for a composite", whether a protocol, a tool, a service or REST call, or a DevTools interface. And: a part used in a bad idea may still be good in another combination.

This is that list. Each row is one building block, judged on its own, apart from the idea it first appeared in. The last section recombines blocks from ideas that failed. Research only: nothing here is locked or built.

The findings behind each row are in `composite-findings-ledger.md`, `non-intrusive-capture.md`, `composite-deep-research.md` and the two Grok reports (PR #1 and PR #2).

## How to read the tables

- **Tier**: how far the block reaches into the app, using the proposed page-access levels (AGENTS.md principle 19; level names not locked).
  - **out**: from outside; nothing runs in the page.
  - **iso**: a script in an isolated world; the page's JavaScript can't see it, but layout still happens.
  - **page**: a script in the page's own world.
  - **any**: anything, including changing the app.
  - **copy**: runs only on our own copy of the page, never the live one.
  - **visible**: some effect the page can notice is noted in the row.
- **Where**: Workbench and agent only, or also usable in a saved test.
- **Status**:
  - **built**: in PlayBlocks today.
  - **ours**: we ran it.
  - **Grok**: Grok Bot reran it.
  - **Build**: one Grok Build run only.
  - **source**: documented, not run.
  - **idea**: nobody has tried it.
  - **dead**: tried, does not work.

## A. Chromium DevTools protocol (Chrome, Edge, Electron, WebView2)

| Block | What it gives | Tier | Status, and catches |
| --- | --- | --- | --- |
| `DOMSnapshot.captureSnapshot` | Whole DOM in one call: layout boxes, chosen computed styles, paint order, text boxes, scroll and client rects, typed values, checked and selected states, closed shadow roots, same-process frames, `isClickable` (includes JavaScript click listeners). | out | ours (matched today's capture on 32,038 elements); Grok. Experimental domain. No `::backdrop` node. `content-visibility` children have no box. About 2.4 s at 140,000 elements; no viewport filter. Passwords come back as raw text: mask on our side before storing. |
| `DOM.getNodeForLocation` | A hit test at a point; `ignorePointerEventsNone` gives the second answer. | out | ours, Grok. Whole-number coordinates only. Finds the modal backdrop and inert areas. |
| `DOM.getTopLayerElements` | Open modal dialogs, popovers, full screen, and the backdrop. | out | ours, Grok. It came back empty on one Chromium 159 build (Build), so a hit test is the fallback. |
| `DOM.getDocument` with `pierce` | The DOM tree including closed shadow roots and frames, with no layout. | out | Grok. Heavy on big pages. |
| `DOM.describeNode`, `getBoxModel`, `getContentQuads` | One node's details; the box before and after a transform (rotated boxes). | out | Build for the quads. |
| `DOM.getOuterHTML` | One node's markup from outside. | out | Grok: leaves out closed shadow content. |
| DOM change events (`childNodeInserted`, `attributeModified`, `characterDataModified`, `topLayerElementsUpdated`) | A change log without a MutationObserver in the page. | out | source. Events show presence, not visibility. Only for nodes the client has already seen (Grok only). |
| `DOMDebugger.getEventListeners` | Which listeners a node has: a hint for what is clickable or hoverable. | out | ours (M27): with `isClickable` and the cursor style, finds a `<span>` acting as a link. |
| `Accessibility.getPartialAXTree` | Accessible role and name for one candidate. | out | built (C8, at most 50 per capture). Turning the domain on costs performance until it is turned off. |
| `Accessibility.getFullAXTree` | The whole accessibility tree. | out | ours, Grok. Wrong as a bulk source: 791 ms and 16 MB on a big table. Collapses to the dialog while a modal is open (24 to 7 nodes): useful as a modal signal, wrong as the page. |
| `Accessibility.queryAXTree` | Find by accessible role and name inside a subtree. | out | source. |
| `CSS.getStyleSheetText` | The text of stylesheets built in script ("constructed" sheets), which serialization misses. | out | Grok (kept the rule and the comment). |
| `CSS.getComputedStyleForNode` | Every computed style of one node. | out | source. |
| `CSS.forcePseudoState` | Shows `:hover` or `:focus` styles without firing mouse events. | out; visible (the page can read the style) | Build. |
| `Page.captureScreenshot`, viewport or clip | Pixels. | out | built, ours. Clip costs the same as the full viewport. |
| `Page.captureScreenshot` with `captureBeyondViewport` | A tall picture. | visible: fires `resize` and visual-viewport `resize` | ours, Grok. Exact counts vary. Take tall pictures from a copy instead. |
| `Page.captureSnapshot` (MHTML) | A one-file archive with assets, open and closed shadow content and frames. | out | Grok, Build. Writes `shadowmode`, not `shadowrootmode`. No typed values, no canvas pixels. |
| `Page.startScreencast` | A stream of frames. | out | Build: one frame in 400 ms. Weak as a frame source. |
| `Emulation.setVirtualTimePolicy` | Stops page timers and clocks; snapshots, accessibility tree and screenshots still work while paused. | visible (timers jump when released) | Grok. **Ours: does not stop CSS animations.** |
| `Animation.setPlaybackRate` 0 | Freezes CSS animations without touching the DOM. | visible (the page sees its animation clock stop) | ours. Set it before pausing virtual time: in that order the full freeze works (E1); in the other order the screenshot failed. |
| `Animation.setPaused` | Pauses chosen animations. | out | Build: stopped the picture, not `currentTime`. |
| `HeadlessExperimental.beginFrame` | Frame-by-frame control. | n/a | dead: missing in full Chrome 156; hangs screenshots in the headless shell. |
| `Emulation.setPageScaleFactor` (pinch zoom) | Browser-level zoom. | visible (visual-viewport `resize`) | ours (M25): made Playwright's own click miss. Not for live pages. |
| `Emulation.setEmulatedMedia`, `setEmulatedVisionDeficiency`, forced colors | Pixel filters: CSS colours change, canvas ink does not (and the other way round). | visible (media queries fire) | Build. Separates canvas ink from CSS paint. |
| `LayerTree` | Composited layers with reasons (canvas, video, iframe, `will-change`, overlap). | out | Build: reasons are coarse; a dialog's layer was viewport-sized. A hint for where to look, not a box source. |
| `Overlay.highlightNode` and friends | Draws over the page in the browser's own overlay, not in the DOM. | out | source. Workbench and agents only. |
| `Target` auto-attach, sessions per frame | Cross-origin frames, workers, service workers. | out | ours, Grok. |
| `Network`, `Fetch` | Every request and response: recordings, mocks, timing. | out | built (HAR); source. |
| `Log`, console events, `Audits` (CSP issues) | Errors and policy reports the page raised. | out | source. Playwright already turns on `Log`. |
| `Page.printToPDF` | Every rendered word with a box (read with `pdftotext -bbox`): closed shadows, typed values, text below the fold; not canvas. 38 ms. | visible (`beforeprint`, `afterprint`, print media change); free on a copy | ours (E5). |
| DOMSnapshot `includeBlendedBackgroundColors`, `includeTextColorOpacities` | Text colour against what is behind it: finds white-on-white and transparent text. | out | ours (E9a). |
| `Network.getResponseBody` | The data the screen was built from, such as a list's full length. | out | ours (E3). |
| `PerformanceTimeline`, `Tracing` | Layout shifts, long tasks, Chrome's full trace. | out | built (`diagnosis: full`). |
| `Input.dispatchMouseEvent` / `KeyEvent` | Real input, as the browser sees it. | (it is an action) | built through Playwright. |
| `Page.createIsolatedWorld` and `Runtime.evaluate` there | Our script, invisible to page JavaScript. | iso | Build: globals stay hidden; DOM writes are seen by the page. |
| `Runtime.enable` | Needed by Playwright. | visible to some detectors | Grok: the classic check is dead since Chrome 137; other Playwright marks remain. |

## B. Playwright's public API (all three browsers)

| Block | What it gives | Tier | Status, and catches |
| --- | --- | --- | --- |
| Locators and selector engines (including our `pb=`) | Queries; Playwright runs them in its utility world. | iso | built. Whether an engine can return capture data without touching the DOM is not tried. |
| `page.ariaSnapshot()` | Role and name tree; open shadow roots only. | iso | source. 683 ms on a big table. |
| `page.content()`, `content({ includeShadow: true })` | Serialized DOM; with the option, open shadow roots too. | iso | ours, Grok. No typed values, no closed roots, no canvas. |
| `inputValue`, `isChecked`, select reads | Form state, to write into a copy. | iso | Grok. |
| `page.screenshot()` (viewport, element, `fullPage`) | Pixels. | out; `fullPage` is visible on Chromium | built, ours. |
| `screenshot({ mask })` | Covers parts of the picture. | page: adds an `<x-pw-glass>` element (6 changes seen) | ours, Grok. Not a non-intrusive mask. |
| `recordHar`, `routeFromHAR`, `routeWebSocket`, `serviceWorkers: 'block'` | Recording and offline serving. | out | ours (replay in all 3 browsers); Build for sockets. |
| Events: `console`, `pageerror`, `request`, `response`, `dialog` | Monitoring from outside. | out | built in part. |
| Video recording | A movie of the run. | out | source. |
| Tracing with snapshots | DOM snapshots over time. | page: adds a main-world global | Grok. |
| Clock API, `addInitScript`, `exposeBinding`, main-world `evaluate` | Control from inside the page. | page | built (clock, change log, canvas recorder). |

## C. WebDriver BiDi and Firefox

| Block | What it gives | Tier | Status, and catches |
| --- | --- | --- | --- |
| `browsingContext.locateNodes` (CSS, XPath, inner text, accessibility, `includeShadowTree`) | Finding nodes, closed roots included. | out | source. Firefox since 127; WebKit landed 2026-07. Returns no boxes or styles. Not reachable through Playwright's Firefox (Juggler) by default. |
| `script.evaluate` in a sandbox realm | An isolated world. | iso | source. |
| `browsingContext.captureScreenshot` | Pixels. | out | source. |
| Firefox Marionette accessibility messages | Walking the accessibility tree. | out | source (bug 1929144); not shipped as far as we know. |

## D. Inside the page (main world)

All of these are **page** tier. They are listed because they are what we do today, and they stay available at that tier.

| Block | What it gives | Status |
| --- | --- | --- |
| `getComputedStyle`, `checkVisibility`, `getBoundingClientRect`, `elementsFromPoint` | Today's capture. | built (about 6,000 calls on 200 rows) |
| MutationObserver | Change log for "has appeared". | built |
| Canvas method patch | Exact text drawn on a canvas. | built (opt-in) |
| `getHTML({ serializableShadowRoots })` | Shadow markup, only for roots made serializable. | Grok |
| PerformanceObserver, event listeners, bindings | Failure recording, the watch stream. | built |

## E. Our own copy of the page (the "copy" tier)

Nothing in this group touches the live page once the copy is taken. All of it works in any browser.

| Block | What it gives | Status, and catches |
| --- | --- | --- |
| Static copy: serialized DOM, assets from the HAR, scripts off | The state the test reached. | ours, all 3 browsers. |
| Values written into the copy (from DOMSnapshot or Playwright reads) | Typed text, ticks, selections, `open` on details. | Grok recipe; not built. |
| Unfold sheet (scroll boxes opened, hidden panels shown, fixed parts made static) | One tall picture of everything in the DOM. | ours. `display: none` needs its own rule; a virtual list unfolds into blank space (Build). |
| Freeze sheet (`animation: none; transition: none`) | Identical pictures every time. | Grok. Scripts off alone does not stop CSS. |
| Constructed stylesheets written into the copy | Colours set in script. | Grok. |
| Canvas swapped for a picture of its pixels | Canvas content in the copy. | ours (E4). |
| Self-check: copy against a live viewport screenshot | Says when the copy can't be trusted. | ours (E4): raw copy 2.95% of pixels different, patched copy 0.31%. |
| Replay with scripts from the HAR ("mini server") | The page as it first loaded, running. | ours. Loses the test's state; good for diagnosis. |
| Input replay (rrweb model) | The test's state, rebuilt by replaying clicks and typing. | idea; not run. |
| Viewport shapes on the copy (phone, giant wide, tall narrow) | Responsive variants; full text of cut-off lines; content shown only at extreme sizes. 0.1 to 0.35 s per shape. | ours (M24). |
| Device scale factor 2 or 3 on the copy | Sharper pictures for OCR and close-ups; no effect on clicks or the page. | ours (M25). At 3x, OCR of faint 10 px text went from 53% to 100% of words right (M40). |
| Breakpoint search on the copy (coarse sweep, then bisection on a layout signature) | The widths where the layout changes, so viewport lenses are chosen, not guessed. 40 renders. | ours (M41). |
| Lifting frames and shadow roots out | Each frame (same- or cross-origin) and shadow root as its own full-size page and picture. 21 ms to gather, 70 to 90 ms each to render. | ours (M26). Inherited styles and relative links need copying. |
| Click everything in replayed copies | An effect map per element: changes, calls, navigation, revealed text. About 0.4 s per element. | ours (M28). REST stubbed, so the backend never sees it. |
| In context against alone | Tells "covered" from "missing" or "broken". | ours (M29). Dispatched clicks also ignore modal dialogs (M35), so "alone" and "in context" are two probe modes. |
| State exploration (breadth first over clicks, unstable text masked) | Features reachable only after another action. 17 states in 28 s here. | ours (M35). |
| Forced hover on every element (`CSS.forcePseudoState`) on the copy | Hover menus and tooltips without guessing where to hover; about 2 ms per element. | ours (M36). Chromium only. |
| Breaking one REST call at a time on a replayed copy | Which screen content each call feeds. | ours (M38). |
| Clock, time zone and language lenses | Text that is unstable and must be kept out of identity and state comparison. | ours (M39). |
| Device modes (phone, tablet) on a replayed copy | Hover menus shown as lists, touch-only controls, user-agent content. | ours (M30). |
| Accessibility modes (reduced motion, forced colours, more contrast) on the copy | A free freeze on respectful pages; faint controls made readable; mode-only content. | ours (M31). |
| CSS stripped, or a reveal sheet | Everything the styles hide, in reading order. | ours (M32). |
| Framework internals (React fibres, Vue instances and handler symbols; Angular similar) in a replayed copy | Component names and handler names as role and identity hints. | ours for React (M33) and Vue (M37): production builds keep handlers but often lose names. Page tier on a live page. |
| Any page-tier measuring script, run in the copy | Everything section D gives, with the live page untouched. | idea. |

## F. Pixels and vision

| Block | What it gives | Status, and catches |
| --- | --- | --- |
| Screenshot, cropped locally | One picture per stable state. | built |
| Exact colour count | Finds painted ink that no text source has (2,304 pixels for a canvas swatch). | Grok. Flat colours only. |
| Pixel diff, or a change map between frames | What moved; "has it settled". | Build. Noise from animations and the cursor. |
| OCR: tesseract.js, PP-OCR in ONNX (Apache-2.0), Windows.Media.Ocr, Apple Vision | Words with boxes. | built (C10 path); speeds vary. |
| UI element detectors and grounding models | Controls from pixels. | source. OmniParser's detector is AGPL (excluded); UI-TARS is too heavy for the default path. |
| Set-of-marks overlay | Numbered marks for agents. | idea. |
| Multi-scale screenshots | Small text and big layout in one go. | idea. |

## G. Windows

| Block | What it gives | Tier | Status |
| --- | --- | --- | --- |
| UI Automation tree, patterns and states | Main desktop structure. | out | built |
| UIA `CacheRequest` | Many properties for many elements in one call. | out | source; the biggest cheap speed-up. |
| UIA events (structure changed, focus) | Change counter. | out | source |
| MSAA / `IAccessible` | Second opinion on roles and names. | out | built (`msaa`) |
| Win32: class names, style bits, `WM_GETTEXT`, `WindowFromPoint`, `EnumWindows` | Cheap roles; desktop hit tests. | out | built in part |
| `PrintWindow` with full content, Windows.Graphics.Capture | Pixels of one window, even behind others. | out (Graphics.Capture may show a border) | source |
| DWM thumbnails | A live view of a covered window. | out | source |
| Windows.Media.Ocr | OCR on the box. | out | source |
| ETW | System event traces. | out | idea |
| Java Access Bridge | Swing and JavaFX trees. | out (must be enabled) | source |
| `SetWindowDisplayAffinity` | Hides our own windows from capture. | any | source; for our overlay only |
| NVDA (screen reader) | What a screen reader would say. | out | idea; heavy |

## H. macOS

| Block | What it gives | Tier | Status |
| --- | --- | --- | --- |
| AX API: `AXUIElement`, batched reads, `ElementAtPosition`, `AXObserver` | Tree, hit tests, change notifications. | out | built through JXA (slow); a Swift helper is proposed. |
| `AXManualAccessibility` / `AXEnhancedUserInterface` | Wakes Chromium and Electron trees. | visible (the app changes mode) | source |
| ScreenCaptureKit | Window pixels (needs the Screen Recording permission). | out | source; `CGWindowList` is obsolete. |
| Vision OCR | Words. | out | source (131 to 207 ms per image) |
| Private AX attributes | Extra data. | out | source; can vanish. |

## I. Linux

| Block | What it gives | Tier | Status |
| --- | --- | --- | --- |
| AT-SPI walk and events | Tree and changes. | out | built |
| AT-SPI `Cache.GetItems` | The whole cached tree in one D-Bus call. | out | source; Qt differs. |
| X11 window list and capture | Window boxes and pixels. | out | built (Xvfb) |
| Wayland `ext-image-copy-capture`, portals | Pixels on Wayland. | out (may prompt) | source |
| `--force-renderer-accessibility` | Wakes Chromium trees. | visible | source |

## J. Embedded web and other runtimes

| Block | What it gives | Status |
| --- | --- | --- |
| Electron `--remote-debugging-port`, WebView2 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` | The whole of section A inside a desktop app. | built (C11 graft) |
| Electron `webContents.debugger`, WebView2 `CallDevToolsProtocolMethod` | The same, from inside the app's own code. | source; for apps that opt in. |
| Tauri WebDriver | WebKit-based apps. | source; debug builds only on macOS. |
| Flutter semantics `identifier` | Stable ids through UIA. | source |
| Game engine agents (AltTester) | Scene trees. | source; GPL, plugin only. |

## K. Evidence beside the screen

| Block | What it gives | Status |
| --- | --- | --- |
| Recorded REST and SOAP calls (the HAR, and our `calls` module) | The data the screen was built from. | built (recording); idea as a cross-check. |
| SQL queries through our `calls` module | The data behind the app. | built (SQLite) |
| Console, page errors, app logs | Why something is missing. | built in part |
| Screen reader speech, text-to-speech | A third opinion on names. | idea |
| Clipboard | A side channel. | any; idea (reads user data) |
| Debugger adapters, `rr` record and replay | Deep state of the user's own apps. | any; idea |
| Render hooks (`Present`, `SwapBuffers`), memory reads | Pixels and text from inside a process. | any; idea; can crash the app |

## Recombining parts of rejected ideas

Each line takes a block from an idea that failed and puts it where it works.

1. **A freeze, from three half-failures.**
   - begin-frame control is dead;
   - virtual time stops timers but not CSS;
   - `Animation.setPaused` stopped the picture but not the clock.

   `Animation.setPlaybackRate` 0 freezes CSS, and virtual time freezes timers. Together they broke the screenshot, so the next test is a sequence: animations to 0, then the screenshot, then virtual time for the snapshot. On the copy, the freeze sheet does the same with no live effect.
2. **The full accessibility tree** fails as a bulk source. It is a cheap "a modal is open" detector: the tree collapses, and the reason `activeModalDialog` names it.
3. **The string table** of a snapshot fails as a search index, because it holds hidden text too. It is exactly the index for the under-the-hood level: "this text exists somewhere, but is not shown".
4. **HAR replay** fails as capture, but the HAR is the asset store for the static copy and the archive for diagnosis.
5. **Full-page screenshots** fail on the live page in Chrome but are free on the copy.
6. **Playwright's `mask` glass** fails as a mask on the live page. The same top-layer glass is fine in the copy, where an overlay changes nothing.
7. **Isolated worlds** fail when we write to the DOM but are fine for reads. That makes them the reader for the `iso` tier on Firefox and WebKit.
8. **`CSS.forcePseudoState`** is too visible for capture on every step. It gives the "reachable on hover" level a picture of hover menus without moving the mouse, especially in the copy.
9. **Colour filters** (forced colours, a vision-deficiency filter) look like a gimmick. They tell canvas ink apart from CSS paint, so they say where OCR is worth running.
10. **The exact colour count** works only for flat colours. Combined with "no layout text here", it flags painted content that needs OCR. OCR then runs only where it is needed.
11. **The hit test** is a point sample, not a map. Measured (M42): blind grids miss small overlays and a blind quadtree never starts refining; five points per control found every overlay that blocks a control. A coarse grid of its three variants (normal, ignoring `pointer-events: none`, and `elementsFromPoint` in the copy) maps the backdrop, inert areas and click-through overlays for the reachable level.
12. **LayerTree** fails as a box source. It says which regions are canvas, video, iframes or animating, which is where pixels must be trusted over structure.
13. **The screencast** is too slow as a frame source. It is enough as an "is anything still moving?" signal before we take the real screenshot.
14. **Recorded REST calls** were only for replay. The items an API returned can check a list: 200 items came back but 6 rows are in the DOM, so a virtual list is in play, and its true length is known without scrolling.
15. **Window capture behind other windows** (PrintWindow, Graphics.Capture, DWM thumbnails) was listed for pixels. It also removes most reasons to bring a window to the front just to look, which is the most intrusive thing the Windows driver does today.
16. **`backendNodeId`** is stable within a page but not across loads. Inside one page it is the cheap identity; across loads the scored identity stays.
17. **The screen reader** is too heavy to run. The accessibility API it reads is already in the table.

## Where this list feeds next

- A tier and a "where" tag on every block, so it can be read as a capability table when the tier levels are locked (principle 19).
- Done on Chromium (see `own-experiments-2026-12-05.md`): the freeze sequence (line 1), the hit-test grid (line 11), the REST-count check (line 14), and the patched static copy.
- Desktop rows need Dan's PC or Casita: window capture behind other windows (line 15), the UIA cache, AT-SPI `GetItems`.
