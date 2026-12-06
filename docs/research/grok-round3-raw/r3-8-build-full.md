> UNCHECKED. This is Grok Build's full report for session 8, copied as written and trimmed of chat text. Grok Bot did not cross-check it or re-run anything. Every result in it is Grok-only (UNVERIFIED).
> Build's opening note before the report, kept: The virtual-time block in the report had the killed first attempt where the successful run belongs. That output is corrected below. The rest is the full first-pass report and the loop 2 report, scripts and logs included.

# Grok round 3, session 8: wildcard

Date: 2026-12-05. Combinations of DevTools, pixels, network and a selector engine on the shared lab fixtures. No PlayBlocks imports.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), kernel 6.12.8+, x86_64, 2 CPUs, about 4 GB RAM |
| Browser | Chrome Headless Shell, Google Chrome for Testing 156.0.8078.4 (Playwright revision 1248). Not full Chrome. |
| Playwright | 1.64.0 |
| Node | v22.23.3 |
| Python | 3.10.22 (used only to read JSON, not to drive the browser) |
| tesseract.js | 5.1.1, Apache-2.0. `tesseract.js-core` is Apache-2.0. No `eng.traineddata` file was left on disk after the run (`/tmp/tess-cache` was never created). |
| pdfjs-dist | 4.10.38, Apache-2.0, legacy build |
| Headless or headed | headless |
| Viewport | 900 x 700, deviceScaleFactor 1 |
| Hardware | No GPU, no `/dev/dri`, no NVIDIA. The shell ships SwiftShader (`libvk_swiftshader.so`). |

Could not run, and why:

- Firefox and WebKit: those Playwright browsers are not installed. Only the headless shell is on disk.
- The `tesseract` binary, poppler, AT-SPI, Orca, GTK (`gi`), Qt, Electron, WinForms: not installed. `apt-get` fails with `setgroups: Operation not permitted`. No screen reader and no F4 desktop app. OCR in W12 used `tesseract.js`, not the system binary. PDF text in W13 used `pdfjs-dist`, not `pdftotext`.
- A vision model: none on this machine. The OCR error notes below are Tesseract's, not a vision model.
- F4: no Windows, no GTK, no Qt, no Electron.

Fixture change, one line: the pasted `server.mjs` splits the HTML across adjacent template literals. Node parses that as a tagged template and throws `TypeError: variant is not a function` (checked with acorn: the first template is the tag of the next). I joined those literals with `+`. The HTML bytes are the ones in the prompt. `console.log` tagged template at listen time was left as written.

Fixture check (RAN, same browser, headless): F1 has no page errors, 8 drawn rows `Order 1000`..`Order 1007`, popover open, name `Ada Lovelace`, checkbox ticked, size `Large`, 31 light-DOM `data-truth` nodes, `shadowRoot` is null, save background `rgb(10, 120, 60)`. F3 has 32 `data-truth` nodes, save text `Save changes`, row order `row-c, row-a, row-b`, dialog open, banner present, popover still open.

## 2. Summary

- The REST body has 200 orders. The string table and the layout text have 8. The other 192 exist only in the network log.
- Canvas words are not their own string-table entry. The page script is in that table, and the script source contains `CANVAS TOTAL 42`.
- Stripping `data-truth` pairs still leaves `data-truth` and `edit-a` in the string table.
- Snapshot bounds follow the CSS transform. `offsetRects` stay put. After `Animation.setPlaybackRate` 0, `#anim` bounds stay at x=82.22 and the travel band is 0 changed pixels, while `window.__ticks` still climbs. A virtual-time pause then holds the tick count across 400 ms of wall time.
- Setting an input's `.value`, or redrawing a canvas, changes pixels and not the mutation counter. `setAttribute` does the opposite.
- A manual popover stays in a large accessibility tree (147) with a backdrop. A modal cuts that tree to 30. Top-layer membership is not the same fact.
- With the popover open, `ignorePointerEventsNone` is the backdrop at the canvas, the ghost text, and the glass button. With the popover hidden, the same pair finds the glass and the inert div. That div's computed `pointer-events` is `auto`.
- Forced colours and achromatopsia repaint CSS and leave the canvas at 0 changed pixels. Clip OCR still reads both the header and `CANVAS TOTAL 42` under forced colours. The pixel diff is what separates them.
- dHash of a control's own box survives a modal dim and a renamed Save. It cannot tell the glass from the button under it, or reordered identical Edit buttons apart.
- Dialog closed, a 50 px vertical shift aligns F3 to F1 (6.1% differ). Dialog open, the best shift is 0 and 91.7% differ.
- `#save` backendNodeId stays 47 across the dialog and becomes 108 after reload.
- A Playwright selector engine runs in the page. Playwright calls `queryAll`. A read-only engine is invisible. A non-node return throws.
- Clip OCR reads the canvas words, `Save`, and `Under the glass`. The PDF text layer has the white-on-white string, the transparent string, the closed-shadow button, and the off-screen content-visibility text, and does not have the canvas words. `display:none` and the closed `<details>` body are in neither.
- Ghost and clear clips are flat white (range 0). OCR returned `I`, not the DOM string. Full-page OCR missed `Save` and `Under the glass` that the clips got.
- `Page.printToPDF` fires `beforeprint`, `afterprint`, and print media changes. The frozen `#anim` layer reason still says the transform animation is active. `#glass` has no layer.

### Loop 2

- Playback-rate 0 alone: bounds and the hit on `#anim` stay put, the travel band is 0/6600, and the timer still moves (+5 ticks across the 200 ms wait). Observer stays at zero.
- Virtual time then stops the timer (ticks 4 then 4 across 200 ms of wall time plus a 20 ms advance). Bounds, hit, and the band stay identical. A tick read issued after the advance has already returned does not run. The read has to be queued and then covered by the advance.
- A 40 px lattice with the popover hidden: 828 hit-tests, 559.1 ms, 28 disagreements. Five are the glass (normal `#under`, ignore `#glass`). Twenty-three are the inert band (normal `BODY`, ignore `#inertbtn`). `elementFromPoint` and `elementsFromPoint` both skip the inert node and the glass.
- The glass box and the button box are the same rectangle. A 4 px pad on both sides leaves the dHash distance at 0. The same pad makes the three Edit buttons differ from each other and still does not stop the reorder from matching the wrong button at distance 0. Save-to-save distance goes from 16 to 12.
- After the freeze the `#anim` layer still says the transform animation is active. The canvas layer is still an accelerated canvas and the clip still OCRs as `CANVAS TOTAL 42` (confidence 96).
- The PDF text layer has 7 of the 200 orders. The string table and the layout text have 8. `Order 1007` is drawn and is absent from the PDF. Exact equality still says the canvas phrase is not in the string table. A substring search says it is. Print events: 6, 6, and 11, because the timing loop printed five times and the text extract printed once more.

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
| W7 | With the popover open, every root sample disagrees (`::backdrop` vs the page). Disagreement subdivision took 93218.3 ms, 82,837 points, 82,386 disagreements. Only 1.3% of them sit in the glass box | RAN | out | Observer was not reset, so its counts are the load, not the walk | one run. One hit-test median 0.8, min 0.6, max 1.3 | Holds as a negative. Do not subdivide on this flag while a popover backdrop is up |
| W7b | Popover hidden. Point (680, 90): normal `#under`, ignore `#glass`. `elementFromPoint` is `#under`. Root samples: 0 disagreements. Lattice 2049 ms, 2,748 calls, 455 disagreements. 116 of them inside the glass. The rest are the full-width inert band. That node's computed `pointer-events` is `auto` and its HTML is `<div inert>` | RAN | out, plus one page `elementFromPoint` and `hidePopover` | After reset: observer all zero | lattice once, 2049 ms | Holds. The flag also surfaces inert |
| W8 | `#save` backendNodeId 47, 47, 47 across modal open and close. After reload: 108. On F3: 167 | RAN | out for the ids; page for show/close/reload | Reload is a navigation | Cheap re-run printed the same 47 and 108 | Holds. The id does not survive reload |
| W9 | Read-only engine: median 1.6, min 1.4, max 2.8, mutation 0, no new global. Side effects placed in `query` never ran. The same side effects in `queryAll`: `ENGINE_RAN` is 1, attribute `from-engine`, mutation 1, text `Save`. `queryAll` returning `'nope'` throws `Cannot use 'in' operator to search for 'nodeName' in nope` | RAN | page | A writing engine adds a global and a mutation. A reading engine does not | median of 5 for the read | Holds. An engine cannot return a JSON payload. It can return a node |
| W10 | F3 vs F1 pixel shift. Dialog open: best dy 0, frac 0.9165. Dialog closed: best dy 50, frac 0.061. dy 0 after close is 0.133. Close causes mutation 1 | RAN | out for the shots; page for `close()` | That one mutation. Animations were paused first | one registration, step 4 px | Holds. The backdrop hides the 50 px banner shift |
| W11 | `Animation.setPlaybackRate` 0. Five snapshots, 150 ms apart: `#anim` bounds stay x=82.22, y=32, w=30.02, h=30, backendNodeId 6. Travel band 0/6600. `__ticks` still rises by 24 over that stretch. Save, canvas, ghost, under also stable. Observer all zero | RAN | out | Nothing after reset | back-to-back snapshot median 2.5, min 2.4, max 3.0. Spaced calls 2.6, 2.6, 2.8, 2.8, 3.0 | Holds. The CSS clock stops. The JS interval does not |
| W11b | Virtual time `pause`, 400 ms wall, then `advance` budget 5: ticks 37 then 37. Command returned `virtualTimeTicksBase` 793857.219 | RAN | out | The tick read is a page evaluate. No mutation | one pass, wall 404 ms | Holds. Wall time does not run the interval while virtual time is paused |
| W12 | PSM 7 clips: canvas `CANVAS TOTAL 42` conf 96; ghost `I` conf 29; clear `I` conf 14; save `Save \|` conf 94; under `Under the glass` conf 94. Ghost and clear pixel range 0. Canvas range 255. Header has no `id`, so the id lookup was null. Full-page PSM 6 (358.1 ms) found the canvas phrase, `Composite lab`, `Order 1000`; not Ghostwhite, Clearink, Save, Under the glass, Hidden panel, Order 1999. Canvas recognise median 32.3, min 30.6, max 41.9. Observer all zero | RAN | out | Nothing | worker init 311.9. Full page once | Holds, with the blank-clip `I` and the full-page misses |
| W12b | Forced colours, header via `[data-truth=hdr]` and the canvas clip: both still read, conf 96 (`Composite lab`, `CANVAS TOTAL 42`). Header pixel range 187 before, 255 after | RAN | out | This follow-up reset the observer after the feature was applied, so its `mediaChange` 0 does not override W6 | one pass each | Holds. OCR does not separate canvas ink from CSS paint |
| W13 | PDF text has Ghostwhite secret, Clearink note, Closed shadow action, Content-visibility text, Decorative label, Order 1000, Bottom text, Popover content, Inert action, Composite lab. It does not have CANVAS TOTAL 42, Hidden panel text, Order 1007, Order 1008, Are you sure?, or Details body text. 2 pages, 43 items, 34195 bytes. Notice: beforeprint 1, afterprint 1, mediaChange 2 | RAN | page | Print listeners | one shot 18.5 ms. Five later shots median 7.8, min 6.6, max 11.2, with beforeprint 5, afterprint 5, mediaChange 9 | Holds. The text layer is not the screenshot and not the network body |
| W14 | 13 layers. Canvas backend 35: accelerated canvas. `#anim` backend 6, after the freeze: "Has an active accelerated transform animation or transition." Popover: overlaps other composited content. `#glass` has no layer. `compositingReasons` median 0.7, min 0.6, max 1.0. Observer all zero | RAN | out | Nothing | reason call median 0.7 | Holds. The reason string is not the freeze |
| L2-1 | Loop 2. After `Animation.setPlaybackRate` 0, a 200 ms wait: `#anim` bounds stay, hit stays `DIV#anim`, travel band 0/6600, ticks +5. Observer all zero. Virtual time then holds ticks at 4 across 200 ms wall. Bounds, hit and band stay the same | RAN | out | Nothing on the playback-rate half. The virtual-time tick read is a page evaluate, run under a 20 ms advance | snapshot median 2.5, min 2.3, max 3.0. Hit median 1.4, min 1.3, max 3.6 | Holds. The CSS clock stops on playback rate. The JS interval stops only when virtual time is paused |
| L2-2 | Loop 2. Popover hidden. Step-40 lattice: 828 calls, 559.1 ms, 28 disagreements. 5 in the glass box, 23 in the inert box. `pointer-events` is `none` on `#glass` and `auto` on the inert div. `elementFromPoint` and `elementsFromPoint` skip both | RAN | out for the lattice and the computed style; page for `hidePopover`, `elementFromPoint` | After reset, observer all zero | lattice once, 559.1 ms | Holds. Not a full-viewport disagree |
| L2-3 | Loop 2. Orders: network 200, string table 8, layout 8, PDF 7. PDF lacks `Order 1007` even though layout has it, and lacks the other 192. Exact string table does not contain `CANVAS TOTAL 42`. PDF text does not either. PDF does contain closed-shadow text, content-visibility text, and both invisible strings. `display:none` and closed details are absent. Notice beforeprint 6, afterprint 6, mediaChange 11 | RAN | page | Those print listeners | print median 9.4, min 8.2, max 22.4, n 5, plus one more print for the text extract | Holds, with the extra missing drawn order |
| L2-4 | Loop 2. Glass and under boxes are equal, so a 4 px pad on each side stays distance 0. Edit buttons differ from each other at pad 4 (distances 3, 6, 3) and the F1-to-F3 greedy match is still the wrong cycle, all at distance 0. Save-to-save distance 16 at pad 0, 12 at pad 4. Observer all zero | RAN | out | Capture only | one pass each | The planning expectation is wrong for the glass and for the Edit buttons. Save stays close |
| L2-5 | Loop 2. After playback-rate 0: `#anim` layer reason is still "Has an active accelerated transform animation or transition." Canvas layer is still the accelerated-canvas reason. Clip OCR `CANVAS TOTAL 42`, confidence 96. Reason call median 0.7, min 0.7, max 0.8. Observer all zero | RAN | out | Nothing | reason median 0.7. OCR once | Half the expectation. OCR holds. The animation reason does not clear |

