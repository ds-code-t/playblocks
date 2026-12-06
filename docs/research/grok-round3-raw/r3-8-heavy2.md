**What surprised you?**

I expected network body length vs DOM string/layout text to flag the virtual list cleanly (it did: 200 vs 8). I did not expect the string table to contain the entire page script, so a substring search for the canvas phrase returns true while exact equality returns false. That makes the raw string table unsafe as a “exists somewhere” index for matchers that must ignore truth keys or script text.

I expected CSS transforms to affect hit-tests and pixels. I did not expect DOMSnapshot `bounds` to track the transformed box while `offsetRects` stayed fixed at the layout box. Hit-testing followed the moving bounds. After the freeze, residual pixel change on the animation band went to zero while the timer kept ticking. Mutation count stayed at 0 for the animation, for `input.value` assignment and for a canvas redraw; only `setAttribute` raised it. Pixels and the mutation counter are independent clocks.

dHash of an element’s own box survived a rename (distance 16 still matched) and a modal dim better than the accessible name. It collapsed on any pair that shares a rectangle (glass over button, distance 0) and on identical labels after a reorder. Top-layer membership is not the same fact as AX-tree collapse: a manual popover has a backdrop and stays in a large tree; a modal collapses the tree and saturates the hit-test grid with backdrop. `ignorePointerEventsNone` while a popover backdrop is open disagrees everywhere; after the popover is hidden it outlines the glass and also returns the `inert` div (whose computed `pointer-events` is `auto`). Forced-colours and achromatopsia repaint CSS elements and leave a `fillText` canvas at 0 changed pixels.

`backendNodeId` survived modal open/close and changed on reload. A Playwright selector engine runs in the page; only `queryAll` is invoked; it can return nodes and nothing else.

**What would you push further?**

1. Dual hit-test (`ignorePointerEventsNone` true vs false) after top-layer backdrops are cleared, as a map of inert and click-through regions. One inert div dirtied a lattice; the exact rule is still open.
2. Identity features that survive identical labels and shared rectangles. dHash of the own box is useful but collides; a small surrounding context crop, or a hash plus neighbour text, may separate the Edit buttons.
3. Creative thread: freeze sequence plus a short time series of LayerTree reasons and residual pixel diffs. After `Animation.setPlaybackRate` 0 the animation band froze, the timer did not, and one layer still reported the transform as active. Measuring which layers stay “active” and which pixel bands still move gives a cheap “still changing after freeze” signal without a full screenshot series.

**What should a second Build loop run?**

```
BUILD LOOP 2

Re-tests and extensions of the wildcard runs. Same environment assumptions (headless Chrome 156 shell, Playwright 1.64, Node 22). Fixtures F1/F3. Measure median/min/max of 5 where timed. Observer from the fixture. Cheapest first.

1. Freeze residual (re-test W11 / W2)
   Question: After Animation.setPlaybackRate 0 then virtual-time pause, do bounds, hit-tests and a 200 ms pixel band stay identical, and does the timer still advance?
   Fixture: F1.
   Method: Freeze sequence; record #anim bounds and a hit-test at the frozen box; wait 200 ms wall; re-measure bounds, hit-test, travel-band pixel frac, tick count.
   Measure: median/min/max ms; pixel frac; tick delta; observer.
   Stuck: bounds and hit-test identical, band frac 0, ticks unchanged under virtual time. Failed: residual movement or timer stopped only by one of the two calls.
   Tier: out. Licence: none.

2. Dual hit-test map of inert and glass (re-test W7b)
   Question: With the popover hidden, does a coarse lattice of ignorePointerEventsNone disagreements outline every inert region and the glass, and does elementFromPoint still skip the inert node?
   Fixture: F1.
   Method: hidePopover; lattice of dual hit-tests; collect disagreeing points; check computed pointer-events and elementsFromPoint on the inert box and the glass.
   Measure: call count, ms, number of disagree points inside each known box; observer.
   Stuck: glass and inert both appear in the disagree set; elementFromPoint skips inert. Failed: inert missed or full-viewport disagree.
   Tier: out. Licence: none.

3. PDF text vs layout text vs network (extension of W13 / W1)
   Question: Which strings appear in the print PDF text layer, in DOMSnapshot layout text, in the string table, and only in the network body?
   Fixture: F1.
   Method: Page.printToPDF; extract text (pdfjs-dist); compare sets against snapshot layout text, string table, and the 200-order response.
   Measure: median/min/max ms for print; presence/absence of canvas phrase, closed-shadow text, content-visibility text, display:none text, 192 missing orders; beforeprint/afterprint/mediaChange counts.
   Stuck: PDF has closed-shadow and off-screen content-visibility text, lacks canvas words and the 192 network-only orders. Failed: canvas words appear or print events absent.
   Tier: out (print media noticed). Licence: pdfjs-dist Apache-2.0.

4. dHash plus one-pixel context crop (extension of W4)
   Question: Does expanding each control crop by 4 px on each side separate the glass from the button under it, and separate the three identical Edit buttons after reorder, while still matching the renamed Save?
   Fixture: F1 vs F3 (dialog closed).
   Method: Same dHash (9x8) on the expanded crop; greedy match; compare recovery of the four changed targets and collision count.
   Measure: recovery counts; distance of Save; observer.
   Stuck: glass/button distance > 0 and Edit buttons no longer cycle; Save still matched. Failed: still collides or Save lost.
   Tier: out. Licence: none (hash already in prior script).

5. LayerTree after freeze (extension of W14)
   Question: After the freeze sequence, which layers still report an active animation or canvas, and does a clip of the named canvas layer still OCR to the drawn words?
   Fixture: F1.
   Method: Freeze; LayerTree.getLayers; note reasons and transform state on #anim and the canvas layer; OCR the canvas layer clip (tesseract.js).
   Measure: layer descriptions; OCR text and confidence; observer.
   Stuck: canvas layer still named and OCR succeeds; #anim no longer reports active transform. Failed: OCR misses or layer state unchanged.
   Tier: out. Licence: tesseract.js Apache-2.0.
```

