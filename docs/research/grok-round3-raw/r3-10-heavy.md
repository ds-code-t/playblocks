**Short plan for Session 10 (lens-maker)**

Key questions that matter most:
1. Which accessibility and CSS lenses (reduced-motion, forced-colors, prefers-contrast/more, reduced-transparency, color-scheme, emulated vision deficiencies, large text/min-font, one-stylesheet-off, media-query force, computed-style diffs) uniquely reveal or improve content (hidden text, faint controls, truncated text, layout variants) on F1+extras and public demos, without layout collapse?
2. Device/viewport lenses: binary-search breakpoints on width; UA-only vs media-query-only differences; giant/tiny shapes for full truncated text; how often each reveals something new on real demos (TodoMVC, component-lib docs) vs fixtures.
3. OCR accuracy: forced-colors (and/or 2x/3x device scale) before vs after on faint/low-contrast text; does lifting a component (subtree/frame/shadow) into its own page at 2x/3x beat an in-page crop?
4. Cost, page-noticeability (via pre-load observer), and browser parity (Chrome/Firefox/WebKit) when applied lazily on static (scripts-off) or replayed copies.

I expect: many media emulations are cheap and free on copies (page sees only matchMedia/events if it listens); forced-colors + scale improve OCR on faint text; full CSS strip collapses layout (lies); UA sniffing only works in replayed copies; breakpoint search is fast; real demos show more responsive/hover/touch differences than F1.

What would surprise me: vision-deficiency or reduced-transparency emulations having zero visual effect or breaking layout; Chromium a11y modes not easily settable via Playwright/CDP; lifted-component OCR no better than crop; some demos ignoring media features entirely; fullPage screenshot losing forced-colors (known Chromium catch).

