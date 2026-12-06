**What surprised you?**

I expected `isClickable` to track listeners (as in the prior M27 note on a span-as-link). It does not. On F1 it was false for every `<button>` (including those with click handlers) and true for the checkbox, summary, and text input, which have no listeners. A `contextmenu`-only button was also false. That is a different signal than I thought.

I expected the pointer and DOM `element.click()` channels to be close. They are not. DOM `click()` runs handlers on covered, hidden, zero-size, off-screen, and aria-disabled elements. Playwright’s real click (and often CDP mouse) does not. `force: true` still hits whatever is on top. That split is the main result.

I expected snapshot restore or a simple reload to cut the ~0.4 s/element cost in half or better. Reload was only ~14 % cheaper. `DOM.setOuterHTML` left dirty form state. `setContent` failed to reopen the popover and threw on a redeclared identifier. Fresh context stayed ~180–300 ms/element (five gestures). Parallel contexts on two cores topped out near 2×.

I expected F1 to have more states. Breadth-first click/hover to depth 3 produced only four real ones (checkbox × details). The other four were side-effects of a timed-out click that scrolled content-visibility text into view. Depth-2-only controls appeared on the extra page (confirm after reveal, spawned button, menu item after hover). The hover menu started open because the pointer rested at the top-left.

`CSS.forcePseudoState(':hover')` opened the menu and tooltip with zero `mouseover` events. Real hover fired the event and took far longer. Closed shadow was invisible to Playwright locators and visible to CDP pierce and the accessibility tree. Under a modal the accessibility tree collapsed, `elementFromPoint` returned the dialog, and CDP returned `::backdrop`.

**What would you push further?**

1. Stable state exploration. A state key that ignores text length and a mouse park away from (0,0) should collapse F1 to the four real states. Then measure how many depth-2 effects remain on the extra page and on a page that actually opens dialogs or virtual-list detail views. The current run is polluted by scroll side-effects.

2. Full clickability error rates against two ground truths. Truth A is “a pointer click changes state.” Truth B is “any channel (DOM click, force, hover, type, contextmenu) changes state or fires a stubbed request.” Build already sketched the matrix; a second pass should publish the counts and the exact false-positive and false-negative lists for role, listeners, `isClickable`, and cursor.

3. Keyboard reachability as a separate lens (creative). Tab order, Space, and Enter on every focusable element, compared with the pointer effect map. F1 already showed that Space/Enter on `#save` fire click events but change no field, and that `focus()` on an inert button does nothing. This is cheap on a copy and catches controls that are only keyboard-reachable.

**What should a second Build loop run?**

```BUILD LOOP 2
Second loop for the Prober. Re-test only the items marked “re-test” and say why. Measure median of 5 runs + min/max unless noted. Environment stays Chromium headless, Playwright, Node. Tier copy unless stated. Licence: Playwright Apache-2.0; no other libraries.

1. Clean BFS on F1 and extra page (re-test claims 24–25)
Question: With a state key that ignores text length / scroll side-effects, and with the mouse parked away from (0,0) before every action, how many distinct states does F1 have, and which depth-2 controls remain on the extra page?
Fixture: F1 (HAR replay) + extra page.
Method: Same BFS as before, but state key = checkbox + details.open + URL hash + open dialogs/popovers + presence of #confirm/#spawned/#menu. After every reload, history.replaceState to clear hash and mouse.move to a known empty point (e.g. 520,560). Depth 2, cap 50. Record only transitions that change the key.
Measure: distinct states, total ms, depth-2-only controls. Median of 3 runs.
Stuck: F1 collapses to 4 states; extra page still shows the three depth-2 controls. Failed: still >8 states on F1 or depth-2 controls disappear.
Tier: copy.

2. Signal error rates against two truths (re-test section 4.8)
Question: Exact false-positive and false-negative counts for role, listeners, isClickable, and cursor against (A) “pointer click changes state” and (B) “any channel changes state or fires a stubbed request.”
Fixture: F1 + extra page (HAR).
Method: Collect the four signals via CDP + page.evaluate. Run the pointer effect map and the any-channel effect map. Emit confusion matrices and the list of disagreeing ids.
Measure: counts, precision/recall, ms to collect signals. Median of 5.
Stuck: clear directional failures (isClickable misses no-listener buttons and contextmenu-only; role over-calls disabled/save). Failed: numbers unstable across runs.
Tier: copy.

3. Keyboard reachability lens
Question: Which elements are reachable and actionable by Tab / Space / Enter that the pointer map misses, and which pointer-reachable elements are not keyboard-reachable?
Fixture: F1 + extra page (HAR).
Method: On a fresh copy, walk the focusable set (querySelectorAll button, a, input, select, summary, [tabindex]). For each, focus then Space then Enter. Record focus moves, value changes, click events, and dialogs. Compare with the pointer effect map.
Measure: unique keyboard-only effects, ms per element. Median of 5.
Stuck: finds the known Space/Enter click-without-state on #save and the inert focus failure; any extra keyboard-only controls. Failed: no differences from pointer map.
Tier: copy.

4. forcePseudoState cost and fidelity at scale (re-test claim 13 and the 60 ms note)
Question: On 100 extra-page candidates, what is the median ms for CSS.forcePseudoState(:hover) + snapshot versus real mouse hover, and does it miss any menu/tooltip that real hover finds?
Fixture: extra page (or a generated list of hover hosts).
Method: For each candidate, forcePseudoState then read computed display / new text; separately mouse.move to center and read. Diff the revealed set.
Measure: ms/element, number of menus/tooltips found by each. Median of 5.
Stuck: forcePseudoState <10 ms/element and matches real hover on CSS menus. Failed: misses positioned menus or is slower than expected.
Tier: copy.

5. DOM-click sweep as a pre-filter (re-test claim 20)
Question: On a 1,000-button inert list, does an in-page element.click() sweep in <10 ms correctly mark the no-ops so that only state-changing candidates later receive a fresh-context pointer probe?
Fixture: F1 with targets=1000 (HAR).
Method: In-page click sweep (signature of form fields + open details + node count). Then pointer-probe only the ones that changed the signature. Compare total time and effect-map agreement with a full pointer run.
Measure: total ms, number of pointer probes avoided, agreement rate. Median of 3.
Stuck: sweep <10 ms, >90 % of candidates skipped, full agreement on the ones that matter. Failed: misses a real state change or is not faster.
Tier: copy.
```

**Your final version of the session file.**