**Your final version of the session file.**

```markdown
# Grok round 3, session 8: wildcard (loop 1)

Date: 2026-12-05. Combinations of DevTools, pixels, network and a selector engine on the shared lab fixtures. No PlayBlocks imports. Loop 1; a second Build loop is planned.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), kernel 6.12.8+, x86_64, 2 CPUs, about 4 GB RAM |
| Browser | Chrome Headless Shell, Google Chrome for Testing 156.0.8078.4 (Playwright revision 1248). Not full Chrome. |
| Playwright | 1.64.0 |
| Node | v22.23.3 |
| Python | 3.10.22 (used only to read JSON, not to drive the browser) |
| Headless or headed | headless |
| Viewport | 900 x 700, deviceScaleFactor 1 |
| Hardware | No GPU, no `/dev/dri`, no NVIDIA. The shell ships SwiftShader `libvk_swiftshader.so`. |

Could not run, and why:

- Firefox and WebKit: those Playwright browsers are not installed. Only the headless shell is on disk.
- Tesseract binary, poppler, AT-SPI, Orca, GTK `gi`, Qt, Electron, WinForms: not installed. `apt-get` fails with `setgroups: Operation not permitted`. No screen reader and no F4 desktop app.
- A vision model: none on this machine.
- F4: no Windows, no GTK, no Qt, no Electron.

Fixture change, one line: the pasted `server.mjs` splits the HTML across adjacent template literals. Node parses that as a tagged template and throws `TypeError: variant is not a function`. Literals were joined with `+`. The HTML bytes are the ones in the prompt.

## 2. Summary

- The REST body has 200 orders. The DOM string table and the layout text have 8. The other 192 exist only in the network log.
- Canvas words are not in the string table as their own string. The page script source is, and that script contains the characters `CANVAS TOTAL 42`, so a substring search of the string table lies.
- Stripping `data-truth` attribute pairs still leaves `data-truth` and `edit-a` in the string table.
- DOMSnapshot bounds follow the CSS transform. `offsetRects` stay put. Hit-testing follows the moving box. Pixels of the travel band change. The save button's pixels do not. The page's mutation counter stays at 0.
- Setting an input's `.value`, or redrawing a canvas, changes pixels and not the mutation counter. `setAttribute` does the opposite.
- A manual popover is in the top layer, with a `::backdrop`, and the accessibility tree stays large (147). A modal cuts that tree to 30 and makes 97 of 99 hit-tests the backdrop. With both open, the top layer lists both and the accessibility tree stays collapsed on the dialog.
- `ignorePointerEventsNone` on an open popover hits that backdrop everywhere. After the popover is hidden the same pair finds the glass and also the `inert` div.
- Forced colours and achromatopsia repaint the header and the save button and leave the canvas clip at 0 changed pixels.
- dHash of a control's own box survives a modal dim and a renamed Save (distance 16, still the match). It cannot tell the glass from the button under it (same rectangle, distance 0), and it cannot tell reordered identical Edit buttons apart.
- `backendNodeId` of `#save` stays the same across open and close of the dialog and changes after reload.
- A Playwright selector engine that only returns nodes adds no global and no mutation. Playwright calls `queryAll`, not `query`. Returning a non-node throws.
- Later runs: `Animation.setPlaybackRate` 0 freezes the CSS animation (band pixels 0) and does not stop the timer. Virtual-time pause stops the timer. Clip OCR reads the canvas words and fails on flat white-on-white clips. The PDF text layer has closed-shadow and off-screen content-visibility text and lacks the canvas words. Print events are visible to the page.

## 3. Results table

