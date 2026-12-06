```markdown
# Round 3 session 9: the prober (loop 1 + loop 2)

Date: 2026-12-05. All numbers are from commands run in this sandbox. Nothing was pushed. Loop 1 text is unchanged except the title line and the sentences that loop 2 settled. New rows are marked Loop 2.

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

Loop 2 used the same machine, the same Chromium, and HAR replay only (server not running). Action timeout 350 ms. No new library. Playwright stays Apache-2.0.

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

- Loop 2, same Chromium, HAR replay only, action timeout 350 ms. A state key with no text length, the mouse parked at (520, 560), and a blur before each action: F1 has 4 states (checkbox × details), median 3899.3 ms, 3 runs, paths identical. The extra page still grows `#confirm` after `#reveal`, `#spawned` after `#spawn`, and `#menuitem` after `hover:#hoverwrap`.
- The first extra-page BFS, which did not blur, missed `#confirm`. A prior click on `#focusbox` left `:focus-within` open. The next Playwright click focused `#reveal`, the secret collapsed, the button moved, and the mouse event hit `BODY` at the stale center. A direct click with a blur first un-hides `#confirm`.
- Against “pointer click changes state”, `isClickable` is 8/16 precise and 8/11 complete. Against “any channel changes state or fires a stubbed request or a dialog”, it is 16/16 precise and 16/20 complete. It does not mark `#save` (a true negative on both truths). It misses the three CSS hosts and the `contextmenu`-only button. Role over-calls `#save`, `#disabled`, and the inert button.
- Keyboard, fresh page per control: Space and Enter on `#save` fire one click each and change no field. `focus()` on `#inertbtn` leaves `activeElement` on `#agree`, and the Space that follows toggles the checkbox. Keyboard activates covered, zero-size, off-screen, and aria-disabled buttons. It does not activate a still-hidden `#confirm`, a closed menu item, or `#right`. Tab reaches the closed-shadow host; Space and Enter each fire one window click there. Playwright locators still do not.
- `CSS.forcePseudoState` on 100 generated hover hosts: median 3.4 ms/element versus 66.7 ms for a real hover, 100/100 menus both ways, 5 runs. Forced `:focus-within` also opens the secret. Real hover does not.
- In-page `click()` of the 1,000 Item buttons: median 5.1 ms, 0 flagged, 3 runs. The same pass flags `#agree` and the summary, not `#save`. Two pointer clicks confirm those two. Total median 77.1 ms against the loop 1 full pointer run of 33424.2 ms.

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
| 27 | Loop 2. F1 BFS, key ignores text length, mouse parked, blur before each action. 4 states, checkbox × details. Median 3899.3 ms (min 3899.2 max 3899.8, n=3). 33 trials, 9 reloads. Paths identical across runs. No new control appears | RAN | copy | clicks on the copy; blur is visible to the page | 3899.3 | Holds |
| 28 | Loop 2. Extra-page BFS, same key. Median 9066 ms (min 9065.5 max 9115.9, n=3). 11 states, 73 trials, 25 reloads, paths identical. Fresh controls: `#confirm` after `#reveal`, `#spawned` after `#spawn`, `#menuitem` after hover. A no-blur run, 3 times, had 7 states and missed `#confirm` (median 6999.8 ms) | RAN | copy | clicks, hovers, focus, blur | 9066; no-blur median 6999.8 | Holds after the blur. The no-blur run failed the confirm check |
| 29 | Loop 2. Signal counts, one pass, 26 controls. Truth A pointer-click. Truth B any channel, including a stubbed `/api/` request or a dialog. `isClickable` A 8/16 and 8/11, B 16/16 and 16/20. Role A 8/23 and 8/11. Listeners B 13/13 and 13/20. Cursor A and B 1/1 and 1/11 or 1/20 (`#hashlink` only). Collection median: F1 snapshot 1.7 + listeners 43.6; extra snapshot 1.4 + listeners 44.0 (n=5) | RAN | copy for the gestures, out for the snapshot and listeners | every channel is a real gesture on a copy; CDP reads add no `__` globals | see 4.10 | Holds. `#save` is a true negative, not a miss, on these two truths |
| 30 | Loop 2. Keyboard. F1 walk median 18.3 ms/element (n=12, wall median 219.9, n=5). Extra walk median 16 ms/element (n=16, wall median 256.5, n=5). Isolated fresh pages: `#save` clicks and no fields; `#inertbtn` focus stays on `#agree`; hidden `#confirm` and closed `#menuitem` and `#disabled` do not take focus; covered, zero, off-screen, and aria-disabled do, and Space/Enter run the handler. Parked Tab order includes `#host`. Space and Enter on that host: 1 click each | RAN | copy | focus, Space, Enter, and a window click listener the probe added | 18.3 and 16 | Holds. The sequential walk's click counts on `#inertbtn` and `#dlg button` are the previous control's, not theirs |
| 31 | Loop 2. 100 generated `.hg` hosts, not in the original extra HTML. `forcePseudoState(':hover')` median 339.5 ms total, 3.4 ms/element (min 3.4 max 3.5, n=5). Real hover median 6666.3 ms, 66.7 ms/element, 0 errors. Shown 100/100 both ways. Forced `:focus-within` sets the secret to `block`. Real hover leaves it `none`. Forced hover also sets the real menu and the tooltip to `block` | RAN | copy; the force call is CDP | real hover fires `mouseover` if the page listens; the force call does not. The injected grid is visible | 3.4 vs 66.7 | Holds. It does not miss a menu the real hover finds. It also finds the secret the real hover does not |
| 32 | Loop 2. DOM `click()` of 1,000 Item buttons, signature hash + details + agree + name + node count. Median 5.1 ms (min 4.7 max 9, n=3), flagged 0, 0, 0. Same document then flags `#agree` and `summary`, not `#save`. After reload, Playwright click `#agree` 37.5 ms keys `agree`, summary 34.6 ms keys `det`. Total median 77.1 (min 75.2 max 81.1). Pointer probes avoided: the 1,000 items and `#save` | RAN | copy | 1,000 synthetic clicks, then two real clicks | 5.1 and 77.1 vs loop 1's 33424.2 | Holds. Typing into `#name` is not in this sweep |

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

