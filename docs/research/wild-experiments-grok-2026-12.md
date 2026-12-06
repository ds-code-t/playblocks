# Wild experiments for the composite: what stuck (Grok pair, checked)

Date: 2026-12-05. Status: research only. Nothing here is a design decision, and nothing is built.

This note covers one "throw it at the wall" round. Dan asked a Grok Heavy session (ideas) and a Grok Build session (code) to try odd things against the composite goal: one snapshot of a page or app, with structure, geometry, accessibility and pixels kept apart and joined on purpose. Grok Bot then checked the three reports, re-ran the cheapest findings, and compared them with the repo docs on `main` at `2fde8da`.

Inputs (the three saved reports, kept off-repo): Heavy's idea list (29 ideas), Build's run report, and Heavy's follow-up after reading Build.

How claims are tagged in this note:

- **re-run by us**: Grok Bot ran it again on this box (Chrome 156.0.8078.47, Playwright 1.65.2, Node v24.22.1). Code and output are at the end.
- **Build only**: Build ran it once, in its own sandbox. We did not repeat it. Treat as a lead.
- **idea only**: nobody ran it. Heavy's opinion.
- **source checked**: a cited page was opened and says what is claimed. This says nothing about whether the idea works.
- **UNVERIFIED**: a single-session claim, or one we could not check.

## 1. One-page summary

**What stuck.** Four findings held up when we re-ran them, and several more are plausible but rest on Build alone.

1. **Layers disagree, and the disagreement is data.** The same control can be in layout text, missing from the accessibility tree, missing from normal hit tests, and still painted. We re-ran this: `aria-hidden` and `inert` content is in layout text and in the pixels, but not in the accessibility tree. `visibility:hidden` text is in layout text only. `display:none` text is in neither. Canvas ink is in no text source, but an exact colour count finds it (2,304 pixels for a 48×48 swatch).
2. **A modal dialog collapses the accessibility tree.** Open, `getFullAXTree` returned 7 nodes instead of 24 on our page (Build: 16 instead of 82). The rest of the page is marked ignored with reason `activeModalDialog`. It came back to 24 on close. Re-run by us.
3. **`::backdrop` is only visible to the DevTools hit test.** `DOM.getNodeForLocation` returns `::backdrop` outside the dialog. `elementsFromPoint` returns the dialog and the root. Re-run by us. The command takes whole numbers only: `12.5` fails with `Invalid parameters`, and the protocol file says `integer`.
4. **Virtual time is a cheap freeze.** `Emulation.setVirtualTimePolicy` with `pause` stopped `performance.now()`, `Date.now()` and a 50 ms interval for 400 ms of real time. A budget of 1,000 ms then moved the clocks by 1,000 ms and fired the interval 20 times. New in this note: while paused, `DOMSnapshot.captureSnapshot`, `getFullAXTree`, a CDP screenshot and a Playwright screenshot all still worked (2 to 51 ms). Re-run by us. Build did not test captures during the pause.

**What did not stick (Build only).** Begin-frame control as a freeze hung normal screenshots. `Animation.setPaused` stopped the picture but not `currentTime`. Screencast gave one frame in 400 ms. WebAudio never started. Our re-run adds: on full Chrome 156 the begin-frame command does not exist at all (`wasn't found`). Build's different error came from the headless shell, so that result is shell-specific.

**What changed our reading of the repo docs.** The M7 numbers in the findings ledger ("2 `resize` and 2 ResizeObserver" for a raw full-page capture) were a first-run result. In 3 of 3 fresh runs now, and in 4 of 5 runs earlier, it is 1 `resize` and 0 ResizeObserver. Build saw 1 and 0 as well. See section 4.

**What is worth trying next (all cheap, Chromium only).**

- A capture bundle taken while virtual time is paused: snapshot, screenshot, accessibility tree, hit tests, then release. Check that animation residue drops and that the layers still disagree where they should.
- A hit-test grid: for sample points, store the normal hit, the `ignorePointerEventsNone` hit and the `elementsFromPoint` result. It maps inert areas, pointer-events holes and the backdrop.
- A "painted ink with no text" check: if a box has no layout text but its pixels are not flat, flag it.
- Always snapshot cross-site frames as separate targets (Build only; consistent with M3 in the ledger).

**What cannot be judged yet.** Every platform idea (AT-SPI bulk cache, NVDA or Orca, Windows capture APIs, Java Access Bridge, Wayland capture, macOS private attributes, Firefox accessibility messages) was untested. This box has no desktop, no screen reader and no Windows or Mac. They are listed so nobody mistakes Heavy's 3-to-5 "promise" scores for results.