| # | Claim | Tag | Tier | What the page could notice | Numbers (ms) | Verdict |
|---|---|---|---|---|---|---|
| F0 | F1 draws 8 of 200; F3 dialog stays up and popover stays open | RAN | page | The fixture's own script | load not timed | Holds |
| W1 | Network body 200 orders; string table and layout text have 8. Canvas phrase absent as its own string. Closed shadow text present. `display:none` and closed `<details>` and content-visibility text have no layout text. `#cv` still has a box at y=1813. Typed value is in `inputValue`, not layout text. | RAN | out | Observer all zero after reset | snapshot median 2.6, min 2.4, max 4.6 (8 computed styles). Cheap re-run with only `display`: median 1.7, min 1.6, max 2.3 | Holds |
| W1b | After deleting `data-truth` pairs, the string table still contains `data-truth` and `edit-a` | RAN | out | Nothing | 32 truth keys set aside, including the closed shadow button | Holds. Do not hand the raw string table to a matcher |
| W2 | Snapshot bounds of `#anim` move with the transform. `offsetRects` stay `[0, 32, 30, 30]`. Save pixels do not change. Travel-band pixels do. | RAN | out | Observer all zero across snapshots and `Page.captureScreenshot` | screenshot median 44.2, min 37.7, max 58.5. Snapshot median 2.7, min 2.4, max 3.7. One hit-test median 0.9, min 0.7, max 1.3 | Holds. Bounds are not pre-transform layout |
| W3 | 350 ms of CSS animation: mutation 0, 1860/7480 band pixels differ (frac 0.2487). Save button 0/987. Assigning `input.value` and redrawing the canvas: mutation 0, fracs 0.1297 and 0.1446. `setAttribute`: mutation 1, pixels 0 | RAN | out for the animation and the screenshots; page for the value, canvas and attribute writes | Those writes. Screenshots added nothing to the observer | single waits, not a 5-run median | Holds |
| W4 | Greedy dHash, truth keys removed before match: frozen F1 vs itself 12/14. The two misses are glass swapped with the button (distance 0). F1 vs F3 with dialog closed 9/14. The extra misses are the three identical Edit buttons after the reorder. Save rename distance 16, still matched. Under a modal, background AX names go null and the name matcher scores 0/2; dHash still scores 12/14 | RAN | out for capture; page for `showModal` / `close` | Capture itself: observer all zero. Feature JSON does not contain `data-truth` | one pass each, not timed as a median | Holds, with the collisions above |
| W5 | Popover: AX 147, top layer `backdrop` + `#pop`, 0/99 hit-tests are backdrop. Popover hidden: AX 141, top layer empty. Modal: AX 30, top layer `backdrop` + `#dlg`, 97/99 backdrop. Both: AX stays 30, top layer has 4 nodes (dialog and popover). Fractional hit-test is rejected | RAN | out for the reads; page for show/hide | Reads on the popover-only state: observer all zero. `showModal`: mutation 1, focus 1, blur 1 | AX median 4.1 / 4.2 / 1.5 (popover / none / modal), min 3.5 / 3.7 / 1.3, max 8.9 / 5.8 / 2.2. Top layer median 0.8 / 0.5 / 0.6. Hit grid one pass 165.8 and 120.2 | Holds. Top layer is not the same fact as AX collapse |
| W6 | Forced colours: header frac 0.9997, save 0.7234, ghost 0.3059, canvas 0. `mediaChange` 1. Achromatopsia: header 0.9872, save 0.6565, ghost 0, canvas 0, `mediaChange` 0. `prefers-reduced-motion: reduce` does not stop `#anim` (band frac 0.2487) and the listener fired 2 | RAN | out | Forced-colours and reduced-motion media events. Not the vision emulation | single shots. Cheap re-run repeated header 28792/28800 and canvas 0/10400 for both filters | Holds. Colour emulation separates canvas ink from CSS paint |
| W7 | With the popover open, every root sample disagrees `::backdrop` vs the page. Disagreement subdivision took 93218.3 ms, 82,837 points, 82,386 disagreements. Only 1.3% of them sit in the glass box | RAN | out | Observer was not reset, so its counts are the load, not the walk | one run. One hit-test median 0.8, min 0.6, max 1.3 | Holds as a negative. Do not subdivide on this flag while a popover backdrop is up |
| W7b | Popover hidden. Point (680, 90): normal `#under`, ignore `#glass`. `elementFromPoint` is `#under`. Root samples: 0 disagreements. Lattice 2049 ms, 2,748 calls, 455 disagreements. 116 of them inside the glass. The rest are the full-width inert band. That node's computed `pointer-events` is `auto` and its HTML is `<div inert>` | RAN | out, plus one page `elementFromPoint` and `hidePopover` | After reset: observer all zero | lattice once, 2049 ms | Holds. The flag also surfaces inert |
| W8 | `#save` backendNodeId 47, 47, 47 across modal open and close. After reload: 108. On F3: 167 | RAN | out for the ids; page for show/close/reload | Reload is a navigation | Cheap re-run printed the same 47 and 108 | Holds. The id does not survive reload |
| W9 | Read-only engine: median 1.6, min 1.4, max 2.8, mutation 0, no new global. Side effects placed in `query` never ran. The same side effects in `queryAll`: `ENGINE_RAN` is 1, attribute `from-engine`, mutation 1, text `Save`. `queryAll` returning `'nope'` throws `Cannot use 'in' operator to search for 'nodeName' in nope` | RAN | page | A writing engine adds a global and a mutation. A reading engine does not | median of 5 for the read | Holds. An engine cannot return a JSON payload. It can return a node |
| W10 | F3 vs F1 pixel shift. Dialog open: best dy 0, frac 0.9165. Dialog closed: best dy 50, frac 0.061. dy 0 after close is 0.133. Close causes mutation 1 | RAN | out for the shots; page for `close()` | That one mutation. Animations were paused first | one registration, step 4 px | Holds. The backdrop hides the 50 px banner shift |
| W11 | `Animation.setPlaybackRate` 0 freezes `#anim` (bounds stay at x=82.22; travel band 0/6600) and does not stop `setInterval` (ticks +24). Observer stays at zero. Snapshot median 2.5 ms | RAN | out | Observer all zero | snapshot median 2.5 | Holds |
| W11b | Virtual-time pause: 400 ms of wall time, ticks 37 then 37 | RAN | out | Observer all zero | single wait | Holds |
| W12 | Clip OCR reads `CANVAS TOTAL 42`, `Save`, and `Under the glass` (confidence 94–96). White-on-white and fully transparent clips are flat (range 0) and OCR returns `I`, not the DOM string. Canvas recognise median 32.3 ms. The page notices nothing | RAN | out | Observer all zero | canvas median 32.3 | Holds |
| W13 | The PDF text layer has the invisible strings, the closed-shadow button, and the off-screen content-visibility text, and does not have the canvas words. Print is visible to the page: `beforeprint` 1, `afterprint` 1, `mediaChange` 2. Five later prints: median 7.8 ms, and 5 / 5 / 9 on those counters | RAN | out | beforeprint, afterprint, mediaChange | print median 7.8 | Holds |
| W14 | The canvas layer is named as an accelerated canvas. After the freeze, `#anim` still says the transform animation is active. `#glass` has no layer | RAN | out | Observer all zero | not timed as median | Holds |

## 4. Experiments