```
BUILD BRIEF

Session 10: lens-maker. Personality: designer testing every setting. Use F1 lab page + tiny extra local page (include its full source in report) that adds: hover-only menu, touch-only control, UA-sniffed banner, faint low-contrast text (e.g. #ccc on white 10px), truncated/ellipsized text. Also test public demos: https://demo.playwright.dev/todomvc/ and one Shoelace or similar component-lib docs page (no login). List every URL. On static copies (scripts off) or replayed copies (HAR + stubbed REST) as needed. Measure wall-clock median/min/max of 5 runs, memory if high, and what the page could notice (use the fixtures observer). Tag tiers. Prefer Playwright; note CDP for Chromium-only. OCR: use tesseract.js or system tesseract if available (Apache-2.0); if not, screenshot + note. Environment: record OS, Chrome/Firefox/WebKit exact versions, Playwright version, Node version, headless/headed. You may go beyond this list.

1. Reduced motion freeze + content reveal (F1 or extra).
   Question: Does prefers-reduced-motion:reduce stop the CSS animation and reveal any mode-only content? Cost and page notice?
   Fixture: F1 (or extra). Variant: static or replayed copy.
   Method: page.emulateMedia({reducedMotion: 'reduce'}); screenshot or check computed animation-play-state / presence of mode text; compare to default; run 5x.
   Measure: ms median/min/max; animation stopped? new text? observer events (resize etc.).
   Stuck: animation paused and/or extra text visible, low cost (<200ms), page sees only media change if it listens.
   Failed: no effect, or high cost / unexpected events.
   Tier: copy (or page if live). Licence: none extra.

2. Forced colors + OCR accuracy before/after on faint text (extra page).
   Question: Does forced-colors:active make faint text readable to OCR? Accuracy delta?
   Fixture: extra page with faint text. Variant: static copy.
   Method: screenshot + OCR (or visual check) default; then page.emulateMedia({forcedColors: 'active'}); screenshot + OCR again; 5x. Note Chromium fullPage catch if using fullPage.
   Measure: OCR word accuracy % before/after; ms; page notice.
   Stuck: accuracy rises substantially (e.g. 50% -> 90%+), cost low.
   Failed: no change or OCR worse / layout broken.
   Tier: copy. Licence: tesseract Apache-2.0 if used.

3. Binary search for layout breakpoints (F1).
   Question: At which widths does layout change (menu collapse, text truncate, etc.)? Cost of search.
   Fixture: F1. Variant: static copy.
   Method: binary search viewport width (e.g. 320 to 2000), setViewportSize, screenshot or hash DOM layout signature (bounding boxes of key elements), find change points; 5 runs of full search.
   Measure: number of breakpoints found, widths, total ms median.
   Stuck: finds 2+ distinct layout points cheaply (<1s total).
   Failed: no changes or too slow.
   Tier: copy. Licence: none.

4. UA-only vs media-query-only differences (extra page + TodoMVC).
   Question: Does phone UA alone (no media/viewport) reveal sniffed content that media queries alone do not, or vice versa?
   Fixture: extra (UA banner) + TodoMVC. Variant: replayed copy for UA (scripts needed).
   Method: context with userAgent only (desktop viewport) vs emulateMedia/media features + mobile viewport but desktop UA; compare visible content/DOM; 5x.
   Measure: unique elements/text revealed by each; ms.
   Stuck: clear difference (sniffed banner only with UA).
   Failed: identical.
   Tier: copy. Licence: none.

5. One stylesheet at a time off + reveal vs full strip (F1 or extra).
   Question: Which hidden content does disabling individual sheets reveal vs full strip or reveal-sheet (display:revert + visibility/opacity force)? Does any lie by collapsing layout?
   Fixture: F1. Variant: static copy.
   Method: enumerate stylesheets (document.styleSheets), disable one by one (or inject override), collect visible text; compare to full strip and to a reveal sheet; check layout height change; 5x.
   Measure: unique texts revealed per method; layout collapse (height delta); ms.
   Stuck: individual sheets reveal subsets without full collapse.
   Failed: all same or always collapse.
   Tier: copy. Licence: none.

6. Emulated vision deficiencies + color-scheme + more contrast (F1 + extra faint text).
   Question: Do setEmulatedVisionDeficiency (achromatopsia, deuteranopia, etc. via CDP in Chromium), colorScheme dark/light, contrast:more change readability or reveal content? Firefox/WebKit support?
   Fixture: F1 + extra. Variant: static.
   Method: CDP session Emulation.setEmulatedVisionDeficiency; page.emulateMedia({colorScheme, contrast}); screenshot/OCR or computed color; test Chrome vs others; 5x.
   Measure: visual/OCR change; ms; which browsers support.
   Stuck: noticeable readability change in Chromium, low cost.
   Failed: no effect or unsupported.
   Tier: copy. Licence: none.

7. Giant viewport for truncated text + component lift at 2x/3x OCR (extra or F1).
   Question: Does giant width show full ellipsized text? Does lifting a component (clone subtree or frame into new page) at deviceScaleFactor 2 or 3 improve OCR vs in-page crop?
   Fixture: extra with truncated + a component. Variant: static copy.
   Method: set large viewport, screenshot truncated area; then lift component (outerHTML + styles into new page or iframe), set deviceScaleFactor, screenshot, OCR both; compare accuracy; 5x.
   Measure: full text visible? OCR % lift vs crop; ms.
   Stuck: giant shows full text; lift OCR higher.
   Failed: no difference.
   Tier: copy. Licence: none (or tesseract).

8. Real demo frequency (TodoMVC + one component demo).
   Question: On public demos, how often do phone/tablet modes, reduced-motion, forced-colors, or giant viewport reveal new content or change layout vs desktop default?
   Fixture: external URLs (list them). Variant: replayed or static as possible.
   Method: for each lens, load, apply, count/compare visible interactive elements or text diffs vs baseline; 5 runs per lens if fast.
   Measure: # new/changed items per lens; ms.
   Stuck: at least one lens reveals something on a demo.
   Failed: nothing new.
   Tier: copy. Licence: none.

Off-list creative (do if time):
9. Combined max-readability lens: reduced-motion + forced-colors + contrast:more + deviceScaleFactor 3 on faint/animated page. Measure OCR + freeze quality vs individuals.
10. Computed-style diff map: for every element, collect getComputedStyle keys that differ across 3-4 lenses (default, forced-colors, dark, reduced-motion). Quantify how many elements change and which properties. Useful for "what the lens actually did".

Report exact code, raw output, environment, catches (e.g. fullPage forced-colors bug), and tag every claim RAN/SOURCE/IDEA/UNVERIFIED. Include extra page source.
```