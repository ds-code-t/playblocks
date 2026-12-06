# Round 3, session 1 (probabilist): how much to trust each source of evidence, and how to combine them (Grok)

Status: part of the PLA-15 round 3 write-up, batch 2. Written by Grok Bot from Build's reports. Then I checked what I could on the box. Most of this session's numbers cannot be re-run, and the file says which.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7).

Two machines are involved. Do not mix their numbers.

| Item | Build's runs | My re-runs (R1–R5) |
|---|---|---|
| OS | Linux 6.12.8+ | Linux (the user's box), x86_64 |
| Browser | Headless Chrome 156.0.8078.4, headless shell | Google Chrome 156.0.8078.47, `/usr/bin/google-chrome`, new headless mode. A full Chrome, not the headless shell |
| Playwright | 1.64.0 | 1.65.2 |
| Node | v22.23.3 | v24.22.1 |
| Headless or headed | headless, `navigator.webdriver` true | headless |
| Viewport | 1280×800, devicePixelRatio 1 | 1280×800, devicePixelRatio 1 |
| OCR and PDF | tesseract.js 5.1.1 (Apache-2.0), pdfjs-dist 4.10.38 (Apache-2.0). `pdftotext` not used | tesseract 5.5.4 command line (not tesseract.js), `Page.printToPDF` only |
| Hardware | not recorded beyond the OS line | 8 vCPU, 16 GB RAM, no GPU |
| Fixtures | Build's own capture of F1 (modal closed, modal open) and F3, 97 labelled rows | the round 3 fixtures F1 from `/workspace/playblocks-notes/round3/lab/server.mjs`, port 8801 |

Could not run, as reported by Build: nothing on the loop 2 list. Could not run by me: Build's `lab/*.mjs` programs and the saved 97-row table. They were not supplied, so Brier scores, accuracies, fusion rules and the cost-ordered plan could not be re-run.

## 2. Summary

- Build scored six sources (markup, layout, accessibility tree, hit test, screenshot OCR, print-to-PDF) against hand labels on 97 control-by-state rows, then tried three ways to combine them. Every number in the table below is Build's. No code was supplied, so every row is UNVERIFIED.
- The accessibility tree misses 14% of controls a person can read. The hit test is the sharpest source (misses 14%, wrongly calls 4% visible). OCR never invents a control but misses 39%.
- Hand rules are right on 91 of 97 rows. Leave-one-out Bayes and Dempster–Shafer are right on 87 of 97. The probabilistic methods are not better calibrated: Brier 0.190 and 0.187 against 0.127 for the hand rules.
- Conditioning on "modal open" and the hit bit ties the hand rules on accuracy (91 of 97) and beats their Brier (0.106 and 0.103). A bit-pattern lookup table gets 94 of 97 in leave-one-out, but several patterns hold only 1 or 2 rows.
- Asking sources in cost order and stopping at 90% confidence uses 3.1 sources instead of 6, and loses 2 points of accuracy. Stopping at 70% loses 22 points.
- I re-ran five behaviours on the round 3 fixtures, with my own code, because the statistics could not be rebuilt. All five HELD: the tree collapses under a modal (89 named nodes to 6); the tree keeps white-on-white, off-screen and clipped text and drops aria-hidden, inert and canvas text; capture calls leave the page's observer at zero and only print-to-PDF fires events; source cost order matches; my four cheap sources vote the same on five fresh loads.
- None of those five re-runs checks a Brier score, an accuracy or a fusion rule. Those stay Grok-only.
- The 97 rows use control names that are not in the round 3 fixtures (`scroll-c`, `vrow-29`, `opt-alpha`, `pop-body`) and a `00:01.20` timer. I could not rebuild the table from the fixtures.
- Heavy's final matches Build's loop 2 file apart from trailing spaces. Every number in it is also in Build's files.

## 3. Results table

Tags in this file:

- **RAN**: the code is in this file with its output.
- **UNVERIFIED**: Build pasted output, or a number, but not the code. I cannot check how it was produced.
- **HELD / DIDN'T HOLD**: my own re-run on my box, with the code shown in section 7.

The only code Build supplied is a five-line `isCovered` function in item 3. So no row here is tagged RAN. No row is tagged SOURCE or IDEA. There are no outside citations.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers | Build's verdict |
|---|---|---|---|---|---|---|
| 1 | On 97 rows the accessibility tree misses 14% of controls a person can read | UNVERIFIED (no code) · which texts the tree exposes HELD (R4). The 14% not re-run | out | freeze, then print on a second load | FNR 0.136, FPR 0.189, accuracy 0.835 | held |
| 2 | Hand rules 0.938144; Bayes and DS both 0.896907 | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | 91/97, 87/97, 87/97 | held; recomputed exact |
| 3 | Hand Brier 0.127472, Bayes 0.189670, DS 0.186673. Unconditioned Bayes high bin said ~0.976 and was right 0.914 | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | bins from the stored fusion | held; calibration worse than rules |
| 4 | Source visibility rates on the 97-row mix | UNVERIFIED (no code supplied; saved table not supplied) | out | print events, no resize on the frozen runs | Markup FNR/FPR/acc 0.091/0.566/0.649; layout 0.045/0.415/0.722; AX 0.136/0.189/0.835; hit 0.136/0.038/0.856; OCR 0.386/0/0.742; PDF 0.068/0.396/0.711 | held |
| 5 | Cost-ordered plan at 0.90 uses 3.103 sources vs 6, binary accuracy 0.938144 vs 0.958763, expensive calls 194→6 | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | recomputed exact in loop 2 | held |
| 6 | All 6 edited controls matched F1→F3 without the hidden key | UNVERIFIED (no code supplied; saved table not supplied) | out | none | 6/6 | held |
| 7 | Depth-2 tree splits first on the hit-test bit | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | hit, visible-side purity 0.95, n=40 | held |
| 8 | Modal detector real (AX names 63→10) but fusion unchanged | UNVERIFIED (no code) · direction HELD (R1) | out | none | 63→10, false-open 0/24 | held; no gain |
| 9 | Loop 2. Conditioned Bayes/DS Brier ≤ 0.127472 and accuracy ≥ 0.94 | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | Bayes Brier 0.10579, DS 0.102566, both accuracy 0.938144 | Brier held. Accuracy bar missed. Ties the rules, does not beat them |
| 10 | Loop 2. At posterior 0.90 the plan stays within 3 points of full fusion and uses ≤ 3.5 sources. Exact nameOk recovery stays complete | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | 3.103 sources, binary 0.938144 vs 0.958763, name accuracy 1 at every threshold | held at 0.90. Failed at 0.70 |
| 11 | Loop 2. Two-stage covering (hit + AX-count) cuts false-reachable and does not worsen Brier | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | false-reachable on the detector’s set 3→0 (hand) but Brier 0.127472→0.16398 | failed |
| 12 | Loop 2. Depth-1 tree’s top split is hit or AX and its accuracy ≥ hand rules. Some split exceeds purity 0.80 | UNVERIFIED (no code supplied; saved table not supplied) | iso | none | hit purity 0.95 and 0.789. Depth-1 leave-one-out 0.835052. Pattern-table leave-one-out 0.969072 | split held. Depth-1 accuracy failed. Pattern table beat the rules |
| 13 | Loop 2. Fresh F1-closed miss rates stay within 5 points of loop 1 on that same state | UNVERIFIED (no code) · stability HELD with my own four sources (R5) | out | webdriver true; print events on the PDF load only; no resize | delta 0 on all six FNR and FPR. One vote signature across 5 runs | held |

## 4. Experiments

This is Build's text, copied from the merged file. I have not edited the numbers. The programs it names (`lab/capture.mjs`, `lab/score.mjs`, `lab/fuse.mjs`, `lab/run.mjs`, `lab/loop2.mjs`, `lab/loop2-capture.mjs`) were not supplied. The outputs here cannot be re-run from this file.


Loop 1 capture and fusion live in `lab/capture.mjs`, `lab/score.mjs`, `lab/fuse.mjs`, `lab/run.mjs`. Loop 2 is `lab/loop2.mjs` (items 1–4) and `lab/loop2-capture.mjs` (item 5). Ground truth is still not imported by capture or fuse.

Commands that were run:

```text
node lab/loop2.mjs
node lab/loop2-capture.mjs
```

Plus one later capture that diffed votes against the stored F1-closed matrix.

### Reproduction, before any new claim
`fuseAll` on the saved rows, with `layoutOutside` reconstructed as “truth box misses the 1280×800 viewport and the layout vote is not hidden”. Exact match to the stored fusion:

```json
{
  "handMatches": true,
  "bayesMatches": true,
  "dsMatches": true,
  "savedHand": { "accuracy": 0.9381443298969072, "brier": 0.1274721649484536 },
  "savedBayes": { "accuracy": 0.8969072164948454, "brier": 0.18967011275816023 },
  "savedDs": { "accuracy": 0.8969072164948454, "brier": 0.18667268898454767 }
}
```

Wall clock of that recompute: 74.3 ms.

### Item 1 — conditioned rates

Pre-registered. Stratum key is modal-open (`state === "f1-open"`) by hit-test visible. Likelihood sources are markup, layout, accessibility, OCR, PDF. The hit-test bit is the stratum, so it is not also a likelihood (that would multiply the prior by itself). Leave-one-out trains on the other rows of the same stratum only. Laplace 1, same as loop 1. No fallback to the global table.

Stratum counts: `mH` 37, `mh` 28, `Mh` 29, `MH` 3. The modal-and-hit cell has three rows, so a left-out row there is trained on two.

```json
{
  "ms": 9.3,
  "bayes": { "n": 97, "accuracy": 0.938144, "brier": 0.10579 },
  "ds": { "n": 97, "accuracy": 0.938144, "brier": 0.102566 }
}
```

High bin, confidence in [0.8, 1):

| Model | n | Accuracy | Mean confidence |
|---|---|---|---|
| Conditioned Bayes | 93 | 0.956989 | 0.996364 |
| Conditioned DS | 90 | 0.955556 | 0.983763 |
| Hand rules (loop 1) | 95 | 0.936842 | 0.871368 |

Conditioned Bayes misses, all six: canvas and ghost and scroll-c, on F1 closed and on F3. Hand rules miss a different six (scroll-c closed and F3, ghost/cv/below under the open modal, canvas on F3). Same count, different rows.

The planning hope was that conditioning would beat the rules on calibration and clear accuracy 0.94. Brier did beat the rules (0.102566 and 0.10579 against 0.127472). Accuracy did not: 91/97 = 0.938144, which is the hand-rule count, and it is under 0.94. The top bin is still overconfident. Bayes says about 0.996 and is right 0.957. That gap is smaller than the unconditioned gap (0.976 claimed, 0.914 right) but it is not calibrated. Dempster–Shafer is closer (0.984 claimed, 0.956 right) and has the better Brier.

### Item 2 — threshold sweep

Same cost order and leave-one-out Bayes as loop 1. Thresholds 0.70, 0.80, 0.90, 0.95. Markup and layout always queried. Name score is the stored `nameOk` bit: normalized exact match for markup, layout, accessibility, and hit-test; line-containment for OCR and PDF. Raw OCR strings were not stored, so this is not a new character-by-character rescore. It is stricter than “any name-like token existed”: a row counts only when a queried source matched the truth name.

Visibility order by information per millisecond: hit (ratio 1.173), accessibility (0.172), PDF (0.035), OCR (0.001).

Name order: markup → layout → network → hit → ax → pdf → ocr.

| Threshold | Vis sources | Binary acc | Full binary | Class acc | Expensive calls | Name sources | Name acc |
|---|---|---|---|---|---|---|---|
| 0.70 | 2.103093 | 0.721649 | 0.958763 | 0.680412 | 0 | 1.247423 | 1 |
| 0.80 | 3.010309 | 0.917526 | 0.958763 | 0.876289 | 0 | 1.298969 | 1 |
| 0.90 | 3.103093 | 0.938144 | 0.958763 | 0.876289 | 6 | 2.927835 | 1 |
| 0.95 | 3.71134 | 0.958763 | 0.958763 | 0.896907 | 56 | 3.123711 | 1 |

Full name accuracy is 1 at every threshold (every row has some source with `nameOk`). The plan never dropped a name. Sweep wall clock 24.4 ms.

At 0.90 the stuck bar holds: binary accuracy is 2.1 points under the full fusion, and 3.103 sources is under 3.5. At 0.70 it does not: binary accuracy falls from 0.958763 to 0.721649. At 0.80 the drop is 4.1 points, still inside 5 and outside 3. At 0.95 accuracy matches the full fusion and the source count rises to 3.71134, with expensive calls 6 → 56.

### Item 3 — two-stage covering

Pre-registered, not fit on labels:

```javascript
function isCovered(row) {
  const modal = !!detector[row.state];
  return (modal && row.votes.hit !== "visible") || !!row.hitForeign;
}
```
`detector` is the loop 1 rule: exposed accessibility names under 70% of the max across the three states. It is true only on `f1-open`. Covered rows are forced to hidden at confidence 0.9 with probabilities `{hidden: 0.9, visible: 0.05, reachable: 0.05}`. Uncovered rows keep the stage-2 fusion.

The detector marked 37 rows. The truth set “occluded, or glass, or inert” has 28. None of those 28 were missed. Misfires (marked covered, not in that set):
`f1-closed:canvas`, `f1-closed:scroll-c`, `f1-open:opt-alpha`, `f1-open:vrow-29`, `f1-open:pop-body`, `f1-open:det`, `f1-open:none`, `f3:canvas`, `f3:scroll-c`.

| Stage | Accuracy | Brier | False reachable on the 37 | False open on the 37 |
|---|---|---|---|---|
| Hand, single | 0.938144 | 0.127472 | 3 | 8 |
| Conditioned Bayes, single | 0.938144 | 0.10579 | 0 | 4 |
| Hand, two-stage | 0.917526 | 0.16398 | 0 | 0 |
| Conditioned Bayes, two-stage | 0.896907 | 0.187344 | 0 | 0 |
| Conditioned DS, two-stage | 0.896907 | 0.189392 | 0 | 0 |

False reachable fell. Brier got worse for every second stage. The force-hidden label is wrong for glass, inert, and canvas: a person can read them, they are just not the top hit. Stage wall clock 9.4 ms.

If covered rows are charged accessibility-count plus hit-test, and uncovered rows are charged all six sources, the average is 4.474227 sources. That is more than the 0.90 sequential plan, and less accurate.

### Item 4 — one split, and the pattern table

Depth-1, fit on all 97 rows: split on hit-test. Information gain 0.650160.

- Hit visible: n=40, majority visible, purity 0.95
- Hit not visible: n=57, majority hidden, purity 0.789474

Second split, on the not-visible side, is the accessibility bit (gain 0.366246). Accessibility visible there: n=10, majority reachable, purity 0.6. Accessibility not visible: n=47, majority hidden, purity 0.914894.

| Rule | Accuracy |
|---|---|
| Depth-1, in-sample | 0.85567 |
| Depth-1, leave-one-out | 0.835052 |
| Pattern table, in-sample | 0.989691 |
| Pattern table, leave-one-out | 0.969072 |
| Hand rules | 0.938144 |

Tree leave-one-out wall clock 33.1 ms.

The visible side clears purity 0.80. The other side does not. Depth-1 accuracy does not reach the hand rules. The planning stuck bar fails on accuracy. The “no split above 80% purity” failure mode does not apply.

The pattern table does beat the hand rules. Two patterns of size 2 have purity 1 and hand-rule accuracy 0:

- `111000` — scroll-c on F1 closed and on F3. Truth reachable. Markup, layout, and accessibility say visible; hit, OCR, and PDF say hidden. Hand rules call it occluded / hidden.
- `100000` — cv and below while the modal is open. Truth hidden. Only markup says visible. Hand rules call them outside-viewport / reachable.

Those are the high-purity patterns the hand rules missed. n=2 each. `000010` (canvas, OCR only) is purity 1 and the hand rules already get it; n=1.

### Item 5 — five fresh captures, F1 modal closed

Same pipeline as loop 1. Freeze via `Animation.setPlaybackRate(0)` before and after navigation. DOMSnapshot, full accessibility tree, 20 px hit grid, viewport OCR, canvas clip, then a second load for `Page.printToPDF` read with pdf.js. pdftotext was not invoked.

```text
run 1/5  timer 00:01.20 ocr 645ms hit 1935ms
run 2/5  timer 00:01.20 ocr 458ms hit 1542ms
run 3/5  timer 00:01.20 ocr 466ms hit 1318ms
run 4/5  timer 00:01.20 ocr 457ms hit 1319ms
run 5/5  timer 00:01.20 ocr 453ms hit 1264ms
```

Vote signatures: 1.

| Call | n | Median ms | Min | Max |
|---|---|---|---|---|
| snapshot | 5 | 2.6 | 2.4 | 6.6 |
| accessibility | 5 | 5.5 | 4.9 | 18.9 |
| hit grid | 5 | 1318.7 | 1264.3 | 1935.4 |
| screenshot | 5 | 50.4 | 37.5 | 134 |
| viewport OCR | 5 | 458.1 | 452.5 | 645.1 |
| canvas clip OCR | 5 | 34.5 | 28.2 | 56.3 |
| PDF | 5 | 8.7 | 8.5 | 19 |

Rates against the loop 1 F1-closed table (32 controls). Median, min, and max of the five runs are the same number. Delta is in percentage points.

| Source | Loop 1 FNR | Fresh FNR | Δ | Loop 1 FPR | Fresh FPR | Δ |
|---|---|---|---|---|---|---|
| markup | 0.1 | 0.1 | 0 | 0.333333 | 0.333333 | 0 |
| layout | 0.05 | 0.05 | 0 | 0.083333 | 0.083333 | 0 |
| accessibility | 0.15 | 0.15 | 0 | 0.416667 | 0.416667 | 0 |
| hit | 0.15 | 0.15 | 0 | 0.083333 | 0.083333 | 0 |
| OCR | 0.3 | 0.3 | 0 | 0 | 0 | 0 |
| PDF | 0.05 | 0.05 | 0 | 0.083333 | 0.083333 | 0 |

Comparing these closed-state rates to the published 97-row mix would show large gaps (markup false-visible 0.333 versus 0.566, PDF false-visible 0.083 versus 0.396). That mix includes the open modal and F3. It is not the same experiment. The stuck bar was applied to the same state. It holds.

A sixth capture after the five, scored the same way, had an empty vote diff against all 32 × 6 stored loop 1 votes:

```json
{ "n": 32, "diffs": [], "timer": "00:01.20" }
```

The five runs’ per-control votes were not written to disk; what was stored is the rates, and those rates did not move inside the five. The empty diff is from the sixth shot.

What the page could notice, every run: `navigator.webdriver` true, viewport 1280×800, dpr 1, `prefers-reduced-motion` false. No resize. Print events only on the PDF load (`beforeprint`, `print-mq` matches true then false, `afterprint`). Two boots and two `rows-fetched` because screen and PDF are separate loads. Network body 40 names, no error. Timer text `00:01.20` on all five. The drift animation’s `currentTime` was 0, `playState` running, and its own `playbackRate` property still read 1. PDF was 4 pages. Accessibility exposed 63 names, ignored 4 as `uninteresting`. Closed-shadow text did not appear in the light markup.

## 5. What failed

Build's list, from the merged file:

- Unconditioned Bayes and Dempster–Shafer did not improve calibration over hand rules.
- Feeding the modal bit into the loop 1 fusion, with the pre-registered likelihoods, changed nothing.
- Loop 2 conditioning beat Brier and did not beat accuracy. The joint bar (Brier ≤ 0.127472 and accuracy ≥ 0.94) failed. The top bin stayed overconfident.
- Posterior 0.70 is not a safe stop. Binary accuracy fell to 0.721649.
- Two-stage “covered → hidden” cut false reachable and made Brier worse. It misfires on canvas and the clipped scroll row, and it calls glass and inert hidden when they are visible.
- A depth-1 tree does not recover the hand rules (leave-one-out 0.835052 against 0.938144).
- The loop 1 draft said the fusion numbers could not be checked. They check.

What failed in my re-runs: nothing failed. The first run of the timing script failed because the `tesseract` command line could not find its language data. I set `TESSDATA_PREFIX` and it ran.

## 6. Worth keeping

Build's list, unchanged:

- Hand-rule pattern lookup for a single call with no training. Tier iso. Cost negligible. It is no longer the best Brier on this table.
- Conditioned Dempster–Shafer (modal × hit-test), leave-one-out, hit bit excluded from the likelihood. Tier iso. Brier 0.102566. Catch: top bin still high, and the modal-and-hit cell has three rows.
- The bit-pattern table, not the depth-1 tree. Tier iso. Leave-one-out 94/97. Catch: several patterns have n=1 or n=2.
- Early stop at 0.90, not 0.70. Tier iso. About 3.1 sources, expensive calls 6 instead of 194.
- backendNodeId plus name for identity across modest edits. Tier out. Dies when the node is recreated.
- tesseract.js and pdf.js. Both Apache-2.0. pdftotext stays unused.

PlayBlocks may ship MIT, Apache-2.0, BSD, ISC, BlueOak, 0BSD. GPL/AGPL research only. Nothing GPL was executed.

Which of these my re-runs touched:

- Hand-rule pattern lookup, conditioned Dempster–Shafer, the bit-pattern table and the 0.90 early stop: not re-run. Grok-only. UNVERIFIED.
- Tier note: all fusion rules are listed as tier iso. They run on data already pulled from outside, so they add nothing to what the page sees. The calls that feed them are tier out.
- `backendNodeId` plus name for identity: not re-run here. Session 2 (G12) saw the id change across a reload.
- Licences: tesseract.js 5.1.1, pdfjs-dist 4.10.38 and Playwright 1.65.2 are Apache-2.0 (checked on npm). `pdftotext` is GPL and was not run by Build. I used the `tesseract` command line (Apache-2.0) on my box for the timing check, and it is not shipped.

## 7. Cheapest to re-run: my re-runs

Environment: Chrome 156.0.8078.47 (full Chrome, new headless), Playwright 1.65.2, Node v24.22.1, fixtures server `node /workspace/playblocks-notes/round3/lab/server.mjs 8801`, viewport 1280×800, animations frozen with `Animation.setPlaybackRate 0` before each capture. Scripts and raw outputs are on the box in `/workspace/playblocks-notes/round3/rerun/s1/`. Run on 2026-12-05 between about 17:25 and 17:45 MST.

Build's own five "cheapest re-runs" all read the saved table, so they could not be run (see 7b). These five are mine. They check behaviours that do not need the table. The code is mine, not Build's, so a HELD here means "a different program on a different page agrees", not "Build's program repeats".

| # | Re-ran | Build's claim | My result | Verdict |
|---|---|---|---|---|
| R1 | Row 8 | Modal detector is real: exposed accessibility names fall from 63 to 10 while the dialog is open | Named, non-ignored nodes: 89 closed, 6 open (down 93.3%). Nodes in the whole tree: 143 closed, 30 open | HELD for the direction. Counts differ because the page differs |
| R2 | Row 5 and item 5 | Cost order: hit test and OCR are the slow sources. Medians (ms): snapshot 2.6, accessibility 5.5, hit grid 1318.7, screenshot 50.4, viewport OCR 458.1, canvas OCR 34.5, PDF 8.7 | Medians (ms): snapshot 2.4, accessibility 6.9, hit grid 614.2 (2,560 cells), screenshot 34.1, viewport OCR 337.3, canvas OCR 149.2, PDF 25.0 | HELD for the order. Numbers differ up to 4×. The canvas OCR is 4× slower here because the command line starts a new process each time |
| R3 | Item 5 | The page notices nothing from capture calls. Print events only on the PDF load. `navigator.webdriver` is true | After snapshot, accessibility, 640 hits, one screenshot: every counter 0, no new globals. After one `printToPDF`: `beforeprint` 1, `afterprint` 1, `mediaChange` 2. `navigator.webdriver` true | HELD |
| R4 | Row 1 (which texts) | The tree drops aria-hidden, inert and canvas words and still exposes white-on-white, the clipped scroll row and off-screen text | Exposed: white-on-white, transparent ink, off-screen text, scroll line 11, closed-shadow button. Not exposed: aria-hidden label, inert button, display:none panel, canvas words | HELD. The 14% miss rate was not re-run |
| R5 | Row 13 | Fresh captures of F1 with animations frozen give one vote signature | Five fresh loads, 31 controls, four sources (markup, layout, accessibility, hit). One signature, `c83cf48bbd3d`, on all five | HELD, with my four sources, not Build's six |

### R1. Accessibility names, dialog closed and open

Code (`r1-axnames.mjs`; it imports `lib.mjs`, which opens F1, types the test's values and freezes animations):

```js
// S1 R1: exposed accessibility names with the dialog closed and open (Build: 63 -> 10 on its notebook).
import { open, axNames } from './lib.mjs';
const { browser, page, cdp } = await open();
await page.evaluate(() => document.getElementById('pop').hidePopover());
const closed = await axNames(cdp);
await page.evaluate(() => document.getElementById('dlg').showModal());
const opened = await axNames(cdp);
console.log(JSON.stringify({ closed: { total: closed.total, ignored: closed.ignored, named: closed.named }, open: { total: opened.total, ignored: opened.ignored, named: opened.named }, dropPercent: +(100 * (1 - opened.named / closed.named)).toFixed(1), namesWhileOpen: opened.names }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"closed":{"total":143,"ignored":12,"named":89},"open":{"total":30,"ignored":22,"named":6},"dropPercent":93.3,"namesWhileOpen":["Lab f1","OK","Are you sure?","OK","Are you sure?","OK"]}
browser 156.0.8078.47
```

Verdict: HELD. Build's 63 to 10 is a drop of 84%. Mine is 89 to 6, a drop of 93%. The six names left while the dialog is open are the lab title, the dialog text and its OK button.

### R2. What each source costs

Code (`r2-timings.mjs`). Five fresh page loads. OCR runs the `tesseract` command line with `TESSDATA_PREFIX` set:

```js
// S1 R2: capture source costs on F1, five fresh loads, 1280x800. OCR uses the tesseract command line, not tesseract.js.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, med } from './lib.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const t = { snapshot: [], ax: [], hitGrid: [], screenshot: [], viewportOCR: [], canvasOCR: [], pdf: [] };
const tess = (file, psm) => execFileSync('tesseract', [file, '-', '--psm', String(psm)], { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, TESSDATA_PREFIX: '/home/box/.local/share/tessdata' } }).toString().trim();
let canvasText = '';
for (let i = 0; i < 5; i++) {
  const { page, cdp, ctx } = await open({ browser });
  await page.evaluate(() => document.getElementById('pop').hidePopover());
  let a = performance.now(); await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includeDOMRects: true }); t.snapshot.push(performance.now() - a);
  a = performance.now(); await cdp.send('Accessibility.getFullAXTree'); t.ax.push(performance.now() - a);
  a = performance.now(); let n = 0;
  for (let y = 0; y < 800; y += 20) for (let x = 0; x < 1280; x += 20) { try { await cdp.send('DOM.getNodeForLocation', { x, y }); } catch {} n++; }
  t.hitGrid.push(performance.now() - a);
  a = performance.now(); const shot = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'); t.screenshot.push(performance.now() - a);
  writeFileSync('/tmp/s1-view.png', shot);
  a = performance.now(); tess('/tmp/s1-view.png', 3); t.viewportOCR.push(performance.now() - a);
  const r = await page.evaluate(() => { const b = document.getElementById('cv2').getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
  const clip = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 2 } })).data, 'base64');
  writeFileSync('/tmp/s1-clip.png', clip);
  a = performance.now(); canvasText = tess('/tmp/s1-clip.png', 7); t.canvasOCR.push(performance.now() - a);
  a = performance.now(); await cdp.send('Page.printToPDF', { printBackground: true }); t.pdf.push(performance.now() - a);
  if (i === 0) t.hitCells = n;
  await ctx.close();
}
const out = { hitCells: t.hitCells, canvasText };
for (const k of Object.keys(t)) if (Array.isArray(t[k])) out[k] = med(t[k]);
console.log(JSON.stringify(out, null, 1));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{
 "hitCells": 2560,
 "canvasText": "CANVAS TOTAL 42",
 "snapshot": {
  "median": 2.4,
  "min": 1.9,
  "max": 3
 },
 "ax": {
  "median": 6.9,
  "min": 5.5,
  "max": 11.8
 },
 "hitGrid": {
  "median": 614.2,
  "min": 579.4,
  "max": 805.2
 },
 "screenshot": {
  "median": 34.1,
  "min": 26.9,
  "max": 44.7
 },
 "viewportOCR": {
  "median": 337.3,
  "min": 333.7,
  "max": 340.5
 },
 "canvasOCR": {
  "median": 149.2,
  "min": 137,
  "max": 177.6
 },
 "pdf": {
  "median": 25,
  "min": 24.7,
  "max": 31
 }
}
browser 156.0.8078.47
```

Verdict: HELD for the order. The hit grid is the slowest call by far, then viewport OCR, then everything else is under 150 ms. The ratio between sources is the same. The absolute numbers differ, and Build's page is a different page.

### R3. What the page notices

Code (`r3-notice.mjs`):

```js
// S1 R3: what the page notices. Capture calls with animations frozen, then printToPDF.
import { open } from './lib.mjs';
const { browser, page, cdp } = await open();
await page.evaluate(() => { document.getElementById('pop').hidePopover(); window.__resetSeen(); });
const webdriver = await page.evaluate(() => navigator.webdriver);
await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includeDOMRects: true });
await cdp.send('Accessibility.getFullAXTree');
for (let y = 0; y < 800; y += 40) for (let x = 0; x < 1280; x += 40) { try { await cdp.send('DOM.getNodeForLocation', { x, y }); } catch {} }
await cdp.send('Page.captureScreenshot', { format: 'png' });
const afterCaptures = await page.evaluate(() => ({ ...window.__seen, newGlobals: window.__newGlobals() }));
await cdp.send('Page.printToPDF', { printBackground: true });
await page.waitForTimeout(200);
const afterPdf = await page.evaluate(() => window.__seen);
console.log(JSON.stringify({ webdriver, afterCaptures, afterPdf }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"webdriver":true,"afterCaptures":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0,"newGlobals":[]},"afterPdf":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":1,"afterprint":1,"mediaChange":2}}
browser 156.0.8078.47
```

Verdict: HELD.

### R4. Which known texts the accessibility tree exposes

Code (`r4-axtokens.mjs`):

```js
// S1 R4: which known texts does the accessibility tree expose? (white-on-white, aria-hidden, inert, canvas, clipped, off screen)
import { open, axNames } from './lib.mjs';
const { browser, page, cdp } = await open();
await page.evaluate(() => document.getElementById('pop').hidePopover());
const { names } = await axNames(cdp);
const text = names.join(' | ');
const tokens = { 'Ghostwhite secret (white on white)': 'Ghostwhite', 'Clearink note (transparent ink)': 'Clearink', 'Decorative label (aria-hidden)': 'Decorative label', 'Inert action (inert button)': 'Inert action', 'Closed shadow action (closed shadow root)': 'Closed shadow', 'Bottom text far below the fold (off screen)': 'Bottom text', 'Scroll line 11 (scrolled out of its box)': 'Scroll line 11', 'Hidden panel text (display:none)': 'Hidden panel', 'CANVAS TOTAL 42 (canvas ink)': 'CANVAS' };
const res = {};
for (const [k, v] of Object.entries(tokens)) res[k] = text.includes(v);
console.log(JSON.stringify(res, null, 1));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{
 "Ghostwhite secret (white on white)": true,
 "Clearink note (transparent ink)": true,
 "Decorative label (aria-hidden)": false,
 "Inert action (inert button)": false,
 "Closed shadow action (closed shadow root)": true,
 "Bottom text far below the fold (off screen)": true,
 "Scroll line 11 (scrolled out of its box)": true,
 "Hidden panel text (display:none)": false,
 "CANVAS TOTAL 42 (canvas ink)": false
}
browser 156.0.8078.47
```

Verdict: HELD. The tree exposed the closed-shadow button. Build's claim was about markup, not the tree, so this does not contradict it.

### R5. Do four cheap sources vote the same on fresh loads?

Code (`r5-signature.mjs`). `data-truth` is read only to pick the list of controls. No vote reads it.

```js
// S1 R5: do four cheap sources vote the same on five fresh loads of F1 with animations frozen?
// Sources: markup (element exists), layout (non-empty box in the snapshot), accessibility (non-ignored node), hit (centre hit is the element or inside it).
// data-truth is read only to pick the list of controls (scorer side). No vote reads it.
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { open } from './lib.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const sigs = [];
for (let run = 0; run < 5; run++) {
  const { page, cdp, ctx } = await open({ browser });
  await page.evaluate(() => document.getElementById('pop').hidePopover());
  const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: false });
  const ids = []; const walk = (n) => { const a = n.attributes || []; const i = a.indexOf('data-truth'); if (i >= 0) ids.push([a[i + 1], n.backendNodeId, n.nodeId]); (n.children || []).forEach(walk); };
  walk(doc.root);
  const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includeDOMRects: true });
  const d = snap.documents[0]; const idxByBackend = new Map(d.nodes.backendNodeId.map((b, i) => [b, i]));
  const layoutOf = new Map(d.layout.nodeIndex.map((ni, j) => [ni, d.layout.bounds[j]]));
  const ax = await cdp.send('Accessibility.getFullAXTree');
  const axSet = new Set(ax.nodes.filter((n) => !n.ignored && n.backendDOMNodeId).map((n) => n.backendDOMNodeId));
  const rows = [];
  for (const [key, backend] of ids) {
    const ni = idxByBackend.get(backend); const b = layoutOf.get(ni);
    const layout = !!b && b[2] > 0 && b[3] > 0;
    let hitSelf = false;
    if (layout) {
      const cx = Math.round(b[0] + b[2] / 2), cy = Math.round(b[1] + b[3] / 2);
      try {
        const h = await cdp.send('DOM.getNodeForLocation', { x: cx, y: cy });
        let i = idxByBackend.get(h.backendNodeId); while (i >= 0 && i !== ni) i = d.nodes.parentIndex[i];
        hitSelf = i === ni;
      } catch {}
    }
    rows.push(`${key}:${1}${layout ? 1 : 0}${axSet.has(backend) ? 1 : 0}${hitSelf ? 1 : 0}`);
  }
  const sig = createHash('sha256').update(rows.join(',')).digest('hex').slice(0, 12);
  sigs.push({ run: run + 1, controls: rows.length, signature: sig });
  if (run === 0) console.log('votes (markup,layout,ax,hit):', rows.join(' '));
  await ctx.close();
}
console.log(JSON.stringify({ signatures: sigs, distinct: new Set(sigs.map((s) => s.signature)).size }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
votes (markup,layout,ax,hit): hdr:1111 anim:1111 under:1111 glass:1110 name:1111 agree:1111 size:1111 host:1111 canvas:1111 ah:1101 ghost:1111 clear:1101 nodisp:1000 inert:1100 inertbtn:1100 det:1111 scrollbox:1111 vlist:1111 row-a:1111 edit-a:1111 row-b:1111 edit-b:1111 row-c:1111 edit-c:1111 save:1111 dlg:1000 dlg-ok:1000 pop:1000 pop-btn:1000 cv:1110 bottom:1110
{"signatures":[{"run":1,"controls":31,"signature":"c83cf48bbd3d"},{"run":2,"controls":31,"signature":"c83cf48bbd3d"},{"run":3,"controls":31,"signature":"c83cf48bbd3d"},{"run":4,"controls":31,"signature":"c83cf48bbd3d"},{"run":5,"controls":31,"signature":"c83cf48bbd3d"}],"distinct":1}
browser 156.0.8078.47
```

Verdict: HELD. The votes show the same pattern Build describes. Glass, the display:none panel, aria-hidden and the dialog and popover content (closed here) differ by source. A vote of `1000` means the element is in the markup and nothing else sees it.

Common library for R1–R5 (`lib.mjs`):

```js
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
export async function open(opts = {}) {
  const browser = opts.browser || await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(OBSERVER);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Animation.enable');
  await page.goto('http://127.0.0.1:8801/' + (opts.path || 'f1'), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
  await page.fill('#name', 'Ada Lovelace'); await page.check('#agree'); await page.selectOption('#size', 'Large');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await cdp.send('DOM.enable'); await cdp.send('DOM.getDocument', { depth: 0 });
  return { browser, ctx, page, cdp };
}
export const med = (xs) => { const t = [...xs].sort((a, b) => a - b); return { median: +t[Math.floor(t.length / 2)].toFixed(1), min: +t[0].toFixed(1), max: +t[t.length - 1].toFixed(1) }; };
export async function axNames(cdp) {
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const named = nodes.filter((n) => !n.ignored && n.name && n.name.value && String(n.name.value).trim());
  return { total: nodes.length, ignored: nodes.filter((n) => n.ignored).length, named: named.length, names: named.map((n) => String(n.name.value)), nodes };
}
```

### 7b. Build's own list of cheapest re-runs

These read the saved table, which was not supplied. Not run.

All five read the saved table. No browser.

1. Hand rules on the 97 rows: accuracy 0.938144, Brier 0.127472. `node lab/loop2.mjs` prints `handMatches: true`.
2. Conditioned Dempster–Shafer: accuracy 0.938144, Brier 0.102566, high bin n=90, confidence 0.983763, accuracy 0.955556.
3. Posterior 0.90 visibility plan: 3.103093 sources, binary accuracy 0.938144 versus full 0.958763, expensive calls 6.
4. Pattern-table leave-one-out accuracy 0.969072, against depth-1 leave-one-out 0.835052.
5. The 0.70 plan’s failure: binary accuracy 0.721649 with 2.103093 sources and zero expensive calls.

## 8. Open questions

From Build:

- Why does conditioning improve Brier while the top bin still claims about 0.996 and hits 0.957? Sharper and more often right is not the same as calibrated.
- The modal-and-hit stratum has three rows. A larger table might move the conditioned Brier back toward the rules.
- The pattern table wins here, including two patterns of size 2 that the hand rules miss. That can be memorising this fixture. It has not been tried on controls that were not built to disagree.
- Loop 1 had two vote signatures across five runs of three states. Five fresh runs of F1 closed had one signature and a zero rate delta. Which state produced the second loop 1 signature is still open. This run did not isolate it.
- Glass, inert, and canvas are visible and not the top hit. A covering bit that forces hidden is the wrong repair. A label for “painted, not the hit target” was not tested.
- Name early-stopping was scored with `nameOk`, not by comparing a newly emitted string. A rescore on stored OCR text was not done because those strings were not kept.

From my cross-check:

- Can Build save the 97-row table and the `lab/*.mjs` programs? Without them, no Brier score or accuracy can be checked by anyone else.
- Do the conditioned rules and the bit-pattern table hold on controls that were not built to disagree? Build asks the same question.
- Does the accessibility-tree drop under a modal (84% for Build, 93% for me) depend on the page? Session 2 saw 147 to 30 nodes on F1.
- Row 13 says "one vote signature across five runs". The same section says the five runs' per-control votes were not written to disk. What the table rests on is an in-memory comparison. My R5 gives the same kind of result with other sources, but it is not a check of Build's votes.

## 9. Cross-check against Build's reports

What the files are:

- `r3-1-heavy.md`: Heavy's plan.
- `r3-1-build.md` (2,707 chars): short prose with the headline numbers and a table of miss rates. It has no code and no raw output. Its numbers match the merged file.
- `r3-1-heavy2.md`: Heavy's reflection and the loop 2 prompt for Build.
- `r3-1-build2.md` (loop 2): the full report.
- `r3-1-final.md`: Heavy's merge. It differs from `r3-1-build2.md` only in trailing spaces and blank lines (5 lines).

So Heavy added no results. I checked every number with a decimal point or four digits in the merged file. All 129 are in Build's files. I found no invented number.

Citations: none outside the session. Licences checked on npm: tesseract.js 5.1.1 Apache-2.0, pdfjs-dist 4.10.38 Apache-2.0.

Flags:

1. **No code.** Only a five-line `isCovered` function is supplied. The rest is named programs. So all 13 rows are UNVERIFIED, and I could not re-run any of Build's statistics.
2. **The table cannot be rebuilt from the fixtures.** The mixes use names such as `scroll-c`, `opt-alpha`, `vrow-29`, `pop-body`, `cv`, `below`, `none`, and a `00:01.20` timer. None is a `data-truth` key of the round 3 fixtures. 97 rows is 32 closed, 33 open and 32 F3 controls, which suggests Build built its own page or its own list on top of F1 and F3. Neither was supplied.
3. **Build corrected its own draft.** The environment cells were not unknown. The claim that the fusion numbers could not be checked was wrong. Dempster–Shafer's Brier is 0.186673, not a different number. Item 5 did not run `pdftotext`. These are disclosed in the file.
4. **The "recompute matched exactly" claim** (`handMatches`, `bayesMatches`, `dsMatches` all true) comes with output but no code. UNVERIFIED.
5. **Row 13 and item 5.** The table says one vote signature across 5 runs. The text says the five runs' votes were not saved, and the empty vote diff comes from a sixth capture. Soft inconsistency. Disclosed by Build.
6. **The loop 2 "closed state" rates (item 5) are not comparable with the 97-row rates.** Build says so. For example markup false-visible is 0.333 closed and 0.566 on the mix.
7. **Different browser build.** Build used the headless shell build of Chrome 156.0.8078.4. I used full Chrome 156.0.8078.47. Cost numbers belong to the machine and build.
8. **Calibration claims** (Bayes says about 98% and is right 91%) are inside the same table. UNVERIFIED.

## Ledger links

Entries in `docs/research/composite-findings-ledger.md`.

- **M20** (an evidence matrix tells apart visibility levels): S1's cost-ordered plan and hand rules are a different, cheaper way to the same end. They do not contradict M20. Grok-only.
- **G23** (sources disagree, and the disagreement is data): S1's table of per-source misses agrees in kind. R4 reproduces which texts the tree keeps and drops. HELD.
- **G42** (the cheapest three sources cannot separate four tokens): S1 agrees. No single source is above 0.86 three-way accuracy in Build's table. UNVERIFIED.
- **G4** (a modal backdrop is not in DOMSnapshot): R1 agrees from the other side. Under the modal the tree collapses from 89 to 6 named nodes.
- **M19** (white-on-white and transparent text are found from one snapshot): not tested here. R4 shows the tree also exposes them.
- New, no ledger entry: the Brier comparison (hand rules 0.127, Bayes 0.190, Dempster–Shafer 0.187), the cost-ordered early stop (3.1 sources, expensive calls 194 to 6), the bit-pattern table (94 of 97). All Grok-only.