```markdown
# Round 3 session 9: the prober (loop 1)

Date: 2026-12-05. All numbers are from commands run in this sandbox. Nothing was pushed. This is loop 1; a second loop is planned for clean BFS, signal error rates, and keyboard reachability.

## 1. Title, date, environment

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+ x86_64 |
| CPU | Intel Xeon Platinum 8481C @ 2.70GHz, 2 cores |
| RAM | 4,024,496 kB total, about 3.6 GB available at start |
| GPU / display | No `/dev/dri`. `DISPLAY` unset. Headless only. Headed not run. |
| Browser that ran | Chromium 156.0.8078.4 (Playwright Chrome for Testing), headless |
| Firefox | 157.0 downloaded. Launch failed (missing libs). |
| WebKit | 27.2 downloaded. Launch failed (missing libs). |
| Playwright | 1.64.0 |
| Node | v22.23.3 |
| Python | 3.10.22 (not used) |
| Viewport | 900 x 700 |

Could not run:

- Firefox: `libXcursor.so.1`, `libgtk-3.so.0`, `libgdk-3.so.0`, `libpangocairo-1.0.so.0`, `libcairo-gobject.so.2`, `libgdk_pixbuf-2.0.so.0`.
- WebKit: `libgtk-4.so.1`, `libgstreamer-1.0.so.0`, and the rest of the Playwright host check.
- F4 desktop apps. No Windows, so no WinForms. GTK libraries are the same ones Firefox wanted. Electron was not installed. Session 9 did not need them.
- No third-party URLs.

Fixture note: the lab server source is the shared F1/F2/F3 file. Template chunks are joined with `+` so the function returns one document. An extra local page (covered button, hover menu, tooltip, focus-within, disabled, aria-disabled, clipped, zero-size, off-screen, depth-2 spawn, fetch, alert, context menu, hash link) was served at `http://127.0.0.1:8802/extra`. Full source is section 7.1. One slip: the extra-list markup I generated was `</li` without `>`, so the parser also nested Save, OK and Pop action under `#many` (13, 103 and 1003 buttons instead of 10, 100 and 1000). Cost clicks used the first N, which were the Item buttons.

Matchers never read `data-truth`. Snapshots kept `id` only. Accessible name and tag were used to find the closed-shadow button.

## 2. Summary

- F1 in headless Chromium: 8 of 200 virtual rows, popover open, 31 light-DOM truth keys, no page errors. Firefox and WebKit would not start.
- A HAR replay with the lab server killed still drew the 8 rows and the typed form. CDP snapshot and `getEventListeners` added no `__` globals.
- Playwright locators, including role and text, do not see a closed shadow button (count 0). CDP pierce and the accessibility tree do. Page script `shadowRoot` is null.
- `DOMSnapshot.isClickable` was false for all 9 buttons on F1, including Save. It was true for the summary, the checkbox and the text input, which have no JS listeners. A button whose only listener is `contextmenu` was not clickable.
- Click channels disagree. DOM `element.click()` runs handlers on covered, hidden, zero-size, off-screen and aria-disabled controls. A real pointer click often does not. `force: true` still hits whatever is on top, not the locator's element.
- The hover menu was already open on a fresh page because the pointer sat on it at the top left. Moving the mouse away closed it. `CSS.forcePseudoState(':hover')` opened it again and fired no `mouseover`.
- F1's real click states are the checkbox and the details element, four combinations. A confirm button and a spawned button on the extra page appear only at depth 2. The menu item appears only after a hover.
- In-page `click()` of 1,000 inert item buttons is a few milliseconds and changes nothing. A Playwright click is about 33 ms each. A fresh context is about 110 to 180 ms each. Reload keeps the URL hash.
- A modal's hit test is not one answer: `elementFromPoint` returns the dialog, CDP returns `::backdrop`. The AX tree shrinks from 147 nodes to 30.
- For a composite, "role button" and "isClickable" are different lenses from "a pointer click changes state", and both are different from "DOM click runs a handler".

## 3. Results table

| # | Claim | Tag | Tier | What the page could notice | Numbers (ms) | Verdict |
|---|---|---|---|---|---|---|
| 1 | F1: 8 rows Order 1000–1007, popover open, 31 `[data-truth]`, form prepared, 0 page errors | RAN | out | Observer installed; after reset all counters 0. `__ticks` was 3 | one run | Holds |
| 2 | Firefox 157 and WebKit 27.2 do not launch | RAN | out | nothing | n/a | Cannot run |
| 3 | HAR replay, server killed, still 8 rows and closed shadow hidden from page JS. CDP adds no `__` keys | RAN | copy / out | Replay runs the page's own script | snapshot 1.8–2.7 | Holds |
| 4 | Closed shadow: Playwright count 0; CDP text "Closed shadow action"; AX role button; 9 buttons in the snapshot, 8 in the locator | RAN | out | nothing from the read | one run | Holds |
| 5 | `isClickable`: 0/9 buttons, summary true, `#name` true, `#agree` true. On 1,000 extra buttons, 0/1009 | RAN | out | nothing | F1 snap ~2; 1000-node snap median 19.7 (min 19.6 max 22.2, n=5) | Holds |
| 6 | `#agree` and `<summary>` change state on Playwright, DOM and CDP click. `#save` fires a click and changes no state | RAN | copy | click, focus | agree pw 33.4; DOM click ~6 | Holds |
| 7 | Covered: pointer hits `#cover`; alone, the button is on top. DOM click runs the handler. `force` still hits `#cover` | RAN | copy | click on the copy | pw timeout 700 | Holds |
| 8 | Inert: `element.inert` false, ancestor inert true. `elementFromPoint` returns BODY. DOM click's target is the button. CDP mouse target is BODY. Playwright click times out | RAN | copy | click / scroll while Playwright retries | timeout 700 | Holds |
| 9 | Disabled: no click event on pw, DOM, CDP or force. `aria-disabled`: Playwright says "element is not enabled"; DOM, CDP and force run the handler | RAN | copy | the successful DOM click | pw timeout 600–700 | Holds |
| 10 | Hidden confirm and zero-size: Playwright "not visible" / timeout. DOM click runs the handler. CDP "no-box" | RAN | copy | DOM click | DOM ~6 | Holds |
| 11 | Off-screen button box at y=-800. Playwright times out. DOM click runs the handler. CDP at that y hits HTML | RAN | copy | DOM click | one run | Holds |
| 12 | Clipped button center hits `#hashlink` (href becomes `#went`). The visible sliver's hit target is the button. Playwright click runs the button handler | RAN | copy | navigation hash, click | one run | Holds |
| 13 | After `mouse.move(520,560)` menu display is `none` and a cold click times out. Real hover sets `block` and `mouseover` 1. `forcePseudoState` sets `block` and `mouseover` 0, then the item click sets out to "menu" | RAN | copy | hover events only for the real hover; forced hover is style only | real hover ~69; force is one CDP call | Holds |
| 14 | Glass `pointer-events:none`: hit target is `#under`. Playwright hover times out, scrolls, and the content-visibility text appears (`innerText` was "") | RAN | copy | scroll, then the text is in `innerText` | scroll to y=72; timeout 800 | Holds |
| 15 | `#cv` has a 900×120 box at y=1813 (`content-visibility:auto`) but `innerText` is empty until scrolled | RAN | out | nothing until a later scroll | one run | Holds |
| 16 | F3 modal open. AX tree 30 nodes vs 147 on F1. `elementFromPoint` returns `dlg` at backdrop points. CDP returns `::backdrop` except on the dialog box. DOM click toggles the checkbox; Playwright click does not | RAN | copy / out | DOM click and a scroll during the failed Playwright click | pw timeout 700.2; AX 30 vs 147 | Holds |
| 17 | `DOM.getNodeForLocation` with 10.5,20.5: "Invalid parameters". Integers work | RAN | out | nothing | one run | Holds |
| 18 | `page.reload` keeps `#went` | RAN | copy | hash stays | before "", after "#went", after reload "#went" | Holds |
| 19 | Space and Enter on `#save` fire click events and change no field. `focus()` on `#inertbtn` leaves `activeElement` on `#agree` | RAN | copy | key events | one run | Holds |
| 20 | In-page `click()` of 1,000 Item buttons, page already open: median 8.3 ms total on a fresh document each run (min 6.3 max 11, n=5), 0 signature changes. A same-document repeat later median 5.2 (min 4.5 max 7.1, n=5) | RAN | copy | 1,000 synthetic clicks; state unchanged | 0.008 ms/el and 0.005 ms/el | Holds |
| 21 | Playwright serial click: 10 → median 343.3 (min 342.9 max 359.8), 34.3 ms/el, 0 hash changes. 100 → 3343.6 (min 3340.9 max 3377), 33.4 ms/el, 1 hash change. 1000 → one run 33424.2, 33.4 ms/el | RAN | copy | clicks and scrolling | n=5 except 1000 is n=1 | Holds |
| 22 | Reload + prepare + one click: 10 → median 1209.5 (5 runs), 121 ms/el. 100 → median 16509 (3 runs), 165 ms/el | RAN | copy | full reload | 100 not repeated 5 times | Holds |
| 23 | Fresh context per click: 10 at concurrency 1 median 1785.7 (5 runs), 179 ms/el. Concurrency 4: 10 → 1108.9 (111 ms/el, 5 runs); 100 → 11001.5 (110 ms/el, 3 runs); 1000 → 138368 (138 ms/el, 1 run) | RAN | copy | each copy is separate | 1000 is one run | Holds |
| 24 | F1 BFS depth 3: 28352 ms, 84 trials, 35 reloads, 8 recorded states. Four are checkbox × details. Four more are those plus a failed inert click whose timeout scrolled and changed `textLen` | RAN | copy | clicks on the copy | one run | Holds, with the false states called out |
| 25 | Extra-page BFS: 67788 ms, 236 trials, 111 reloads, 51 states (cap 50). Depth-2-only new controls: `#confirm` after `#reveal`, `#spawned` after `#spawn`, `#menuitem` after `hover:#hoverwrap`. Alert dialog is an edge, not a new DOM state | RAN | copy | clicks and hovers | one run | Holds |
| 26 | `performance` resource count did not move when the stubbed fetch ran. Playwright's request listener saw 1 `/api/` request | RAN | copy | the fetch | one run | Holds |

