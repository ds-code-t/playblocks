**Plan (Session 5: Hacker)**

Four questions that matter most:

1. Does a tagged PDF (`Page.printToPDF` with `generateTaggedPDF: true` or Playwright `page.pdf({tagged:true})`) yield an extractable accessibility structure or richer text+box data that disagrees usefully with the CDP AX tree / DOMSnapshot (closed shadow, inert/aria-hidden, typed values, below-fold, canvas absence)?  
   Expect: similar to known M15/E5 (text+boxes, no canvas, print events). Surprise: a clean tagged tree that includes roles or is zero-notice.

2. Can `CSS.forcePseudoState` (or sheet injection on a static copy) reveal hover/focus menus, tooltips, and `:hover` content that normal capture misses, and how does notice/cost differ between live page and offline copy?  
   Expect: useful on copies for hidden UI; live page sees style mutations. Surprise: zero-notice force that still paints the menu.

3. What does the chrome.automation extension API (or closest reachable equivalent via debugger/CDP) give versus `Accessibility.getFullAXTree`, especially for modals, top-layer, and collapsed trees?  
   Expect: similar to CDP, possibly with enable cost or headed-only. Surprise: richer tree or headless success without page notice.

4. Does `LayerTree` (snapshot / getLayers) or Chrome Tracing with the screenshot category give cheap compositor/paint evidence that catches canvas ink, overlap, or occluded regions better than DOMSnapshot bounds or hit tests?  
   Expect: coarse like known G30. Surprise: precise paint records or free layer bounds the page never sees.

---

