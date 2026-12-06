**Short plan**

The three or four questions that matter most:

1. Can network/HAR response data fused with DOMSnapshot layout boxes reliably flag virtualized or content-visibility content that “should” be on screen but is not drawn (F1 virtual list, content-visibility)?
2. Do simple perceptual hashes of control crops (screenshot + AX role/name) give stable identity features across F3 renames/reorders/inserts better than text+neighbour matching?
3. Does a short time series of DOMSnapshots (or screenshot diffs) after the known freeze sequence reveal which regions are stable vs still changing (CSS animations, timers, virtual lists)?
4. Can hit-test grids + OCR (or printToPDF boxes) on disagreement points expose silent visual changes or canvas-only content that structure misses?

**Expect:** Network+layout catches the virtual list cheaply and cleanly. Perceptual hashes work for simple controls but drift on style/text changes. Time series after freeze shows most nodes stable, with residual CSS animation or timer effects visible in pixels. Hit-test+OCR finds canvas and click-through cases.

**Surprise:** If perceptual hashes remain stable enough to recover all F3 targets with low false matches, or if a pure time-series of backendNodeIds + bounds already separates stable chrome from dynamic content without any screenshot.

```
BUILD BRIEF

Session 8 Wildcard — creative recombinations of known blocks. Standalone Node + Playwright + CDP only. No PlayBlocks imports. Use the shared fixtures (F1 lab, F2 big, F3 changed). Measure median/min/max of 5 runs, wall-clock ms, and what the page could notice (observer from fixtures). Tag claims RAN only with real output. Tiers: out (CDP/DevTools), iso, page, any, copy. Licences noted.

Cheapest / most promising first. You may go beyond this list.

1. Network + layout for “should be visible but isn’t”
   Question: Does recorded REST response length (or body size) vs number of layout boxes in DOMSnapshot correctly flag the virtual list on F1 (and content-visibility regions)?
   Fixture: F1 (and F2 variant if cheap).
   Method: Enable Network domain, load F1, collect response for the virtual-list endpoint; take DOMSnapshot; count layout-having nodes inside the list container vs response length.
   Measure: median/min/max ms for Network.getResponseBody + DOMSnapshot; discrepancy count; observer events.
   Stuck: detects 200 vs ~8 drawn with zero page calls. Failed: misses it or needs page script.
   Tier: out. Licence: none (CDP).

2. Perceptual hash of control crops as identity feature
   Question: Can a cheap perceptual hash (e.g. average hash or dHash of a 64×64 crop) of each button/input/checkbox plus AX role/name recover the four changed targets on F3 better than first-exact or simple scored match?
   Fixture: F1 then F3 (or live then mutated).
   Method: Screenshot (or clip via CDP), crop known control boxes from DOMSnapshot/AX, compute simple hash (pure JS or sharp), store (hash, role, name, neighbours); after changes re-hash and match by hash distance + role.
   Measure: median/min/max ms for crop+hash of ~10 controls; recovery rate of the 4 targets; page notice.
   Stuck: recovers ≥3/4 with hash distance threshold, low false positives. Failed: all drift or slower than text match.
   Tier: out. Licence: sharp (Apache-2.0) if used; pure JS preferred.

3. Time series of DOMSnapshots for stable regions
   Question: After the known freeze (Animation.setPlaybackRate 0 then virtual time paused), do 5 DOMSnapshots 100–200 ms apart show which nodes keep the same backendNodeId + bounds (stable chrome) vs which move or appear/disappear?
   Fixture: F1 (has CSS animation + JS timer).
   Method: Freeze sequence; take 5 DOMSnapshots; compare node sets by backendNodeId and box deltas.
   Measure: median/min/max ms per snapshot; count of stable vs changed nodes; observer events.
   Stuck: most nodes stable, animation/timer regions show residual change or none after freeze. Failed: everything drifts or freeze incomplete.
   Tier: out. Licence: none.

4. Hit-test grid + OCR on disagreement regions
   Question: On F1 (modal + click-through overlay + canvas), do points where hit-test returns backdrop/overlay or no node but screenshot has non-background pixels, and OCR of those clips, surface canvas text or silent paint?
   Fixture: F1.
   Method: Coarse hit-test grid (DOM.getNodeForLocation); screenshot; for hits that are backdrop or empty but pixel variance high, OCR the clip (tesseract.js or system).
   Measure: median/min/max ms for grid + OCR of ~5 clips; number of canvas/overlay detections; observer events.
   Stuck: finds canvas words and click-through button without page script. Failed: too slow or misses them.
   Tier: out. Licence: tesseract.js (Apache-2.0).

5. Mutation records + screenshot pixel-diff regions for silent changes
   Question: Can CDP DOM.childNodeInserted/removed (or page MutationObserver in iso world) plus a before/after screenshot diff locate visual changes that have no DOM mutation (pure CSS, canvas redraw, animation)?
   Fixture: F1 (CSS animation, timer).
   Method: Install observer / enable DOM domain; take screenshot; wait 500 ms; take second; compute simple pixel-diff bounding boxes; correlate with mutation count.
   Measure: median/min/max ms; number of silent visual regions found; observer events.
   Stuck: finds animation region with 0 DOM mutations. Failed: only catches DOM changes or too noisy.
   Tier: out / iso. Licence: none (or pixelmatch MIT).

6. (Off-list) PrintToPDF text boxes + hit-test / colour for white-on-white confirmation
   Question: Do PDF text boxes that have near-zero contrast against blended background (from screenshot sample) confirm the known white-on-white case, and do they match top hit-test node?
   Fixture: F1.
   Method: Page.printToPDF; extract boxes (pdftotext -bbox or pdf-lib); sample screenshot colour at box centre; compare to hit-test.
   Measure: median/min/max ms; contrast detections; matches.
   Stuck: flags the white-on-white text. Failed: misses or expensive.
   Tier: out (print media events noticed). Licence: none or pdf-lib (MIT).

7. (Off-list) LayerTree paint reasons + screenshot clip OCR for canvas/iframe map
   Question: Do LayerTree reasons (Canvas, Overlap, IFrame) plus a single screenshot clip of those layers give a cheap “where to trust pixels” map that finds the canvas words?
   Fixture: F1.
   Method: LayerTree.getLayers; for Canvas/IFrame layers take screenshot clip; OCR.
   Measure: median/min/max ms; canvas detection success.
   Stuck: locates canvas without full-page OCR. Failed: layers too coarse.
   Tier: out. Licence: tesseract.js (Apache-2.0) if used.

Report exact code, real output, environment, tier, and what the page noticed for every RAN claim. Failures that teach are good. You may invent and run additional combinations.
```

(This brief is under 8k characters. Build may expand it.)