## 4. Experiments

Versions for every run: Node v22.23.3, Playwright 1.64.0, Chromium 156.0.8078.4, headless, 900×700. The lab was `research-prober/server.mjs` on 127.0.0.1:8801. The extra page was `extra-server.mjs` on 8802. HAR replays used `routeFromHAR(..., { notFound: 'abort' })` plus a stub that returns the 200 order strings. The server was killed after recording.

### 4.1 Fixture check (claims 1–2)

Question: does F1 come up in all three engines, and what can the page see after reset?

Code: section 7.3 (`check.mjs`). It launches the server, installs the shared observer, calls `prepare`, reads the DOM.

Exact output (Chromium succeeded; the other two threw):

```json
{"node":"v22.23.3","pw":"1.64.0","engines":{"chromium":{"version":"156.0.8078.4","snap":{"title":"Lab f1","rows":8,"first":"Order 1000","last":"Order 1007","popOpen":true,"truth":31,"shadowFromPage":false,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"newGlobals":[],"ticks":3,"name":"Ada Lovelace","agree":true,"size":"Large"},"errors":[],"ok":true},"firefox":{"ok":false,"error":"browserType.launch: Host system is missing dependencies to run browsers. Missing libraries: libXcursor.so.1 libgtk-3.so.0 libgdk-3.so.0 libpangocairo-1.0.so.0 libcairo-gobject.so.2 libgdk_pixbuf-2.0.so.0"},"webkit":{"ok":false,"error":"browserType.launch: Host system is missing dependencies. Missing libraries: libgstreamer-1.0.so.0 libgtk-4.so.1 libpangocairo-1.0.so.0 libgdk_pixbuf-2.0.so.0 libcairo-gobject.so.2 libgraphene-1.0.so.0 libxslt.so.1 libevent-2.1.so.7 libopus.so.0"}}}
```

Catch: the truth count 31 is light DOM. The shadow button is a 32nd key the page script cannot see. I did not use that key to find it.

### 4.2 Shadow, isClickable, hover, hit-test, cheap 1,000-click (claims 3–5, 7, 8, 13, 20)

Question: what can locators see, what does `isClickable` mark, does forced hover match a real hover, and what is on top?

Code that was run: section 7.2 (`cheap.mjs`), which starts both servers, then Chromium. The extra page it loads is section 7.1. Output below is that run, not a retype.

```json
{"browser":"156.0.8078.4","shadow":{"counts":{"buttons":8,"role":0,"text":0,"pierce":0,"pageShadow":false},"shadowRootType":"closed","text":"Closed shadow action","axBtn":["Closed shadow action"],"summaryClickable":true,"buttonN":9,"buttonC":0,"checks":{"name":true,"agree":true},"axNodes":147},"hover":{"moved":"none","coldErr":"TimeoutError: locator.click: Timeout 500ms exceeded.","real":{"menu":"block","over":1},"forced":{"menu":"block","over":0},"after":"menu","afterErr":null},"hit":{"hit":{"covered":"cover","cover":"cover","coveredAlone":"covered","clippedCenter":"hashlink"},"f1":{"glassTop":"under","glassPE":"none","inertTop":"BODY","inertProp":false,"closestInert":true,"rows":8,"pop":true}},"dom":{"samples":[{"ms":7.1,"changed":0,"n":1000},{"ms":6,"changed":0,"n":1000},{"ms":4.5,"changed":0,"n":1000},{"ms":4.6,"changed":0,"n":1000},{"ms":5.2,"changed":0,"n":1000}],"median":5.2,"min":4.5,"max":7.1,"per":0.0052}}
```

Catches: the 5.2 ms figure is five loops on one already-open document. The fresh-document figure is claim 20's 8.3 ms. `buttonN` 9 counts the shadow button inside the CDP snapshot; the Playwright locator count is 8. A composite built only from locators drops that button. One built from the AX tree keeps it.

Earlier CDP-only pass, no observer script, keys before and after were only `__ready` and `__ticks`. Added keys: none. Save listeners: `[]`.

### 4.3 Effect map (claims 6–12, 14, 19, 26)

Question: for each control, which gesture changes state, and which only fires an event?

Method: one HAR replay per page. For each control, gestures were hover, focus, Playwright click, DOM `click()`, CDP mouse at the box center, Playwright `force: true`, right-click, and typing `Z`. The page was reloaded only after a gesture that changed the hash (href, dialog, details, form values, node count, `#out`, text length, API resource count). Click events were counted with a window listener on the copy.

State changes that held on two F1 passes (`app` flag and keys for pw and DOM):

| id | pw / DOM / CDP / force | notes |
|---|---|---|
| `#agree` | all four set `agree` | no JS listener |
| `#det summary` | all four set `det` and text length | role `DisclosureTriangle`, no listener, `isClickable` true |
| `#name` | only typing `Z` changes `name` | click fires, value stays |
| `#size` | click changes nothing | role combobox, `isClickable` false |
| `#save`, `#under`, edit buttons | click event fires, keys stay empty | role button, `isClickable` false, cursor `default` |
| `#inertbtn` | pw timeout 700; DOM click target is the button; CDP mouse target is BODY when the box is on screen | `isClickable` false; AX node absent |
| `#dlg button` | pw "not visible"; DOM click fires; CDP `no-box` | dialog is closed on F1 |
| shadow button | Playwright `playwright-locator-0` (~2 ms). DOM and CDP clicks fire a window click. No state change | no listener |
| `#glass` | pw/hover timeout. Hover scrolled to y=72 and `#cv` innerText went from "" to "Content-visibility text, far down" (length 475 → 509) | not an effect of the glass |
| `#nodisp` | pw timeout; force "Element is not visible"; DOM click fires; CDP `no-box` | `display:none`, 0×0 even alone |
| `#cv` | hover scrolls 1523 px and then the click works | the section is off screen, not gone |

