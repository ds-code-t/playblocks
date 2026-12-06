# Round 3, session 2 (geometer): from a point to a node, and matching nodes across edits (Grok)

Status: part of the PLA-15 round 3 write-up, batch 2. Written by Grok Bot from Build's reports. Then I re-ran five claims on the box with my own code.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7).

Two machines are involved. Do not mix their numbers.

| Item | Build's runs | My re-runs (R1–R6) |
|---|---|---|
| OS | Debian 12, kernel 6.12.8+, x86_64 | Linux (the user's box), x86_64 |
| Browser | Chrome for Testing 156.0.8078.4, headless shell | Google Chrome 156.0.8078.47, `/usr/bin/google-chrome`, new headless mode. A full Chrome, not the headless shell |
| Playwright | 1.64.0 (Apache-2.0) | 1.65.2 (Apache-2.0) |
| Node | v22.23.3 | v24.22.1 |
| Python | 3.10.22, not used for numbers | Pillow only, not used here |
| Headless or headed | headless | headless |
| Viewport | 900×700, deviceScaleFactor 1 unless noted | 900×700, deviceScaleFactor 1 unless noted |
| Hardware | 2 CPUs, 3.84 GB RAM, no GPU | 8 vCPU, 16 GB RAM, no GPU |
| Fixtures | round 3 fixtures with template pieces joined by `+` | round 3 fixtures from `/workspace/playblocks-notes/round3/lab/server.mjs`, port 8801 |

Could not run, as reported by Build: full Chrome, Firefox, WebKit, F4 apps, system tesseract and `pdftotext`. OCR used tesseract.js 5.1.1.

## 2. Summary

- Hit testing is `DOM.getNodeForLocation`. It takes whole numbers and CSS pixels, in document space. Asking it with and without `ignorePointerEventsNone` finds click-through glass and an inert button, but not a modal's backdrop.
- A small rule set can predict which node a hit returns from the snapshot's boxes and paint order. Build says it agrees on 90.29% of a 1,575-cell grid, and 1,573 of 1,575 after three more rules. I could not reproduce those numbers. My own version of the same rule agrees on 66% of the cells, and 97% with the extra rules. See R2.
- Under a modal, the modal's backdrop has no box in the snapshot, so a box-based predictor cannot get any of those hits right. My re-run agrees (R3).
- Assigning nodes across the F1 to F3 edits: exact text plus neighbour text is perfect on the button fixture. Greedy equals Hungarian on text scores. They differ on position scores and on a planted bait. These rows are Build's only (UNVERIFIED).
- After a scroll, the snapshot box of a fixed element moves by the scroll amount, and CDP stays in document space. A point above the visible document rect fails with `No node found`. HELD (R5).
- OCR word boxes join page text only after `scrollY` is subtracted. Build only.
- My re-runs: R1 glass and inert pair HELD. R2 the 150 residual cells DIDN'T HOLD (numbers). R3 modal backdrop HELD in structure. R4 integer and device-pixel rules HELD. R5 fixed box after scroll HELD. Bonus R6 popover-open dual mode HELD (369 of 374).
- Matching rows (G18–G21, L2-3) were not re-run: the scoring functions were not supplied.
- Heavy's final dropped 15 characters of punctuation from Build's loop 2 file. I used Build's file.

## 3. Results table

Tags in this file:

- **RAN**: the code is in this file with its output.
- **UNVERIFIED**: Build pasted output, but not the code. I cannot check how it was produced.
- **HELD / DIDN'T HOLD**: my own re-run on my box, with the code in section 7.

The only code Build supplied is a five-line tie-break function (section 4). So no row is tagged RAN. No row is tagged SOURCE or IDEA. There are no outside citations.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers | Build's verdict |
|---|---|---|---|---|---|---|
| G0 | After joining the templates with `+`, F1 has 31 `data-truth` nodes, 8 virtual rows, popover open, no page errors. F3 has 32, Save renamed, rows Gamma/Alpha/Beta, banner, dialog open, value Ada Lovelace, checkbox on, Large, popover still open. Closed shadow is null from the page. | UNVERIFIED (output only; no runnable code) | copy | The fixture’s own load (before any reset): ResizeObserver 2, mutations 8. No new globals. | one load | Holds |
| G1 | `DOMSnapshot.captureSnapshot` and `DOM.getNodeForLocation` add nothing the observer records. | UNVERIFIED (output only; no runnable code) | out | nothing: all counters 0, `__newGlobals()` [] | one hit 0.8 (0.7–1.0); 200 hits 143.8 (138.6–146.8), 0.719 ms/hit | Holds |
| G2 | `getNodeForLocation` rejects non-integers. | UNVERIFIED (output only) · HELD (R4) | out | nothing measured on this call | error `Invalid parameters` for `{x:10.9,y:20.2}` | Holds |
| G3 | At `deviceScaleFactor: 2`, the CSS-pixel centre of `#under` is the button. Twice those CSS pixels returns `No node found at given location`. | UNVERIFIED (output only) · HELD (R4) | out | a second page load | CSS centre (690, 92) → `BUTTON#under` | Holds. Not device pixels. |
| G4 | After `scrollBy`/`scrollTo`, CDP hit-testing still returns `#save` at the old document point. `elementFromPoint` at that viewport point returns `BODY`, and at the point minus 250 returns `#save`. | UNVERIFIED (output only) · CDP in document space HELD for the fixed box (R5) | out for CDP; page for `elementFromPoint` | `elementFromPoint` and `scrollTo` run in the page. No mutation. Scroll count stays 0 if read in the next turn (see G13). | save box y=558; CDP (23,569) stays `#save` after scrollY=250 | Holds. CDP is in document space, same as snapshot bounds. |
| G5 | With the popover open, default hit and `ignorePointerEventsNone` differ on 369/374 cells (step 40). The ignore hit is `::backdrop`. The popover’s own point (560, 220) does not differ. | UNVERIFIED (output only) · HELD (R6, bonus) | out | nothing in the earlier CDP batch | 369/374 | The “full screen click-through” in the first grid was this backdrop, not the glass. |
| G6 | Popover closed: the pair separates `#glass` from `#under` along y=92 from x=600 through x=779, and separates the inert button (default `BODY`, ignore `#inertbtn`). Step-20 grid: 18 glass cells, 4 inert cells, 41 other `BODY<<DIV`. | UNVERIFIED (output only) · the glass and inert pair HELD (R1). Grid counts not re-run | out | `hidePopover()` is a page call | glass line in s1b | Holds. Inert is skipped even though computed `pointer-events` is `auto`. |
| G7 | Modal open: the two modes never differ (0/374). 365/374 are `::backdrop` in both. Centre is `DIALOG#dlg`. Snapshot contains no backdrop node. AX nodes 147 → 30. Corner hit is backdrop and `inSnapshot: false`. | UNVERIFIED (output only) · backdrop not in snapshot HELD in structure; counts differ (R3) | out | `showModal` itself: mutation 1, focus 1, blur 1. The AX read was in that same window, so that notice is the dialog, not the read. | step-20 backdrop cells 1540/1575 | Holds |
| G8 | Predictor, popover closed, step 20: skip `#text`/`#document`, skip `pointer-events:none`, highest `paintOrders`, smallest area on a tie. Agrees with the default hit on 1422/1575. | UNVERIFIED (output only) · DIDN'T HOLD (R2): 66% here, not 90% | out | `hidePopover` first | rate 0.9029. Grid of both modes, 5 runs: median 1739.2, min 1473.9, max 2610.4 | Holds as a partial model. The “153 cells” are the median count, not one stable set. See L2-1. |
| G9 | Same grid, raw max paint with no tie-break (popover still open, so hits are the pass-through targets): 254/1575 = 0.1613. Min paint: 0/1575. Smallest box with no paint test: 686/1575 = 0.4356. | UNVERIFIED (output only; no runnable code) | out | nothing | one grid, 1883.4 ms, 1575 cells × 2 hits | The tie-break is the whole model. |
| G10 | Nearest centre among boxes under half the viewport, `pointer-events` not `none`: wrong on 1302/1575 = 0.8267. | UNVERIFIED (output only; no runnable code) | out | nothing | one pass over the G9 grid | Not a usable predictor. |
| G11 | Centre-only quadtree on the modal: 1 call, centre agrees (the dialog), backdrop not sampled. Four corners: 4 calls, all backdrop, no split. Centre plus corners, stop when both kinds are seen: 5 calls, both found. | UNVERIFIED (output only; no runnable code) | out | modal already open | 1, 4, and 5 calls | A large overlay is cheap. Splitting on “centre disagrees” explodes or, here, never starts. |
| G12 | `#save` `backendNodeId` 268 before reload, 403 after, still 403 after prepare, after `showModal`, and after `close`. | UNVERIFIED (output only; no runnable code) | out | reload and `showModal` (see G7) | one each | Does not survive a reload. Does survive the dialog. |
| G13 | `scrollBy(0,40)` sets `scrollY` immediately. Observer `scroll` is 0 in that turn and 1 after a 50 ms timer. A listener added in the same turn also saw 0 before returning. | UNVERIFIED (output only; no runnable code) | page | the scroll | seenLate `{seen:1, y:40}` | The event is real and asynchronous. |
| G14 | Lattice on F1 truth nodes. Rules with no violations: on screen ⇒ layout; layout ⇒ CDP node; hit-self ⇒ on screen; `pointer-events:none` ⇒ hit is not self. Violations: hit-self ⇒ in AX (`ah`, `clear`); in AX ⇒ on screen (`cv`, `bottom`); in AX and on screen ⇒ hit-self (`glass`, `det`, `scrollbox`, `vlist`). | UNVERIFIED (output only; no runnable code) | out | snapshot + AX + hits: observer 0 before the modal | snapshot median 2.7 (2.4–3.9); AX median 3.9 (3.7–12.6) | The five levels are not one chain. |
| G15 | Extra page, not F1: `visibility:hidden` has a layout box and the hit is `BODY`. `opacity:0` has a layout box and the hit is itself. | UNVERIFIED (output only; no runnable code) | copy | `setContent` of our page | hit names only. Style strings from that capture are mis-indexed (see failures) and are not used. | Hidden is not hit. Opacity 0 still is. |
| G16 | Content-visibility text node is in the layout list with bounds `[0,0,0,0]`. The section has a real box at y=1779 (off screen) and is in the AX tree. | UNVERIFIED (output only; no runnable code) | out | nothing | s1c `cvKids`, s2 row `cv` | A zero box is not “rendered” in any useful sense. The string is still in the snapshot string table. |
| G17 | Live field is Ada Lovelace / checked / Large. Snapshot stores that as rare data, not a parallel array: input values `Ada Lovelace` and `on` (indexes 19 and 22), one `inputChecked` index, one `optionSelected` index. | UNVERIFIED (output only; no runnable code) | out | prepare() is the test’s own typing | s3b `decodedValues` | A decoder that treats `inputValue[i]` as a string index drops the value. The s3 matcher did that. |
| G18 | Core page (32 F1 nodes including the shadow button, 33 on F3). First exact text: 28/32, the three Edit buttons crossed, Save unmatched. Neighbour-key exact: 24/32 matched, all of those correct. Balanced, Similo-style, and graph scores, greedy and Hungarian: 32/32, and greedy’s pairs equal Hungarian’s. Position greedy 18/32, Hungarian 21/32 (8 pairs differ). | UNVERIFIED (output only; no runnable code) | out | prepare on F1; F3 sets itself | core Hungarian balanced, 5 runs, score+solve: median 8.1 (5.6–31.2). Similo greedy 5 runs: median 22.3 (17.9–24.5) | Text-plus-neighbour assigns this page. Position does not. Loop 2 re-measured the position gap. See L2-3. |
| G19 | Buttons only, `?targets=N`. First exact: 0.80 at N=50, 200, 1000 (the renamed fifth). Neighbour-key exact: 1.00, 0.1 / 0.2 / 0.9 ms. Balanced greedy and Hungarian: 1.00. Similo greedy: 1.00. Position: 6/50, 6/200, 6/1000. | UNVERIFIED (output only; no runnable code) | out | page loads | N=1000 balanced score+Hungarian, 5 runs: median 1414.7 (1388.4–1439.1). Solve only, 5 runs: median 7.2 (7.1–13.2). Similo greedy once: 12224.8 ms | On this fixture Hungarian does not beat greedy. The cost is the score, not the solve. |
| G20 | A 2×2 score trap that is not a page: greedy assigns `[0, -1]`, Hungarian `[1, 0]`. Toy matrix cost 5, assignment `[1,0,2]`, matches the known optimum. | UNVERIFIED (output only; no runnable code) | n/a | none | one each | The two methods can differ. They did not on G18–G19’s text scores. Loop 2 found a page-scale position case and a baited balanced case. |
| G21 | Median y-shift of exact text matches, core page, is 50 px (the banner). Position greedy rises from 18/32 to 23/32 after subtracting it, and still swaps the reordered rows. Token alignment of Alpha/Beta/Gamma pairs Alpha and Beta and drops Gamma. | UNVERIFIED (output only; no runnable code) | out | none beyond G18 | medianDy 50 | A global translation is not the reorder. A move is not a sequence alignment. |
| G22 | Viewport OCR, 5 runs, median 324.4 (320.9–480.5). 45 words, 40 DOM text boxes. IoU≥0.1: 34 pairs, 31 whose DOM text contains the word. IoU≥0.5: 6, all contained. IoU≥0.7: 1. `CANVAS`,`TOTAL`,`42` confidence about 96, best IoU 0. `Ghost`/`Clear` not returned. CDP screenshot: observer all 0. | UNVERIFIED (output only; no runnable code) | out | nothing | see s4 | Do not join on text alone: canvas ink attaches to `Name` or `Order 1002`. Do not use 0.5 as a word-vs-line threshold. |
| G23 | Scrolled until `scrollY` 4229. OCR-to-page-coordinate boxes: 0 pairs at IoU≥0.1. Same boxes minus `scrollY`: 6 pairs, all text-contained. | UNVERIFIED (output only; no runnable code) | out for the shot; page for the scroll | scroll event, asynchronously | one shot | The two coordinate spaces are not interchangeable. Loop 2: the same subtraction is required for `position:fixed`. |
| G24 | Extra page. Plain words vs the line box, IoU 0.268 and 0.293. `scale(1.8)` read as `SCALED` and `LABEL`, IoU 0.339 and 0.254. `rotate(25deg)` read as `Ror,`, `"0`, `ge`, IoU 0.141, 0.058, 0.117. Snapshot bounds match `getBoundingClientRect` (the axis-aligned transform box). | UNVERIFIED (output only; no runnable code) | copy | our `setContent` | one OCR | Rotation breaks both the reading and the IoU. Scale mostly breaks the IoU, not the reading. |
| L2-1 | Loop 2. Same tie-break as G8, popover closed, step 20. Median agree is still 1422/1575. The residual is 150 stable cells plus 2–4 animation cells. The 150 are inert (45), equal-paint equal-area (45), overflow clip (60). Unexplained 0. No residual cell has a stacking-context ancestor or is a backdrop. | UNVERIFIED (output only) · DIDN'T HOLD (R2) | out | `hidePopover` before the reset. The five grids after the reset: observer all 0, no new globals. | five grids, ms 2105.3, 796.7, 844.4, 769.0, 770.4. Median of the five **796.7**. The 2105.3 sample also asked `ignorePointerEventsNone`. The other four, default hit only: 796.7, 844.4, 769.0, 770.4. | Holds. G8’s rate holds. “153 particular cells” does not: that was one draw. |
| L2-1b | Loop 2 extra. Same hits, three local rule changes, no new CDP. `<=` on equal area: 1468/1575. Skip the inert subtree: 1468/1575. Reject a box whose overflow ancestor does not contain the point: 1483/1575. All three: **1573/1575**. `newlyWrong` 0 on each. Animation paused and snapshot retaken: residual **exactly 150**, unexplained []. | UNVERIFIED (output only) · DIDN'T HOLD (R2): 1,531, not 1,573 | out | `animation: none` is a page style write, done after the five grids | replay is local. Still-grid one pass | The stable residual is those three rules. |
| L2-2 | Loop 2. Same predictor, modal open. Agree 35/1575. Backdrop hits 1540. Backdrop nodes in the snapshot: 0. Backdrop cells whose prediction equals the hit: **0**. Disagreement set equals the backdrop set. The 35 non-backdrop cells all agree (`DIALOG#dlg` or the OK `BUTTON`). | UNVERIFIED (output only) · HELD in structure; counts differ, plus a 6-cell edge case (R3) | out | `showModal` (mutation, focus, blur, as in G7) | one grid, 792.3 ms, not a median of 5 | The planning stuck bar holds. The “some backdrop cells still predicted” failure did not happen. |
| L2-3 | Loop 2. F1 (prepared) vs F3, matcher features checked free of `data-truth`. Balanced, Similo, graph: 0 pairs differ, both solvers 32/32. Position: **8 pairs differ**, greedy 18/32 (0.5625), Hungarian 21/32 (0.6563). Forced bait on the real balanced matrix, `nodisp`→`dlg-ok` at 1.01: 2 pairs differ, greedy 30/32, Hungarian 32/32. | UNVERIFIED (output only; no runnable code) | out | prepare on F1; F3’s own script | position Hungarian solve, 5 runs: median 0.6 (0.5–1.8). Greedy position median 0.3. Forced Hungarian median 0.2, greedy 0.4 | Text scores still do not diverge. Position scores do. The extra 7 ms at n=1000 is not what this page needs; 0.6 ms is enough when the score is position. |
| L2-4 | Loop 2. After `scrollTo(0, 400)`, CDP and the snapshot stay in document space for `position:fixed` and for static. A viewport-number point is outside the visible document rect and CDP errors `No node found`. `elementFromPoint` hits the node at the viewport centre and misses it at the document centre. OCR joins `FIXEDTOKEN` and `STATICTOKEN` only after subtracting `scrollY`. | UNVERIFIED (output only) · HELD (R5) | out for CDP and the shot; page for `scrollTo` and `elementFromPoint`; copy for the tiny fixed/static page | scroll listener in the same turn still sees 0 (F1 probe). The tiny page is `setContent`. | one scroll each. F1 `#save` document point stays `BUTTON#save`. `#pop` document point (550, 616) is `DIV#pop`. | Planning stuck bar holds. CDP did not switch to viewport space. The new fact is the error, not a second coordinate system. |
| L2-5 | Loop 2. Residual mask (run 1, 152 cells) against glass, the inert button, the inert box; popover-open residual against the ignore-mode backdrop; modal residual against the backdrop. | UNVERIFIED (output only; no runnable code) | out | popover show and `showModal` are page calls | IoU glass **0** (recall 0, region 18). Inert button IoU **0.0263** (recall 1, region 4). Inert box IoU **0.2961** (recall 1, region 45). Popover backdrop IoU **0.0965** (recall 0.0965, region 1555). Modal backdrop IoU **1**. | Fails the “>80 % of each special layer” bar. Succeeds only for the modal backdrop, which is almost the whole viewport. |
| L2-6 | Loop 2. One viewport PNG, popover closed, animation already off. Non-white pixel fraction inside each truth box, and best OCR IoU of a word against that box. | UNVERIFIED (output only; no runnable code) | out for the shot, AX, and OCR; the pixel walk ran in the page after the observer was read | screenshot after a reset: observer all 0. The pixel walk was not under that read. | ink, 5 runs: median 10.4 (9.7–22.2). OCR once: 473.1 ms, 44 words. `#ghost` ink 0. `#canvas` ink 0.115, OCR IoU 0.125 word `CANVAS`. `#hdr` OCR IoU 0.029. | Ghost is separated from other in-AX nodes by ink. Canvas is not cleanly separated from ordinary text. Joint claim fails. |

## 4. Experiments

This is Build's text, copied from the loop 2 file (`r3-2-build2.md`). I have not edited the numbers. The scripts it names (`s5-loop2.mjs` and the loop 1 scripts) were not supplied. The outputs cannot be re-run from this file.


Loop 1, kept. Scripts live in `/workspace/research-geometer/`. Server: `node server.mjs 8801` after the `+` join. Observer installed with `context.addInitScript(OBSERVER)` before `goto`. `prepare()` types, ticks, and chooses on F1 only.

### G0 — fixture check

Command: `node check-fixtures.mjs`

Exact stdout excerpt:

```json
{
  "browser": "156.0.8078.4",
  "errors": [],
  "f1": { "truthCount": 31, "rows": 8, "rowText": ["Order 1000","Order 1001","Order 1002","Order 1003","Order 1004","Order 1005","Order 1006","Order 1007"], "popoverOpen": true, "dialogOpen": false, "shadowFromPage": null, "title": "Lab f1" },
  "f3": { "truthCount": 32, "save": "Save changes", "order": ["row-c","row-a","row-b"], "banner": true, "dialogOpen": true, "name": "Ada Lovelace", "agree": true, "size": "Large", "popoverOpen": true }
}
```

Catch: observer not reset; counters are the fixture’s own load.

### G1–G12 — point-to-node function

Scripts: `s1b-followup.mjs`, `s1c-predict.mjs`, `s1-hit.mjs`.

Exact predictor result (`s1c-predict.mjs`):

```json
{
  "predict": { "step": 20, "agree": 1422, "n": 1575, "rate": 0.9029, "glassDiff": 18, "inertDiff": 4, "otherDiff": 41, "otherPairs": [["BODY<<DIV", 41]] },
  "timingTwoModesAndPredict": { "median": 1739.2, "min": 1473.9, "max": 2610.4, "n": 5, "samples": [1473.9, 1486.9, 1739.2, 1810.1, 2610.4] },
  "msPerCell": 1.104
}
```

Quad centre+corners: `{"calls":5,"foundHole":true,"foundBackdrop":true}`.
backendNodeId: `{"idBeforeReload":268,"idAfterReload":403,"survivedReload":false,"survivedModal":true}`.
Float call error: `Invalid parameters`.

### G14–G17 — lattice

Command: `node s2-lattice.mjs`.

Violations exact: `hitCenterIsSelf => inAX and not ignored` = `["ah","clear"]`; `inAX and not ignored => onScreen` = `["cv","bottom"]`; `inAX and not ignored => hitCenterIsSelf` = `["glass","det","scrollbox","vlist"]`.
cvKids: `#text` bounds `[0,0,0,0]`.
G17: input values decoded as node 19 = `Ada Lovelace`, node 22 = `on`.

### G18–G21 — assignment

Command: `node s3-identity.mjs`, `node s3b-bench.mjs`.

Core: firstExact 28/32; neighbour exact 24/32; balanced/Similo/graph greedy and Hungarian all 32/32, pairs differ 0.
N=1000 solve-only: median 7.2 (7.1–13.2). Score+solve median 1414.7 (1388.4–1439.1). acc 1000/1000.
G20 trap: `{"greedy":[0,-1],"hungarian":[1,0]}`.
medianDy 50.

### G22–G24 — OCR join

Command: `node s4-join.mjs`.

OCR timing: median 324.4 (320.9–480.5). canvasWord `["CANVAS","TOTAL","42"]` each best IoU 0.
Scroll: page coords 0 pairs; minus scrollY 6 pairs.
Rotation not readable as words.

### Loop 2

Command, from `/workspace/research-geometer`, server already on `127.0.0.1:8801`:

```
node s5-loop2.mjs
```

Exit 0. The script is `research-geometer/s5-loop2.mjs`. The predictor’s baseline branch is the G8 rule: skip `#text` and `#document`, skip `pointer-events: none`, highest `paintOrders`, smaller area only on a strict `<` so an equal area keeps the earlier layout node. Matchers call `featuresOnly`, which throws if the feature blob contains `data-truth`. Truth is used only after assignment, and when naming fixture regions.

Tie-break that was run (baseline; `laterTie` false):

```javascript
const area = it.w * it.h;
const better = !best || it.paint > best.paint
  || (it.paint === best.paint && (opt.laterTie ? area <= best.area : area < best.area));
if (better) best = { ...it, area };
```

### L2-1 — residual cells

Five scans, one snapshot, popover closed. Exact `runs`:

```json
[
  {"agree": 1423, "n": 1575, "ms": 2105.3, "residual": 152, "mechanisms": {"animation-drift": 2, "inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}},
  {"agree": 1421, "n": 1575, "ms": 796.7, "residual": 154, "mechanisms": {"animation-drift": 4, "inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}},
  {"agree": 1422, "n": 1575, "ms": 844.4, "residual": 153, "mechanisms": {"animation-drift": 3, "inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}},
  {"agree": 1423, "n": 1575, "ms": 769, "residual": 152, "mechanisms": {"animation-drift": 2, "inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}},
  {"agree": 1422, "n": 1575, "ms": 770.4, "residual": 153, "mechanisms": {"animation-drift": 3, "inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}}
]
```

Sorted milliseconds: 769, 770.4, 796.7, 844.4, 2105.3. Median of the five is 796.7. Median agree 1422. `unexplained` on the classified run: 0. `stackingTrue`: 0. `backdropTrue`: 0. Observer after the five grids: every counter 0, `globals` []. The 2105.3 sample is the one that also called `ignorePointerEventsNone`. The four default-only times are 796.7, 844.4, 769, 770.4.

Pairs on the classified run (152 cells):

| count | predicted → hit | mechanism |
|---|---|---|
| 60 | `DIV` → `DIV.row` | overflow-clip |
| 45 | `DETAILS#det` → `SUMMARY` | equal-paint-equal-area-keeps-earlier |
| 41 | `DIV` → `BODY` | inert-not-hittable |
| 4 | `BUTTON#inertbtn` → `BODY` | inert-not-hittable |
| 1 | `DIV#anim` → `BODY` | animation-drift |
| 1 | `BODY` → `DIV#anim` | animation-drift |

Top three boxes are constant inside each pair. Exact records:

Overflow, all 60 cells (paint 6 on a `#scrollbox` child, area 3200, `pointer-events: auto`; next is `DIV.row` paint 1). `#scrollbox` box was `[0, 277, 202, 62]`, `overflow-y: auto`, so y≥350 is outside the scrollport. x is 10..190 step 20. y is 350, 370, 390, 410, 430, 450.

```json
{"k":"DIV","paint":6,"pe":"auto","area":3200}
{"k":"DIV.row","paint":1,"pe":"auto","area":14400}
{"k":"DIV#vlist","paint":1,"pe":"auto","area":115200}
```

Equal area, all 45 cells, y=270, x=10..890 step 20. Both boxes are `[0, 261, 900, 16]`, both paint 1, both area 14400. The earlier node stays.

```json
{"k":"DETAILS#det","paint":1,"pe":"auto","area":14400}
{"k":"SUMMARY","paint":1,"pe":"auto","area":14400}
{"k":"BODY","paint":1,"pe":"auto","area":4423500}
```

Inert wrapper, 41 cells, y=250, every x in 10..890 except 10, 30, 50, 70. Snapshot attribute keys on the inert element were `["inert", "data-truth"]`. Computed `pointer-events` on the predicted box is `auto`. `querySelectorAll('[inert], [inert] *')` returned 2 backends.

```json
{"k":"DIV","paint":1,"pe":"auto","area":18900}
{"k":"BODY","paint":1,"pe":"auto","area":4423500}
{"k":"HTML","paint":1,"pe":"auto","area":4436100}
```

Inert button, 4 cells, (10,250), (30,250), (50,250), (70,250). Button rect was x=0, y=240, w=81.95, h=21, so x=90 is outside it.

```json
{"k":"BUTTON#inertbtn","paint":1,"pe":"auto","area":1721}
{"k":"DIV","paint":1,"pe":"auto","area":18900}
{"k":"BODY","paint":1,"pe":"auto","area":4423500}
```

Animation, this run only, (90,50) and (130,50). Neither hit is inside a stacking-context ancestor (the transform is on `#anim` itself, and the other hit is `BODY`). The two shapes:

```json
{"x":90,"y":50,"pred":"DIV#anim","hit":"BODY","top3":[{"k":"DIV#anim","paint":7,"pe":"auto","area":900},{"k":"BODY","paint":1,"pe":"auto","area":4423500},{"k":"HTML","paint":1,"pe":"auto","area":4436100}]}
{"x":130,"y":50,"pred":"BODY","hit":"DIV#anim","top3":[{"k":"BODY","paint":1,"pe":"auto","area":4423500},{"k":"HTML","paint":1,"pe":"auto","area":4436100}]}
```

Every one of the 152 cells has `stacking: false` and `backdrop: false`.

Replay on that same hit list (`variants`):

```json
{
  "baseline": {"agree": 1423, "n": 1575, "rate": 0.9035, "newlyWrong": 0},
  "laterTie": {"agree": 1468, "n": 1575, "rate": 0.9321, "newlyWrong": 0},
  "skipInert": {"agree": 1468, "n": 1575, "rate": 0.9321, "newlyWrong": 0},
  "clipOverflow": {"agree": 1483, "n": 1575, "rate": 0.9416, "newlyWrong": 0},
  "allThree": {"agree": 1573, "n": 1575, "rate": 0.9987, "newlyWrong": 0}
}
```

Animation paused, new snapshot, one grid (`still`):

```json
{"agree": 1425, "n": 1575, "residual": 150, "mechanisms": {"inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}, "unexplained": []}
```

The planning bar “every residual cell explained by a named mechanism” holds once the animation is included as its own mechanism. It does not hold if the mechanism has to be a stacking context or a backdrop. Those two were the wrong guess.

### L2-2 — predictor under the modal

One grid. Exact modal object, with the 35 non-backdrop cells listed instead of the 1540 backdrop coordinates. Backdrop cells are the other step-20 points. `disagreeEqualsBackdrop` is the check that those two sets are equal.

```json
{
  "agree": 35,
  "n": 1575,
  "rate": 0.0222,
  "ms": 792.3,
  "backdropHits": 1540,
  "backdropInSnapshot": 0,
  "backdropPredictedCorrect": 0,
  "disagreeEqualsBackdrop": true,
  "residual": 1540
}
```

Non-backdrop cells, all `agree: true`. x is 390, 410, 430, 450, 470, 490, 510. y is 310, 330, 350, 370, 390. Hit and prediction are `DIALOG#dlg`, except (410, 370) and (430, 370), which are both `BUTTON` (the OK button).

Popover still open, animation already paused, before the modal (`pop`):

```json
{"agree": 1425, "n": 1575, "residual": 150, "mechanisms": {"inert-not-hittable": 45, "equal-paint-equal-area-keeps-earlier": 45, "overflow-clip": 60}, "backdropIgnoreCells": 1555}
```

The default hit still passes through the popover backdrop, so the predictor agrees there. The 150 residuals are the same three mechanisms. `ignorePointerEventsNone` returns `::backdrop` on 1555 cells.

### L2-3 — greedy vs Hungarian

`matcherBlobHasDataTruth` is false. Counts: F1 32, F3 33.

Natural scores, exact:

```json
{
  "balanced": {"differ": 0, "greedyAcc": 1, "hungarianAcc": 1},
  "similo": {"differ": 0, "greedyAcc": 1, "hungarianAcc": 1},
  "graph": {"differ": 0, "greedyAcc": 1, "hungarianAcc": 1},
  "position": {"differ": 8, "greedyAcc": {"correct": 18, "matched": 29, "n": 32, "acc": 0.5625}, "hungarianAcc": {"correct": 21, "matched": 32, "n": 32, "acc": 0.6563}}
}
```

The 8 position pairs that differ (truth on F1, then who it was given):

| F1 truth | greedy | Hungarian |
|---|---|---|
| shadow-btn | inertbtn | shadow-btn |
| nodisp | unmatched | nodisp |
| inertbtn | shadow-btn | inertbtn |
| edit-a | save | edit-b |
| edit-b | edit-b | edit-a |
| save | edit-a | save |
| dlg | unmatched | vlist |
| dlg-ok | unmatched | dlg |

Hungarian is not better on every disputed row. It wins `shadow-btn`, `nodisp`, `inertbtn`, and `save`. It loses `edit-b` (greedy had that one right). `edit-a`, `dlg`, and `dlg-ok` are wrong either way. Net +3 correct, which is the 18→21 gap. This is the page-scale crossing the 2×2 toy was standing in for. It is position, not text.

Forced cross on the **balanced** matrix, derived from those page features. The two highest true pairs used as the bait anchors were `nodisp` and `dlg-ok` (both already score 1). Cross score written: `nodisp` → `dlg-ok` column set to **1.01**. `s21` (the other cross) left at 0. `trueSumBeatsCross` true.

```json
{
  "pair": ["nodisp", "dlg-ok"],
  "s11": 1, "s22": 1, "s21": 0, "bait": 1.01,
  "differ": 2,
  "diffs": [
    {"a": "nodisp", "greedy": "dlg-ok", "hungarian": "nodisp"},
    {"a": "dlg-ok", "greedy": null, "hungarian": "dlg-ok"}
  ],
  "greedyAcc": {"correct": 30, "n": 32, "acc": 0.9375},
  "hungarianAcc": {"correct": 32, "n": 32, "acc": 1}
}
```

Solve times, 5 runs, this matrix (n=33 after padding):

```json
{
  "greedyForced": {"median": 0.4, "min": 0.4, "max": 0.4, "samples": [0.4, 0.4, 0.4, 0.4, 0.4]},
  "hungarianForced": {"median": 0.2, "min": 0.2, "max": 0.3, "samples": [0.2, 0.2, 0.2, 0.2, 0.3]},
  "greedyPosition": {"median": 0.3, "min": 0.2, "max": 0.3, "samples": [0.2, 0.2, 0.3, 0.3, 0.3]},
  "hungarianPosition": {"median": 0.6, "min": 0.5, "max": 1.8, "samples": [0.5, 0.5, 0.6, 0.6, 1.8]}
}
```

The planning failure “still identical” is true for balanced, Similo, and graph. It is false for position, and false for the baited balanced matrix. The stuck bar (one real differing pair and an accuracy gap) is met.

### L2-4 — scroll, fixed, OCR

Tiny page (`setContent`): `#fix` `position:fixed` at (40, 80), `#stat` `position:absolute` at (40, 520). Then `scrollTo(0, 400)`. Actual `scrollY` 400.

Snapshot boxes, exact:

```json
{"before": {"fix": [40, 80, 200, 44], "stat": [40, 520, 220, 44], "snapshotScrollY": 0},
 "after":  {"fix": [40, 480, 200, 44], "stat": [40, 520, 220, 44], "snapshotScrollY": 400}}
```

`getBoundingClientRect` after the scroll: `#fix` viewport y=80, document y=480. `#stat` viewport y=120, document y=520. The fixed snapshot box moved with the document. The static one did not.

Hits after the scroll. The same numbers were given to CDP and to `elementFromPoint`. CDP errors are quoted, not paraphrased.

```json
{
  "fixedOldDocumentPoint": {"x": 140, "y": 102, "cdp": null, "cdpError": "Error: cdpSession.send: Protocol error (DOM.getNodeForLocation): No node found at given location", "elementFromPoint": "BUTTON#fix"},
  "fixedViewportCenter": {"x": 140, "y": 102, "cdp": null, "cdpError": "Error: cdpSession.send: Protocol error (DOM.getNodeForLocation): No node found at given location", "elementFromPoint": "BUTTON#fix"},
  "fixedDocumentCenter": {"x": 140, "y": 502, "cdp": "BUTTON#fix", "elementFromPoint": "BODY"},
  "staticDocumentCenter": {"x": 150, "y": 542, "cdp": "BUTTON#stat", "elementFromPoint": "BODY"},
  "staticViewportCenter": {"x": 150, "y": 142, "cdp": null, "cdpError": "Error: cdpSession.send: Protocol error (DOM.getNodeForLocation): No node found at given location", "elementFromPoint": "BUTTON#stat"}
}
```

The old document point and the viewport centre are the same numbers because the page started at `scrollY` 0. They are above the visible document window (y from 400 to 1100), so CDP has no node. That is not CDP answering in viewport space: a viewport-space hit at (140, 102) would have been `#fix`.

OCR words on that screenshot: `["FIXEDTOKEN", "STATICTOKEN"]`.

```json
{"joinRaw": [
  {"ocr": "FIXEDTOKEN", "best": {"iou": 0, "id": "fix", "text": ""}},
  {"ocr": "STATICTOKEN", "best": {"iou": 0, "id": "fix", "text": ""}}
],
 "joinMinusScrollY": [
  {"ocr": "FIXEDTOKEN", "best": {"iou": 0.579, "id": "", "text": "FIXEDTOKEN"}},
  {"ocr": "STATICTOKEN", "best": {"iou": 0.593, "id": "", "text": "STATICTOKEN"}}
]}
```

The joined box is the text node (no id), and the text is the token. Raw page coordinates match neither the fixed nor the static word.

F1, popover left open, `#pop` is `position:fixed`, `#save` is `static`. Same scroll. Snapshot after: `#pop` `[520, 600, 197.84, 34]`, `#save` `[0, 558, 46.39, 21]`, `snapshotScrollY` 400. Before, `#pop` y was 200 and `#save` y was 558. Viewport rect of `#pop` stayed y=200. Hits:

```json
{
  "popOldDocument": {"x": 550, "y": 216, "cdp": null, "error": "cdpSession.send: Protocol error (DOM.getNodeForLocation): No node found at given location"},
  "popViewport": {"x": 550, "y": 216, "cdp": null, "error": "cdpSession.send: Protocol error (DOM.getNodeForLocation): No node found at given location"},
  "popDocument": {"x": 550, "y": 616, "cdp": "DIV#pop", "elementFromPoint": "BODY"},
  "saveOldDocument": {"x": 20, "y": 568, "cdp": "BUTTON#save", "elementFromPoint": "BODY"},
  "saveViewport": {"x": 20, "y": 168, "cdp": null, "error": "cdpSession.send: Protocol error (DOM.getNodeForLocation): No node found at given location"},
  "saveDocument": {"x": 20, "y": 568, "cdp": "BUTTON#save", "elementFromPoint": "BODY"}
}
```

`scrollEventsSeenInTurn` was 0. Same async scroll as G13. G4 is not contradicted: `#save` at its document point is still `#save`.

### L2-5 — disagreement mask

Regions from `getBoundingClientRect`: glass `{x:600,y:72,w:180,h:40}`, inert button `{x:0,y:240,w:81.95,h:21}`, inert box `{x:0,y:240,w:900,h:21}`. Mask is the run-1 residual (152 cells). Popover backdrop region is the 1555 ignore-mode backdrop cells. Modal region is the 1540 backdrop hits.

```json
{
  "closedVsGlass": {"inter": 0, "mask": 152, "region": 18, "iou": 0, "recall": 0, "precision": 0},
  "closedVsInertBtn": {"inter": 4, "mask": 152, "region": 4, "iou": 0.0263, "recall": 1, "precision": 0.0263},
  "closedVsInertBox": {"inter": 45, "mask": 152, "region": 45, "iou": 0.2961, "recall": 1, "precision": 0.2961},
  "popResidualVsBackdrop": {"inter": 150, "mask": 150, "region": 1555, "iou": 0.0965, "recall": 0.0965, "precision": 1},
  "modalResidualVsBackdrop": {"inter": 1540, "mask": 1540, "region": 1540, "iou": 1, "recall": 1, "precision": 1}
}
```

Glass cells are agreements, because the predictor already skips `pointer-events: none` and the default hit does too. The residual mask is the wrong tool for glass. Dual-mode (G5, G6) is still the one that sees it. The popover numbers have precision 1 only because the backdrop is almost the whole screen, so every residual happens to sit inside it. Recall is 9.65 %. The modal IoU of 1 means “every cell whose hit has no box”, which is the backdrop by definition, not a discovered glass layer.

### L2-6 — ink and OCR bits

Screenshot after `close()` and `hidePopover()`, observer reset first. `seenShot` is all zeros, `globals` []. Pixel timing is the page walking that PNG (median 10.4 ms, samples 9.7, 10.4, 10.4, 13.1, 22.2). OCR 473.1 ms, 44 words. A pixel counts as ink when any channel is below 250. OCR overlap means best word IoU ≥ 0.1 against the truth element’s layout box. Layout `text` on these element records was empty, so this pass did not test “the OCR word is contained in the node’s DOM string”.

Focus rows, exact:

```json
[
  {"truth": "hdr", "onScreen": true, "inAX": true, "axIgnored": false, "inkFrac": 0.9981, "hasInk": true, "ocrIou": 0.029, "ocrWord": "Composite", "ocrOverlap": false},
  {"truth": "under", "onScreen": true, "inAX": true, "axIgnored": false, "inkFrac": 1, "hasInk": true, "ocrIou": 0, "ocrOverlap": false},
  {"truth": "glass", "onScreen": true, "inAX": true, "axIgnored": false, "pe": "none", "inkFrac": 1, "hasInk": true, "ocrIou": 0, "ocrOverlap": false},
  {"truth": "name", "onScreen": true, "inAX": true, "axIgnored": false, "inkFrac": 0.2022, "hasInk": true, "ocrIou": 0, "ocrOverlap": false},
  {"truth": "canvas", "onScreen": true, "inAX": true, "axIgnored": false, "inkFrac": 0.115, "hasInk": true, "ocrIou": 0.125, "ocrWord": "CANVAS", "ocrOverlap": true},
  {"truth": "ah", "onScreen": true, "inAX": false, "inkFrac": 0.0385, "hasInk": true, "ocrIou": 0.046, "ocrWord": "Decorative", "ocrOverlap": false},
  {"truth": "ghost", "onScreen": true, "inAX": true, "axIgnored": false, "inkFrac": 0, "hasInk": false, "ocrIou": 0, "ocrOverlap": false},
  {"truth": "clear", "onScreen": true, "inAX": false, "inkFrac": 0, "hasInk": false, "ocrIou": 0, "ocrOverlap": false},
  {"truth": "save", "onScreen": true, "inAX": true, "axIgnored": false, "inkFrac": 0.9645, "hasInk": true, "ocrIou": 0, "ocrOverlap": false}
]
```

Signature split for on-screen truth nodes. Old key is `inAX and not ignored, onScreen, domText nonempty` (the third bit was false for all of these, because the element layout text was empty). New groups are `hasInk/ocrOverlap`:

```json
[
  {"old": "true,true,false", "groups": [
    ["true/false", ["hdr","anim","under","glass","name","agree","host","shadow-btn","det","scrollbox","vlist","row-a","edit-a","row-b","edit-b","row-c","edit-c","save"]],
    ["true/true", ["size","canvas"]],
    ["false/false", ["ghost"]]
  ]},
  {"old": "false,true,false", "groups": [
    ["true/false", ["ah","inert","inertbtn"]],
    ["false/false", ["clear"]]
  ]}
]
```

`#ghost` is the only in-AX on-screen node with no ink. That half of the claim holds. `#canvas` shares `hasInk` with ordinary controls and shares `ocrOverlap` with `#size` only. The header’s word IoU is 0.029, under the 0.1 cut, so “OCR word overlaps” is not true of ordinary text on this page when the box is the element. Glass has ink fraction 1 because `rgba(0,0,0,.08)` is not near white. The bit is not a text detector. The planning stuck bar, both separations at once, fails.

## 5. What failed

Build's list:

Loop 1 failures, still true:

- Fixture as pasted: `TypeError: variant is not a function` (tagged template). Fixed with `+`.
- `apt-get install tesseract-ocr` died (`setgroups` / http method).
- `DOM.describeNode` without backendNodeId failed on this Chrome.
- First identity run threw because a later-sibling walk included the inline script (fixed; the cited run passed the assert).
- Raw max-paint predictor 16 % (kept as G9).
- Extra-page style strings mis-indexed (hit names used; styles discarded).
- Same-turn scroll listener saw 0 while `scrollY` already updated.
- Token alignment dropped Gamma.
- F4 and other browsers not available.

Loop 2, wrong expectations:

- The 153 cells were not one list waiting to be printed. The count moves with `#anim`. Treating 153 as the inventory was wrong. The median rate was not wrong.
- They are not stacking contexts and not the popover backdrop.
- The residual mask does not cover glass (IoU 0). It does not cover the popover backdrop in any useful sense (recall 0.096). It covers the inert button completely and still fails IoU, because the mask is much larger than the button.
- Greedy and Hungarian are still identical on balanced, Similo, and graph scores. The hope that the reordered Edit rows would make those scores cross did not happen. Only position, and a deliberate bait, cross.
- “CDP might start using viewport coordinates for `position:fixed`” did not happen. What did happen, and was not in the loop 1 notes: a document point that has scrolled out of the visible window throws `No node found` rather than returning `BODY`.
- Ink plus OCR-overlap does not separate canvas from ordinary text. Element-box IoU ≥ 0.1 missed the header and the buttons.

What failed in my re-runs:

- R2: my predictor agrees with the hit on 1,043 of 1,575 cells, not 1,422. See section 7.
- R4, first run: I called the wrong mode (`ignorePointerEventsNone` on) for the device-scale check and got `DIV#glass`. I fixed the script. The output below is the fixed run.

## 6. Worth keeping

Build's table, unchanged:

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| Dual-mode `getNodeForLocation` | out | ~0.7 ms/call | Still the glass and popover-backdrop test. The paint predictor agrees on all 18 glass cells, so it cannot replace this. | none (CDP) |
| Paint predictor plus three more filters | out | one snapshot, then local | Skip inert, clip to overflow ancestors, `<=` on equal area. Removes the whole stable residual. Does nothing for a modal `::backdrop` (no box). Animation still drifts unless the snapshot and the hit are the same frame. | none |
| Do not treat residual cells as a layer mask | out | the grid above | IoU 0 on glass. Modal IoU 1 is “no snapshot box”, which you can test with one corner hit (G7, G11). | none |
| Hungarian, but only for position-like scores | out | 0.6 ms at n=32; 7.2 ms at n=1000 | Text scores on this fixture do not cross. Position does, and the net gain is 3/32, not every disputed pair. | none |
| Document point = viewport + scrollY, including `position:fixed` | out for CDP; page for scroll | a few hits | Snapshot y of a fixed box grows by `scrollY`. Viewport numbers above the visible document rect error. OCR still needs the subtraction for fixed and for static. | tesseract.js Apache-2.0 if OCR is used |
| Non-white fraction as a white-on-white bit | out for the shot; page for the walk | ink median 10.4 ms plus one screenshot | `#ghost` is 0 and stays in AX. Glass is also “ink” because the tint is not white. Not a text detector. | none |
| Neighbour-text exact, from loop 1 | out | 0.9 ms / 1000 | Unchanged. Perfect only while the sibling string is a stable unique key. | none |

Nothing added here is GPL or AGPL.

Which of these my re-runs touched:

- Dual-mode `getNodeForLocation`: HELD (R1, R6). About 0.5 ms a call here (1,575 hits in 450 to 735 ms).
- Paint predictor plus three more filters: DIDN'T HOLD as numbers (R2). The tie-break rule from the file gives 66%, and three filters give 97%. A reader who builds this from the file will not get Build's 99.9%.
- Do not treat residual cells as a layer mask: not re-run.
- Hungarian only for position-like scores: not re-run.
- Document point equals viewport plus `scrollY`, including fixed boxes: HELD (R5).
- Non-white fraction as a white-on-white bit: not re-run.
- Neighbour-text exact: not re-run.
- Tier note: everything here is tier out (CDP reads), except `elementFromPoint` and `scrollTo`, which run in the page.
- Licences: nothing here is GPL or AGPL. Playwright is Apache-2.0. tesseract.js 5.1.1 is Apache-2.0 (checked on npm).

## 7. Cheapest to re-run: my re-runs

Environment: Chrome 156.0.8078.47 (full Chrome, new headless), Playwright 1.65.2, Node v24.22.1, fixtures server `node /workspace/playblocks-notes/round3/lab/server.mjs 8801`, viewport 900×700. Scripts and raw outputs are on the box in `/workspace/playblocks-notes/round3/rerun/s2/`. Run on 2026-12-05 between about 17:25 and 17:45 MST.

Build's own five suggestions are written as recipes, not code. I wrote the code from the recipe, so a result here is "my reading of the recipe on my page". Where I could not match Build's number, the reason may be in details the recipe does not give.

| # | Re-ran | Build's claim | My result | Verdict |
|---|---|---|---|---|
| R1 | G6 | Popover closed: glass is found by the pair of modes, and the paint predictor agrees with the default hit | Default hit `BUTTON#under`, ignore hit `DIV#glass`, predictor `BUTTON#under`. Inert button: default `BODY`, ignore `BUTTON#inertbtn`. Modes differ along y=92 from x=600 to 779 (180 pixels) | HELD |
| R2 | L2-1, L2-1b, G8 | Step-20 grid, popover closed. The tie-break predictor agrees on 1,422 of 1,575 (90.29%). Three more rules give 1,573. With the animation off the residual is 150, unexplained 0 | Baseline 1,043 to 1,045 of 1,575 (66.2%) over seven grids. `<=` on equal area adds 0. Skip inert adds 90 (1,133). Overflow clip adds 396 (1,439). All three: 1,529 to 1,531 (97.2%) | DIDN'T HOLD (numbers). The idea that a few local rules close most of the gap held, but the figures and the split between rules do not |
| R3 | G7, L2-2 | Modal open: the predictor agrees on 35 of 1,575 cells, 1,540 hits are backdrop, none of the backdrop hits is in the snapshot, none predicted | Agree 24. Backdrop hits 1,545 (not in the snapshot). Backdrop predicted correctly 0. 6 more cells on the dialog's top edge disagree | HELD for the structure. Counts differ. The "disagreement set equals the backdrop set" does not hold exactly (6 extra cells) |
| R4 | G2, G3 | `getNodeForLocation` rejects non-integers. At device scale 2 it wants CSS pixels | `{x:10.9,y:20.2}`: `Invalid parameters`. Scale 2: CSS centre (690, 92) gives `BUTTON#under`. Doubled (1380, 184) gives no node | HELD |
| R5 | L2-4, G4 | After `scrollTo(0, 400)`: the fixed box's snapshot y goes up by 400, the static button's does not. CDP at the document centre returns the fixed node. CDP at the viewport centre errors. `elementFromPoint` does the opposite | `#pop` y 200 to 600. `#save` y 592 before and after. CDP at document centre `DIV#pop`. CDP at viewport centre: `No node found`. `elementFromPoint` at viewport centre `DIV#pop`, at document centre `BODY` | HELD |
| R6 | G5 (bonus) | Popover open: default and ignore modes differ on 369 of 374 cells | 369 of 374. At the popover centre both give `DIV#pop` | HELD |

### R1. Glass is dual-mode, not paint (G6)

Library (`lib.mjs`, used by R1–R6). It opens F1, types the test's values and builds the snapshot reader, the predictor and the grid:

```js
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
export async function open(opts = {}) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: opts.dsf || 1 });
  await ctx.addInitScript(OBSERVER);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto('http://127.0.0.1:8801/' + (opts.path || 'f1'), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
  if (!opts.noPrepare) { await page.fill('#name', 'Ada Lovelace'); await page.check('#agree'); await page.selectOption('#size', 'Large'); }
  await cdp.send('DOM.enable');
  await cdp.send('DOM.getDocument', { depth: 0 });
  return { browser, ctx, page, cdp };
}
export async function snapshot(cdp) {
  const s = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: ['pointer-events', 'overflow-x', 'overflow-y'], includePaintOrder: true, includeDOMRects: true });
  const d = s.documents[0], S = s.strings, str = (i) => (i >= 0 ? S[i] : '');
  const nodes = d.nodes, n = nodes.nodeType.length;
  const byBackend = new Map();
  const attrs = [], parent = nodes.parentIndex, nodeName = nodes.nodeName.map(str);
  for (let i = 0; i < n; i++) {
    const a = {}; const arr = nodes.attributes[i] || [];
    for (let k = 0; k < arr.length; k += 2) a[str(arr[k])] = str(arr[k + 1]);
    attrs.push(a); byBackend.set(nodes.backendNodeId[i], i);
  }
  const items = d.layout.nodeIndex.map((ni, j) => {
    const b = d.layout.bounds[j], st = d.layout.styles[j];
    return { ni, x: b[0], y: b[1], w: b[2], h: b[3], paint: d.layout.paintOrders[j], pe: str(st[0]), ox: str(st[1]), oy: str(st[2]), area: b[2] * b[3] };
  });
  const layoutByNode = new Map(items.map((it) => [it.ni, it]));
  return { nodeType: nodes.nodeType, parent, nodeName, attrs, byBackend, items, layoutByNode, backend: nodes.backendNodeId };
}
const inBox = (it, x, y) => x >= it.x && x < it.x + it.w && y >= it.y && y < it.y + it.h;
function inertChain(s, ni) { for (let i = ni; i >= 0; i = s.parent[i]) if ('inert' in s.attrs[i]) return true; return false; }
function clippedOut(s, ni, x, y) {
  for (let a = s.parent[ni]; a >= 0; a = s.parent[a]) {
    const it = s.layoutByNode.get(a);
    if (it && (it.ox !== 'visible' || it.oy !== 'visible') && !inBox(it, x, y)) return true;
  }
  return false;
}
// G8 rule: skip text and document, skip pointer-events none, highest paint order, smaller area wins only on a strict <.
export function predict(s, x, y, opt = {}) {
  let best = null;
  for (const it of s.items) {
    const t = s.nodeType[it.ni];
    if (t === 3 || t === 9) continue;
    if (it.pe === 'none') continue;
    if (!inBox(it, x, y)) continue;
    if (opt.skipInert && inertChain(s, it.ni)) continue;
    if (opt.clip && clippedOut(s, it.ni, x, y)) continue;
    const better = !best || it.paint > best.paint || (it.paint === best.paint && (opt.laterTie ? it.area <= best.area : it.area < best.area));
    if (better) best = it;
  }
  return best ? best.ni : -1;
}
export async function hit(cdp, x, y, ignore = false) {
  try { const r = await cdp.send('DOM.getNodeForLocation', { x, y, ignorePointerEventsNone: ignore }); return r.backendNodeId; } catch (e) { return String(e.message).includes('No node') ? 'none' : 'err:' + e.message; }
}
export async function describe(cdp, backendNodeId) {
  if (typeof backendNodeId !== 'number') return String(backendNodeId);
  try {
    const n = (await cdp.send('DOM.describeNode', { backendNodeId })).node;
    const a = n.attributes || []; const id = a.indexOf('id') >= 0 ? a[a.indexOf('id') + 1] : '';
    return n.nodeName + (id ? '#' + id : '');
  } catch (e) { return 'unresolved'; }
}
export function grid(step = 20) { const pts = []; for (let y = 0; y < 700; y += step) for (let x = 0; x < 900; x += step) pts.push([x, y]); return pts; }
// Map a hit (backendNodeId) to a snapshot node index. A text node maps to its parent element. -1 when the node is not in the snapshot (for example ::backdrop).
export function hitToIndex(s, b) {
  if (typeof b !== 'number') return -2;
  let i = s.byBackend.get(b); if (i === undefined) return -1;
  if (s.nodeType[i] === 3) i = s.parent[i];
  return i;
}
```

Code (`r1-glass.mjs`):

```js
// S2 R1: glass is dual-mode, not paint. Popover closed. Default hit vs ignorePointerEventsNone, plus the paint predictor.
import { open, snapshot, predict, hit, describe } from './lib.mjs';
const { browser, page, cdp } = await open();
await page.evaluate(() => document.getElementById('pop').hidePopover());
const s = await snapshot(cdp);
const out = {};
for (const [name, x, y] of [['glass point', 690, 92], ['inert button centre', null, null]]) {
  let px = x, py = y;
  if (name.startsWith('inert')) { const r = await page.evaluate(() => { const b = document.getElementById('inertbtn').getBoundingClientRect(); return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]; }); [px, py] = r; }
  const d = await describe(cdp, await hit(cdp, px, py, false));
  const ig = await describe(cdp, await hit(cdp, px, py, true));
  const pi = predict(s, px, py); const pred = pi < 0 ? 'none' : s.nodeName[pi] + (s.attrs[pi].id ? '#' + s.attrs[pi].id : '');
  out[name] = { x: px, y: py, defaultHit: d, ignorePointerEventsNoneHit: ig, paintPredictor: pred };
}
// Line along y=92 from x=600 to 779: where do the two modes differ?
let first = null, last = null, count = 0;
for (let x = 600; x < 780; x++) { const a = await hit(cdp, x, 92, false), b = await hit(cdp, x, 92, true); if (a !== b) { count++; if (first === null) first = x; last = x; } }
out.differAlongY92 = { from: first, to: last, pixels: count };
console.log(JSON.stringify(out, null, 1));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{
 "glass point": {
  "x": 690,
  "y": 92,
  "defaultHit": "BUTTON#under",
  "ignorePointerEventsNoneHit": "DIV#glass",
  "paintPredictor": "BUTTON#under"
 },
 "inert button centre": {
  "x": 41,
  "y": 251,
  "defaultHit": "BODY",
  "ignorePointerEventsNoneHit": "BUTTON#inertbtn",
  "paintPredictor": "BUTTON#inertbtn"
 },
 "differAlongY92": {
  "from": 600,
  "to": 779,
  "pixels": 180
 }
}
browser 156.0.8078.47
```

Verdict: HELD. At the inert button my baseline predictor picks the inert button, while the real hit is `BODY`. That is Build's point: the predictor needs an "inert" rule.

### R2. The residual cells of the paint predictor (L2-1, L2-1b, G8)

Code (`r2-150.mjs`). The predictor skips text and document nodes, skips `pointer-events: none`, takes the highest paint order, and prefers the smaller area only on a strict `<`. Three variants add one rule each: `<=` on equal area, skip inert subtrees, reject a box when an ancestor that clips overflow does not contain the point.

```js
// S2 R2: the residual cells of the paint predictor at step 20, popover closed. Then three rules, and the animation off.
import { open, snapshot, predict, hit, hitToIndex, grid } from './lib.mjs';
const { browser, page, cdp } = await open();
await page.evaluate(() => document.getElementById('pop').hidePopover());
async function run(label) {
  const s = await snapshot(cdp);
  const pts = grid(20); const hits = [];
  const t0 = performance.now();
  for (const [x, y] of pts) hits.push(await hit(cdp, x, y, false));
  const ms = +(performance.now() - t0).toFixed(1);
  const variants = { baseline: {}, laterTie: { laterTie: true }, skipInert: { skipInert: true }, clip: { clip: true }, all: { laterTie: true, skipInert: true, clip: true } };
  const res = { label, cells: pts.length, hitMs: ms };
  for (const [k, opt] of Object.entries(variants)) {
    let agree = 0;
    for (let i = 0; i < pts.length; i++) { const hi = hitToIndex(s, hits[i]); if (hi >= 0 && hi === predict(s, pts[i][0], pts[i][1], opt)) agree++; }
    res[k] = agree;
  }
  return res;
}
const out = [];
for (let i = 0; i < 5; i++) out.push(await run('animation running, grid ' + (i + 1)));
await page.addStyleTag({ content: '#anim{animation:none !important}' });
for (let i = 0; i < 2; i++) out.push(await run('animation none, grid ' + (i + 1)));
for (const r of out) console.log(JSON.stringify(r));
console.log('browser', browser.version());
await browser.close();
```

Output (five grids with the animation running, then two with `#anim` animation off):

```
{"label":"animation running, grid 1","cells":1575,"hitMs":735.1,"baseline":1043,"laterTie":1043,"skipInert":1133,"clip":1439,"all":1529}
{"label":"animation running, grid 2","cells":1575,"hitMs":632.1,"baseline":1043,"laterTie":1043,"skipInert":1133,"clip":1439,"all":1529}
{"label":"animation running, grid 3","cells":1575,"hitMs":666.4,"baseline":1045,"laterTie":1045,"skipInert":1135,"clip":1441,"all":1531}
{"label":"animation running, grid 4","cells":1575,"hitMs":720.8,"baseline":1044,"laterTie":1044,"skipInert":1134,"clip":1440,"all":1530}
{"label":"animation running, grid 5","cells":1575,"hitMs":576.5,"baseline":1043,"laterTie":1043,"skipInert":1133,"clip":1439,"all":1529}
{"label":"animation none, grid 1","cells":1575,"hitMs":687.2,"baseline":1045,"laterTie":1045,"skipInert":1135,"clip":1441,"all":1531}
{"label":"animation none, grid 2","cells":1575,"hitMs":452.2,"baseline":1045,"laterTie":1045,"skipInert":1135,"clip":1441,"all":1531}
browser 156.0.8078.47
```

Where my baseline disagrees (animation off, popover closed, no rules; `r2b-baseline-histogram-output.txt`):

```
[
  [ 'BODY <- predicted DIV.spacer', 262 ],
  [ 'LI <- predicted DIV.spacer', 82 ],
  [ 'BODY <- predicted DIV', 80 ],
  [ 'DIV.spacer <- predicted DIV.row', 44 ],
  [ 'LI <- predicted DIV.row', 41 ],
  [ 'BODY <- predicted BUTTON#inertbtn', 10 ],
  [ 'BUTTON <- predicted DIV.spacer', 4 ],
  [ 'BUTTON <- predicted DIV.row', 2 ],
  [ 'UL#rows <- predicted DIV.spacer', 2 ],
  [ 'BUTTON#save <- predicted DIV.spacer', 2 ],
  [ 'UL#rows <- predicted DIV.row', 1 ]
]
[
  [ 'DIV.spacer', 1, 340, 898, 4800, 11 ],
  [ 'DIV.row', 1, 340, 898, 24, 12 ],
  [ 'DIV.row', 1, 364, 898, 24, 13 ],
  [ 'DIV.row', 1, 388, 898, 24, 14 ]
]
```

After all three rules, what remains (44 cells, all `DIV.spacer` hit while a `DIV.row` is predicted):

```
[ [ 'DIV.spacer <- predicted DIV.row', 44 ] ]
```

Verdict: DIDN'T HOLD as numbers. The biggest source of disagreement in my version is the 4,800 px `.spacer` of the virtual list: its box is laid out far outside `#vlist`, so the predictor picks it where the real hit is `BODY` (262 cells) or a list item (82). Build's baseline must have clipped it in some way the recipe does not say. So the "tie-break is the whole model" and "90.29%" claims depend on a detail that is not in the file. The equal-area rule added nothing here (0 against 45). It may depend on the Chrome build's paint order for `DETAILS` and `SUMMARY`. I did not test that. The 44 leftover `.spacer` against `.row` cells are unexplained.

### R3. The modal backdrop has no box (G7, L2-2)

Code (`r3-modal.mjs`):

```js
// S2 R3: modal open. Backdrop has no snapshot box. Predictor agreement and the backdrop set.
import { open, snapshot, predict, hit, hitToIndex, grid } from './lib.mjs';
const { browser, page, cdp } = await open();
await page.evaluate(() => { document.getElementById('pop').hidePopover(); document.getElementById('dlg').showModal(); });
await page.addStyleTag({ content: '#anim{animation:none !important}' });
const s = await snapshot(cdp);
const pts = grid(20);
let agree = 0, backdrop = 0, backdropPredictedCorrect = 0, nonBackdropDisagree = 0; const agreeNames = {};
for (const [x, y] of pts) {
  const h = await hit(cdp, x, y, false), hi = hitToIndex(s, h), pi = predict(s, x, y);
  const isBackdrop = hi === -1;
  if (isBackdrop) { backdrop++; if (pi === hi) backdropPredictedCorrect++; }
  else if (hi >= 0 && hi === pi) { agree++; const k = s.nodeName[hi] + (s.attrs[hi].id ? '#' + s.attrs[hi].id : ''); agreeNames[k] = (agreeNames[k] || 0) + 1; }
  else nonBackdropDisagree++;
}
console.log(JSON.stringify({ cells: pts.length, agree, backdropHits: backdrop, backdropPredictedCorrect, nonBackdropDisagree, agreeNames }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"cells":1575,"agree":24,"backdropHits":1545,"backdropPredictedCorrect":0,"nonBackdropDisagree":6,"agreeNames":{"DIALOG#dlg":18,"P":4,"BUTTON":2}}
browser 156.0.8078.47
```

The 6 extra disagreements (`debug-modal.mjs`, output `r3b-modal-edge-output.txt`). The dialog's box starts at y=300.5, and the hits at y=300 land on the dialog:

```
400 300 hit DIALOG#dlg idx DIALOG#dlg pred BODY
420 300 hit DIALOG#dlg idx DIALOG#dlg pred BODY
440 300 hit DIALOG#dlg idx DIALOG#dlg pred BODY
460 300 hit DIALOG#dlg idx DIALOG#dlg pred BODY
480 300 hit DIALOG#dlg idx DIALOG#dlg pred BODY
500 300 hit DIALOG#dlg idx DIALOG#dlg pred BODY
[389.40625,300.5,121.171875,99]
```

Verdict: HELD for the structure: 1,545 hits have no box in the snapshot and my predictor gets none of them right. The count of cells where the predictor agrees differs (24 here, 35 for Build), and the dialog's box differs too (121×99 here). The 6 extra disagreements are a half-pixel edge, not backdrop. That means "the disagreement set equals the backdrop set" needs rounded boxes to be exact.

### R4. Integers and CSS pixels (G2, G3)

Code (`r4-int.mjs`):

```js
// S2 R4: getNodeForLocation wants integers, and CSS pixels (G2, G3).
import { open, hit, describe } from './lib.mjs';
let { browser, page, cdp } = await open({ noPrepare: true });
await page.evaluate(() => document.getElementById('pop').hidePopover());
try { await cdp.send('DOM.getNodeForLocation', { x: 10.9, y: 20.2 }); console.log('non-integer: ok'); } catch (e) { console.log('non-integer:', e.message); }
await browser.close();
({ browser, page, cdp } = await open({ noPrepare: true, dsf: 2 }));
await page.evaluate(() => document.getElementById('pop').hidePopover());
const c = await page.evaluate(() => { const b = document.getElementById('under').getBoundingClientRect(); return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]; });
console.log('deviceScaleFactor 2, CSS centre of #under', JSON.stringify(c), '->', await describe(cdp, await hit(cdp, c[0], c[1], false)));
console.log('twice those pixels', JSON.stringify([c[0] * 2, c[1] * 2]), '->', await describe(cdp, await hit(cdp, c[0] * 2, c[1] * 2, false)));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
non-integer: cdpSession.send: Protocol error (DOM.getNodeForLocation): Invalid parameters
deviceScaleFactor 2, CSS centre of #under [690,92] -> BUTTON#under
twice those pixels [1380,184] -> none
browser 156.0.8078.47
```

Verdict: HELD. This also matches ledger entry G25.

### R5. Fixed box after scroll (L2-4, G4)

Code (`r5-fixed.mjs`):

```js
// S2 R5: fixed box after scroll. Snapshot y moves by scrollY. CDP stays in document space. elementFromPoint is viewport space.
import { open, snapshot, hit, describe } from './lib.mjs';
const { browser, page, cdp } = await open();
const info = () => page.evaluate(() => { const b = document.getElementById('pop').getBoundingClientRect(); const s = document.getElementById('save').getBoundingClientRect(); return { popViewport: [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2), Math.round(b.y)], saveY: Math.round(s.y + scrollY), scrollY }; });
const boxY = async (id) => { const s = await snapshot(cdp); for (const it of s.items) if (s.attrs[it.ni].id === id) return Math.round(it.y); };
const before = { popY: await boxY('pop'), saveY: await boxY('save'), ...(await info()) };
await page.evaluate(() => scrollTo(0, 400));
await page.waitForTimeout(100);
const after = { popY: await boxY('pop'), saveY: await boxY('save'), ...(await info()) };
const [cx, cy] = before.popViewport;
const out = { before, after };
out.cdpAtDocumentCentre = await describe(cdp, await hit(cdp, cx, cy + 400, false));
out.cdpAtViewportCentre = await describe(cdp, await hit(cdp, cx, cy, false));
out.elementFromPointAtViewportCentre = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.nodeName + (e.id ? '#' + e.id : '') : null; }, [cx, cy]);
out.elementFromPointAtDocumentCentre = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.nodeName + (e.id ? '#' + e.id : '') : null; }, [cx, cy + 400]);
console.log(JSON.stringify(out, null, 1));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{
 "before": {
  "popY": 200,
  "saveY": 592,
  "popViewport": [
   619,
   217,
   200
  ],
  "scrollY": 0
 },
 "after": {
  "popY": 600,
  "saveY": 592,
  "popViewport": [
   619,
   217,
   200
  ],
  "scrollY": 400
 },
 "cdpAtDocumentCentre": "DIV#pop",
 "cdpAtViewportCentre": "none",
 "elementFromPointAtViewportCentre": "DIV#pop",
 "elementFromPointAtDocumentCentre": "BODY"
}
browser 156.0.8078.47
```

Verdict: HELD. My `#save` is at y=592. Build's G4 says 558. See flag 7.

### R6 (bonus). Popover open, both modes (G5)

Code (`r6-popover.mjs`):

```js
// S2 bonus (G5): popover open. Default hit vs ignorePointerEventsNone on a 22 x 17 = 374 point grid (step 40).
import { open, hit, describe } from './lib.mjs';
const { browser, page, cdp } = await open();
const popOpen = await page.evaluate(() => document.getElementById('pop').matches(':popover-open'));
let differ = 0, backdropWhenIgnoring = 0, n = 0;
for (let y = 20; y < 700 && n < 374 * 2; y += 40) for (let x = 20; x < 900; x += 40) {
  if (x > 860 || y > 660) continue;
  const a = await hit(cdp, x, y, false), b = await hit(cdp, x, y, true); n++;
  if (a !== b) { differ++; if (await describe(cdp, b) === 'unresolved') backdropWhenIgnoring++; }
}
const popCentre = await page.evaluate(() => { const r = document.getElementById('pop').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; });
const pa = await describe(cdp, await hit(cdp, popCentre[0], popCentre[1], false)), pb = await describe(cdp, await hit(cdp, popCentre[0], popCentre[1], true));
console.log(JSON.stringify({ popoverOpen: popOpen, cells: n, differ, ignoreHitUnresolvedInDom: backdropWhenIgnoring, popoverCentre: popCentre, defaultAtPopoverCentre: pa, ignoreAtPopoverCentre: pb }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"popoverOpen":true,"cells":374,"differ":369,"ignoreHitUnresolvedInDom":0,"popoverCentre":[619,217],"defaultAtPopoverCentre":"DIV#pop","ignoreAtPopoverCentre":"DIV#pop"}
browser 156.0.8078.47
```

Verdict: HELD, 369 of 374 as in Build's text.

### 7b. Build's own list of cheapest re-runs

Recipes only. I used items 1, 2, 3 and 5 as the base for R1, R2, R3 and R5. Item 4 (position scores against text scores) needs Build's scoring functions and was not run.

Re-picked across both loops. The 1000-button score and a full-viewport OCR are no longer the cheap checks. The new claims are a few hits or one step-20 grid.

1. **Glass is dual-mode, not paint.** Popover closed. One point inside `#glass` (for example 690, 92) and one point on `#inertbtn`. Default hit vs `ignorePointerEventsNone`. Expect the glass point to differ and the paint predictor to **agree** with the default hit. Loop 1 G6 plus loop 2 mask intersection 0.
2. **The 150.** Popover closed, `#anim` style `animation: none`, retake the snapshot, step-20 grid, G8 predictor. Expect residual 150: 45 `BUTTON#inertbtn` or the inert `DIV` → `BODY`, 45 `DETAILS#det` → `SUMMARY`, 60 scrollbox child → `DIV.row`. Unexplained 0. About one second. This replaces “count the 153”.
3. **Modal backdrop has no box.** `showModal`, same predictor, one grid. Expect agree 35, backdrop hits 1540, `backdropPredictedCorrect` 0, the two sets equal. One corner hit is enough to see the backdrop; the grid is the equality check. About one second.
4. **Position scores cross; text scores do not.** F1 prepared vs F3, balanced and position, both solvers. Expect balanced differ 0 and 32/32. Expect position differ 8, greedy 18/32, Hungarian 21/32. Solve median was 0.6 ms.
5. **Fixed box after scroll.** `scrollTo(0, 400)`. Snapshot y of `#pop` or `#fix` is the pre-scroll y plus 400. CDP at that document centre returns the fixed node. CDP at the viewport centre throws `No node found`. `elementFromPoint` at the viewport centre returns the fixed node. Four calls.

## 8. Open questions

From Build:

Closed by loop 2:

- The residual cells are named. 150 are stable. The rest are `#anim` between the snapshot and the hit.
- `getNodeForLocation` stays in document coordinates for `position:fixed`. The snapshot box moves by `scrollY`. A point outside the visible document rect throws, rather than falling back to viewport space.
- Under a modal, the predictor misses exactly the backdrop cells, and it does not accidentally match any of them.
- There is a page-scale greedy/Hungarian gap. It is the position score, not the text score.

Still open:

- Neighbour-text exact when the next sibling is not a unique stable string. Not re-run.
- White-on-white against a non-white background. This pass only measured white on white (ink fraction 0) and a grey glass tint (ink fraction 1).
- Firefox and WebKit `elementFromPoint`. Not installed.
- `backendNodeId` across the back-forward cache. Not re-run.
- Whether “later layout node on equal area” is the innermost node for anything besides `details`/`summary`. Only that pair tied here.
- Overflow clipping when `scrollTop` is not 0. `#scrollbox` was at the top; the miss was children laid out past the padding edge, not a scrolled origin.
- A contained-text check (OCR word ⊂ the node’s own string) against text-node boxes. Element-box IoU was the wrong shape for that question, and the element layout text came back empty.

From my cross-check:

- What exactly does Build's baseline predictor do with the 4,800 px list spacer, and which boxes does it clip? Without that, 90.29% cannot be reproduced.
- Why does `<=` on equal area change 45 cells for Build and none for me? Is it the Chrome build (159 headless shell against 156) or a rule I coded differently?
- What explains the 44 cells where the hit is `.spacer` and the predicted node is `.row` after all rules?
- Why is `#save` at y=558 in Build's G4 and at 592 here, and in session 4 (C29 box y=592–612)? A 34 px difference.
- Do the matching results (G18–G21, L2-3) hold when someone else writes the scoring functions?

## 9. Cross-check against Build's reports

What the files are:

- `r3-2-heavy.md`: Heavy's plan.
- `r3-2-build.md` (34,210 chars, loop 1) and `r3-2-build2.md` (46,522 chars, loop 1 and loop 2): Build's reports.
- `r3-2-heavy2.md`: Heavy's reflection and the loop 2 prompt for Build. Its numbers are from loop 1.
- `r3-2-final.md`: Heavy's merge of `r3-2-build2.md`. It has 15 lines where punctuation was lost: an opening `(` before a backtick span, and the separators in `scrollBy`/`scrollTo`, `#text`/`#document`, `Ghost`/`Clear` and `→`. Example: G4 reads "`scrollByscrollTo`" in the final. No number changed. I used Build's loop 2 file.

I checked every number with a decimal point or four digits in the merged file. All are in Build's files. In Heavy's reflection one figure (1.7) is not a result: it comes from the loop 2 prompt ("already known about 1.7 s").

Citations: none outside the session. Licences: Playwright and tesseract.js are Apache-2.0.

Flags:

1. **No code.** Only a five-line tie-break function. The scripts are named, not shown. So every row is UNVERIFIED.
2. **The predictor numbers did not reproduce** (R2). I do not claim Build is wrong. The recipe is not enough to rebuild the predictor.
3. **Summary against table.** The summary's "Hit-testing ... modal backdrop ... AX collapses 147 to 30" matches G7. The "153 cells" were corrected by loop 2 (the count moves with `#anim`). Build says so.
4. **Timing rows with different bases.** G8 gives a median of 1,739.2 ms for a grid of both modes. L2-1 gives 796.7 ms for default-only grids. Build explains the 2,105.3 ms sample asked both modes. OK.
5. **OCR timing.** G22 gives 324.4 ms for five runs. L2-6 gives 473.1 ms for one run. Different page state. Not an error.
6. **Loop 2 expectations that failed** are disclosed (L2-5, L2-6, greedy against Hungarian on text scores).
7. **`#save` y differs.** S2 G4 says y=558. Session 4 (C29) says the Save box is y=592–612 on the same F1. My own read is 592. The 34 px difference is not explained. Both sessions used the same fixture file.
8. **Different browser build.** Build used the headless shell build of Chrome 156.0.8078.4. I used full Chrome 156.0.8078.47 in new headless mode.

## Ledger links

Entries in `docs/research/composite-findings-ledger.md`.

- **G25** (`getNodeForLocation` takes whole numbers only): R4 confirms it. HELD. Also confirms Build's G2.
- **G4** (a hit outside a modal returns `::backdrop`, which the snapshot does not contain): R3 confirms. HELD. Build's L2-2 adds that a box-based predictor gets none of them right.
- **G7** (DOMSnapshot bounds are page coordinates, also for fixed boxes): R5 confirms. HELD.
- **M12** (374-point hit grid, about 0.6 ms a call; the two modes differ only on click-through layers): R1 agrees with the cost (about 0.5 ms a call). R6 refines the second half: with the popover open the two modes differ on 369 of 374 cells, because the ignoring mode returns the popover's backdrop. Build says the same in G5. So "differ only on click-through layers" is true for a closed popover and not for an open one.
- **G6** (`content-visibility` children have no layout box): Build's G16 agrees. Not re-run.
- New, no ledger entry: the paint-predictor numbers (90.29%, 1,573 of 1,575). DIDN'T HOLD as written (R2). Greedy against Hungarian on position scores (18 of 32 against 21 of 32). Grok-only.
