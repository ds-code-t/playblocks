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
| Typed text, password, check box | yes | yes; the password value reaches our process and is masked there |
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

Playwright, like Puppeteer, sends the DevTools command `Runtime.enable` during normal operation. Anti-bot systems detect that through the way V8 then serializes objects; the effect has been widely documented since 2024. Datadome and Castle report it as a known signal, and patched forks such as rebrowser-patches and Patchright exist only to avoid it. Sources below.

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
| Masked screenshots (`maskshot.ts`) | Blanks masked values in the live DOM for the instant of the picture | Blank the boxes in the picture on our side (the boxes are known). This is the most intrusive part today, since it changes the page. |
| Tense on checks (`tense.ts`: "has appeared", "was visible") | A mutation log, installed before the page loads | `DOM.enable` events (child nodes, attributes, text) or a DOMSnapshot each phrase, compared on our side. |
| The watch stream (`watch.ts`) | Event listeners and a binding (`__pbWatchPush`) | Input from `Input`/`DOM` events cannot all be seen from outside; this is a recording tool, Workbench-side, so in-page is acceptable there. |
| The failure recording (`recording.ts`) | A performance observer, and a `data-pb-failing` mark on the failing element | Tracing and `Performance` events from outside; the mark is for the picture, done on our side. |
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

1. Should `outside` be the default for plain runs on Chromium, even though exact canvas text and "has appeared" then need a setting? Both could switch to `page` for one step on their own, with a note.
2. Should masked screenshots move to our side now? That is the only place where PlayBlocks changes the page without being asked.
3. Should PlayBlocks offer a patched Playwright option (rebrowser-style) for sites with anti-bot checks, or stay on stock Playwright and document the `Runtime.enable` signal?

## Sources

- Chrome DevTools Protocol: [DOMSnapshot](https://chromedevtools.github.io/devtools-protocol/tot/DOMSnapshot), [definition](https://chromium.googlesource.com/devtools/devtools-frontend/+/HEAD/node_modules/devtools-protocol/pdl/domains/DOMSnapshot.pdl).
- `Runtime.enable` as a detection signal: [Datadome](https://datadome.co/threat-research/how-browser-vendors-are-quietly-making-automation-harder-to-detect/), [Castle](https://blog.castle.io/why-a-classic-cdp-bot-detection-signal-suddenly-stopped-working-and-nobody-noticed/), [rebrowser](https://backiee.wasmer.app/https_rebrowser_net/blog/how-to-fix-runtime-enable-cdp-detection-of-puppeteer-playwright-and-other-automation-libraries-61740), [rebrowser-bot-detector](https://uithub.com/rebrowser/rebrowser-bot-detector).
- WebDriver BiDi `browsingContext.locateNodes`: [MDN](https://developer.mozilla.org/docs/Web/WebDriver/Reference/BiDi/Modules/browsingContext/locateNodes), [Firefox accessibility locator](https://bugzilla.mozilla.org/show_bug.cgi?id=1885577), [WebKit](https://bugs.webkit.org/show_bug.cgi?id=288329).
- The probe: `scripts/nonintrusive-probe.ts` (`node scripts/nonintrusive-probe.ts --big 2000`).
