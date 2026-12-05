# Non-intrusive capture, and settings for how far PlayBlocks reaches into a page

Dan, voice, 2026-12-05 11:38 to 11:48. Research only: nothing here is locked or built.

## The question

How much of the composite can be gathered without running anything of ours in the page under test?

The data would be pulled from outside and assembled on our side, in isolation, so the page cannot notice it or break. The default for plain test runs should be as non-intrusive as possible. Configuration can reach further, as human mode can be switched to full mode. Agents and the Workbench may reach as far as they need.

The second question: a research pass over all such settings, so they follow one pattern with reasonable defaults. The same settings would be reachable by people, by agents and by plain Playwright tests.

## What we measured

A probe, `scripts/nonintrusive-probe.ts`, compares two captures of the same page.

- **Today's capture** is a script that runs in the page.
- **A DevTools-only capture** uses `DOMSnapshot.captureSnapshot`, `DOM.getNodeForLocation` for hit tests, and `Page.captureScreenshot`. Its output is rebuilt into canonical markup on our side.

A detector, installed before the page's own code, counts what a page could see:
- calls to the usual layout and DOM APIs;
- mutations;
- focus, scroll and pointer events;
- new globals.

The test page holds everything that makes capture hard:
- a fixed band covering a button;
- typed text, a password, a ticked check box and a chosen option;
- `display: none`, `visibility: hidden` and a closed `<details>`;
- a scroll container;
- open and closed shadow roots;
- a same-origin iframe and text drawn on a canvas;
- an open popover;
- a table of N rows, and content far below the fold.

### Results (Chrome, 1000×700)

| | Today (script in the page) | DevTools only |
| --- | --- | --- |
| Calls the page could see (200 rows) | `getComputedStyle` 2,280; `matches` 1,682; `getBoundingClientRect` 842; `checkVisibility` 841; `elementsFromPoint` 225; `closest` 225 | none |
| New globals on `window` | `Symbol(playblocks.refs)`, `Symbol(playblocks.closed)` | none |
| Mutations, focus or scroll events | none | none |
| Elements compared (200 / 2,000 / 8,000 rows) | 838 / 8,038 / 32,038 | role, name and level identical on every one |
| Time (200 rows) | 74 ms | 48 ms (snapshot 18, markup 6, 25 hit tests 24) |
| Time (2,000 rows) | 280 ms | 245 ms (178, 48, 19) |
| Time (8,000 rows) | 1,314 ms | 1,014 ms (760, 209, 45) |
| Typed text, password, check box | yes | yes. DOMSnapshot returns passwords as raw text, so masking must happen in our process before anything is stored or shown (the probe masks them). |
| Closed shadow roots | yes, through a DevTools hand-over that leaves a global | yes, with nothing left behind |
| Same-origin iframe | yes | yes, in the same snapshot |
| Cross-origin (out-of-process) iframe | yes | yes, with one DevTools session per frame (tested: the main snapshot does not include it; a session on the frame does) |
| Text drawn on a canvas | only with the canvas recorder in the page | the pixels, through a screenshot of the canvas, with nothing seen by the page; the words need OCR |

Three things had to be right for the two to agree:
- text kept even where it is not shown, such as option names;
- pseudo-elements (`::marker`) skipped;
- the scroll position of scroll containers taken from DOMSnapshot's scroll and client rects.

With those, the composite built from outside matched today's capture exactly on this page.

### A correction

During the call it was said that today's capture runs in a separate, isolated world. It does not.

It runs through Playwright's `evaluate`, in the page's own (main) world. That is why the detector saw thousands of calls, and why the two `Symbol` globals are visible to the page. A page that wraps those APIs, as many analytics and anti-bot scripts do, sees PlayBlocks at work.

## What Playwright itself already shows a page