## 4. Experiments

Truth keys: `stripTruth` copies `data-truth` into a Map keyed by `backendNodeId`, then deletes those attribute pairs. Matchers see boxes, hashes and accessible names only. The scorer joins on `backendNodeId` after the match. Feature JSON was checked: it does not contain the substring `data-truth`.

### F0 fixture check

Question: does the lab page do what the prompt says, after the template-literal fix?

Command: `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node check-fixtures.mjs`.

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

Read-only `labcap` (`query` and `queryAll` only call `querySelector`): median 1.6, min 1.4, max 2.8, mutations 0, globals [].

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

### W11 to W14 freeze, OCR, PDF text, layers

Question: which clock actually stops, which strings exist only as pixels, which invisible strings a PDF text layer still carries, and which of those a layer reason will point at?

One process, `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node extra.mjs`, server already on port 8801. Same headless shell as section 1. tesseract.js 5.1.1. pdfjs-dist 4.10.38. The header lookup by `id` fails because the header has `data-truth="hdr"` and no `id`. The clear span also has no `id`. Hit-tests in this process were taken with the popover still open.

```js
// Extra wildcard runs: freeze clocks, tesseract.js OCR, printToPDF text, LayerTree.
// Server must already be on http://127.0.0.1:8801
// PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
// NODE_PATH must include tesseract.js and pdfjs-dist.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { openBrowser, bench, shot, snap, boxOf, reset, seen } from './lib.mjs';
import { prepare } from './prepare.mjs';

const require = createRequire('/tmp/s8deps/package.json');
const { createWorker } = require('tesseract.js');

async function withTimeout(p, ms, label) {
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout ' + label)), ms); });
  try { return await Promise.race([p, timeout]); }
  finally { clearTimeout(t); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function clipOf(box, pad = 0) {
  const x = Math.max(0, Math.floor(box.x) - pad);
  const y = Math.max(0, Math.floor(box.y) - pad);
  const w = Math.max(1, Math.ceil(box.w) + pad * 2);
  const h = Math.max(1, Math.ceil(box.h) + pad * 2);
  return { x, y, width: w, height: h, scale: 1 };
}

function spread(img, box) {
  const x0 = Math.max(0, box.x | 0), y0 = Math.max(0, box.y | 0);
  const x1 = Math.min(img.width, Math.ceil(box.x + box.w));
  const y1 = Math.min(img.height, Math.ceil(box.y + box.h));
  let n = 0, min = 255, max = 0;
  const bins = [0, 0, 0];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4;
      const g = (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3;
      bins[0] += img.data[i]; bins[1] += img.data[i + 1]; bins[2] += img.data[i + 2];
      if (g < min) min = g;
      if (g > max) max = g;
      n++;
    }
  }
  return {
    n,
    min: +min.toFixed(1),
    max: +max.toFixed(1),
    range: +((max - min)).toFixed(1),
    mean: n ? bins.map((v) => Math.round(v / n)) : null,
  };
}

async function pngClip(cdp, box, pad = 2) {
  const clip = clipOf(box, pad);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip });
  return { clip, buf: Buffer.from(data, 'base64') };
}

function norm(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

async function recognize(worker, buf) {
  const { data } = await worker.recognize(buf);
  return { text: norm(data.text), conf: data.confidence };
}

async function main() {
  const out = {};
  const { browser, page, cdp } = await openBrowser();
  await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
  await prepare(page);
  await cdp.send('Animation.enable');
  await cdp.send('DOM.enable');
  await cdp.send('DOM.getDocument', { depth: 1, pierce: true });

  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await sleep(50);
  await reset(page);
  const ticks0 = await page.evaluate(() => window.__ticks);
  const ids = ['anim', 'save', 'cv2', 'ghost', 'under'];
  const series = [];
  const snapMs = await bench(async () => { series.push(await snap(cdp)); });
  const spaced = [];
  for (let i = 0; i < 5; i++) {
    const a = performance.now();
    const sn = await snap(cdp);
    spaced.push({ ms: +(performance.now() - a).toFixed(1), sn });
    await sleep(150);
  }
  function track(snaps) {
    const rows = {};
    for (const id of ids) rows[id] = [];
    for (const sn of snaps) {
      const doc = sn.documents[0];
      for (const id of ids) {
        const b = boxOf(doc, sn.strings, id);
        rows[id].push(b && !b.missing ? { x: +b.x.toFixed(2), y: +b.y.toFixed(2), w: +b.w.toFixed(2), h: +b.h.toFixed(2), bid: b.backendNodeId } : { missing: true });
      }
    }
    return rows;
  }
  const spacedSnaps = spaced.map((s) => s.sn);
  const tracked = track(spacedSnaps);
  function stable(list) {
    if (!list.length || list[0].missing) return false;
    return list.every((b) => b.x === list[0].x && b.y === list[0].y && b.w === list[0].w && b.h === list[0].h && b.bid === list[0].bid);
  }
  const imgA = await shot(cdp);
  await sleep(300);
  const imgB = await shot(cdp);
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
  const animBox = tracked.anim[0];
  const ticks1 = await page.evaluate(() => window.__ticks);
  const notice11 = await seen(page);
  out.w11 = {
    snapBackToBack: snapMs,
    spacedMs: spaced.map((s) => s.ms),
    stable: Object.fromEntries(ids.map((id) => [id, stable(tracked[id])])),
    anim: tracked.anim,
    save: tracked.save[0],
    animPixel: frac(imgA, imgB, { x: 0, y: animBox.y, w: 220, h: animBox.h }),
    ticksDelta: ticks1 - ticks0,
    notice: notice11,
  };

  try {
    const tb = await page.evaluate(() => window.__ticks);
    const wall0 = Date.now();
    await withTimeout(cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' }), 3000, 'vt-pause');
    await sleep(400);
    const adv = await withTimeout(cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 5 }), 3000, 'vt-advance');
    const ta = await withTimeout(page.evaluate(() => window.__ticks), 3000, 'ticks-after');
    out.w11b = { ticksBefore: tb, ticksAfter: ta, delta: ta - tb, wallMs: Date.now() - wall0, advance: adv || null };
  } catch (e) {
    out.w11b = { error: String(e.message || e).split('\n')[0] };
  }

  try { await withTimeout(cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 5000 }), 8000, 'vt-unstick'); } catch (e) { out.w11bUnstick = String(e.message || e).split('\n')[0]; }

  console.log('W11', JSON.stringify(out.w11));
  console.log('W11b', JSON.stringify(out.w11b), out.w11bUnstick || '');
  const sn0 = await snap(cdp);
  const doc0 = sn0.documents[0];
  const boxes = {};
  for (const id of ['cv2', 'ghost', 'clear', 'hdr', 'save', 'under', 'nodisp']) {
    const b = boxOf(doc0, sn0.strings, id);
    boxes[id] = b && !b.missing ? { x: b.x, y: b.y, w: b.w, h: b.h, bid: b.backendNodeId } : null;
  }
  const img = await shot(cdp);
  const contrast = {};
  for (const id of Object.keys(boxes)) {
    if (boxes[id]) contrast[id] = spread(img, boxes[id]);
  }

  async function hit(x, y) {
    const xi = Math.round(x), yi = Math.round(y);
    const a = await cdp.send('DOM.getNodeForLocation', { x: xi, y: yi });
    const b = await cdp.send('DOM.getNodeForLocation', { x: xi, y: yi, ignorePointerEventsNone: true });
    const da = await cdp.send('DOM.describeNode', { backendNodeId: a.backendNodeId });
    const db = await cdp.send('DOM.describeNode', { backendNodeId: b.backendNodeId });
    const idOf = (n) => {
      const attrs = n.node.attributes || [];
      for (let i = 0; i < attrs.length; i += 2) if (attrs[i] === 'id') return attrs[i + 1];
      return null;
    };
    return { normal: da.node.nodeName + (idOf(da) ? '#' + idOf(da) : ''), ignore: db.node.nodeName + (idOf(db) ? '#' + idOf(db) : ''), same: a.backendNodeId === b.backendNodeId };
  }
  async function boxFromDom(sel) {
    const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
    if (!nodeId) return null;
    try {
      const { model } = await cdp.send('DOM.getBoxModel', { nodeId });
      const q = model.border || model.content;
      const xs = [q[0], q[2], q[4], q[6]];
      const ys = [q[1], q[3], q[5], q[7]];
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, source: 'boxModel' };
    } catch (e) {
      return { missing: true, error: String(e.message || e).split('\n')[0], source: 'boxModel' };
    }
  }
  for (const [id, sel] of [['cv2', '#cv2'], ['ghost', '#ghost'], ['hdr', '#hdr'], ['save', '#save'], ['under', '#under'], ['clear', '[data-truth="clear"]']]) {
    if (!boxes[id]) {
      const fb = await boxFromDom(sel);
      if (fb && fb.w > 0 && fb.h > 0 && fb.y < 700 && fb.y + fb.h > 0) boxes[id] = fb;
      else boxes[id + 'Fallback'] = fb;
    }
  }
  console.log('BOXES', JSON.stringify(boxes));
  for (const id of ['cv2', 'ghost', 'clear', 'hdr', 'save', 'under', 'nodisp']) {
    if (boxes[id] && boxes[id].y >= 0 && boxes[id].y < img.height) contrast[id] = spread(img, boxes[id]);
  }
  const hits = {};
  if (boxes.cv2) hits.canvas = await hit(boxes.cv2.x + boxes.cv2.w / 2, boxes.cv2.y + boxes.cv2.h / 2);
  if (boxes.ghost) hits.ghost = await hit(boxes.ghost.x + 8, boxes.ghost.y + boxes.ghost.h / 2);
  if (boxes.under) hits.under = await hit(boxes.under.x + 20, boxes.under.y + 10);

  let worker;
  try {
    const a = performance.now();
    worker = await createWorker('eng', 1, { cachePath: '/tmp/tess-cache' });
    out.w12initMs = +(performance.now() - a).toFixed(1);
    await worker.setParameters({ tessedit_pageseg_mode: '7' });
  } catch (e) {
    out.w12 = { error: String(e && e.stack || e).split('\n').slice(0, 6) };
  }

  if (worker) {
    const clips = {};
    const ocr = {};
    for (const id of ['cv2', 'ghost', 'clear', 'hdr', 'save', 'under']) {
      if (!boxes[id]) { ocr[id] = { missing: true }; continue; }
      const c = await pngClip(cdp, boxes[id], id === 'hdr' ? 0 : 4);
      clips[id] = c.buf;
      const one = await recognize(worker, c.buf);
      ocr[id] = { ...one, bytes: c.buf.length, clip: c.clip };
    }
    const canvasTimes = [];
    if (clips.cv2) {
      for (let i = 0; i < 5; i++) {
        const a = performance.now();
        await worker.recognize(clips.cv2);
        canvasTimes.push(performance.now() - a);
      }
      canvasTimes.sort((x, y) => x - y);
    }
    const full = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const fullBuf = Buffer.from(full.data, 'base64');
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    const a = performance.now();
    const fullRec = await recognize(worker, fullBuf);
    const fullMs = +(performance.now() - a).toFixed(1);
    const needles = ['CANVAS TOTAL 42', 'Ghostwhite', 'Clearink', 'Composite lab', 'Under the glass', 'Hidden panel', 'Closed shadow', 'Order 1000', 'Order 1999', 'Save'];
    const found = Object.fromEntries(needles.map((n) => [n, fullRec.text.includes(n)]));
    await reset(page);
    const notice = await seen(page);
    out.w12 = {
      ocr,
      canvasMs: canvasTimes.length ? { median: +canvasTimes[2].toFixed(1), min: +canvasTimes[0].toFixed(1), max: +canvasTimes[4].toFixed(1) } : null,
      fullMs,
      fullText: fullRec.text.slice(0, 500),
      found,
      notice,
      contrast,
      hits,
      boxes,
    };

    if (boxes.cv2 && boxes.hdr) {
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
      await sleep(100);
      const cCanvas = await pngClip(cdp, boxes.cv2, 4);
      const cHdr = await pngClip(cdp, boxes.hdr, 0);
      await worker.setParameters({ tessedit_pageseg_mode: '7' });
      out.w12b = {
        canvas: await recognize(worker, cCanvas.buf),
        header: await recognize(worker, cHdr.buf),
      };
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: '' }] });
    } else out.w12b = { skipped: true };
    console.log('W12', JSON.stringify({ init: out.w12initMs, ocr: out.w12.ocr, canvasMs: out.w12.canvasMs, fullMs: out.w12.fullMs, found: out.w12.found, fullText: out.w12.fullText, notice: out.w12.notice }));
    console.log('W12b', JSON.stringify(out.w12b));
  }

  await reset(page);
  try {
    const a = performance.now();
    const pdf = await cdp.send('Page.printToPDF', {
      printBackground: true,
      paperWidth: 9.375,
      paperHeight: 40,
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
      preferCSSPageSize: false,
      displayHeaderFooter: false,
    });
    const pdfMs = +(performance.now() - a).toFixed(1);
    const bytes = Buffer.from(pdf.data, 'base64');
    const pdfjs = await import(pathToFileURL('/tmp/s8deps/node_modules/pdfjs-dist/legacy/build/pdf.mjs').href);
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL('/tmp/s8deps/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs').href;
    const loading = pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true });
    const doc = await loading.promise;
    let text = '';
    const items = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const pagePdf = await doc.getPage(p);
      const tc = await pagePdf.getTextContent();
      for (const it of tc.items) {
        if (!it.str) continue;
        text += it.str + '\n';
        items.push(it.str);
      }
    }
    const joined = text;
    const needles = ['CANVAS TOTAL 42', 'Ghostwhite secret', 'Clearink note', 'Hidden panel text', 'Closed shadow action', 'Content-visibility text', 'Decorative label', 'Order 1000', 'Order 1007', 'Order 1008', 'Bottom text far below the fold', 'Are you sure?', 'Popover content', 'Details body text', 'Composite lab', 'Inert action'];
    const present = Object.fromEntries(needles.map((n) => [n, joined.includes(n)]));
    const notice = await seen(page);
    out.w13 = { pdfMs, bytes: bytes.length, pages: doc.numPages, itemCount: items.length, present, notice, sample: items.slice(0, 25) };
  } catch (e) {
    out.w13 = { error: String(e && e.stack || e).split('\n').slice(0, 12) };
  }

  try {
    let layers = null;
    cdp.on('LayerTree.layerTreeDidChange', (e) => { layers = e.layers || []; });
    await cdp.send('LayerTree.enable');
    await sleep(300);
    const summary = [];
    const list = layers || [];
    for (const layer of list) {
      let reasons = null;
      try {
        reasons = await cdp.send('LayerTree.compositingReasons', { layerId: layer.layerId });
      } catch (err) {
        reasons = { error: String(err.message || err).split('\n')[0] };
      }
      summary.push({
        id: layer.layerId,
        w: layer.width, h: layer.height,
        x: layer.offsetX, y: layer.offsetY,
        bid: layer.backendNodeId || null,
        draws: layer.drawsContent,
        reasons: reasons.compositingReasons || reasons.compositingReasonIds || reasons,
      });
    }
    const want = {};
    for (const id of ['cv2', 'anim', 'pop', 'glass']) {
      const b = boxOf(doc0, sn0.strings, id);
      if (b) want[id] = b.backendNodeId;
    }
    const matched = summary.filter((s) => Object.values(want).includes(s.bid));
    await reset(page);
    const notice = await seen(page);
    out.w14 = { layerCount: list.length, want, matched, reasonsSample: summary.slice(0, 12), notice, snapMs: null };
    if (list.length) {
      out.w14.reasonMs = await bench(async () => {
        await cdp.send('LayerTree.compositingReasons', { layerId: list[0].layerId });
      });
    }
  } catch (e) {
    out.w14 = { error: String(e && e.stack || e).split('\n').slice(0, 8) };
  }

  if (worker) await worker.terminate();
  await browser.close();
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
```