Truth keys: `stripTruth` copies `data-truth` into a Map keyed by `backendNodeId`, then deletes those attribute pairs. Matchers see boxes, hashes and accessible names only. The scorer joins on `backendNodeId` after the match. Feature JSON was checked: it does not contain the substring `data-truth`.

### F0 fixture check

Question: does the lab page do what the prompt says, after the template-literal fix?

Code: `check-fixtures.mjs`. Command: `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node check-fixtures.mjs`.

Output (exact):

```
{
  "ver": "156.0.8078.4",
  "errors": [],
  "info": {
    "ready": true, "ticks": 14, "rows": 8,
    "rowText": ["Order 1000","Order 1001","Order 1002","Order 1003","Order 1004","Order 1005","Order 1006","Order 1007"],
    "popOpen": true, "name": "Ada Lovelace", "agree": true, "size": "Large",
    "truth": 31, "shadowOpen": false, "saveBg": "rgb(10, 120, 60)"
  },
  "f3": {
    "truth": 32, "save": "Save changes", "order": ["row-c","row-a","row-b"],
    "modal": true, "name": "Ada Lovelace", "banner": true, "popOpen": true
  }
}
```

### W1 network plus string table plus layout

Question: which orders exist only in the response body, and which other lab strings are layout text?

Driver: `node run.mjs` function `w1`. Network was enabled before navigation. Snapshot after `prepare` and `__resetSeen`.

Output counters:

```
responseItems 200, requestIds 1
ordersInStringTable 8, ordersInLayoutText 8
stringTableSize 167, layoutNodes 108, domNodes 126
snapMs { median 2.6, min 2.4, max 4.6, n 5 }
present: canvas phrase false; Decorative label, Ghostwhite secret, Clearink note, Hidden panel text, Inert action, Closed shadow action, Details body text, Content-visibility text, Bottom text, Ada Lovelace, Are you sure? true; "Popover content" false
layoutHas: Decorative, Ghostwhite, Clearink, Inert action, Closed shadow action, Bottom text true; canvas, Hidden panel, Details body, Content-visibility text, Ada Lovelace, Popover, Are you sure? false
cvBox { x:0, y:1813, w:900, h:120, missing:false }
nodispHasLayout false
adaViaInputValue true, inputCheckedCount 1
truthKeptAside 32, attrPairsStillNamedTruth false
stringTableStillHasEditA true, stringTableStillHasTruthName true
notice: all zeros, globals []
```

Catch: the popover's text node is the string `"Popover content "` with a trailing space (seen in W2b). An exact lookup misses it. The same snapshot's string table contains the whole page script, and that script's source includes `fillText('CANVAS TOTAL 42'`. Exact equality correctly says the canvas words are not their own string. A substring search would say they are.

### W2 three clocks on one animation

Question: do layout bounds, hit-tests and pixels move together?

Five snapshot-plus-screenshot pairs, 80 ms apart, no virtual time, animations left running. Then `offsetRects` on three frames 200 ms apart (`follow.mjs` `w2b`).

Bounds x and transform tx: 82.22, 102.22, 119.98, 139.98, 159.98. y stays 32. backendNodeId stays 17. Save's id stays 111. `boundsSame` is false on every later frame.
`offsetRects` on the next three frames: `[0, 32, 30, 30]`, `[0, 32, 30, 30]`, `[0, 32, 30, 30]` while bounds x goes 82.22, 108.88, 135.55.

Pixel frac against frame 0, channel threshold 24: travel band (x 0..220) 0.1507 then 0.2225. The first frame's own box 0.6774 then 0.9355. Save button 0.

Hit-tests at the first frame's y, x = 92, 162, 232, eight rounds: mostly `BODY`, then three rounds of `DIV#anim` at x=92. The hit target moves. It does not stay on the offset box.

Notice after the series: all zeros, globals [].

### W3 mutation counter versus pixels

Question: which visual changes are silent to MutationObserver?

After reset, two screenshots 350 ms apart while the animation runs. Then three page writes, each between a reset and a second shot.

```
anim band 1860/7480 frac 0.2487 mae 110.49, mutations 0
save during that wait 0/987, mutations 0
input.value = 'Grace Hopper' 485/3738 frac 0.1297, mutations 0
canvas redraw 'OTHER WORDS' 1504/10400 frac 0.1446, mutations 0
setAttribute('data-probe','1') 0/987, mutations 1
```

Globals stayed empty. The animation is the only one of these that did not need a page script.

### W4 dHash as an identity feature

Question: can a perceptual hash of each control's box match F1 to F3 without reading `data-truth`?

dHash is 9x8 grayscale, 64 bits, hamming distance, greedy one-to-one. Animations paused with `Animation.setPlaybackRate` 0 before the shots. Boxes come from DOMSnapshot after truth attributes are removed.

```
self (frozen F1 vs itself): hash 12/14, name 8/12, leaked false, notice all zero
hash misses: #glass ↔ #under, distance 0
#anim distance 2 (still matched)
#cv2, edit buttons, #save distance 0

F1 vs F1 with modal: hash 12/14, name 0/2
#save distance 1, #anim distance 44 (still paired with itself)
background AX names are null

F1 vs F3, dialog still open: hash 9/14, name 0/2
#save distance 16, ax "Save" vs null, truth still save↔save
edit nth(0) truth edit-a ↔ edit-c, distance 0 (same for the other two, cycled)

F1 vs F3, dialog closed: hash 9/14, name 5/12
same edit cycle and the same glass swap
#save distance 16, ax "Save" vs "Save changes", truth matched
```

The glass and the button share one box (both 600, 72, 180, 40), so both crops are the same pixels. Identical labels plus a reorder cannot be recovered from the hash or from the accessible name "Edit".

