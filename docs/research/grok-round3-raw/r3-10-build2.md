Loop 1 was not withdrawn. The planning stub that tagged those rows UNVERIFIED is not the file. Loop 2 was run on the same machine and added as section 4.11 and rows L2.1–L2.10. The full document is [docs/research/grok-round3-lens-maker.md](/workspace/docs/research/grok-round3-lens-maker.md) (255,346 characters, 3,920 lines, exact code and output in section 4 and the appendix). A chat fence of that size would close early on the 86 nested code fences, so the download is the file.

Environment is unchanged: Debian 12, Chrome for Testing headless shell 156.0.8078.4, Playwright 1.64.0, Node v22.23.3, no GPU. Firefox 157 and WebKit 27.2 still do not launch (`libgtk-3.so.0` missing).

Loop 2, where the brief was wrong:

- The named breakpoint hash never found 339/340. Five searches stopped at 325/326, 337/338, 337/338, 300/301, 337/338. Select width stayed 57. Glass `scrollWidth` stayed 180. The live matrix is noise. Median 27.7 ms (27–37.6).
- A key that stores the transform only as `matrix` or `none`, plus the select’s `offsetTop` and `scrollHeight`, found 339/340 on 5/5. `offsetTop` 144→124, `scrollHeight` 4982→4963. Median 30.7 ms (27.8–36.3). `keySameOnReread: false` means the two sides differ, which is a real edge.
- An animated-x-only key returned `same: true` on 5/5 (median 5.1 ms) and missed the wrap. The two ends happened to round to the same pixel.
- Forced button, raw-exact `Pay now`: PSM 11 is 5/5 at scale 1, 2, and 3 (confidence 95, 96, 95, about 18–26 ms). PSM 6 and 7 are 0/5 at every scale (about 2–8 ms). Scale is not the lever. An 8px inset (134×46 → 118×30) makes PSM 7 raw-exact too, confidence 96, median 20.9 ms. The border was the miss.
- Unforced ghost text is unread at PSM 6, 7, 8, 11, and 13, at all three scales (`CO` at confidence 6, or empty). Forced colours makes PSM 6 and 7 raw-exact `Ghostwhite secret`, confidence 93. No single PSM wins both pictures.
- F1 atlas, 69 nodes, 44.7 ms (40.8–53.5): forced colours changes background on 66 and color on 5. Contrast, reduced motion, and dark change 0. The modes page is the page that opted in: contrast 2, motion 2, dark 3, 42.7 ms (40.9–50.4).
- Full-page forced colours did not drop. Luminance delta 0 on 5/5. Modes `#faint` 216.35 (the earlier 216.4). F1 `#save` 200.68. `beforeprint` stayed 0. Full-page fires resize 1; the element shot does not. A CDP clip that is 133×46 instead of 134×46 differs by 0.29, which is the integer clip, not lost paint.
- TodoMVC and Shoelace, five fresh loads: 390px and forced colours change 0 characters versus 1280px. The “>10 characters” expectation was wrong. TodoMVC stays 145 characters; Shoelace stays 5,550 after whitespace collapse.

Cheapest re-runs, both loops: stylesheet toggle (2.1 ms / 1.7 ms), the stable F1 edge (`node exp-l2-sig5.mjs`, 30.7 ms), PSM 7 vs 11 on the saved button plus the 8px inset, `cheap.mjs` CHEAP3 (forced colours vs canvas bytes), and the full-page luminance check (kept because it contradicted the expected Chromium drop).