Extra page, same method, plus the later corrections in `fix.mjs` and `gap.mjs`:

| id | What happened |
|---|---|
| `#disabled` | pw, DOM, CDP and force: click count 0. No state change |
| `#ariadis` | pw: "element is not enabled" until timeout. DOM, CDP and force set out to the aria handler's text. `isClickable` true. Listener `click` |
| `#covered` | pw timeout. `force` and CDP: event target `#cover`, out unchanged. DOM click: target `#covered`, out `covered-clicked` |
| `#confirm` (hidden) | pw timeout; force "not visible"; CDP `no-box`; DOM click sets out `confirmed` without the reveal step |
| `#zero` | same split as confirm. DOM click works. CDP `no-box` |
| `#offbtn` | box `{x:0,y:-800,w:73.5,h:21}`. pw timeout. force "outside of the viewport". DOM click sets out. CDP click target is HTML |
| `#clippedbtn` | pw and DOM set out. CDP at the border-box center hits `#hashlink` and sets `#went`. In-context center top is `hashlink`; the visible sliver's top is the button. `clipped` true |
| `#hashlink` | isolated click: hash `""` → `#went`. `page.reload` leaves `#went` |
| `#netbtn` | Playwright sees 1 `/api/` request. In-page hash keys stay empty (`performance` resource count does not move) |
| `#alertbtn` | dialog message `sure?` on pw, DOM, CDP and force. No DOM-field change |
| `#right` | right-click sets out `ctx` and a mutation. Ordinary click does not. Listener type is `contextmenu` only. `isClickable` false |
| `#typein` | typing `Z` sets out. Click does not |
| `#reveal` / `#spawn` | pw and DOM show the next control or insert `#spawned` |
| `#menuitem` | cold, after moving the mouse: timeout, menu `none`. After real hover or `forcePseudoState`: click sets out `menu` |
| `#hoverwrap` / `#tipwrap` / `#focusbox` | no listeners, `isClickable` false, cursor `auto`. Hover or focus-within shows the hidden text. Mutation count stays 0 |

`#pop` button has no id (the truth key is not an id). `#pop button` has a box at about (632, 207) and Playwright click succeeds. `#bottom` also has no id. `getByText('Bottom text far below the fold')` has a box at y=4933; hover scrolls to y=4263 and the page sees one scroll. Looking them up as `#pop-btn` and `#bottom` waited 30 s and failed. That was my selector bug, recorded in section 5.

Keyboard, one F1 replay: Space on `#save` increments the click count and changes no hash field. Enter increments it again. Space on `#agree` toggles `agree`. `focus('#inertbtn')` returns without error and `activeElement` stays `#agree` (prepare left it there). The Space that followed toggled the checkbox, not the inert button.

Second full F1 gesture pass was not identical (`det: false`). The unstable part is text length after a failed hover scrolls `#cv` into view, and the hover menu when the pointer starts on it. Checkbox and details keys matched.

### 4.4 In context against alone (claim 9, 15)

Question: for every id, is it covered, clipped, off-screen, zero-size, inert or disabled, and does hiding everyone else change the hit target?

Method: one `page.evaluate` on the replay. "Alone" sets `visibility:hidden` on every node that is not the element or an ancestor, then hit-tests, then restores. Viewport 900×700.

| id | box | flags | on top in context | on top alone |
|---|---|---|---|---|
| `#under` | 180×40 at y=72 | — | yes (`under`) | yes |
| `#glass` | 180×40 at y=72 | `pointer-events:none` | no, top is `under` (glass is not even in the stack) | no, top is `stage` |
| `#inertbtn` | 82×21 at y=240 | `element.inert` false, `closest('[inert]')` true | no, top is BODY | no |
| `#nodisp` | 0×0 | `display:none` | no | no, still 0×0 |
| `#dlg` (F1, closed) | 0×0 | `display:none` | no | no |
| `#pop` | 198×34 at y=200 | popover open | yes | yes |
| `#cv` | 900×120 at y=1813 | `content-visibility:auto`, off screen | no | no, still off |
| `#host` | 900×21 at y=144 | closed shadow inside | top is `host`, not the inner button | `host` |
| `#ah`, `#ghost` | have boxes | aria-hidden / white text | yes, they are hit targets | yes |
| `#covered` | 140×36 | — | no, top is `cover` | yes, top is `covered` |
| `#cover` | 140×36 | the overlay | yes | yes |
| `#clippedbtn` | 70×51, parent clip 72×24 | clipped | center top is `hashlink`; sliver top is the button | center still not the button (the clip remains) |
| `#zero` | 0×0 | — | no | no |
| `#confirm` | 0×0 | `hidden` | no | no |
| `#offbtn` | 74×21 at y=-800 | off | no | no |
| `#disabled` | 68×21 | `disabled` true | yes (it is on top; it still will not fire) | yes |
| `#ariadis` | 93×21 | `aria-disabled=true`, not `disabled` | yes | yes |
| `#menu` / `#menuitem` | had boxes during the table | the pointer was on `#hoverwrap` at y=0, so `:hover` was already on | yes, top `menuitem` | yes |

`#clear` has no id, so it is not in this id table. `#scrollbox` and `#vlist` are on top; the top node is an inner DIV, which is a child, so the box itself is not "covered".

For a composite: covered means the pointer and the DOM click disagree. Inert and `pointer-events:none` are skipped by hit testing even when alone. Disabled is on top and still dead. Off-screen and `content-visibility` stay off screen when you only hide siblings.

### 4.5 F3 modal (claim 16–17)

Question: with the dialog already open, what is the hit target and what still runs?

Replay of `/f3` (no `prepare`; the page script fills the form and calls `showModal`). Ready check: dialog open, name "Ada Lovelace", banner present, save text "Save changes".

`Accessibility.getFullAXTree`: 30 nodes. The same call on F1 returned 147. `#agree` in that tree was role `none`, ignored. `#save` had no AX node. The shadow button's AX node was ignored.

`elementFromPoint` at (20,80), (450,360) and (80,200) all returned `dlg`.

`DOM.getNodeForLocation` (integers):

| x,y | node |
|---|---|
| 20,80 | `::backdrop` |
| 450,360 | `DIALOG` id `dlg` |
| 80,200 | `::backdrop` |
| 700,30 | `::backdrop` |

Floats 10.5, 20.5: `Protocol error (DOM.getNodeForLocation): Invalid parameters`.

Playwright click `#agree`: timeout 700.2 ms, click count 0, scrollDelta 175, text length changed (the same content-visibility side effect), `agree` did not change. DOM click: `agree` toggled, click count 1, no scroll. Playwright click `#under`: timeout, click count 0. DOM click `#under`: click event fired, no state change (no listener).

For a composite: under a modal, "the AX tree", "elementFromPoint" and "CDP hit test" are three different pictures. A DOM click is not evidence that a pointer can reach the control.

