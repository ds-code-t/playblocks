# agent

Agent operations over live sessions: `session start|stop|list`, `open`, `snap`, `find`, `act`, `reveal`, `wait`, `screenshot` (human tier, usable in human mode), and `eval`, `cdp`, `network`, `logs` (control tier, full access only). Operations marked `host: session` run where sessions live: the CLI forwards them to a local session host (`playblocks host serve`, started on demand, 127.0.0.1 with a token in `.playblocks/host.json`; `playblocks host stop` asks it to stop its sessions and exit, and waits until it has; see below); MCP and the Workbench hold sessions in their own process (the Workbench is then the session host for the CLI in its folder, with the same `/health` and `/stop`).

`act` and `reveal` accept a ref from the latest `snap`, or any query (`the "Save" Button`, `role=button[name="Save"]`, `css=...`). Reachable elements are revealed first, the way a person would.

`snap.diff --from <id> --to <id>`, or `snap.diff --since <id>`, compares two outlines and returns only the lines that appeared, changed, vanished or moved (same role and name, new ref). An id is a session snapshot (`s1-3`), a pointer (`snap:s1-3` or `snap:s1-3/n12`) or a snapshot file. `--since` compares that snapshot with a fresh one and stays opt-in. `--node` keeps the lines that mention that ref or `fp:<value>`. When the most common recorded background changes, the diff starts with one `~ colour` line. The comparison itself is `diffOutlines` in `src/snapshot/`, which takes two outline texts and nothing else.

Each outline line ends with `fp:<12 hex>`. `act` and `find` accept it. Zero matches is `E_NOT_FOUND`. Two matches is `E_INPUT` on `act` (the cause says the fingerprint may be shared); `find` returns every match.

`screenshot.diff <png> now` reports the percent changed, whether it is a shift or a new region, and the boxes. One side is a png path and the other is the live screen (`now`, or omitted). Both live is `E_INPUT`. `--box x,y,w,h` limits the region. No picture is returned. `screenshot --marks` draws numbers on the controls and returns the file plus `{n, ref, box}`. `--marks` with `--of` is `E_INPUT`.

`net.get <id>` returns the redacted headers, timing and a `body:<hash>` pointer (or a note that the body was not stored). Never the text. Bodies are kept up to 256 KB, or 4 MB after `session start --dense`. `net.search "<words>"` searches the stored redacted text and returns at most eight lines. `perf.trace start|stop` writes `.playblocks/traces/<id>-<time>.json.gz`. `perf.insights` returns at most five lines. `emulate` replaces the named settings and says what it replaced; `--reset` restores the defaults. `styles <ref>` is the winning cascade. `listeners <ref>` lists handlers. `ax.query` asks Chrome's accessibility tree; `--full` writes the tree and returns a count.

`step` adds one receipt line on success: `receipt ref=n12 box=x,y,w,h changed=true`. The ref and box are the element the sentence acted on. `changed` is whether the outline after that action differs from the outline that found the element. `--receipt false` leaves the line off and skips that extra snapshot. The same reply adds `counters`: the change in Chrome's node, listener, document and heap counts, plus layout and script time when the Performance domain has them, a `flag` when the page grew, and `ms` for the reads themselves. `--counters false` skips the read. The first step pays to enable the domain (measured once at 8 ms); later steps were 2 ms.

A session reply may include `attention`: at most four pointers (`watch:<seq>`) to what happened since the last call (a page error, a failed request, a dialog, a navigation, a new window, a crash, a blocked cookie, CORS, mixed content, a certificate error, a page that could not use the back-forward cache). A flag is not repeated. `--fields` that does not list attention drops it, and so does a budget the flags would break. The rules ship in `src/agent/attention.ts`; a project turns one off with `.playblocks/attention.json` (`{ "rules": [{ "id": "dialog", "on": false }] }`). Violation and preload flags ship off.

`view.set <name> "<step sentence>"` checks the sentence with the grammar and stores it on the session. `snap --view`, `watch --view` and `events.wait --view` resolve it when they run: the element is the one the reading names. `view.list` and `view.drop` manage them.

`state.digest` returns names, sizes and hashes of cookies, local and session storage, IndexedDB, caches and service workers. `state.diff` compares that with an empty page, or with `--baseline` set to an earlier digest. Values are not in the reply.

`cdp <Domain.method> --params '{...}'` sends one command on a session kept for the page (`cdp.sessions` stays at 1). `cdp.subscribe Network.requestWillBeSent` (comma-separated names) listens; each event is a `watch` row of kind `cdp`. `cdp.unsubscribe` stops the named events, or all of them. `cdp.describe Network.getResponseBody` and `cdp.methods Network` read the protocol JSON shipped with the installed Playwright, so a misspelled method comes back with candidates. A new row is also published on the hub topic `watch`. `events.wait` stays the person topic; the cursor for "nothing more" is `watch --since <seq>`.