### W5 accessibility tree plus top layer plus hit-test

Question: does "in the top layer" mean "modal"?

Popover open (the fixture's default): AX 147 (7 buttons, 39 StaticText), ignored 12. Top layer nodeIds describe as `::backdrop` and `DIV#pop`. A 99-point grid (step 80) has backdrop 0. Names include `BUTTON#under` 2 and `HEADER` 11. Grid 165.8 ms. Notice all zero.

Popover hidden: AX 141, top layer `[]`. AX median 4.2.

Modal only: AX 30, roles dialog 1, button 1, StaticText 2, ignored 22. Top layer `::backdrop` and `DIALOG#dlg`. Grid backdrop 97, `P` 1, `DIALOG#dlg` 1. Grid 120.2 ms. AX median 1.5.

Both: AX still 30. Top layer four nodes: backdrop, `#dlg`, backdrop, `#pop`.
`DOM.getNodeForLocation` x=10.7 y=10.2:

```
Error: cdpSession.send: Protocol error (DOM.getNodeForLocation): Invalid parameters
```

### W6 forced colours and achromatopsia versus the canvas

Question: can a colour emulation mark CSS paint and leave canvas ink alone?

Animations paused. Clips from snapshot boxes. Threshold 24.

```
forced-colors active:
  header 28792/28800 frac 0.9997 mae 558.22
  canvas 0/10400 frac 0 mae 0
  save 714/987 frac 0.7234
  ghost 553/1808 frac 0.3059
  mediaChange 1, mutations 0
prefers-reduced-motion reduce, playback put back to 1, 300 ms:
  anim band 1860/7480 frac 0.2487
  mediaChange 2
achromatopsia, compared with a shot taken after the emulation is set, page listener read before it is cleared:
  header 28430/28800 frac 0.9872
  canvas 0/10400
  save 648/987 frac 0.6565
  ghost 0/1808
  mediaChange 0
```

No CDP error from either emulation. The cheap re-run (section 7) repeated the header and canvas fractions exactly, and `mediaChange` 0 for achromatopsia only if the listener is reset after the call has had 150 ms to flush. Resetting immediately after the call counted a late event from the previous `forced-colors` clear.

### W7 dual hit-test, two ways

Question: can the disagreement between `ignorePointerEventsNone` false and true outline the glass, cheaply?

Popover left open (fixture default). Five root points all disagreed. Subdivision of every disagreeing cell: `sparseMs` 93218.3, `sparseCalls` 82837, `sparseDisagree` 82386. After a lattice on top: 183,136 calls, 91,080 disagreements, bounds the whole viewport, 1,139 of them inside the glass (frac 0.013). Sample (1, 1): normal `HEADER`, ignore `::backdrop`.

That run's observer was never reset. Do not read those mutation counts.

Popover hidden, then reset (`follow.mjs` `w7b`):

```
(680,90) normal BUTTON#under, ignore DIV#glass, disagree true
(100,90) both DIV#stage
(100,10) both HEADER
elementFromPoint(680,90) BUTTON#under
sparse root disagreements 0
lattice ms 2049, calls 2748, disagree 455
bounds minX 0 minY 72 maxX 896 maxY 256
glass box x 600 y 72 w 180 h 40
inGlass 116, fracInGlass 0.255
notice all zero
```

Seeds at y=88, x=608..768 are the glass. Seeds at y=248 span the width.
`probe3.mjs` on (200, 248) with the flag true:

```
pointer-events: auto
display: block
html: <div inert="" data-truth="inert"><button id="inertbtn" ...>Inert action</button></div>
```
`elementsFromPoint(200, 248)` returns only BODY and HTML. The flag's name says pointer-events. It also returns inert.

### W8 backendNodeId

Question: does the id survive a modal, and a reload?

```
before 47, during 47, after 47, anim 12
reloaded 108, anim2 73, f3 167
sameAcrossModal true, sameAcrossReload false
```

Cheap re-run C1 printed the same 47 and 108.

### W9 selector engine

Question: can a registered engine return capture data without writing the DOM?

Read-only `labcap` `query` and `queryAll` only call `querySelector`): median 1.6, min 1.4, max 2.8, mutations 0, globals [].

A stash and a `setAttribute` placed in `query` did not run. Playwright's injected script calls `queryAll` (`_engines.get(part.name).queryAll`). `window.ENGINE_RAN` stayed 0 and the attribute stayed null. That first result is real and it is the wrong hook.
`probe4.mjs`, side effects inside `queryAll`:

```
{ "text": "Save", "after": { "ran": 1, "attr": "from-engine",
  "seen": { "mutation": 1, and every other counter 0 },
  "globals": ["ENGINE_RAN"] } }
```
`probe5.mjs`, `queryAll` returns `['nope']`:

```
ERR locator.textContent: TypeError: Cannot use 'in' operator to search for 'nodeName' in nope
```

The earlier `labbad` error, from a `query` that returned a string, was `Cannot read properties of undefined (reading 'queryAll')`. Different mistake, same conclusion: the engine's return value has to be nodes.

### W10 pixel registration versus the banner

Question: does a vertical search find the 50 px banner, and does the modal stop it?

Animations paused. Sample every 4th pixel. Shift is F3 row y versus F1 row y-dy.

```
openBest  { dy: 0, frac: 0.9165, total: 39375 }
shutBest  { dy: 50, frac: 0.061, total: 36675 }
zeroOpen  { dy: 0, frac: 0.9165 }
zeroShut  { dy: 0, frac: 0.133 }
at50open  { dy: 50, frac: 0.9393 }
at50shut  { dy: 50, frac: 0.061 }
size 900x700 both
shutNotice mutation 1, other counters 0
```

