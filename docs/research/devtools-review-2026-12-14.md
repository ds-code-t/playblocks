# DevTools review for PlayBlocks (2026-12-14)

Written by the PlayBlocks bot on 2026-12-14 (about 4:10 AM MST) for Dan's ask of 3:57 AM MST: review every current Chromium DevTools option (panels, Lighthouse, Network, Console, CDP, WebDriver BiDi) and say which belong in MCP calls, in the logs and composite snapshot in normal mode, or in a denser diagnostics mode. Nothing in the repository was changed to write this. It is a recommendation for Dan and for the running agent-control build, not a lock. Where it disagrees with `AGENTS.md` or a judgment call (A1 to A14), those win.

## 0. Sources, currency and what was not measured

| Source | Version or date read |
| --- | --- |
| Chrome DevTools "What's new" posts (developer.chrome.com/blog/new-in-devtools-NNN) | Chrome 139 to 152 read in full; 152 was published 2026-08-25. Posts for 153 and later were not retrievable (the fetch returned a generic page), so the newest two or three DevTools releases are not covered except through Lighthouse and the protocol. |
| Chrome DevTools Protocol, tip-of-tree JSON (ChromeDevTools/devtools-protocol, master) | npm 0.0.1770789: 53 browser-protocol domains plus Console, Debugger, HeapProfiler, Profiler, Runtime, Schema. Domain, command and event counts below are counted from that JSON. |
| Lighthouse | 13.8.0 (2026-12-09) changelog and package.json; user-flows doc; 13.2.0 release notes (agentic-browsing category). |
| chrome-devtools-mcp ("Chrome DevTools for agents") | 1.16.0, tool reference and CLI/design docs from the main branch; DevTools posts for the history. |
| WebDriver BiDi | W3C editor's draft (module and command list counted from the spec text), chromium-bidi README (BiDi+ extensions), Puppeteer's BiDi support page, the WICG agentic-webdriver-bidi proposal. |
| PlayBlocks | `origin/main` at `2d9bcf50` (agent-control build in Phase 66): `AGENTS.md`, guide, roadmap, synthesis, judgment calls A1 to A14, efficiency audit, and the source under `src/`. |

Cost figures marked "est." are my estimates from how the protocol works, not measurements. Every capability that is adopted must be measured with the efficiency audit's method before and after (the roadmap's "Measure" rule). Chrome's per-command BiDi support was not checked against wpt.fyi; only the data points quoted in section 6 were verified.

## 1. Summary

1. **PlayBlocks already speaks raw CDP, not Puppeteer.** It drives Chrome through Playwright (`@playwright/test` 1.65.2, peer dependency) and opens extra CDP sessions with `context.newCDPSession` for DOMSnapshot, Accessibility, Runtime, DOM, CSS, Input, Performance, Log, Audits, Tracing, Debugger and DOMDebugger. `puppeteer-core` (26.0.0) and `lighthouse` (13.7.0) are already dependencies, used only to attach Lighthouse. There is no BiDi code in `src/`. Everything below uses what is installed; no new dependency is needed for any top recommendation.
2. **The biggest real defects are small.** (a) `audit` launches a second Chromium and re-navigates, so it never audits the live page, and it refuses `file:` pages because Lighthouse's navigation mode accepts only http(s), chrome and chrome-extension URLs (Lighthouse's snapshot mode has no such limit). (b) `cdp` opens and detaches a session on every call, so no domain can be enabled and listened to across calls. (c) The network rows carry no timing breakdown, initiator, protocol, cache source or blocked-cookie reason, and no op returns one request in full. (d) The extra CDP sessions are attached to the page target only, so Log and Audits events from cross-site iframes and workers are probably missed (to verify).
3. **The normal tier should stay outside the page** (principle 19: from outside only is the least intrusive tier). Almost everything cheap and useful (Network timing and initiators, Issues, crash, bfcache reasons, blocked-cookie reasons, Performance counters, PerformanceTimeline layout-shift and LCP events, DOM counters) arrives over CDP with no script in the page. The page-script observers PlayBlocks uses today (`vitals`, the light failure recording) are a higher tier.
4. **chrome-devtools-mcp is a good checklist and a poor dependency.** It is BSD-3-Clause, but it ships default-on usage statistics, an update check and CrUX API calls for traces, and it would be a second server with its own Puppeteer connection. Match its useful tools as `defineOp`s; do not embed or require it (section 7).
5. **BiDi adds nothing for Windows plus Chrome today.** Chromium's BiDi is a JavaScript layer over CDP (chromium-bidi), the features PlayBlocks needs most (Tracing, Performance, Audits, Accessibility, Emulation extras, heap, coverage) are CDP-only, and Puppeteer itself defaults Chrome to CDP for that reason. Revisit only for Firefox or WebKit sessions, or if the WICG agentic restricted-session ACL reaches the spec (section 6).
6. **Flags for Dan:** Lighthouse 13.x needs Node 22.19 or later but `package.json` says 22.18 (already true at 13.7.0); a debugging port on a session's browser is the primitive infostealers use and security tools may alert on it, so it must be opt-in; chrome-devtools-mcp phones home by default (section 8).

## 2. What PlayBlocks has today (read from `src/`)

| Area | What exists | Where |
| --- | --- | --- |
| Connection | Playwright launch (`chromium.launch({ headless, channel })` for agent sessions, no debugging port). Workbench test runs add `--remote-debugging-port` per worker only for the audit toggle. `cdp` op = one throw-away session per call. | `src/agent/sessions.ts`, `src/config/defaults.ts`, `src/agent/ops.ts` |
| Event stream (`watch`) | Playwright events: console, pageerror (with stack frames), request/response/finished/failed (URL, method, type, status, ms from request to response, bytes, mime; headers and bodies only for fetch/xhr, redacted), WebSocket frames (200 chars), dialog, download, popup, navigation, the person's input, DOM changes. CDP: Log.entryAdded (violations, interventions, deprecations; not javascript, console-api or network sources) and Audits.issueAdded (the Issues panel). | `src/watch/watch.ts` |
| Snapshot capture | DOMSnapshot.captureSnapshot, DOM.getTopLayerElements, hit tests, Accessibility.getPartialAXTree for missing names, CSS.getMediaQueries and hover rules, per-frame sessions for out-of-process iframes, Page.captureScreenshot. | `src/driver-browser/` |
| Vitals | `vitals`: page-side PerformanceObservers (LCP, CLS, INP approximated as the slowest event, long tasks) plus Performance.getMetrics (heap, nodes, listeners, layouts, style recalcs, script and task time). | `src/agent/ops.ts` |
| Failure recording (`diagnosis` off/light/full) | light: in-page slow frames (Long Animation Frames), layout shifts, slow interactions. full: Playwright screencast ring, Chrome's performance trace via CDP Tracing (32 MB ring), read back with `@paulirish/trace_engine` (`records_open --perf`). Also aria.yaml (ariaSnapshot), event listeners of the failing element (Debugger plus DOMDebugger). | `src/steps/recording.ts` |
| Lighthouse | `audit` op (own Chromium, navigation mode, four categories, http(s) only; returns scores, five metrics, top failing audits, an HTML report path). The audit toggle (a setting on blocks) runs a Lighthouse flow (timespan plus end snapshot) on the test's own tab over its debugging port, Workbench runs only. | `src/steps/audit.ts`, `src/steps/auditblock.ts` |
| Other CDP | WebAuthn virtual authenticator (`src/steps/run.ts`), Input.dispatchKeyEvent / insertText / IME, Emulation.setEmulatedMedia and touch, Page.createIsolatedWorld. | various |

**Roadmap overlap (Phases 66 to 69, final step):** Phase 66 gives a persistent connection, progress (including `audit`), cancellation and an opt-in subscription stream. Phase 67 gives attention flags (breadcrumbs), `runs.window`, category/time/step queries and standing views. Phase 68 gives region diff, template matching, OCR, composite snapshots as logs, fingerprints, delta snapshots, marked screenshots. Phase 69 gives baselines, trends, OTel export. The final step writes the leak-tracing protocol and the tool map. None of them touches DevTools capture beyond what the watch already has, so the DevTools items below slot into those phases as extensions, or into one new phase after them (called "Phase 70" below, name open) if the build is past the relevant phase.