`audit` scores the session page (performance, accessibility, best-practices, seo). `file:` and `about:blank` use snapshot mode. `--mode navigation` on those pages fails and the cause names snapshot mode. `--mode timespan --ms 1000` records a short stretch. `--live` audits the page that is already open, and needs `session start --debug-port` (loopback, a free port, Playwright's temporary profile). `--nodes 5` caps the flagged nodes. `agentic-browsing` is refused on this Lighthouse (12.8.2): the cause says this build does not support it. Cancelling the audit leaves the session open. The browser opened for a snapshot audit is closed; a live audit only disconnects.

`host stop` never signals a process it cannot identify, because a recorded pid or port may belong to another process by now. It sends `POST /stop` with the token. When nothing listens on the port (connection refused), the host is already gone: the reply is `already: true` with `reason: "not-listening"`, the stale `host.json` is removed, and nothing is signalled. When something answers but `/stop` fails (such as an older host without the route), it sends `SIGTERM` only after `GET /health` with the `x-pb-token` header returns this host's `{ host: "playblocks", pid }`. A wrong-token 403 or another pid means the port now belongs to something else, so the file is treated as stale (`already: true`, `reason: "other-process"`); a host that exits between that check and the signal gives `reason: "exited"`; a reply without that identity (a timeout, an error, or an older host's plain `ok`) is refused with `E_STATE` and nothing is signalled. `host.json` is removed only while its `pid` and `port` still match. `/health` without a token stays a plain liveness ping; the CLI reuses a running host only when the token-checked `/health` confirms it.

## One call at a time, cancelling, and starting the host

- Input on one session runs one call at a time (a second `act` waits for the first; it does not interleave with it). Reads (`snap`, `find`) and waits are not queued. A queued call whose client has gone away is dropped.
- A call whose client disconnects (Ctrl+C, or an MCP `notifications/cancelled`) is cancelled: the hub aborts it (`OpContext.signal`), and long input such as typing stops between chunks. The session stays open.
- Long operations (`step`, `wait`, `audit`, `watch --wait`, `batch`, `test`, `chat wait`, `events wait`) report progress through `OpContext.progress`. The CLI prints it on stderr with `--progress`. MCP sends `notifications/progress` when the call carries a progress token. The operation does not know which surface is listening.
- `GET /ops` on the host (the host token only) returns each operation's name, host and parameters. A CLI call from source, with a host already running, uses that list and forwards a session operation without loading every module.
- Two CLI calls at once start one hub: starting takes `.playblocks/host.lock`. `host.json` is written whole (renamed into place) and readable by its owner only (0600). A hub that is merely slow to answer is never forgotten.
- Each session keeps its last 50 snapshot files and its last 500 log and network entries; its snapshot files go when it stops.

## Generated pages (`page.publish`)

A page acts as the person in human mode, and its token reaches only what the page declared when it was published:

- ops: by default answering the person's questions and chat (`chat.person`, `chat.answer`, `chat.seen`, `chat.questions`); `--ops a,b` adds more, human-mode ops only;
- event topics: by default `person` and `page.<name>`; `--topics` names others; the Workbench's `gui` topic is never allowed;
- a file a page attaches (`chat.send --file`) must be in the project, and a screenshot it saves goes into `.playblocks/screens`;
- the page's CSP forbids form submission (`form-action 'none'`), alongside the sandbox and `connect-src` limited to the hub.

## Watching the session (Phase 51)

- `watch [--since --kinds --match --level --limit --fields --human --wait <ms>]`: the session's event stream (see `src/watch/`): console, page errors with stacks, network joined by id with status and timing, WebSockets, EventSource, dialogs, downloads, navigation, the person's own input pushed at once, summarised DOM changes, Chromium's own log, and `cdp` rows from `cdp.subscribe`. The reply is one item `{rows, next}`. `next` is the cursor; `--wait` returns as soon as a matching row arrives (`--human --wait 30000` waits for the person). Rows also spill to `.playblocks/watch/<session>-<time>.ndjson`. WebSocket and EventSource text is cut to `frameBytes` (default 200; `session start --frame-bytes`). The full length is `bytes`.
- `diagnose [--since]`: a short plain summary of what went wrong, for an agent.
- Every op accepts `--lines`: the reply as `key=value` lines (one per item or row), smaller than JSON.