**Flags on the reports themselves.** One dead citation (an ETW link, 404). One wrong statement (Heavy's follow-up says the protocol types hit-test coordinates as `number`; it says `integer`). Build's "lost counts after a crash" note is not in the saved file we were given. Build ran Playwright 1.64.0 and a different Chrome binary from our pin, so each Build-only number may shift. Details in section 5.

## 2. How the checking was done

- Every URL in the three reports (37) was fetched. 35 returned 200. One was a local fixture address (`127.0.0.2`, Build's own test frame, not a citation). One returned 404: `learn.microsoft.com/.../etw/event-tracing-for-windows`. The same site's `.../etw/about-event-tracing` returns 200 and describes ETW.
- Chrome DevTools Protocol claims were checked against `browser_protocol.json` from the `devtools-protocol` repository (`master`, fetched 2026-12-05) and against the copy installed with Playwright 1.65.2. Both agree.
- Platform claims were checked against the cited vendor pages where the page text could be read.
- Three groups of findings were re-run (section 6).
- Differences between Build's setup and ours matter:

| | Build's run | Our re-run |
| --- | --- | --- |
| Browser | Chrome for Testing headless shell 156.0.8078.4 | Google Chrome 156.0.8078.47, new headless |
| Playwright | 1.64.0 | 1.65.2 (the repo pin) |
| Node | v22.23.3 | v24.22.1 |
| Fixture | Build's own page | A smaller page we wrote (same tokens and ideas, different sizes) |

Because the fixtures differ, node counts and pixel counts will not match Build's. Only the direction and the yes/no results are comparable.

## 3. The ideas, ranked by promise against cost

"Promise" and "cost" here are Grok Bot's reading after the checks, not Heavy's scores. Heavy's own scores (promise / weirdness / cost out of 5) are in the last column for the ideas Heavy listed.

Tags: **T** = re-run by us. **B** = Build only. **I** = idea only. **P** = platform probe, could not run here. **Hack** marks an antipattern or a technique that touches the app under test.

### 3.1 Tier A: cheap, promising, and tested

| # | Idea | Status | Why it is promising | Risk or catch | Heavy |
| --- | --- | --- | --- | --- | --- |
| 1 | Virtual-time pause as a consistent freeze (`Emulation.setVirtualTimePolicy`) | **T**, and captures-while-paused is new | Clocks and timers stop. Snapshot, AX, hit tests and screenshots still run. Costs one command each way. | Marked experimental in the protocol. Chromium only. Page timers jump when time is released, so the page can notice. CSS animations were not tested under it. Network fetches need the `pauseIfNetworkFetchesPending` policy to be considered. | follow-up: promise 5, cost 2 |
| 2 | Hit-test residual: normal hit, `ignorePointerEventsNone` hit, `elementsFromPoint` | **T** | Finds the backdrop, inert areas and pointer-events overlays that the snapshot hides. 1 call per point. | Whole-number coordinates only. A hit test is a point sample, not a map. | follow-up item 2 |
| 3 | Per-token disagreement table (string table, layout text, AX, pixels, hit) | **T** | Cheap. Shows exactly which source misses what. | The string table lists almost every string on the page, including script and `display:none` text. It is a false friend as a search index. | follow-up item 3 |
| 4 | Treat the modal's AX tree as a visibility opinion, not the page | **T** | The 24-to-7 collapse is easy to detect and explain. | Experimental command. Reasons are strings (`activeModalDialog`). | follow-up "Modal" |
| 5 | Closed shadow roots: use snapshot layout text, AX or a `pierce:true` walk, not page JS or Playwright locators | **T** | Locators count 0 for a closed-shadow button. Snapshot, AX and `pierce:true` all see it. `getOuterHTML` of the host does not. | `pierce:true` reads a lot of nodes on big pages. | follow-up item 8 |
| 6 | Exact colour count as a "painted ink, no text" detector | **T** for the 48×48 canvas swatch (2,304 pixels); **B** for OCR and for `aria-hidden` and `inert` counts | Finds canvas ink that no text source has. Needs only a screenshot. | Only works for known flat colours. Anti-aliased text never counts as "exact". Build's OCR read of the canvas crop (`CANVAS-INK`) is Build only. | follow-up item 5; Heavy "occupation field" is the same family |

### 3.2 Tier B: Build ran it once, worth a re-run before relying on it

| # | Idea | Status | What Build saw | Catch |
| --- | --- | --- | --- | --- |
| 7 | Three geometries for a rotated box: pre-transform size, quad, axis-aligned box | **B** | 90×22 box rotated 25°: box-model size 90×22; quad from the box model matched the highlight overlay; snapshot bounds matched the axis-aligned box (rounded, 62 vs 62.013). | Single fixture. Plausible and in line with how CSS transforms work. |
| 8 | Snapshot bounds are document coordinates (viewport y = snapshot y − scrollY) | **B** | 2224 − 1944 = 280, matched the live rect. | Same as the ledger's G7. Agrees with it. |
| 9 | `content-visibility:auto`: the element has a box but its text is absent until scrolled; ordinary off-screen text is present | **B**; **T** for "absent before scroll" only | After scroll, text appears in layout text and AX. | Our re-run did not scroll. Refines ledger G6. |
| 10 | LayerTree compositing reasons joined to `backendNodeId` | **B** | 13 layers. Reasons are coarse (`Overlap`, `Canvas`, `IFrame`, `WillChangeTransform`). The dialog's layer was viewport-sized (1024×640) while the dialog's box was 256×136. | Heavy predicted a better match to the visual overlay. The first result says the layer box is bigger than the dialog, so Heavy's own "stuck" test was not met for the dialog. Experimental domain. |
| 11 | Cross-site iframe as a separate target, with its own snapshot | **B** | `Target.getTargets` lists it; the parent snapshot has no frame text. | Matches ledger M3. |
| 12 | `backendNodeId` as a re-identification key across modal open and close | **T** within one page (id 14 before, during, after) | Build saw 17 → 17 → 17. | Not tested across reload or navigation. Do not read it as stable across loads. |
| 13 | Forced-colors against deuteranopia as two different pixel filters | **B** | Forced colors left the canvas swatch at 2,304 and recoloured CSS. Deuteranopia took the canvas swatch to 0. | A diff of a short CSS animation lit up exactly the 36×36 box (1,296 pixels). Single run. |
| 14 | MHTML (`Page.captureSnapshot`) as a copy source | **B** | 7,303 bytes in 7 ms. Kept closed-shadow text; dropped canvas ink, the other-site frame, `display:none` text and the adopted-sheet colour. | Fits M5 in the ledger (static copy needs extra steps). Note our earlier probe also found MHTML written with `shadowmode` (not `shadowrootmode`) markup. |
| 15 | Isolated world: JS globals do not leak, DOM writes do | **B** | A global set in the isolated world was `null` in the page. A `dataset` write was visible. | Fits what `isolated` means in the access-level plan. |
| 16 | `CSS.forcePseudoState` forces `:hover` style without firing `mouseover` | **B** | Style changed; the page's listener did not run. | Page can still read `:hover` and the colour. |
| 17 | Resize side effect of full-page capture | **T** | 1 `resize`, 0 ResizeObserver, size restored. | See section 4 (M7). |

### 3.3 Tier C: failed or weak in Build's run

| # | Idea | Status | Result |
| --- | --- | --- | --- |
| 18 | Begin-frame control as the freeze (`HeadlessExperimental.beginFrame`) | **B**; **T** for the no-flag error | With the flags, Playwright's screenshot timed out at 30 s and `beginFrame` returned no image. Without them, Build's shell returned "Command is only supported if BeginFrameControl is enabled." On full Chrome 156 the command does not exist (`wasn't found`). The domain is marked experimental. |
| 19 | `Animation.setPaused` as a clock stop | **B** | Two screenshots were byte-identical. `currentTime` still moved 449.97 → 466.74 over 180 ms. |
| 20 | `Page.startScreencast` as a dense frame source | **B** | One JPEG in 400 ms at quality 40. |
| 21 | WebAudio as a checksum | **B** | Context stayed `suspended`; `contextCreated` never fired. No audio data. |
| 22 | Using Playwright locators or AX as a complete stand-in for closed shadow, canvas and modal-covered content | **T** | Does not hold (items 4 and 5). |

### 3.4 Tier D: Heavy's ideas that need a real desktop, or that nobody ran

None of these was run. Each row says what the source check found.

| Idea | Status | Source check | Hacky? Risk | Heavy |
| --- | --- | --- | --- | --- |
| AT-SPI `Cache.GetItems` bulk fetch (Linux) | **P** | Ubuntu's page says an assistive technology "should do a bulk query of all the objects in a new window with the `GetItems` method". The same page's hidden notes ask whether GTK4 ever calls it. Whether it is faster or complete is untested. | Normal API. Risk: some apps return partial trees. | 4 / 2 / 2 |
| Screen-reader view (NVDA, Orca) as a recorded layer | **P** | Only the NVDA repo root was cited. "NVDA Python console" use and licence not checked. UNVERIFIED. | Needs the screen reader running. Windows only for NVDA. Output is noisy. | 5 / 4 / 3 |
| Accessibility event stream joined to snapshots | **P** | No source cited. | High volume; events can drop under load. | 4 / 3 / 3 |
| Firefox Marionette accessibility properties | **P** | Mozilla Phabricator D227890 (Bug 1929144, part 1, status Closed) says new messages return parent and children so a client can walk the tree. Which Firefox release ships it is not stated. UNVERIFIED. | Prefixed messages, not WebDriver. | 3 / 3 / 3 |
| macOS AX private attributes | **P** | The Chromium header `ax_private_attributes_mac.h` exists (source host returned the file). Content not read. | Private attributes can vanish. | 3 / 3 / 3 |
| Windows DWM thumbnails | **P** | Microsoft page confirms thumbnail relationships exist. "Not a static bitmap" is Heavy's reading. | Windows only. | 3 / 4 / 3 |
| Windows Graphics Capture | **P** | Page confirms `IGraphicsCaptureItemInterop` and the minimum "Windows 10 Version 1903 (Build 18362)". The "yellow border" and consent UI claims are not on this page. UNVERIFIED here. | Capture banner and consent on some paths. | 3 / 3 / 3 |
| `SetWindowDisplayAffinity` (`WDA_EXCLUDEFROMCAPTURE`) | **P**, **Hack** (affects capture of the own window) | Page confirms the flag from Windows 10 Version 2004 and that older versions act as `WDA_MONITOR`. | Own windows only. | 2 / 3 / 2 |
| Java Access Bridge for Swing or JavaFX | **P** | Page confirms it exposes the Java Accessibility API as a Windows DLL. "Must be enabled in the JRE" not seen in the part read. | Extra process and DLL. | 3 / 4 / 3 |
| Wayland `ext-image-copy-capture` | **P** | The cited wlr page says `wlr-screencopy` is deprecated and "The ext-image-copy-capture-v1 protocol should be used instead." The cited page is the old protocol, not the new one. | Compositor support varies. | 3 / 4 / 4 |
| Video or screenshot differencing as a change map | **B** version only (a CSS animation diff lit the 36×36 box, 1,296 pixels, and a settled frame matched the base with 0 changed pixels) | none needed | Cursor, animation and anti-aliasing noise. | 4 / 2 / 2 |
| Screenshot-diff as a sync primitive ("wait until frames stop changing") | **I**; Build's settled-equals-base result is related | none needed | **Hack**-ish. Loops forever on a constant animation. | 3 / 2 / 2 |
| Network traffic (HAR or CDP Network) as extra evidence | **I** | The repo already replays from HARs (M4). | Timing and cache can make the log differ from what was painted. | 3 / 2 / 2 |
| Occupation / uncertainty grid | **I**; Build's token table is a hand-made small version | none | Needs a rule for residuals. | 4 / 5 / 3 |
| Differential snapshot | **I** | none | Needs stable node identity (see item 12). | 4 / 3 / 3 |
| Set-of-marks overlay | **I** | none | Marks can cover content. | 3 / 3 / 2 |
| Audio description checksum | **I** | none | Needs a screen reader or TTS. Phrasing varies. | 3 / 4 / 3 |
| Trace or ETW as a map | **I** | The ETW link died (404). `about-event-tracing` is the page that exists. It does not cover Chrome tracing. | High volume. | 3 / 4 / 3 |
| RPA recorder as an explorer | **I** | none | RPA tools may add their own accessibility clients. | 3 / 3 / 3 |
| Clipboard as a side channel | **I** | none | **Hack**: reads user data, even on own apps. | 2 / 3 / 1 |
| Multi-scale screenshot stack | **I** | none | Storage. | 2 / 3 / 2 |
| IDE debug adapter as a source | **I** | none | Own apps under a debugger only. Changes timing. | 2 / 4 / 4 |

### 3.5 Tier E: deliberate antipatterns and hacks

All of these are for the user's own apps and test environments only. None was run. Each one changes or reads the app from inside it, so it would sit at the top access level (`any`). They are listed so the option is on record, not as a recommendation.

| Idea | Why it is a hack | Risk | Heavy |
| --- | --- | --- | --- |
| Hooking `Present` or `SwapBuffers` to dump the back buffer | Injects code into the process. | Can crash or destabilise the app. Architecture-specific. | 4 / 5 / 5 |
| Game-bot style hook for own apps | Same technique as above. | Same. | 3 / 5 / 5 |
| Force-loading an accessibility provider into a custom control app | Changes the app or injects. | Behaviour changes. | 4 / 3 / 4 |
| Stalling the main thread on a copy for a frame | Debugger pause or busy wait. | Misses async updates. Build's virtual-time result is a gentler way to the same goal. | 3 / 4 / 3 |
| `rr` record and replay, then dump the AT-SPI tree at a chosen moment | Heavy tooling. | `rr` is Linux only and needs CPU support. Not installed on this box. | 3 / 5 / 4 |
| Reading font or glyph caches from process memory | Reads the app's memory. | Extremely fragile. | 2 / 5 / 5 |

## 4. What confirms or contradicts the repo docs

Compared against `main` at `2fde8da`: `docs/research/composite-findings-ledger.md`, `non-intrusive-capture.md`, `composite-deep-research.md`, and the skipped-list note in `docs/plan.md`.

| Repo claim | This round | Verdict |
| --- | --- | --- |
| G4: with a modal open, a hit test returns `::backdrop`, which DOMSnapshot does not contain; `getTopLayerElements` lists it. | Re-run by us: `getNodeForLocation` returns `::backdrop` at (12,12) and (512,12); `elementsFromPoint` returns `DIALOG` then `HTML`; `getTopLayerElements` returned 2 entries. Build adds that the older `DOMSnapshot.getSnapshot` with user-agent shadow also shows no backdrop (Build only). | **Confirms.** New: the AX tree collapses at the same time. |
| G6: children of `content-visibility:auto` have no layout box in DOMSnapshot. | Build: the element itself has a box (from `contain-intrinsic-size`), but its text is absent from layout text and AX until scrolled. Ordinary off-screen text is present. | **Refines, does not contradict.** Our re-run saw the text absent before scroll; the "after scroll" half is Build only. |
| M7: raw full-page capture fires 2 `resize` and 2 ResizeObserver. | Re-run by us: 1 `resize`, 0 ResizeObserver in 3 of 3 runs (`exp4b`); earlier probe `exp3b`: 4 of 5 runs 1 and 0, the first run 2 and 2. Build also saw 1 and 0. Viewport size came back to the original each time. | **Contradicts the numbers as typical.** The event still fires (the finding stands), but "2 and 2" looks like a first-run effect. The ledger numbers were from a fresh browser. UNVERIFIED which run order causes the 2s. |
| `composite-deep-research.md`: the AX tree is the wrong bulk source. | Modal collapse (24 → 7 here; 82 → 16 for Build) is another reason. | **Confirms, adds a reason.** |
| `composite-deep-research.md`: DOMSnapshot returns closed shadow roots and `isClickable`. | Closed-shadow text was in layout text and AX. Page JS and Playwright locators found none. | **Confirms.** |
| M8: neither path reads canvas text; screenshot plus OCR gives approximate words. | Canvas ink is in no text source (re-run). Exact colour counting finds ink without OCR (re-run for 2,304 pixels). Build's OCR returned `CANVAS-INK` (Build only). | **Confirms; new cheap detector.** |
| M3: a cross-origin frame needs its own session. | Build: cross-site iframe is a separate target with no text in the parent snapshot. | **Confirms** (Build only). |
| M5 and M6: static and unfolded copies. | Build's MHTML result: closed shadow kept; canvas ink, other-site frame, `display:none` text and adopted-sheet colour dropped. | **Consistent** (Build only). |
| `docs/plan.md` skipped list: LayerTree and tracing on the default path. | Build found coarse reasons and a viewport-sized dialog layer. | **Not contradicted.** Nothing here argues for reversing the skip. |
| Protocol notes in the repo: DOMSnapshot is experimental (G9). | `setVirtualTimePolicy`, `getTopLayerElements`, `getFullAXTree`, LayerTree, Overlay, `startScreencast` and `CSS.getLayersForNode` are all marked experimental in the protocol file. | **Confirms, wider list.** |

New items the repo docs do not mention yet (all as leads for the ledger): the AX collapse under a modal; hit tests taking whole numbers only; the false-friend string table; virtual time as a freeze that still allows captures; the one-frame-in-400 ms screencast.

## 5. Flags: invented, inconsistent, or unverifiable output

- **Dead citation.** Heavy's ETW link returns 404. Heavy cited it for the "Chrome tracing or ETW" idea, and it would not support the Chrome half either way.
- **Wrong statement.** Heavy's follow-up says "Protocol says `number` but this Chrome 156 build rejects fractional coordinates". In the protocol file, `DOM.getNodeForLocation` `x` and `y` are `integer`. Chrome behaved as documented. Build's own report did not say this; Heavy added it.
- **Spelling.** Build says Playwright's bundled protocol spells the isolated-world flag `grantUniveralAccess` and that it did not check the live page. We checked: the current `master` protocol file and the Playwright 1.65.2 types both use that spelling. It is upstream's spelling, so Build's note is resolved.
- **Missing note.** The brief said command counts were lost after a browser crash. The saved Build report we were given has no crash note and no per-command counts. We could not check that. Some of Build's figures (hit tests "a few", LayerTree "13 layers") are single readings.
- **Different environment.** Build used Playwright 1.64.0 and the headless shell. We used the pinned 1.65.2 and full Chrome. The begin-frame error text and the resize result differ in some details because of that.
- **Heavy wrote before Build ran.** Heavy's first list has no results. Its "stuck if" tests were not run, and one (LayerTree layer bounds match the overlay better than the DOM box) was not met for the dialog case.
- **Heavy's ratings are opinions.** The promise, weirdness and cost scores are not evidence.
- **Single-session claims we could not repeat:** the OCR result, the `aria-hidden` and `inert` pixel counts (983 and 871 on Build's page), MHTML sizes and timings, the 13-layer reading, the rotated-box numbers, forced-colors and deuteranopia diffs, the isolated-world and `forcePseudoState` results, `navigator.webdriver` being `true`, the Liberation Sans font reading, the screencast timing, and the 30-second begin-frame timeout. All stay **Build only** and **UNVERIFIED**.
- **Our own check also has limits.** The first resize check inside `exp4.mjs` used `setContent` and read 0 everywhere. That was an error in our setup, so we ran `exp4b.mjs` with `goto`. Only `exp4b` is used above. Pixel counts for `aria-hidden` and `inert` on our fixture (1,709 and 1,618) are for our boxes and text, not Build's.

## 6. The experiments

Environment: Google Chrome 156.0.8078.47 (new headless, `/usr/bin/google-chrome`), Playwright 1.65.2, Node v24.22.1, Python 3 with Pillow for pixel counts. Fixture served from `127.0.0.1`.

What each run covers:

- **A.** Token matrix, exact pixel counts, closed shadow with locators, `pierce:true` and `getOuterHTML`.
- **B.** Modal dialog: AX counts, `elementsFromPoint` against `getNodeForLocation`, whole and fractional coordinates, `getTopLayerElements`, `backendNodeId` over open and close, `pointer-events:none` and `inert`.
- **C.** Virtual time pause, then advance, and captures while paused.
- **D.** The begin-frame call without flags (the resize part of `exp4.mjs` is not used; see section 5).

Reading the A table: the string-table column is true for every token because every token is a string on the page. That is the point: it cannot tell a visible token from a hidden one. Only the layout text, AX and pixel columns separate them.

### 6.1 `exp4.mjs` (exact code)

```js
// PLA-13 re-run of three Build findings on Chrome 156 + Playwright 1.65.2.
import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
console.log('browser', browser.version(), '| playwright 1.65.2 | node', process.version);

const HTML = `<!doctype html><meta charset=utf-8><style>
body{margin:0;font:14px Liberation Sans,sans-serif}
#sticky{position:sticky;top:0;height:24px;background:#ddd}
.box{width:48px;height:48px;margin:4px}
#aria{background:#00aa77} #inertbtn{background:#aa7700;width:48px;height:48px}
.gv{visibility:hidden} .gd{display:none}
#cv{content-visibility:auto;contain-intrinsic-size:auto 80px;height:80px}
#spacer1{height:2100px}
#penone{position:absolute;left:300px;top:60px;width:120px;height:40px;pointer-events:none;background:rgba(0,0,0,.1)}
dialog{width:256px;height:136px}
</style>
<div id=sticky>sticky</div>
<button id=save aria-label="Save document">S</button>
<button id=under style="position:absolute;left:300px;top:60px;width:120px;height:40px">UNDER-PE</button><div id=penone></div>
<canvas id=cv2 class=box width=48 height=48></canvas>
<div id=aria class=box aria-hidden="true">ARIA-HIDDEN-INK</div>
<div inert><button id=inertbtn>INERT-INK</button></div>
<div class=gv>GHOST-VIS</div><div class=gd>GHOST-DISPLAY</div>
<div id=host></div>
<dialog id=dlg><button id=dlgbtn>Close</button></dialog>
<div id=spacer1></div>
<div id=cv>CV-TOKEN is offscreen until scrolled</div>
<div style="height:700px"></div><div id=below>BELOW-FOLD-TOKEN</div>
<script>
const ctx=document.getElementById('cv2').getContext('2d'); ctx.fillStyle='#ff00aa'; ctx.fillRect(0,0,48,48);
var scriptOnly='CANVAS-INK';
const sr=document.getElementById('host').attachShadow({mode:'closed'});
sr.innerHTML='<button id=shadowbtn>ShadowGo</button>';
window.__ticks=0; setInterval(()=>window.__ticks++,50);
</script>`;
const server = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(HTML); });
await new Promise((r) => server.listen(9313, '127.0.0.1', r));
const URL_ = 'http://127.0.0.1:9313/';

const ctxp = await browser.newContext({ viewport: { width: 1024, height: 640 } });
const page = await ctxp.newPage();
await page.goto(URL_);
const cdp = await ctxp.newCDPSession(page);
await page.waitForTimeout(200);

// ---------- A. token matrix ----------
console.log('\n== A. token matrix (dialog closed) ==');
const snap = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includePaintOrder: true });
const S = snap.strings;
const layoutText = snap.documents[0].layout.text.map((i) => (i >= 0 ? S[i] : '')).join('\n');
const ax = (await cdp.send('Accessibility.getFullAXTree')).nodes;
const axText = JSON.stringify(ax.map((n) => [n.name?.value, n.value?.value]));
const strTable = S.join('\n');
const toks = ['CANVAS-INK', 'ARIA-HIDDEN-INK', 'INERT-INK', 'GHOST-VIS', 'GHOST-DISPLAY', 'BELOW-FOLD-TOKEN', 'CV-TOKEN', 'ShadowGo', 'UNDER-PE'];
const rows = toks.map((t) => ({ token: t, stringTable: strTable.includes(t), layoutText: layoutText.includes(t), ax: axText.includes(t) }));
console.table(rows);
// pixel counts
await page.screenshot({ path: '/tmp/exp4-base.png' });
const py = `
from PIL import Image
im=Image.open('/tmp/exp4-base.png').convert('RGB'); px=im.load(); W,H=im.size
want={'ff00aa canvas':(255,0,170),'00aa77 aria-hidden':(0,170,119),'aa7700 inert':(170,119,0)}
c={k:0 for k in want}
for y in range(H):
  for x in range(W):
    p=px[x,y]
    for k,v in want.items():
      if p==v: c[k]+=1
print(c)`;
console.log('exact pixel counts', execFileSync('python3', ['-c', py]).toString().trim());
// Playwright locators vs closed shadow
console.log('playwright #shadowbtn count', await page.locator('#shadowbtn').count(),
  '| text=ShadowGo count', await page.getByText('ShadowGo').count(),
  '| page JS sees host.shadowRoot:', await page.evaluate(() => document.getElementById('host').shadowRoot));
const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
const walk = (n, f) => { f(n); [...(n.children || []), ...(n.shadowRoots || []), ...(n.contentDocument ? [n.contentDocument] : [])].forEach((c) => walk(c, f)); };
let pierceHas = false; walk(doc.root, (n) => { if (n.nodeValue?.includes('ShadowGo')) pierceHas = true; });
console.log('DOM.getDocument pierce:true has ShadowGo text node:', pierceHas);
const hostNode = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#host' });
const oh = await cdp.send('DOM.getOuterHTML', { nodeId: hostNode.nodeId });
console.log('getOuterHTML of host:', JSON.stringify(oh.outerHTML));

// ---------- B. modal dialog ----------
console.log('\n== B. modal dialog ==');
const axCount = async () => {
  const n = (await cdp.send('Accessibility.getFullAXTree')).nodes;
  return { nodes: n.length, ignored: n.filter((x) => x.ignored).length,
    activeModalDialog: n.filter((x) => x.ignoredReasons?.some((r) => r.name === 'activeModalDialog')).length };
};
const backendId = async (sel) => { const d = await cdp.send('DOM.getDocument', {}); const q = await cdp.send('DOM.querySelector', { nodeId: d.root.nodeId, selector: sel }); return (await cdp.send('DOM.describeNode', { nodeId: q.nodeId })).node.backendNodeId; };
const saveBefore = await backendId('#save');
console.log('AX before open', await axCount());
await page.evaluate(() => document.getElementById('dlg').showModal());
await page.waitForTimeout(100);
console.log('AX while open ', await axCount());
const saveDuring = await backendId('#save');
const hit = async (x, y, extra = {}) => {
  try {
    const r = await cdp.send('DOM.getNodeForLocation', { x, y, ...extra });
    const d = await cdp.send('DOM.describeNode', { backendNodeId: r.backendNodeId });
    return `${d.node.nodeName}${d.node.pseudoType ? '(' + d.node.pseudoType + ')' : ''}${d.node.attributes ? '#' + (d.node.attributes[d.node.attributes.indexOf('id') + 1] || '') : ''}`;
  } catch (e) { return 'ERROR ' + e.message.split('\n')[0]; }
};
const dc = await page.evaluate(() => { const r = document.getElementById('dlg').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
console.log('dialog centre', dc);
console.log('elementsFromPoint(12,12)', await page.evaluate(() => document.elementsFromPoint(12, 12).map((e) => e.tagName + (e.id ? '#' + e.id : ''))));
console.log('elementFromPoint(12,12) ', await page.evaluate(() => { const e = document.elementFromPoint(12, 12); return e.tagName; }));
console.log('getNodeForLocation(12,12)         ', await hit(12, 12));
console.log('getNodeForLocation(512,12)        ', await hit(512, 12));
console.log('getNodeForLocation(dialog centre) ', await hit(dc.x, dc.y));
console.log('getNodeForLocation(12.5,12.5)     ', await hit(12.5, 12.5));
const topLayer = await cdp.send('DOM.getTopLayerElements');
console.log('DOM.getTopLayerElements count', topLayer.nodeIds.length);
await page.evaluate(() => document.getElementById('dlg').close());
await page.waitForTimeout(100);
console.log('AX after close', await axCount());
console.log('backendNodeId #save before/during/after-close:', saveBefore, saveDuring, await backendId('#save'));

// pointer-events and inert (dialog closed)
const penonePt = { x: 360, y: 80 };
console.log('pointer-events:none overlay at', penonePt);
console.log('  elementsFromPoint', await page.evaluate(({ x, y }) => document.elementsFromPoint(x, y).map((e) => e.tagName + (e.id ? '#' + e.id : '')), penonePt));
console.log('  getNodeForLocation default             ', await hit(penonePt.x, penonePt.y));
console.log('  getNodeForLocation ignorePointerEventsNone', await hit(penonePt.x, penonePt.y, { ignorePointerEventsNone: true }));
const ip = await page.evaluate(() => { const r = document.getElementById('inertbtn').getBoundingClientRect(); return { x: Math.round(r.x + 10), y: Math.round(r.y + 10) }; });
console.log('inert button at', ip);
console.log('  getNodeForLocation default             ', await hit(ip.x, ip.y));
console.log('  getNodeForLocation ignorePointerEventsNone', await hit(ip.x, ip.y, { ignorePointerEventsNone: true }));

// ---------- C. virtual time ----------
console.log('\n== C. virtual time ==');
const p2 = await ctxp.newPage();
await p2.goto(URL_);
const c2 = await ctxp.newCDPSession(p2);
const clocks = () => p2.evaluate(() => ({ perfNow: +performance.now().toFixed(1), ticks: window.__ticks, dateNowTail: Date.now() % 100000 }));
console.log('before         ', await clocks());
await c2.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
await p2.waitForTimeout(400);
console.log('paused +400ms  ', await clocks());
const expired = new Promise((r) => c2.once('Emulation.virtualTimeBudgetExpired', r));
await c2.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1000 });
await expired;
console.log('after budget   ', await clocks());
// does a capture bundle work while paused?
await c2.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
const tryIt = async (name, fn) => { const t = Date.now(); try { const r = await Promise.race([fn(), new Promise((_, j) => setTimeout(() => j(new Error('TIMEOUT 8s')), 8000))]); console.log(`paused: ${name} ok in ${Date.now() - t} ms`, r ?? ''); } catch (e) { console.log(`paused: ${name} FAILED ${e.message.split('\n')[0]}`); } };
await tryIt('DOMSnapshot.captureSnapshot', async () => (await c2.send('DOMSnapshot.captureSnapshot', { computedStyles: [] })).documents.length + ' doc');
await tryIt('Accessibility.getFullAXTree', async () => (await c2.send('Accessibility.getFullAXTree')).nodes.length + ' nodes');
await tryIt('Page.captureScreenshot (CDP)', async () => (await c2.send('Page.captureScreenshot', { format: 'png' })).data.length + ' b64 chars');
await tryIt('page.screenshot (Playwright)', async () => (await p2.screenshot()).length + ' bytes');
await c2.send('Emulation.setVirtualTimePolicy', { policy: 'advance' });

// ---------- D. begin-frame error, resize counts ----------
console.log('\n== D. beginFrame without flag; resize counts ==');
try { await cdp.send('HeadlessExperimental.beginFrame', {}); console.log('beginFrame ok?!'); } catch (e) { console.log('beginFrame error:', e.message.split('\n')[0]); }
const p3 = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
await p3.addInitScript(() => { window.__r = 0; window.__o = 0; addEventListener('resize', () => window.__r++); document.addEventListener('DOMContentLoaded', () => new ResizeObserver(() => window.__o++).observe(document.documentElement)); });
await p3.setContent('<div style="height:3000px">tall</div>');
const c3 = await p3.context().newCDPSession(p3);
const cnt = async () => { await p3.waitForTimeout(250); return p3.evaluate(() => [window.__r, window.__o, innerWidth + 'x' + innerHeight]); };
const reset = () => p3.evaluate(() => { window.__r = 0; window.__o = 0; });
await cnt(); await reset();
await c3.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); console.log('CDP captureBeyondViewport  [resize, RO, size]', await cnt()); await reset();
await p3.screenshot({ fullPage: true }); console.log('Playwright fullPage        [resize, RO, size]', await cnt()); await reset();
await p3.screenshot(); console.log('viewport screenshot        [resize, RO, size]', await cnt());

await browser.close(); server.close();
```

### 6.2 `exp4.mjs` output (exact)

```text
browser 156.0.8078.47 | playwright 1.65.2 | node v24.22.1

== A. token matrix (dialog closed) ==
┌─────────┬────────────────────┬─────────────┬────────────┬───────┐
│ (index) │ token              │ stringTable │ layoutText │ ax    │
├─────────┼────────────────────┼─────────────┼────────────┼───────┤
│ 0       │ 'CANVAS-INK'       │ true        │ false      │ false │
│ 1       │ 'ARIA-HIDDEN-INK'  │ true        │ true       │ false │
│ 2       │ 'INERT-INK'        │ true        │ true       │ false │
│ 3       │ 'GHOST-VIS'        │ true        │ true       │ false │
│ 4       │ 'GHOST-DISPLAY'    │ true        │ false      │ false │
│ 5       │ 'BELOW-FOLD-TOKEN' │ true        │ true       │ true  │
│ 6       │ 'CV-TOKEN'         │ true        │ false      │ false │
│ 7       │ 'ShadowGo'         │ true        │ true       │ true  │
│ 8       │ 'UNDER-PE'         │ true        │ true       │ true  │
└─────────┴────────────────────┴─────────────┴────────────┴───────┘
exact pixel counts {'ff00aa canvas': 2304, '00aa77 aria-hidden': 1709, 'aa7700 inert': 1618}
playwright #shadowbtn count 0 | text=ShadowGo count 0 | page JS sees host.shadowRoot: null
DOM.getDocument pierce:true has ShadowGo text node: true
getOuterHTML of host: "<div id=\"host\"></div>"

== B. modal dialog ==
AX before open { nodes: 24, ignored: 3, activeModalDialog: 0 }
AX while open  { nodes: 7, ignored: 2, activeModalDialog: 2 }
dialog centre { x: 512, y: 320 }
elementsFromPoint(12,12) [ 'DIALOG#dlg', 'HTML' ]
elementFromPoint(12,12)  DIALOG
getNodeForLocation(12,12)          ::backdrop(backdrop)#
getNodeForLocation(512,12)         ::backdrop(backdrop)#
getNodeForLocation(dialog centre)  DIALOG#dlg
getNodeForLocation(12.5,12.5)      ERROR cdpSession.send: Protocol error (DOM.getNodeForLocation): Invalid parameters
DOM.getTopLayerElements count 2
AX after close { nodes: 24, ignored: 3, activeModalDialog: 0 }
backendNodeId #save before/during/after-close: 14 14 14
pointer-events:none overlay at { x: 360, y: 80 }
  elementsFromPoint [ 'BUTTON#under', 'BODY', 'HTML' ]
  getNodeForLocation default              BUTTON#under
  getNodeForLocation ignorePointerEventsNone DIV#penone
inert button at { x: 10, y: 152 }
  getNodeForLocation default              BODY#
  getNodeForLocation ignorePointerEventsNone BUTTON#inertbtn

== C. virtual time ==
before          { perfNow: 14, ticks: 0, dateNowTail: 79660 }
paused +400ms   { perfNow: 15.3, ticks: 0, dateNowTail: 79661 }
after budget    { perfNow: 1015.3, ticks: 20, dateNowTail: 80661 }
paused: DOMSnapshot.captureSnapshot ok in 2 ms 1 doc
paused: Accessibility.getFullAXTree ok in 4 ms 24 nodes
paused: Page.captureScreenshot (CDP) ok in 38 ms 12552 b64 chars
paused: page.screenshot (Playwright) ok in 51 ms 9413 bytes

== D. beginFrame without flag; resize counts ==
beginFrame error: cdpSession.send: Protocol error (HeadlessExperimental.beginFrame): 'HeadlessExperimental.beginFrame' wasn't found
CDP captureBeyondViewport  [resize, RO, size] [ 0, 0, '800x600' ]
Playwright fullPage        [resize, RO, size] [ 0, 0, '800x600' ]
viewport screenshot        [resize, RO, size] [ 0, 0, '800x600' ]
```

### 6.3 `exp4b.mjs` (exact code)

```js
// PLA-13 resize-event recheck using page.goto (exp4.mjs section D used setContent and read 0 everywhere).
import { chromium } from '@playwright/test';
import http from 'node:http';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
console.log('browser', browser.version(), '| playwright 1.65.2');
const server = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><div style="height:3000px">tall</div>'); });
await new Promise((r) => server.listen(9314, '127.0.0.1', r));
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await ctx.addInitScript(() => { window.__r = 0; window.__o = 0; addEventListener('resize', () => window.__r++); document.addEventListener('DOMContentLoaded', () => new ResizeObserver(() => window.__o++).observe(document.documentElement)); });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:9314/');
  const cdp = await ctx.newCDPSession(page);
  const read = async () => { await page.waitForTimeout(250); return page.evaluate(() => [window.__r, window.__o, innerWidth + 'x' + innerHeight]); };
  const reset = () => page.evaluate(() => { window.__r = 0; window.__o = 0; });
  await read(); await reset();
  const out = {};
  await page.screenshot(); out.viewport = await read(); await reset();
  await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); out.cdpBeyond = await read(); await reset();
  await page.screenshot({ fullPage: true }); out.fullPage = await read();
  console.log(`run ${i} [resize, ResizeObserver, size after]`, JSON.stringify(out));
  await ctx.close();
}
await browser.close(); server.close();
```

### 6.4 `exp4b.mjs` output (exact)

```text
browser 156.0.8078.47 | playwright 1.65.2
run 0 [resize, ResizeObserver, size after] {"viewport":[0,0,"800x600"],"cdpBeyond":[1,0,"800x600"],"fullPage":[1,0,"800x600"]}
run 1 [resize, ResizeObserver, size after] {"viewport":[0,0,"800x600"],"cdpBeyond":[1,0,"800x600"],"fullPage":[1,0,"800x600"]}
run 2 [resize, ResizeObserver, size after] {"viewport":[0,0,"800x600"],"cdpBeyond":[1,0,"800x600"],"fullPage":[1,0,"800x600"]}
```

### 6.5 Protocol check (what was compared)

From `browser_protocol.json` (`devtools-protocol` `master`, 2026-12-05):

- `DOM.getNodeForLocation`: `x` and `y` are `integer`; `ignorePointerEventsNone` is an optional boolean.
- `Emulation.setVirtualTimePolicy`: experimental; policies `advance`, `pause`, `pauseIfNetworkFetchesPending`; optional `budget`.
- `HeadlessExperimental`: domain marked experimental.
- `Accessibility.getFullAXTree`, `DOM.getTopLayerElements`, `CSS.getLayersForNode`, `Page.startScreencast`: experimental. The domains `LayerTree`, `Overlay`, `Animation` and `WebAudio` are experimental.
- `DOMSnapshot.getSnapshot`: deprecated.
- `Page.createIsolatedWorld`: parameter spelled `grantUniveralAccess`.

## 7. Sources

Checked and open (HTTP 200 on 2026-12-05 unless stated):

- Chrome DevTools Protocol pages: [DOMSnapshot](https://chromedevtools.github.io/devtools-protocol/tot/DOMSnapshot/), [DOM](https://chromedevtools.github.io/devtools-protocol/tot/DOM/), [Accessibility](https://chromedevtools.github.io/devtools-protocol/tot/Accessibility/), [Emulation](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/), [HeadlessExperimental](https://chromedevtools.github.io/devtools-protocol/tot/HeadlessExperimental/), [LayerTree](https://chromedevtools.github.io/devtools-protocol/tot/LayerTree/), [CSS](https://chromedevtools.github.io/devtools-protocol/tot/CSS/), [Overlay](https://chromedevtools.github.io/devtools-protocol/tot/Overlay).
- Protocol definition file: [browser_protocol.json](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json).
- MDN: [dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog), [content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility).
- AT-SPI: [Ubuntu `org.a11y.atspi.Cache`](https://ubuntu.com/os/docs/latest/_sources/reference/graphical-interface/at-spi-dbus-xml-interfaces/org.a11y.atspi.Cache.md.txt) (served compressed; read with `--compressed`).
- Firefox: [Phabricator D227890, Bug 1929144 part 1](https://phabricator.services.mozilla.com/D227890).
- Microsoft Learn: [DWM thumbnails](https://learn.microsoft.com/en-us/windows/win32/dwm/thumbnail-ovw), [`SetWindowDisplayAffinity`](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowdisplayaffinity), [`IGraphicsCaptureItemInterop`](https://learn.microsoft.com/en-us/windows/win32/api/windows.graphics.capture.interop/nn-windows-graphics-capture-interop-igraphicscaptureiteminterop), [UI Automation caching](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-cachingforclients), [ETW overview (replacement for the dead link)](https://learn.microsoft.com/en-us/windows/win32/etw/about-event-tracing).
- Oracle: [Java Access Bridge introduction](https://docs.oracle.com/javase/8/docs/technotes/guides/access/jab/introduction.html).
- Wayland: [`wlr-screencopy-unstable-v1`](https://wayland.app/protocols/wlr-screencopy-unstable-v1) (says it is deprecated in favour of `ext-image-copy-capture-v1`).
- Apple: [`AXUIElement.h`](https://developer.apple.com/documentation/applicationservices/axuielement_h).
- Repos: [NVDA](https://github.com/nvaccess/nvda), [rr](https://github.com/rr-debugger/rr).

Failed:

- `https://learn.microsoft.com/en-us/windows/win32/etw/event-tracing-for-windows`: 404. Cited by Heavy.

Read inside this repo (at `2fde8da`): `docs/research/composite-findings-ledger.md`, `non-intrusive-capture.md`, `composite-deep-research.md`, `docs/plan.md`.

Not checked: the content of Chromium's `ax_private_attributes_mac.h` (the file exists), NVDA's Python console and controller client, and anything about Firefox release dates for the Marionette messages. Measured numbers attributed to Build come from Build's single session and are not independently sourced.