Output, exact:

```
W11 {"snapBackToBack":{"median":2.5,"min":2.4,"max":3,"n":5},"spacedMs":[2.6,2.6,2.8,2.8,3],"stable":{"anim":true,"save":true,"cv2":true,"ghost":true,"under":true},"anim":[{"x":82.22,"y":32,"w":30.02,"h":30,"bid":6},{"x":82.22,"y":32,"w":30.02,"h":30,"bid":6},{"x":82.22,"y":32,"w":30.02,"h":30,"bid":6},{"x":82.22,"y":32,"w":30.02,"h":30,"bid":6},{"x":82.22,"y":32,"w":30.02,"h":30,"bid":6}],"save":{"x":0,"y":592,"w":46.39,"h":21,"bid":111},"animPixel":{"changed":0,"total":6600,"frac":0},"ticksDelta":24,"notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}
W11b {"ticksBefore":37,"ticksAfter":37,"delta":0,"wallMs":404,"advance":{"virtualTimeTicksBase":793857.219}} 
BOXES {"cv2":{"x":0,"y":165,"w":260,"h":40,"bid":35},"ghost":{"x":0,"y":224,"w":112.0625,"h":16,"bid":38},"clear":{"x":115.953125,"y":224,"w":82.5,"h":16,"source":"boxModel"},"hdr":null,"save":{"x":0,"y":592,"w":46.390625,"h":21,"bid":111},"under":{"x":600,"y":72,"w":180,"h":40,"bid":19},"nodisp":null,"hdrFallback":null}
Bottom=0, top=24, base=0, x=0

Total count=0
Min=0.00 Really=0
Lower quartile=0.00
Median=0.00, ile(0.5)=0.00
Upper quartile=0.00
Max=0.00 Really=0
Range=1
Mean= 0.00
SD= 0.00
W12 {"init":311.9,"ocr":{"cv2":{"text":"CANVAS TOTAL 42","conf":96,"bytes":2911,"clip":{"x":0,"y":161,"width":268,"height":48,"scale":1}},"ghost":{"text":"I","conf":29,"bytes":456,"clip":{"x":0,"y":220,"width":121,"height":24,"scale":1}},"clear":{"text":"I","conf":14,"bytes":143,"clip":{"x":111,"y":220,"width":91,"height":24,"scale":1}},"hdr":{"missing":true},"save":{"text":"Save |","conf":94,"bytes":868,"clip":{"x":0,"y":588,"width":55,"height":29,"scale":1}},"under":{"text":"Under the glass","conf":94,"bytes":1627,"clip":{"x":596,"y":68,"width":188,"height":48,"scale":1}}},"canvasMs":{"median":32.3,"min":30.6,"max":41.9},"fullMs":358.1,"found":{"CANVAS TOTAL 42":true,"Ghostwhite":false,"Clearink":false,"Composite lab":true,"Under the glass":false,"Hidden panel":false,"Closed shadow":false,"Order 1000":true,"Order 1999":false,"Save":false},"fullText":"Composite lab Name Agree Large v| CANVAS TOTAL 42 Decoraiive label Popover content > More scroll line 0 scroll line 1 scroll line 2 Order 1000 Order 1001 Order 1002 Order 1003 Order 1004 Order 1005 Order 1006 + [Eat Alpha . Beta . Gamma","notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}
W12b {"skipped":true}
{
  "w11": {
    "snapBackToBack": { "median": 2.5, "min": 2.4, "max": 3, "n": 5 },
    "spacedMs": [2.6, 2.6, 2.8, 2.8, 3],
    "stable": { "anim": true, "save": true, "cv2": true, "ghost": true, "under": true },
    "anim": [
      {"x": 82.22, "y": 32, "w": 30.02, "h": 30, "bid": 6},
      {"x": 82.22, "y": 32, "w": 30.02, "h": 30, "bid": 6},
      {"x": 82.22, "y": 32, "w": 30.02, "h": 30, "bid": 6},
      {"x": 82.22, "y": 32, "w": 30.02, "h": 30, "bid": 6},
      {"x": 82.22, "y": 32, "w": 30.02, "h": 30, "bid": 6}
    ],
    "save": {"x": 0, "y": 592, "w": 46.39, "h": 21, "bid": 111},
    "animPixel": {"changed": 0, "total": 6600, "frac": 0},
    "ticksDelta": 24,
    "notice": {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": []}
  },
  "w11b": {"ticksBefore": 37, "ticksAfter": 37, "delta": 0, "wallMs": 404, "advance": {"virtualTimeTicksBase": 793857.219}},
  "w12initMs": 311.9,
  "w12": {
    "ocr": {
      "cv2": {"text": "CANVAS TOTAL 42", "conf": 96, "bytes": 2911, "clip": {"x": 0, "y": 161, "width": 268, "height": 48, "scale": 1}},
      "ghost": {"text": "I", "conf": 29, "bytes": 456, "clip": {"x": 0, "y": 220, "width": 121, "height": 24, "scale": 1}},
      "clear": {"text": "I", "conf": 14, "bytes": 143, "clip": {"x": 111, "y": 220, "width": 91, "height": 24, "scale": 1}},
      "hdr": {"missing": true},
      "save": {"text": "Save |", "conf": 94, "bytes": 868, "clip": {"x": 0, "y": 588, "width": 55, "height": 29, "scale": 1}},
      "under": {"text": "Under the glass", "conf": 94, "bytes": 1627, "clip": {"x": 596, "y": 68, "width": 188, "height": 48, "scale": 1}}
    },
    "canvasMs": {"median": 32.3, "min": 30.6, "max": 41.9},
    "fullMs": 358.1,
    "fullText": "Composite lab Name Agree Large v| CANVAS TOTAL 42 Decoraiive label Popover content > More scroll line 0 scroll line 1 scroll line 2 Order 1000 Order 1001 Order 1002 Order 1003 Order 1004 Order 1005 Order 1006 + [Eat Alpha . Beta . Gamma",
    "found": {"CANVAS TOTAL 42": true, "Ghostwhite": false, "Clearink": false, "Composite lab": true, "Under the glass": false, "Hidden panel": false, "Closed shadow": false, "Order 1000": true, "Order 1999": false, "Save": false},
    "notice": {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": []},
    "contrast": {
      "cv2": {"n": 10400, "min": 0, "max": 255, "range": 255, "mean": [235, 235, 235]},
      "ghost": {"n": 1808, "min": 255, "max": 255, "range": 0, "mean": [255, 255, 255]},
      "save": {"n": 987, "min": 63.3, "max": 255, "range": 191.7, "mean": [67, 137, 99]},
      "under": {"n": 7200, "min": 0, "max": 235, "range": 235, "mean": [206, 206, 206]},
      "clear": {"n": 1344, "min": 255, "max": 255, "range": 0, "mean": [255, 255, 255]}
    },
    "hits": {
      "canvas": {"normal": "CANVAS#cv2", "ignore": "::backdrop", "same": false},
      "ghost": {"normal": "SPAN#ghost", "ignore": "::backdrop", "same": false},
      "under": {"normal": "BUTTON#under", "ignore": "::backdrop", "same": false}
    },
    "boxes": {
      "cv2": {"x": 0, "y": 165, "w": 260, "h": 40, "bid": 35},
      "ghost": {"x": 0, "y": 224, "w": 112.0625, "h": 16, "bid": 38},
      "clear": {"x": 115.953125, "y": 224, "w": 82.5, "h": 16, "source": "boxModel"},
      "hdr": null,
      "save": {"x": 0, "y": 592, "w": 46.390625, "h": 21, "bid": 111},
      "under": {"x": 600, "y": 72, "w": 180, "h": 40, "bid": 19},
      "nodisp": null,
      "hdrFallback": null
    }
  },
  "w12b": {"skipped": true},
  "w13": {
    "pdfMs": 18.5,
    "bytes": 34195,
    "pages": 2,
    "itemCount": 43,
    "present": {
      "CANVAS TOTAL 42": false,
      "Ghostwhite secret": true,
      "Clearink note": true,
      "Hidden panel text": false,
      "Closed shadow action": true,
      "Content-visibility text": true,
      "Decorative label": true,
      "Order 1000": true,
      "Order 1007": false,
      "Order 1008": false,
      "Bottom text far below the fold": true,
      "Are you sure?": false,
      "Popover content": true,
      "Details body text": false,
      "Composite lab": true,
      "Inert action": true
    },
    "notice": {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 1, "afterprint": 1, "mediaChange": 2}, "globals": []},
    "sample": ["Name", " ", "Ada Lovelace", " ", "Agree", " ", "Large", "Closed shadow action", "Decorative label", "Ghostwhite secret", " ", "Clearink note", "Inert action", "More", "Scroll line 0", "Scroll line 1", "Scroll line 2", "Scroll line 3", "Edit", " ", "Alpha", "Edit", " ", "Beta", "Edit"]
  },
  "w14": {
    "layerCount": 13,
    "want": {"cv2": 35, "anim": 6, "pop": 118, "glass": 21},
    "matched": [
      {"id": "6", "w": 260, "h": 40, "x": 0, "y": 0, "bid": 35, "draws": true, "reasons": ["Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic."]},
      {"id": "10", "w": 30, "h": 30, "x": 0, "y": 0, "bid": 6, "draws": true, "reasons": ["Has an active accelerated transform animation or transition."]},
      {"id": "16", "w": 192, "h": 28, "x": 0, "y": 0, "bid": 118, "draws": true, "reasons": ["Overlaps other composited content."]}
    ],
    "reasonsSample": [
      {"id": "7", "w": 0, "h": 0, "x": 0, "y": 0, "bid": null, "draws": true, "reasons": []},
      {"id": "17", "w": 900, "h": 700, "x": 0, "y": 0, "bid": 2, "draws": false, "reasons": ["Is for the visual viewport.", "Is a scrollable overflow element using accelerated scrolling."]},
      {"id": "8", "w": 900, "h": 700, "x": 0, "y": 0, "bid": 2, "draws": false, "reasons": ["Is a scrollable overflow element using accelerated scrolling."]},
      {"id": "9", "w": 900, "h": 4963, "x": 0, "y": 0, "bid": 2, "draws": true, "reasons": ["Is the document.rootScroller.", "Is a scrollable overflow element using accelerated scrolling."]},
      {"id": "6", "w": 260, "h": 40, "x": 0, "y": 0, "bid": 35, "draws": true, "reasons": ["Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic."]},
      {"id": "10", "w": 30, "h": 30, "x": 0, "y": 0, "bid": 6, "draws": true, "reasons": ["Has an active accelerated transform animation or transition."]},
      {"id": "11", "w": 900, "h": 60, "x": 0, "y": 0, "bid": 18, "draws": true, "reasons": ["Overlaps other composited content."]},
      {"id": "12", "w": 900, "h": 162, "x": 0, "y": 0, "bid": 78, "draws": true, "reasons": ["Overlaps other composited content."]},
      {"id": "21", "w": 900, "h": 120, "x": 0, "y": 0, "bid": 122, "draws": false, "reasons": ["Overlaps other composited content."]},
      {"id": "14", "w": 900, "h": 32, "x": 0, "y": 0, "bid": 16, "draws": true, "reasons": ["Overlaps other composited content."]},
      {"id": "15", "w": 900, "h": 700, "x": 0, "y": 0, "bid": 135, "draws": true, "reasons": ["Overlaps other composited content."]},
      {"id": "16", "w": 192, "h": 28, "x": 0, "y": 0, "bid": 118, "draws": true, "reasons": ["Overlaps other composited content."]}
    ],
    "notice": {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": []},
    "snapMs": null,
    "reasonMs": {"median": 0.7, "min": 0.6, "max": 1, "n": 5}
  }
}
```

