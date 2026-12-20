# The composite snapshot: what is ours, and what a ready-made tool does already

Research for Dan, 2026-12-19 (chat talk-1219, by voice). Nothing is built here, and nothing here touches the build in progress (lane B, phase 5c). The question: in the composite snapshot, which parts are our own code where a tool that someone else maintains does the same job, chiefly Playwright's trace and rrweb?

## In short

- **Playwright's trace and rrweb record what the markup was. The composite records what a person sees and can do, on browsers and desktops alike.** Neither tool says whether a button is covered, reachable or labelled by which text, and neither knows a desktop app. That part has no ready-made replacement; it stays ours.
- **Neither can be a source of the composite as it stands.** The trace is a file written at the end, in a format that is not a public API. rrweb runs a script in the page. What each does well is covered already by a part of ours (below), so the gain is in borrowing their ideas and formats, not in feeding them in.
- **Three smaller parts are hand-written where a maintained library or Chrome itself does the job:** accessible names and roles, the XPath 1 subset, and PNG decoding with SSIM. The first is the one worth acting on.

## Playwright's trace

What it keeps: before, during and after each Playwright action, a copy of the DOM (scripts stripped, so it is frozen), the screen as a filmstrip (DevTools' screencast, the same feed as our live picture), every network request and response, the console, and the action log with why each wait waited. Between actions there is no DOM: something that shows and goes between two clicks is at most a picture.

Ready-made tools on it: the trace viewer (local, or trace.playwright.dev), and from Playwright 1.65 (installed here: 1.65.2) a command line that opens a trace and evaluates script against an action's DOM copy (`npx playwright trace snapshot <action> -- eval "..."`). Since 1.59, `tracing.start({ live: true })` writes the trace as it goes instead of at the end.

How it touches ours:

- It is a record of a run, not a capture to merge. Its format (version 8) is internal to Playwright and changes with it; parsing it means following each release.
- PlayBlocks reads it already where a project keeps it: each Playwright call in a run's log carries its waiting log from the trace (`guide/debugging.md`). A plain run never needs it.
- Its DOM copy holds less than a frame of ours: no hit test, no reach, no merged sources, no desktop.
- Worth keeping as it is: a project that turns on Playwright's own `trace` option gets the viewer for free beside our records. Writing our runs out in its format is not worth it while the format is not public.

## rrweb

What it keeps: one whole copy of the DOM (each node with an id), then every change as it happens (added, removed, attribute, text), plus input, scroll and pointer events. Playback scrubs both ways by jumping to the last whole copy and replaying forward. Its version 2 has a 2.0.0 release only very recently, after a long alpha (check before relying on it).

How it touches ours:

- It runs as a script in the page (level 3 of principle 19). Ours reads the page from outside wherever it can.
- **We have its recording half already.** The change feed's one observer (`src/watch/observer.ts`), as an isolated script in Chrome (level 2), keeps a log of what appeared, changed or went away, notes anything notable that showed (a dialog, an alert, a toast, a menu), and the run timeline keeps `delta` entries and a picture named `appeared: ...` for something that showed for a moment. Its log is capped (2,000 entries, 200 changed elements a batch) and keeps text and a few attributes, not whole markup.
- Our frames are its playback half: a whole frame, then changes keyed by the live element (`src/snapshot/changes.ts`), a whole frame again every 25 frames, on navigation, or when the changes pass a third of the whole. The idea is the same; the key is ours (DevTools' backend node id, from outside), which rrweb's in-page ids cannot give.
- So for queries across time (tech debt in `docs/open-items.md`), the open question is a query over what the feed and the timeline keep, and whether the feed's log should keep more, not rrweb.

## Where a maintained library or Chrome does the job

| Our part | What it is | Ready-made | Worth it? |
|---|---|---|---|
| `src/snapshot/roles.ts` (304 lines) | implicit roles, accessible names, states, by a hand-written subset of the rules | Chrome's own accessibility tree from outside (`ax-cdp`, already a source, asked only by `ax.query`); offline, `dom-accessibility-api` (MIT, used by Testing Library, tested against the web platform tests) | **Yes.** The name decides which element a description finds. Chrome's tree is the reference, read from outside; a subset of the spec drifts from it. The cost to measure: one more DevTools call per capture. |
| `src/snapshot/xpath.ts` (327 lines) | an XPath 1 subset over the stored copy | `fontoxpath`, already the optional XPath 3 engine here (668 KB), which reads most XPath 1 expressions the same way; or the small `xpath` package | Maybe. Two engines with one picked by syntax is two behaviours. Keeping the subset is cheap while it stays small; making `fontoxpath` required would remove it. |
| `src/select/pixels.ts` (323 lines) | PNG decoding, crop, scale, SSIM, colour share | `pngjs`, `ssim.js`, `pixelmatch` | No for now. Small, tested, and principle "small hand-written parts beat heavy libraries" covers it. |
| `deltaE` (CIEDE2000) | colour distance | `culori`, `colorjs.io` | No. A few dozen lines of a fixed formula. |
| `src/driver-browser/domsnap.ts` (1,286 lines) | DevTools' DOMSnapshot turned into the canonical markup, hit tests from paint order | none: Playwright's own snapshotter is internal, rrweb-snapshot runs in the page | Keep. DevTools does the capture; this is the translation into our one shape. |
| `src/driver/capture.ts` (614 lines) | the same walk in the page, for a browser without DevTools | rrweb-snapshot does this walk in the page | Look at it when Firefox comes (tech debt). |
| `same.ts`, `identity.ts`, `merge.ts`, `policy.ts`, `wordsfirst.ts`, `structure.ts` | is it the same element, merging sources, finding by words, learning an app | none in JavaScript (Similo and Healenium are ideas or Java) | Keep: this is the product. |
| `src/win-helper` | UI Automation through the COM interfaces | FlaUI (.NET) wraps the same interfaces | No: one more layer over what the helper calls directly. |

## Questions for Dan

1. Accessible names from Chrome's own tree, read from outside, instead of `roles.ts`'s rules on browsers: worth a measurement of the extra call on a big page?
2. Make `fontoxpath` a required dependency and drop the XPath 1 subset?
3. Queries across time: start from what the change feed and the timeline keep already, before looking at rrweb?