### 4.6 State exploration (claims 24–25)

Question: how many states does a click/hover/focus walk reach by depth 3, and what shows up only at depth 2?

Method: HAR replay. After every reload, `history.replaceState` cleared a leftover hash and the mouse moved to (520, 560) so the hover menu started closed. State key = the page hash plus whether menu, tip, secret and `#spawned` were showing. An action that did not change the key was not reloaded. New keys were queued up to depth 3, capped at 50 states. Actions were every `button, a[href], input, select, summary`, plus hover on the two hover hosts and focus on `#focusbox`.

F1, one run: 28,352 ms, 84 trials, 35 reloads, 8 states. Paths:

- `[]`
- `[#agree]`
- `[#inertbtn]` (Playwright timeout; the hash still changed, from the scroll)
- `[summary]`
- `[#agree, #inertbtn]`
- `[#agree, summary]`
- `[#inertbtn, summary]`
- `[#agree, #inertbtn, summary]`

The four real ones are checkbox × details. Nothing else on F1 changes state. The dialog never opens. Save and the edit buttons are not edges. No F1 effect needs depth 2.

Extra page, one run: 67,788 ms, 236 trials, 111 reloads, 51 states. Depth-1 new states included `#reveal`, `#spawn`, `#clippedbtn`, `#hashlink`, hover menu, hover tip, focus secret. The alert dialog was an edge (`sure?`) and not a new DOM state. The stubbed fetch did not change the key.

New at depth 2, not available as a successful cold click:

- `#reveal` then `#confirm`
- `#spawn` then `#spawned`
- `hover:#hoverwrap` then `#menuitem`

Those three are why a one-shot click map is not the whole effect map. DOM `click()` on `#confirm` while it is still `hidden` does run the handler (section 4.3), so "depth 2" is about Playwright reachability, not about the DOM method.

### 4.7 Cost (claims 20–23)

Question: milliseconds per element at 10, 100 and 1,000, for four ways of isolating the click.

Page: HAR of `/f1?targets=N`. Clicks are the first N buttons under `#many` (the Item buttons; see the `</li` slip). "Changed" for the in-page loop is a signature of href, details, checkbox, name and node count. The Playwright loop compared the fuller page hash.

In-page `element.click()` loop, new document each of 5 runs (loop time only):

| N | median | min | max | changed |
|---|---|---|---|---|
| 10 | 0.3 | 0.2 | 0.4 | 0 |
| 100 | 1.1 | 1.1 | 1.5 | 0 |
| 1000 | 8.3 | 6.3 | 11.0 | 0 |

Playwright `locator.click`, serial, page loaded once per run:

| N | runs | median total | min | max | ms/el | hash changes |
|---|---|---|---|---|---|---|
| 10 | 5 | 343.3 | 342.9 | 359.8 | 34.3 | 0 |
| 100 | 5 | 3343.6 | 3340.9 | 3377 | 33.4 | 1 |
| 1000 | 1 | 33424.2 | — | — | 33.4 | not fully checked; every 50th compare saw 0 |

The one hash change in the N=100 Playwright run was not attributed. The in-page signature, which ignores text length, changed 0 times. A failed or scrolling click can change text length when `#cv` starts rendering. I am not calling that a button effect.

Reload the same page, `prepare`, click one:

| N | runs | median total | min | max | ms/el |
|---|---|---|---|---|---|
| 10 | 5 | 1209.5 | 1142.9 | 1210.3 | 121 |
| 100 | 3 | 16509 | 16192.3 | 16527.7 | 165 |

Fresh context, HAR route, `prepare`, one click, close. Concurrency is how many contexts at once:

| N | conc | runs | median total | min | max | ms/el |
|---|---|---|---|---|---|---|
| 10 | 1 | 5 | 1785.7 | 1751.9 | 1916.5 | 179 |
| 10 | 4 | 5 | 1108.9 | 1092.3 | 1179.5 | 111 |
| 100 | 4 | 3 | 11001.5 | 10938.6 | 11095.8 | 110 |
| 1000 | 4 | 1 | 138368 | — | — | 138 |

The 1,000-button page costs more per fresh context (138 vs 110) because each copy parses a bigger document. Four contexts help versus one, on 2 cores, by about 1.6× at N=10 (179 → 111).

`DOMSnapshot` on that page, 5 times, page already open: median 19.7 ms (min 19.6, max 22.2). The first snapshot in a new session was 33.6 ms. Node count 3,129. Buttons 1,009. `isClickable` buttons 0. AX nodes 5,151.

For a composite: screen the no-op controls with one in-page pass on a copy (under 10 ms for 1,000). Spend a fresh copy only on the ones that change state, or batch the ones that do not.

### 4.8 Clickability against the effect map

Truth A, "Playwright click changes state" (cold page, pointer not left on the hover menu): yes for `#agree`, summary, `#reveal`, `#spawn`, `#clippedbtn`, `#hashlink`, `#netbtn`, `#alertbtn`. Also yes for `#focusbox` and `#tipwrap` because the click shows hidden text (text length / display), with no listener.

Truth B, "some channel changes state or a dialog or a stubbed request fires": Truth A, plus `#ariadis`, `#covered`, `#confirm`, `#zero`, `#offbtn` (DOM click), `#right` (context menu), `#name` (typing), `#hoverwrap` (hover).

`isClickable` on this set:

- Matches Truth A for the native checkbox, summary, link, and the buttons that have a `click` listener and are actually hittable.
- False positives against Truth A: `#ariadis`, `#covered`, `#confirm`, `#zero`, `#offbtn`, `#menuitem` (listener and `isClickable`, but the pointer cannot land until the menu is open), `#name` if the question was the click rather than typing.
- False negatives against Truth B: `#hoverwrap`, `#right`, and any summary-like control you only looked at as a button. `#right` has a `contextmenu` listener and `isClickable` false.
- Role `button` is a false positive for `#save`, `#under`, the edit buttons and `#disabled` if truth is "state changes". It is a true positive if truth is "a click event fires" (`#save` does fire one).
- Cursor `pointer` was true for `#hashlink` and false for every button measured (`default`). It finds the link and misses every button.
- AX role is absent for `#inertbtn`, `#confirm` (hidden), `#ah` (aria-hidden) and `#nodisp`. Hidden controls can still have `isClickable` true (`#confirm`, `#menuitem`).

I am not publishing one percentage. The four signals fail in different directions, and the direction is the result.

## 5. What failed

