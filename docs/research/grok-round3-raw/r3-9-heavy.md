**Plan**

The four questions that matter most:

1. What is the real cost of a full effect map (click + hover + focus + type + right-click) at 10 / 100 / 1,000 candidates on a replayed F1 copy, and which restore strategy (fresh context, HAR reload, DOM snapshot restore, or parallel contexts) is cheapest without losing fidelity?
2. How many distinct states does F1 (plus a small extra page with hover menus, dialogs, and disabled controls) have under breadth-first exploration to depth 2–3, and which effects only appear after a prior action?
3. Against the effect map as ground truth, how often do the cheap signals (role, DOMDebugger.getEventListeners, isClickable, cursor style, framework internals) each get “is this interactive?” wrong?
4. What does the full in-context vs alone table look like for every element (covered, clipped, off-screen, zero-size, inert, disabled)?

I expect fresh contexts to stay near the prior ~0.4 s/element, a snapshot-restore or parallel approach to cut that substantially, BFS on F1 to yield only a handful of states (modal, popover, details), and cheap signals to miss native buttons without listeners plus any hover-only items. I would be surprised if snapshot restore is an order of magnitude faster, if the state count is high because of the virtual list or timers, or if isClickable alone is already close to the effect-map truth.

```BUILD BRIEF
You are the Build half for Session 9 (the Prober). Work only on local fixtures and any tiny extra page you add. Do not import PlayBlocks. Measure wall-clock ms as median of 5 runs + min/max. Record environment (OS, browser version, Playwright version, Node version, headless/headed). Tag every claim RAN / SOURCE / IDEA / UNVERIFIED. Note tier and what the page could notice. Licence of any library. You may go beyond this list.

Fixtures: use the shared F1 (and F3 if useful). F1 lacks a covered button, hover-only menu, and disabled control; if needed, add a tiny extra local page, include its full source in the report, and say what you added.

1. Cheap effect-map baseline at 10 candidates (fresh copy per element)
Question: Confirm and extend M28: ms per element for click+hover+focus+type+right-click on 10 candidates in a replayed F1 copy (HAR + REST stubbed), fresh context each time.
Fixture: F1 (replayed).
Method: Record HAR once on live F1. For each of 10 selectors, newContext + routeFromHAR + goto, then dispatch click / hover / focus / type / contextmenu, record DOM mutations (MutationObserver), text diff, network, URL, focus, new clickable elements. Median of 5 full runs.
Measure: ms/element (median/min/max), what page could notice (none on copy).
Stuck: ~300-600 ms/element, clear effect categories. Failed: >1 s or effects missing vs manual.
Tier: copy. Licence: Playwright (Apache-2.0).

2. Restore-one-copy vs fresh (10 then 100 candidates)
Question: Is reloading one context from HAR (or DOM snapshot + restore) cheaper than fresh contexts, and does it stay faithful?
Fixture: F1 (replayed).
Method: One long-lived context. For each element: either page.reload() + routeFromHAR, or capture DOMSnapshot then restore via DOM.setDocument / Runtime.evaluate inject. Compare wall-clock and effect fidelity to experiment 1. Scale to 100 candidates.
Measure: ms/element median/min/max over 5 runs; effect-map agreement rate.
Stuck: restore <50% of fresh cost and >95% effect agreement. Failed: fidelity loss or no speedup.
Tier: copy. Licence: Playwright (Apache-2.0).

3. Parallel contexts (10 and 100 candidates)
Question: How many parallel browser contexts can we run for independent elements before resource limits, and what is the speedup?
Fixture: F1 (replayed).
Method: Promise.all or worker pool of N contexts (try N=2,4,8), each doing a subset of candidates. Measure total wall-clock for 10 and 100, peak memory.
Measure: total ms, ms/element, memory, crashes.
Stuck: near-linear speedup to N=4-8, no fidelity loss. Failed: thrashing or flaky effects.
Tier: copy. Licence: Playwright (Apache-2.0).

4. BFS state exploration to depth 2 on F1 + extras
Question: How many distinct states (hash of stable text + URL + open dialogs/popovers) does F1 have, which effects only appear at depth 2, and what is the cost?
Fixture: F1 + tiny extra page (hover menu, dialog trigger, disabled button).
Method: Queue of (state-hash, action). From each state, try click on every currently clickable candidate, hash new state (mask timestamps/timers), visit only new hashes, depth <=2. Record effect map per transition.
Measure: distinct states, total ms, effects unique to depth 2. Median of 3 runs.
Stuck: small state count (<20), clear depth-2 effects (e.g. menu items). Failed: explosion or non-termination.
Tier: copy. Licence: Playwright (Apache-2.0).

5. Hover from outside vs real mouse
Question: What does CSS.forcePseudoState(:hover, :focus-within) find on every element vs real mouse hover in a replayed copy? Menus, tooltips?
Fixture: F1 + extra page with hover menu/tooltip.
Method: On copy, for every element: CSS.forcePseudoState then snapshot visible text/boxes; separately real page.mouse.move to center then snapshot. Diff the revealed content.
Measure: ms per element, number of extra items found by each method. Median of 5.
Stuck: forcePseudoState catches menus in <10 ms/element and matches real hover. Failed: misses positioned menus or is slower.
Tier: copy. Licence: Playwright (Apache-2.0).

6. Clickability signal error rates vs effect map
Question: For every candidate, compare role, getEventListeners, isClickable, cursor, framework handlers against effect-map truth (“had any effect”). What is the false-positive and false-negative rate of each signal alone?
Fixture: F1 + extra page (span-as-link, native button no listener, React button, disabled, inert).
Method: Collect all cheap signals via CDP (DOMDebugger.getEventListeners, DOMSnapshot isClickable + computed cursor) and page.evaluate for role/framework. Run effect map from experiments 1-3 as ground truth. Confusion matrix.
Measure: precision/recall per signal, ms to collect all signals. Median of 5.
Stuck: clear ranking (e.g. listeners+cursor best, isClickable misses native buttons). Failed: all signals >30% error.
Tier: copy (signals out/iso possible). Licence: Playwright (Apache-2.0).

7. Full in-context vs alone table
Question: For every element in F1 + extras, is it covered, clipped, off-screen, zero-size, inert, or disabled? How does that change when alone (other elements hidden)?
Fixture: F1 + extra page with covered button, clipped, zero-size, inert, disabled.
Method: elementsFromPoint / getBoundingClientRect / computed style / aria-hidden / inert / disabled checks in full page, then again after hiding all siblings. Build table.
Measure: counts of each category, ms for full scan. Median of 5.
Stuck: recovers the known covered/inert cases and finds more. Failed: misses known cases.
Tier: copy. Licence: Playwright (Apache-2.0).

8. Off-list: Effect of typing and right-click specifically on form controls and context menus
Question: On inputs, textareas, and elements with contextmenu listeners, what unique effects appear from type and right-click that click/hover miss?
Fixture: F1 (typed input, checkbox, select) + extra if needed.
Method: In replayed copies, type a character and dispatch contextmenu; record value changes, new menus, focus, network.
Measure: unique effects, ms. Median of 5.
Stuck: catches value changes and any custom context menus. Failed: no unique effects.
Tier: copy. Licence: Playwright (Apache-2.0).

9. Off-list: State hashing robustness (timer noise, random IDs)
Question: Does a simple text+URL hash collapse F1 states correctly, or do timers/virtual-list noise create spurious states? What mask is needed?
Fixture: F1 (has JS timer, virtual list).
Method: Capture states before/after idle waits and after virtual-list scroll. Test masks (strip timestamps, numbers, etc.). Count unique hashes.
Measure: hash collision rate, recommended mask. Median of 5.
Stuck: stable hash with simple mask. Failed: explosion without heavy masking.
Tier: copy. Licence: Playwright (Apache-2.0).

Report every RAN claim with exact code and pasted output. Include the source of any extra page. Note environment on every result.
```