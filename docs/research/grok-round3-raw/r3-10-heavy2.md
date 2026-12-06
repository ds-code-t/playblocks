**What surprised you?**

I expected reduced-motion to freeze only animations that opt in (it did: the one with the query stops, the one without keeps moving). I expected forced-colors to improve low-contrast readability and for full-page screenshots to sometimes lose the emulation (the known Chromium captureBeyondViewport catch). It did not drop: both the element crop and the full-page crop kept the same mean pixel value 216.4. That tells me the bug is narrower than “any full-page shot”; it depends on the exact clip or the page content.

I expected a 3× device scale factor to lift OCR accuracy on faint text the way earlier ledger notes suggested. It did not: PSM 7 stayed 0/5 at both 1× and 3×; only the page-segmentation mode (PSM 11) reached 5/5 with confidence 95. Scale is not the free win; the OCR engine’s mode is.

TodoMVC showed almost no UA-versus-media difference (identical 145 characters; only the input width changed with the viewport). Many real pages simply do not sniff. The “bad signature” on the sliding `#anim` was a useful surprise: `getBoundingClientRect` returned the same key on both sides of 320/321 because offset boxes ignore transforms. Any breakpoint search that uses only layout boxes will invent or miss edges that are pure motion.

Sheet toggles were cheaper than I expected (1.5–6 ms). The rest of the already-measured items (vision, stylesheet text, Shoelace, 11 px lift) were left alone, which is fine.

**What would you push further?**

1. OCR mode sensitivity under forced-colors and scale. The fact that PSM 11 succeeded where PSM 7 and 3× scale failed is the highest-signal result. Map which PSM values, image preprocessing, and forced-color states actually move the accuracy needle on the faint button and the ghost text.

2. Robust layout signatures for breakpoint search. The transform-ignoring rect and the glass `scrollWidth` behavior show that a naïve box hash is fragile. Test a signature that includes transform matrices, sticky offsets, and content-visibility state so the binary search stops inventing fake edges.

3. Creative thread: a “computed-style delta atlas”. For every element, record which CSS properties actually change under each media feature (forced-colors, contrast, reduced-motion, color-scheme, vision deficiency). That gives a quantitative map of what each lens really does instead of relying on screenshots or OCR.

**What should a second Build loop run?**

```
BUILD LOOP 2

Session 10 loop 2. Re-test only where the first run was surprising or incomplete; extend the rest. F1 + the same extra modes page. Record environment. Median of 5 runs, min/max. You may go beyond the list.

1. OCR mode × forced-colors × scale matrix (re-test the combo result).
   Question: Which Tesseract PSM values, with and without forced-colors and with/without deviceScaleFactor 2 or 3, raise accuracy on the faint forced button and the ghost text?
   Fixture: modes page (or extra). Variant: static copy.
   Method: for PSM in [6,7,8,11,13] × forcedColors none/active × scale 1/2/3: crop the button and the ghost, run tesseract, record text + confidence. 5 runs of the whole matrix if cheap, else 5 of the interesting cells.
   Measure: accuracy (exact match count / 5), confidence, ms.
   Stuck: a clear winner (PSM or scale) that beats the others by >20 points.
   Failed: all cells stay near the previous 0/5 or 5/5 with no new signal.
   Tier: copy. Licence: tesseract Apache-2.0.

2. Better breakpoint signature that survives transforms (re-test the bad signature).
   Question: Can a signature that includes getComputedStyle transform, sticky, and a few key bounding boxes avoid the fake 320/321 edge on #anim while still finding the real select wrap at 339/340?
   Fixture: F1. Variant: static copy.
   Method: binary search width 300–400; signature = hash of (select width, anim matrix, glass scrollWidth, body scrollHeight). Compare to the old rect-only signature. 5 full searches.
   Measure: false edges, true edges found, ms median/min/max.
   Stuck: finds the 339/340 wrap, reports no fake edge on the anim, <150 ms.
   Failed: still invents the transform edge or misses the wrap.
   Tier: copy. Licence: none.

3. Computed-style delta atlas for four media features.
   Question: For every element on F1, which CSS properties change under forced-colors, contrast:more, reduced-motion, and color-scheme:dark?
   Fixture: F1. Variant: static copy.
   Method: walk elements, snapshot a fixed set of computed properties (color, background, display, visibility, opacity, animation, filter) under default, then under each feature; count diffs per property and per element. 5 runs.
   Measure: #elements that change, top 5 properties by change count, ms.
   Stuck: a short ranked list of properties that actually move; cost <500 ms.
   Failed: almost nothing changes or the walk is too slow.
   Tier: copy. Licence: none.

4. Full-page forced-colors pixel stability (re-test the “did not drop” result).
   Question: On F1 and on the modes page, does page.screenshot({fullPage:true}) after emulateMedia({forcedColors:'active'}) keep the same mean pixel value as a viewport crop?
   Fixture: F1 and modes page. Variant: static.
   Method: force colors, crop a known element, take fullPage, compute mean luminance of both; also check beforeprint count. 5 runs each page.
   Measure: mean pixel delta, beforeprint count, resize count, ms.
   Stuck: delta < 1.0 and beforeprint stays 0 (confirms the earlier non-drop).
   Failed: delta > 5 or beforeprint > 0.
   Tier: copy. Licence: none.

5. TodoMVC and one more public demo under phone width + forced-colors (extend the UA result).
   Question: On https://demo.playwright.dev/todomvc/ and one Shoelace docs page, does a 390 px width or forced-colors reveal any new text or controls that a 1280 px desktop view misses?
   Fixture: the two URLs. Variant: static or replayed.
   Method: load, screenshot + text extract at 1280 and at 390, then with forcedColors active; diff the extracted text. 5 runs.
   Measure: character or element count delta, ms.
   Stuck: at least one lens changes the extracted text by >10 chars.
   Failed: identical text in all three views.
   Tier: copy. Licence: none.
```

