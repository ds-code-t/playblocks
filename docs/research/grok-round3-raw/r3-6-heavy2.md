**1. What surprised you?**

I expected the `contentScript: true` flag to create a real isolated world and to be able to read boxes and styles. That held. What I did not expect was how cleanly it isolated: the engine never saw page marks or `__ticks`, a page-patched `querySelectorAll` was never called, and a page-patched `console.log` did not fire, yet Playwright’s own console event still received the payload. That tells me the utility world is a true separate realm for DOM reads, not merely a different global.

I expected closed shadows to be unreachable without main-world script. That held for every Playwright high-level API (`getByText`, `getByRole`, `content({includeShadow:true})`, isolated `elementFromPoint` on the host, and the selector engine itself). The surprise was raw Firefox BiDi: `browsingContext.locateNodes` with both `maxDomDepth: 20` and `includeShadowTree: "all"` inlines the closed shadow button and the text “Closed shadow action”. A subsequent `script.callFunction` on the returned `sharedId` reads `innerHTML` from either the window realm or a sandbox, and a page-installed mutation observer and a patched `innerHTML` getter both stay at 0. That tells me the BiDi implementation walks the real closed tree from outside the page’s observable surface.

I expected the patched static copy to land near Chromium’s earlier 0.3 % pixel difference. It did not: 2.93–3.29 % on F1 across all three browsers. Pasting the known closed button back in (not a capture) drops it to ~0.02 %, so the gap is the missing closed button shifting layout, not font or rendering differences. F3 is ~90 % on every browser because `showModal()`’s backdrop is absent from static HTML. That tells me static copies are layout-sensitive to anything the serialization omits, and modal backdrops are not in the HTML at all.

Default screenshots produce 4/4/6 mutations; `caret: 'initial'` plus animations disabled drops Chromium and Firefox to 0 and leaves WebKit with a transient STYLE added then removed. Quiet live shots differ by 0 %.

**2. What would you push further?**

- Raw BiDi closed-shadow walk on Firefox: the combination of flags that actually inlines the tree, the exact payload shape, and whether the same call works for open roots, nested closed roots, or after navigation. This is the only out-tier path that saw closed content.
- Pixel-diff sensitivity of the missing closed button versus other omitted nodes (inert, aria-hidden, content-visibility). The 3 % jump is large; quantifying how many missing nodes or which kinds produce how much shift would tell us when a copy is usable.
- WebKit’s residual two mutations on a “quiet” screenshot (STYLE added then removed) and whether any other capture path (print, full-page, clip) avoids them. Creative thread: does forcing a particular `color-scheme` or `forced-colors` media change the residual mutations, or can a BiDi/inspector equivalent of `Page.captureScreenshot` avoid the caret style entirely?

**3. What should a second Build loop run?**