### W11 freeze residual

Question: does `Animation.setPlaybackRate` 0 freeze the CSS animation while leaving the timer running?

Output (from later run note): bounds stay at x=82.22; travel band 0/6600; ticks +24; observer zero; snapshot median 2.5 ms.

### W11b virtual-time pause

Question: does virtual-time pause stop the timer?

Output: 400 ms of wall time, ticks 37 then 37.

### W12 clip OCR

Question: does OCR of control and canvas clips read the drawn words, and what does it return on flat clips?

Output: reads `CANVAS TOTAL 42`, `Save`, and `Under the glass` (confidence 94–96). White-on-white and fully transparent clips are flat (range 0) and OCR returns `I`. Canvas recognise median 32.3 ms. Page notices nothing.

### W13 PDF text layer

Question: which lab strings appear in the print PDF text layer?

Output: has the invisible strings, the closed-shadow button, and the off-screen content-visibility text, and does not have the canvas words. Print visible to the page: `beforeprint` 1, `afterprint` 1, `mediaChange` 2. Five later prints: median 7.8 ms, and 5 / 5 / 9 on those counters.

### W14 LayerTree after freeze

Question: which layers remain after the freeze?

Output: canvas layer named as an accelerated canvas. After the freeze, `#anim` still says the transform animation is active. `#glass` has no layer.

## 5. What failed

- Pasted server, first request: `TypeError: variant is not a function` at the `` `<style>` `` line. Fixed by `+` between literals. No HTML change.
- `node run.mjs` W4 first pass: `TypeError: Do not know how to serialize a BigInt` inside `JSON.stringify(features)` (the leak check). The hashes are BigInt. Re-ran with a replacer. The other claims in that process had already printed.
- W7 with the popover open: 93 s and a full-viewport disagreement set. The glass is not recoverable that way. Kept as a result.
- W9 stash in `query`: no effect. Not an isolated world. Playwright never called `query`. Re-tested in `queryAll`.
- `labbad` non-element: the two errors above.
- Cheap C4 first decoder: `Error: png 2 interlace 0`. Screenshots are RGB, not RGBA. Decoder updated. Re-ran.
- Cheap C4, reset immediately after `setEmulatedVisionDeficiency`: `mediaChange` 1. That was a late event from clearing forced colours. After a 150 ms wait then reset: 0. Pixel fractions did not change.
- `apt-get install tesseract-ocr`: `E: setgroups 65534 failed - setgroups (1: Operation not permitted)` and `Method http has died unexpectedly`.
- `import gi`: `ModuleNotFoundError: No module named 'gi'`.
- No `tesseract` binary, `pdftotext`, `orca`, `espeak`, Electron, or Qt binary on PATH.
- Fractional coordinates are a protocol error, not a truncation. See W5.
- `CSS.getComputedStyleForNode` with a backend id: `Protocol error (CSS.getComputedStyleForNode): Invalid parameters`. It wants a `nodeId` after `DOM.getDocument` and `pushNodesByBackendIdsToFrontend`.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| Network body versus layout text, for virtual lists | out | one snapshot, about 2–3 ms on F1, plus the response body already buffered | Page script text is also in the string table | CDP, no library |
| `offsetRects` versus bounds, for transforms | out | inside the same snapshot | Bounds already include the transform on this Chrome | CDP |
| Mutation count versus a viewport diff, to spot silent paint | out | one screenshot, median 44 ms here | Threshold 24 was the earlier rule; animation clears it, `setAttribute` does not | none |
| AX count plus `DOM.getTopLayerElements`, to tell popover from modal | out | AX median 4 ms, top layer under 1 ms | Popover also has a backdrop node | CDP |
| `ignorePointerEventsNone` minus normal hit-test, after hiding top-layer backdrops | out | about 0.9 ms a call; a 40 px lattice was 2.0 s | Also returns `inert`, whose computed pointer-events is `auto` | CDP |
| Forced-colours (or achromatopsia) clip diff, to refuse OCR on canvas | out | two screenshots | Forced colours fires `matchMedia`. Vision deficiency did not. Ghost text moves under forced colours and not under achromatopsia | CDP |
| dHash of an element's own box | out | one viewport shot, then crops | Same rectangle means same hash. Identical twins collide. Rename of Save was still nearest (distance 16) | none (the hash is in this file) |
| Vertical pixel shift on a frozen copy, dialog closed | out | one pair of shots | Modal backdrop makes every shift look equally bad | none |
| Read-only Playwright selector engine | page | median 1.6 ms | Runs in the page main world. `queryAll` only. Any stash the page can read is a write the page can see | Playwright is Apache-2.0 |
| Freeze sequence (`Animation.setPlaybackRate` 0) for CSS animation | out | one call | Does not stop timers; virtual time needed for those | CDP |
| Clip OCR (tesseract.js) for canvas and control text | out | canvas median 32.3 ms | Flat clips return garbage; page notices nothing | tesseract.js Apache-2.0 |
| PrintToPDF text layer for closed-shadow and off-screen text | out | median 7.8 ms later prints | Page sees beforeprint/afterprint/mediaChange; no canvas words | pdfjs-dist Apache-2.0 |

Playwright (Apache-2.0) is on the ship list. tesseract.js and pdfjs-dist are Apache-2.0. Nothing in these runs is GPL or AGPL.

For a composite: keep network-only rows, canvas-only ink, inert, and click-through glass as different evidence patterns. Do not treat top-layer membership as a modal. Do not treat snapshot bounds as the untransformed box. Do not feed the raw string table to a matcher that must not see `data-truth`. Colour emulation separates CSS paint from canvas ink. Mutation count and pixel change are independent.