Second process, `node extra2.mjs`, for the header box, forced-colours OCR, five print timings, and whether `#glass` has a layer. The observer was reset after forced colours was applied, so `mediaChange` 0 in this output does not override W6.

```js
import { createRequire } from 'node:module';
import { openBrowser, bench, shot, reset, seen } from './lib.mjs';
import { prepare } from './prepare.mjs';
const require = createRequire('/tmp/s8deps/package.json');
const { createWorker } = require('tesseract.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function spread(img, box) {
  const x0 = Math.max(0, box.x | 0), y0 = Math.max(0, box.y | 0);
  const x1 = Math.min(img.width, Math.ceil(box.x + box.w));
  const y1 = Math.min(img.height, Math.ceil(box.y + box.h));
  let n = 0, min = 255, max = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * img.width + x) * 4;
    const g = (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3;
    if (g < min) min = g; if (g > max) max = g; n++;
  }
  return { n, range: +(max - min).toFixed(1) };
}

async function box(cdp, sel) {
  const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
  const { model } = await cdp.send('DOM.getBoxModel', { nodeId });
  const q = model.border;
  const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
async function clip(cdp, b, pad = 0) {
  const c = { x: Math.max(0, Math.floor(b.x) - pad), y: Math.max(0, Math.floor(b.y) - pad), width: Math.ceil(b.w) + pad * 2, height: Math.ceil(b.h) + pad * 2, scale: 1 };
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: c });
  return Buffer.from(data, 'base64');
}
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const { browser, page, cdp } = await openBrowser();
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await prepare(page);
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await cdp.send('DOM.enable');
const hdr = await box(cdp, '[data-truth="hdr"]');
const cv = await box(cdp, '#cv2');
const img = await shot(cdp);
const worker = await createWorker('eng', 1, { cachePath: '/tmp/tess-cache' });
await worker.setParameters({ tessedit_pageseg_mode: '7' });
async function read(buf) {
  const { data } = await worker.recognize(buf);
  return { text: norm(data.text), conf: data.confidence };
}
const normal = { header: await read(await clip(cdp, hdr)), canvas: await read(await clip(cdp, cv, 2)) };
await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
await sleep(150);
await reset(page);
const forcedClipH = await clip(cdp, hdr);
const forcedClipC = await clip(cdp, cv, 2);
const forced = { header: await read(forcedClipH), canvas: await read(forcedClipC) };
const imgF = await shot(cdp);
const notice = await seen(page);
await cdp.send('Emulation.setEmulatedMedia', { features: [] });
await worker.terminate();

await page.evaluate(() => document.getElementById('pop').hidePopover());
await reset(page);
const pdfMs = await bench(() => cdp.send('Page.printToPDF', {
  printBackground: false,
  paperWidth: 9.375,
  paperHeight: 20,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
}));
const noticePdf = await seen(page);

let layers = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { layers = e.layers || layers; });
await cdp.send('LayerTree.enable');
await sleep(200);
const bids = new Set(layers.map((l) => l.backendNodeId));
const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
async function bid(sel) {
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
  if (!nodeId) return null;
  const { node } = await cdp.send('DOM.describeNode', { nodeId });
  return node.backendNodeId;
}
const glass = await bid('#glass');
const canvas = await bid('#cv2');
console.log(JSON.stringify({
  hdr, cv,
  contrast: { header: spread(img, hdr), headerForced: spread(imgF, hdr), canvas: spread(img, cv) },
  normal, forced, forcedNotice: notice,
  pdfMs, pdfNotice: noticePdf,
  layerCount: layers.length,
  glassBid: glass, glassHasLayer: bids.has(glass),
  canvasBid: canvas, canvasHasLayer: bids.has(canvas),
}, null, 2));
await browser.close();
```