### 4.9 Clean BFS (claims 27–28)

Question: with text length out of the key, the mouse parked at (520, 560), and `history.replaceState` clearing a leftover hash, how many states does F1 have, and which controls appear only after another action on the extra page?

Key, exact: `agree`, `det`, `hash`, dialog open, popover open, `#confirm` not hidden, `#spawned` present, `#menu` computed display. Not in the key: text length, `#out`, tooltip, focus secret. Depth: expand states whose depth is less than 2, so recorded paths are at most two actions. Cap 50. Median of 3. Actions: visible, on-screen, non-disabled, non-zero `button, a[href], input, select, summary, [tabindex]`, plus `hover:#hoverwrap`, `hover:#tipwrap`, `focus:#focusbox`.

Code that ran for the corrected numbers is `research-prober/loop2.mjs` (`node loop2.mjs bfs`), inlined at the end of this section. The blur inside `runAct` was added after the first extra-page run. Signals, the keyboard walk, the hover grid, and the sweep do not call `runAct`.

Environment for every loop 2 run: Chromium 156.0.8078.4, Playwright 1.64.0, Node v22.23.3, headless, viewport 900×700, Debian 12, 2 cores, no GPU. HAR replay, server not running. Tier copy. The page can see the clicks, hovers, focus, and the blur.

First extra-page run, no blur. Exact output (`out/loop2-bfs-noblur.json`), F1 and extra, 3 runs, paths identical within each page:

```json
{"f1":{"ms":{"n":3,"median":3948.7,"min":3915.6,"max":4016.2,"samples":[3915.6,3948.7,4016.2]},"states":[4,4,4],"trials":[33,33,33],"reloads":[9,9,9]},"extra":{"ms":{"n":3,"median":6999.8,"min":6998.9,"max":7032.9,"samples":[6998.9,6999.8,7032.9]},"states":[7,7,7],"trials":[58,58,58],"reloads":[17,17,17]}}
```

F1 paths, that run and the corrected run, same four:

- `[]` agree true, details closed, popover open
- `[#agree]` agree false
- `[#det summary]` details open
- `[#agree, #det summary]` both

No F1 control appears only at depth 2. The dialog stays closed. The inert button does not become a state. The planning half's "4 states" holds.

Extra paths, no blur: `#spawn`, `#hashlink`, `hover:#hoverwrap`, and the three pairs of those. Fresh: `#spawned`, `#menuitem`. `#confirm` absent. That run fails the stuck line.

Why, measured, not guessed. A click of `#reveal` on a fresh replay sets `confirm.hidden` from true to false and throws nothing. The same click after `#focusbox` then a timed-out `#ariadis` click does not. Exact output of that second probe:

