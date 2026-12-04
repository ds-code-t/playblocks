# DevTools for agents: what helps an agent see, and what PlayBlocks does with it

Research for Dan's request of 2026-12-03 (voice, 15:58): an efficient listing of tools for agents,
fast two-way calls, and DevTools (network, console, Lighthouse and newer panels) as a listener for
changes, mutations and input, with deep logs when an agent wants to focus.

## What others ship

- **Chrome DevTools MCP** (the DevTools team's own server) turns the panels into tools: navigation,
  input, emulation (colour scheme, CPU and network throttling, geolocation, viewport), performance
  (start and stop a trace, analyse an insight, memory snapshot), network (list, get one request),
  and debugging (evaluate script, console messages with source-mapped stacks, Lighthouse audit,
  screenshot, accessibility snapshot). Its value is the summary: a trace is parsed into a few
  insights (LCP, total blocking time) instead of a raw dump. It lets a client switch whole tool
  categories off (`--categoryPerformance=false`, ...). A recent review counted 33 tools, about
  6.7k tokens of definitions; Playwright MCP about 25 tools, 3.9k tokens.
  Sources: developer.chrome.com/blog/chrome-devtools-mcp; github.com/ChromeDevTools/chrome-devtools-mcp
  (README); addyosmani.com/blog/devtools-mcp; hyscaler.com/insights/chrome-devtools-mcp-tutorial.
- **Lighthouse user flows** (Lighthouse 10+): navigation (a cold or warm load), timespan (an
  arbitrary period with interactions, e.g. layout shift during a SPA transition) and snapshot (the
  page as it is) modes, scriptable with a running browser. Sources: web.dev/articles/lighthouse-user-flows;
  github.com/GoogleChrome/lighthouse/blob/main/docs/user-flows.md.
- **The DevTools Protocol** domains that matter for listening: Log (violations, interventions,
  deprecations), Audits (the Issues panel: CORS, mixed content, cookies, forms), DOMDebugger
  (breakpoints on DOM changes and events; event listeners of a node), Performance (counters),
  Tracing (traces), Network (bodies, timing). Source: chromedevtools.github.io/devtools-protocol.

## What PlayBlocks has now

- **One watch stream** per page (`watch`): console, page errors, network (with fetch/XHR bodies,
  masked), web sockets, dialogs, downloads, navigations, pop-ups, the person's input, DOM mutations
  (batched), Chromium's Log domain, and now **page issues** from the Audits domain (CORS with its
  reason, mixed content, cookies, quirks mode). Filter by kind, level, text, time.
- **`vitals`** (new): load timings, FCP, LCP, CLS, INP so far, long tasks, DOM size, and the
  Performance domain's counters (JS heap, listeners, layouts, style recalcs, script and task time),
  in one short reply.
- **`cdp`** and **`eval`** for anything lower level; **`diagnose`** for a failed step.
- **The tool listing** (new): 43 core tools plus a generic `op` tool by default, about 4.4k tokens
  instead of 150 tools and 13.5k; `ops` lists the rest and `op` runs any of them. `PLAYBLOCKS_MCP_TOOLS=all`
  lists everything. The server's instructions say how to work in seven lines, and `agents_guide`
  gives the full guide (also written into a project's AGENTS.md with `playblocks agents guide --write`).

## Measured (2026-12-03, cloud Linux, in-process)

| Hand-off | Time |
| --- | --- |
| Workbench and a browser session start | 0.43 s |
| MCP server start to initialize reply | 0.35 s; tools/list 2 ms |
| CLI call to a running host (snap, find) | 60 to 100 ms (each CLI call starts Node: about 0.39 s cold) |
| Walkthrough call returns / first step on the page | 38 ms / 61 ms |
| Person clicks or types, next step shown | 80 to 130 ms |
| Last step done, agent told | 45 ms |
| Chat sent, shown on the page | 24 ms |
| Question asked, shown on the page | 18 ms |

The hand-offs themselves are quick. What felt sluggish on Dan's PC is more likely start-up there
(the app window, Chrome, Windows process start, the PowerShell-driven agent calls) and the agent's
own thinking between calls. Worth checking on Windows next: a timed run of the same role-play
(`src/workbench/channel.e2e.ts` style), and an MCP connection instead of CLI calls, which saves the
Node start on every call.

## Next, by value

1. A Lighthouse snapshot or timespan around a test step (`lighthouse` would be a new dependency,
   Apache-2.0: allowed, but Dan approves new dependencies).
2. A trace summary (Tracing domain) for one step: what blocked the main thread while it ran.
3. Event listeners of an element (DOMDebugger.getEventListeners) in `find_explain`, to answer
   "why doesn't clicking this do anything?".
4. Tool categories for the MCP server, like DevTools MCP's flags, if an agent wants an even smaller list.
