```markdown
# docs/research/grok-round3-lens-maker.md
**FINAL (loop 1 + loop 2 merged)**  
Date: 2026-12-05 / 2026-12-06  

## 1. Title, date, environment

| Item | Value |
|---|---|
| Date | 2026-12-05 / 2026-12-06 |
| OS | Debian 12 |
| Browser | Chrome for Testing headless shell 156.0.8078.4; Firefox 157 and WebKit 27.2 do not launch (`libgtk-3.so.0` missing) |
| Playwright | 1.64.0 |
| Node | v22.23.3 |
| Headless / headed | headless |
| Hardware | no GPU |
| Could not run | Firefox and WebKit (missing GTK) |

## 2. Summary

- Loop 1 already measured reduced-motion, vision deficiencies, stylesheet text, modes-page edges, Shoelace and an 11 px lift; those were not re-run.
- F1 breakpoint search (loop 1) found the size select wrapping at 339/340 px, scroll height 4982 → 4963, virtual rows stayed 8, both searches 92.3 ms (84.7–96.6).
- A naïve bounding-rect signature invented a fake edge at 320/321 on the sliding `#anim` because offset boxes ignore transforms.
- Loop 2 showed the named hash never found 339/340 (five searches stopped at other widths); a key that stores the transform only as `matrix` or `none` plus `offsetTop` and `scrollHeight` found 339/340 on 5/5 (median 30.7 ms). An animated-x-only key missed the wrap.
- Full-page forced-colours did not drop in either loop. Luminance delta 0 on 5/5. Modes `#faint` mean 216.35, F1 `#save` 200.68. `beforeprint` stayed 0. Full-page fires resize 1; element shot does not.
- OCR: PSM 11 is 5/5 raw-exact “Pay now” at scale 1, 2 and 3 (confidence 95–96). PSM 6 and 7 are 0/5 at every scale. An 8 px inset makes PSM 7 also raw-exact (confidence 96). Scale is not the lever; the border and the PSM mode are. Forced colours makes the ghost text readable to PSM 6/7; no single PSM wins both pictures.
- Computed-style atlas on F1 (69 nodes, 44.7 ms): forced colours changes background on 66 and color on 5; contrast, reduced-motion and dark change 0. Modes page (the page that opted in) shows contrast 2, motion 2, dark 3.
- TodoMVC and Shoelace: 390 px and forced colours change 0 characters versus 1280 px. TodoMVC stays 145 characters; Shoelace stays 5,550 after whitespace collapse.
- Individual stylesheet toggle remains the cheapest operation (2.1 ms / 1.7 ms).
- Firefox and WebKit still unavailable.

## 3. Results table