Playwright, like Puppeteer, sends the DevTools command `Runtime.enable` during normal operation. The classic check (an error's `stack` getter run when the console serializes it) was widely used from 2024 but stopped working after V8 changes in May 2025 (Chrome 137); newer variants exist, and Playwright leaves other marks: `__playwright__binding__`, its utility world name, and a `__playwright_mark_target__` event on each action (Grok cross-check, PR #1). Datadome and Castle report it as a known signal, and patched forks such as rebrowser-patches and Patchright exist only to avoid it. Sources below.

So "invisible" is not a goal PlayBlocks can reach by itself on top of stock Playwright. What it can do:
- add nothing of its own that a page can see or trip over;
- never change the page's DOM, focus or scroll unless a step asks for it.

## Everything PlayBlocks does in a page today, and the way out

| Feature | What it does in the page | Without the page |
| --- | --- | --- |
| The capture (`capturePage`) | Thousands of style, layout and hit-test calls; two `window` symbols | DOMSnapshot plus `DOM.getNodeForLocation`, rebuilt on our side (measured above). |
| Closed shadow roots (`exposeClosedRoots`) | Hands the roots to a page global | DOMSnapshot flattens them already. |
| Unnamed controls named by the accessibility tree (C8) | Finds elements through the `window` symbol | Pass the node to `Accessibility.getPartialAXTree` by backend node id instead. |
| Canvas text (`canvastext.ts`) | Patches the canvas drawing methods before the page loads | A screenshot of the canvas plus OCR (C10). Exact text needs the patch, so it should be opt-in. |
| Masked screenshots (`maskshot.ts`) | Blanks masked values in the live DOM for the instant of the picture | Blank the boxes in the picture on our side (the boxes are known). Playwright's own `mask` is no better: it adds an `<x-pw-glass>` element (6 mutations seen). This is the most intrusive part today, since it changes the page. |
| Tense on checks (`tense.ts`: "has appeared", "was visible") | A mutation log, installed before the page loads | `DOM.enable` events (child nodes, attributes, text) or a DOMSnapshot each phrase, compared on our side. |
| The watch stream (`watch.ts`) | Event listeners and a binding (`__pbWatchPush`) | Input from `Input`/`DOM` events cannot all be seen from outside; this is a recording tool, Workbench-side, so in-page is acceptable there. |
| The failure recording (`recording.ts`) | A performance observer, and a `data-pb-failing` mark on the failing element | `PerformanceTimeline` events and Chrome's own trace from outside; Playwright tracing with snapshots is *not* outside (it adds a main-world global). The mark is drawn on the picture, on our side. |
| Frozen pages (`frozen.ts`) | Walks the page and its style sheets | DOMSnapshot plus `Page.captureSnapshot` (MHTML) for assets. |
| Picture queries, screen blocks | Screenshots only | Already from outside. |
| Blur between phrases (`focus` setting) | Calls `blur()` on the active element | A person would click elsewhere: a click on empty space, or nothing. |
| Element checks in steps (`run.ts`: tag, text, scroll) | Small `evaluate` calls on one element | `DOM.describeNode`, `DOM.getBoxModel`, `DOM.scrollIntoViewIfNeeded`; Playwright's own locator calls run in its utility world. |
| Storage, cookies, the clock, network | Explicit test steps | Stay as they are: the test asked for them. |
| The Workbench overlay, chat and pointing | Draws in the page | Workbench only (principle 17); in-page by design. |

## Firefox and WebKit

There is no DOMSnapshot outside Chromium.

WebDriver BiDi offers `browsingContext.locateNodes`, which accepts CSS, XPath, inner-text and accessibility locators. Its scripts can run in a sandbox realm that the page's own JavaScript cannot see. Firefox has shipped the accessibility locator since 2024; WebKit's support was still being implemented in 2025.

So for Firefox and WebKit the realistic floor is today's script, moved into an isolated world where Playwright allows it. Playwright runs its own locator code in such a utility world, but its public `evaluate` runs in the main world. An isolated world hides our calls and globals from the page's JavaScript. It does not hide what the browser itself does: layout is forced either way.

## Copying the page out: offline replay and an unfolded tall render (Dan, voice, 11:50)

Dan asked whether we could go further: pull everything out of the page, then rebuild and render it on our side. That could be as far as a temporary mini server that replays the page's own scripts with the recorded REST calls mocked. It could also be one tall render with every hidden and scrolled part laid out flat. A second probe, `scripts/replay-probe.ts`, tried three ways in Chrome, Firefox and WebKit.

The test app is served locally. It fetches 60 items from `/api/items`, renders them with script, and has:
- a fixed header;
- two tabs;
- a search box;
- a scroll box;
- a date and random stamp;
- text far below the fold.

The test clicks the second tab and types into the box, as a test would. The context records a HAR. That happens at the network level, so nothing runs in the page.

| | Chrome | Firefox | WebKit |
| --- | --- | --- | --- |
| **Replay**: server stopped, page reloaded from the HAR with its scripts | 60 items in 110 ms | 60 items in 214 ms | 60 items in 106 ms |
| Replay keeps the clicked tab and the typed text | no | no | no |
| Replay keeps the date and random stamp | no (new values) | no | no |
| **Static copy**: the live DOM serialized, served with assets from the HAR, scripts off | 60 items, Notes tab still open | same | same |
| Static copy keeps the typed text | no (`page.content()` does not carry input values) | no | no |
| **Unfolded copy**: our own style sheet opens scroll boxes, shows hidden panels (dashed red) and stops the header being fixed | all 60 box rows, the hidden panel, and text below the fold in one picture (3,936 px) | same (4,061 px) | same (4,195 px) |
| Full-page screenshot of the **live** page: events the page saw (a separate check, not `replay-probe.ts`; now repeatable as E8 in `scripts/composite-experiments.mjs`) | `fullPage`: `resize` 1, visual viewport `resize` 1. Raw `captureBeyondViewport`: usually `resize` 1, ResizeObserver 0; sometimes 2 and 2 (counts vary by run, Grok PR #1) | none | none |

What this shows:

- **Replay ("mini server") works but only gives the page as it first loaded.** Everything the test did is lost, and clocks and random values change. To get the state back, the test's inputs would have to be replayed as well; that is rrweb's model. It also stays fragile wherever replay matching is strict. Playwright matches recorded calls by URL and method, and for POST the body too, so a request id or a signed token breaks the match. Sockets need their own mock. It suits diagnosis ("open this failed step's page again later, and poke at it") better than capture on every step.
- **The static copy is the strong option, and it works the same in every browser.** It keeps the state the test reached. It never runs the page's scripts, so it cannot call the backend or change the app. Anything intrusive we want to do (measure, unfold, hit test, OCR) can be done in our copy, in our own context, while the live page is not touched.
  - Gaps found: typed values are not in the serialized markup. They can be written into the copy from DOMSnapshot (Chromium) or Playwright's own value reads, which run in its utility world.
  - Closed shadow roots are missing from `outerHTML`. They need DOMSnapshot or the newer `getHTML({ serializableShadowRoots })`, run in an isolated world.
  - A canvas comes out blank. It can be replaced in the copy by a picture of its pixels.
- **A tall picture of the live page is not free in Chrome.** Chrome's full-page screenshot changes the viewport for a moment, and the page sees a `resize` event, which can re-run layout code or close menus. Firefox and WebKit draw the full page without any event. Under `outside`, Chrome's tall picture should be taken from our copy, not the live page.
- **The unfolded picture gives the "under the hood" level a picture of its own.** It shows hidden tabs, all rows of scroll boxes and content below the fold, each outlined, in one scrollable image.

### Ideas this adds (not locked)

1. **Capture from a copy ("shadow copy").** The composite is built in a copy of the page in a separate context with scripts off, never in the live page. Any browser can do this. On Chromium, DOMSnapshot already gives most of it from outside; the copy adds the unfolded picture and lets us run measuring code freely.
2. **A self-check.** We compare a screenshot of the copy with a screenshot of the live viewport, which needs no page call. If they differ (fonts, media queries, missing assets, canvas), we mark the copy as unreliable for that step and fall back to the next allowed level.
3. **Lazy copies.** A copy is only made when a step needs a level the live page cannot give from outside (such as the under-the-hood picture), and it is reused until the page changes. The change is seen from network events and DOM change events, both from outside.
4. **Replay for later diagnosis.** We keep the HAR and the serialized DOM with a failed run. The Workbench could then open "the page as it was" offline, as a static copy, or as a replay with scripts on, so an agent can probe it without the live app or the backend.
5. **Freezing time in the copy.** With scripts off, timers stop, but CSS animations keep running (Grok, and our rerun). The copy also needs a freeze sheet (`animation: none; transition: none`); then pictures of the copy are the same every time.

Sources for this section:
- [Playwright: mock with HAR](https://playwright.dev/docs/mock) (strict matching by URL, method and POST body);
- [rrweb guide](https://github.com/rrweb-io/rrweb/blob/main/guide.md) (record and replay as separate parts);
- [Datadog session replay troubleshooting](https://docs.datadoghq.com/session_replay/troubleshooting/) (canvas and cross-origin limits of DOM replay);
- [Mozilla bug 1744729](https://bugzilla.mozilla.org/show_bug.cgi?id=1744729) (saved pages lose shadow DOM);
- [shinytest2 issue 367](https://www.github.com/rstudio/shinytest2/issues/367) (the full-page path in Chrome resizes the page).

## A proposal for the settings (not locked)

One setting, inherited like every other, saying how far PlayBlocks may reach into the page:

- **`outside`** (proposed default for plain runs on Chromium). Only DevTools calls and screenshots. Nothing of ours runs in the page and nothing in it changes unless a step asks. Features that need the page say so clearly when used: exact canvas text, the change log for "has appeared", the watch stream.
- **`isolated`** (the default where `outside` is not possible: Firefox and WebKit). Scripts only in an isolated world. Nothing on `window`, and no wrapped API sees us.
- **`page`.** Scripts in the page itself, as today. Needed for the canvas recorder, and the fastest change log.
- **`any`** (agents and the Workbench). Everything, including the overlay and probing scripts.

This is set like human mode: on the master block, per run with `PLAYBLOCKS_PAGE_ACCESS`, per test, per block or per step.

A second, smaller set of switches turns single features on and off, each with a default:
- canvas text (off under `outside`);
- the change log;
- masked screenshots (on, done on our side);
- the failure recording;
- watch.

**Monitoring** (Dan's question): PlayBlocks can listen from outside for the page's console errors, security policy reports (CSP violations through the `Log` and `Audits` domains) and uncaught exceptions. It would note in the run record any that start right after one of its own actions, with a hint to lower `pageAccess` for that app.

### All settings in one pattern

The settings today, on the master block (`src/steps/settings.ts`):
- the pauses (`phrasePause`, `chainedPause`, `stepPause`);
- `waitTime`, `conditionLook` and `focus`;
- `hooks` and `triggers`;
- `diagnosis` and `audit`;
- `humanMode`;
- `dialogWait` and `liveCache`;
- `maskScreenshots` and `maskShortValues`;
- `unresolved`;
- `keepRunsDays` and `keepRunsSize`;
- `publish` and `localDashboard`.

They already share one cascade, and since 2026-12-05 one row each in the Workbench's Settings dialog. The research pass would also look for knobs that are still hard-coded:
- capture budgets, such as the 2,000 hit tests and the 50 named controls;
- the frame and OCR fallbacks;
- the graft port;
- the capture reuse time (750 ms).

The rule would stay the one we have: a setting is a setting on a block, inherited, overridable and pinnable, with the same name in code, as a `PLAYBLOCKS_` variable and in the Workbench. Agents and people reach the same ones.

## Open questions for Dan

Findings, ours and Grok's, are tracked in `docs/research/composite-findings-ledger.md`.

1. Should `outside` be the default for plain runs on Chromium, even though exact canvas text and "has appeared" then need a setting? Both could switch to `page` for one step on their own, with a note.
2. Should masked screenshots move to our side now? That is the only place where PlayBlocks changes the page without being asked.
3. Should capture move to a static copy (idea 1 above), so the live page is never measured in any browser?
4. Should PlayBlocks offer a patched Playwright option (rebrowser-style) for sites with anti-bot checks, or stay on stock Playwright and document the `Runtime.enable` signal?

## Sources

- Chrome DevTools Protocol: [DOMSnapshot](https://chromedevtools.github.io/devtools-protocol/tot/DOMSnapshot), [definition](https://chromium.googlesource.com/devtools/devtools-frontend/+/HEAD/node_modules/devtools-protocol/pdl/domains/DOMSnapshot.pdl).
- `Runtime.enable` as a detection signal: [Datadome](https://datadome.co/threat-research/how-browser-vendors-are-quietly-making-automation-harder-to-detect/), [Castle](https://blog.castle.io/why-a-classic-cdp-bot-detection-signal-suddenly-stopped-working-and-nobody-noticed/), [rebrowser](https://backiee.wasmer.app/https_rebrowser_net/blog/how-to-fix-runtime-enable-cdp-detection-of-puppeteer-playwright-and-other-automation-libraries-61740), [rebrowser-bot-detector](https://uithub.com/rebrowser/rebrowser-bot-detector).
- WebDriver BiDi `browsingContext.locateNodes`: [MDN](https://developer.mozilla.org/docs/Web/WebDriver/Reference/BiDi/Modules/browsingContext/locateNodes), [Firefox accessibility locator](https://bugzilla.mozilla.org/show_bug.cgi?id=1885577), [WebKit](https://bugs.webkit.org/show_bug.cgi?id=288329).
- The probes: `scripts/nonintrusive-probe.ts` (`node scripts/nonintrusive-probe.ts --big 2000`) and `scripts/replay-probe.ts` (`node scripts/replay-probe.ts chromium firefox webkit`).