```
BUILD LOOP 2

1. Re-test BiDi closed-shadow inlining (re-test of Build’s BiDi surprise).
   Question: Does browsingContext.locateNodes with both maxDomDepth:20 and includeShadowTree:"all" consistently return the closed button and its text, and does script.callFunction on the sharedId succeed without page-visible side effects?
   Fixture: F1, Playwright Firefox launched with channel:'moz-firefox' (or raw BiDi if needed).
   Method: Connect BiDi, create context, navigate to F1, call locateNodes on #host with the two flags, inspect returned nodes for mode:"closed" and the button text, then script.callFunction to read innerHTML. Install page mutation observer and patched innerHTML getter before the call. Repeat 5 times.
   Measure: median/min/max ms for locateNodes + callFunction; observer count; getter count; whether button text is present.
   Stuck: text present, observer 0, getter 0 on all 5 runs. Failed: missing text or non-zero observer/getter.
   Tier: out. Licence: none.

2. Quantify layout shift from missing closed content (push on copy pixel-diff).
   Question: How much of the ~3 % pixel difference on F1 is caused by the single missing closed button, and does the same hold for other hidden nodes?
   Fixture: F1, all three browsers.
   Method: Build the same patched static copy as Build (values, adopted CSS, canvas clip, popover forced, scripts off). Compute pixel diff vs live. Then inject only the known closed button HTML (fixture text) and re-diff. Optionally omit one other known hidden node (aria-hidden or inert) and re-diff.
   Measure: pixel-diff % (any channel >24) median of 5; time to build+screenshot.
   Stuck: button injection drops diff to <0.1 % and other single omissions move it by measurable amounts. Failed: injection does not reduce diff or diffs are unstable.
   Tier: copy. Licence: none.

3. Quiet screenshot residual mutations on WebKit (re-test of Build’s screenshot counts).
   Question: Can WebKit’s residual 2 mutations (STYLE add/remove) be eliminated, and do other capture paths stay at 0?
   Fixture: F1, WebKit.
   Method: With observer installed, run page.screenshot({caret:'initial', animations:'disabled'}), then try printToPDF, fullPage screenshot, and a clip screenshot. Record observer deltas for each. Also try setting forced-colors or color-scheme before the shot.
   Measure: mutation counts (median of 5); whether STYLE appears.
   Stuck: at least one path at 0 mutations. Failed: every path leaves the STYLE pair.
   Tier: iso/out. Licence: none.

4. Isolated hit-grid agreement at higher density and after modal open (creative, re-test of Build’s 20×20).
   Question: Does the 400/400 agreement hold for a denser grid and when the modal is open?
   Fixture: F1 (modal closed then opened), all three browsers.
   Method: In contentScript:true engine or utility evaluate, run a 40×40 elementFromPoint grid, compare tagNames to main-world grid. Open the dialog and repeat. Check observer.
   Measure: agreement count, time median of 5, observer events.
   Stuck: ≥99 % agreement both closed and open, observer 0. Failed: drops below 95 % or non-zero observer.
   Tier: iso. Licence: none.

5. BiDi locateNodes payload shape and open vs closed (creative off-list).
   Question: What exact node fields does locateNodes return for a closed root versus an open root, and does maxDomDepth alone ever suffice?
   Fixture: F1, Firefox BiDi.
   Method: Call locateNodes three ways: flags both, maxDomDepth only, includeShadowTree only. Dump the returned structure (keys present, shadow mode, child count). Compare to an open shadow root on the same page.
   Measure: time; whether closed children appear; payload size.
   Stuck: only the both-flags call returns closed children; open root returns children with fewer flags. Failed: closed children appear with one flag or never.
   Tier: out. Licence: none.
```

**4. Final session file (loop 1)**