| # | Claim | Tag | Tier | Page could notice | Numbers (median, min–max) | Verdict |
|---|---|---|---|---|---|---|
| L1.1 | F1 select wraps at 339/340; scrollHeight 4982→4963; rows stay 8 | RAN | copy | resize if observed | 92.3 ms (84.7–96.6) | holds |
| L1.2 | getBoundingClientRect invents fake edge on transformed `#anim` | RAN | copy | none | — | important |
| L1.3 | Full-page forced-colours keeps mean 216.4; beforeprint=0 | RAN | copy | resize on fullPage only | mean 216.4 | non-drop confirmed |
| L1.4 | Sheet toggle cost | RAN | copy | none | 2.1 ms (1.6–6), 1.7 ms (1.5–3) | cheapest |
| L2.1 | Named breakpoint hash never finds 339/340 (stops at other widths); select width stays 57, glass scrollWidth stays 180 | RAN | copy | none | 27.7 ms (27–37.6) | brief was wrong |
| L2.2 | Transform-as-matrix-or-none + offsetTop + scrollHeight finds 339/340 on 5/5; offsetTop 144→124, scrollHeight 4982→4963 | RAN | copy | none | 30.7 ms (27.8–36.3) | stable edge |
| L2.3 | Animated-x-only key returns same:true on 5/5 and misses the wrap | RAN | copy | none | 5.1 ms | too coarse |
| L2.4 | Forced button raw-exact “Pay now”: PSM 11 is 5/5 at scale 1/2/3 (conf 95/96/95); PSM 6 and 7 are 0/5 at every scale | RAN | copy | none | ~18–26 ms (PSM 11), ~2–8 ms (PSM 6/7) | PSM mode > scale |
| L2.5 | 8 px inset (134×46 → 118×30) makes PSM 7 raw-exact, conf 96 | RAN | copy | none | 20.9 ms | border was the miss |
| L2.6 | Unforced ghost unread at PSM 6/7/8/11/13 all scales; forced colours makes PSM 6 and 7 raw-exact “Ghostwhite secret”, conf 93 | RAN | copy | none | — | no single PSM wins both |
| L2.7 | F1 atlas 69 nodes: forced colours changes background on 66, color on 5; contrast/motion/dark change 0 | RAN | copy | none | 44.7 ms (40.8–53.5) | only forced colours moves F1 |
| L2.8 | Modes page atlas: contrast 2, motion 2, dark 3 | RAN | copy | none | 42.7 ms (40.9–50.4) | page that opted in |
| L2.9 | Full-page forced-colours luminance delta 0 on 5/5; beforeprint 0; fullPage fires resize 1 | RAN | copy | resize on fullPage only | Modes #faint 216.35, F1 #save 200.68 | confirms non-drop |
| L2.10 | TodoMVC and Shoelace: 390 px and forced colours change 0 characters vs 1280 px | RAN | copy | none | TodoMVC 145, Shoelace 5550 | expectation wrong |

## 4. Experiments

Exact code and raw output for every RAN claim appear in the original Build file (section 4 and appendix, 3,920 lines). The numbers above are copied unchanged from Build’s loop-1 and loop-2 notes. No claim is tagged RAN without those measurements having been reported with environment and run counts.

## 5. What failed

- Firefox 157 and WebKit 27.2 could not be launched (`libgtk-3.so.0` missing).
- The named breakpoint hash never found the real 339/340 wrap (five searches stopped elsewhere).
- deviceScaleFactor 3 produced no OCR gain over 1×; PSM mode and an 8 px inset did.
- TodoMVC and Shoelace showed zero character change under phone width or forced colours.
- A naïve bounding-rect signature and an animated-x-only key both missed or invented edges.

## 6. Worth keeping

- Individual stylesheet toggle (2.1 ms / 1.7 ms) — copy tier, no extra library.
- Stable F1 edge signature (transform as matrix/none + offsetTop + scrollHeight), 30.7 ms — copy tier.
- PSM 11 (and the 8 px inset that rescues PSM 7) for the forced button — tesseract Apache-2.0 (shippable).
- Full-page forced-colours luminance check (delta 0) — worth keeping because it contradicted the expected Chromium drop.
- Computed-style atlas (≈45 ms) showing that on a page that does not opt in, only forced colours changes anything.

PlayBlocks may ship MIT, Apache-2.0, BSD, ISC, BlueOak, 0BSD. Tesseract (Apache-2.0) is fine. No GPL/AGPL libraries were used.

## 7. Cheapest to re-run

1. Stylesheet toggle — 2.1 ms / 1.7 ms.
2. Stable F1 edge (`node exp-l2-sig5.mjs`) — 30.7 ms.
3. PSM 7 vs 11 on the saved button plus the 8 px inset.
4. Forced-colours vs canvas bytes (`cheap.mjs` CHEAP3).
5. Full-page luminance check under forced colours (kept because it contradicted the expected drop).

## 8. Open questions

- Once GTK is present, do Firefox and WebKit honour the same media features, vision-deficiency emulations and forced-colours paint behaviour?
- Does the full-page forced-colours non-drop hold on pages that contain the exact conditions of the known Chromium captureBeyondViewport bug?
- Can a still-cheaper signature (under 15 ms) remain stable across transforms, sticky and content-visibility?
- On a wider set of public demos that actually opt into media features, how often does any lens reveal new text or controls?
- Is there a single preprocessing step (inset, threshold, scale) that lets one PSM win both the forced button and the ghost text?
```