```
BUILD BRIEF

Session 5: Hacker — off-label capture. Use the shared fixtures (F1 lab page primary; F3 for identity/change if cheap). Isolation only: no PlayBlocks imports. Measure median/min/max of 5 runs, wall-clock ms, and page-visible events (the fixture observer). Tag tier and licence. Go beyond this list if a cheap idea appears.

1. Tagged PDF text+structure vs known print (cheapest, most promising)
   Question: Does generateTaggedPDF / page.pdf({tagged:true}) give extractable roles or richer structure than plain printToPDF, and does it still capture closed-shadow / typed / below-fold while missing canvas?
   Fixture: F1 (and one F3 rename if fast).
   Method: Playwright page.pdf({format:'A4', printBackground:true, tagged:true}) or CDP Page.printToPDF({generateTaggedPDF:true, printBackground:true}). Save PDF. Run pdftotext -bbox and (if available) pdfinfo / mutool show or a small pdf.js parse for structure/tags. Compare word count, closed-shadow text, canvas absence against a plain print and against Accessibility.getFullAXTree.
   Measure: time (5 runs), PDF size, words found, presence of shadow text / typed value / below-fold, any role-like tags, events fired (beforeprint/afterprint/media).
   Stuck: tagged PDF contains closed-shadow text + typed value and at least one structural marker the plain PDF lacks. Failed: identical to plain print or missing the known good text.
   Tier: page (print events) or copy (if frozen offline). Licence: none (CDP/Playwright built-in; pdftotext is system).

2. CSS.forcePseudoState on a static copy to reveal hover UI
   Question: Forcing :hover / :focus / :focus-visible on every interactive element of an offline copy surfaces menus or tooltips that normal DOMSnapshot / AX miss, without live-page events.
   Fixture: F1 (copy via page.content() or static HTML + freeze sheet).
   Method: Load the copy in a fresh page (scripts off if possible). Query interactive nodes. For each, CDP CSS.forcePseudoState({nodeId, forcedPseudoClasses:['hover']}) (and :focus). Re-snapshot DOMSnapshot + screenshot + AX. Diff new elements / visibility against unforced copy. Also try a single injected stylesheet on the copy that sets :hover on all.
   Measure: time for force + re-capture (5 runs), number of newly visible nodes, pixel or text diffs, events on the copy (should be near zero).
   Stuck: at least one hover menu or tooltip appears that was absent before, and the original live page saw zero events. Failed: no new content or copy throws.
   Tier: copy. Licence: none.

3. LayerTree snapshot / getLayersForNode for compositor evidence
   Question: LayerTree gives usable bounds, paint order, or canvas/overlap reasons that DOMSnapshot and hit-test grids miss.
   Fixture: F1 (canvas, overlay, modal).
   Method: CDP LayerTree.enable; LayerTree.makeSnapshot or LayerTree.getLayersForNode on canvas and overlay nodes; also LayerTree.snapshotCommandLog if available. Dump layer tree (bounds, reasons, children). Compare against DOMSnapshot boxes and a 100-point hit-test grid.
   Measure: time (5 runs), layer count, presence of canvas layer, overlap flags, any extra bounds not in DOMSnapshot.
   Stuck: canvas or click-through overlay appears as a distinct layer with a reason the other sources lack. Failed: empty or identical to known coarse LayerTree (G30).
   Tier: out (CDP). Licence: none.

4. Chrome Tracing with screenshot category (short trace)
   Question: A brief Tracing.start that includes the screenshot category yields frame images or paint records cheaper or cleaner than Page.captureScreenshot, and what events fire.
   Fixture: F1.
   Method: CDP Tracing.start({categories:'disabled-by-default-devtools.screenshot,blink,cc', transferMode:'ReturnAsStream'}). Wait 200–400 ms or one animation frame. Tracing.end. Parse the stream for screenshot events or layer dumps. Compare one extracted frame to a normal screenshot (pixel diff threshold 24).
   Measure: time to start+stop+parse (5 runs), number of frames, file size, page events (resize/mutation), whether canvas ink is present.
   Stuck: at least one usable frame appears and the page sees fewer or equal events than a fullPage screenshot. Failed: empty trace or hang.
   Tier: out. Licence: none.

5. Headless --dump-dom after virtual-time freeze (off-list creative)
   Question: Launching Chrome with --headless --dump-dom --virtual-time-budget=5000 on the F1 URL (or a data: URL of the fixture) produces a frozen DOM dump that includes closed-shadow text and typed values without Playwright, and what is missing.
   Fixture: F1 served or inlined.
   Method: Child process chrome --headless=new --dump-dom --virtual-time-budget=10000 --timeout=15000 <fixture-url>. Capture stdout. Compare length, closed-shadow presence, canvas absence against Playwright page.content() and DOMSnapshot string table.
   Measure: wall time (5 runs), dump size, presence of known hidden text.
   Stuck: dump contains closed-shadow and typed value text that a plain outerHTML misses. Failed: missing those or crash.
   Tier: out. Licence: none (Chrome binary).

6. Minimal pdf.js parse of the tagged PDF for structure (off-list creative)
   Question: A small pdf.js (or pdf-lib) script can extract the tagged structure / structure tree from the PDF of experiment 1 faster or more usefully than pdftotext -bbox alone.
   Fixture: PDF from #1.
   Method: Load the PDF with pdfjs-dist (or equivalent MIT-friendly parser). Walk the structure tree or getTextContent with positions. Count roles or marked content. Compare to CDP AX node count.
   Measure: parse time (5 runs), number of structural nodes recovered, agreement on closed-shadow text.
   Stuck: recovers a tree-like structure with roles or marked content that pdftotext lacks. Failed: only raw text or licence conflict.
   Tier: out (post-process). Licence: pdfjs-dist is Apache-2.0 (shippable).

You may add any cheaper probe that fits the isolation rules (e.g. DOM.getTopLayerElements, forcePseudo on live vs copy notice delta, Firefox Marionette accessibility walk if the binary is present). Report every failure with the exact error text. Environment notes required for every RAN claim.
```

Build: paste the brief, run the experiments in order, keep exact code + raw output for every RAN claim, and return the full session file in the required format when done.