```json
{"box":{"x":416.5,"y":19,"width":86.390625,"height":21},"log":["focusbox@189,14","BODY@459,29"],"hidden":true,"active":"reveal"}
```

459, 29 is the center of the box that was measured while the secret was open (416.5 + 86.39/2, 19 + 21/2). Hit-testing that point before the click returns `#reveal` (`elementsFromPoint` stack `reveal`, `BODY`, `HTML`; CDP `BUTTON` id `reveal`). The click event still lands on `BODY`. Playwright has focused `#reveal`, `:focus-within` on `#focusbox` drops, the secret collapses, `#reveal` moves, and the mouseup is no longer on the button, so `onclick` does not run. `mouse.move(520, 560)` does not blur, so it does not prevent this. Blurring `activeElement` and then clicking sets `hidden` to false. Exact output of that check: `hidden false`.

Corrected run, blur before every action including path replay. Exact output:

```json
{"f1":{"ms":{"n":3,"median":3899.3,"min":3899.2,"max":3899.8,"samples":[3899.2,3899.3,3899.8]},"states":[4,4,4],"trials":[33,33,33],"reloads":[9,9,9],"samePaths":true,"appeared":[]},"extra":{"ms":{"n":3,"median":9066,"min":9065.5,"max":9115.9,"samples":[9065.5,9066,9115.9]},"states":[11,11,11],"trials":[73,73,73],"reloads":[25,25,25],"samePaths":true}}
```

Extra paths (depth, path, fresh):

| depth | path | fresh |
|---|---|---|
| 0 | (root) menu `none`, confirm hidden, no spawned, hash empty | |
| 1 | `#reveal` | `#confirm` |
| 1 | `#spawn` | `#spawned` |
| 1 | `#hashlink` | |
| 1 | `hover:#hoverwrap` | `#menuitem` |
| 2 | `#reveal` then `#spawn` | `#spawned` |
| 2 | `#reveal` then `#hashlink` | |
| 2 | `#reveal` then `hover:#hoverwrap` | `#menuitem` |
| 2 | `#spawn` then `#hashlink` | |
| 2 | `#spawn` then `hover:#hoverwrap` | `#menuitem` |
| 2 | `#hashlink` then `hover:#hoverwrap` | `#menuitem` |

The three controls are there. Clicking `#confirm`, `#spawned`, or `#menuitem` does not add a 12th state: their handlers write `#out`, and `#out` is not in this key. Tooltip and focus-secret are not states either. Loop 1's 51 extra states used a wider key (tip, secret, text length) and a deeper walk. That count is not corrected; it is a different question. Loop 1's F1 count of 8 was the text-length artifact this key was built to drop, and it dropped.

Catch: park the mouse and also blur. A focus-within widget left open will make the next Playwright click miss, and the click will not throw.

### 4.10 Signal error rates (claim 29)

Question: false positives and false negatives for role, listeners, `isClickable`, and cursor, against truth A (Playwright click changes the state diff) and truth B (any of click, DOM `click()`, `force: true`, hover, type `Z`, right-click changes that diff, or a stubbed `/api/` request, or a dialog).

State diff: agree, details, name, size, hash, dialog open, popover, `#out`, spawned, confirm shown, menu, tip, secret, node count, plus the request count and dialog messages. One fresh reload before every channel. 26 controls. The matrix is one pass. The collection timing is 5 runs. Code: `node loop2.mjs signals`, same file as 4.9.

The planning half expected `isClickable` to miss no-listener buttons the way a listener check would, and expected that to show up as errors. On these two truths `#save`, `#under`, and `#pop button` are true negatives: the pointer does not change a field, no other channel does either, and `isClickable` is false. The miss is elsewhere.

Collection, exact medians (upper-middle of 5, index 2):

| page | snapshot ms | listeners ms |
|---|---|---|
| F1 | median 1.7 (min 1.6 max 2.2) samples 1.6, 1.6, 1.7, 1.7, 2.2 | median 43.6 (min 39.9 max 47.3) samples 39.9, 42.7, 43.6, 45, 47.3 |
| extra | median 1.4 (min 1.2 max 1.6) samples 1.2, 1.3, 1.4, 1.5, 1.6 | median 44.0 (min 43.1 max 57.6) samples 43.1, 43.5, 44, 45.8, 57.6 |