Output, exact:

```
{
  "hdr": {"x": 0, "y": 0, "w": 900, "h": 32},
  "cv": {"x": 0, "y": 165, "w": 260, "h": 40},
  "contrast": {
    "header": {"n": 28800, "range": 187},
    "headerForced": {"n": 28800, "range": 255},
    "canvas": {"n": 10400, "range": 255}
  },
  "normal": {"header": {"text": "Composite lab", "conf": 96}, "canvas": {"text": "CANVAS TOTAL 42", "conf": 96}},
  "forced": {"header": {"text": "Composite lab", "conf": 96}, "canvas": {"text": "CANVAS TOTAL 42", "conf": 96}},
  "forcedNotice": {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0}, "globals": []},
  "pdfMs": {"median": 7.8, "min": 6.6, "max": 11.2, "n": 5},
  "pdfNotice": {"seen": {"resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 5, "afterprint": 5, "mediaChange": 9}, "globals": []},
  "layerCount": 11,
  "glassBid": 65,
  "glassHasLayer": false,
  "canvasBid": 27,
  "canvasHasLayer": true
}
```

Catch: the quartile block between `BOXES` and `W12` is the OCR worker, not the page. Ghost and clear are range 0 and the worker still emitted `I`. Full-page PSM 6 misread Decorative as `Decoraiive` and Edit as `[Eat`, and it missed `Save` and `Under the glass`, which the PSM 7 clips returned. PDF text includes those invisible DOM strings and the off-screen content-visibility text, and excludes the canvas words. `#anim`'s layer reason still said the transform animation was active after the pixels had stopped.

### Loop 2 runs

Same headless shell, Playwright 1.64.0, Node v22.23.3. tesseract.js 5.1.1 with `/tmp/tess-lang/eng.traineddata.gz` (the 4.0.0 file from jsDelivr, 10923060 bytes). pdfjs-dist 4.10.38. Server on port 8801.

The planning note for item 1 expected the timer to stay still once both calls had been made. That part holds. Playback rate alone does not do it. Item 4 expected a 4 px pad to separate the glass from the button. It cannot: the two boxes are the same rectangle, and padding both of them keeps them the same. Item 5 expected the animation layer reason to go idle. It stays on the active-transform string.

`loop2.mjs` printed L2-1 (CSS half), L2-5, L2-2, L2-3 and L2-4. It then logged `vt start` and did not return from the next `page.goto` for more than three minutes. That process was killed. `vt.mjs` is the virtual-time half, in a fresh browser.

`loop2.mjs`:

```js
// Loop 2. Server already on http://127.0.0.1:8801
// PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node loop2.mjs
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { writeSync } from 'node:fs';
import { prepare } from './prepare.mjs';
import { dhash, ham, hexHash, diffBox } from './png.mjs';
import { bench, boxOf, findByAttr, findById, layoutOf, openBrowser, reset, seen, shot, snap } from './lib.mjs';

const require = createRequire('/tmp/s8deps/package.json');
const { createWorker } = require('tesseract.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => writeSync(1, s + '\n');
const out = {};

function idOf(node) {
  const attrs = node.attributes || [];
  for (let i = 0; i < attrs.length; i += 2) if (attrs[i] === 'id') return attrs[i + 1];
  return null;
}
async function hitName(cdp, x, y, ignore) {
  const xi = Math.round(x), yi = Math.round(y);
  const h = await cdp.send('DOM.getNodeForLocation', { x: xi, y: yi, ignorePointerEventsNone: !!ignore });
  const { node } = await cdp.send('DOM.describeNode', { backendNodeId: h.backendNodeId });
  const id = idOf(node);
  return { name: (node.pseudoType || node.nodeName) + (id ? '#' + id : ''), bid: h.backendNodeId, x: xi, y: yi };
}
function inside(p, b) {
  return b && p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;
}
function padBox(b, p) {
  return { x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2 };
}
async function boxSel(cdp, sel) {
  const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
  if (!nodeId) return null;
  const { model } = await cdp.send('DOM.getBoxModel', { nodeId });
  const q = model.border;
  const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, nodeId };
}
async function computedPE(cdp, sel) {
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
  if (!nodeId) return null;
  const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId });
  const row = computedStyle.find((s) => s.name === 'pointer-events');
  return row ? row.value : null;
}

async function ready(page, path) {
  await page.goto('http://127.0.0.1:8801' + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
}

const { browser, page, cdp } = await openBrowser();
const netIds = [];
await cdp.send('Network.enable');
cdp.on('Network.responseReceived', (e) => { if (e.response.url.includes('/api/items')) netIds.push(e.requestId); });
await cdp.send('Animation.enable');
await cdp.send('DOM.enable');
await ready(page, '/f1');
await prepare(page);

await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await sleep(40);
await reset(page);
async function animSample() {
  const sn = await snap(cdp);
  const b = boxOf(sn.documents[0], sn.strings, 'anim');
  const hit = await hitName(cdp, b.x + b.w / 2, b.y + b.h / 2, false);
  return {
    bounds: { x: +b.x.toFixed(2), y: +b.y.toFixed(2), w: +b.w.toFixed(2), h: +b.h.toFixed(2), bid: b.backendNodeId },
    hit,
  };
}
const snapMs = await bench(() => snap(cdp));
const a0 = await animSample();
const img0 = await shot(cdp);
const ticks0 = await page.evaluate(() => window.__ticks);
await sleep(200);
const a1 = await animSample();
const img1 = await shot(cdp);
const ticks1 = await page.evaluate(() => window.__ticks);
const bandCss = diffBox(img0, img1, { x: 0, y: a0.bounds.y, w: 220, h: a0.bounds.h });
const hitMs = await bench(() => hitName(cdp, a0.bounds.x + a0.bounds.w / 2, a0.bounds.y + a0.bounds.h / 2, false));
const noticeCss = await seen(page);
out.l21 = {
  snapMs, hitMs,
  cssOnly: {
    before: a0, after: a1,
    boundsSame: JSON.stringify(a0.bounds) === JSON.stringify(a1.bounds),
    hitSame: a0.hit.bid === a1.hit.bid,
    band: bandCss,
    ticksDelta: ticks1 - ticks0,
    notice: noticeCss,
  },
};
log('L21css ' + JSON.stringify(out.l21));

let layers = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { layers = e.layers || layers; });
try { await cdp.send('LayerTree.enable'); } catch (e) { out.l25enable = String(e.message || e).split('\n')[0]; }
await sleep(300);
async function reasonsFor(list) {
  const rows = [];
  for (const layer of list) {
    let reasons = null;
    try { reasons = await cdp.send('LayerTree.compositingReasons', { layerId: layer.layerId }); }
    catch (e) { reasons = { error: String(e.message || e).split('\n')[0] }; }
    rows.push({
      id: layer.layerId, w: layer.width, h: layer.height, bid: layer.backendNodeId || null,
      transform: layer.transform || null,
      reasons: reasons.compositingReasons || reasons.error || reasons,
    });
  }
  return rows;
}
const layerRows = await reasonsFor(layers);
const snL = await snap(cdp);
const canvasBox = boxOf(snL.documents[0], snL.strings, 'cv2');
const animBid = a0.bounds.bid;
const canvasBid = canvasBox.backendNodeId;
function pick(bid) { return layerRows.filter((r) => r.bid === bid); }
out.l25 = {
  layerCount: layers.length,
  anim: pick(animBid),
  canvas: pick(canvasBid),
  reasonMs: layers.length ? await bench(() => cdp.send('LayerTree.compositingReasons', { layerId: layers[0].layerId })) : null,
};

let worker;
try {
  log('ocr start');
  worker = await createWorker('eng', 1, { langPath: '/tmp/tess-lang', cachePath: '/tmp/tess-cache', gzip: true });
  await worker.setParameters({ tessedit_pageseg_mode: '7' });
  const clip = {
    x: Math.max(0, Math.floor(canvasBox.x)),
    y: Math.max(0, Math.floor(canvasBox.y)),
    width: Math.ceil(canvasBox.w),
    height: Math.ceil(canvasBox.h),
    scale: 1,
  };
  const png = await cdp.send('Page.captureScreenshot', { format: 'png', clip });
  const rec = await worker.recognize(Buffer.from(png.data, 'base64'));
  await reset(page);
  out.l25.ocr = { text: String(rec.data.text).replace(/\s+/g, ' ').trim(), conf: rec.data.confidence, clip };
  out.l25.notice = await seen(page);
} catch (e) {
  out.l25.ocr = { error: String(e && e.stack || e).split('\n').slice(0, 6) };
}
log('L21 ' + JSON.stringify(out.l21));
log('L25 ' + JSON.stringify(out.l25));

await page.evaluate(() => document.getElementById('pop').hidePopover());
await reset(page);
const glass = await boxSel(cdp, '#glass');
const under = await boxSel(cdp, '#under');
const inert = await boxSel(cdp, '[data-truth="inert"]');
const pe = {
  glass: await computedPE(cdp, '#glass'),
  inert: await computedPE(cdp, '[data-truth="inert"]'),
};
const fromPoint = await page.evaluate(() => {
  function probe(sel) {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    const x = Math.round(r.left + 8), y = Math.round(r.top + r.height / 2);
    const label = (n) => (n && (n.id ? n.tagName + '#' + n.id : n.tagName)) || null;
    return {
      x, y,
      elementFromPoint: label(document.elementFromPoint(x, y)),
      elementsFromPoint: document.elementsFromPoint(x, y).map(label),
    };
  }
  return { glass: probe('#glass'), inert: probe('[data-truth="inert"]'), under: probe('#under') };
});
const tLattice = performance.now();
const disagree = [];
let calls = 0;
const nameCache = new Map();
async function nameOf(bid) {
  if (nameCache.has(bid)) return nameCache.get(bid);
  const { node } = await cdp.send('DOM.describeNode', { backendNodeId: bid });
  const id = idOf(node);
  const name = (node.pseudoType || node.nodeName) + (id ? '#' + id : '');
  nameCache.set(bid, name);
  return name;
}
for (let y = 0; y < 700; y += 40) {
  for (let x = 0; x < 900; x += 40) {
    const n = await cdp.send('DOM.getNodeForLocation', { x, y, ignorePointerEventsNone: false });
    const g = await cdp.send('DOM.getNodeForLocation', { x, y, ignorePointerEventsNone: true });
    calls += 2;
    if (n.backendNodeId !== g.backendNodeId) {
      disagree.push({ x, y, normal: await nameOf(n.backendNodeId), ignore: await nameOf(g.backendNodeId) });
    }
  }
}
const latticeMs = +(performance.now() - tLattice).toFixed(1);
function countIn(box) { return disagree.filter((p) => inside(p, box)).length; }
const noticeHit = await seen(page);
out.l22 = {
  latticeMs, calls, disagree: disagree.length,
  inGlass: countIn(glass), inUnder: countIn(under), inInert: countIn(inert),
  boxes: { glass, under, inert },
  pe, fromPoint,
  sample: disagree.slice(0, 8),
  notice: noticeHit,
};
log('L22 ' + JSON.stringify(out.l22));

const body = JSON.parse((await cdp.send('Network.getResponseBody', { requestId: netIds[0] })).body);
const sn = await snap(cdp);
const strings = sn.strings;
const doc = sn.documents[0];
const layoutText = new Set(doc.layout.text.map((i) => strings[i]));
const stringSet = new Set(strings);
const orders = body;
const inStrings = orders.filter((s) => stringSet.has(s));
const inLayout = orders.filter((s) => layoutText.has(s));
const needles = ['CANVAS TOTAL 42', 'Closed shadow action', 'Content-visibility text', 'Hidden panel text', 'Ghostwhite secret', 'Clearink note', 'Details body text', 'Order 1000', 'Order 1007', 'Order 1008'];
function present(set, pred) {
  const o = {};
  for (const n of needles) o[n] = pred(n);
  return o;
}
await reset(page);
const printMs = await bench(() => cdp.send('Page.printToPDF', {
  printBackground: true, paperWidth: 9.375, paperHeight: 40,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
}));
const pdfMsg = await cdp.send('Page.printToPDF', {
  printBackground: true, paperWidth: 9.375, paperHeight: 40,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
});
const pdfjs = await import(pathToFileURL('/tmp/s8deps/node_modules/pdfjs-dist/legacy/build/pdf.mjs').href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL('/tmp/s8deps/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs').href;
const pdfDoc = await pdfjs.getDocument({ data: new Uint8Array(Buffer.from(pdfMsg.data, 'base64')), isEvalSupported: false }).promise;
let pdfText = '';
for (let p = 1; p <= pdfDoc.numPages; p++) {
  const tc = await (await pdfDoc.getPage(p)).getTextContent();
  pdfText += tc.items.map((it) => it.str).join('\n') + '\n';
}
const pdfOrders = orders.filter((s) => pdfText.includes(s));
const noticePdf = await seen(page);
out.l23 = {
  printMs,
  pages: pdfDoc.numPages,
  orders: { network: orders.length, stringTable: inStrings.length, layout: inLayout.length, pdf: pdfOrders.length },
  pdfMissingOrdersSample: orders.filter((s) => !pdfText.includes(s)).slice(0, 3),
  stringTable: present(stringSet, (n) => stringSet.has(n) || strings.some((s) => s.includes(n))),
  stringExact: present(stringSet, (n) => stringSet.has(n)),
  layout: present(layoutText, (n) => layoutText.has(n)),
  pdf: present(pdfText, (n) => pdfText.includes(n)),
  notice: noticePdf,
};
log('L23 ' + JSON.stringify(out.l23));

function edits(docu, strs) {
  const found = [];
  const n = docu.nodes.nodeName.length;
  for (let i = 0; i < n; i++) {
    if (strs[docu.nodes.nodeName[i]] !== 'BUTTON') continue;
    let p = docu.nodes.parentIndex?.[i];
    let inRows = false;
    while (p != null && p >= 0) {
      const row = docu.nodes.attributes[p] || [];
      for (let a = 0; a < row.length; a += 2) if (strs[row[a]] === 'id' && strs[row[a + 1]] === 'rows') inRows = true;
      p = docu.nodes.parentIndex?.[p];
    }
    if (!inRows) continue;
    const lay = layoutOf(docu, i);
    if (!lay) continue;
    const truth = (docu.nodes.attributes[i] || []);
    let key = null;
    for (let a = 0; a < truth.length; a += 2) if (strs[truth[a]] === 'data-truth') key = strs[truth[a + 1]];
    found.push({ key, box: { x: lay.x, y: lay.y, w: lay.w, h: lay.h } });
  }
  return found;
}
async function grab(path, closeDialog) {
  await ready(page, path);
  if (path === '/f1') await prepare(page);
  if (closeDialog) await page.evaluate(() => document.getElementById('dlg').close());
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await sleep(40);
  await reset(page);
  const snn = await snap(cdp);
  const im = await shot(cdp);
  const d = snn.documents[0];
  const strs = snn.strings;
  const ids = {};
  for (const id of ['glass', 'under', 'save']) {
    const b = boxOf(d, strs, id);
    ids[id] = { x: b.x, y: b.y, w: b.w, h: b.h };
  }
  const notice = await seen(page);
  return { im, ids, edits: edits(d, strs), notice };
}
function hashOf(im, box, pad) {
  const h = dhash(im, pad ? padBox(box, pad) : box);
  return h;
}
const f1 = await grab('/f1', false);
const f3 = await grab('/f3', true);
function pairDist(im, a, b, pad) {
  return ham(hashOf(im, a, pad), hashOf(im, b, pad));
}
function editDists(pack, pad) {
  const hs = pack.edits.map((e) => ({ key: e.key, h: hashOf(pack.im, e.box, pad) }));
  const rows = [];
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
    rows.push({ a: hs[i].key, b: hs[j].key, d: ham(hs[i].h, hs[j].h) });
  }
  return rows;
}
function greedyEdits(pad) {
  const A = f1.edits.map((e) => ({ key: e.key, h: hashOf(f1.im, e.box, pad) }));
  const B = f3.edits.map((e) => ({ key: e.key, h: hashOf(f3.im, e.box, pad) }));
  const pairs = [];
  for (const x of A) for (const y of B) pairs.push({ x, y, d: ham(x.h, y.h) });
  pairs.sort((p, q) => p.d - q.d);
  const ua = new Set(), ub = new Set(), chosen = [];
  for (const p of pairs) {
    if (ua.has(p.x.key) || ub.has(p.y.key)) continue;
    ua.add(p.x.key); ub.add(p.y.key); chosen.push({ a: p.x.key, b: p.y.key, d: p.d, ok: p.x.key === p.y.key });
  }
  return chosen;
}
function saveDist(pad) {
  return ham(hashOf(f1.im, f1.ids.save, pad), hashOf(f3.im, f3.ids.save, pad));
}
out.l24 = {
  glassUnderBoxesEqual: JSON.stringify(f1.ids.glass) === JSON.stringify(f1.ids.under),
  glass: f1.ids.glass, under: f1.ids.under,
  glassUnderDist: { pad0: pairDist(f1.im, f1.ids.glass, f1.ids.under, 0), pad4: pairDist(f1.im, f1.ids.glass, f1.ids.under, 4) },
  editSelf: { pad0: editDists(f1, 0), pad4: editDists(f1, 4) },
  editMatch: { pad0: greedyEdits(0), pad4: greedyEdits(4) },
  saveDist: { pad0: saveDist(0), pad4: saveDist(4) },
  saveBoxes: { f1: f1.ids.save, f3: f3.ids.save },
  noticeF1: f1.notice, noticeF3: f3.notice,
};
log('L24 ' + JSON.stringify(out.l24));

log('vt start');
await ready(page, '/f1');
await prepare(page);
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await sleep(40);
const beforeVt = await animSample();
const imgB = await shot(cdp);
const ticksB = await page.evaluate(() => window.__ticks);
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
await sleep(200);
const adv = await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 5 });
const ticksA = await page.evaluate(() => window.__ticks);
const afterVt = await animSample();
const imgA = await shot(cdp);
out.l21.virtual = {
  ticksBefore: ticksB,
  ticksAfter: ticksA,
  delta: ticksA - ticksB,
  advance: adv,
  boundsSame: JSON.stringify(beforeVt.bounds) === JSON.stringify(afterVt.bounds),
  hitSame: beforeVt.hit.bid === afterVt.hit.bid,
  before: beforeVt,
  after: afterVt,
  band: diffBox(imgB, imgA, { x: 0, y: beforeVt.bounds.y, w: 220, h: beforeVt.bounds.h }),
};
log('L21vt ' + JSON.stringify(out.l21.virtual));
try { await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 500 }); } catch {}

if (worker) await worker.terminate();
await browser.close();
log('DONE');
```

Output, exact, up to the killed navigation:

```
L21css {"snapMs":{"median":2.5,"min":2.3,"max":3,"n":5},"hitMs":{"median":1.4,"min":1.3,"max":3.6,"n":5},"cssOnly":{"before":{"bounds":{"x":82.2,"y":32,"w":30.02,"h":30,"bid":3},"hit":{"name":"DIV#anim","bid":3,"x":97,"y":47}},"after":{"bounds":{"x":82.2,"y":32,"w":30.02,"h":30,"bid":3},"hit":{"name":"DIV#anim","bid":3,"x":97,"y":47}},"boundsSame":true,"hitSame":true,"band":{"changed":0,"total":6600,"frac":0,"mae":0},"ticksDelta":5,"notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}}
ocr start
L21 {"snapMs":{"median":2.5,"min":2.3,"max":3,"n":5},"hitMs":{"median":1.4,"min":1.3,"max":3.6,"n":5},"cssOnly":{"before":{"bounds":{"x":82.2,"y":32,"w":30.02,"h":30,"bid":3},"hit":{"name":"DIV#anim","bid":3,"x":97,"y":47}},"after":{"bounds":{"x":82.2,"y":32,"w":30.02,"h":30,"bid":3},"hit":{"name":"DIV#anim","bid":3,"x":97,"y":47}},"boundsSame":true,"hitSame":true,"band":{"changed":0,"total":6600,"frac":0,"mae":0},"ticksDelta":5,"notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}}
L25 {"layerCount":13,"anim":[{"id":"10","w":30,"h":30,"bid":3,"transform":[1,0,0,0,0,1,0,0,0,0,1,0,82.2155990600586,32,0,1],"reasons":["Has an active accelerated transform animation or transition."]}],"canvas":[{"id":"6","w":260,"h":40,"bid":35,"transform":[1,0,0,0,0,1,0,0,0,0,1,0,0,165,0,1],"reasons":["Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic."]}],"reasonMs":{"median":0.7,"min":0.7,"max":0.8,"n":5},"ocr":{"text":"CANVAS TOTAL 42","conf":96,"clip":{"x":0,"y":165,"width":260,"height":40,"scale":1}},"notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}
L22 {"latticeMs":559.1,"calls":828,"disagree":28,"inGlass":5,"inUnder":5,"inInert":23,"boxes":{"glass":{"x":600,"y":72,"w":180,"h":40,"nodeId":57},"under":{"x":600,"y":72,"w":180,"h":40,"nodeId":108},"inert":{"x":0,"y":240,"w":900,"h":21,"nodeId":141}},"pe":{"glass":"none","inert":"auto"},"fromPoint":{"glass":{"x":608,"y":92,"elementFromPoint":"BUTTON#under","elementsFromPoint":["BUTTON#under","DIV#stage","BODY","HTML"]},"inert":{"x":8,"y":251,"elementFromPoint":"BODY","elementsFromPoint":["BODY","HTML"]},"under":{"x":608,"y":92,"elementFromPoint":"BUTTON#under","elementsFromPoint":["BUTTON#under","DIV#stage","BODY","HTML"]}},"sample":[{"x":600,"y":80,"normal":"BUTTON#under","ignore":"DIV#glass"},{"x":640,"y":80,"normal":"BUTTON#under","ignore":"DIV#glass"},{"x":680,"y":80,"normal":"BUTTON#under","ignore":"DIV#glass"},{"x":720,"y":80,"normal":"BUTTON#under","ignore":"DIV#glass"},{"x":760,"y":80,"normal":"BUTTON#under","ignore":"DIV#glass"},{"x":0,"y":240,"normal":"BODY","ignore":"BUTTON#inertbtn"},{"x":40,"y":240,"normal":"BODY","ignore":"BUTTON#inertbtn"},{"x":80,"y":240,"normal":"BODY","ignore":"BUTTON#inertbtn"}],"notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}
L23 {"printMs":{"median":9.4,"min":8.2,"max":22.4,"n":5},"pages":2,"orders":{"network":200,"stringTable":8,"layout":8,"pdf":7},"pdfMissingOrdersSample":["Order 1007","Order 1008","Order 1009"],"stringTable":{"CANVAS TOTAL 42":true,"Closed shadow action":true,"Content-visibility text":true,"Hidden panel text":true,"Ghostwhite secret":true,"Clearink note":true,"Details body text":true,"Order 1000":true,"Order 1007":true,"Order 1008":false},"stringExact":{"CANVAS TOTAL 42":false,"Closed shadow action":true,"Content-visibility text":false,"Hidden panel text":true,"Ghostwhite secret":true,"Clearink note":true,"Details body text":true,"Order 1000":true,"Order 1007":true,"Order 1008":false},"layout":{"CANVAS TOTAL 42":false,"Closed shadow action":true,"Content-visibility text":false,"Hidden panel text":false,"Ghostwhite secret":true,"Clearink note":true,"Details body text":false,"Order 1000":true,"Order 1007":true,"Order 1008":false},"pdf":{"CANVAS TOTAL 42":false,"Closed shadow action":true,"Content-visibility text":true,"Hidden panel text":false,"Ghostwhite secret":true,"Clearink note":true,"Details body text":false,"Order 1000":true,"Order 1007":false,"Order 1008":false},"notice":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":6,"afterprint":6,"mediaChange":11},"globals":[]}}
L24 {"glassUnderBoxesEqual":true,"glass":{"x":600,"y":72,"w":180,"h":40},"under":{"x":600,"y":72,"w":180,"h":40},"glassUnderDist":{"pad0":0,"pad4":0},"editSelf":{"pad0":[{"a":"edit-a","b":"edit-b","d":0},{"a":"edit-a","b":"edit-c","d":0},{"a":"edit-b","b":"edit-c","d":0}],"pad4":[{"a":"edit-a","b":"edit-b","d":3},{"a":"edit-a","b":"edit-c","d":6},{"a":"edit-b","b":"edit-c","d":3}]},"editMatch":{"pad0":[{"a":"edit-a","b":"edit-c","d":0,"ok":false},{"a":"edit-b","b":"edit-a","d":0,"ok":false},{"a":"edit-c","b":"edit-b","d":0,"ok":false}],"pad4":[{"a":"edit-a","b":"edit-c","d":0,"ok":false},{"a":"edit-b","b":"edit-a","d":0,"ok":false},{"a":"edit-c","b":"edit-b","d":0,"ok":false}]},"saveDist":{"pad0":16,"pad4":12},"saveBoxes":{"f1":{"x":0,"y":592,"w":46.390625,"h":21},"f3":{"x":0,"y":642,"w":100.484375,"h":21}},"noticeF1":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]},"noticeF3":{"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"globals":[]}}
vt start
```

`vt.mjs` (the run that returned):

```js
// Virtual-time half of loop 2 item 1. The page cannot run evaluate while virtual time is paused,
// so the tick read is issued first and then a 20 ms advance lets that callback run.
// The interval is 50 ms, so 20 ms should not add a tick.
import { writeSync } from 'node:fs';
import { prepare } from './prepare.mjs';
import { boxOf, openBrowser, shot } from './lib.mjs';
import { diffBox } from './png.mjs';
const log = (s) => writeSync(1, s + '\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { browser, page, cdp } = await openBrowser();
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready);
await prepare(page);
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await sleep(40);
async function sample() {
  const sn = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
  const b = boxOf(sn.documents[0], sn.strings, 'anim');
  const x = Math.round(b.x + b.w / 2), y = Math.round(b.y + b.h / 2);
  const h = await cdp.send('DOM.getNodeForLocation', { x, y });
  const { node } = await cdp.send('DOM.describeNode', { backendNodeId: h.backendNodeId });
  const attrs = node.attributes || [];
  let id = null;
  for (let i = 0; i < attrs.length; i += 2) if (attrs[i] === 'id') id = attrs[i + 1];
  return { bounds: { x: +b.x.toFixed(2), y: +b.y.toFixed(2), w: +b.w.toFixed(2), h: +b.h.toFixed(2), bid: b.backendNodeId }, hit: node.nodeName + (id ? '#' + id : ''), hx: x, hy: y };
}
const before = await sample();
const img0 = await shot(cdp);
const t0 = await page.evaluate(() => window.__ticks);
log('before ' + JSON.stringify({ before, t0 }));
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
log('paused');
await sleep(200);
log('slept');
const tickP = page.evaluate(() => window.__ticks);
const adv = await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 20 });
const t1 = await tickP;
log('ticks ' + JSON.stringify({ t0, t1, delta: t1 - t0, adv }));
const afterP = sample();
const imgP = shot(cdp);
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 20 });
const after = await afterP;
const img1 = await imgP;
const band = diffBox(img0, img1, { x: 0, y: before.bounds.y, w: 220, h: before.bounds.h });
log(JSON.stringify({
  ticksBefore: t0, ticksAfter: t1, delta: t1 - t0,
  boundsSame: JSON.stringify(before.bounds) === JSON.stringify(after.bounds),
  hitSame: before.hit === after.hit,
  before, after, band,
}));
await browser.close();
```

Output, exact, of the script above:

```
before {"before":{"bounds":{"x":15.55,"y":32,"w":30.02,"h":30,"bid":6},"hit":"DIV#anim","hx":31,"hy":47},"t0":4}
paused
slept
ticks {"t0":4,"t1":4,"delta":0,"adv":{"virtualTimeTicksBase":837736.356}}
{"ticksBefore":4,"ticksAfter":4,"delta":0,"boundsSame":true,"hitSame":true,"before":{"bounds":{"x":15.55,"y":32,"w":30.02,"h":30,"bid":6},"hit":"DIV#anim","hx":31,"hy":47},"after":{"bounds":{"x":15.55,"y":32,"w":30.02,"h":30,"bid":6},"hit":"DIV#anim","hx":31,"hy":47},"band":{"changed":0,"total":6600,"frac":0,"mae":0}}
```

The earlier `vt.mjs`, which called `page.evaluate` only after `advance` had already returned, printed this and then was killed. It is not the result above:

```
before {"before":{"bounds":{"x":15.56,"y":32,"w":30.02,"h":30,"bid":6},"hit":"DIV#anim","hx":31,"hy":47},"t0":4}
paused
slept
advanced {"virtualTimeTicksBase":768250.951}
node:internal/modules/run_main:123
    triggerUncaughtException(
    ^

cdpSession.send: Target page, context or browser has been closed
    at shot (/workspace/research/wildcard/lib.mjs:28:30)
    at /workspace/research/wildcard/vt.mjs:40:20 {
  log: []
}

Node.js v22.23.3
```

Catch on L2-2: the five glass disagreements are the same five points as `inUnder`, because the boxes are equal. `elementsFromPoint` on the glass does not list `#glass`. On the inert div it returns only `BODY` and `HTML`. The CDP flag is what returns `#inertbtn`.

Catch on L2-3: `stringTable` in the JSON is a substring test, so `CANVAS TOTAL 42` is true there and false under `stringExact`. The text node is `Content-visibility text, far down`, so the exact needle `Content-visibility text` is false and the PDF `includes` test is true. The notice counts six prints, not five.

