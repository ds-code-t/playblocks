**Short plan (Session 6: cross-browser realist)**

Key questions:
1. Can a registered selector engine (contentScript:true, utility/isolated world) return full capture data (getBoundingClientRect, getComputedStyle, hit-test-ish elementFromPoint) without writing to the DOM, and how does cost/noticeability compare to main-world evaluate on Firefox and WebKit?
2. Is there any out/iso path to closed shadow roots on Playwright Firefox (Juggler) or WebKit (inspector) — BiDi locateNodes via moz-firefox channel, raw protocol, or isolated script — without main-world JS?
3. How close does a patched static copy (page.content({includeShadow:true}) + value/checkbox/option injection + canvas clips) get on Firefox/WebKit versus Chromium’s DOMSnapshot-based copy, measured by pixel self-check on F1/F3?
4. What does the page’s pre-load observer actually see for each technique (mutations, resize, new globals, focus/scroll/print)?

Expect: utility-world engines succeed for open DOM with low notice; closed shadows blocked on default Playwright FF/WK (includeShadow only open); copies land in the 0.3–3 % pixel-diff range, worse than Chromium where closed content is missing; BiDi channels may be launchable but limited. Surprise: BiDi locateNodes just works for closed roots and returns usable data, or selector engines still trigger page-visible side effects, or pixel diffs explode on WebKit due to rendering quirks.

---

```
BUILD BRIEF

Session 6 – Cross-browser (Firefox & WebKit) via Playwright. Isolation only; no PlayBlocks imports. Use the fixtures file as-is (F1 lab page, F3 changed page). Record env for every result: OS, exact browser version, Playwright version, Node version, headless/headed. Measure wall-clock ms (median of 5 runs + min/max). Install the pre-load observer from the fixtures file and report what the page could see (resize, ResizeObserver, mutation, focus, scroll, print, media, new globals). Tag every claim RAN/SOURCE/IDEA/UNVERIFIED. Intrusiveness tiers: out / iso / page / any / copy. Note licences. You may go beyond this list.

1. Utility-world selector engine returns rich capture data without DOM writes.
   Question: Does a custom selector engine registered with contentScript:true return boxes, styles and elementFromPoint results, and does it stay quieter than main-world evaluate?
   Fixture: F1 (lab page) on Chromium, Firefox, WebKit.
   Method: Register engine before page creation:
   await playwright.selectors.register('cap', () => ({
     query(root, sel) { return root.querySelector(sel); },
     queryAll(root, sel) {
       return Array.from(root.querySelectorAll(sel)).map(el => ({
         tag: el.tagName,
         rect: el.getBoundingClientRect().toJSON(),
         style: { color: getComputedStyle(el).color, display: getComputedStyle(el).display },
         hit: document.elementFromPoint(el.getBoundingClientRect().x + 1, el.getBoundingClientRect().y + 1)?.tagName
       }));
     }
   }), { contentScript: true });
   Then page.locator('cap=*').all() or evaluate the queryAll path. Compare to identical main-world page.evaluate.
   Measure: time to collect data for all visible elements (median/min/max of 5); observer events; whether any globals or mutations appear.
   Stuck: returns rects/styles matching main-world, observer shows 0 mutations / 0 new globals. Failed: empty results, errors, or page-visible side effects.
   Tier: iso. Licence: none (plain Playwright).

2. page.content({includeShadow:true}) + value injection + canvas clips – pixel self-check on FF/WK vs Chromium.
   Question: How close is the patched copy to the live viewport on Firefox and WebKit?
   Fixture: F1 and F3, all three browsers.
   Method: Capture live screenshot. Build static HTML from page.content({includeShadow:true}), inject input/checkbox/select values via DOM reads (or locator.inputValue), replace each canvas with a clip screenshot as <img>. Serve the copy (scripts off), screenshot it, compute pixel difference (% of pixels whose any channel differs by >24). Compare to Chromium DOMSnapshot path if available.
   Measure: pixel-diff %, time to build + screenshot copy (median of 5). Observer on the copy page.
   Stuck: FF/WK diffs within 2× of Chromium’s ~0.3 % on open content. Failed: >5 % or missing large regions.
   Tier: copy. Licence: none.

3. Closed-shadow reachability without main-world script.
   Question: Can we obtain any nodes inside the closed shadow root on Firefox or WebKit from outside or isolated world?
   Fixture: F1 (has closed shadow root).
   Method: (a) page.content({includeShadow:true}) and search for known closed text; (b) isolated-world evaluate trying document.querySelector or shadowRoot access; (c) if moz-firefox channel launches, try BiDi browsingContext.locateNodes with includeShadowTree (document the exact launch options). Also try Playwright locator('pierce=...') or text= on the closed text.
   Measure: whether closed text appears; time; observer events.
   Stuck: closed text returned from any out/iso path. Failed: only main-world can see it.
   Tier: out/iso (or any if force-open). Licence: none.

4. Observer baseline + what Playwright APIs notice on FF/WK.
   Question: Which common capture calls (content, boundingBox, screenshot, evaluate in utility world) fire page events?
   Fixture: F1, Firefox and WebKit.
   Method: Load with observer. Run page.content(), locator.boundingBox() on several elements, page.screenshot(), utility-world evaluate that only reads. Record observer deltas.
   Measure: event counts (median of 5 runs).
   Stuck: documented counts for each call. Failed: crashes or unreadable observer.
   Tier: iso/out. Licence: none.

5. BiDi / Juggler probe for richer data (creative).
   Question: Can we launch Firefox via moz-firefox (or raw Juggler) and call locateNodes or other protocol methods that return boxes or pierce closed roots?
   Fixture: F1.
   Method: Try playwright.firefox.launch({ channel: 'moz-firefox' }) or documented BiDi options; if it starts, issue browsingContext.locateNodes or equivalent and inspect payload for layout/styles. Fall back to listing available Juggler domains if protocol logger is on.
   Measure: whether launch succeeds, payload contents, time.
   Stuck: any extra data beyond Playwright high-level API. Failed: launch error or empty payload.
   Tier: out. Licence: none.

6. Force-open closed shadow as any-tier baseline (creative off-list).
   Question: What is the cost and noticeability of a one-line main-world patch that opens the closed root just long enough to snapshot, versus pure isolation?
   Fixture: F1.
   Method: page.evaluate to walk and temporarily expose closed roots (or use known attachShadow({mode:'open'}) pattern if the fixture allows), capture content, then restore. Compare observer events and data completeness to pure iso attempts.
   Measure: time, observer delta, data completeness.
   Stuck: closed content obtained with quantified side effects. Failed: page breaks or cannot restore.
   Tier: any. Licence: none.

7. Hit-test sampling via isolated elementFromPoint grid (creative off-list).
   Question: Can a utility-world script produce a cheap hit-test map (grid of elementFromPoint) that matches main-world, and does the page notice?
   Fixture: F1 (click-through overlay + modal).
   Method: Register or evaluate in contentScript world a 20×20 grid of elementFromPoint calls, return tagNames. Compare to main-world. Check observer.
   Measure: time for grid (median of 5), agreement rate, observer events.
   Stuck: >95 % agreement, low events. Failed: isolation blocks elementFromPoint or high mutation count.
   Tier: iso. Licence: none.

Tell Build it may add more experiments (e.g. aria_snapshot with boxes, printToPDF cross-browser, or WebKit inspector raw commands) as long as they stay within the shared rules and report exact output.
```