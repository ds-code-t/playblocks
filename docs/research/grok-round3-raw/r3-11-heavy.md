**Short plan**

The three or four questions that matter most:

1. In a replayed copy (scripts on, REST stubbed), which internal fields or official hooks give reliable component names, props, handlers and state for React 18/19, Vue 3, Angular, Svelte 5 and Lit, and how much survives a production build versus development?

2. With scripts off, what residual DOM remains for each framework’s small app (toolbar + list + dialog + date picker), and how cleanly does that separate server HTML from client-drawn content?

3. On at least one real component library (MUI first), how often does the component name give a better semantic role than the accessibility tree alone?

4. What does forcing a hydration skip or blocking one framework bundle reveal about the SSR/CSR boundary?

I expect development builds and React/Vue to be richest, Svelte 5 and Lit to look more like native DOM or custom elements, and component names to beat generic AX roles on complex widgets (DatePicker, Dialog). A surprise would be production builds still exposing usable names, or scripts-off residual being almost empty even for SSR-capable frameworks, or official hooks requiring live-page injection that a copy cannot cleanly provide.

**BUILD BRIEF**

```
BUILD BRIEF – Session 11 framework-whisperer
Build your own small local apps (toolbar, list, dialog, date picker) for each framework. Serve them, record a HAR the same way as the fixtures recipe, then probe replayed copies (scripts on, REST stubbed) and static copies (scripts off). Do not import PlayBlocks. Record OS/browser/Playwright/Node versions, headless/headed. Measure median of 5 runs + min/max wall-clock ms where timing matters. Tag every claim RAN/SOURCE/IDEA/UNVERIFIED. Tier mostly “copy” or “page”. You may go beyond this list.

1. Plain HTML baseline
Question: What remains with scripts off (expected: everything)?
Fixture: own plain-HTML app (no framework).
Method: serve, capture static copy (scripts off), inspect DOM via Playwright page.evaluate / outerHTML for toolbar, list, dialog, date picker.
Measure: presence of all four widgets (yes/no), element count.
Stuck: all widgets present. Failed: any missing.
Tier: copy. Page notice: none. Licence: none.

2. Lit (web components)
Question: What residual DOM and custom-element / shadow-root info survives scripts-off and scripts-on replay? Do we get tag names as component names?
Fixture: own Lit app using official ESM/UMD.
Method: record HAR, replay copy, probe customElements.get, shadowRoot, and any Lit-specific fields (e.g. _litPart or element tag).
Measure: widget presence scripts-off; tag/component names scripts-on.
Stuck: custom element tags visible and usable as names. Failed: empty shadow or no tags.
Tier: copy. Page notice: none on copy. Licence: BSD-3-Clause (shippable).

3. React 19 (extend M33 React 18)
Question: Do fibres still give component names (SaveButton / Toolbar style), handlers (onClick) and state in a production build, in a replayed copy?
Fixture: own React 19 app (dev and prod builds).
Method: record HAR for both builds, replay, walk fibre tree via page.evaluate (find _reactFiber or equivalent, read type/name, memoizedProps, memoizedState).
Measure: names/handlers recovered (yes/no + examples), time to walk tree (median 5).
Stuck: names recovered in both builds. Failed: only dev or none.
Tier: copy. Page notice: none. Licence: MIT.

4. Vue 3
Question: Does __vueParentComponent (or equivalent) give component names, props, handlers in dev and prod replayed copies?
Fixture: own Vue 3 app (dev + prod).
Method: HAR replay, page.evaluate to read __vueParentComponent / $vnode / setup state.
Measure: names/props/handlers recovered, time.
Stuck: usable names in prod. Failed: only dev.
Tier: copy. Page notice: none. Licence: MIT.

5. Angular (current)
Question: What does ng.getComponent or __ngContext__ give in dev vs prod, and does the official DevTools hook work in a replayed copy?
Fixture: own Angular app (dev + prod).
Method: HAR replay, try ng.getComponent, walk context, check for DevTools global.
Measure: names recovered (examples), whether hook needs extra injection.
Stuck: names in at least dev. Failed: nothing in either.
Tier: copy. Page notice: none. Licence: MIT.

6. Svelte 5
Question: What internals (if any) or custom-element / rune data survive in a replayed copy, dev vs prod?
Fixture: own Svelte 5 app.
Method: HAR replay, probe for any $$ or svelte-specific fields, element dataset, or compiled markers.
Measure: names or useful state recovered.
Stuck: any useful component identity. Failed: pure DOM only.
Tier: copy. Page notice: none. Licence: MIT.

7. Component-name role hints (MUI first)
Question: On MUI (and optionally one other: Angular Material / Vuetify / Shoelace), how often does the component name give a better role than the AX tree?
Fixture: own small page using the library’s DatePicker, Dialog, Button, List.
Method: replayed copy, extract component name from internals + AX role/name via CDP or page.evaluate, compare.
Measure: count of cases where name is more specific (e.g. DatePicker vs textbox), examples.
Stuck: name better in >=50 % of complex widgets. Failed: never better.
Tier: copy. Page notice: none. Licence: MIT (all four).

Off-list creative (do at least these two):
8. Internal-tree vs DOM node ratio
Question: Walking the framework’s internal tree (fibres / Vue instances / etc.), how many nodes vs DOM nodes, and what is the wall-clock cost?
Method: in React 19 and Vue 3 replayed copies, recursive walk counting nodes, time median of 5.
Measure: ratio, median ms.
Stuck: walk completes and ratio reported. Failed: crash or hang.
Tier: copy.

9. Bundle-block / hydration-skip residual
Question: In a scripts-on copy, blocking the main framework bundle (or forcing hydration mismatch / skip) leaves what residual HTML, and does it clearly mark the SSR/CSR boundary?
Method: replay HAR but intercept and 404 the framework chunk, or evaluate to remove the framework global before hydration; inspect remaining DOM.
Measure: which widgets remain, any hydration comments or markers.
Stuck: clear residual difference visible. Failed: page blank or no difference.
Tier: copy.

Report exact code, exact output, versions, and catches for every RAN claim. You may add more experiments.
```