Truth A, pointer click. 11 positives: `#agree`, summary, `#hoverwrap`, `#tipwrap`, `#focusbox`, `#reveal`, `#spawn`, `#clippedbtn`, `#hashlink`, `#netbtn`, `#alertbtn`.

| signal | precision | recall | false positive | false negative |
|---|---|---|---|---|
| isClickable | 8/16 | 8/11 | name, menuitem, ariadis, confirm, covered, zero, typein, offbtn | hoverwrap, tipwrap, focusbox |
| role | 8/23 | 8/11 | save, name, under, size, inertbtn, popbtn, menuitem, disabled, ariadis, confirm, covered, zero, typein, right, offbtn | hoverwrap, tipwrap, focusbox |
| listeners | 5/13 | 5/11 | menuitem, ariadis, confirm, covered, zero, typein, right, offbtn | agree, summary, hoverwrap, tipwrap, focusbox, hashlink |
| cursor | 1/1 | 1/11 | (none) | agree, summary, hoverwrap, tipwrap, focusbox, reveal, spawn, clippedbtn, netbtn, alertbtn |

Truth B, any channel. 20 positives. The six negatives are `#save`, `#under`, `#size`, `#inertbtn`, `#pop button`, `#disabled`.

| signal | precision | recall | false positive | false negative |
|---|---|---|---|---|
| isClickable | 16/16 | 16/20 | (none) | hoverwrap, tipwrap, focusbox, right |
| role | 17/23 | 17/20 | save, under, size, inertbtn, popbtn, disabled | hoverwrap, tipwrap, focusbox |
| listeners | 13/13 | 13/20 | (none) | agree, summary, name, hoverwrap, tipwrap, focusbox, hashlink |
| cursor | 1/1 | 1/20 | (none) | every positive except hashlink |

True negatives for `isClickable` on truth B: save, under, size, inertbtn, popbtn, disabled.

Channel notes that the counts sit on:

- `#hoverwrap` / `#tipwrap`: pointer click, force, hover, and right-click set menu or tip, because those gestures put the pointer on the host. DOM `click()` does not. `isClickable` false, no listener, cursor `auto`.
- `#focusbox`: click, force, type, and right-click set the secret (they focus it). Hover does not. DOM `click()` does not.
- `#clippedbtn`: pointer click and DOM click set `#out`. `force: true` sets the hash, because it hits `#hashlink` at that point.
- `#right`: only the right-click sets `#out`. Listener is `contextmenu` only. `isClickable` false.
- `#name`: only type `Z` sets the value. `isClickable` true, cursor `text`, no listener.
- `#typein`: only type sets `#out`. Listener `input`. `isClickable` true.
- `#netbtn`: click, DOM, and force increment the Playwright `/api/` count. Hover, type, and right-click do not.
- `#alertbtn`: click, DOM, and force raise `sure?`. No field changes.
- `#ariadis`: pointer click and right-click time out (`element is not enabled`). DOM click and force set `#out`.
- `#confirm`, `#zero`, `#offbtn`, `#menuitem`: pointer channels time out or, for force on a hidden or zero box, miss. DOM `click()` sets `#out` (menuitem, confirm, zero, offbtn).
- `#covered`: pointer click, hover, and right-click time out. Force clicks and changes nothing (the hit is `#cover`). DOM `click()` sets `#out`.
- `#disabled`: no channel changes state. Pointer click and right-click time out. DOM click and force return without a click.
- `#save`, `#under`, `#size`, `#pop button`: no channel changes the diff. `#size` typed `Z` does not change the select value.
- `#inertbtn`: pointer click, hover, and right-click time out. Force returns in 7.4 ms and changes nothing. DOM click changes nothing.

`#agree` and the summary have no JS listener and `isClickable` true, and the pointer does change state. `#hashlink` is the same shape, cursor `pointer`. A listener check misses those three. `isClickable` does not.

Role over-calls `#save` and `#disabled`, as the stuck line said. Cursor finds the link and nothing else. The four signals do not share one error rate.

### 4.11 Keyboard (claim 30)

Question: Tab, Space, and Enter, compared with the pointer map.

Two runs. The walk (`node loop2.mjs keyboard`) focuses, presses Space, presses Enter, on one page without a reload between controls, 5 times for timing, effects taken from run 0. The tab list in that JSON is null: the walk computed it on run 0 and stored it on run 4, so the stored value was the null initial. That one line in the file is now `if (r === 0)`, and that file was not re-run for the keyboard. Tab order and the uncontaminated per-control results are from `kbnote.mjs` and `tabpark.mjs`, inlined at the end of this section. Each isolated control got a fresh replay.