- Firefox and WebKit launch, text in section 1.
- `getByRole` / `getByText` / `#host >> button` on the closed shadow button: count 0. Not an exception, a miss.
- Selectors `#pop-btn` and `#bottom`: those strings are truth keys, not ids. `locator.evaluate` and `boundingBox` waited for the default 30 s: `Timeout 30000ms exceeded`. The elements exist as `#pop button` and the bottom paragraph's text.
- Generated `</li` without `>` on the extra target list. `#many button` therefore also matched Save, OK and Pop action (counts 13, 103, 1003). The timed clicks were still the Item buttons at index `< N`.
- First F1 effect-map pass versus the second: not identical, because text length moves when a failed action scrolls, and because a fresh page can already be `:hover` at the top left.
- F1 BFS recorded 8 states. Four of them are the inert-button timeout, which scrolls and changes text length. They are not application states.
- N=100 Playwright loop: 1 of 100 clicks changed the full hash. The key was not logged. The cheap signature changed 0 times.
- `page.reload` does not clear `location.hash`. An earlier clipped-button CDP click left `#went`, so a later hash-link click in the big map looked like a no-op. An isolated goto showed `""` → `#went`.
- `CSS.forcePseudoState` and the AX tree are Chromium CDP. They were not tried on Firefox or WebKit, because those browsers did not launch.
- No Windows app, no GTK, no Electron.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| CDP `DOM.getDocument` pierce + AX tree for closed shadow | out | one round trip | Playwright locators miss it; the AX tree has it | Chromium, no extra library |
| `DOMSnapshot.isClickable` plus cursor | out | ~2 ms on F1, ~20 ms at ~3,000 nodes | False for no-listener buttons, true for checkbox, summary, link, text input. False for `contextmenu`-only. Ignores hover CSS | Chromium CDP |
| `DOMDebugger.getEventListeners` | out | per node, after `DOM.resolveNode` | Sees `scroll` on `#vlist`, `click` vs `contextmenu` vs `input`. Adds no page globals | Chromium CDP |
| In-page `click()` sweep on a copy | copy | ~8 ms / 1,000 | Not a pointer. Runs handlers on covered, hidden, inert (event still fires), zero-size. Disabled still refuses | none |
| Playwright click as the pointer lens | copy | ~33 ms each | Scrolls, times out on inert / disabled / aria-disabled / covered / hidden. `force:true` hits the topmost element, not the target | Playwright Apache-2.0 |
| Fresh context only after a state change | copy | ~110–180 ms each | Reload keeps the hash. Move the mouse off (0,0) or hover menus start open | Playwright Apache-2.0 |
| `CSS.forcePseudoState` | out, on a copy | one call | Opens `:hover` / `:focus-within` with no `mouseover` and no mutation. The page's computed style does change if it looks | Chromium CDP |
| Hide-siblings hit test ("alone") | copy | one evaluate | Separates covered from clipped, inert, and `pointer-events:none` | none |
| CDP `getNodeForLocation` vs `elementFromPoint` on a modal | out | one call | Backdrop is a pseudo-element only on the CDP side. Integers only | Chromium CDP |
| BFS with a state key, depth 2 | copy | ~28 s on F1, ~68 s on the extra page | Do not put text length in the key. Rescan for nodes inserted by the previous click | none |

Playwright is Apache-2.0. These probes added no GPL or AGPL library. Chromium itself is not something PlayBlocks ships. The CDP calls ride on the browser the tests already launch.

## 7. Cheapest to re-run

Three programs, each one run, each under two minutes. They need Node, Playwright and Chromium, plus the shared `server.mjs` and `prepare.mjs` from the fixtures file (and `observer.mjs` for 7.3 only). No HAR. No third-party URL. Playwright was 1.64.0, Chromium 156.0.8078.4, headless, Node v22.23.3.

`probes.mjs` (the effect map, BFS and cost loops) is 51,012 bytes. It is not pasted. Even with the prose in section 4 removed it would pass the size cap. The tables in section 4 are its measured output.

### 7.1 Extra page (claims 7, 9, 11–13)

Save as `extra-server.mjs` next to the fixtures. `node extra-server.mjs` prints `extra on http://127.0.0.1:8802/extra`.

```js
// Extra local page for probes F1 does not contain.
// Covered button, hover menu, tooltip, focus-within, disabled, aria-disabled,
// clipped, zero-size, off-screen, depth-2 spawn, fetch, alert, contextmenu, hash link.
// node extra-server.mjs [port]   default 8802
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ITEMS = JSON.stringify(Array.from({ length: 200 }, (_, i) => `Order ${1000 + i}`));
export const EXTRA_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Extra probe</title>
<style>
  body{margin:0;font:14px sans-serif}
  #hoverwrap{position:relative;display:inline-block;padding:6px;background:#def}
  #menu{display:none;position:absolute;left:0;top:100%;background:#fff;border:1px solid #000;z-index:3}
  #hoverwrap:hover #menu{display:block}
  #tipwrap{position:relative;display:inline-block;margin-left:12px}
  #tipwrap .tip{display:none;position:absolute;left:0;top:100%;background:#ffd;border:1px solid #aa0}
  #tipwrap:hover .tip{display:block}
  #focusbox{display:inline-block;margin-left:12px;padding:4px;border:1px solid #888}
  #focusbox .secret{display:none}
  #focusbox:focus-within .secret{display:block}
  #stage{position:relative;height:70px;margin-top:8px}
  #covered{position:absolute;left:10px;top:10px;width:140px;height:36px}
  #cover{position:absolute;left:10px;top:10px;width:140px;height:36px;background:rgba(0,0,0,.35);z-index:2}
  #clipper{width:70px;height:22px;overflow:hidden;border:1px solid #888}
  #zero{width:0;height:0;padding:0;border:0;overflow:hidden}
  #off{position:absolute;top:-800px;left:0}
</style></head><body>
<div id="hoverwrap">Hover me<div id="menu"><button id="menuitem">Menu item</button></div></div>
<div id="tipwrap">Tip host<span class="tip" id="tip">Tooltip text</span></div>
<div id="focusbox" tabindex="0">Focus me<span class="secret" id="secret">Focus secret</span></div>
<button id="disabled" disabled>Disabled</button>
<button id="ariadis" aria-disabled="true">Aria disabled</button>
<button id="reveal">Reveal next</button>
<button id="confirm" hidden>Confirm depth2</button>
<button id="spawn">Spawn button</button>
<div id="stage"><button id="covered">Covered button</button><div id="cover"></div></div>
<div id="clipper"><button id="clippedbtn">Clipped label long</button></div>
<button id="zero">Z</button>
<a id="hashlink" href="#went">Hash link</a>
<button id="netbtn">Fetch</button>
<button id="alertbtn">Alert</button>
<input id="typein">
<button id="right">Right click me</button>
<div id="off"><button id="offbtn">Offscreen</button></div>
<p id="plain">Just text</p>
<div id="out"></div>
<script>
document.getElementById('reveal').onclick = () => { document.getElementById('confirm').hidden = false; };
document.getElementById('confirm').onclick = () => { document.getElementById('out').textContent = 'confirmed'; };
document.getElementById('spawn').onclick = () => {
  if (!document.getElementById('spawned')) {
    const b = document.createElement('button');
    b.id = 'spawned'; b.textContent = 'Spawned';
    b.onclick = () => { document.getElementById('out').textContent = 'spawned-clicked'; };
    document.body.appendChild(b);
  }
};
document.getElementById('netbtn').onclick = () => fetch('/api/items');
document.getElementById('alertbtn').onclick = () => alert('sure?');
document.getElementById('typein').addEventListener('input', (e) => { document.getElementById('out').textContent = 'typed:' + e.target.value; });
document.getElementById('covered').onclick = () => { document.getElementById('out').textContent = 'covered-clicked'; };
document.getElementById('menuitem').onclick = () => { document.getElementById('out').textContent = 'menu'; };
document.getElementById('right').addEventListener('contextmenu', (e) => { e.preventDefault(); document.getElementById('out').textContent = 'ctx'; });
document.getElementById('offbtn').onclick = () => { document.getElementById('out').textContent = 'off-clicked'; };
document.getElementById('clippedbtn').onclick = () => { document.getElementById('out').textContent = 'clipped-clicked'; };
document.getElementById('zero').onclick = () => { document.getElementById('out').textContent = 'zero-clicked'; };
document.getElementById('ariadis').onclick = () => { document.getElementById('out').textContent = 'aria-clicked'; };
window.__ready = true;
</script></body></html>`;