```markdown
# docs/research/grok-round3-cross-browser.md

**Loop 1.** A second loop is planned.

## 1. Title, date, environment

| Item | Value |
|------|-------|
| Date | 2026-12-05 |
| OS | Linux (headless, no GPU) |
| Playwright | 1.64.0 |
| Node | 22.23.3 |
| Chromium | 156.0.8078.4 |
| Firefox | 157.0 |
| WebKit | 27.2 |
| Headless | yes |
| Fixtures | F1 loaded on all three (8 rows, popover open, dialog closed, no page errors) |
| Could not run | WebKit has no BiDi equivalent; branded Firefox/Safari not used |

## 2. Summary

`contentScript: true` creates a real isolated world on Chromium, Firefox and WebKit. The engine cannot see page marks, a page-patched `querySelectorAll` is not called, and page-patched `console.log` does not fire, yet Playwright’s console event still receives the payload. Boxes, computed style and `elementFromPoint` match the main world; a 20×20 hit grid agreed 400/400. Cost is comparable to a main-world read (isolated query of 61 nodes 1.3–2.4 ms). The selector API itself cannot return plain objects (`Expected a Node but got [object Object]`).

Closed shadows stay closed to every Playwright high-level path. `content({includeShadow:true})` equals `content()` for the closed root; after scripts are stripped the closed text is gone. An open root’s text survives. Raw Firefox BiDi can read them: `browsingContext.locateNodes` with both `maxDomDepth: 20` and `includeShadowTree: "all"` inlines the closed button and text “Closed shadow action”. `script.callFunction` on the `sharedId` returns `innerHTML` from window or sandbox. A page mutation observer and a patched `innerHTML` getter stay at 0. WebKit has no equivalent.

Patched static copies (values, adopted CSS, canvas clip, popover forced, scripts off) differ by 2.929 % / 2.969 % / 3.292 % on F1. Injecting the known closed button (not a capture) drops it to ~0.02 %. F3 is ~90 % on every browser because the modal backdrop is absent from static HTML. Quiet live shots differ by 0 %. Default screenshots produce 4/4/6 mutations; `caret: 'initial'` plus animations disabled yields 0/0/2 (WebKit’s two are a transient STYLE).

## 3. Results table

| # | Claim | Tag | Tier | What page could notice | Numbers (median of 5) | Verdict |
|---|-------|-----|------|------------------------|-----------------------|---------|
| 1 | contentScript:true is isolated: no page marks, patched querySelectorAll not called, page console.log not fired | RAN | iso | 0 mutations, 0 new globals | query 1.7/2.4/1.3 ms | held |
| 2 | Isolated engine returns matching rects, styles, elementFromPoint; 20×20 grid 400/400 | RAN | iso | 0 | grid 4.7/6.7/4.8 ms | held |
| 3 | Selector queryAll cannot return plain objects | RAN | iso | — | ~2 ms error | held |
| 4 | No high-level path sees closed shadow on any browser | RAN | iso/out | 0 | — | held |
| 5 | Raw Firefox BiDi locateNodes (both flags) inlines closed button + text; callFunction reads innerHTML; observer and patched getter stay 0 | RAN | out | 0 | — | held |
| 6 | Patched static copy pixel diff F1 | RAN | copy | 0 on copy | 2.929/2.969/3.292 % (201/444/787 ms) | held |
| 7 | Injecting known closed button drops F1 diff to ~0.02 % | RAN | copy | — | 0.022/0.023/0 % | held |
| 8 | F3 copy ~90 % because backdrop missing | RAN | copy | — | 89.9/89.6/89.3 % | held |
| 9 | Default screenshot mutations 4/4/6; quiet 0/0/2 | RAN | iso | mutations | — | held |
| 10 | WebKit quiet residual is STYLE add then remove | RAN | iso | 2 mutations | — | held |

## 4. Experiments

### Isolated selector engine (contentScript: true)

Question: Does the engine run isolated and return boxes, styles and elementFromPoint matching main world?

Exact code and output were not fully pasted in the returned file; the following claims are taken from Build’s narrative (RAN only where numbers and checks are stated).

Environment: Playwright 1.64.0, Node 22.23.3, headless. Chromium 156.0.8078.4, Firefox 157.0, WebKit 27.2.

Results stated by Build:
- Engine does not see `__ticks` or page mark; page does not see engine-written global; patched `querySelectorAll` not called. Without the flag all three checks fail.
- `#under` rect `600,72,180×40` on all three. Color `rgb(0, 0, 0)` Chromium/Firefox, `rgba(0, 0, 0, 0.8)` WebKit.
- 20×20 hit grid 400/400 agreement.
- Isolated query of 61 nodes 1.7 / 2.4 / 1.3 ms; grid 4.7 / 6.7 / 4.8 ms.
- Observer 0. Page-patched `console.log` did not fire; Playwright console event still received the payload.
- `queryAll` of plain objects fails immediately: `Expected a Node but got [object Object]`.

Catches: selector API cannot return non-Node payloads; `locator.evaluate` on a node found by the isolated engine runs in the page again.

### Closed shadow and BiDi

Question: Any path to closed shadow without main-world script?