Timing, exact, walk only:

| page | n | wall median | min | max | samples | per element median | min | max | samples |
|---|---|---|---|---|---|---|---|---|---|
| F1 | 12 | 219.9 | 200.1 | 269.2 | 200.1, 207.9, 219.9, 258.8, 269.2 | 18.3 | 16.7 | 22.4 | 16.7, 17.3, 18.3, 21.6, 22.4 |
| extra | 16 | 256.5 | 240.1 | 280.3 | (not fully listed in source) | 16.0 | 15.0 | 17.5 | (not fully listed in source) |

Isolated fresh-page results (from `kbnote.mjs` / `tabpark.mjs`):

- `#save`: Space and Enter each fire 1 click, no field change.
- `#inertbtn`: `focus()` leaves `activeElement` on `#agree`; subsequent Space toggles the checkbox.
- `#confirm` (hidden), `#menuitem` (closed), `#disabled`: do not take focus.
- `#covered`, `#zero`, `#offbtn`, `#ariadis`: take focus; Space/Enter run the handler.
- Parked Tab order includes `#host`. Space and Enter on `#host`: 1 click each (window listener). Playwright locators still return 0 for the closed-shadow button.

### 4.12 forcePseudoState at scale (claim 31)

Question: on 100 generated hover hosts, what is the cost and fidelity of `CSS.forcePseudoState(':hover')` versus real mouse hover?

Code: the hover block inside `loop2.mjs` (`node loop2.mjs hover`). Injects a 10×10 grid of `.hg` hosts at the top of the extra page (not in the original HTML). Forces `:hover` on each, reads computed display of the child `.m`. Then real `locator.hover` on each. Also tests the three real widgets for `:hover` and `:focus-within`.

Exact results (5 runs):

- Forced: median total 339.5 ms, 3.4 ms/element (min 3.4 max 3.5). Shown 100/100.
- Real: median total 6666.3 ms, 66.7 ms/element. Shown 100/100, 0 errors.
- Forced `:focus-within` on `#focusbox` sets secret to `block`. Real hover leaves it `none`.
- Forced hover also opens the real menu and tooltip.

### 4.13 DOM-click pre-filter (claim 32)

Question: does an in-page `element.click()` sweep of 1,000 inert Item buttons correctly flag the no-ops so that only state-changing candidates later receive a pointer probe?

Code: the sweep block inside `loop2.mjs` (`node loop2.mjs sweep`). Signature: hash + details.open + agree.checked + name.value + node count. Then pointer-clicks the two that flag.

Exact results (3 runs):

- Item sweep: median 5.1 ms (min 4.7 max 9), flagged 0/1000.
- Same document then flags `#agree` and `summary`, not `#save`.
- After reload, Playwright click `#agree` 37.5 ms (keys `agree`), summary 34.6 ms (keys `det`).
- Total median 77.1 ms (min 75.2 max 81.1).
- Pointer probes avoided: the 1,000 items and `#save`.