## 3. Tiers, and the dense mode

- **(A) Normal-mode capture:** cheap, always on, outside the page where possible, written to the watch stream, the logs and the composite snapshot as small rows or flags. Target: a few bytes to a few hundred bytes per step; no measurable slowdown.
- **(B) Dense diagnostics mode:** opt-in, heavier, still computer-side reduction. Proposed as a named capture set (name open: `capture: normal | dense`, a setting on any block, inherited and overridable like every setting, principles 18 and 22). The existing `diagnosis` levels (off, light, full) cover failure recording only; dense capture is about what is recorded during every step. Every capture in a set is a definition with a shipped default that a project can override.
- **(C) On-demand op:** a `defineOp` in the registry, reachable from the CLI, MCP and Workbench (principle 9), tagged control or human, read or write, never part of a saved test (principles 17 and 19). Large outputs go to a file or the picture and log stores and the reply returns a pointer and a summary ("reference over value", which is also chrome-devtools-mcp's rule).
- **(D) Skip.**

Intrusiveness per capture is stated as **out** (outside the page, CDP or Playwright events only), **iso** (an isolated world script) or **page** (a script in the page).

Grammar rule: none of the captures below needs a new sentence form. Where a view, a wait or a query is a sentence it goes through the backbone as the roadmap says; the typed ops here take typed parameters. Category and time restrictions over the new rows reuse Phase 67's log-field queries (`k=error src=net text~"declined"`) rather than new text matching.

## 4. Panel by panel

Columns: what it gives an agent, cost (overhead and bytes, est.), tier with intrusiveness, what PlayBlocks has or the roadmap plans, and where it would slot (name open for every new op).

### 4.1 Elements

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Styles: matched rules, overridden declarations, `var()` resolution, `@layer` / `@container` / `@scope` wrappers (CSS.getMatchedStylesForNode, getInlineStylesForNode) | Why an element looks or behaves as it does (hidden, covered, wrong colour) | 2 to 20 KB per element; ms | C, out | Nothing: `find.explain` explains matching, not the cascade. DOMSnapshot already captures chosen computed styles. | new `styles <ref>` op, Phase 68 |
| Computed styles | Final values | in DOMSnapshot already | A (exists) | built | n/a |
| Layout properties: grid, flex, container query (CSS.getLayoutPropertiesForNode, DOM.getContainerForNode) | Which container an element queries; grid or flex context | 1 KB | C, out | none | option of `styles` |
| Accessibility pane and tree (Accessibility.getFullAXTree, queryAXTree, getPartialAXTree) | What a screen reader gets: role, name, ignored reasons, states | getFullAXTree on a 30,000-element page: several MB and 0.3 to 1 s | B (full tree), C (query), out | getPartialAXTree for missing names; ariaSnapshot in failure recording; the DOM-only role/name engine matched Chrome's on 32,038 elements (composite compendium) | `ax-cdp` as an independent source in `src/snapshot/sources.ts`, dense, Phase 68; `ax.query` op |
| Event listeners (DOMDebugger.getEventListeners) | What handles a click; why a handler did not run | 1 call per node | C, out (needs Debugger.enable) | Exists inside the failure recording only | expose as `listeners <ref>`, Phase 68 (a quick win: the code is written) |
| Forced pseudo states (CSS.forcePseudoState) | Hover/focus styles without moving the pointer | tiny | C | forced states exist in the driver (`variants.ts`) | n/a |
| DOM breakpoints (DOMDebugger.setDOMBreakpoint) | Pause when a subtree changes | pauses the page | D | the `dom` kind of `watch` already reports mutations without pausing | skip |
| Adorners: scroll, grid, flex, popover, top-layer, container, custom-element (152), ad provenance (148) | Hints on special elements | DOM.getTopLayerElements already used | A (top layer exists) | built for the top layer | skip the rest; ad provenance (Ads.getAdScripts, Page.getAdScriptAncestry) is privacy research, D |
| CSS Overview, unused CSS | Colours, fonts, unused declarations | heavy | B/C, see Coverage | none | Phase 70, low |
| Changes panel, copy/edit styles, masonry/@function/@container editors | Authoring aids for people | n/a | D | n/a | skip |

### 4.2 Console

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Messages by level (Runtime.consoleAPICalled; Playwright's console event) | What the page said | tiny | A, out | built; text only (m.text()), arguments flattened | add structured argument previews (type, short value, capped) so `console.table`/objects stay legible; Phase 67 rows |
| Exceptions (Runtime.exceptionThrown; Playwright pageerror) | Uncaught errors with stacks | tiny | A, out | built (first frames) | see source-mapped frames below |
| Source-mapped stacks (chrome-devtools-mcp does this) | Original file:line instead of a bundle offset | one extra fetch of the `.map` file from the page's own origin per script, cached; Node's built-in `node:module` `SourceMap` class parses it (no dependency) | A for the first frame of an error; B for full stacks | none | Phase 67 (attention flag text) |
| Async stack depth (Runtime.setAsyncCallStackDepth) | Stacks that cross awaits and timers | modest memory and a few percent CPU | B, out | none | dense set |
| Issues (Audits.issueAdded) | CORS, mixed content, cookies, forms without labels, deprecations, third-party-cookie issues (the Privacy panel merged into Console and Issues in 146) | tiny | A, out | built as `log` rows, `sub: issue` | make them structured and de-duplicated by issue code, with the affected node mapped to a snapshot ref where the issue carries a backend node id (LowTextContrast, FormLabel and similar); Phase 67 |
| Form issues on demand (Audits.checkFormsIssues) | Missing labels, autocomplete attributes | 10 to 100 ms | C | none | folded into `audit` or a flag of `diagnose` |
| Violations (Log.startViolationsReport: long tasks, forced reflow, slow handlers) | Why a page janks | noisy | B, out | none (Log.entryAdded already carries interventions and deprecations) | dense set |
| Live expressions | A value watched over time | polling script | D | `eval` plus `batch` covers it; a watched expression is not a sentence, so no grammar work | skip |
| Side-effect-free evaluate (Runtime.evaluate with `throwOnSideEffect`) | Safe reads: an agent can read page state without risking a change | same as eval | C | `eval` is tagged control/write | option `eval --pure` (one op with a mode, per the tagging rules); Phase 70 |
| Object counts by prototype (Runtime.queryObjects) | How many instances of a class are alive (leaks) | scan of the heap, 10 to 200 ms | C | none | part of the memory ops (4.7) |

### 4.3 Sources

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Logpoints (Debugger.setBreakpointByUrl with a condition that logs and returns false; chrome-devtools-mcp `set_logpoints`) | Read a variable at a line without pausing or editing code | Debugger.enable sends `scriptParsed` for every script (tens to hundreds of events on load); then near zero | C (set), rows into `watch` (`log` / `logpoint`) | none | `logpoint.set\|list\|drop`, Phase 70 (dense) |
| Pause on uncaught exception, capture the scope's local values, resume (Debugger.setPauseOnExceptions, paused event, getScopeChain/evaluateOnCallFrame) | The values that caused a page error: the one thing neither stack nor message gives | page stalls for the capture, 5 to 50 ms, only on an uncaught throw | B, out (a debugger, not a script) | none | dense set; attaches the values to the error row; Phase 70 |
| Breakpoints that pause, step, watch | Interactive debugging | a paused page blocks the person and the run; an agent that forgets to resume hangs a test | D | none | skip: logpoints and pause-on-exception capture cover the cases without hanging |
| Source maps | See Console | see above | A/B | none | see above |
| Local overrides, network overrides (Fetch.fulfillRequest) | Change a response to test a fix | rule storage | C | none | covered by `net.mock` (4.4) |
| Snippets, workspaces | Saved scripts | n/a | D | `eval`, sandbox | skip |
| Search (Debugger.searchInContent; Network.searchInResponseBody) | Which script or response contains a string | scan | C | `search` covers logs, snapshots and pictures but not live response bodies | `net.search` (4.4) |
| Event listener and XHR/fetch breakpoints, event breakpoints (EventBreakpoints) | Pause on a named event | pauses | D | none | skip |

### 4.4 Network

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Timing breakdown (Playwright `request.timing()` or Network.responseReceived `timing`: DNS, connect, TLS, send, wait, receive) | Where the time went for one request | 40 to 80 bytes per finished row | A, out | only total ms from request to response | add `dns,conn,tls,ttfb,dl` ms to finished rows; Phase 67 rows |
| Protocol, remote address, priority, cache and service-worker source, render-blocking flag (response fields; `requestServedFromCache`; request `renderBlockingBehavior` and priority) | h2/h3, from disk cache or worker, blocks first paint | 30 bytes | A, out | none | same rows |
| Initiator and call stack, redirect chain (requestWillBeSent `initiator`, `redirectResponse`; Network.setAttachDebugStack) | Which script or tag issued a request, in what chain | 60 to 300 bytes | A (first frame), B (full stack), out | none | same rows; pointer to a script frame |
| Blocked and sent cookies with reasons (requestWillBeSentExtraInfo, responseReceivedExtraInfo `blockedCookies`, SameSite reasons) | "Why was I logged out": the exact reason a cookie was not sent or stored | only when something is blocked | A (attention flag), out | Issues rows cover some | Phase 67 attention rules |
| Request and response headers, bodies (Network.getResponseBody, getRequestPostData; Network.configureDurableMessages to survive cross-process navigation) | Content of a call | bodies can be MB: store by hash, cap per body (for example 256 KB), compute-side only | B (bodies), C (`net.get`), out | headers and post data for fetch/xhr only, redacted | `net.get <id>` returns headers (redacted), timing, a body pointer and size; Phase 68 (pointers into the one timeline) |
| Search in bodies (Network.searchInResponseBody; or computer-side over the stored bodies) | "Which request carried this value" | scan of stored bodies, computer side | C | the compendium asks for "which call feeds which content" | `net.search` as an adapter into `src/search/` (principle 21); Phase 68 |
| WebSocket frames | Messages | built (200 chars) | A (exists) | built | extend length by setting |
| EventSource frames (Network.eventSourceMessageReceived); WebTransport, direct sockets | Server-sent events (Playwright does not surface them) | small | B, out | none | dense set; WebTransport and sockets D |
| Throttling: preset or custom, per request pattern (Network.emulateNetworkConditionsByRule, Network.overrideNetworkState; the Request conditions panel since 144/145); CPU throttling (Emulation.setCPUThrottlingRate) | "Does it work on Slow 4G" | none until set | C, out, write | none | `emulate` (4.9) and `net.throttle`; Phase 68/70 |
| Blocking and mocking (Playwright `context.route`; Fetch domain is the lower layer; MCP `mock_network`) | Block a host, stub a response, force an error | route handlers | C, write | none (Playwright's `route` is available to saved tests per principle 5) | `net.mock\|block\|rules\|clear` over Playwright's route so it cannot fight Playwright's own Fetch use (a second session enabling Fetch is possible but both intercept; keep one owner); Phase 70 |
| Resend or replay a request (Chrome 152 "Resend": fetch and XHR as `fetch()`) | Re-run the failing call with its original headers | one request | C, write (side effects) | none | `net.resend <id>`, low priority |
| HAR export (DevTools sanitises Cookie, Set-Cookie and Authorization by default since Chrome 130) | Hand a trace to another tool | built from rows, no page cost | C | none | `export.har` beside `export.otel`, Phase 69; same default sanitisation, plus PlayBlocks' own redaction |
| Preloaded and speculative loads (Preload domain: prefetch/prerender status; 152 adds a Preloaded column) | Why a prerender failed | events only on speculation | B, out | none | dense set, low |
| Reporting API (Network.enableReportingApi) | CSP, deprecation and intervention reports | rare | B, out | none | dense set, low |
| Device-bound sessions, Private network access, signed exchanges | Specialist | n/a | D | n/a | skip |

### 4.5 Performance

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Per-step counters (Performance.getMetrics: ScriptDuration, TaskDuration, LayoutCount, RecalcStyleCount, JSHeapUsedSize, Nodes, JSEventListeners; plus Memory.getDOMCounters, Runtime.getHeapUsage) | A cheap trend per step: DOM growing, listeners growing (leaks), layout thrash | 1 to 3 ms per sample, about 120 bytes per step | A, out | `vitals` reads them on demand only | attach as a delta to every step record in normal mode; baseline and trend in Phase 69 |
| Live Web Vitals from outside the page (PerformanceTimeline.enable with layout-shift and largest-contentful-paint; experimental, verify supported types) | LCP and CLS with node and rects, no page script | events only | A, out | in-page observers today (`vitals`, light recording) | prefer this in normal mode; keep the observers for INP and LoAF (dense, page tier) |
| Interaction timing / INP breakdown (event timing with input delay, processing, presentation), Long Animation Frames, soft-navigation metrics (152 Live Metrics) | Which interaction is slow and which script | page observer | B, page | built for light recording | dense set; soft navigations behind a flag |
| Trace record (Tracing.start/end) and insights (@paulirish/trace_engine: DocumentLatency, LCPBreakdown, RenderBlocking, ForcedReflow, NetworkDependencyTree, ThirdParties, CLSCulprits, INPBreakdown, ImageDelivery, DuplicatedJavaScript, LegacyJavaScript and more) | The DevTools answer to "why slow", computed on the computer side | trace 5 to 30 MB gzipped, 32 MB ring; analysis 1 to 5 s | C (start, stop, summary), B (ring in dense) | trace only inside the failure recording (`full`); read back by `records_open --perf` | `perf.trace start\|stop` and `perf.insights` (top five as a small table, raw trace by path); Phase 68 (computer-side heavy work), scores into the index in Phase 69 |
| CPU throttling and calibration, network throttling presets, field-data recommended presets (148) | Realistic slow device | none until set | C | none | `emulate` |
| Performance monitor panel (live counters) | Same data as the per-step counters | polling | A (via the counters) | n/a | covered |
| Extensibility API tracks (`console.timeStamp`, `performance.measure`; 152 summaries) | App-defined spans | in trace | C | none | part of `perf.insights` if present |
| Screenshots in traces (custom presets, 152) | Filmstrip | memory | B | Playwright screencast in full recording | already covered |

### 4.6 Lighthouse

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Navigation mode (reload, cold load; the only mode with a performance score) | Scores, metrics, failing audits | 10 to 30 s; http(s), chrome and chrome-extension URLs only | C, out (separate Chromium) | `audit` today | keep for http(s) |
| Snapshot mode (the page as it is now; no performance; accessibility, SEO, best practices, agentic) | Audit after the agent's steps, any URL including `file:` and `about:blank` | 2 to 6 s (est.; no reload, no trace) | C, out | the end snapshot of the audit toggle only | **fix for the `file:` E_INPUT** (recommendation 1) |
| Timespan mode and user flows (startFlow) | Performance of an interaction range; accessibility at each step | trace of the span | C/B | the audit toggle (Phase 58), Workbench runs only | built; no new op needed |
| Categories | performance, accessibility, best-practices, seo, plus **agentic-browsing** (Lighthouse 13.2: WebMCP registration and schema audits, llms.txt, agent accessibility) | | | `AUDIT_CATEGORIES` has four | add `agentic-browsing` (it is "experimental" in Lighthouse's own wording; keep it opt-in) |
| Flagged nodes (audit `details.items` with selectors, snippets) | The element to fix, mappable to a snapshot ref | a few hundred bytes per audit | C | `audit` returns titles and values only | return up to N flagged nodes per failing audit; map to refs by selector now, by fingerprint after Phase 68 |
| Trend of scores and metrics per run | Regressions | tiny | A (when a toggle ran) | scores go to the run record | Phase 69 trend table |

### 4.7 Memory

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| DOM counters, heap usage | Leak signal per step | 1 ms | A | see 4.5 | per-step counters |
| Heap snapshot (HeapProfiler.takeHeapSnapshot streams chunks) and diff | Detached DOM, retained classes, duplicate strings, retaining paths (chrome-devtools-mcp has 14 tools behind `--experimentalMemory`) | 10 to 300 MB of JSON streamed; analysis 2 to 20 s and a large Node heap (the session heap is a constraint: stream-parse) | C | none | `mem.snapshot`, `mem.diff` returning top classes by growth, detached node count, top retainers; the raw file by path; Phase 70, medium |
| Allocation sampling (HeapProfiler.startSampling, Memory.startSampling) | Which function allocates | low overhead | B | none | dense set, low |
| Forced GC before measuring (HeapProfiler.collectGarbage) | Stable numbers | 20 to 100 ms | C | none | option of `mem.*` |
| Native contexts, closure retention (151/152) | Leaks across iframes | in snapshot | C | none | out of scope for the first cut |

### 4.8 Application, Storage, Security

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| Storage digest: cookie names (never values), localStorage and sessionStorage keys and sizes, IndexedDB database names and record counts, Cache Storage names, service worker registrations, usage and quota (Storage.getCookies, DOMStorage, IndexedDB, CacheStorage, ServiceWorker, Storage.getUsageAndQuota; Playwright `storageState()` for part) | **Leak tracing:** what an earlier step or test left behind, as a diff of small digests. Also a proof that "every test starts clean" (principle 15) | 5 to 40 ms; under 1 KB as a digest of hashes | A (names and sizes at test start and end), B (per step), C (`state.digest`, `state.diff`), out | none; the roadmap's final step wants a leak-tracing protocol with "what the earlier steps left behind" but only names entities, saved values and signals | `state.digest` and `state.diff`; Phase 67 or the final step; secrets are never stored in clear text (names and hashes only) |
| Clear site data (Storage.clearDataForOrigin) | A clean slate on a live session | | C, write | none | option `state.clear` |
| Back/forward cache (Page.backForwardCacheNotUsed with reasons) | Why back/forward was slow or the page reloaded | one event per back/forward | A, out | none | attention rule, Phase 67 |
| Service workers, manifest, installability, PWA (Page.getAppManifest, getInstallabilityErrors, PWA domain) | PWA checks | on demand | C | none | folded into `state.digest --sw` and Lighthouse; PWA install/launch D |
| Speculative loads, Reporting API, shared storage, bounce tracking, trust tokens, private state tokens | Privacy and platform research | rare | D (Preload/Reporting in dense set) | none | skip |
| Crash reports (CrashReportContext.getEntries; Inspector.targetCrashed) | A crashed tab with its context | one event | A, out | none | attention flag, Phase 67 (cheap and important: a crash otherwise looks like a hang) |
| Security: certificate details (Network.getCertificate, Security events; Playwright `securityDetails()`) and errors | TLS problems | rare | A (as failed request text) | request failure text exists | no new op; cite in attention flags |

### 4.9 Rendering, Sensors, Device mode, Emulation

| Capability | Gives an agent | Cost (est.) | Tier | Today / roadmap | Slot |
| --- | --- | --- | --- | --- | --- |
| One-call emulation: colour scheme, reduced motion, contrast, forced colours, vision deficiency, auto dark mode, viewport and device pixel ratio, mobile, touch, user agent and client hints, geolocation, timezone, locale, offline, extra headers, Save-Data, CPU and network throttling, idle state, sensors (Emulation.*; Playwright context/page APIs where they exist) | "Does it work in dark mode, on a phone, on Slow 4G, for a colour-blind user": run a sentence, then `snap.diff` | none until set | C, write, out | only `setEmulatedMedia` and touch inside the driver | `emulate` op, with Playwright's API first and CDP for what Playwright lacks; the reply states what it replaced (MCP's `emulate` replaces all settings each call; do the same and say so); Phase 68 |
| Paint flashing, layout-shift regions, FPS meter, scrolling performance issues, layer borders (Overlay.*) | Visual debugging aids for a person | draws in the page | D | PlayBlocks computes shifts and slow frames as data (layout-shift entries with sources, LoAF) | skip |
| Sensors panel (Emulation.setSensorOverrideEnabled, readings, device posture) | Motion, orientation, ambient light, geolocation | none until set | C via `emulate` | none | `emulate --sensor`, low |
| Media queries inspector, print emulation | | | C | CSS.getMediaQueries is already used | via `emulate --media print` |

### 4.10 Remaining panels and features

| Panel or feature | Verdict | Reason and where |
| --- | --- | --- |
| Recorder (replay, Puppeteer/Playwright export; still maintained in 2026, navigation allowlists added in 150) | D for capture, optional C for import | It records through the DevTools UI with no CDP surface of its own; PlayBlocks already records a person's input into sentences (`record start\|stop`, `demo`). An importer of Recorder JSON (@puppeteer/replay's JSON, Apache-2.0 format) that turns steps into sentences through the grammar would help adoption; low priority, Phase 70. |
| Coverage (Profiler.startPreciseCoverage, CSS.startRuleUsageTracking) | B, opt-in, C | Which code a test exercised and how much is unused; slows JavaScript (est. 10 to 40 % with call counts), so dense only, reduced to per-file used percentages on the computer side. Low. |
| Animations (Animation domain) | D, one detail A | A "currently animating" flag per element would help stability checks; Playwright already waits for stability. |
| Layers (LayerTree) | D | Compositing debugging for specialists; heavy. (Still shipped in Chrome 136.) |
| Media panel (Media domain: player errors and events) | B, low | Useful for video apps: player errors as attention flags in the dense set. |
| WebAuthn panel (WebAuthn domain) | C | Already used by steps in `run.ts`; expose `webauthn.*` like chrome-devtools-mcp's `configure_webauthn`. Low. |
| Autofill panel (Autofill.trigger, setAddresses) | C, low | Form autofill tests; folded into `audit` and a later op. |
| WebMCP (CDP `WebMCP` domain: enable, toolsAdded, invokeTool; Application-panel tools since 149; Lighthouse audits since 13.2) | C, experimental | Pages that expose tools to agents. `webmcp.list` and `webmcp.call`; Chrome needs `#enable-webmcp-testing` and `#devtools-webmcp-support` flags (verify); treat results as page data, never as instructions (the guide's existing rule). Phase 70, low. |
| Extensions (Extensions domain; chrome-devtools-mcp install/list/reload) | D | Installing extensions is outside PlayBlocks' scope and trips security tooling. |
| AI assistance (Gemini panel, code completion, agent walkthrough widgets) | D | A cloud service that sends page data to Google; PlayBlocks is itself the agent's tool. |
| DevTools comments, reveal-in-DevTools, open DevTools (chrome-devtools-mcp) | D | The Workbench chat and `point` are PlayBlocks' collaboration surface. Target.openDevTools exists if a person ever wants it. |
| Third-party tools on pages (`execute_3p_developer_tool`) | D | Experimental, page-supplied code execution. |

Note on Lighthouse and performance: chrome-devtools-mcp's `lighthouse_audit` excludes performance and sends agents to its trace tool, because a Lighthouse performance run reloads the page and applies throttling. PlayBlocks' audit toggle already sets `throttlingMethod: provided`, no screen emulation and no storage reset so it does not disturb the page; keep that.

## 5. CDP domains (tip-of-tree 0.0.1770789)

Counts are commands/events. "Exp" means experimental in the protocol JSON (a command can change or vanish; wrap each use so a missing method becomes a clear "not in this Chrome" reply, never a crash). Chrome's DevTools front end, Puppeteer and Lighthouse all stay on these domains, which is the argument for raw CDP over Playwright's existing connection.

| Domain | Size | Used today | Proposed | Tier |
| --- | --- | --- | --- | --- |
| Runtime | 23/8 | evaluate, callFunctionOn, releaseObject | getHeapUsage, queryObjects, exceptionThrown with stack, setAsyncCallStackDepth, evaluate with throwOnSideEffect | A/B/C |
| Log | 5/1 | enable, entryAdded | startViolationsReport (dense) | A, B |
| Console (deprecated) | 3/1 | no | none (Runtime and Log replace it) | D |
| Network | 35/43 | none directly (Playwright events) | Network.enable on a second session for initiators, ExtraInfo (blocked cookies), eventSource frames, configureDurableMessages, searchInResponseBody, emulateNetworkConditionsByRule, overrideNetworkState, setAttachDebugStack, loadNetworkResource (source maps), enableReportingApi, getCertificate | A/B/C |
| Fetch | 9/2 | no | do not enable: Playwright's route already owns interception; use route | D |
| Page | 68/28 | getFrameTree, getLayoutMetrics, captureScreenshot, createIsolatedWorld | lifecycleEvent, backForwardCacheNotUsed, getAppManifest/getInstallabilityErrors, captureSnapshot (MHTML, "save the page as data"), getAnnotatedPageContent (experimental, reads the page for agents; evaluate against the composite snapshot), startScreencast/startScreenRecording (Playwright's screencast is used), setInputVisualization (shows clicks in a recording) | A/C |
| DOM | 57/19 | getDocument, resolveNode, describeNode, getBoxModel, getOuterHTML, getTopLayerElements | getContainerForNode | built |
| DOMSnapshot | 4/0 | captureSnapshot | none (the core of capture) | A (built) |
| DOMDebugger | 10/0 | getEventListeners | expose as `listeners` | C |
| DOMStorage / IndexedDB / CacheStorage / Storage | 6, 9, 5, 27 | none | storage digest | A/B/C |
| CSS | 40/6 | enable, getStyleSheetText, getMediaQueries, styleSheetAdded | getMatchedStylesForNode, getInlineStylesForNode, getLayoutPropertiesForNode, startRuleUsageTracking | C/B |
| Accessibility | 8/2 | getPartialAXTree | getFullAXTree, queryAXTree (an independent source, never merged silently: the composite policy keeps conflicts as alternatives) | B/C |
| Audits | 4/1 | enable, issueAdded | checkFormsIssues, getEncodedResponse (image encoding checks, low) | A, C |
| Performance | 4/1 | enable, getMetrics (in `vitals`) | per-step deltas | A |
| PerformanceTimeline | 1/1 | no | layout-shift and LCP events from outside the page | A |
| Tracing | 8/3 | start, end, tracingComplete (full recording) | on-demand `perf.trace` | C |
| Debugger | 34/5 | enable, scriptParsed (listeners) | logpoints, pause-on-exception capture | B/C |
| Profiler | 9/3 | no | precise coverage (dense, low) | B |
| HeapProfiler / Memory | 12/5, 11/0 | no | counters (A), snapshots and diff (C) | A/C |
| Emulation | 48/2 | setEmulatedMedia, setTouchEmulationEnabled | `emulate` (CPU rate, vision deficiency, timezone/locale, sensors, idle, device posture, CPU performance override) | C |
| Input | 13/1 | dispatchKeyEvent, insertText, imeSetComposition | none (human tier uses real input) | built |
| Target | 20/7 | getTargetInfo | setAutoAttach (flatten) so Log, Audits and Network cover cross-site iframes and workers | A (completeness) |
| Browser | 21/2 | getWindowForTarget | window state | built |
| Inspector | 2/4 | no | targetCrashed (attention) | A |
| CrashReportContext | 1/0 | no | getEntries on crash | A |
| Security | 5/3 | no | cert errors in attention rows | A |
| Preload | 2/6 | no | speculative-load failures | B |
| Media | 2/5 | no | player errors | B |
| WebAuthn | 13/4 | yes (steps) | `webauthn.*` | C |
| Autofill | 4/1 | no | low | C |
| WebMCP | 4/4 | no | list and call (experimental) | C |
| ServiceWorker | 12/3 | no | digest | C |
| Animation | 10/4 | no | skip | D |
| Overlay (31/6), LayerTree (9/2), HeadlessExperimental (3/0) | | no | draw-in-page or specialist | D |
| Extensions (8), PWA (7), SmartCardEmulation (12/14), BluetoothEmulation (16/3), DeviceAccess, FedCm (7/2), DigitalCredentials (1), Cast (6/2), WebAudio (3/13), BackgroundService, Tethering, FileSystem, FindInPage, SystemInfo, Ads (2), EventBreakpoints, DeviceOrientation, IO (3, used to read the trace), Schema | | IO yes | out of scope for web testing on Windows plus Chrome; keep reachable through the raw `cdp` op | D |

**What PlayBlocks actually uses is Playwright's own CDP connection.** Playwright enables Network and Fetch on every session it tracks, including sessions from `newCDPSession`, so a second session that also enables Network doubles the Network event traffic (cheap for typical pages, but measure on a heavy page) and a session that enables Fetch would collide with `page.route`. Prefer Playwright's events and API where they already carry the data (`request.timing()`, `response.securityDetails()`, `serverAddr()`), and open one long-lived extra session per page (not one per call as `cdp` does today) for the rest. A raw CDP library on top (Puppeteer) would be a second connection to the same browser for no gain; `puppeteer-core` stays only for attaching Lighthouse.

## 6. WebDriver BiDi

| Module | Commands and events (editor's draft) | What it would give PlayBlocks | Decision |
| --- | --- | --- | --- |
| session | new, end, status, subscribe, unsubscribe | Event subscriptions with filters (Phase 66 builds its own over the hub) | n/a |
| browsingContext | activate, captureScreenshot, close, create, getTree, handleUserPrompt, locateNodes (CSS, XPath, inner text, **accessibility**), navigate, print, reload, setBypassCSP, setViewport, startScreencast/stopScreencast, traverseHistory; events for navigation, load, fragment, history, downloads, user prompts | locateNodes with the accessibility locator and closed shadow trees (used on Firefox in the compendium) | D on Chrome (DOMSnapshot plus Playwright already do it) |
| script | evaluate, callFunction, addPreloadScript, getRealms, disown, channels, realm events | Isolated realms | D (Playwright and Runtime cover it) |
| network | addIntercept, continueRequest/Response/WithAuth, failRequest, provideResponse, setCacheBehavior, setExtraHeaders, **addDataCollector, getData, disownData, removeDataCollector** (response bodies kept across navigations; Chrome 140), beforeRequestSent, responseStarted, responseCompleted, fetchError, authRequired | Bodies and interception in a cross-browser form | D on Chrome: CDP has the same plus more (initiator, ExtraInfo, timing) |
| emulation | setGeolocationOverride, setLocaleOverride, setTimezoneOverride, setScreenOrientationOverride, setScreenSettingsOverride, setUserAgentOverride, setMediaFeaturesOverride, setForcedColorsModeThemeOverride, setScriptingEnabled, setTouchOverride, setViewportMetaOverride, setScrollbarTypeOverride, setTextLayoutModeOverride, **setNetworkConditions** (Chrome 143) | A portable `emulate` | D now; the `emulate` op can put a BiDi backend behind the same parameters if Firefox sessions arrive |
| input | performActions, releaseActions, setFiles; fileDialogOpened | Real input | built another way (Windows driver, Playwright) |
| storage | getCookies, setCookie, deleteCookies | Cookies | D (Playwright) |
| log | entryAdded | Console and JS errors | D (built) |
| browser | createUserContext, getUserContexts, removeUserContext, getClientWindows, setClientWindowState, setDownloadBehavior, close | Isolated contexts | D |
| webExtension | install, uninstall | | D (security) |
| permissions, speculation, bluetooth, userAgentClientHints | separate small modules | | D |
| BiDi+ (chromium-bidi): `goog:cdp.sendCommand`, `goog:cdp.getSession`, `goog:cdp.resolveRealm`, `goog:browsingContext.getAccessibilityTree`, `goog:cdp` events | A BiDi connection can still reach every CDP domain | | D |
| Agentic proposal (WICG, in incubation; Chromium implements `goog:sessionType: restricted`, `goog:session.requestAccess`, `goog:session.revokeAccess`) | A session carries an access control list: grants of commands and events per top-level page, enforced by the browser, with the user supervising | A browser-enforced version of PlayBlocks' tiers (principle 19) | watch only; if it reaches the spec and stable Chrome, map the input/view tags to grants and offer an optional restricted mode |

**BiDi against CDP for PlayBlocks.** Chromium's BiDi is the chromium-bidi mapper, JavaScript that translates BiDi to CDP (it can run in a tab, through ChromeDriver, or in Puppeteer; the package is already in the lockfile as a dependency of puppeteer-core, Apache-2.0). It is therefore never faster or more capable than CDP on Chrome; its value is one protocol across browsers. Puppeteer's own page says it uses CDP by default for Chrome because BiDi does not yet cover emulations, accessibility, coverage, tracing, metrics, service-worker bypass, response bodies in all cases and more, and throws "unsupported" for them. Every feature this review ranks highest (Tracing and trace insights, Performance counters, Audits, Accessibility, Debugger logpoints and pause capture, heap, coverage, per-request initiators and cookie reasons, CPU throttling) is CDP-only. Playwright's connection is CDP for Chromium. **Decision:** no BiDi for Chrome now; reconsider only when a Firefox or WebKit session is a requirement (the compendium already used raw BiDi `locateNodes` there); the `emulate`, `net.*` and `audit` ops should take typed parameters that a BiDi backend could implement later.

## 7. chrome-devtools-mcp (v1.16.0) against PlayBlocks

It is Google's official MCP server and a CLI with a background daemon (Unix socket or Windows named pipe), built on Puppeteer, with an experimental slim mode (three tools), bundled agent skills, a design-principles page (agent-agnostic, token-optimised, small deterministic blocks, self-healing errors, progressive complexity, **reference over value**), and tool groups. Its 68 tools (14 of them the memory suite behind a flag):

| Group | Tools | PlayBlocks equivalent | Verdict |
| --- | --- | --- | --- |
| Input | click, drag, fill, fill_form, handle_dialog, hover, press_key, type_text, upload_file, click_at (vision flag) | `act`, `step` sentences, human-tier real input, desktop apps, receipts | PlayBlocks better (grammar, real input, desktop, receipts, tiers) |
| Navigation | new_page, select_page, list_pages, close_page, navigate_page, wait_for | sessions, `step`, `wait`, `events.wait` | equal; its page ids with explicit routing for parallel sub-agents (`experimentalPageIdRouting`) is worth a look in Phase 66 |
| Emulation | emulate (replaces all settings per call), resize_page | partial | **match** (`emulate`) |
| Performance | performance_start_trace (with reload and auto-stop), stop_trace, analyze_insight, analyze_custom_track | trace only in failure recording | **match** (`perf.trace`, `perf.insights`); do not copy its CrUX lookup (sends trace URLs to Google) |
| Network | list_network_requests (paged, filter by resource type, preserved over 3 navigations), get_network_request (headers, body to file) | `network`, `watch --kinds net` | **match** the detail call (`net.get`); PlayBlocks already keeps rows across navigations by cursor |
| Debugging | evaluate_script, list/get_console_message (issues and source-mapped stacks), get_css_styles, take_snapshot (a11y tree with uids), take_screenshot, lighthouse_audit (snapshot and navigation; excludes performance; agentic-browsing), screencast, set_logpoints, get_devtools_comments, open_devtools, reveal_in_devtools | `eval`, `logs`, composite `snap`, `screenshot`, `audit`, recordings | **match** `styles`, snapshot-mode and flagged-node `audit`, mapped stacks, `logpoint`; PlayBlocks better on the snapshot (composite, hit tests, pictures, fingerprints) |
| Memory | take_heapsnapshot plus 13 analysis tools | none | **match, smaller** (`mem.diff`) |
| Network mocks | mock_network, remove_network_mock | none | **match** (`net.mock`) |
| Extensions, third-party tools, PWA | install/list/reload/uninstall/trigger extension, list/execute 3p tools, install/launch/uninstall PWA, get_os_app_state | none | skip (security and scope) |
| WebMCP | list_webmcp_tools, execute_webmcp_tool (experimental flag) | none | later, low |
| WebAuthn | configure_webauthn | steps use it | expose later |

**What PlayBlocks already does better:** sentences through a verified grammar, composite snapshots joined to pictures and hit tests, a run record that links script, logs, pictures and entities, search across all of it, baselines and trends (Phase 69), human-mode tiers, desktop apps, efficiency measurement of every reply. **What it does better:** breadth of DevTools panels behind one flag each, trace insights, heap analysis, source-mapped stacks, a published skills directory. **Do not embed it:** a second server with its own Chrome connection duplicates sessions, its usage statistics are on by default (opt out with `--no-usage-statistics` or an environment variable), it checks npm for updates, performance tools may call the CrUX API, and it is a different discovery surface from the layered `ops` index.

## 8. Constraint check, licences, downloads and security flags

| Constraint | Result |
| --- | --- |
| No per-OS binaries | Everything proposed is CDP over the existing Playwright connection plus pure JavaScript on the computer side. Lighthouse and puppeteer-core are JavaScript. OCR (Phase 68) is the only OS-specific piece and is already decided (A5). DuckDB or native heap tools are not proposed. |
| Nothing that triggers security alerts | **Flag:** a Chrome debugging port is how infostealers read cookies (Chrome 136 stopped honouring `--remote-debugging-port` on the default profile for this reason); security tools may alert on a loopback port. Rules: never open one on a person's own profile; open one on a session browser only when asked (`session start --devtools`, name open), on 127.0.0.1, random port, own temporary profile; document it. The existing audit Chromium already does this for the audit's lifetime. An attach to a person's own signed-in Chrome should use Chrome 144's per-session consent toggle (chrome://inspect remote debugging with an Allow prompt), never the flag. Pause-on-exception, logpoints, heap snapshots and tracing use the debugger on a Playwright-launched browser, with no extra port. No extension installs. |
| Node.js libraries only | No new dependency for any top-12 item. Source maps use Node's `node:module` `SourceMap`. Trace analysis uses `@paulirish/trace_engine` (installed). Heap parsing is a streaming JSON reader in Node. |
| Licences (runtime: MIT, Apache-2.0, BSD, ISC, BlueOak, 0BSD) | From `package-lock.json`: lighthouse 13.7.0 Apache-2.0; puppeteer-core 26.0.0 Apache-2.0; @paulirish/trace_engine 0.0.70 BSD-3-Clause; devtools-protocol BSD-3-Clause; chromium-bidi Apache-2.0 (transitive); axe-core 4.14.1 **MPL-2.0** (already a named exception approved by Dan, 2026-12-03; it ships with Lighthouse). Lighthouse's other direct dependencies read from its package.json (chrome-launcher, csp_evaluator, third-party-web, speedline-core, robots-parser, js-library-detector, lighthouse-stack-packs, configstore, tldts-icann) are MIT, Apache-2.0 or BSD-2 per the lockfile. chrome-devtools-mcp is BSD-3-Clause (not proposed as a dependency). Re-run `npm run check:licenses` after any Lighthouse bump. |
| Node version | **Flag:** lighthouse 13.7.0 and 13.8.0 declare Node 22.19 or later; `package.json` and `AGENTS.md` say 22.18. npm only warns, so this works until Lighthouse uses a 22.19 feature. Raise the engine to 22.19 or pin Lighthouse; Dan's call. |
| Downloads | None needed. Lighthouse and the trace engine ship in the package. Source maps and Lighthouse's robots.txt and llms.txt audits fetch from the page's own origin. Chrome comes from the machine (PlayBlocks prefers installed Chrome or Edge). Lighthouse matches its emulated user agent to the host browser's version (13.0 changelog), so nothing extra is fetched. |
| Telemetry | I found no usage reporting on Lighthouse's Node-API path (its changelog mentions Sentry, which is opt-in error reporting in the CLI; recheck on each bump). chrome-devtools-mcp does report by default (section 7). |
| Secrets | Bodies, headers, cookies and storage values are redacted by the existing redaction rules before they are written; digests store names and hashes only; HAR export drops Cookie, Set-Cookie and Authorization as Chrome does. |
| Principle 17 (Workbench is a tool) | All new ops are Workbench or agent only and passive in a saved script (a harmless stub that is noted once). A saved test that needs throttling or mocking uses Playwright's own API (principle 5). |
| Windows plus Chrome only | Nothing here is tested elsewhere. Chrome-version dependencies: experimental CDP methods must degrade to a clear message. |

## 9. Prioritised recommendations

Ranked by value to an agent per unit of cost and risk. Every op is one `defineOp` with its four tags, listed in `src/cli/catalog.ts`, exposed on the CLI, MCP and Workbench, and described in the layered `ops` index (a new group, name open: `devtools` or by area, so the first-page index stays small; record its bytes before and after). "Name open" means the build may choose the name and records it as a judgment call (A15 onward).

| # | Recommendation (name open) | Tier | Phase | Why now |
| --- | --- | --- | --- | --- |
| 1 | **Fix `audit`**: add `--mode navigation\|snapshot\|timespan`; non-http(s) pages (`file:`, `about:blank`) use snapshot mode instead of failing; keep navigation for http(s); add the `agentic-browsing` category (opt-in); return up to N flagged nodes (selector, snippet) per failing audit; a clear "audit the live page" path when the session was started with a debugging port. Progress and cancel come from Phase 66. | C (control, read) | 66 | It is a known defect (the audit's own table: `E_INPUT` on a `file:` page), the fix is small, and Lighthouse's snapshot mode exists for exactly this. |
| 2 | **Persistent CDP session per page with domain subscriptions, plus discovery**: `cdp.subscribe <Domain.event...>`, `cdp.unsubscribe`, events as `watch` rows of kind `cdp` with the usual cursor; `cdp.describe <Domain\|Domain.method>` and `cdp.methods` served from the installed `devtools-protocol` JSON (computer side, so an agent never has to guess a method or its parameters); one long-lived extra session per page replaces one-per-call; experimental methods that are missing give a clear reply. | C | 66 | Phase 66 builds the subscription stream and persistent connection; this is its DevTools face, and it makes the raw `cdp` op usable for anything stateful. |
| 3 | **Network detail**: finished rows carry `dns,conn,tls,ttfb,dl`, protocol, cache or service-worker source, render-blocking, initiator (first frame) and redirect chain; blocked cookies with their reasons become attention flags; `net.get <id>` returns headers (redacted), timing, initiator, and a pointer plus size for the body (bodies kept by content hash up to a cap, dense mode raises it); `net.search <text>` over stored bodies as an adapter into the search core. | A (rows), B (bodies), C | 67 rows and flags, 68 pointers and search | Every "why did this load slowly, fail, or lose my login" question is here, and the data costs about 100 bytes a row. |
| 4 | **DevTools-derived attention flags** (Phase 67's breadcrumbs): crash (`Inspector.targetCrashed`), Issues de-duplicated by code with the node mapped to a ref, blocked cookie reasons, bfcache-not-used reasons, certificate errors, failed preloads (dense), Log violations (dense), CORS and mixed content. Rules are definitions with shipped defaults (principle 22). | A | 67 | The roadmap already plans the breadcrumb mechanism; these are its best sources and cost nothing when nothing happens. |
| 5 | **Per-step counters and a leak signal** in every step record: deltas of `Performance.getMetrics` (script, task, layout, style recalcs, heap, nodes, listeners), `Memory.getDOMCounters`, `Runtime.getHeapUsage`; PerformanceTimeline layout-shift and LCP events from outside the page; baseline and trend in the index. | A | 66 or 67 (capture), 69 (trend) | A rising node or listener count over a run is the cheapest leak detector there is, and the trend machinery arrives in Phase 69. |
| 6 | **Trace and insights on demand**: `perf.trace start\|stop` reusing the failure recording's CDP Tracing code; `perf.insights` (top five insights as a small table, details by name) computed with the trace engine on the computer side; raw trace saved and returned as a path. | C (B for the ring) | 68, trend in 69 | It is the DevTools Performance panel as one cheap call; the engine is already a dependency. |
| 7 | **`emulate`**: one call sets colour scheme, reduced motion, contrast, forced colours, vision deficiency, viewport and DPR, mobile and touch, user agent, geolocation, timezone, locale, offline, extra headers, CPU and network throttling; Playwright's API first, CDP for the rest; says what it replaced; `--reset`. Pair it with `snap.diff` and `batch` ("emulate dark, then what changed"). | C (control, write) | 68 | Cheap, high-value for responsive, theme and slow-network checks; chrome-devtools-mcp has it. |
| 8 | **`state.digest` and `state.diff`**: names and hashes only of cookies, local and session storage, IndexedDB, Cache Storage, service workers, with quota; per step in dense mode; start-of-test emptiness check. | A (test start and end), B (per step), C | 67 or the final step | It is the missing rung of the leak-tracing protocol the roadmap's final step requires, and it proves principle 15 (every test starts clean). |
| 9 | **`styles <ref>`** (matched rules, overridden declarations, `var()` values, layer/container/scope wrappers, layout properties) and **`listeners <ref>`** (event listeners, code exists). Hand the result to `find.explain` so "why is it hidden or covered" is one call. | C | 68 | The one Elements capability agents lack; the output is small and bounded. |
| 10 | **Console and error enrichment**: structured argument previews; first frame source-mapped through `node:module` `SourceMap` for errors; async stack depth in dense; and, in dense mode, **pause-on-uncaught-exception capture of local values**, attached to the error row. | A (frame), B (values) | 67, dense capture 70 | The values at the throw are what neither the stack nor the message gives. |
| 11 | **`net.mock\|block\|throttle\|rules\|clear`** over Playwright's route and `Network.emulateNetworkConditionsByRule`; rules live in the session host (not in records) and show in the step receipt; one owner of interception (Playwright) so nothing fights. | C (control, write) | 70 (or 68 with `emulate`) | Reproduce a slow or failing dependency without editing the app. |
| 12 | **Completeness**: attach Log and Audits to out-of-process iframes and workers with `Target.setAutoAttach` (flatten) so their issues and violations are not missed; EventSource frames; WebSocket frame size as a setting. | A | 66 | A silent gap in normal-mode capture (to verify first with a cross-site iframe page). |
| 13 | `logpoint.set\|list\|drop` (Debugger breakpoint with a logging condition; rows into `watch`). | C, B | 70 | Read a variable without editing or pausing. |
| 14 | `mem.snapshot`, `mem.diff`, `mem.counters` (heap snapshot, streamed analysis on the computer side returning top growing classes, detached nodes, top retainers; forced GC option). | C | 70 | Leaks beyond what counters show; heavy, so after the cheap signal (5). |
| 15 | `export.har` beside `export.otel`, sanitised like Chrome 130's default. | C | 69 | Interop; free once the rows are richer (3). |
| 16 | Full accessibility tree as an independent composite source (`ax-cdp`), dense; `ax.query` op. | B, C | 68 | Cross-check of role and name; conflicts kept as alternatives under the existing merge policy. |
| 17 | `webmcp.list\|call`, Lighthouse agentic category in the audit; `webauthn.*`; `coverage` (opt-in); `animations` flag; Recorder JSON import through the grammar; `eval --pure`. | C / B | 70 | Useful, low urgency or experimental. |

### Acceptance tests (one or two per recommendation; Windows and Chrome, in the style of the existing `*.e2e.ts` and `*.test.ts`)

1. `audit` on a `file:` test page with a seeded missing `alt` and an unlabelled input returns scores for accessibility and best practices and at least one flagged node whose selector resolves in `snap`; `--mode navigation` on the same page fails with `E_INPUT` whose `err.cause` names snapshot mode; an http(s) page served by the test's local server still returns performance scores; the `agentic-browsing` category returns a score or a clear "not supported by this Lighthouse" message; cancelling mid-run leaves the session open. Unit test: the mode choice per URL scheme as a table.
2. Subscribe to `Network.requestWillBeSent`, run a `fetch` in the page, see one row of kind `cdp` with a cursor; `events.wait --after <cursor>` returns nothing more; unsubscribe stops rows; two calls to `cdp` no longer open two sessions (count sessions via `Target.getTargets` or a counter); `cdp.describe Network.getResponseBody` lists its parameters and result; a misspelled method returns candidates; an experimental method absent from an older Chrome returns a clear reply.
3. A page that fetches a gzipped JSON, an image from cache and a redirected URL: finished rows carry the timing fields, protocol, `via: cache` and the redirect chain; `net.get` returns redacted headers and a body pointer of the right size; `net.search` finds a value from the body and names the request; a response with a blocked SameSite cookie yields an attention flag with the reason; row growth is under 150 bytes (measured).
4. Pages that (a) throw uncaught, (b) load a mixed-content image, (c) set a cookie the browser rejects, (d) crash via `chrome://crash` equivalent or `Page.crash` (test only), (e) go back and fail bfcache: the next reply carries one breadcrumb each, none repeated; `--fields` drops them; a project override definition changes which raise a flag.
5. Ten steps on a page that appends nodes and listeners each step: step records carry the deltas; the growth is flagged; `runs.trend` shows it; per-step capture cost is under 5 ms (measured); a page with PerformanceTimeline unsupported falls back with a note.
6. `perf.trace` around a page with a deliberate 300 ms blocking script returns a summary table naming that script's long task in at most five insights and under 2 KB; the trace path exists and `records_open --perf` can read it.
7. `emulate --color-scheme dark` then `snap.diff` shows a changed colour; `--reset` restores the first snapshot exactly; `--viewport 390x844x3,mobile,touch` changes the layout; the reply lists what it replaced; Slow 4G makes a timed fetch slower by at least the expected factor.
8. A test that sets a cookie, a local key and an IndexedDB record; `state.digest` shows names, sizes and hashes but no values (grep the output); the next test's start digest is empty; `state.diff` names the three leaks.
9. On a page with an overridden rule and a custom property, `styles` returns the winning declaration, marks the losing one overridden and resolves the variable, in under 2 KB; `listeners` names the click handler's script and line.
10. A page with a source map and a throwing handler: the error row's first frame names the original file and line; in dense mode the row carries the local variable values captured at the throw and the page resumes (a following click works).
11. `net.mock` a route to a 500 and the page's fetch fails; `net.throttle` makes it slow; `net.clear` restores; a Playwright `page.route` in a test step on the same page still works (no collision).
12. A cross-site iframe that logs a violation or issue shows up in the watch stream (the test fails first, proving the gap), after `Target.setAutoAttach` it passes.
13 to 17: each gets a unit test on a plain input and one e2e; costs recorded in the audit file under "Agent control build".

### Where they fit in the roadmap, in one line each

- Phase 66: 1, 2, 12, and the capture half of 5.
- Phase 67: 3 (rows and flags), 4, 8 (if the final step is too late), 10 (frames).
- Phase 68: 3 (pointers and search), 6, 7, 9, 16.
- Phase 69: 5 (trend), 15, 6 (insight trends in the index).
- Final step: the leak-tracing protocol uses 8 and 5; the tool map lists the `devtools` group in its layers (see, compare, control).
- New Phase 70 (name open): 10 (dense values), 11, 13, 14, 17.

### The dense capture set (name open) in one place

Normal: rows of 3, flags of 4, counters of 5, Issues and console of 10 (frame only), state digest at test start and end of 8.
Dense adds: Network bodies up to a cap and EventSource frames; async stack depth; pause-on-exception values; Log violations; Preload and Reporting events; Media errors; per-step state digest; full accessibility tree at failure; INP breakdown and LoAF (page tier, so declared as such in the step's tier record); the existing `diagnosis: full` trace ring and screen. Coverage, heap snapshots and logpoints stay explicit ops (cost or side effects), not part of any set.

## 10. Skips and why

| Skipped | Reason |
| --- | --- |
| BiDi for Chrome | Translation layer over CDP; the high-value features are CDP-only; revisit for other browsers (section 6). |
| Fetch domain directly | Playwright already owns interception; a second owner collides. |
| Pausing breakpoints, DOM breakpoints, step debugging | A paused page hangs a run; logpoints and exception capture cover the need. |
| Overlay (paint flashing, layout-shift regions, FPS meter, layer borders) and Layers | Draw aids for a person; PlayBlocks has the same facts as data. |
| Animations panel, Changes panel, CSS editors (@container, @function, masonry), adorners other than the top layer | Authoring or visual aids. |
| AI assistance, code suggestions, DevTools comments, open/reveal in DevTools | Cloud model sending page data to Google, or duplicates the Workbench chat. |
| Extensions install, third-party page tools, PWA install | Security alerts and scope. |
| Recorder as a capture source | No protocol surface; PlayBlocks records input itself (an importer is optional, low). |
| Live expressions | `eval` with `batch` covers it. |
| Chrome's CrUX lookups, usage statistics | External calls; do not copy. |
| Device-bound sessions, FedCM, digital credentials, smart card, Bluetooth, WebAudio, cast, sensors beyond `emulate` | Not needed for Windows web testing; still reachable with raw `cdp`. |
| DuckDB, native analysers | Already excluded (A13). |

## 11. Open points and assumptions

- **Not measured.** All costs are estimates. Each adopted item must record its before and after in the audit file.
- **Newest DevTools (153 to about 160) not read.** Lighthouse's changelog says 13.8 ships in Chrome 161, so Chrome is near 160 now; anything added in the last three or four releases (for example further DevTools-for-agents tools) is missed here. Re-run the `new-in-devtools` fetch when the posts are reachable.
- **Experimental protocol surface.** PerformanceTimeline event types, `emulateNetworkConditionsByRule`, `Page.getAnnotatedPageContent`, the WebMCP domain and the Accessibility full-tree commands are marked experimental; each needs a presence check and a degraded reply.
- **To verify in code before building:** whether Playwright's extra CDP sessions see Log and Audits events from cross-site iframes and workers (recommendation 12); whether a debugging port can be added to agent sessions without changing Playwright's pipe transport (`--remote-debugging-port` plus the pipe works in Chrome, as the audit browser and the Workbench runs already do); how a second Network-enabled session affects a heavy page (measure).
- **Source of the `file:` finding.** The repository's audit measured `E_INPUT` on a `file:` page and says Lighthouse takes http(s) only; a chrome-devtools-mcp issue reports the same failure (INVALID_URL) in default mode and the working snapshot mode, which agrees. I did not run Lighthouse here.
- **Judgment calls this implies for the build** (to record as A15 onward if accepted): audit modes and the opt-in port; one long-lived extra CDP session per page; no Fetch domain; no BiDi on Chrome; no embedding of chrome-devtools-mcp; the Node engine bump.

## Appendix: sources read

- developer.chrome.com/blog/new-in-devtools-139 to 152 (Chrome 152: 2026-08-25); /docs/devtools/whats-new; /blog/remote-debugging-port (2025-03-17); DevTools for agents posts inside the releases.
- github.com/ChromeDevTools/devtools-protocol (json/browser_protocol.json, json/js_protocol.json, version 0.0.1770789).
- github.com/ChromeDevTools/chrome-devtools-mcp (README, docs/tool-reference.md, docs/cli.md, docs/design-principles.md, docs/slim-tool-reference.md, package.json, LICENSE).
- github.com/GoogleChrome/lighthouse (package.json 13.8.0, changelog.md, docs/user-flows.md, release v13.2.0).
- w3c.github.io/webdriver-bidi (editor's draft), github.com/GoogleChromeLabs/chromium-bidi (README), github.com/WICG/agentic-webdriver-bidi (README), pptr.dev/webdriver-bidi.
- Search results used for: the Chrome 136 remote-debugging change, the Chrome 144 auto-connect toggle, HAR sanitising since Chrome 130, BiDi network data collectors since Chrome 140, Lighthouse's http(s)-only navigation mode and working snapshot mode on `file:` pages, Playwright's CDP network manager behaviour.
- PlayBlocks: `AGENTS.md`, `guide/README.md`, `guide/debugging.md`, the 2026-12-14 roadmap, synthesis, judgment calls and efficiency audit, `docs/research/composite-compendium.md`, `package.json`, `package-lock.json`, and the source files named in section 2.