const port = Number(process.argv[2] || 8802);
createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/items') {
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(ITEMS);
  }
  if (u.pathname === '/favicon.ico') { r.writeHead(204); return r.end(); }
  if (u.pathname === '/extra') {
    r.writeHead(200, { 'content-type': 'text/html' });
    return r.end(EXTRA_HTML);
  }
  r.writeHead(404); r.end('use /extra');
}).listen(port, '127.0.0.1', () => console.log(`extra on http://127.0.0.1:${port}/extra`));
```

### 7.2 Shadow, isClickable, hover, hit-test, 1,000 DOM clicks (claims 4, 5, 7, 8, 13, 20)

Save as `cheap.mjs` in the same folder. `node cheap.mjs`.

Exact output of the run is the JSON in section 4.2. The five click-loop samples will move a little. That run: samples 7.1, 6, 4.5, 4.6, 5.2; median 5.2; min 4.5; max 7.1; changed 0; n=1000. This is five loops on one already-open document, not the fresh-document 8.3 ms in section 4.7.

```js
// Four cheap checks. Self-contained besides the local fixtures and Playwright.
// Starts the lab, records nothing, drives Chromium headless.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { prepare } from './prepare.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const child = spawn(process.execPath, [ROOT + 'server.mjs', '8801'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('server')), 8000);
  child.stdout.on('data', (d) => { if (String(d).includes('lab on')) { clearTimeout(t); res(); } });
});
const extra = spawn(process.execPath, [ROOT + 'extra-server.mjs', '8802'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('extra')), 8000);
  extra.stdout.on('data', (d) => { if (String(d).includes('extra on')) { clearTimeout(t); res(); } });
});

const b = await chromium.launch({ headless: true });
const out = { browser: b.version() };