Catch on L2-4: pad 4 changes the Edit hashes (they are no longer identical to each other) and the cross-page greedy match is still distance 0 on the wrong buttons. The neighbor ink that differs inside one page is not what the matcher uses across the reorder.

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
- No `tesseract`, `pdftotext`, `orca`, `espeak`, Electron, or Qt binary on PATH.
- Fractional coordinates are a protocol error, not a truncation. See W5.
- `CSS.getComputedStyleForNode` with a backend id: `Protocol error (CSS.getComputedStyleForNode): Invalid parameters`. It wants a `nodeId` after `DOM.getDocument` and `pushNodesByBackendIdsToFrontend`.
- `node extra.mjs` before the `sleep` helper was put back: `ReferenceError: sleep is not defined`.
- ESM import of `tesseract.js`: `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'tesseract.js'`. `NODE_PATH` does not resolve ESM. Switched to `createRequire('/tmp/s8deps/package.json')`.
- Next run: `TypeError: Cannot read properties of null (reading 'x')` in `clipOf`. `<header>` has no `id`, and the forced-colours clip still called `pngClip` on that null. Guarded. Header box then came from `DOM.getBoxModel`.
- System `tesseract` and `pdftotext` are still absent. The JS libraries ran. `apt-get` is still `setgroups: Operation not permitted`.
- `/tmp/tess-cache` was not created. No `eng.traineddata` file remained, so this run cannot show that file's licence.
- Loop 2 first `loop2.mjs`: no output for several minutes. Stdout was block-buffered, and the worker was waiting on a stalled download of `eng.traineddata`. Killed. The language file was then saved at `/tmp/tess-lang/eng.traineddata.gz` and the script was pointed at it.
- Loop 2 `CSS.getComputedStyleForNode` with a node id taken before `CSS.enable`: `Protocol error (CSS.getComputedStyleForNode): Could not find node with given id`. The style read was moved to after a fresh `DOM.getDocument`.
- Loop 2 virtual time at the end of `loop2.mjs`: the log stops at `vt start`. `page.goto` did not finish. Killed after more than three minutes. `LayerTree` was still enabled. Not retried in that process.
- `vt.mjs` first version: `Emulation.setVirtualTimePolicy` advance returned, then `page.evaluate` for the tick count never returned, because the budget was already spent and virtual time was paused again. The read has to be started before the advance. The killed-process log is quoted under Loop 2 runs.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| Network body versus layout text, for virtual lists | out | one snapshot, about 2–3 ms on F1, plus the response body already buffered | Page script text is also in the string table | CDP, no library |
| `offsetRects` versus bounds, for transforms | out | inside the same snapshot | Bounds already include the transform on this Chrome | CDP |
| Mutation count versus a viewport diff, to spot silent paint | out | one screenshot, median 44 ms here | Threshold 24 was the earlier rule; animation clears it, `setAttribute` does not | none |
| AX count plus `DOM.getTopLayerElements`, to tell popover from modal | out | AX median 4 ms, top layer under 1 ms | Popover also has a backdrop node | CDP |
| `ignorePointerEventsNone` minus normal hit-test, after hiding top-layer backdrops | out | about 0.9 ms a call; a 40 px lattice was 2.0 s | Also returns `inert`, whose computed pointer-events is `auto` | CDP |
| Forced-colours (or achromatopsia) clip diff, to separate canvas ink from CSS paint | out | two screenshots | Forced colours fires `matchMedia`. Vision deficiency did not. OCR still reads the canvas under forced colours, so the pixel diff is the separator, not the OCR | CDP |
| dHash of an element's own box | out | one viewport shot, then crops | Same rectangle means same hash. Identical twins collide. Rename of Save was still nearest (distance 16) | none (the hash is in this file) |
| Vertical pixel shift on a frozen copy, dialog closed | out | one pair of shots | Modal backdrop makes every shift look equally bad | none |
| Read-only Playwright selector engine | page | median 1.6 ms | Runs in the page main world. `queryAll` only. Any stash the page can read is a write the page can see | Playwright is Apache-2.0 |
| Clip OCR (tesseract.js) versus a flat pixel range | out | canvas clip median 32.3 ms after init 311.9 ms. Full viewport once was 358.1 ms | Blank clips still return a character (`I`). Full-page PSM 6 missed two controls the clips hit. Forced colours did not stop it reading the canvas | tesseract.js and tesseract.js-core are Apache-2.0. The eng model was fetched by the library and was not left on disk, so its licence was not checked. Ship the JS. Treat the model as unchecked |
| `Page.printToPDF` text items (pdfjs-dist) | page | one call 18.5 ms; five calls median 7.8, min 6.6, max 11.2 | Fires `beforeprint`, `afterprint`, and print media changes. Does not see canvas `fillText`. Does see white-on-white, transparent text, closed shadow, and off-screen content-visibility text | pdfjs-dist is Apache-2.0 |
| `Animation.setPlaybackRate` 0, then bounds plus a pixel band | out | snapshot about 2.5 ms | Does not stop `setInterval`. The layer reason can still say the animation is active | CDP |
| `Emulation.setVirtualTimePolicy` pause | out | one 400 ms wall wait | `Runtime.evaluate` does not run while time is paused, so the tick read has to come after a small advance | CDP |
| LayerTree compositing reason on the canvas layer | out | median 0.7 ms | Reasons are strings, not a map back to the words. `#glass` had no layer at all | CDP |
| 4 px context crop on dHash | out | one screenshot, no extra library | Does nothing when the two boxes are equal. Did not fix the Edit reorder | none |
| Step-40 dual hit lattice after `hidePopover` | out | 559.1 ms for 828 calls | Also returns inert. `elementsFromPoint` does not | CDP |
| Virtual-time pause, with the tick read queued before `advance` | out | one 200 ms wall wait | An evaluate issued after the advance has returned does not run | CDP |

Playwright (Apache-2.0), tesseract.js (Apache-2.0) and pdfjs-dist (Apache-2.0) are on the ship list. Nothing that ran is GPL or AGPL. The eng traineddata file was not on disk after the first OCR run, so it is not cleared to ship. Loop 2 kept a gzip of the 4.0.0 eng model at `/tmp/tess-lang/eng.traineddata.gz` (10923060 bytes). Its licence was not opened.

For a composite: keep network-only rows, canvas-only ink, inert, and click-through glass as different evidence patterns. A PDF text layer is a fifth pattern: it recovers invisible DOM text and misses canvas ink, and the page can see the print. Do not treat top-layer membership as a modal. Do not treat snapshot bounds as the untransformed box. Do not treat a frozen pixel band as a cleared layer reason. Do not feed the raw string table to a matcher that must not see `data-truth`. Do not trust a blank-clip OCR character. Do not pad two identical boxes and expect a different hash.

## 7. Cheapest to re-run

Re-picked five, across both loops: `C2` (network versus layout), `C1` (backend id), `C3` (popover versus modal), `C4` (canvas versus CSS pixels), and `vt.mjs` (virtual time). The first four are unchanged below. `vt.mjs` is the new fifth. `cheap5.mjs` still ran in loop 1; it is not in this five because `vt.mjs` is the shorter clock check.

Server: `node server.mjs 8801` (the `+` fix is already in that file). Then `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node cheap.mjs`. Needs the fixture `prepare.mjs` and `observer.mjs` beside it. Under two minutes. Headless Chrome only.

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

`cheap.mjs`:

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

`cheap5.mjs` also ran. Output, exact:

```
{"animX":[82.22,82.22,82.22,82.22,82.22],"animPixel":{"changed":0,"total":6600},"ticksWhileFrozen":16,"virtual":{"before":29,"after":29,"delta":0},"pdfPages":2,"pdfHas":{"CANVAS TOTAL 42":false,"Ghostwhite secret":true,"Clearink note":true,"Hidden panel text":false,"Content-visibility text":true},"notice":{"beforeprint":1,"afterprint":1,"mediaChange":2,"mutation":0}}
```

```js
// C5. Server already on :8801. PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { openBrowser, shot, snap, boxOf, reset } from './lib.mjs';
import { prepare } from './prepare.mjs';
const require = createRequire('/tmp/s8deps/package.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  return { changed, total };
}

const { browser, page, cdp } = await openBrowser();
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await prepare(page);
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await sleep(30);
await reset(page);
const t0 = await page.evaluate(() => window.__ticks);
const xs = [];
for (let i = 0; i < 5; i++) {
  const sn = await snap(cdp);
  const b = boxOf(sn.documents[0], sn.strings, 'anim');
  xs.push(+b.x.toFixed(2));
  await sleep(100);
}
const a = await shot(cdp);
await sleep(200);
const c = await shot(cdp);
const sn = await snap(cdp);
const anim = boxOf(sn.documents[0], sn.strings, 'anim');
const t1 = await page.evaluate(() => window.__ticks);
const tb = await page.evaluate(() => window.__ticks);
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
await sleep(400);
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 5 });
const ta = await page.evaluate(() => window.__ticks);
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1000 });
const pdf = await cdp.send('Page.printToPDF', {
  printBackground: true, paperWidth: 9.375, paperHeight: 40,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
});
const pdfjs = await import(pathToFileURL('/tmp/s8deps/node_modules/pdfjs-dist/legacy/build/pdf.mjs').href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL('/tmp/s8deps/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs').href;
const doc = await pdfjs.getDocument({ data: new Uint8Array(Buffer.from(pdf.data, 'base64')), isEvalSupported: false }).promise;
let text = '';
for (let p = 1; p <= doc.numPages; p++) {
  const tc = await (await doc.getPage(p)).getTextContent();
  text += tc.items.map((it) => it.str).join('\n');
}
const needles = ['CANVAS TOTAL 42', 'Ghostwhite secret', 'Clearink note', 'Hidden panel text', 'Content-visibility text'];
const seen = await page.evaluate(() => window.__seen);
console.log(JSON.stringify({
  animX: xs,
  animPixel: frac(a, c, { x: 0, y: anim.y, w: 220, h: anim.h }),
  ticksWhileFrozen: t1 - t0,
  virtual: { before: tb, after: ta, delta: ta - tb },
  pdfPages: doc.numPages,
  pdfHas: Object.fromEntries(needles.map((n) => [n, text.includes(n)])),
  notice: { beforeprint: seen.beforeprint, afterprint: seen.afterprint, mediaChange: seen.mediaChange, mutation: seen.mutation },
}));
await browser.close();
```

The `vt.mjs` script and its output are in the Loop 2 runs section above. That is the fifth cheap re-run.

## 8. Open questions

- Loop 2 answered the inert question for this fixture: `elementFromPoint` and `elementsFromPoint` both skip the inert div, and `ignorePointerEventsNone` returns `#inertbtn` across that band. Not tried with a second inert node stacked on a real target.
- Loop 2 answered the white-on-white PDF question: the PDF text layer contains `Ghostwhite secret` and `Clearink note`. OCR of those clips does not.
- A 4 px pad does not separate two controls that share a rectangle. A larger pad was not tried. Neither was a crop that takes only the padding and not the shared interior.
- `#anim` still reports an active transform after playback rate 0. Not tried after `Animation.cancel`.
- Does `ignorePointerEventsNone` hit every inert node, or only when the inert box has no other target? One inert div was enough to dirty the lattice.
- Achromatopsia left the canvas unchanged here. Is that true for a canvas that uses `drawImage` of a CSS-coloured page, or only for `fillText`?
- dHash distance 44 on `#anim` under a modal still won the greedy pair. A larger page with more red controls would collide. Not tried at `?targets=1000`.
- `backendNodeId` survived one reload? No, on this shell. Not tried across a back-forward cache entry.
- Firefox and WebKit were not installed, so none of these CDP results have a cross-browser pair. The pixel shift and the dHash do not need CDP and could be repeated there.
- A real screen reader was not available. The AX tree is not speech.
- `Animation.setPlaybackRate` 0 left a dHash distance of 2 on `#anim` against itself in W4. W11 and C5, with a channel threshold of 24, then saw 0/6600 changed pixels in the travel band. The hash and the threshold are not the same test.
- Full-page PSM 6 missed `Save` and `Under the glass` after the clips had read both. Not tried with a second PSM on the same full image.
- Five prints gave `mediaChange` 9, not 10, beside `beforeprint` 5 and `afterprint` 5. Which print contributed one media event was not split out.
- The frozen `#anim` layer still reported an active transform animation. Not tried after `Animation.cancel` or after removing the CSS animation.

`run.mjs` (31,363 bytes) and `session8.mjs` (48,031 bytes) are the first-pass drivers for W1–W10. Their printed counters are the W1–W10 blocks above. They are not repeated a second time in this message. `check-fixtures.mjs`, `follow.mjs`, `probe3.mjs`, `probe4.mjs`, and `probe5.mjs` are the same: the outputs they printed are in F0, W2, W7b, and W9.