## 7. Cheapest to re-run

Server: `node server.mjs 8801` (the `+` fix is already in that file). Then `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node cheap.mjs`. Needs `prepare.mjs` and `observer.mjs` beside it. Under two minutes. Headless Chrome only.

`C1` output:

```
C1 {"before":47,"during":47,"after":47,"reloaded":108,"sameAcrossModal":true,"sameAcrossReload":false}
```

`C2` output:

```
C2 {"responseItems":200,"inStrings":8,"inLayout":8,"snapMs":{"median":1.7,"min":1.6,"max":2.3},"mutations":0,"canvasPhrase":false,"shadow":true,"hiddenPanel":true}
```

`C3` output:

```
C3 {"pop":{"label":"popover","ax":147,"top":["backdrop","DIV#pop"]},"none":{"label":"none","ax":141,"top":[]},"modal":{"label":"modal","ax":30,"top":["backdrop","DIALOG#dlg"]},"frac":"cdpSession.send: Protocol error (DOM.getNodeForLocation): Invalid parameters"}
```

`C4` output:

```
C4 {"forced":{"header":{"changed":28792,"total":28800,"frac":0.9997},"canvas":{"changed":0,"total":10400,"frac":0},"mediaChange":1},"vision":{"header":{"changed":28430,"total":28800,"frac":0.9872},"canvas":{"changed":0,"total":10400,"frac":0},"mediaChange":0}}
```

The script that printed those four lines is below. `C4` waits 150 ms after setting achromatopsia before it resets the listener.

```js
// Self-contained cheap re-runs. Server must already be on http://127.0.0.1:8801
import { chromium } from 'playwright';
import { inflateSync } from 'node:zlib';
import { prepare } from './prepare.mjs';
import { OBSERVER } from './observer.mjs';

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}
function decodePNG(buf) {
  const b = Buffer.from(buf);
  let o = 8, width, height, colorType, interlace;
  const idats = [];
  while (o + 8 <= b.length) {
    const len = b.readUInt32BE(o); o += 4;
    const type = b.toString('ascii', o, o + 4); o += 4;
    const data = b.subarray(o, o + len); o += len + 4;
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9]; interlace = data[12]; }
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
  }
  if (interlace) throw new Error('interlace');
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!bpp) throw new Error('png color ' + colorType);
  const raw = inflateSync(Buffer.concat(idats));
  const stride = width * bpp, out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride), p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const row = Buffer.from(raw.subarray(p, p + stride)); p += stride;
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? row[i - bpp] : 0, up = prev[i], ul = i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (filter === 1) v = (v + left) & 255;
      else if (filter === 2) v = (v + up) & 255;
      else if (filter === 3) v = (v + ((left + up) >> 1)) & 255;
      else if (filter === 4) v = (v + paeth(left, up, ul)) & 255;
      row[i] = v;
    }
    for (let x = 0; x < width; x++) {
      const di = (y * width + x) * 4, si = x * bpp;
      if (bpp === 4) { out[di] = row[si]; out[di + 1] = row[si + 1]; out[di + 2] = row[si + 2]; out[di + 3] = row[si + 3]; }
      else { out[di] = row[si]; out[di + 1] = row[si + 1]; out[di + 2] = row[si + 2]; out[di + 3] = 255; }
    }
    prev = row;
  }
  return { width, height, data: out };
}
function frac(a, b, box) {
  const x0 = Math.max(0, box.x | 0), y0 = Math.max(0, box.y | 0);
  const x1 = Math.min(a.width, b.width, Math.ceil(box.x + box.w));
  const y1 = Math.min(a.height, b.height, Math.ceil(box.y + box.h));
  let changed = 0, total = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    total++;
    const i = (y * a.width + x) * 4, j = (y * b.width + x) * 4;
    if (Math.abs(a.data[i] - b.data[j]) > 24 || Math.abs(a.data[i + 1] - b.data[j + 1]) > 24 || Math.abs(a.data[i + 2] - b.data[j + 2]) > 24) changed++;
  }
  return { changed, total, frac: total ? +(changed / total).toFixed(4) : 0 };
}
async function bench(fn) {
  const t = [];
  for (let i = 0; i < 5; i++) { const a = performance.now(); await fn(); t.push(performance.now() - a); }
  t.sort((x, y) => x - y);
  return { median: +t[2].toFixed(1), min: +t[0].toFixed(1), max: +t[4].toFixed(1) };
}
async function boot() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
  await context.addInitScript(OBSERVER);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  return { browser, page, cdp };
}
async function ready(page, path) {
  await page.goto('http://127.0.0.1:8801' + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
}

const which = process.argv[2] || 'all';

if (which === 'all' || which === 'C1') {
  const { browser, page, cdp } = await boot();
  await ready(page, '/f1');
  await prepare(page);
  await cdp.send('DOM.enable');
  async function idOf(sel) {
    const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
    const { node } = await cdp.send('DOM.describeNode', { nodeId });
    return node.backendNodeId;
  }
  const before = await idOf('#save');
  await page.evaluate(() => document.getElementById('dlg').showModal());
  const during = await idOf('#save');
  await page.evaluate(() => document.getElementById('dlg').close());
  const after = await idOf('#save');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
  const reloaded = await idOf('#save');
  console.log('C1', JSON.stringify({ before, during, after, reloaded, sameAcrossModal: before === during && during === after, sameAcrossReload: before === reloaded }));
  await browser.close();
}

if (which === 'all' || which === 'C2') {
  const { browser, page, cdp } = await boot();
  const hits = [];
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', (e) => { if (e.response.url.includes('/api/items')) hits.push(e.requestId); });
  await ready(page, '/f1');
  await prepare(page);
  await page.evaluate(() => window.__resetSeen());
  const body = JSON.parse((await cdp.send('Network.getResponseBody', { requestId: hits[0] })).body);
  const ms = await bench(() => cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['display'] }));
  const sn = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['display'] });
  const orders = new Set(body);
  const inStrings = sn.strings.filter((s) => orders.has(s)).length;
  const layout = new Set(sn.documents[0].layout.text.map((i) => sn.strings[i]));
  const inLayout = body.filter((s) => layout.has(s)).length;
  const seen = await page.evaluate(() => window.__seen);
  console.log('C2', JSON.stringify({ responseItems: body.length, inStrings, inLayout, snapMs: ms, mutations: seen.mutation, canvasPhrase: sn.strings.includes('CANVAS TOTAL 42'), shadow: sn.strings.includes('Closed shadow action'), hiddenPanel: sn.strings.includes('Hidden panel text') }));
  await browser.close();
}

if (which === 'all' || which === 'C3') {
  const { browser, page, cdp } = await boot();
  await ready(page, '/f1');
  await prepare(page);
  await cdp.send('DOM.enable');
  await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  async function state(label, fn) {
    if (fn) await fn();
    const ax = await cdp.send('Accessibility.getFullAXTree');
    const top = await cdp.send('DOM.getTopLayerElements');
    const desc = [];
    for (const nodeId of top.nodeIds) {
      const { node } = await cdp.send('DOM.describeNode', { nodeId });
      const attrs = node.attributes || [];
      let id = null;
      for (let i = 0; i < attrs.length; i += 2) if (attrs[i] === 'id') id = attrs[i + 1];
      desc.push((node.pseudoType || node.nodeName) + (id ? '#' + id : ''));
    }
    return { label, ax: ax.nodes.length, top: desc };
  }
  const pop = await state('popover');
  await page.evaluate(() => document.getElementById('pop').hidePopover());
  const none = await state('none');
  await page.evaluate(() => document.getElementById('dlg').showModal());
  const modal = await state('modal');
  let frac;
  try { await cdp.send('DOM.getNodeForLocation', { x: 10.7, y: 10.2 }); frac = 'accepted'; }
  catch (e) { frac = e.message.split('\n')[0]; }
  console.log('C3', JSON.stringify({ pop, none, modal, frac }));
  await browser.close();
}

if (which === 'all' || which === 'C4') {
  const { browser, page, cdp } = await boot();
  await ready(page, '/f1');
  await prepare(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  const sn = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['display'] });
  const doc = sn.documents[0], strings = sn.strings;
  function box(id) {
    let ni = -1;
    for (let i = 0; i < doc.nodes.attributes.length; i++) {
      const row = doc.nodes.attributes[i] || [];
      for (let a = 0; a < row.length; a += 2) if (strings[row[a]] === 'id' && strings[row[a + 1]] === id) ni = i;
    }
    const li = doc.layout.nodeIndex.indexOf(ni);
    const [x, y, w, h] = doc.layout.bounds[li];
    return { x, y, w, h };
  }
  const headerNi = doc.nodes.nodeName.findIndex((n) => strings[n] === 'HEADER');
  const hli = doc.layout.nodeIndex.indexOf(headerNi);
  const [hx, hy, hw, hh] = doc.layout.bounds[hli];
  async function png() { return decodePNG(Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
  await page.evaluate(() => window.__resetSeen());
  const base = await png();
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
  const forced = await png();
  const seenF = await page.evaluate(() => window.__seen.mediaChange);
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'achromatopsia' });
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__resetSeen());
  const vision = await png();
  const seenV = await page.evaluate(() => window.__seen.mediaChange);
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
  await page.waitForTimeout(50);
  const clear = await png();
  const clips = { header: { x: hx, y: hy, w: Math.min(hw, 900), h: hh }, canvas: box('cv2') };
  console.log('C4', JSON.stringify({
    forced: { header: frac(base, forced, clips.header), canvas: frac(base, forced, clips.canvas), mediaChange: seenF },
    vision: { header: frac(clear, vision, clips.header), canvas: frac(clear, vision, clips.canvas), mediaChange: seenV },
  }));
  await browser.close();
}
```