// 1. closed shadow: Playwright vs CDP, and isClickable
{
  const c = await b.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:8801/f1');
  await prepare(p);
  const counts = {
    buttons: await p.locator('button').count(),
    role: await p.getByRole('button', { name: 'Closed shadow action' }).count(),
    text: await p.getByText('Closed shadow action').count(),
    pierce: await p.locator('#host >> button').count(),
    pageShadow: await p.evaluate(() => !!document.getElementById('host').shadowRoot),
  };
  const client = await c.newCDPSession(p);
  await client.send('DOM.enable');
  await client.send('Accessibility.enable');
  const { root } = await client.send('DOM.getDocument', { depth: -1, pierce: true });
  const host = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#host' });
  const hd = await client.send('DOM.describeNode', { nodeId: host.nodeId, pierce: true });
  const sr = hd.node.shadowRoots[0];
  const pushed = await client.send('DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds: [sr.backendNodeId] });
  const btn = await client.send('DOM.querySelector', { nodeId: pushed.nodeIds[0], selector: 'button' });
  const resolved = await client.send('DOM.resolveNode', { nodeId: btn.nodeId });
  const called = await client.send('Runtime.callFunctionOn', { objectId: resolved.object.objectId, functionDeclaration: 'function(){ return this.textContent; }' });
  const ax = await client.send('Accessibility.getFullAXTree');
  const axBtn = ax.nodes.filter((n) => n.role?.value === 'button' && (n.name?.value || '').includes('Closed')).map((n) => n.name.value);
  const snap = await client.send('DOMSnapshot.captureSnapshot', { computedStyles: ['cursor'] });
  const S = (i) => snap.strings[i] ?? '';
  const nodes = snap.documents[0].nodes;
  const click = new Set(nodes.isClickable?.index || []);
  let summary = null, buttonN = 0, buttonC = 0, checks = {};
  for (let i = 0; i < nodes.nodeType.length; i++) {
    if (nodes.nodeType[i] !== 1) continue;
    const name = S(nodes.nodeName[i]);
    if (name === 'SUMMARY') summary = click.has(i);
    if (name === 'BUTTON') { buttonN++; if (click.has(i)) buttonC++; }
    if (name === 'INPUT') {
      const attrs = nodes.attributes[i] || [];
      let id = '';
      for (let a = 0; a < attrs.length; a += 2) if (S(attrs[a]) === 'id') id = S(attrs[a + 1]);
      if (id === 'agree' || id === 'name') checks[id] = click.has(i);
    }
  }
  out.shadow = { counts, shadowRootType: sr.shadowRootType, text: called.result.value, axBtn, summaryClickable: summary, buttonN, buttonC, checks, axNodes: ax.nodes.length };
  await client.detach();
  await c.close();
}

// 2. hover: real vs CSS.forcePseudoState
{
  const c = await b.newContext({ viewport: { width: 900, height: 700 } });
  await c.addInitScript(() => {
    window.__n = { over: 0, click: 0 };
    addEventListener('mouseover', () => window.__n.over++, true);
    addEventListener('click', () => window.__n.click++, true);
  });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:8802/extra');
  await p.waitForFunction(() => window.__ready);
  await p.mouse.move(520, 560);
  const moved = await p.evaluate(() => getComputedStyle(document.getElementById('menu')).display);
  let coldErr = null;
  try { await p.locator('#menuitem').click({ timeout: 500 }); } catch (e) { coldErr = String(e).split('\n')[0]; }
  await p.mouse.move(520, 560);
  await p.evaluate(() => { window.__n.over = 0; });
  await p.hover('#hoverwrap');
  const real = await p.evaluate(() => ({ menu: getComputedStyle(document.getElementById('menu')).display, over: window.__n.over }));
  await p.mouse.move(520, 560);
  const client = await c.newCDPSession(p);
  await client.send('DOM.enable'); await client.send('CSS.enable');
  const { root } = await client.send('DOM.getDocument', { depth: 1, pierce: true });
  const q = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#hoverwrap' });
  await p.evaluate(() => { window.__n.over = 0; window.__n.click = 0; });
  await client.send('CSS.forcePseudoState', { nodeId: q.nodeId, forcedPseudoClasses: ['hover'] });
  const forced = await p.evaluate(() => ({ menu: getComputedStyle(document.getElementById('menu')).display, over: window.__n.over }));
  let after = null, afterErr = null;
  try { await p.locator('#menuitem').click({ timeout: 500 }); after = await p.evaluate(() => document.getElementById('out').textContent); }
  catch (e) { afterErr = String(e).split('\n')[0]; }
  out.hover = { moved, coldErr, real, forced, after, afterErr };
  await client.detach(); await c.close();
}

// 3. covered / inert / glass hit test
{
  const c = await b.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:8802/extra');
  await p.waitForFunction(() => window.__ready);
  await p.mouse.move(520, 560);
  const hit = await p.evaluate(() => {
    function top(id) {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const t = document.elementFromPoint(x, y);
      return t ? (t.id || t.tagName) : null;
    }
    function alone(id) {
      const el = document.getElementById(id);
      const keep = new Set();
      let n = el; while (n) { keep.add(n); n = n.parentElement; }
      const prev = [];
      for (const node of document.querySelectorAll('body *')) {
        if (keep.has(node) || el.contains(node)) continue;
        prev.push([node, node.style.visibility]);
        node.style.visibility = 'hidden';
      }
      const t = top(id);
      for (const [node, v] of prev) node.style.visibility = v;
      return t;
    }
    return {
      covered: top('covered'), cover: top('cover'), coveredAlone: alone('covered'),
      clippedCenter: top('clippedbtn'),
    };
  });
  await p.goto('http://127.0.0.1:8801/f1');
  await prepare(p);
  await p.mouse.move(520, 560);
  const f1 = await p.evaluate(() => {
    const g = document.getElementById('glass');
    const r = g.getBoundingClientRect();
    const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const ib = document.getElementById('inertbtn');
    const ir = ib.getBoundingClientRect();
    const it = document.elementFromPoint(ir.left + ir.width / 2, ir.top + ir.height / 2);
    return {
      glassTop: t ? (t.id || t.tagName) : null,
      glassPE: getComputedStyle(g).pointerEvents,
      inertTop: it ? (it.id || it.tagName) : null,
      inertProp: ib.inert,
      closestInert: !!ib.closest('[inert]'),
      rows: document.querySelectorAll('#vlist .row').length,
      pop: document.getElementById('pop').matches(':popover-open'),
    };
  });
  out.hit = { hit, f1 };
  await c.close();
}

// 4. in-page click cost, 5 runs, targets=1000. Signature ignores text length.
{
  const c = await b.newContext({ viewport: { width: 900, height: 700 } });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:8801/f1?targets=1000');
  await prepare(p);
  const samples = [];
  for (let i = 0; i < 5; i++) {
    const r = await p.evaluate(() => {
      const sig = () => [location.href, document.getElementById('det').open, document.getElementById('agree').checked, document.getElementById('name').value, document.getElementsByTagName('*').length].join('|');
      const btns = [...document.querySelectorAll('#many button')].filter((b) => b.id !== 'save' && b.textContent.startsWith('Item')).slice(0, 1000);
      const t0 = performance.now();
      let changed = 0;
      for (const b of btns) { const a = sig(); b.click(); if (sig() !== a) changed++; }
      return { ms: +(performance.now() - t0).toFixed(1), changed, n: btns.length };
    });
    samples.push(r);
  }
  const ms = samples.map((s) => s.ms).sort((a, b) => a - b);
  out.dom = { samples, median: ms[2], min: ms[0], max: ms[4], per: +(ms[2] / samples[0].n).toFixed(4) };
  await c.close();
}

await b.close();
child.kill('SIGKILL'); extra.kill('SIGKILL');
console.log(JSON.stringify(out, null, 2));
```

### 7.3 Fixture check, three engines (claims 1–2)

Save as `check.mjs` in the same folder. `node check.mjs`.

Exact output is the JSON in section 4.1. Chromium: 8 rows, Order 1000 through Order 1007, popover open, 31 truth keys, observer all zeros after reset, no page errors. Firefox and WebKit throw the missing-library errors in that JSON.

```js
import { chromium, firefox, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import { OBSERVER } from './observer.mjs';
import { prepare } from './prepare.mjs';

const port = 8801;
const srv = spawn('node', ['server.mjs', String(port)], { cwd: new URL('.', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('server timeout')), 5000);
  srv.stdout.on('data', (d) => { if (String(d).includes('lab on')) { clearTimeout(t); res(); } });
  srv.stderr.on('data', (d) => process.stderr.write(d));
});

const out = { node: process.version, pw: null, browsers: {}, fixture: null, engines: {} };
const pkg = await import('playwright/package.json', { with: { type: 'json' } }).catch(() => null);
out.pw = pkg?.default?.version || 'unknown';

async function tryBrowser(name, launcher) {
  const rec = { name };
  try {
    const b = await launcher.launch({ headless: true });
    rec.version = b.version();
    const c = await b.newContext({ viewport: { width: 900, height: 700 } });
    await c.addInitScript(OBSERVER);
    const p = await c.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto(`http://127.0.0.1:${port}/f1`);
    await prepare(p);
    await p.evaluate(() => window.__resetSeen());
    const snap = await p.evaluate(() => {
      const rows = document.querySelectorAll('#vlist .row');
      const pop = document.getElementById('pop');
      return {
        title: document.title,
        rows: rows.length,
        first: rows[0]?.textContent || null,
        last: rows[rows.length - 1]?.textContent || null,
        popOpen: pop.matches(':popover-open'),
        truth: document.querySelectorAll('[data-truth]').length,
        shadowFromPage: !!document.getElementById('host').shadowRoot,
        shadowText: document.getElementById('host').shadowRoot?.textContent || null,
        seen: window.__seen,
        newGlobals: window.__newGlobals(),
        ticks: window.__ticks,
        name: document.getElementById('name').value,
        agree: document.getElementById('agree').checked,
        size: document.getElementById('size').value,
        canvas: document.getElementById('cv2').toDataURL().slice(0, 32),
      };
    });
    rec.snap = snap;
    rec.errors = errors;
    await b.close();
    rec.ok = true;
  } catch (e) {
    rec.ok = false;
    rec.error = String(e.stack || e).slice(0, 800);
  }
  return rec;
}

out.engines.chromium = await tryBrowser('chromium', chromium);
out.engines.firefox = await tryBrowser('firefox', firefox);
out.engines.webkit = await tryBrowser('webkit', webkit);
console.log(JSON.stringify(out, null, 2));
srv.kill();
process.exit(0);
```

### 7.4 Hash stays on reload, and aria-disabled (claims 9 and 18)

Already run as `fix.mjs` against recorded `har/f1.har` and `har/extra.har` (server down). Not self-contained without those HAR files, so it is not the program to re-run first. Exact output included:

```json
{"menuAtStart":"block","menuAfterMove":"none","coldClick":{"err":"TimeoutError: locator.click: Timeout 600ms exceeded.","out":"","menu":"none"},"menuAfterHover":"block","hoverThenClick":{"err":null,"out":"menu"},"hash":{"before":"","after":"#went","afterReload":"#went"},"summaryClickable":true,"buttonClicks":{"buttonN":9,"buttonClicks":0}}
```

The aria-disabled error text from that same run was: `element is not enabled` (Playwright retried until the 600 ms timeout). `menuAtStart` is `block` before any hover, because the pointer rests on the menu host. After `mouse.move(520,560)` it is `none`.

## 8. Open questions

- Firefox and WebKit, once the GTK libraries exist: does `element.click` on inert, covered and hidden split the same way, and is there any equivalent of `isClickable` or `forcePseudoState`?
- Does `isClickable` stay false for a `<button>` that only has a framework listener installed as a delegate on `document`? F1 has no delegate. The extra page's listeners are on the element.
- The one Playwright hash change in 100 clicks: which key? Logging the diff would settle it. I did not.
- A state key without `textLen`, and a mouse park that is not (0,0), should bring F1's BFS to 4 states. Not re-run.
- React, Vue and the other frameworks were out of scope here. The extra page is plain listeners.
- Parallel fresh contexts were 4 on a 2-core machine. A machine with more cores may move the 138 ms/el number. The 33 ms Playwright click should not.
- `getFullAXTree` on the modal dropped the page to 30 nodes. I did not check whether `includeDOMRects` or an iframe would change that.
- Typing into `#size` and `selectOption` were not separate from the click. The click did not change the value.
- White-on-white `#ghost` is a normal hit target. Whether OCR sees it was not re-measured.
```