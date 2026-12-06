# Our own experimental round on the composite (2026-12-05)

Dan, 14:27: run our own tests, hacky and off-label ones included, across browsers, and look at how the data combines in a more mathematical way. Research only: nothing here is locked or built.

## Setup

- Script: `scripts/composite-experiments.mjs`.
- Browsers: Google Chrome (installed channel), Firefox and WebKit from Playwright 1.65.2, all headless, on Linux.
- One local fixture page with:
  - a sticky header and a CSS animation;
  - a JavaScript timer;
  - a click-through glass (`pointer-events: none`) over a button;
  - a typed input, a ticked check box and a chosen option;
  - a closed shadow root;
  - a canvas with drawn words;
  - `aria-hidden` and `inert` content;
  - white-on-white and transparent text;
  - a virtual list fed by a REST call (200 items, 8 rows drawn);
  - a list of rows with buttons, a modal dialog, and text far below the fold.

Every result below is one run; times will vary.

## Results

| # | Experiment | Result | What it means |
| --- | --- | --- | --- |
| E1 | **Freeze in sequence:** CSS animations to rate 0 first, then virtual time paused, then capture, then release. | Every step worked: two shots 300 ms apart were identical, the page's timer did not tick, and DOMSnapshot, the accessibility tree and screenshots all ran while frozen. | The order matters. Earlier, with virtual time paused first and animations stopped second, the screenshot failed. This sequence is a working freeze from outside on Chromium. The page can notice afterwards: its timers jump, and its animation clock stood still. |
| E2 | **Hit-test grid:** 374 points, each tested twice (normal, and ignoring `pointer-events: none`). | 0.6 ms per call, 470 ms for the grid. 5 points disagreed: 4 on the click-through glass, 1 on the moving animation. With the modal open, 368 of 374 points hit `::backdrop`. | A cheap map of what blocks the pointer. Normally, almost everything agrees; where the two answers differ, there is a click-through layer. A modal shows up as a near-total backdrop. |
| E3 | **Recorded REST data against the virtual list:** the response body from the Network domain, rows from DOMSnapshot; no page call. | The API returned 200 items; 8 rows were in the DOM; all 8 matched API items; the scroller's height also implied 200 rows. | The data the screen was built from tells us the list is virtual and how long it really is, without scrolling. Two independent sources (API count, scroller height) agree. |
| E4 | **Copy self-check:** live viewport against a raw copy (`page.content()`) and a patched copy. | Raw copy: 2.95% of pixels differ. Patched copy: 0.31%. | The patches were: typed value, check box and option written in; closed shadow from the DOM domain; constructed stylesheet from the CSS domain; canvas swapped for its picture. Together they make the copy nearly identical to the live page. The pixel self-check separates a good copy from a bad one by ten times. |
| E5 | **Print to PDF** (`Page.printToPDF`) as a text source. | 38 ms, words with positions (`pdftotext -bbox`). It had the closed shadow text, `aria-hidden`, `inert`, the typed value and text far below the fold, but not canvas words. **The page saw it:** `beforeprint` 1, `afterprint` 1, print media change 2. | Off-label but rich: one call gives every rendered word with a box, in page order, closed shadows included. It is visible to the page, so it is page tier on the live page, or free on a copy. |
| E6 | **OCR of the canvas** (tesseract on a 2x clip). | Read `CANVAS TOTAL 42` exactly, in 125 ms. | OCR on a canvas clip only (not the whole screen) is fast and exact for plain drawn text. |
| E7 | **Identity after the page changes:** Save renamed, rows reordered, a banner inserted. Four buttons tracked by a hidden truth key the matcher never saw. | First exact text hit: 1 of 4 right. Scored matching (name, neighbour text, position, each candidate used once): 4 of 4, with clear margins (1.8 to 3.1). | Supports the scored identity already in the code, and matching all targets at once rather than one by one. The margin is a usable confidence. |
| E8 | **Firefox and WebKit.** | A live `fullPage` screenshot fired no `resize`, visual-viewport or ResizeObserver event in either. `content({ includeShadow: true })` did **not** include the closed root (my first check said it did; the text was in the page's own script). Typed values: missing from `content()`, read correctly by `inputValue`. | Confirms Grok Build's "quiet" result for full-page shots on both. Also a lesson: check copies with scripts stripped, because inline scripts contain the page's text too. |
| E9a | **Ghost text by colour:** text colour against the background blended behind it (`includeBlendedBackgroundColors`). | Found both: white-on-white text, and fully transparent text. One snapshot call; the background is on the parent element, not the text node. | A cheap, outside check for text that is in layout but cannot be seen, which no other source flags. |
| E9b | **The evidence matrix:** each token checked against six sources. | See below. | Each pattern of yes and no tells a different story. |

### E9b: one token, six sources

1 means the source has the token.

| Token | Markup | String table | Layout text | Accessibility | Print PDF | OCR of viewport | Pattern says |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `Order 1000` (a drawn list row) | 1 | 1 | 1 | 1 | 1 | 1 | Plainly visible. |
| `Bottom` (far below the fold) | 1 | 1 | 1 | 1 | 1 | 0 | Rendered, off screen: reachable by scrolling. |
| `Ghostwhite` (white on white) | 1 | 1 | 1 | 1 | 1 | 0 | Rendered and on screen, yet not in pixels: present but invisible. E9a confirms it by colour. |
| `Clearink` (transparent) | 1 | 1 | 1 | 1 | 1 | 0 | Same pattern, same cause. |
| `Decorative` (`aria-hidden`) | 1 | 1 | 1 | 0 | 1 | 1 | Seen by people, hidden from assistive technology. |
| `Inert` | 1 | 1 | 1 | 0 | 1 | 1 | Same pattern; the hit-test grid tells it apart (it can't be clicked). |
| `Closed` (closed shadow root) | 0 | 1 | 1 | 1 | 1 | 1 | Visible, but missing from serialized markup. |
| `Ada` (typed value) | 0 | 1 | 0 | 1 | 1 | 1 | A value, not text: only value-aware sources have it. |
| `CANVAS` (drawn on a canvas) | 0 | 1 | 0 | 0 | 0 | 1 | Pixels only. (The string table has it only because the page's script contains it.) |
| `Order 1150` (virtual list, not drawn) | 0 | 0 | 0 | 0 | 0 | 0 | Nowhere on the page; only the recorded API response knows it (E3). |

Two cases share a pattern: off screen (`Bottom`) and invisible on screen (`Ghostwhite`). The box position separates them: one is below the viewport, one inside it.

## The mathematical view

How the sources combine, put formally enough to build on, but in plain terms.

1. **Every source is a partial view of the same set of things.** The things are nodes, and they have two kinds of key: who they are (a backend node id in the browser, a runtime id in UI Automation) and where they are (a box on the screen). Some sources have both keys (DOMSnapshot). Some have only the who (the accessibility tree, markup). Some have only the where (pixels, OCR, PDF words). Fusion is a join: on the who where two sources share it, then on the where (boxes that overlap), then on text. The order matters because each step is less certain than the one before.
2. **Each node gets an evidence vector, and the vector is the classification.** One bit per source, as in the E9b table. The level a person cares about (visible, reachable, under the hood) and the reason ("covered", "invisible colour", "aria-hidden", "virtual, not drawn") come from the pattern, plus position. A small lookup table from patterns to levels and reasons replaces a pile of special cases, and it explains itself: the reason is the pattern.
3. **The levels form a chain, and sources give bounds.** Exists, rendered, on screen, painted, reachable: each level implies the ones before it. A source either proves a lower bound or refutes an upper one:
   - Markup proves "exists".
   - Layout text proves "rendered".
   - Pixels or OCR prove "painted".
   - A hit test proves "reachable by pointer".
   - A backdrop over the box refutes "reachable".
   - A colour match refutes "painted".

   The level is the highest bound proved and not refuted. That rule never needs every source; it needs enough to settle the question asked.
4. **Disagreement is information, not noise.** When two sources that should agree don't, the gap names the hidden mechanism: click-through glass (E2), ghost text (E9a), assistive-technology hiding, a closed root, a virtual list. Today's composite records provenance per field; the next step is recording the disagreements too, as reasons.
5. **Confidence can be counted.** Each source has a known rate of being wrong for each field (for example, OCR on small text, accessibility names under a modal). Adding the evidence on a log-odds scale gives one confidence number per field. That number can drive `suspect` marks instead of yes-or-no rules. This needs measured error rates, which a fixture corpus with known answers (like E7's hidden truth keys) gives.
6. **Identity is an assignment problem.** Matching all old targets to all new candidates at once, each used once, with a similarity score, beat first-exact-hit 4 to 1 (E7). The best algorithm for this is the Hungarian method; a greedy version was enough here. The margin between the best and second-best match is the confidence.
7. **The screen is a function, and hit tests sample it.** For each point, "which node is on top" is a function of position. Boxes plus paint order predict it; hit tests measure it at sample points. Where the prediction and the sample differ (E2: the glass, the backdrop), there is something the structure missed. A coarse grid finds such layers cheaply; a finer grid only where they disagree finds their edges.
8. **Laziness is cheapest-evidence-first.** Each question ("is Save visible?") is answered by asking sources in order of cost and stopping as soon as the answer can't change:
   - string table: free;
   - layout: in the snapshot;
   - a hit test: 0.6 ms;
   - one accessibility node;
   - OCR of a clip: about 125 ms;
   - OCR of the whole viewport: about 210 ms.

   Most questions stop at the first or second source.

## What this changes in the plans (proposals, not locked)

- Add to the outside capture on Chromium:
  - E1's freeze sequence for stable pictures;
  - E9a's colour check for ghost text;
  - E3's API count for virtual lists;
  - a coarse hit-test grid (E2) where structure and paint order disagree.
- Make the static copy the patched kind (E4) and keep the pixel self-check. That is now measured: 0.31% against 2.95%.
- Add print to PDF to the master list, as a copy-side source of all rendered words, or a page-tier source on the live page.
- Store the evidence vector per node and derive level and reason from it (theory points 2 and 3).

## Round 2 (14:50): closing Grok Build's gaps, and Dan's viewport idea

Script: `scripts/viewport-experiments.mjs`. Same machine and browsers as round 1.

### Closing gaps that only Grok Build had run (G22 in the ledger)

| Claim | Chrome | Firefox | WebKit | Verdict |
| --- | --- | --- | --- | --- |
| A virtual list unfolded in a copy is a tall blank, not the missing rows | 6 rows, 4,800 px high, last row "virt 5" | same | same | **Confirmed.** Unfolding cannot invent rows. The recorded API data (round 1, E3) is how the true list is known. |
| Lazy images never shown are missing from the HAR | missing | missing | missing | **Confirmed, and wider than Build said:** Build saw Chromium fetch it; here no browser did. A copy will have holes where lazy images were never on screen. |
| Service workers make HAR replay unstable | live: answered by the worker; replay with workers allowed: by the worker again, fed from the HAR; blocked: the page's code never got an answer | live: answered by the network, not the worker (first load); the HAR had no worker script | live: network; the HAR had the worker script | **Confirmed.** It differs by browser. Blocking workers is predictable for Playwright, but here it broke the page's own code that waited for the worker. So replay needs "block" plus a note, and the static copy (scripts off) avoids the question. |

### Dan's idea: many viewport shapes, zoom kinds, and lifting frames and shadow roots out

Everything here ran on a **copy** (scripts off), except the zoom test, which deliberately ran on a live page to see what breaks.

**V1, one copy at six viewport shapes.** The test page has:
- a nav bar that collapses to a menu under 600 px;
- a side panel that hides under 900 px;
- a card grid;
- a status line cut off with an ellipsis;
- content shown only on very tall or very wide screens.

| Shape | Render and shot | Nav links / menu | Side panel | Cards per row | Status line cut off | Tall-only | Wide-only | Page bottom on screen |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Phone 360x800 | 96 ms | menu | hidden | 1 | yes | no | no | no |
| Desktop 1280x800 | 112 ms | links | shown | 4 | yes | no | no | no |
| Giant wide 4000x800 | 151 ms | links | shown | 17 | **no** | no | **yes** | no |
| Short wide 1280x200 | 105 ms | links | shown | 4 | yes | no | no | no |
| Tall narrow 600x3000 | 131 ms | menu | hidden | 2 | yes | **yes** | no | **yes** |
| Giant 4000x3000 | 336 ms | links | shown | 17 | no | yes | yes | yes |

What it gives:
- **Text the page cuts off can be read whole.** At a giant width the ellipsis is gone and the full status line, `SECRET-TAIL` included, is in layout and in the picture. That is a non-intrusive way to read truncated text.
- **Responsive variants become data.** The phone shape shows the menu instead of the links and hides the side panel, so an agent or a test can learn "this control exists only on small screens" without resizing the live window.
- **Content that only appears at extreme sizes is found.**
- **A giant viewport is not "everything".** Scroll boxes, hidden panels and virtual lists stay as they are. It complements the unfold sheet; it does not replace it.
- **Cost is about 0.1 to 0.35 s per shape**, so this is a lazy, on-request view, not something for every step.

**V2, zoom kinds on a live page.** Each kind was applied, then two clicks: Playwright's own click on "Card C", and a mouse click at coordinates read from the page.

| Kind | What the page saw | Clicks that landed | Picture |
| --- | --- | --- | --- |
| None | nothing | both | 1280x800 |
| CSS zoom 1.5 (a style on the page) | nothing from resize | both | 1280x800 |
| Pinch zoom (`Emulation.setPageScaleFactor` 1.5) | a visual-viewport `resize` | **Playwright's own click on "Card C" did not land**; the coordinate click did | 1280x800 |
| Device scale factor 2 (set when the context is made) | nothing | both | **2560x1600** |

What it gives:
- Browser-level pinch zoom breaks Playwright's clicks and is visible to the page: avoid it on a live page. This matches Dan's memory of zoom breaking clicks in Selenium.
- CSS zoom changes the page itself (page tier).
- **A device scale factor of 2 or 3 gives sharper pictures with no effect on clicks or the page.** It is set when a context is made, so it belongs on the copy: a 2x copy for OCR and close-up pictures.

**V3, lifting each frame and shadow root out as its own page.** From outside, the DOM domain gave:
- the same-origin frame's document;
- the closed shadow root's children;
- the cross-origin frame's document, through its own session.

That took 21 ms for all three. Each part was then rendered alone, scripts off, with its scroll boxes unfolded:

| Part | Render alone | Full-size picture | Text |
| --- | --- | --- | --- |
| Same-origin frame (shown 300x120 in the page) | 93 ms | 400x950: the whole frame, top to bottom | "Frame top", "Frame bottom text" |
| Cross-origin frame (300x120 in the page) | 87 ms | 400x721, button at the bottom included | "Cross frame top", "Cross frame button at the bottom" |
| Closed shadow root (scroll box of 80 px) | 69 ms | all four lines, the fourth no longer hidden by scroll | "Shadow line 1" to "Shadow line 4 hidden by scroll" |

Each frame and shadow root becomes its own small model, with its own picture and text, without touching the page. Catches:
- A lifted part loses styles inherited from its host and the page's fonts unless they are copied in.
- Relative asset links need the frame's own address as a base.
- Positions in the lifted picture are its own, so a hit in it maps back by the frame's or host's box.

### What this adds to the proposals (not locked)

- Viewport shapes, a 2x device scale and lifted frames and shadow roots are **lazy views on the copy**: made when a query or a person asks, cached with the copy.
- Never pinch-zoom the live page. Use a device scale factor on the copy for sharper pictures.
- The copy should note its holes: lazy images never loaded, virtual-list rows never drawn, and service-worker content.

## Round 3 (15:00): probing everything offline, device and accessibility modes, CSS and frameworks stripped

Dan, 14:52. The idea: offline, nothing we do can harm the app, so we can probe every element in every way. Script: `scripts/probe-experiments.mjs`, Chrome.

Setup:
- The live page is opened once and recorded as a HAR at the network level.
- Every probe then runs in a **replayed copy**: the page's own scripts run, served from the HAR. Its REST calls are answered by a stub, never by the real backend.
- The test page has:
  - a React 18 toolbar;
  - a hover-only menu;
  - a button shown only to touch screens;
  - a pulsing animation;
  - content shown only under reduced motion or more contrast;
  - a faint button that sends a tracking call;
  - a button covered by another element;
  - a `<span>` that acts as a link;
  - a hidden tab;
  - plain text;
  - a banner shown only to phone user agents.

### P1, what each element can do

**From outside, on the live page** (`DOMDebugger.getEventListeners`, DOMSnapshot's `isClickable`, cursor style):

| Element | Own listeners | `isClickable` | Cursor |
| --- | --- | --- | --- |
| React "Save draft" button | click | yes | default |
| Faint tracking button | click | yes | default |
| Covered native button (no listener) | none | **no** | default |
| `<span>` acting as a link | click | yes | **pointer** |
| Plain text | none | no | auto |

`isClickable` reflects listeners, not HTML meaning: a native button with no listener reads "no". So the composite needs both: the role says what a control is, the listener says whether anything is wired to it. A `<span>` with a click listener and a pointer cursor is a link in all but name, and this finds it without touching the page.

**Click everything, in fresh replayed copies.** Each candidate gets a new copy and a dispatched click (fired on the element itself, ignoring anything on top). Then we record changes, requests, the address and new text. 7 elements took 2.9 s, about 0.4 s each.

| Element | What clicking it did |
| --- | --- |
| React "Save draft" | 1 change: "Saved 0" became "Saved 1" |
| Faint button | no visible change; sent `POST /api/track` (answered by the stub) |
| Covered button | nothing: no handler |
| `<span>` acting as a link | revealed "Second tab content" |
| Plain text, menu label | nothing |
| "Log out" link | changed the address to `#logout` |

This gives an **effect map**: per element, what it changes, which calls it makes, and where it goes. It is learned without the live app or its backend ever seeing a click. A faint button that silently calls an API is exactly what a person would miss.

**In context against alone** (in the copy):
- The covered button is not on top at its centre in context, but is on top once everything else is hidden. So it exists and is clickable, but something covers it.
- The hover menu's items have no box in either case until their menu is shown.

### P2, device modes (replayed copy, Playwright's device profiles)

| Mode | Hover menu items always shown | Touch-only "Call support" | "Get the mobile app" banner (user-agent sniffing) |
| --- | --- | --- | --- |
| Desktop | no | no | no |
| Phone (iPhone 13) | **yes** | **yes** | **yes** |
| Tablet (iPad) | **yes** | **yes** | no |

Device modes reveal real content:
- Pages that serve touch screens show hover-only menus as plain lists, so their items can be read without hovering.
- Touch-only and phone-only controls appear.
- Content picked by the user agent needs the page's scripts, so it shows only in a replayed copy, not a scripts-off copy.

### P3, accessibility modes (replayed copy)

| Mode | Animation stopped | Content that appears | Other changes |
| --- | --- | --- | --- |
| Normal | no | none | faint button grey (153,153,153) |
| Reduced motion | **yes** | "Animations reduced" | none |
| Forced colours | no | none | faint button text turns **black**: low-contrast controls become readable |
| More contrast | no | "High contrast hint" | none |

- Reduced motion is a free freeze for pages that respect it. It is honest, because the page itself chose what to stop.
- Forced colours make faint controls readable, so OCR and pixel detectors find them.
- Each mode can show content only that mode shows.

On a live page each mode is visible to the page (media query changes), so these belong on the copy.

### P4, CSS stripped, and CSS overridden to reveal

Both stripping every style sheet and adding a "reveal" sheet (`display: revert`, visibility and opacity forced on) brought out the same six hidden texts:
- the hover menu's "Profile" and "Log out";
- the touch-only button;
- the reduced-motion note;
- the contrast hint;
- the hidden tab.

That gives a cheap list of everything the styles hide, in document order, which is the order a screen reader would read. The two ways agree here; on bigger pages they will differ (stripping also collapses layouts), so both are worth keeping as lenses.

### P5, scripts and frameworks

- **Scripts off:** the React toolbar does not exist at all (its root is empty), because the page draws it in the browser. A scripts-off copy is faithful only when made from the live DOM, as our static copy is. It is not faithful when made from the server's raw HTML.
- **React's own view**, read in the replayed copy from React's internal fields on each element:
  - component names: the button is `SaveButton` inside `Toolbar`;
  - handler names (`onClick`).

  Component names are strong role and identity hints ("this is a `DatePicker`"). Reading them needs scripts in the page's own world, so it is page tier on a live page, and free in a replayed copy.

### What round 3 adds (proposals, not locked)

- **An effect map per element** from click-everything in replayed copies: a lazy, Workbench or agent tool (0.4 s per element), stored with the copy.
- **Listener and cursor facts from outside** on the live page, joined with the role, to find controls that are not marked up as controls.
- **Lenses on the copy:** device modes, accessibility modes, CSS stripped, a reveal sheet, scripts off. Each one is a view that reveals content the default view hides.
- **Framework internals as a source:** React first; Angular and Vue have similar internal fields. Read in replayed copies only.

## Round 4 (15:30): cheaper effect maps, state exploration, hover from outside, Vue, data dependencies, unstable text

Script: `scripts/probe-experiments-2.mjs`, Chrome.

The test page has:
- a user name and an order list, each from its own REST call;
- two tabs, with "New return" only on the second;
- a "Load more" button;
- a hover menu and a hover tooltip;
- a confirm dialog;
- a date line and a price formatted by the browser's locale;
- a Vue 3 counter.

Every probe ran on replayed copies with REST stubbed.

| # | Experiment | Result |
| --- | --- | --- |
| R1 | **Cost of an effect map** (14 candidates) | Fresh context per element: 363 ms each. One context, reloaded from the HAR per element: 236 ms. Four contexts in parallel: **142 ms each**. A 200-control page would take about 30 s on four lanes: fine as a lazy, on-request tool, not for every step. |
| R2 | **States, breadth first to depth 2** | 17 distinct states, 154 clicks, 28 s. Found only at depth 2: "Returns tab, then New return" (the button exists only after the tab switch), "Delete all, then the dialog's buttons", and "Load more" twice. Depth 1 alone would miss whole features behind tabs and dialogs. |
| R2 note | Dispatched clicks ignore modality | "Open dialog, then the Vue counter" registered a change: a dispatched click reaches an element even while a modal dialog blocks it for a person. So a probe has two modes, as Dan described: **alone** (dispatched, "what can this element do at all?") and **in context** (a real, hit-tested click, "what can a person do here now?"). Both are needed. |
| R3 | **Hover menus from outside** (`CSS.forcePseudoState` on every element) against real hovers | Forced hover on all 33 elements took 75 ms (about 2 ms each) and found the menu (Profile, Log out) and the tooltip ("Fees are 2% per order") without knowing where to hover. Real hovers on 4 chosen elements took 263 ms and found the same. Forcing is faster and needs no guess. It changes styles the page could read, so it belongs on the copy. Chromium only. |
| R4 | **Vue 3 internals** | Development build: component name `CounterBox` (from its parent's registry), state key `n`, handler `onClick` (Vue keeps handlers under a symbol, `Symbol(_vei)`). Production build: no component instance on the element and no name, but the handler symbol is still there. So framework handlers survive production builds; component names often don't. |
| R5 | **Data dependencies:** each REST call broken in turn | `/api/user` broken: "Signed in as Ada" disappears. `/api/orders` broken: the three orders disappear. A map from each call to the screen content it feeds, from one copy load per call. |
| R6 | **Clock, time zone and language** (Phoenix en-US, Tokyo ja-JP, Berlin de-DE) | The date line and the price changed (`12/5/2026` against `2026/12/6` against `5.12.2026`; `€1,234.50` against `1.234,50 €`); nothing else did. Those texts are unstable and must not be used for identity or state comparison. **Without this mask**, the first runs of R2 and R5 saw a "new state" on every reload, because the clock line changed each second. Unstable-text masking is a precondition for state exploration. |

### What round 4 adds (proposals, not locked)

- Effect maps and state exploration as lazy Workbench and agent tools, on parallel replayed copies, at about 0.15 s per element per level.
- Every probe records both modes: alone (dispatched) and in context (hit-tested).
- Forced hover from outside on the copy (Chromium) to find hover-only content.
- A per-page list of unstable text (from clock and locale lenses), used by identity matching and state hashing.
- A data-dependency map (call to content) beside the effect map (control to call).

## Round 5 (15:40): OCR through lenses, breakpoints by binary search, finding overlays with fewer hit tests

Script: `scripts/lens-experiments.mjs`, Chrome.

**Q1, OCR of faint, small text** (10 px, light grey on white, three lines; share of the 16 words read right by tesseract):

| Lens | Words right | OCR time |
| --- | --- | --- |
| Plain screenshot | 53% | 156 ms |
| Forced colours | 65% | 114 ms |
| 3x device scale | **100%** | 141 ms |
| 3x and forced colours | **100%** | 140 ms |

A 3x copy is the single best lens for reading small or faint text: it took OCR from half right to fully right at about the same cost. Forced colours help a little on their own. This answers Dan's "better resolution for specific components": render the component (or a lifted frame or shadow root) at 3x on the copy before OCR or a close-up picture.

**Q2, layout breakpoints by binary search on width.** The test page changes layout at 480, 600, 900 and 1,200 px. The method:
1. A coarse sweep of five widths.
2. Bisection wherever the layout signature changed. The signature is which elements are shown, and the grid column counts.

It found **all four breakpoints exactly**, with 40 renders in 168 ms, against 1,280 for checking every width. Breakpoints tell which widths are worth a lens; the phone and desktop shapes in V1 were guesses.

**Q3, finding overlays with hit tests.** The test page has a 96-button grid with three fixed overlays: a small badge, a faint glass panel and a corner toast.

| Method | Hit tests | Overlays found (of 3) |
| --- | --- | --- |
| Uniform grid, every 64 px | 192 | 2 (missed the 22 px badge) |
| Uniform grid, every 32 px | 768 | 2 (missed the badge) |
| Uniform grid, every 16 px | 3,072 | 3 |
| Blind adaptive quadtree (refine where prediction and measurement disagree) | 5 | **0**: the first five samples all agreed, so it never refined |
| **Guided by controls** (centre and four corners of each control) | **480** | **3**, and it names the 10 controls they partly cover |

The theory lesson: blind sampling, uniform or adaptive, cannot see anything smaller than its spacing; an adaptive tree is only as good as its first samples. Sampling where it matters, on the controls a step may act on, finds every overlay that can block a person, and says which controls each one blocks. Anything that blocks no control does not matter for acting. Pair it with the structure's own list of fixed and top-layer elements to find the rest.

### What round 5 adds (proposals, not locked)

- A 3x copy as the default lens for OCR and close-ups of components.
- Breakpoint search as a cheap first step before any viewport lens.
- Hit tests guided by controls (five points per control) instead of a uniform grid, for the reachable level.

## Round 6 (15:55): a harder test of finding elements again, on the real corpus

Script: `scripts/identity-stress.ts`. It uses the composite corpus (`src/snapshot/corpus/`, 60 queries over real and synthetic web and desktop captures). Each query's element was changed in ways the CI metrics do not test. Two matchers were compared:
- **built**: the locked C9 design: an exact stable hit first, then scored matching that must win by a margin;
- **old**: the ordered strategies, first unique hit.

| Change | Built: right / wrong / refused | Old: right / wrong / refused |
| --- | --- | --- |
| Siblings reordered | 60 / 0 / 0 | 60 / 0 / 0 |
| An exact twin added beside it | 24 / **0** / 36 | 24 / **18** / 18 |
| Moved to the end of the page | 57 / 0 / 3 | 57 / 0 / 3 |
| A banner inserted at the top | 60 / 0 / 0 | 60 / 0 / 0 |
| Renamed and siblings reordered | **60 / 0 / 0** | 53 / **7** / 0 |
| Renamed, and a twin with the old name added | 24 / 18 / 18 | 24 / 29 / 7 |
| **Total** | **285 / 18 / 57** | 278 / 54 / 28 |

What it means:
- **The built design holds up.** It never picked a wrong element except in the last row, and that row is ill-posed: the original was renamed and a twin kept the old name. A person would also say the element with the old name is the one meant.
- **Where it can't tell two elements apart, it refuses** ("could be either of two elements") instead of guessing. The old way guessed wrong in half of those cases. Refusing is the safe answer for a test.
- **The 36 refusals on exact twins are the cost of that safety.** Twins with identical context (same row, same section) can't be told apart by any matcher without a stable id. Real pages usually differ by row context, which the identity already uses.
- My round 1 experiment (E7) and this corpus agree. So scored matching, already locked and built as C9, needs no change. An earlier remark that it "touches a locked decision" was wrong: it **is** the locked decision.

## Round 7 (16:00): the complete offline copy, and human levels on live and copy

Dan, 15:54, then locked at 15:56. Script: `scripts/full-copy.mjs`, Chrome.

The test page has:
- a visible button, a typed field, a covered button;
- `display: none` and `visibility: hidden` buttons;
- a scroll box with a button at its top and one at its bottom;
- a closed shadow root with a visible button, a scroll box, and a hidden button;
- a same-origin frame and a **cross-origin frame** (different origin, out of process). Each has a visible button, a typed field, a button below the frame's fold, and its own closed shadow root;
- a canvas, and a button far below the page fold.

Each element carries its true human level as an attribute, used only for scoring.

**Building the copy, from outside only (52 ms):**
- `DOM.getDocument` with `pierce` on the main target and on a session per out-of-process frame;
- DOMSnapshot on each, for typed values, ticks, selections, scroll positions and paint order;
- a serializer of our own that:
  - writes every shadow root, closed ones too, as an open declarative shadow root;
  - writes every frame as `srcdoc`, recursively;
  - removes scripts and writes values into the markup;
- a clip screenshot of the canvas, swapped in as a picture.

The copy held:
- the closed shadow text;
- the cross-origin frame's text, **including a closed shadow root inside the cross-origin frame**;
- typed values in the main page and in the cross-origin frame;
- the canvas as a picture;
- no scripts.

**Self-check:** 0.24% of pixels differ from the live viewport.

**Human levels, two ways:**
- **Live, from outside only:** DOMSnapshot boxes and styles, ancestor clips (scroll boxes, frame boxes, the viewport), and DevTools hit tests in the session that owns each element. 13 ms for 19 elements. **19 of 19 right.**
- **Copy, measured freely:** everything is open and same-origin in the copy; `checkVisibility`, rectangles, ancestor clips and `elementFromPoint`, after scroll positions are restored. **19 of 19 right.**

Lessons:
- **Inherit scroll positions, or the levels are wrong.** An early run scrolled the live page and the top elements correctly became "reachable by scrolling". Levels describe a moment, so the copy must carry the page's, frames' and boxes' scroll positions, and does.
- **Hit tests and same-process frames:** in a separate check, DevTools' hit test returned a same-process child frame's root instead of its button. The probe falls back to paint order inside that frame. It was not needed in the final run, but stays as a guard.
- **Check the answer key.** One "wrong" answer was my fixture: a button I marked visible sat below the visible part of its 70 px box. Both methods had it right.

## Round 8 (16:45): checking Grok's lazy-engineer session, and what it means for the complete copy

Script: `scripts/scale-experiments.mjs`, Chrome. The test page has a header, a table of N rows with an Edit button each, and a closed shadow root.

| Rows | Fingerprint (node count, content height) | Cut walk (cut at 500 children) | Full `getDocument` (pierce) | DOMSnapshot with rects and paint order |
| --- | --- | --- | --- | --- |
| 1,000 | 11 ms | 15 ms, cut `TBODY:1000` | 38 ms | 67 ms |
| 10,000 | 7 ms | 23 ms | 340 ms | 775 ms |
| 20,000 | 14 ms | 10 ms | 675 ms | 1,991 ms |
| 50,000 | 5 ms | 11 ms | 1,825 ms | 5,007 ms |

- **DOM change events are silent until the tree is pulled:** 0 events before `DOM.getDocument`, 4 after. It confirms Grok.
- **The fingerprint** stayed put when idle and moved when text wrapped onto a new line. It **did not move** for a text change inside the cut table that kept the node count and the height. A change gate needs a second signal: DOM events after the pull, or a frozen screenshot hash.
- **The complete copy on big pages.** The full outside read the locked copy uses costs about 6.8 s at 50,000 rows. The cut walk keeps the page's structure in about 10 to 20 ms at any size. Copying the cut container as plain markup (`DOM.getOuterHTML` of the 50,000-row table body) took 65 ms. Adding up the parts suggested a budgeted copy could be about 100 times cheaper. Measured end to end (round 9), it is 3.6 to 9 times cheaper, not 100. Inside the cut container it loses typed values and closed shadows. The copy marks the container as copied plainly, and a step that needs more there can ask for a full read of just that container.

This goes into the copy's build as its time budget and limits (Dan's 15:57 settings): a child-count cut, plain markup for cut containers, and a full read only where asked.

## Round 9 (17:10): the budgeted complete copy, end to end

Script: `scripts/full-copy.mjs` with `ROWS=50000 BUDGET=1`. The round 7 test page gets a 50,000-row table of text inputs. Budget mode:
- builds the tree one level at a time with DevTools;
- copies any container with more than 500 children as plain markup;
- skips DOMSnapshot.

Typed values come either from outside, through the accessibility tree (`VALUES=ax`), or from an isolated world that page scripts cannot see (`VALUES=iso`, `Page.createIsolatedWorld` plus `DOM.resolveNode`).

| Copy | Build time | Copy size | Content checks | Levels on the copy | Self-check |
| --- | --- | --- | --- | --- | --- |
| Full, no big table | 50 ms | 4.4 KB | all 7 | 19 of 19 | 0.24% |
| Full, 50,000 rows | 7,517 ms | 3.2 MB | all 7 | 19 of 19 | 0.24% |
| Budget, values from the accessibility tree | 2,078 ms | 3.3 MB, one container plainly copied | all 7 | 19 of 19 | 0.24% |
| Budget, values from an isolated world | **832 ms** | 3.3 MB | all 7 | 19 of 19 | 0.24% |

"All 7" means the copy held:
- the closed shadow text;
- the cross-origin frame;
- the closed shadow inside that frame;
- the typed values in the page and in the frame;
- the canvas as a picture;
- no scripts.

Where the time goes:
- **Values through the accessibility tree:** the first accessibility read cost about 1.0 to 1.1 s on the big page (Chrome builds its tree on first use, as Grok's G35 found), and later reads cost 1 to 8 ms.
- **The level-by-level walk:** 450 ms on a page of 250,000 nodes, even with the table cut. Each DevTools call costs more on a big document.
- **Serializing:** 90 ms, including the plain markup of the table.

An early version spent seconds asking DevTools to describe the huge table body before cutting it. The cut has to be decided from the child count alone.

What it means for the locked copy:
- On big pages the budget mode saves 3.6 to 9 times, not 100 times: the round 8 estimate added up parts and missed the walk's cost on a big document. The full read is still fine on ordinary pages (50 ms).
- Reading typed values is a tier choice:
  - **outside** (accessibility tree): about 1 s extra on a huge page;
  - **isolated world**: a few ms, invisible to page scripts but not outside.

  It follows the page-access setting (principle 19).
- In budget mode the levels are measured on the copy; the live-side levels need boxes from outside for the elements outside the cut, which is a few calls per element and still to try.

## Round 10 (19:50): reruns of Grok's round 3 sessions 5 to 12

Script: `scripts/round3-reruns.mjs`; Chrome, Playwright's Firefox (raw BiDi) and WebKit. Results, with Grok's claims, are M51 to M56 and G56 to G71 in the findings ledger.

| # | Rerun | Result |
| --- | --- | --- |
| B1 | Firefox, raw BiDi `locateNodes`, closed shadow root | Both flags (`maxDomDepth: 20`, `includeShadowTree: "all"`): its text in 33 ms. Either flag alone: none. `"open"`: open roots only. Page mutations: 0. |
| B2 | `DOM.getTopLayerElements` with a modal open | An error before the DOM agent is enabled, 0 after `DOM.enable`, 2 after a shallow or deep `getDocument`. |
| B3 | `CSS.forcePseudoState(hover)` on a menu | Page mutations 0; the page's `getComputedStyle` reads `block`, and `matches(':hover')` is true. |
| B4 | WebKit screenshot mutations | 6 by default; 2 with `caret: 'initial'`, with a clip, or with animations allowed. |
| B5 | `isClickable` | True for a button with a listener, a text input, a check box, a summary and a link; false for a plain button. |
| B6 | Tesseract modes against scale | Bordered 11 px button: exact only with PSM 11 at 1x; nothing at 3x. Faint 10 px text: exact in every mode at 1x and 3x. |

The full re-review that follows from all of round 3 is in `composite-compendium.md`, section 9.

## Round 11 (20:10): Grok's open questions on freezing

Script: `scripts/freeze-experiments.mjs`, Chrome.

- **After virtual time, the page's clock never returns to real time.** The page was paused for 300 ms, then released with `advance` (or a 500 ms budget, then `advance`). Over 1 s of real time, the page's `Date.now()` moved 13.7 to 16.3 million ms (3.8 to 4.5 hours), and a 50 ms timer fired 273,117 to 326,024 times, where 20 were expected. There is no policy back to real time. Virtual time is safe only on copies and throwaway pages; on a live page it would wreck timers, sessions and animations. This changes round 1's freeze (M11) into a copy-only technique.
- **A second screenshot while frozen still hangs**, also with a 1 ms budget advance between shots. `pauseIfNetworkFetchesPending` allowed three shots, but timers ran (31,625 ticks), so it is not a freeze.
- For a live page's pictures, animations at rate 0 alone is the safe freeze. Timers keep running, and the page can see its animation clock stop.
