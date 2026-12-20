# watch

Three things about a page that changes: the change feed, the isolated world, and the watch stream.

## The change feed (`feedOf(page)`)

The one place that knows whether, where and how a page changed. Everything that needs to know asks it; nothing else puts an observer or a listener for changes into a page (`feed.test.ts` reads the library's source and fails on one).

- `stamp()`: what "is the page as it was?" compares. Two equal stamps, nothing changed between them. Read from outside, with no script in the tab: Chrome's layout and style counters, the scroll, the window size and the address; a frame from another site runs in a process with counters of its own, read on that frame's own session too. `any` moves with anything a person could see differently; `content` stays when only the focus or the pointer moved. An animation the compositor draws alone moves no counter, so whoever reuses a read caps its age (`CAPTURE_REUSE_MS` in `src/steps/capture.ts`). Nothing comes back where it cannot be told (a closed page, a browser without DevTools): then nothing is reused.
- `keep(part)`: puts the one observer on the page, in an isolated world of its own, and switches a part of it on. A page that keeps no part carries no observer. The parts: `log` (what appeared, changed or went away, for checks about the past: `changes(since)`), `input` (the person's trusted clicks, keys, typing and pointer path, and summarised page changes, sent up at once: `onRow`), `perf` (slow frames, layout shifts and slow interactions: `perf()`).
- With the observer on a page the stamp counts every change of each frame's document exactly, an attribute nothing draws included (no counter of Chrome's moves for one).
- A secret field's value is never kept, and a field that held a known secret is a secret field from then on.
- `feedMarksSource()`: for a script in another isolated world of the same tab (the selector engine and its key book). It gives a document's marks; while a mark is the same, nothing it covers changed. The other world asks the feed's observer with one event on the document and is answered with another, under names made for this process, so that world needs no observer.
- Where each form of the feed exists is in the source registry (`src/snapshot/sources.ts`): `chrome-counters` (from outside, Chrome), `feed-observer` (an isolated script, Chrome), `feed-observer-in-page` (the same script run in the page where a browser has no DevTools; there no stamp is given).
- `ChangeFeed` is all a consumer holds. A desktop feeds the same interface from its accessibility service's change events.

## The isolated world (`IsolatedWorld`)

A script of PlayBlocks' own in a Chrome tab runs in a script world made through DevTools: it sees the page's elements, and the page's scripts cannot see it, its names or its listeners. It runs in every frame, a frame from another site included (a DevTools session of its own), and in each new document before the page's scripts. Messages go up through a binding only that world has and come down by evaluating in its context. The change feed's observer and the Workbench's recorder in child frames use it; `npm run check:boundaries` refuses another module making a world by hand.

## The watch stream (`Watch`)

One event stream per page, shaped for agents: every row is one flat JSON object with `seq` (the cursor), `at`, `kind`, `sub`, the kind's own fields and the step that was running.

- Kinds: `console` (level, text, where, and up to three short structured `args`), `error` (message and up to 20 stack frames; the first frame is rewritten to `file:line:column` when the script is on loopback and names a source map), `net` (request, response with status and time, finished with size, `dns`/`conn`/`tls`/`ttfb`/`dl`, protocol, cache or service-worker source, render-blocking, initiator and up to six redirects, failed; joined by `id`; an EventSource message is `sub: eventsource`), `ws` (opened, sent, received, closed), `dialog`, `download`, `nav`, `popup`, `input` (the person's own trusted clicks, keys, typing summarised, changes and submits, with `person: true`; at once, from the change feed), `dom` (mutations summarised four times a second: added, removed, attributes, where; from the change feed), `log` (Chromium's violations, interventions, deprecations and issues, through CDP, including a cross-site iframe long task, a worker CORS issue, a crash and, where the browser has its back-forward cache on (`backForwardCache`, set by live agent sessions), a back-forward cache miss with Chrome's reason), `cdp` (events asked for with `cdp.subscribe`), `step` (which step started).
- WebSocket and EventSource text is cut to `frameBytes` (default 200). `bytes` is the full length. A log or audit issue that the page and a child both report within a second is kept once. A worker does not support violation reports; those rows are the issues the worker does send.
- Redaction before a row is kept: authorization and cookie headers, secret-named headers, query parameters and `name=value` pairs, bearer and basic credentials; secret fields' typed values; `redacted` lists what was replaced.
- A ring (5000 rows) and an optional NDJSON spill file rotated once at 8 MB.
- `read({ since, kinds, match, level, limit, fields, human })` and `wait(query, ms)` (a long poll that returns as soon as a matching row arrives).
- `diagnose(rows, failure)`: a short plain-lines summary for an agent (page errors with their first frame, failed and 4xx/5xx requests, console errors and warnings, the person's last input, the last steps).
