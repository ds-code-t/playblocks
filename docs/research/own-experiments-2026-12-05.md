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