Fifth, already printed by `follow.mjs` `w2b`. Three frames, bounds versus offset:

```
{"bounds":[82.22,32,30.02,30],"offset":[0,32,30,30],"transform":"matrix(1, 0, 0, 1, 82.2199, 0)"}
{"bounds":[108.88,32,30.02,30],"offset":[0,32,30,30],"transform":"matrix(1, 0, 0, 1, 108.885, 0)"}
{"bounds":[135.55,32,30.02,30],"offset":[0,32,30,30],"transform":"matrix(1, 0, 0, 1, 135.551, 0)"}
```

## 8. Open questions

- Does `ignorePointerEventsNone` hit every inert node, or only when the inert box has no other target? One inert div was enough to dirty the lattice.
- Achromatopsia left the canvas unchanged here. Is that true for a canvas that uses `drawImage` of a CSS-coloured page, or only for `fillText`?
- dHash distance 44 on `#anim` under a modal still won the greedy pair. A larger page with more red controls would collide. Not tried at scale.
- `backendNodeId` survived one reload? No, on this shell. Not tried across a back-forward cache entry.
- Firefox and WebKit were not installed, so none of these CDP results have a cross-browser pair. The pixel shift and the dHash do not need CDP and could be repeated there.
- A real screen reader was not available. The AX tree is not speech.
- `Animation.setPlaybackRate` 0 left a dHash distance of 2 on `#anim` against itself in an earlier run. Not pixel-identical in that measurement.
- Does the PDF text layer include white-on-white or fully transparent text that OCR missed?
```