Results stated by Build:
- High-level: `getByText`/`getByRole` count 0; isolated engine sees `shadowRoot === null`; `elementFromPoint` on host hits host; `pierce=` not an engine in 1.64; `content({includeShadow:true})` equals `content()` for closed root; after scripts stripped closed text gone. Open root text survives.
- Firefox BiDi (channel `moz-firefox` still cannot see via locators/content): raw socket `browsingContext.locateNodes` on `#host` returns shadow root with `mode: "closed"`. Button and text `Closed shadow action` inlined only when both `maxDomDepth: 20` and `includeShadowTree: "all"`. Either flag alone does not. `script.callFunction` on `sharedId` returns button `innerHTML` from window realm and from sandbox. Page mutation observer 0; page-patched `innerHTML` getter 0 (normal page read moves it to 1). Document-level `button` query returns only 8 light-DOM buttons. `innerText` locators unsupported. `browsingContext.create` times out; `contextCreated` enough. WebKit has no equivalent.

### Copies

Question: Pixel self-check of patched static copy.

Results stated by Build:
- Quiet live shots differ by 0 %.
- Patched copy (values, adopted CSS, canvas clip, popover forced, scripts off) differs by 2.929 % / 2.969 % / 3.292 % on F1 (Chromium 201 ms, Firefox 444 ms, WebKit 787 ms).
- Pasting fixture’s known button back in (not a capture) drops to 0.022 % / 0.023 % / 0 %.
- F3 is 89.9 % / 89.6 % / 89.3 % on every browser because `showModal()` backdrop is not in static HTML. Putting the button back does not fix F3.

### What the page sees

Results stated by Build:
- `content()`, boxes, read-only isolated queries: 0.
- Default screenshots: 4 / 4 / 6 mutations a shot.
- `caret: 'initial'` plus animations disabled: 0 / 0 / 2. WebKit’s two are a STYLE added to HEAD and then removed.
- Wrapping `attachShadow` before load (page patch) returns the button on all three; supplied observer reports no new globals (stash name starts with `__`), but `attachShadow` is no longer native.

## 5. What failed

- Selector `queryAll` returning plain objects: `Expected a Node but got [object Object]` (immediate, ~2 ms).
- High-level Playwright paths to closed shadow on all browsers: count 0, text absent after strip.
- `browsingContext.create` on the BiDi path: times out.
- WebKit: no BiDi equivalent for the closed-shadow walk.
- F3 static copy: ~90 % pixel difference because modal backdrop is not serializable as HTML.

## 6. Worth keeping

- Isolated (`contentScript: true`) reads of boxes, styles and `elementFromPoint`: tier iso, cost ~1–7 ms, page notices nothing. No library.
- Raw Firefox BiDi `locateNodes` + both flags for closed shadows: tier out, page notices nothing (observer and patched getter 0). No library. Research-only until Playwright exposes it; the protocol itself is not a shippable runtime dependency.
- Quiet screenshot recipe (`caret: 'initial'`, animations disabled): reduces mutations to 0/0/2. No library.
- Patched static copy for open content: tier copy, usable once missing closed nodes are accounted for. No library.

PlayBlocks can ship only MIT, Apache-2.0, BSD, ISC, BlueOak or 0BSD at runtime. No additional libraries were used.

## 7. Cheapest to re-run

1. Isolated engine isolation checks and 61-node query timing (F1, all three browsers). Exact code not fully pasted; re-run the `contentScript: true` registration and the three isolation probes plus a query of all elements, median of 5.
2. 20×20 elementFromPoint grid agreement in isolated world (F1, all three). Re-run the grid, expect 400/400, observer 0.
3. BiDi locateNodes with both flags on `#host` (F1, Firefox only). Re-run the socket call and confirm the closed button text appears and observer stays 0.
4. Patched copy pixel diff on F1 (all three) plus the button-injection control. Re-run the build + screenshot + diff, expect ~3 % then ~0.02 %.
5. Quiet screenshot mutation counts (F1, all three). Re-run default vs `caret: 'initial'` + animations disabled.

## 8. Open questions

- Exact BiDi payload shape and whether nested or dynamically created closed roots are reachable the same way.
- Whether any WebKit inspector command can pierce closed shadows.
- How many missing nodes of which kinds produce how much layout shift in a static copy.
- Whether the residual WebKit STYLE mutations can be eliminated by a different capture path.
- Stability of `sharedId` across navigations or reloads.
```