# Non-intrusive capture: Grok cross-check (December 2026)

Written 2026-12-05 (America/Phoenix), with a Track 6 addition the same day. Tracks 1 to 5 first checked `docs/research/non-intrusive-capture.md` and `scripts/nonintrusive-probe.ts` at commit `640dd68`. Track 6 checks the later "Copying the page out" section and `scripts/replay-probe.ts`, added in `5c3aaac`. Nothing here is locked or built.

## Method

- Five Grok Heavy research sessions ran on 2026-12-05, one per track. Each got the same goal, a short summary of our findings, and its own track's questions.
- Grok Bot merged the five reports and checked them. It opened the load-bearing sources (protocol definitions, Playwright source, vendor pages, bug trackers) and read the Playwright 1.65.2 package that the repo pins.
- None of the first five reports contains experiment output. Track 1 says so itself. Every experiment in Tracks 1 to 5 in this document is ours (installed Google Chrome 156.0.8078.47, driven by Playwright 1.65.2, headless, Node v24.22.1, Linux). Code and exact output are in the appendix.
- Track 2 was thin. It skipped the popover question and gave no numbers. We filled the gaps ourselves and label them "our check".
- **Track 6 used a Heavy + Build pair**, also on 2026-12-05. Heavy planned. Build wrote and ran probes in its own sandbox, then Heavy read those results and brainstormed further. Build's environment was Playwright 1.65.2, Node v22.23.3, Linux, headless: Chromium 159.0.8154.6 (the Playwright headless shell; Google Chrome was not installed there), Firefox 159.0, and WebKit 27.2 (WebKit needed extra libraries and a patched launcher). Heavy's follow-up cites those same three versions. That is not a conflict with Build. It is a different browser from the Chrome 156 checks in this document.
- Build's report contains experiment output. We treated it as untrusted, checked the citations, and re-ran a few cheap cases ourselves on Chrome 156.0.8078.47 / Playwright 1.65.2 / Node v24.22.1. Claims only Build reported, or that we did not re-run, are marked **(Build only)** or **UNVERIFIED**.
- Build is right that `scripts/replay-probe.ts` installs no `resize` or ResizeObserver listener. The Firefox and WebKit event counts in Claude's section did not come from that script.
- Tags used below: **(checked)** we opened the source and it says this. **(our check)** we ran it. **(Build only)** Build ran it and we did not repeat it. **(Grok only)** Grok said it and we did not verify it. **UNVERIFIED** we could not verify it. Treat Grok-only and unverified claims as leads, not facts.
- Source status is listed at the end. Playwright source was read at `main` and the names were re-checked in the 1.65.2 package.

## 1. Summary

### What we confirm

1. **The probe's main result stands (our check, partly).** DevTools-only capture makes no page-visible calls. We re-checked the parts that matter for the claim: `DOMSnapshot.captureSnapshot` and `DOM.getNodeForLocation` exist with the parameters the probe uses, and a viewport screenshot fires no `resize` or ResizeObserver event. We did not re-run the 32,038-element comparison itself.
2. **Playwright sends `Runtime.enable` (checked).** It is in `crPage.ts` and in the 1.65.2 package.
3. **Today's capture is main world (checked).** Public `evaluate` has no world option in the 1.65.2 types. Playwright's own locator code runs in a separate utility world.
4. **A cross-origin iframe is not in the main snapshot (our check).** A session on that frame returns it. Same-origin iframes are in the same snapshot.
5. **Firefox has the accessibility locator (checked).** Mozilla bug 1885577, fixed in Firefox 127.
6. **Outside-capable replacements exist for most in-page features (checked in the protocol):** DOM events for the change log, `Page.captureSnapshot` for frozen pages, `Accessibility.getPartialAXTree` for unnamed controls, pixel blanking for masks. All are in experimental domains or commands (see section 2, Track 2).

### What we contradict or must update in our document

1. **The classic `Runtime.enable` probe is dead on current Chrome (checked).** Our document treats it as a live signal "since 2024". Castle (28 August 2025) says two V8 commits, 7 and 9 May 2025, stopped DevTools from running user getters on errors, so the `Error.stack` trick no longer fires. Other Playwright signals remain (below). The rebrowser-bot-detector README adds that the classic check stopped working in Chrome 137, and that the serialization still runs `Error.prepareStackTrace` and reads `name` once more, so newer variants of the check exist (checked).
2. **Playwright tracing is not "from outside" (checked).** Our table says tracing runs "from outside". With `snapshots` on, Playwright adds a script to the page's main world and a global named `window["__playwright_snapshot_streamer_<guid>"]`. Actions also fire a `__playwright_mark_target__` event that the page can hear.
3. **Playwright's own `mask` option is not a non-intrusive mask (our check).** Grok's Track 4 said it leaves the DOM alone. It does not. It adds an `<x-pw-glass>` element for the shot; a MutationObserver in the page saw it. This is the same kind of change `maskshot.ts` makes. Only blanking pixels on our side avoids it.
4. **Full-page screenshots are visible on Chrome (our check, refined in Track 6).** Viewport shots fire nothing. Playwright `fullPage: true` fired 1 `resize` and 1 `visualViewport` `resize` in all five of our later runs, and no extra ResizeObserver. `captureBeyondViewport` always fired at least 1 `resize` and 1 `visualViewport` `resize`; in some runs it was 2 `resize`, 2 `visualViewport` `resize`, and 2 ResizeObserver (the pair we first reported). The exact counts are not stable. Claude's "visual viewport `resize` 1" for `fullPage` is confirmed on Chrome 156.
5. **WebKit is further along than our document says (checked).** WebKit bug 288329 (`locateNodes`) is resolved. A commit landed 2026-07-08. Which locator types shipped: UNVERIFIED.
6. **`accessibility.snapshot()` is gone (checked).** Grok Track 3 recommended it. Playwright's docs page returns 404 and the 1.65.2 types have no `accessibility` API. `page.ariaSnapshot()` exists.
7. **Grok said DOMSnapshot "can appear as a long task". We did not see it (our check).** A 140,005-element page took 2.3 to 2.5 s per capture, and the page's `longtask` observer saw nothing. The same observer did catch a 150 ms busy loop in the page. One headless run only; see Track 1 for what we did not test.

### What is new

1. **A hit test under a modal dialog returns `::backdrop`, and DOMSnapshot has no `::backdrop` node (our check).** The probe's cover map would silently miss it. `DOM.getTopLayerElements` lists it.
2. **An open popover can close without any page code noticing (our check).** Opening a modal dialog closed an open `popover=auto` element (`true` before, `false` after). This is the only way we found for an open popover to read as hidden. We could not make an open popover read hidden through DOMSnapshot alone.
3. **DOMSnapshot bounds are document coordinates for fixed and top-layer boxes too (our check).** At scroll 700, a fixed box at viewport y 40 reads y 740 in the snapshot. The probe's "subtract the scroll offset" is right for them.
4. **Large-page numbers (our check).** 140,005 elements gave 210,007 snapshot nodes, 2.3 to 2.5 s, about 25 MB as JSON in Node. Repeated captures did not get faster.
5. **Playwright's utility world is named `__playwright_utility_world_<pageGuid>` in Chromium and `__playwright_utility_world__` in Firefox and WebKit (checked).** Rebrowser can rename it, which shows the name is itself a signal.
6. **rebrowser-patches lags our Playwright pin (checked).** Its newest tested Playwright is 1.64.1 (drop-in 1.64.102). We pin 1.65.2. Patchright does not remove `__playwright_mark_target__` and disables the console API; a third-party vendor reports this (the vendor sells a competing tool). Console capture would then not work.
7. **Users cannot reach Firefox or WebKit protocol commands (checked).** `newCDPSession` is Chromium only in the 1.65.2 types. Outside access there is `ariaSnapshot`, locators and screenshots through Playwright's public API.
8. **Defaults in the settings table had two errors (our review).** Track 5 put an in-page `PerformanceObserver` under "outside" for light failure recording. That is in-page. Track 4 and Track 5 disagree on the change log default. Section 3 resolves both.
9. **A raw `page.content()` copy is not a faithful stand-in for the live viewport (our check, and Build).** It keeps the DOM the test reached, but drops typed values, user-ticked checkboxes, chosen options, closed shadows, canvas pixels, and adopted styles. `page.content()` itself runs in Playwright's utility world (checked in 1.65.2 source; our hooks on `outerHTML` and `input.value` stayed at 0).
10. **Scripts off do not freeze CSS animations (our check, and Build).** Two 48×48 shots 280 ms apart differed with `javaScriptEnabled: false`. The same shots were identical after `animation: none`. Claude's idea that a scripts-off copy freezes time is only true for JavaScript timers, not for CSS.

### Track 6, in brief (against Claude's copy-out section at `5c3aaac`)

See section 2, Track 6, for the full write-up.