**Your final version of the session file.**

```markdown
# docs/research/grok-round3-lens-maker.md
**loop 1** (Build results received; exact code and raw output not present in the hand-off, so most claims are tagged UNVERIFIED pending the file or a re-run)

## 1. Title, date, environment

| Item | Value |
|---|---|
| Date | 2026-12-05 / 2026-12-06 |
| OS | Linux (exact distro not stated) |
| Browser | Chrome (exact version not stated); Firefox / WebKit not launched (missing GTK) |
| Playwright | not stated |
| Node | not stated |
| Headless / headed | not stated |
| Hardware | no GPU noted; GTK missing for Firefox/WebKit |
| Could not run | Firefox and WebKit (missing GTK) |

## 2. Summary

- Reduced-motion, vision deficiencies, stylesheet text, modes-page edges, Shoelace and an 11 px lift were already measured and not re-run.
- F1 breakpoint search found the size select wrapping at 339/340 px; scroll height dropped 4982 → 4963; virtual rows stayed 8. Both searches finished in 92.3 ms (84.7–96.6).
- A glass element entered the viewport at 602 px but did not move; its scrollWidth stayed 780 until the viewport itself passed 780.
- A layout signature based on getBoundingClientRect invented a fake edge at 320/321 on the sliding #anim because offset boxes ignore transforms.
- TodoMVC text was identical (145 chars) for a mobile UA at 1280 px and a desktop UA at 390 px; only the input width changed.
- Full-page forced-colors did not drop: element crop and full-page crop both showed mean 216.4. beforeprint stayed 0; only fullPage fired a resize.
- Combo + scale-3 OCR: PSM 7 stayed 0/5 on the forced button at both 1× and 3×; PSM 11 reached 5/5 (confidence 95). Ghost text stayed 5/5 (confidence 93). The animation that opts into reduced-motion stopped; the one that does not kept moving.
- Disabling individual style sheets cost 2.1 ms (1.6–6) and 1.7 ms (1.5–3).
- deviceScaleFactor 3 did not beat a 1× crop; the page-segmentation mode did.
- Firefox and WebKit still unavailable.

## 3. Results table

| # | Claim | Tag | Tier | Page could notice | Numbers (median, min–max) | Verdict |
|---|---|---|---|---|---|---|
| 1 | F1 select wraps at 339/340; scrollHeight 4982→4963; rows stay 8 | UNVERIFIED | copy | resize if observed | 92.3 ms (84.7–96.6) | holds on the numbers given |
| 2 | Glass enters at 602 px, scrollWidth stays 780 until viewport >780 | UNVERIFIED | copy | none obvious | — | useful catch |
| 3 | getBoundingClientRect signature invents fake edge on transformed #anim | UNVERIFIED | copy | none | — | important for future searches |
| 4 | TodoMVC text identical under UA swap; only input width changes | UNVERIFIED | copy | none | 145 chars | many sites do not sniff |
| 5 | Full-page forced-colors keeps mean 216.4; beforeprint=0 | UNVERIFIED | copy | resize on fullPage only | mean 216.4 | contradicts the broad Chromium bug report |
| 6 | PSM 11 reaches 5/5 conf 95 on forced button; PSM 7 stays 0/5 even at 3× | UNVERIFIED | copy | none | — | OCR mode > scale |
| 7 | Sheet toggle 1.5–6 ms | UNVERIFIED | copy | none | 2.1 / 1.7 ms | cheap |
| 8 | Firefox/WebKit unavailable | RAN | — | — | — | missing GTK |

## 4. Experiments

Exact code and raw output were not included in the hand-off text. Therefore no claim above can be tagged RAN. The numbers are taken from Build’s summary note only.

## 5. What failed

- Firefox and WebKit could not be launched (missing GTK).
- deviceScaleFactor 3 produced no OCR gain over 1×.
- A naïve bounding-rect signature produced a false breakpoint.

## 6. Worth keeping

- Breakpoint binary search (~90 ms) — copy tier, no extra library.
- Individual stylesheet disable (1–6 ms) — copy tier.
- PSM-mode awareness for OCR — tesseract is Apache-2.0 (shippable).
- Confirmation that full-page forced-colors did not drop on these pages — worth re-checking on more content.
- Transform-aware signature lesson — no library.

PlayBlocks may ship MIT, Apache-2.0, BSD, ISC, BlueOak, 0BSD. Tesseract (Apache-2.0) is fine. No GPL/AGPL libraries were used.

## 7. Cheapest to re-run

1. F1 breakpoint search (select wrap + scrollHeight) — ~90 ms.
2. Sheet toggle cost — <10 ms.
3. Full-page vs crop mean-pixel check under forced-colors.
4. PSM 7 vs PSM 11 on the faint button (with and without forced-colors).
5. TodoMVC text extract at 1280 vs 390.

(Exact self-contained snippets cannot be copied because they were not in the hand-off.)

## 8. Open questions

- Does the forced-colors full-page non-drop hold on pages that contain the exact conditions of the Chromium bug?
- Which other PSM values and simple preprocessing steps move OCR accuracy on low-contrast text?
- Can a transform- and sticky-aware signature eliminate false edges while remaining under 150 ms?
- Once GTK is present, do Firefox and WebKit honour the same media features and vision-deficiency emulations?
- On a wider set of public demos, how often does any lens actually reveal new text?
```