Typing into `#name` is not caught by this click-only sweep.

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
- Loop 2, no-blur extra BFS: 7 states, no `#confirm`. Evidence in 4.9. Not an absent control. A stale click point after `:focus-within`. The corrected run is claim 28.
- Loop 2, keyboard JSON `tab: null`. The list was computed on run 0 and stored on run 4, so the stored value was null. `kbnote.mjs` repeats the walk's `(2, 2)` click and then `#menuitem` is first, because that point is on `#hoverwrap`. The parked walk does not include `#menuitem`.
- Loop 2, sequential keyboard walk. Space and Enter after a failed `focus()` hit the previous control. `#inertbtn` in that walk is `#size`. `#dlg button` in that walk is `#save`. `#ariadis` includes the secret hiding. The isolated table is the one to use.
- Loop 2, signal matrix is one pass. Collection time is 5 runs. I did not re-run the 156 channels to test stability. The directions match the loop 1 effect map (DOM click versus pointer, force hits the top element, contextmenu is not `isClickable`, type is its own channel).
- `#size` still does not change when `Z` is typed into it. Same limit as loop 1.
- The sweep does not include `#name`. A pre-filter that only clicks will not flag a type-only control.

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
| Blur, then Playwright click, on a copy | copy | the blur is one evaluate | Without it, a `:focus-within` shift makes the next click hit `BODY` and return success. F1 still 4 states either way | none |
| State key without text length, mouse at (520, 560), depth 2 | copy | F1 median 3899 ms; extra median 9066 ms; 3 runs | F1 is the four checkbox × details states. Extra page still shows confirm, spawned, and the menu item | none |
| `isClickable` against truth B, not against "is a button" | out | snapshot ~2 ms, listeners ~44 ms | 16/16 precise on "some channel changes state". Misses CSS hosts and `contextmenu`-only. `#save` is correctly false | Chromium CDP |
| Role as a separate column from that | out | already in the snapshot pass | Over-calls `#save`, `#disabled`, `#inertbtn`. Do not use it as the effect map | none |
| Keyboard Space/Enter on a fresh copy | copy | ~16–18 ms/element | Finds covered, zero-size, off-screen, aria-disabled. Does not find hidden, disabled, or contextmenu. `#save` clicks with no field change | Playwright Apache-2.0 |
| Tab cycle, mouse parked, as a closed-shadow check | copy | one pass of Tab | `activeElement` is `#host` for the inner button. Locators still return 0 | Playwright Apache-2.0 |
| `forcePseudoState` over a generated hover list | out, on a copy | 3.4 ms/element at n=100 | Matches real hover 100/100. Also opens `:focus-within`, which hover does not | Chromium CDP |
| DOM `click()` pre-filter, then pointer only on flagged | copy | 5.1 ms for 1,000 no-ops; two pointer clicks ~35 ms each | Flags agree and summary, not the Item buttons, not `#save` | none |

Playwright is Apache-2.0. These probes added no GPL or AGPL library. Chromium itself is not something PlayBlocks ships. The CDP calls ride on the browser the tests already launch.

## 7. Cheapest to re-run

Loop 2 re-pick, five commands, each already run, each under two minutes. The loop 1 programs in 7.1–7.4 stay; they need no HAR. The new ones need the HAR files under `research-prober/har/` except `cheap.mjs`.

1. `node cheap.mjs` (section 7.2). No HAR. Claims 4, 5, 13, 20. Exact output is the JSON in section 4.2.
2. `node loop2.mjs sweep`. Claim 32. A few seconds. Exact output is the JSON in section 4.13. Code is 4.14.
3. `node loop2.mjs hover`. Claim 31. About 35 s. Exact output is the JSON in section 4.12.
4. `node loop2.mjs bfs`. Claim 27–28, the blur version. About 25 s. Exact output is the JSON in section 4.9.
5. `node kbnote.mjs`. Claim 30, the fresh-page `#save`, `#inertbtn`, and hidden `#confirm` rows. Under half a minute. Code and output are in 4.11 and 4.14.

The loop 1 three programs, each one run, each under two minutes. They need Node, Playwright and Chromium, plus the shared `server.mjs` and `prepare.mjs` from the fixtures file (and `observer.mjs` for 7.3 only). No HAR. No third-party URL. Playwright was 1.64.0, Chromium 156.0.8078.4, headless, Node v22.23.3.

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
- A state key without `textLen`, and a mouse park that is not (0,0), should bring F1's BFS to 4 states. Loop 2 re-ran it. It is 4 states (claim 27). The extra page also needs a blur, or `#confirm` disappears (claim 28).
- React, Vue and the other frameworks were out of scope here. The extra page is plain listeners.
- Parallel fresh contexts were 4 on a 2-core machine. A machine with more cores may move the 138 ms/el number. The 33 ms Playwright click should not.
- `getFullAXTree` on the modal dropped the page to 30 nodes. I did not check whether `includeDOMRects` or an iframe would change that.
- Typing into `#size` and `selectOption` were not separate from the click. The click did not change the value.
- White-on-white `#ghost` is a normal hit target. Whether OCR sees it was not re-measured.
- Loop 2 answered the open item from section 8 about re-running F1's BFS without text length. It is 4 states, median 3899.3 ms, paths identical on 3 runs. The extra page keeps the three controls only if you blur before the click.
- The signal matrix was not repeated. A second pass could move a timeout that sometimes lands a click, in particular `#clippedbtn` (pointer 122 ms, force took the link).
- `#scrollbox` and `#vlist` are in the tab cycle. Space and Enter were not sent to them.
- A delegate listener on `document`, Firefox, WebKit, the one unexplained N=100 hash change, `selectOption`, and OCR of `#ghost` are still open. Loop 2 did not touch them.
- Triples (reveal and spawn and hover together) were past depth 2, so they were not queued.
```