- **Confirms:** HAR replay restores the first load, not the test's later state. A static `page.content()` copy keeps the DOM the test reached and loses typed values. The unfold sheet shows what is already in the DOM. Chrome live full-page shots are visible to the page; under `outside`, take the tall picture from the copy. `::backdrop` is missing from DOMSnapshot and still hit-testable. Opening a modal closes an open `popover=auto`.
- **Contradicts or refines:** "Scripts off, so animations and timers stop" is false for CSS. Exact Chrome resize counts are not a single pair of numbers (they vary, and they also differ on Playwright's Chromium 159). `DOM.getTopLayerElements` listed the backdrop and dialog on Chrome 156, and was empty in Build's Chromium 159 run. Mozilla bug 293834 is a weak citation for `page.content()`: that bug was about Firefox "Save Page As" and was fixed years ago; `page.content()` still loses values because it serializes `outerHTML`.
- **New:** a multi-channel copy (DOMSnapshot plus constructed stylesheet text plus canvas clips on Chromium; utility-world `content({ includeShadow: true })` plus Playwright value reads plus canvas clips on Firefox and WebKit). `getHTML({ serializableShadowRoots: true })` only includes roots created with `serializable: true`. MHTML keeps open and closed shadows as `<template shadowmode>` (that attribute name, not `shadowrootmode`) and can split text with quoted-printable, but drops form values and canvas pixels. A viewport pixel compare can catch an unfaithful copy. Virtual-list unfold produces a tall blank, not missing rows. `<details>` needs the `open` attribute written into the copy for Firefox and WebKit (Build only).

### Where Grok overreached or was wrong

- Track 4: Playwright `mask` and tracing as "outside" (see above).
- Track 1: "can appear as a long task" (see above); rebrowser "undetectable by Cloudflare and DataDome" (the README says it "helps to avoid" their CAPTCHA pages, which is weaker); `__pwInitScripts` as a Playwright global (the string is not in the 1.65.2 package; `__playwright__binding__`, the utility world name and `__playwright_mark_target__` are real).
- Track 3: `accessibility.snapshot()` (removed).
- Track 5: the full Cypress override order is not stated on the page Grok cited. That page says only that `cypress.env.json` values override conflicting config values. The OpenAI page it cited lists site allow and block rules only, not "confirmation" or "watch mode". UNVERIFIED for both.

## 2. The tracks

### Track 1: Detection and security

**What each call shows a page.** The first column is what Grok said. The second is what we could check.

| Call | What the page can see | Status |
| --- | --- | --- |
| `Runtime.enable` | Nothing directly. The old trick read an Error's `stack` getter when the console serialized an error. That stopped working after V8 changes of 7 and 9 May 2025. | Method: DataDome (13 June 2024), checked. Break: Castle (28 August 2025), checked. Chrome 137 and the `Error.prepareStackTrace` variant: rebrowser-bot-detector README, checked. |
| `DOM.enable` | Nothing. CDP events go to the client, not the page. | Grok only. Consistent with the protocol (events are protocol messages). |
| `DOMSnapshot.captureSnapshot` | No JS call, no global, no mutation (probe). Grok says it forces style and layout first, which could take main-thread time. | Layout forcing: UNVERIFIED (Grok cited a Chromium source file; the page loads but its text is not readable by fetch). Long task: we saw none (below). |
| `DOM.getNodeForLocation` | No JS call. Needs current layout, like `elementFromPoint`. | Grok only. The method exists with `ignorePointerEventsNone` (checked). |
| `Accessibility.getPartialAXTree` and `.enable` | A cost: the protocol says enabling accessibility "can impact performance until accessibility is disabled". Both are experimental. | Checked in the protocol definition. |
| `Page.captureScreenshot` | Viewport or clip shot: nothing. With `captureBeyondViewport`: `resize` and ResizeObserver events. | Our check (appendix, section C). |
| `Page.addScriptToEvaluateOnNewDocument` | Our script runs in the world we pick. In the main world it can leave marks. Castle describes ways to detect scripts injected this way by anti-detect browsers. | Castle post of 2 April 2025, checked. It is about fingerprint-spoofing scripts, not ours. |
| Isolated worlds (`Page.createIsolatedWorld`) | Page JS cannot reach the world's globals. DOM changes made from the world are still real DOM changes (our check: `<x-pw-glass>`). | Page JS cannot reach the globals: standard behaviour, Grok gave no link. The DOM-change half is our check. |
| Playwright's utility world | Name is `__playwright_utility_world_<pageGuid>` in Chromium and `__playwright_utility_world__` in Firefox and WebKit. | Checked in source and the 1.65.2 package. |

**Other Playwright signals (checked in source).** The name `__playwright__binding__` is in the 1.65.2 package, and Surfsky lists Playwright's exposed bindings as a signal. Actions dispatch a `__playwright_mark_target__` event on the document and the element. Tracing with snapshots adds the main-world global described in section 1. Surfsky reports the event fired on 4 of 4 calls it tested (`inner_text`, `click`, `fill`, `text_content`) and that Patchright's 25 October 2026 commit still sends it (a vendor blog; it sells an alternative to Playwright).

**Enterprise tools (CrowdStrike, Defender for Endpoint, extensions, CSP reporting).** Grok found no primary source saying any of them flags pure DevTools calls. We did not look further and did not test an EDR. UNVERIFIED either way. CSP issues do arrive through the `Audits` domain (`ContentSecurityPolicyIssueDetails`, checked), which is experimental. Playwright already sends `Log.enable` (source).

**Layout forcing a page can time (our check).**
- A 140,005-element page, layout dirtied before each capture: three captures took 2,480, 2,367 and 2,326 ms. A clean repeat took 2,351 ms.
- The page's `longtask` observer saw **no** long tasks after the snapshots. In the same page the observer did report a 413 ms entry for a 150 ms busy loop run in the page. So the observer works, and DOMSnapshot's work was not reported as a long task in this run.
- We did not test headed Chrome, timer jitter, `requestAnimationFrame` gaps, or Event Timing. A page could still notice a 2 s stall that way. Treat "invisible to PerformanceObserver" as one measured fact, not a guarantee.
- A full-page screenshot is visible (section 1, point 4).

**State of the art for avoiding `Runtime.enable` (2026).** All of this is from READMEs we read; none was run.
- **rebrowser-patches** (checked): modes `addBinding` (default; finds the main world's context ID from the DevTools side), `alwaysIsolated` (all scripts in an isolated world; loses main-world access and `page.exposeFunction()`), `enableDisable` (README says not recommended; it still calls `Runtime.enable` briefly). Environment variable `REBROWSER_PATCHES_RUNTIME_FIX_MODE` picks the mode. Latest fully tested: Playwright 1.64.1 (14 October 2026), drop-in 1.64.102. The README title says it "helps to avoid Cloudflare and DataDome CAPTCHA pages". That is not a promise of being undetectable.
- **Patchright** (checked): runs JS in isolated execution contexts to avoid `Runtime.enable`, disables the Console API ("console functionality will not work"), removes `--enable-automation`, adds `--disable-blink-features=AutomationControlled`. Latest version: UNVERIFIED (the README text we read gives none; Grok's "1.64.x, Oct/Nov 2026" is Grok only).
- **Safe to ship as an opt-in?** Grok said yes. Our view: not in core. Reasons from what we read: both lag the pin (1.64.x against 1.65.2); both change behaviour PlayBlocks relies on (console capture, `exposeFunction`, init scripts in the main world); both must be re-applied on each Playwright upgrade; neither stops behavioural, TLS or IP checks. `@playwright/test` is already a peer dependency (`>=1.50.0 <2`), so a user who needs this on their own app can install a patched package themselves. Whether `@playwright/test` runs on a `rebrowser-playwright` alias: UNVERIFIED, not tried. We suggest documenting the `Runtime.enable` fact and leaving the choice to the user.
- Scope: this research is for keeping test runs from breaking pages and from tripping security tools on the user's own apps. It does not support defeating a site's terms of service.

### Track 2: DOMSnapshot completeness and limits (Chromium)

**What the protocol returns (checked in `browser_protocol.json`).**
- The command takes `computedStyles` (a whitelist you pass), and optional `includePaintOrder`, `includeDOMRects`, `includeBlendedBackgroundColors`, `includeTextColorOpacities`. Description: "Shadow DOM in the returned DOM tree is flattened."
- Per document: `nodes`, `layout`, `textBoxes`, `frameId`, URLs, `scrollOffsetX/Y`, `contentWidth/Height`.
- Node fields (sparse): `backendNodeId`, `nodeName`, `nodeValue`, `attributes`, `shadowRootType`, `pseudoType`, `pseudoIdentifier`, `inputValue`, `inputChecked` (radio and checkbox only), `optionSelected`, `textValue` (textarea only), `isClickable`, `contentDocumentIndex`, `currentSourceURL`, `originURL`.
- Layout fields: `bounds` ("absolute position bounding box"), `styles`, `text`, `stackingContexts`, `paintOrders`, `offsetRects`, `scrollRects`, `clientRects` (the last three only with `includeDOMRects`).
- The whole `DOMSnapshot` domain is **experimental**. `getSnapshot` is deprecated. `Accessibility`, `PerformanceTimeline` and `Audits` are experimental too. `DOM.getTopLayerElements`, `Accessibility.getPartialAXTree` and `Page.captureSnapshot` are experimental commands. Relying on them as the default path means we must watch for protocol changes.

**What it does not return, or does not mark (our check, Chrome 156).**
- **Cross-origin iframes:** not in the main snapshot (two documents came back: the page and the `srcdoc` frame). A DevTools session on the cross-origin frame returned its document. Needs one session per frame. Playwright's `newCDPSession(frame)` worked.
- **Top layer:** not marked in the snapshot. `DOM.getTopLayerElements` returned `["::backdrop", "DIALOG"]` with a modal dialog open.
- **`::backdrop`:** no node in the snapshot. Only `::marker` showed up as a pseudo node.
- **`inert`:** only the attribute is visible. The inert subtree stays in layout with normal styles. We did not test elements made inert by an open modal dialog.
- **`content-visibility`:** `auto` (here placed far below the viewport, where Chrome skips it) and `hidden` containers are in layout (with `contain-intrinsic-size` height) and report the style if you request `content-visibility`. Their children have **no layout box** (`inLayout: false`), but the DOM nodes are still in `nodes`. A reader that treats "no layout box" as "hidden" will mislabel them, and cannot tell them from `display: none`.
- **Canvas text, event listeners, UA shadow trees:** not returned (protocol; no domain with "canvas" in its name exists in the protocol file (our check)).
- **Electron and WebView2:** Grok inferred the same surface from the Chromium base (Grok only). We checked that both expose CDP: Electron's `webContents.debugger.attach` and WebView2's `CallDevToolsProtocolMethod`. Whether `DOMSnapshot` works through them: UNVERIFIED, not tried. Our design grafts embedded web content through a local debugging port, which does not depend on this.

**The popover question (our check).** An open popover did **not** read hidden through DOMSnapshot. In the test, a `popover` element opened with `showPopover()` was in layout with `display: block`, bounds and a paint order (A2, `p3`). A closed popover was not in layout (`p1`). Causes that can make an open popover read hidden:
1. It closed. Opening a modal dialog closed an open `popover=auto` element: `matches(':popover-open')` was `true` before `showModal()` and `false` after (A4).
2. The snapshot was taken before `showPopover()` ran.
3. The opposite error also exists: a closed popover with an author rule `display: block` is in layout and looks open (A2, `p2`).
We could not reproduce an open popover reading hidden by styles. Grok's explanation (a reader that looks only at `display` or `visibility`) does not match what we saw, because an open popover reports `display: block`. Offsets were right too: at scroll 700, a fixed box and an open popover had snapshot y values 700 higher than `getBoundingClientRect` (A3), so subtracting the scroll offset, as the probe does, is correct for both.

**Hit tests and the top layer (our check).** With a modal dialog open, `DOM.getNodeForLocation` at two points returned the `::backdrop` node, which the snapshot does not contain. At the dialog's centre it returned the `DIALOG`. The probe's cover map is `byBackend.get(backendNodeId)`, which returns nothing for the backdrop, so "covered by a modal's backdrop" is missed. Fix to consider: take `DOM.getTopLayerElements` each capture and mark the backdrop as covering everything outside the dialog.

**Size and speed (our check).** 35,000 table rows (140,005 elements) gave 210,007 snapshot nodes in 2.3 to 2.5 s, about 25 MB as JSON in Node, with three computed styles, paint order and rects. For comparison, the probe's snapshot call took 760 ms for 32,038 elements (`docs/research/non-intrusive-capture.md`). Both are about 17 to 24 µs per element, so we saw no cliff up to 140k. No documented node limit (checked: the protocol text has none). Grok's "crbug 587728033 (originURL missing on innerHTML leaves)" and "crashes when a session detaches": UNVERIFIED. For pages of this size, consider the viewport walker the design already keeps for "huge" pages.

**Anything newer or better?** Nothing replaces `captureSnapshot` in the protocol file (checked). `DOM.getTopLayerElements` and `Accessibility.getPartialAXTree` fill its gaps.

### Track 3: Firefox and WebKit

- **Playwright Firefox uses Juggler by default (checked).** Playwright issue 37277 (a request to choose the protocol) says Juggler is the default and BiDi is reachable through the `moz-firefox*` channels. Maintainer text in that issue says BiDi gaps remain (screencast, for example). Grok's list of gaps (popups, workers, network and console fidelity) is Grok only.
- **WebKit** uses Playwright's own extended inspector protocol (Grok only; domain names unverified). Not driven by BiDi.
- **BiDi pieces we checked in the W3C draft:** `browsingContext.locateNodes` with `AccessibilityLocator { name, role }`, CSS, XPath, InnerText and Context locators; `script.ContextTarget { context, sandbox }`; `browsingContext.captureScreenshot`. Firefox: accessibility locator fixed in 127. WebKit: bug resolved, commit 2026-07-08; locator coverage UNVERIFIED.
- **What Playwright's public API gives (checked, 1.65.2 types):** no `world` option on `evaluate`; `newCDPSession` is Chromium only ("CDP sessions are only supported on Chromium-based browsers"); `page.ariaSnapshot()` exists; `accessibility.snapshot()` does not.
- **So outside access on Firefox and WebKit through Playwright is narrower than Grok implied.** We can use `ariaSnapshot` (a script Playwright runs in its utility world), locators and screenshots. Raw Juggler or inspector commands (box model, node description) are not reachable from user code. Grok's design leans on them. That part is not available without patching or private APIs.
- **Isolated world for our own code on Firefox and WebKit (open).** Our design already registers a `pb=` selector engine with Playwright (`docs/design.md`, query language section: "NOT and colour run in a `pb=` selector engine registered with Playwright in an isolated world"). Playwright documents that engine scripts are evaluated "in the page context" and the queries run in its utility world (source). Whether an engine can return capture data without writing to the DOM: UNVERIFIED, not tried. This is the likeliest route to an `isolated` level on those browsers.

**Fallback per browser, with losses (our synthesis from the checked facts only).**

| | Chromium (`outside`) | Firefox (`isolated` where possible) | WebKit (`isolated` where possible) |
| --- | --- | --- | --- |
| Structure, names | DOMSnapshot plus partial AX tree | `ariaSnapshot` plus engine query | same as Firefox |
| Boxes and hit tests | DOMSnapshot rects, `getNodeForLocation` | Not available from outside. A script in an isolated world can read boxes. | same |
| Computed styles, paint order | One DOMSnapshot call | Not available. Script only. | same |
| Closed shadow roots | Flattened by DOMSnapshot (probe) | Grok says the AX tree flattens them: UNVERIFIED | same |
| Pixels | `Page.captureScreenshot` | `page.screenshot()` | same |
| Cross-origin frames | One session per frame | Locators and Playwright frame handles | same |
| Visible to the page | Nothing of ours | Our scripts are hidden from page JS, layout still happens | same |

### Track 4: Features that need the page today

| Feature | Today | Least intrusive way that works | Status |
| --- | --- | --- | --- |
| Exact canvas text | Patches canvas methods before load | Screenshot of the canvas plus OCR gives pixels and approximate words. Exact words still need the patch (opt-in, `page` or `any`). The protocol has no canvas domain (our check). Grok mentions a Chromium accessibility feature that records text runs and the HTML-in-canvas proposal (`content="drawable"`, page must opt in). | The HTML-in-canvas page loads and describes `content="drawable"` and `drawElementImage` (checked). The Chromium issue 498093320 and the `kAccessibilityCanvas` flag: UNVERIFIED (the issue page is not readable by fetch). |
| "Has appeared / has disappeared" | MutationObserver from page load | DOM events (`childNodeInserted`, `childNodeRemoved`, `characterDataModified`, `attributeModified`, `attributeRemoved`, `documentUpdated`, `topLayerElementsUpdated`) after `DOM.enable` and `DOM.getDocument`; or a snapshot diff per phrase. | Events exist (checked). Grok says events come only for nodes the client has seen: Grok only. Not run. Our note: DOM events show presence, not visibility. "Has appeared" as in "became visible" needs layout, so a snapshot diff is the better default. Events miss changes between two snapshots that revert; events catch them. |
| Masking secrets in screenshots | Blanks the live DOM for the shot | Blank pixels on our side. Values to find: `inputValue` and `textValue` (checked) and text-box bounds in `textBoxes` (field exists; not tested). Not findable by value: canvas, cross-origin frames, generated `::before` text. | Playwright `mask` is **not** a substitute (our check): it adds `<x-pw-glass>`, an element in the top layer (`popover="manual"`, from `highlight.ts`). |
| Failure recording | Page performance observer; `data-pb-failing` mark | Playwright tracing is not outside when `snapshots` is on (checked). Outside options: `PerformanceTimeline` events (experimental), Chrome's own trace (our design's `diagnosis: full` already uses it), screenshots, and a mark drawn on the picture. | Trace screenshots through screencast: Grok only; `Page.startScreencast` is experimental (checked). |
| Freezing a page | Walks the page and style sheets | `Page.captureSnapshot` (MHTML: "iframes, shadow DOM, external resources, and element-inline styles", checked) plus DOMSnapshot plus a screenshot. | Not run. MHTML size and cost per element action are unknown. The default hook freezes before every element action. |

### Track 5: Settings design across tools

**How other tools do it** (Grok's survey; we opened the cited pages and checked what is listed).
- Playwright: config `use`, projects, `test.use` per file or describe. No per-step cascade. No intrusiveness setting.
- Cypress: documents five ways to set `env`: the config file, `cypress.env.json`, `CYPRESS_*`, `--env`, `setupNodeEvents` (checked). The page says `cypress.env.json` values override conflicting config values. Grok's full override order is not stated on that page: UNVERIFIED.
- TestCafe: `speed` from 1 to 0.01, a global setting that an action-specific speed overrides (checked).
- WebdriverIO, Selenium, Robot Framework (variable scopes), Puppeteer: pages load; the specific claims are Grok only except below.
- Puppeteer-extra stealth: `enabledEvasions`, all by default (checked). This is the closest model to per-feature switches.
- Katalon: execution profiles; other profiles "can either inherit or override" the default profile's variables (checked).
- browser-use: cloud sessions run "stealth enabled by default" (checked). Local settings are constructor options (Grok only).
- Stagehand: session parameters (Grok only; page loads).
- Anthropic computer use: admin app block and allow lists, per-app approval (checked on the cited article). OpenAI: site allow and block rules (checked). Grok's "confirmation requirements" and "watch mode": UNVERIFIED on the cited page.
- **Finding (Grok's survey, not exhaustive):** none of these tools has one inherited setting for "how far automation reaches into the page". Stealth and "human" behaviour come from plugins, launch flags, delays, or hosted browsers. A claim that no tool anywhere has one is UNVERIFIED.

**Level scheme.** Grok kept our four levels and the defaults in our document. Its table and pitfalls are sound and we keep them in section 3. Points worth keeping:
- Features that need a higher level should fail with a clear message ("needs pageAccess page") and not fall back quietly.
- Show the effective value and where it came from (our `settings.show` already does this).
- A step that raises the level must not leave later steps raised: scope it to the step or block.
- On Firefox and WebKit, `outside` is unavailable. Pick the next level down and log it once per run.
- Do not call `outside` "invisible". Stock Playwright still sends `Runtime.enable`.
- Two errors we corrected: failure recording `light` cannot use an in-page performance observer under `outside`; and the change log default needs one answer (below).

### Track 6: Copying the page out

This section checks Claude's "Copying the page out" write-up and `scripts/replay-probe.ts` at commit `5c3aaac`. The Heavy report, the Build report, and Heavy's follow-up are the inputs. We re-ran a few cheap cases on Chrome 156.

#### Compared with Claude's section

**Confirmed**

- HAR replay with the server stopped reloads the first response. The 60 items come back. The clicked tab, the typed text, and the original date and random stamp do not. Playwright matches URL and method, and the POST body too, so a nonce or a signed token misses. (Claude's probe; Build repeated this on a heavier fixture, including a signed GET and a random POST, which aborted. Build only for those two URLs and for WebSocket / service-worker results.)
- A static copy (`page.content()`, scripts off, other URLs from the HAR) keeps the DOM the test reached: the Notes tab still open, the 60 items still in the list. It does not keep typed values. (Claude, Build, and our check.)
- The unfold style sheet (`overflow: visible`, scroll boxes `height: auto`, `[hidden] { display: block }`, header `position: static`) shows the hidden panel, the 60 box rows, and the text below the fold. It does not invent rows that were never in the DOM. (Claude and Build.)
- `scripts/replay-probe.ts` installs no event listener. The Firefox and WebKit "none" figures in the table did not come from that file. (checked: the script has no `resize` listener.)
- On Chrome, a live full-page shot is visible to the page. A viewport shot is not. Under `outside`, take the tall picture from the copy. (Claude, our earlier check, Track 6 re-run.)
- Closed shadows are missing from `page.content()`. Canvas pixels are missing from HTML serialization. (Build and our check.)

**Contradicted or refined**

- Claude wrote that with scripts off, "animations and timers stop, so pictures of the copy are the same every time." JavaScript timers do not run. CSS animations do. Our check: two 48x48 clips 280 ms apart, `javaScriptEnabled: false`, differed in 12.5% of pixels (288 of 2,304, threshold 16 per channel). The same clips were identical after `animation: none !important`. Build saw a 100% difference on its 48x48 box in Chromium, Firefox, and WebKit. The exact percentage depends on the animation and the timing; the qualitative result is the same. A freeze sheet must set `animation: none` and `transition: none`.
- Claude's Chrome event table is in the right direction but too exact. On Chrome 156.0.8078.47, five back-to-back runs gave:

  | Call | `resize` | `visualViewport` `resize` | ResizeObserver |
  | --- | --- | --- | --- |
  | CDP or Playwright viewport screenshot | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 |
  | CDP `captureBeyondViewport` (clip 800x3000) | 2, 1, 1, 1, 1 | 2, 1, 1, 1, 1 | 2, 0, 0, 0, 0 |
  | Playwright `fullPage: true` | 1, 1, 1, 1, 1 | 1, 1, 1, 1, 1 | 0, 0, 0, 0, 0 |

  So Claude's "`resize` 1, visual viewport `resize` 1" for Playwright `fullPage` is confirmed. The "raw `captureBeyondViewport`: `resize` 2, `ResizeObserver` 2" pair happens, but only in some runs (it was also the pair in our first Track 2 experiment). Most runs here were 1, 1, and 0. Build, on Playwright Chromium 159.0.8154.6, saw 1, 1, and 0 for both `fullPage` and `captureBeyondViewport`, in one run. Do not treat any single triple as a constant. Do treat "Chrome live tall shots fire `resize` and `visualViewport` `resize`" as a fact.
- Firefox and WebKit "none" for live full-page events: Build reported no increase on either browser. We did not re-run Firefox or WebKit. **(Build only.)**
- `DOM.getTopLayerElements` returned `["::backdrop", "DIALOG"]` on Chrome 156, in this document's earlier experiment and again in Track 6. Build got `{ nodeIds: [] }` on Chromium 159, even with a modal open. Hit-testing still returned `::backdrop` on both browsers. The capture path should not rely on `getTopLayerElements` alone.
- Claude (and Heavy) cited Mozilla bug 293834 for "saved pages lose typed form values." That bug is about Firefox "Save Page As," and it was resolved fixed years ago (checked). `page.content()` still loses values for a different reason: Playwright 1.65.2 implements it as `utilityContext()` then `root.outerHTML` (checked in the 1.65.2 package). Bug 1744729 (shadow DOM missing from Save As) is still open, and `page.content()` without `includeShadow` also omits shadows.

**New**

- Multi-channel copy, not one call. See the table below.
- `page.content({ includeShadow: true })` is a real 1.65.2 option (checked in the types). It adds open shadows as `<template shadowrootmode="open">`. Closed roots are never included, as the types say. Our check matched that.
- `Element.getHTML({ serializableShadowRoots: true })` included only the root created with `serializable: true`. Passing the open `ShadowRoot` object added the open tree too. The closed non-serializable root is not on `element.shadowRoot`, so a main-world call cannot pass it without having kept the reference. This call, used through `page.evaluate`, is main-world and visible. Prefer CDP or the utility-world `content({ includeShadow })` path.
- `CSS.getStyleSheetText` on a constructed sheet (`isConstructed: true`, `ownerNode` null) returned the adopted rule, and the live computed background was `rgb(1, 2, 3)` (our check, Chrome 156). Build used this to restore the color in a copy. Heavy's line that comments "may be dropped" was not in Build's source sheet; our sheet kept `/* keep-comment */`. Treat dropped comments as UNVERIFIED.
- MHTML (`Page.captureSnapshot`) used `<template shadowmode="open">` and `shadowmode="closed"`, not `shadowrootmode`. Quoted-printable soft breaks split tags (`<template=\r\n shadowmode=...`). Form values and canvas pixels were not in the archive. (Build, and our check of the `shadowmode` spelling and soft breaks.)
- A viewport screenshot of the live page versus the raw `page.content()` copy differed by about 44-46% of pixels in Build's three browsers, from missing form state, shadows, canvas, and adopted color. We did not re-run that large fixture. The self-check idea is sound; the 45% figure is **(Build only)**.
- Virtual-list unfold: Build's 200-row list had only 6 rows in the DOM. Unfolding the scroller stretched the spacer and did not invent `virt 199`. **(Build only.)**
- `<details>`: the basic unfold sheet opened it in Chromium and left a 0x0 box in Firefox and WebKit, even with `details > * { display: block !important }`. Build's advice is to write the `open` attribute into the copy. **(Build only.)**
- Lazy images: Chromium requested Build's lazy image before any screenshot (so it was in the HAR). Firefox and WebKit did not, and the copy then failed that URL. **(Build only.)**
- Service workers on HAR replay were unstable across browsers in Build's run. Playwright's `serviceWorkers: 'block'` is the predictable setting if the HAR is meant to be the source of truth (Playwright docs, loads). **(Build only** for the per-browser behaviour.)

#### Best static-copy methods, and what each keeps

From Build's table, checked where a short Chrome 156 run could repeat it. Firefox and WebKit columns that we did not re-run are Build only.

| Feature | `page.content()` | `content({ includeShadow: true })` | main-world `getHTML({ serializableShadowRoots: true })` | `DOMSnapshot` | MHTML `Page.captureSnapshot` | Element screenshot |
| --- | --- | --- | --- | --- | --- | --- |
| DOM after the test (tabs, rendered list, stamp text) | yes | yes | yes | yes (Chromium) | yes | n/a |
| Typed text, password, textarea | no (our check) | no | no | yes; password is raw (our check) | no (Build) | n/a |
| Checkbox ticked by the test | no (our check) | no | no | `inputChecked` (our check) | no (Build) | n/a |
| Default `checked` in the HTML | yes (our check) | yes | yes | `inputChecked` | Build: kept as markup | n/a |
| Selected option | no (our check) | no | no | `optionSelected` on the `OPTION`, not on the `<select>`'s `inputValue` (our check) | no (Build) | n/a |
| Open shadow | no | yes, `shadowrootmode="open"` (our check) | only if serializable or the root is passed | yes (our check) | yes, as `<template shadowmode="open">` (our check) | paints |
| Closed shadow | no | no (types, and our check) | only with a held `ShadowRoot` ref, or if `serializable: true` | yes (our check) | yes, `shadowmode="closed"` (our check) | paints |
| Canvas pixels / drawn words | no | no | no | no useful text: a `CANVAS-WORD` hit can be the page's own `<script>` (Build warned; our first parser made that mistake) | empty `<canvas>` (Build) | yes (Build) |
| Adopted / constructed stylesheet | no | no | no | no | no (Build) | color is in the picture |
| Same-origin iframe document | no (our check) | no | no | yes, a second document, including the frame's input value (our check) | yes, a separate MIME part (Build) | n/a |
| `::backdrop` | no | no | no | no (our check) | not a useful node (Build: not tested) | a hit test finds it |

Practical recipe, from Build, which we agree with on Chromium:

1. Chromium, `outside`: `DOMSnapshot` for structure, form state, shadows, and iframes; `CSS.getStyleSheetText` for constructed sheets; a clip screenshot for each canvas; `DOM.getNodeForLocation` (and `getTopLayerElements` when it returns anything) for the backdrop.
2. Write values, `checked`, `selected`, and `open` into the HTML you serve. Scripts stay off. Add `animation: none` and `transition: none`.
3. Firefox and WebKit: utility-world `content({ includeShadow: true })` plus Playwright `inputValue` / `isChecked` / select reads plus canvas clips. Closed non-serializable shadows have no DOMSnapshot path there. **(Build only** for the cross-browser half.)
4. Keep the HAR for files the page actually requested. A lazy image that never loaded is a hole.
5. MHTML is a secondary archive of iframe and shadow markup. It is a bad place to read form state or canvas. SingleFile was not run.

`page.content()` and `locator.inputValue()` are outside the page's main world in 1.65.2. They are not outside the browser.

#### How to detect an unfaithful copy

Claude's self-check stands: take a viewport screenshot of the live page (no page-visible call) and one of the copy, and compare them. If they differ, do not trust positions or pictures from the copy, and fall back.

Build's raw `page.content()` copy was off by about 45% of 1000x700 pixels, for missing form state, shadows, canvas, and adopted color. Font family and a container-query color still matched when the font file was in the HAR and the viewport was the same. `deviceScaleFactor` other than 1 was not tried. The 45% figure is **(Build only)**; the method is the one to keep.

#### Offline replay limits

The HAR is a mini server for the first load, not a capture of the step the test reached.

- Stable GET URLs match. A query string that includes `Date.now()`, or a POST body that includes `Math.random()`, does not. The failure is an aborted request (`notFound: 'abort'`), not a wrong 200. **(Build only** for the signed and POST cases; Claude already stated the matching rule, which is in the Playwright mock docs, checked by path.)
- `Date.now()` and `Math.random()` in the page run again. The stamp changes.
- WebSockets are not replayed from the HAR. Build's `routeWebSocket` mock worked in all three browsers. **(Build only.)**
- Service workers: not a stable HAR feature in Build's run (Chromium's worker hid the recorded body; Firefox HAR had no `/sw.js`; WebKit used the worker once and the network the next time). **(Build only.)**
- Replaying the test's own clicks and keystrokes would put the tab and the text back. That is a second recording (rrweb's model). rrweb and Replay.io were not run. It is reasonable for "open this failed step later." It is a poor way to build the composite on every step: clocks, signatures, and sockets still diverge. The static copy already has the DOM the test reached, without running the app again.

On failure, store the HAR plus the value-patched HTML. The HAR is the first load. The patched HTML is the step. MHTML can sit beside them if its `shadowmode` and form gaps are known.

#### Full-page and unfolded renders

- Live tall shots: use the Chrome 156 table above. Firefox and WebKit were quiet in Build's run **(Build only)**. Under `outside`, shoot the copy on Chromium.
- The repo unfold sheet is safe because it runs on the copy. It is not a complete unfold. `[hidden]` opens. `display: none` does not, until you add a rule. Scroll boxes that already contain every row open. A virtual list does not: you get the rendered rows plus the spacer's empty height. `<details>` was not reliable under CSS alone in Build's Firefox and WebKit; set `open` in the markup. **(Build only** for `display:none`, `<details>`, and the virtual list.)
- Playwright issue 30149 documents Chromium full-page shots firing `resize` (sometimes shrinking the window to 1x1). It is the same class of problem as shinytest2 issue 367. That issue is closed, with a note that `captureBeyondViewport` is not a Playwright screenshot option (the CDP command is a different path).

#### New ideas that stay off the live page

- Build the composite in a second context, scripts off, filled by the multi-channel recipe, and measured there.
- Use the viewport pixel compare as a hard gate, not a minor diagnostic.
- Sample `DOM.getNodeForLocation` over a coarse grid when `getTopLayerElements` is empty, and inject a backdrop placeholder into the copy.
- For virtual lists, either accept "only rows that exist in the DOM" or scroll the live page (intrusive, opt-in). Do not present the unfolded spacer as a complete list.
- Default to `serviceWorkers: 'block'` when the HAR is the source of truth.
- Lazy-copy reuse is still right, but "the HAR already has every image" is not.

## 3. Proposed defaults and open questions

These are proposals for Dan to accept, change or reject. Nothing here is built. `pageAccess` levels are as in `docs/research/non-intrusive-capture.md`: `outside`, `isolated`, `page`, `any`. "Plain run" means a test run that is not an agent session or the Workbench.

| Setting | Proposed default | Why, and what changed from our document |
| --- | --- | --- |
| `pageAccess` | Plain run on Chromium: `outside`. Firefox and WebKit: `isolated` (the lowest level they can offer from Playwright's public API), logged once per run. Agents: `page`. Workbench: `any`. | Unchanged in shape. Firefox and WebKit cannot do `outside` through Playwright (Track 3). Do not describe `outside` as invisible: stock Playwright still sends `Runtime.enable` and fires `__playwright_mark_target__` on actions. |
| `capture` method under `outside` | DOMSnapshot plus `DOM.getNodeForLocation` hit tests, as the probe. Also call `DOM.getTopLayerElements`, but do not rely on it alone: it listed the backdrop on Chrome 156 and was empty on Playwright Chromium 159 (Build). | Track 2, refined in Track 6. |
| Hit test count | Keep today's cap (2,000 hit tests) and make it a setting with that default. | No new evidence. 8,000 rows took 45 ms for hit tests at the probe's size. |
| `content-visibility` rule | Do not call a box hidden because it has no layout. Read the container's `content-visibility` and mark children "skipped by the page". | New (Track 2, our check). |
| `canvasText` | `off` below `page`. `on` at `page` and `any`. | Exact canvas text needs the page patch. Outside, offer pixels plus optional OCR. |
| `changeLog` | `snapshots`: compare the capture each phrase already makes. `dom-events`: opt-in, uses `DOM.enable` and DOM events. `page`: today's MutationObserver, only at `page` or `any`. | Resolves a Track 4 and Track 5 conflict. Track 4 favoured DOM events, Track 5 off. A snapshot diff adds no new calls and sees visibility, but misses a change that appears and reverts between two captures. |
| `maskScreenshots` | `pixels` at `outside` and `isolated`: blank rectangles on our side. `dom` only at `page` and `any`. | Playwright's `mask` adds a DOM element, so it is not a substitute (our check). Pixel blanking cannot find canvas, cross-origin frames or generated text. |
| `fullPageScreenshots` | Viewport shots of the live page by default. Under `outside`, take any tall or unfolded picture from a static copy, not the live page. A live Chrome `fullPage` or `captureBeyondViewport` shot fires `resize` and `visualViewport` `resize` (ResizeObserver only sometimes). | Track 6. Claude already said to shoot the copy on Chrome. The `visualViewport` half is now confirmed, and the exact counts vary. |
| `failureRecording` | `light`: Playwright console and page-error events, screenshot, picture mark on our side, no in-page observer at `outside`. `full`: Chrome trace (as today's `diagnosis: full`). | Track 5 listed an in-page observer under `outside`. That is wrong. `PerformanceTimeline` is an option but experimental. |
| `monitorPage` | On by default: Playwright's `console` and `pageerror` events, and `Log` (already enabled by Playwright). `Audits` (CSP issues) off until we have checked what it costs. | Playwright already receives these. `Audits` is an extra experimental domain. |
| `frozenPages` / static copy | Keep the current hook at `page` and `any`. At `outside`, prefer a multi-channel static copy: DOMSnapshot (or utility-world `content({ includeShadow: true })` plus value reads), constructed stylesheet text, canvas clips, values written into the HTML, scripts off, and a freeze sheet (`animation: none; transition: none`). MHTML is a secondary archive, not the place to read form values or canvas. Compare a viewport screenshot of the copy with the live viewport before trusting it. | Track 6. Claude's MHTML-plus-DOMSnapshot idea stays, with the form, shadow, animation, and self-check gaps filled in. |
| `harReplay` | Off as a capture path. On as a diagnosis aid, with `serviceWorkers: 'block'`, and never in place of the value-patched HTML. | Track 6. The HAR is the first load. |
| `watch` (user input stream) | Off in plain runs. On in the Workbench at `any`. | It needs page listeners and a binding. |
| Patched Playwright (`rebrowser`, Patchright) | Not a setting. Documented, not bundled. | Section 2, Track 1. Lag behind our pin and loss of console capture. |
| Settings behaviour | The nearest scope wins (as today). A feature that needs a higher level than the effective one fails with a clear message. Scope a raised level to the step or block. `settings.show` lists where each value came from. | Track 5 and the existing cascade in `docs/design.md`. |

**Open questions**

1. Does anything flag a pure DevTools capture in the field? Grok found no source on EDR tools or extensions. We did not test. A real test on a customer-like machine would settle it.
2. Can a `pb=` selector engine hand back capture data without touching the DOM? It would be the main route to `isolated` on Firefox and WebKit. Not tried.
3. Does `DOMSnapshot` or `DOM.getTopLayerElements` work through Electron's debugger and WebView2? Not tried.
4. What does `Page.captureSnapshot` cost per element action on a real page? Not measured.
5. Should the change log trade transient changes for zero extra calls? Our proposed default (`snapshots`) misses a change that appears and reverts between two captures.
6. How much of the open-popover failure we could not reproduce is a reader bug? We found a way to close an open popover (a modal dialog), but not a way to make an open one read hidden through DOMSnapshot. Needs the real case that led to the question.
7. Headed Chrome and timing: would a page see a 2 s main-thread stall from a 140k-element capture through `requestAnimationFrame` gaps or Event Timing? We tested `longtask` only, headless.
8. The experimental protocol pieces (`DOMSnapshot`, `getTopLayerElements`, `Page.captureSnapshot`, `PerformanceTimeline`): who watches for removals? A test on each new Chrome stable would catch it.
9. Anything named in Grok's reports as UNVERIFIED in the Sources list below, especially Chromium's layout-forcing behaviour and crbug numbers 587728033 and 498093320.
10. Whether `@playwright/test` runs unchanged on a `rebrowser-playwright` alias. If a user asks for it, test before documenting.
11. Event-count variance for `captureBeyondViewport` on Chrome 156 (sometimes 2 `resize` and 2 ResizeObserver, often 1 and 0). Headed Chrome and other versions would settle how wide the range is.
12. Firefox and WebKit live full-page events, `<details>` unfold, lazy images, and service-worker HAR behaviour: Build only, not repeated here.
13. Should a viewport pixel-diff be a hard gate before a step trusts a copy? What threshold still allows position trust once values, shadows, and canvas are injected?
14. Virtual lists: accept "only rows that exist" (honest blank) or allow an opt-in live scroll?
15. `DOM.getTopLayerElements` empty on some Chromium builds: is a grid of `getNodeForLocation` hits enough, and should we record the Chrome version that produced an empty list?

## 4. Sources

Status words: **read** we opened it and read the relevant part. **loads** the page returned 200 but we did not read it closely or its text is built in the browser. **blocked** curl failed and a second fetch method worked (`WebFetch`). **failed** did not load.

### Protocol and Chromium
- DevTools protocol definition, the file the web pages are built from: https://github.com/ChromeDevTools/devtools-protocol/blob/master/json/browser_protocol.json (read; every protocol claim above comes from it)
- Domain pages (render with scripts, so the files above were used instead): https://chromedevtools.github.io/devtools-protocol/tot/DOM/ , `.../DOMSnapshot/` , `.../Page/` , `.../Accessibility/` , `.../PerformanceTimeline/` (loads)
- Top layer in DevTools: https://developer.chrome.com/blog/top-layer-devtools (read)
- Chromium source `inspector_dom_snapshot_agent.cc`: https://source.chromium.org/chromium/chromium/src/+/main:third_party/blink/renderer/core/inspector/inspector_dom_snapshot_agent.cc (loads; the layout-forcing claim is UNVERIFIED)
- Chromium issue 498093320: https://issues.chromium.org/issues/498093320 (loads; text not readable: UNVERIFIED)
- HTML in canvas guide: https://developer.chrome.com/docs/modern-web-guidance/guides/visual-design/expose-canvas-content-to-browser-features (read the part on `drawable`)
- What forces layout (Paul Irish): https://gist.github.com/paulirish/5d52fb081b3570c81e3a (loads; not re-read)
- Electron `webContents` and `debugger`: https://www.electronjs.org/docs/latest/api/web-contents , https://www.electronjs.org/docs/latest/api/debugger (read: `debugger.attach` and `sendCommand`)
- WebView2 DevTools protocol (ours, not from Grok): https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/chromium-devtools-protocol (read: `CallDevToolsProtocolMethod`)

### Detection
- DataDome, 2024: https://datadome.co/threat-research/how-new-headless-chrome-the-cdp-signal-are-impacting-bot-detection/ (blocked, then read)
- Castle, the break: https://castle.io/blog/why-a-classic-cdp-bot-detection-signal-suddenly-stopped-working-and-nobody-noticed (read; V8 commits 7 and 9 May 2025)
- Castle, injected scripts: https://castle.io/blog/how-to-detect-scripts-injected-via-cdp-in-chrome-2 (read in part; 2 April 2025)
- rebrowser-bot-detector README: https://github.com/rebrowser/rebrowser-bot-detector (read; Chrome 137, `prepareStackTrace`)
- rebrowser-patches: https://github.com/rebrowser/rebrowser-patches (read; modes, 1.64.1, 2026-10-14)
- rebrowser blog: https://rebrowser.net/blog/how-to-fix-runtime-enable-cdp-detection-of-puppeteer-playwright-and-other-automation-libraries (loads)
- Patchright: https://github.com/Kaliiiiiiiiii-Vinyzu/patchright (read)
- Surfsky: https://surfsky.io/blog/tired-of-patching-playwright (read; vendor of a competing product)
- Surfsky on dev.to: https://dev.to/surfsky/how-to-detect-playwrights-2apa (read in part)
- Playwright source, read at `main` and re-checked in the installed 1.65.2 package: `crPage.ts`, `crBrowser.ts`, `ffPage.ts`, `wkPage.ts`, `page.ts`, `frames.ts`, `dom.ts`, `injectedScript.ts`, `screenshotter.ts`, `highlight.ts`, `snapshotter.ts`, `snapshotterInjected.ts` under https://github.com/microsoft/playwright/tree/main/packages/playwright-core/src/server
- Playwright commit (old; `Page.createIsolatedWorld` with the utility world name): https://github.com/microsoft/playwright/commit/c9e673c6dca746384338ab6bb0cf63c7e7caa9b2 (read; used only for the utility-world name)

### Firefox and WebKit
- W3C WebDriver BiDi: https://w3c.github.io/webdriver-bidi/ (read: `locateNodes`, `script`, `captureScreenshot`)
- Firefox accessibility locator: https://bugzilla.mozilla.org/show_bug.cgi?id=1885577 (blocked, then read: fixed in 127)
- WebKit `locateNodes`: https://bugs.webkit.org/show_bug.cgi?id=288329 (read: resolved; 2026-07-08 commit). Bug 332540: https://bugs.webkit.org/show_bug.cgi?id=332540 (loads; not read)
- Playwright issue about Juggler and BiDi: https://github.com/microsoft/playwright/issues/37277 (read in part)
- Juggler: https://github.com/microsoft/playwright/tree/main/browser_patches/firefox/juggler (loads)
- MDN BiDi `locateNodes`, `script`: https://developer.mozilla.org/en-US/docs/Web/WebDriver/Reference/BiDi/Modules/browsingContext/locateNodes , `.../script` (loads)
- Playwright docs: https://playwright.dev/docs/aria-snapshots , `/docs/browser-contexts` , `/docs/evaluating` , `/mcp/snapshots` (load). **failed:** https://playwright.dev/docs/api/class-accessibility (404, the page is gone)
- DeepWiki, browser patching: https://deepwiki.com/microsoft/playwright/2.2-browser-patching-system (**failed:** 429; not checked; nothing here depends on it)

### Features and screenshots
- Playwright: https://playwright.dev/docs/api/class-page#page-screenshot , `/docs/api/class-pageassertions#page-assertions-to-have-screenshot-1` , `/docs/api/class-tracing` , `/docs/trace-viewer` (load; claims about `mask` and tracing were checked against source and our run instead)

### Settings across tools
- Playwright: https://playwright.dev/docs/test-configuration , `/docs/test-projects` , `/docs/test-use-options` (load)
- Cypress: https://docs.cypress.io/app/guides/environment-variables (read), https://docs.cypress.io/app/references/configuration (loads)
- TestCafe: https://testcafe.io/documentation/402638/reference/configuration-file (read: `speed`)
- WebdriverIO: https://webdriver.io/docs/configuration , https://webdriver.io/docs/capabilities (load)
- Selenium: https://www.selenium.dev/documentation/webdriver/drivers/options/ (loads)
- Robot Framework: https://docs.robotframework.org/docs/variables , https://robotframework.org/robotframework/latest/RobotFrameworkUserGuide.html (load)
- Katalon: https://docs.katalon.com/katalon-studio/manage-projects/project-settings/execution-settings-in-katalon-studio (read: profiles inherit or override), https://docs.katalon.com/katalon-studio/data-driven-testing/global-variables-and-execution-profile (loads)
- Puppeteer-extra stealth: https://github.com/berstend/puppeteer-extra/tree/master/packages/puppeteer-extra-plugin-stealth (read: `enabledEvasions`)
- browser-use: https://docs.browser-use.com/cloud/browser/stealth (read), https://docs.browser-use.com/open-source/all-parameters (loads)
- Stagehand: https://docs.stagehand.dev/v2/configuration/browser (loads)
- Claude computer use admin controls: https://support.claude.com/en/articles/18483812-set-up-computer-use-for-team-and-enterprise-plans (read)
- OpenAI workspace controls: https://help.openai.com/articles/20001510-manage-browser-and-computer-use-in-your-enterprise-workspace (read; no "confirmation" or "watch mode" on it), https://platform.openai.com/docs/guides/tools-computer-use (loads)
- MDN WebDriver capabilities: https://developer.mozilla.org/en-US/docs/Web/WebDriver/Capabilities (loads)

### Track 6 (copying the page out)
- Playwright `page.content({ includeShadow })`: https://playwright.dev/docs/api/class-page#page-content (read: closed roots are never included)
- Playwright 1.65.2 implementation of `content()`: `utilityContext()` then `injected.documentContent` / `outerHTML` (read in the installed package)
- Playwright HAR matching and `routeFromHAR`: https://playwright.dev/docs/mock (loads)
- Playwright service workers, including `serviceWorkers: 'block'`: https://playwright.dev/docs/service-workers (loads)
- Playwright `routeWebSocket`: https://playwright.dev/docs/api/class-browsercontext#browser-context-route-web-socket (loads)
- CDP `CSS.getStyleSheetText` / `CSSStyleSheetHeader.isConstructed`: in `browser_protocol.json` (read); the web page https://chromedevtools.github.io/devtools-protocol/tot/CSS/#type-CSSStyleSheetHeader (loads)
- `Element.getHTML` and serializable shadow roots: https://developer.mozilla.org/en-US/docs/Web/API/Element/getHTML (loads), https://html.spec.whatwg.org/multipage/dynamic-markup-insertion.html#dom-element-gethtml (loads)
- WHATWG HTML PR 10260: https://github.com/whatwg/html/pull/10260 (loads)
- Mozilla bug 293834 (Save Page As form state; resolved fixed): https://bugzilla.mozilla.org/show_bug.cgi?id=293834 (blocked to curl, then read)
- Mozilla bug 1744729 (Save As loses shadow DOM; still open): https://bugzilla.mozilla.org/show_bug.cgi?id=1744729 (blocked to curl, then read)
- Playwright issue 30149 (full-page `resize`, sometimes 1x1): https://github.com/microsoft/playwright/issues/30149 (read)
- shinytest2 issue 367: https://github.com/rstudio/shinytest2/issues/367 (already listed)
- rrweb guide: https://github.com/rrweb-io/rrweb/blob/master/guide.md (loads; Claude cited `.../blob/main/guide.md`, which also loads)
- Datadog session-replay troubleshooting: https://docs.datadoghq.com/session_replay/troubleshooting/ (Claude, loads) and https://docs.datadoghq.com/real_user_monitoring/session_replay/browser/troubleshooting/ (Build, loads)
- Claude's section and probe: `docs/research/non-intrusive-capture.md`, `scripts/replay-probe.ts`, commit `5c3aaac`

### Our own files
- `docs/research/non-intrusive-capture.md`, `scripts/nonintrusive-probe.ts`, `docs/design.md` in this repo.

### Citations that failed a check
- Playwright `accessibility` class page: 404 (the API is gone from 1.65.2).
- DeepWiki: 429, not checked.
- Chromium source and issue pages: load but the text cannot be read by fetch, so the claims behind them are UNVERIFIED.
- Mozilla Bugzilla (400) and DataDome (403) refused plain `curl`; a second fetch method read them.
- Claims in Grok's reports that the cited page does not support: OpenAI "confirmation" and "watch mode"; Cypress's full override order; "can appear as a long task" (our run saw none); "`accessibility.snapshot()`"; Playwright `mask` and tracing as outside; `__pwInitScripts`.
- Track 6: Mozilla bug 293834 does not support the claim that saved pages still lose form values (it was fixed for Firefox Save Page As). `page.content()` still loses them because it uses `outerHTML`. Heavy's "comments may be dropped" from `CSS.getStyleSheetText` was not shown in Build's sheet and did not happen in our run. Build's Firefox and WebKit event, unfold, HAR, lazy-image, and service-worker numbers were not repeated here.
- There is no version conflict between the Heavy follow-up and Build: both say Chromium 159.0.8154.6, Firefox 159.0, and WebKit 27.2. Those are Build's browsers, not Chrome 156.

## Appendix: experiments (ours)

All runs: Google Chrome 156.0.8078.47 (`executablePath: '/usr/bin/google-chrome'`), headless, `@playwright/test` 1.65.2, Node v24.22.1, on 2026-12-05. Scripts are shown as run. Each used a throwaway local page; nothing touched the internet. One run each; timings are not averaged.

Notes on what the scripts do and do not show:
- Script 1 (A and D) reads DOMSnapshot rows by element id. In its first test (`A`) the popover was closed by `showModal()`, which is why those rows show no layout. That is a finding (section 2, Track 2), not a bug in the reader. `A2` repeats the test with a popover that stays open.
- Script 2 uses a local HTTP server and `goto` so the init scripts are in place before the page loads. `B` has a control: the same `longtask` observer must report a 150 ms busy loop. An earlier draft of this experiment used `setContent` and added the observer too late; that draft's B and C results were thrown away.
- Not tested: headed Chrome, other Chrome versions, Firefox, WebKit, Electron, WebView2, an EDR tool.

### Script 1: DOMSnapshot rows, top layer, `inert`, `content-visibility`, iframes (`exp-a-d.mjs`)

```js
import { chromium } from '@playwright/test';
import http from 'node:http';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: [] });
console.log('browser', browser.version());
const STY = ['display', 'visibility', 'opacity', 'content-visibility'];

const snap = async (cdp) => {
  const t = performance.now();
  const s = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: STY, includePaintOrder: true, includeDOMRects: true });
  return { s, ms: performance.now() - t };
};
const idx = (s) => {
  const d = s.documents[0], n = d.nodes, S = s.strings;
  const L = new Map(); d.layout.nodeIndex.forEach((ni, k) => L.set(ni, k));
  return { d, n, S, L };
};
const describe = (s, testId) => {
  const { d, n, S, L } = idx(s);
  for (let i = 0; i < n.nodeName.length; i++) {
    if (n.nodeType[i] !== 1) continue;
    const at = n.attributes[i]; let id = '';
    for (let k = 0; k < at.length; k += 2) if (S[at[k]] === 'id') id = S[at[k + 1]];
    if (!testId.includes(id)) continue;
    const k = L.get(i);
    const row = { id, tag: S[n.nodeName[i]], inLayout: k !== undefined };
    if (k !== undefined) {
      row.bounds = d.layout.bounds[k].map(Math.round);
      row.styles = Object.fromEntries(STY.map((p, j) => [p, S[d.layout.styles[k][j]]]));
      row.paintOrder = d.layout.paintOrders?.[k];
    }
    console.log(JSON.stringify(row));
  }
  const pseudo = [];
  for (let i = 0; i < n.nodeName.length; i++) if (S[n.nodeName[i]]?.startsWith('::')) pseudo.push(S[n.nodeName[i]]);
  console.log('pseudo-element nodes:', JSON.stringify(pseudo));
};

// ---- A: top layer, popover, dialog, inert, content-visibility, details
{
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<!doctype html><body style="margin:0">
  <div popover id="pop-open" style="inset:auto;left:50px;top:50px;width:200px;height:60px">Open popover</div>
  <div popover id="pop-closed" style="left:50px;top:200px">Closed popover</div>
  <dialog id="dlg-modal"><button id="dlg-btn">In modal</button></dialog>
  <dialog id="dlg-closed">Closed dialog</dialog>
  <div id="inert-host" inert><button id="inert-btn">Inert button</button></div>
  <div style="height:3000px"></div>
  <div id="cv" style="content-visibility:auto;contain-intrinsic-size:auto 500px"><p id="cv-p">Skipped content</p></div>
  <div id="cv-hidden" style="content-visibility:hidden;contain-intrinsic-size:auto 100px"><p id="cv-h-p">Hidden content</p></div>
  <details open id="det-open"><summary>S</summary><p id="det-p">in details</p></details>
  <script>
    document.getElementById('pop-open').showPopover();
    document.getElementById('dlg-modal').showModal();
  </script></body>`);
  const cdp = await page.context().newCDPSession(page);
  const { s } = await snap(cdp);
  console.log('\n== A: DOMSnapshot rows (Chrome ' + browser.version() + ')');
  describe(s, ['pop-open', 'pop-closed', 'dlg-modal', 'dlg-closed', 'dlg-btn', 'inert-host', 'inert-btn', 'cv', 'cv-p', 'cv-hidden', 'cv-h-p', 'det-open', 'det-p']);
  // inert attribute visible?
  const { d, n, S } = idx(s);
  for (let i = 0; i < n.nodeName.length; i++) {
    const at = n.attributes[i] ?? [];
    for (let k = 0; k < at.length; k += 2) if (S[at[k]] === 'inert') console.log('inert attribute present on node', S[n.nodeName[i]]);
  }
  // DOM.getTopLayerElements
  try {
    await cdp.send('DOM.enable');
    await cdp.send('DOM.getDocument', { depth: 0 });
    const tl = await cdp.send('DOM.getTopLayerElements');
    const names = [];
    for (const nodeId of tl.nodeIds) { const r = await cdp.send('DOM.describeNode', { nodeId }); names.push(r.node.nodeName + '#' + (r.node.attributes ? r.node.attributes[r.node.attributes.indexOf('id') + 1] : '')); }
    console.log('DOM.getTopLayerElements ->', JSON.stringify(names));
  } catch (e) { console.log('getTopLayerElements error', e.message); }
  // hit test at popover centre and at modal button
  for (const [name, x, y] of [['popover centre', 150, 80], ['top-left corner of viewport', 5, 5]]) {
    try { const r = await cdp.send('DOM.getNodeForLocation', { x, y, includeUserAgentShadowDOM: false, ignorePointerEventsNone: true }); const d2 = await cdp.send('DOM.describeNode', { backendNodeId: r.backendNodeId }); console.log('getNodeForLocation', name, '->', d2.node.nodeName, JSON.stringify(d2.node.attributes ?? [])); } catch (e) { console.log('getNodeForLocation error', e.message); }
  }
  // page-visible view of same
  console.log('page view:', JSON.stringify(await page.evaluate(() => ({
    popOpenMatches: document.getElementById('pop-open').matches(':popover-open'),
    modalOpen: document.getElementById('dlg-modal').open,
    popOpenDisplay: getComputedStyle(document.getElementById('pop-open')).display,
    cvChildVisible: document.getElementById('cv-p').checkVisibility({contentVisibilityAuto:true}),
  }))));
  await page.close();
}

// ---- A2: why a popover can read as hidden: closed popover display:none, and a user-styled popover with display:contents-ish
{
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<div popover id="p1">P1</div><div popover id="p2" style="display:block">P2 forced display on closed</div>
  <div popover id="p3">P3</div><script>document.getElementById('p3').showPopover(); document.getElementById('p3').style.opacity='1'</script>`);
  const cdp = await page.context().newCDPSession(page);
  const { s } = await snap(cdp);
  console.log('\n== A2: closed popover (p1), closed but display:block (p2), open (p3)');
  describe(s, ['p1', 'p2', 'p3']);
  await page.close();
}

// ---- D: OOPIF
{
  const mk = (port, body) => new Promise((r) => { const sv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(body); }).listen(port, '127.0.0.1', () => r(sv)); });
  const s2 = await mk(9302, '<!doctype html><button id="x">Cross-origin button</button>');
  const s1 = await mk(9301, '<!doctype html><h1>Main</h1><iframe id="same" srcdoc="<button>Same-origin srcdoc</button>"></iframe><iframe id="cross" src="http://localhost:9302/"></iframe>');
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:9301/');
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const { s } = await snap(cdp);
  const docs = s.documents.map((d) => ({ url: s.strings[d.documentURL], nodes: d.nodes.nodeName.length, frame: s.strings[d.frameId] }));
  console.log('\n== D: documents in the main-target snapshot');
  console.log(JSON.stringify(docs));
  console.log('frames Playwright sees:', JSON.stringify(page.frames().map((f) => f.url())));
  // A session on the cross-origin frame
  const fr = page.frames().find((f) => f.url().includes('9302'));
  const cdp2 = await page.context().newCDPSession(fr);
  const r2 = await cdp2.send('DOMSnapshot.captureSnapshot', { computedStyles: STY });
  console.log('session on the cross-origin frame ->', JSON.stringify(r2.documents.map((d) => ({ url: r2.strings[d.documentURL], nodes: d.nodes.nodeName.length }))));
  s1.close(); s2.close(); await page.close();
}
await browser.close();
```

Output:

```text
browser 156.0.8078.47

== A: DOMSnapshot rows (Chrome 156.0.8078.47)
{"id":"pop-open","tag":"DIV","inLayout":false}
{"id":"pop-closed","tag":"DIV","inLayout":false}
{"id":"dlg-modal","tag":"DIALOG","inLayout":true,"bounds":[347,271,105,59],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":5}
{"id":"dlg-btn","tag":"BUTTON","inLayout":true,"bounds":[366,290,67,21],"styles":{"display":"inline-block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":5}
{"id":"dlg-closed","tag":"DIALOG","inLayout":false}
{"id":"inert-host","tag":"DIV","inLayout":true,"bounds":[0,0,800,21],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":1}
{"id":"inert-btn","tag":"BUTTON","inLayout":true,"bounds":[0,0,83,21],"styles":{"display":"inline-block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":1}
{"id":"cv","tag":"DIV","inLayout":true,"bounds":[0,3021,800,500],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"auto"},"paintOrder":2}
{"id":"cv-p","tag":"P","inLayout":false}
{"id":"cv-hidden","tag":"DIV","inLayout":true,"bounds":[0,3521,800,100],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"hidden"},"paintOrder":3}
{"id":"cv-h-p","tag":"P","inLayout":false}
{"id":"det-open","tag":"DETAILS","inLayout":true,"bounds":[0,3621,800,52],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":1}
{"id":"det-p","tag":"P","inLayout":true,"bounds":[0,3655,800,18],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":1}
pseudo-element nodes: ["::marker"]
inert attribute present on node DIV
DOM.getTopLayerElements -> ["::backdrop#undefined","DIALOG#dlg-modal"]
getNodeForLocation popover centre -> ::backdrop []
getNodeForLocation top-left corner of viewport -> ::backdrop []
page view: {"popOpenMatches":false,"modalOpen":true,"popOpenDisplay":"none","cvChildVisible":false}

== A2: closed popover (p1), closed but display:block (p2), open (p3)
{"id":"p1","tag":"DIV","inLayout":false}
{"id":"p2","tag":"DIV","inLayout":true,"bounds":[305,284,191,32],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":2}
{"id":"p3","tag":"DIV","inLayout":true,"bounds":[385,284,31,32],"styles":{"display":"block","visibility":"visible","opacity":"1","content-visibility":"visible"},"paintOrder":4}
pseudo-element nodes: []

== D: documents in the main-target snapshot
[{"url":"http://127.0.0.1:9301/","nodes":9,"frame":"DE4681DBE342DF060C719E95F6DAABCF"},{"url":"about:srcdoc","nodes":6,"frame":"1EB7FC6D9A4A046EC63D6BD250E93245"}]
frames Playwright sees: ["http://127.0.0.1:9301/","about:srcdoc","http://localhost:9302/"]
session on the cross-origin frame -> [{"url":"http://localhost:9302/","nodes":7}]
```

### Script 2: scroll offsets, modal and popover, large page, resize events, `mask` (`exp2.mjs`)

```js
import { chromium } from '@playwright/test';
import http from 'node:http';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
console.log('browser', browser.version(), '| playwright 1.65.2');
const STY = ['display', 'visibility', 'opacity'];
const pages = {};
const server = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(pages[q.url.split('?')[0]] ?? ''); });
await new Promise((r) => server.listen(9310, '127.0.0.1', r));
const open = async (name, html, init) => {
  pages['/' + name] = html;
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:9310/' + name);
  return page;
};
const rows = (s, ids) => {
  const d = s.documents[0], n = d.nodes, S = s.strings; const L = new Map(); d.layout.nodeIndex.forEach((ni, k) => L.set(ni, k));
  const out = [];
  for (let i = 0; i < n.nodeName.length; i++) {
    if (n.nodeType[i] !== 1) continue; const at = n.attributes[i]; let id = '';
    for (let k = 0; k < at.length; k += 2) if (S[at[k]] === 'id') id = S[at[k + 1]];
    if (!ids.includes(id)) continue; const k = L.get(i);
    out.push({ id, inLayout: k !== undefined, bounds: k !== undefined ? d.layout.bounds[k].map(Math.round) : null, display: k !== undefined ? S[d.layout.styles[k][0]] : null, paintOrder: k !== undefined ? d.layout.paintOrders?.[k] : null });
  }
  return { rows: out, scroll: [d.scrollOffsetX, d.scrollOffsetY] };
};

// A3: open popover and a fixed box on a SCROLLED page: DOMSnapshot bounds vs getBoundingClientRect
{
  const page = await open('a3', `<!doctype html><body style="margin:0"><div style="height:3000px">tall</div>
   <div id="fixed" style="position:fixed;left:30px;top:40px;width:100px;height:20px">fixed</div>
   <div popover id="pop" style="inset:auto;left:200px;top:100px;width:120px;height:30px">popover</div>
   <script>document.getElementById('pop').showPopover()</script></body>`);
  await page.evaluate(() => window.scrollTo(0, 700));
  const cdp = await page.context().newCDPSession(page);
  const s = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: STY, includePaintOrder: true, includeDOMRects: true });
  const r = rows(s, ['fixed', 'pop']);
  console.log('\n== A3 scrolled page (scrollY 700)');
  console.log('DOMSnapshot:', JSON.stringify(r));
  console.log('page getBoundingClientRect:', JSON.stringify(await page.evaluate(() => ['fixed', 'pop'].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return { id, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; }))));
  await page.context().close();
}

// A4: modal dialog closes an open auto popover?
{
  const page = await open('a4', `<!doctype html><div popover id="pop">popover</div><dialog id="dlg">dlg</dialog>
   <script>const p=document.getElementById('pop'); p.showPopover(); window.before=p.matches(':popover-open'); document.getElementById('dlg').showModal(); window.after=p.matches(':popover-open');</script>`);
  console.log('\n== A4 popover open before/after showModal():', JSON.stringify(await page.evaluate(() => [window.before, window.after])));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('DOM.getDocument', { depth: 0 });
  const tl = await cdp.send('DOM.getTopLayerElements');
  const nm = []; for (const nodeId of tl.nodeIds) { const d = await cdp.send('DOM.describeNode', { nodeId }); nm.push(d.node.nodeName + (d.node.pseudoType ? '(' + d.node.pseudoType + ')' : '')); }
  console.log('top layer (modal dialog open):', JSON.stringify(nm));
  const s = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: STY, includePaintOrder: true });
  const names = s.documents[0].nodes.nodeName.map((i) => s.strings[i]).filter((x) => x.startsWith('::'));
  console.log('pseudo-element nodes in DOMSnapshot:', JSON.stringify(names));
  const hit = await cdp.send('DOM.getNodeForLocation', { x: 400, y: 300, includeUserAgentShadowDOM: false, ignorePointerEventsNone: true });
  const hd = await cdp.send('DOM.describeNode', { backendNodeId: hit.backendNodeId });
  console.log('getNodeForLocation(400,300) ->', hd.node.nodeName, 'pseudoType=' + hd.node.pseudoType);
  const bd = s.documents[0].nodes.backendNodeId.includes(hit.backendNodeId);
  console.log('that backendNodeId is in the DOMSnapshot:', bd);
  await page.context().close();
}

// B: large page, with the longtask observer really installed; control = a 150 ms busy loop in the page
{
  const N = 35000;
  const html = `<!doctype html><table>${Array.from({ length: N }, (_, i) => `<tr><td>R${i}</td><td><button>E${i}</button></td></tr>`).join('')}</table>`;
  const page = await open('b', html, () => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); });
  console.log('\n== B large page; observer installed:', await page.evaluate(() => Array.isArray(window.__lt)));
  await page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 150); });
  await page.waitForTimeout(300);
  console.log('control: longtask entries after a 150 ms busy loop in the page:', JSON.stringify(await page.evaluate(() => window.__lt.splice(0))));
  const cdp = await page.context().newCDPSession(page);
  const els = await page.evaluate(() => document.getElementsByTagName('*').length);
  const runs = [];
  for (let r = 0; r < 3; r++) {
    await page.evaluate((r) => { document.body.style.paddingLeft = r + 1 + 'px'; }, r); // dirty layout
    const t = performance.now();
    const raw = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: STY, includePaintOrder: true, includeDOMRects: true });
    runs.push({ ms: Math.round(performance.now() - t), nodes: raw.documents[0].nodes.nodeName.length, jsonMB: +(Buffer.byteLength(JSON.stringify(raw)) / 1e6).toFixed(1) });
  }
  await page.waitForTimeout(500);
  console.log(JSON.stringify({ elementsInPage: els, runs, longTasksSeenByPageAfterSnapshots: await page.evaluate(() => window.__lt) }));
  // clean (not dirty) repeat
  const t = performance.now(); await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: STY, includePaintOrder: true, includeDOMRects: true });
  console.log('repeat on clean layout ms:', Math.round(performance.now() - t));
  await page.context().close();
}

// C: resize / ResizeObserver seen by the page
{
  const page = await open('c', '<!doctype html><div style="height:3000px">tall</div>', () => { window.__ev = { resize: 0, ro: 0 }; addEventListener('resize', () => window.__ev.resize++); document.addEventListener('DOMContentLoaded', () => new ResizeObserver(() => window.__ev.ro++).observe(document.documentElement)); });
  const cdp = await page.context().newCDPSession(page); await page.waitForTimeout(300);
  const snapEv = async () => { await page.waitForTimeout(300); return page.evaluate(() => ({ ...window.__ev })); };
  const e0 = await snapEv();
  await cdp.send('Page.captureScreenshot', { format: 'png' }); const e1 = await snapEv();
  await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 800, height: 3000, scale: 1 } }); const e2 = await snapEv();
  await page.screenshot({ fullPage: true }); const e3 = await snapEv();
  console.log('\n== C events seen by page', JSON.stringify({ start: e0, afterViewportShot: e1, afterCDPcaptureBeyondViewport: e2, afterPlaywrightFullPage: e3 }));
  await page.context().close();
}

// E: Playwright mask: what it adds to the DOM during the screenshot
{
  const page = await open('e', '<!doctype html><input id="pw" value="secret"><p>hello</p>', () => { window.__m = []; document.addEventListener('DOMContentLoaded', () => new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => window.__m.push(n.nodeName)))).observe(document, { subtree: true, childList: true })); });
  await page.screenshot({ mask: [page.locator('#pw')] });
  await page.waitForTimeout(200);
  console.log('\n== E nodes the page saw added during page.screenshot({mask}):', JSON.stringify(await page.evaluate(() => window.__m)));
  await page.context().close();
}
await browser.close(); server.close();
```

Output:

```text
browser 156.0.8078.47 | playwright 1.65.2

== A3 scrolled page (scrollY 700)
DOMSnapshot: {"rows":[{"id":"fixed","inLayout":true,"bounds":[30,740,100,20],"display":"block","paintOrder":2},{"id":"pop","inLayout":true,"bounds":[200,800,134,44],"display":"block","paintOrder":4}],"scroll":[0,700]}
page getBoundingClientRect: [{"id":"fixed","x":30,"y":40,"w":100,"h":20},{"id":"pop","x":200,"y":100,"w":134,"h":44}]

== A4 popover open before/after showModal(): [true,false]
top layer (modal dialog open): ["::backdrop(backdrop)","DIALOG"]
pseudo-element nodes in DOMSnapshot: []
getNodeForLocation(400,300) -> DIALOG pseudoType=undefined
that backendNodeId is in the DOMSnapshot: true

== B large page; observer installed: true
control: longtask entries after a 150 ms busy loop in the page: [413]
{"elementsInPage":140005,"runs":[{"ms":2480,"nodes":210007,"jsonMB":25.2},{"ms":2367,"nodes":210007,"jsonMB":25.2},{"ms":2326,"nodes":210007,"jsonMB":25.2}],"longTasksSeenByPageAfterSnapshots":[]}
repeat on clean layout ms: 2351

== C events seen by page {"start":{"resize":0,"ro":1},"afterViewportShot":{"resize":0,"ro":1},"afterCDPcaptureBeyondViewport":{"resize":2,"ro":3},"afterPlaywrightFullPage":{"resize":3,"ro":3}}

== E nodes the page saw added during page.screenshot({mask}): ["X-PW-GLASS"]
```

### Track 6 re-checks (ours, Chrome 156.0.8078.47, Playwright 1.65.2, Node v24.22.1, headless)

Exact output from the Track 6 re-checks, abbreviated to the numbers used above:

Event runs (five in a row, after a first exploratory pair that also saw `captureBeyondViewport` as 2/2/2 once and 1/1/0 once):

```text
== A five runs
viewport CDP and Playwright: always {resize:0, vv:0, ro:0}
captureBeyondViewport: {2,2,2}, {1,1,0}, {1,1,0}, {1,1,0}, {1,1,0}
fullPage: always {resize:1, vv:1, ro:0}
```

CSS animation, `javaScriptEnabled: false`, 48x48 clip, 280 ms apart, `animations: 'allow'` (Playwright's default element shot timed out because the box would not go stable):

```text
== B CSS animation, javaScriptEnabled false, 280ms apart {"pctChanged":12.5,"pixels":2304,"changed":288,"size":[48,48]}
B freeze sheet animation:none, 280ms apart {"pctChanged":0,"pixels":2304,"changed":0,"size":[48,48]}
```

Serialization and hooks (`outerHTML` and `input.value` getters in the main world stayed at 0):

```text
content(): no typed/password/user-checked/selected/open/closed/serial/canvas/adopted/iframe-body; default checked yes
content({ includeShadow: true }): open yes, one shadowrootmode="open"; closed and serial still no
getHTML({ serializableShadowRoots: true }): serial yes only
getHTML with open roots passed: open and serial yes; closed non-serializable still no
DOMSnapshot: q inputValue "typed by the test"; pw "secret-password"; cb and cbDefault inputChecked true;
  ta textValue "textarea words"; sel inputValue null; optionSelected OPTION value=two;
  shadows open+closed; OPEN/CLOSED/SERIAL-SHADOW-TEXT yes; frame-body-text in document 2 with fin="frame-default"
CSS.getStyleSheetText (constructed, ownerNode null): "#adopted { background-color: rgb(1, 2, 3) !important; /* keep-comment */ color: rgb(4, 5, 6); }"
  live background rgb(1, 2, 3)
```

Top layer and MHTML:

```text
DOM.getTopLayerElements -> ["::backdrop(backdrop)","DIALOG"]
getNodeForLocation(5,5) -> ::backdrop
popover open after showModal(): false
MHTML: shadowmode=true, shadowrootmode=false; open and closed shadow text present;
  snippet uses <template shadowmode="open"> and quoted-printable breaks
```

Not re-run here: Firefox, WebKit, HAR replay, service workers, WebSockets, the 44-46% viewport diff, virtual lists, `<details>`, lazy images, SingleFile, rrweb, headed Chrome.
