**Plan**

Three or four questions that matter most:

1. On a replayed copy of F1 (scripts from HAR, REST stubbed), what exactly changes when we inject faults into the single `/api/items` call (delay, empty `[]`, status 500)? Which elements depend on it (data-dependency map), and how does that combine with a small effect map from clicks?
2. On a static copy (scripts off) or replayed copy, how much layout moves or vanishes when we delete one element at a time (or a sampled set)? Can we cheaply build a layout-dependency map?
3. Which text is date-, timezone-, or locale-driven (unstable for identity)? How do we surface it by mutating clocks/locales on the copy? (F1 has none, so add a tiny extra page or public demo.)
4. Where do the above chaos lenses differ in Firefox and WebKit versus Chrome?

I expect: faults mainly empty or delay the virtual list rows (and little else, unless page JS reacts); layout deletions mostly affect nearby siblings or containers (not global cascades on F1); locale/date text is easy to spot once we inject known cases; browser diffs mainly on HAR replay reliability and some CSS mutation side-effects, not core DOM deletion.

What would surprise me: a fault on `/api/items` changing unrelated elements (timer, header, form state); large cascading layout shifts from deleting a single leaf; or Firefox/WebKit failing basic element deletion or text mutation that Chrome handles cleanly.

**BUILD BRIEF**

```
BUILD BRIEF — Session 12 chaos-engineer (stress the copy)

Rules: Isolation only. Use the shared fixtures (F1 lab page, F2, F3, F4 if OS allows). Measure wall-clock (median of 5 runs + min/max). Install the page observer before load and report what the page could notice. Tag claims RAN/SOURCE/IDEA/UNVERIFIED. Record exact env. Tiers: out/iso/page/any/copy. No PlayBlocks imports. Licences noted. Go beyond this list if creative.

F1 only has /api/items. For richer data-dependency, add a tiny extra local HTML page (include its source) with 2–3 distinct REST calls (e.g. /api/users, /api/config, /api/items) that populate different DOM sections. For clocks/locales, add a small known-true clock/toLocaleString block on that page, or use one public demo URL (list it).

Experiments (cheapest first):

1. Question: What does a data-dependency map look like for F1’s single REST call under fault injection in a replayed copy?
   Fixture: F1, replayed copy (HAR + stubbed /api/items). Variants: baseline (normal stub), delay 2s, return [], return 500.
   Method: (1) Load replayed copy with observer. (2) Capture baseline snapshot of textContent + bounding boxes for key elements (virtual list container, header, timer, form controls, canvas). (3) Inject each fault one at a time via route.fulfill or similar, reload or re-trigger. (4) Diff snapshots. (5) Optional: combine with 3–5 clicks on non-list elements and record effect.
   Measure: median/min/max ms for full fault cycle (5 runs); number of elements whose text/box changed; which ones. What page notices (network, mutations).
   Stuck: clear map showing list rows empty/error/delayed, other elements unchanged. Failed: no change, or unexpected side-effects on non-list elements.
   Tier: copy (replayed). Page could notice: network responses, possible mutation/resize if list re-renders.
   Licence: none (Playwright built-in).

2. Question: How cheap is a layout-dependency map by deleting one element at a time on a static copy?
   Fixture: F1 static copy (scripts off). Variant: sample 10–20 elements (header, button, input, checkbox, shadow host, canvas, modal trigger, virtual list container, below-fold text).
   Method: (1) Load static copy, record baseline boxes for all visible nodes. (2) For each sample element, clone page or remove the node via page.evaluate, re-measure all boxes. (3) Record which nodes moved >1px or vanished. (4) Restore or use fresh copy each time.
   Measure: median/min/max ms per deletion + remeasure (5 runs); number of affected nodes per deletion; total time for sample.
   Stuck: most deletions affect 0–3 nearby nodes; map is sparse and cheap (<2s for 10). Failed: widespread cascades or >5s per deletion.
   Tier: copy. Page notices nothing (scripts off).
   Licence: none.

3. Question: Which text strings are date/timezone/locale-driven, and how stable are they under mutation?
   Fixture: extra local page with known toLocaleString / new Date() outputs, plus F1 if any dynamic text. Variant: default locale, en-US, de-DE, Asia/Tokyo timezone, fixed date 2020-01-01.
   Method: (1) Load copy. (2) Set locale/timezone via context options or page.evaluate (Date.now mock or timezone). (3) Snapshot all textContent. (4) Diff against baseline. (5) Repeat for 3–4 variants.
   Measure: median/min/max ms for snapshot+diff (5 runs); list of changed strings; percentage of text that is unstable.
   Stuck: known date strings change as expected; F1 text mostly stable. Failed: no detection or random changes.
   Tier: copy. Page may notice timezone/locale if it queries them.
   Licence: none.

4. Question: Do fault injection and layout deletion produce different results in Firefox and WebKit vs Chrome?
   Fixture: F1 replayed (for faults) and static (for layout). Repeat experiments 1 and 2.
   Method: Same as 1 and 2, but launch firefox and webkit contexts. Note HAR/replay differences.
   Measure: same numbers; qualitative diffs (e.g. does WebKit replay the list correctly under 500?).
   Stuck: core maps similar across browsers. Failed: one browser cannot replay or measure boxes.
   Tier: copy. Notices same as above.
   Licence: none.

5. Off-list creative: Shuffle all text nodes’ textContent randomly on a static copy and measure wrap/truncate via box size changes + visual diff (pixel or OCR on small clips).
   Question: How much layout is text-length dependent?
   Method: page.evaluate to shuffle, remeasure boxes, optional screenshot diff.
   Measure: ms, number of boxes that changed size.
   Tier: copy.

6. Off-list creative: Inject a slow REST fault + force a click on the virtual list area mid-load; record whether the click hits the loading state or a later row (timing dependency).
   Question: Are there race windows the page could notice under chaos?
   Method: delay fulfill 3s, click at 1s, capture hit target and final state.
   Tier: copy.

Tell Build it may go beyond this list. Include full source of any extra page. Report exact code + raw output for every RAN. Environment table required.
```