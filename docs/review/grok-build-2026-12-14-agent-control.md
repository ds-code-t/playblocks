STATUS: BLOCKED — the Windows runs are not done: the desktop reruns (G207), the real Phase 69 runs and dogfood round 3 (G212), and the first run of the new Chrome e2e cases. The resumed build (`claude-1214`, Linux, no Windows desktop) built every other open item, and Dan said Grok runs the Windows tests. `letters only` in the menus needs Dan (G213).

Build chats `grokbuild-1214c` (Phases 65 to 70, the final step, dogfood rounds 1 and 2, the Workbench rows; until 7:56 AM MST) and `claude-1214` (the open items, 9:40 to 10:30 AM MST, last section). Roadmap: `docs/proposals/agent-control-roadmap-2026-12-14.md`. Calls A1 to A43 are in the judgment file. Full regression was not run (A14).

## Phase 65: one-call combinations and receipts

Built.

- `snap.diff` compares two outlines and returns only the lines that appeared, changed, vanished or moved. The comparison is `diffOutlines` in `src/snapshot/diff.ts` (plain texts, no session). The operation accepts a session snapshot id (`s1-3`), a pointer (`snap:s1-3` or `snap:s1-3/n12`) or a file. `--since <id>` compares that snapshot with a fresh one.
- `runs.cause <run>` returns the first failing step, the earlier step where the run diverged from the last pass (the same step comparison as `runs.diff`), and the first signal, plus the next call.
- `batch` runs an ordered list of `{op, input}` on the same session. It stops on the first error unless `--onError continue`. A nested batch is refused. The cap is 32 entries. Each entry goes through the same surface filter as a direct call.
- MCP `tools/call` accepts `encoding: "lines"`. `tools/list` documents that argument once. JSON stays the default. The line form is `asLines` in `src/registry/lines.ts`, the same function as the CLI `--lines`.
- A successful `step` adds one receipt line (`ref`, `box`, `changed`). `--receipt false` turns it off and skips the extra snapshot. The extra snapshot runs only when the sentence acted on an element.

Judgment calls: none. A15 is reserved for the Phase 66 choice about a persistent CLI client.

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/snapshot/diff.test.ts`, `src/cli/batch.test.ts`, `src/record-tools/cause.test.ts`, `src/agent/receipt.test.ts`, `src/agent/snapdiff.test.ts`, `src/mcp/mcp.test.ts`, `src/cli/cli.test.ts`, `src/cli/agentguide.test.ts` | pass |
| `node --test src/agent/snapdiff.e2e.ts` (Chrome, local page: snap, step, snap.diff) | pass (2.9 s) |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept (no grammar change) |
| `npm run test:unit` | pass (second full run; the first failed on the two rows below and on `timeline.test.ts`, which passed when run again and in the second full run) |
| `src/steps/causes.test.ts`, `src/cli/coverage.test.ts` | pass after the batch causes were worded with "may" and the `runs.cause` test names the operation |
| `npm run check` | not green. `typecheck` passes. `check:licenses` passes. `lint` fails with 7 errors in files this session did not change (`src/driver-windows/notepad.e2e.ts`, `src/snapshot/outline.ts`, `src/steps/migrate.ts`, `src/steps/ondriver.ts`, `src/steps/ondriver.test.ts`). `check:boundaries` fails on `notepad.e2e.ts` importing `steps/lock.ts`. Those files are already on main. The live claim `grammar-core-failures` (grokbuild-1213) covers `src/steps/bind.ts` and `src/steps/run.ts`, so this session left that area alone |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 65".

| Question | Before | After |
| --- | --- | --- |
| Did the step change the page? | 2 calls, 1493 ms, 272 bytes | 1 call, 872 ms, 117 bytes |
| Which lines changed? | 2 snaps, 1495 ms, 394 bytes | 1 call, 747 ms, 138 bytes |
| Why did this run fail? | 3 calls, 2875 ms, 346 bytes | 1 call, 1118 ms, 288 bytes |
| Lines vs JSON | 199 bytes | 161 bytes (about 19%; default stays JSON, A7) |
| `ops` index | 1997 bytes | 2026 bytes (no saving) |

### Commits

- `68630a6a` outline diff core
- `b96910e0` shared key=value reply form
- `760732c5` `snap.diff`
- `c28f8efe` step receipt
- `3e83e4bc` `runs.cause`
- `279b4ac2` `batch`
- `2c3c0f6b` MCP encoding `lines`
- `e5807835` guide, module notes, changelog, audit and this report

## Phase 66: persistent connection

Built. No CLI daemon (A15).

- MCP calls on one connection run at the same time. Each in-flight `tools/call` has its own abort controller. Responses are matched by id.
- Long operations report through `OpContext.progress`: `step`, `wait`, `audit`, `watch --wait`, `batch`, `test`, `chat wait`, `events wait`. The CLI prints the notes on stderr with `--progress`. MCP sends `notifications/progress` when the call includes `_meta.progressToken`. The progress number always increases.
- `notifications/cancelled` aborts that call. The session stays open. A cancelled call gets no JSON-RPC result. Cancelling the HTTP forward settles once (the socket error is not an unhandled rejection).
- `subscriptions/listen` opts that connection in to hub events, with a filter (topic, type, run, session) and a cursor in the reply. A connection that did not opt in is sent nothing. Events published before the listen are not delivered. If the MCP process is not the hub, it reads the host's `/events` stream. `events wait` is unchanged.
- With a host already running and no manifest file, a session CLI call reads `GET /ops` and forwards. It does not load every operation module. `ops` still loads the registry.

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/mcp/persist.test.ts`, `src/mcp/mcp.test.ts`, `src/cli/lazy.test.ts`, `src/cli/progress.test.ts`, `src/agent/host.test.ts`, `src/cli/agentguide.test.ts` | pass (15 tests; the host file's first combined run failed to load on a redeclared name, fixed, then 14 host tests passed) |
| `node --test src/mcp/persist.e2e.ts` (Chrome: progress, cancel, then snap on the same connection) | pass (2.2 s, and 2.6 s after formatting) |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept (no grammar change) |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 66".

| Question | Before | After |
| --- | --- | --- |
| Warm `session list` from source | 652 ms | 132 ms median (128, 132, 134). Node start 50 ms |
| Ten live calls | 1513 ms as ten CLI processes | 192 ms on one MCP connection |
| Five of those calls | 825 ms | 95 ms |
| `ops` index | 2026 bytes | 2026 bytes (no saving) |

### Judgment calls

- A15 (2026-12-14 4:10 AM MST): no persistent CLI or daemon. 132 ms is under 250 ms.

### Commits

- `ef8d806b` progress callback and `raceSignal`
- `9e50daa9` host progress stream, `GET /ops`, cancel settles once
- `c98a933a` long operations report progress and stop when cancelled
- `98e686f3` CLI forwards from the host schema; `--progress`
- `299868d7` MCP concurrent calls, progress, cancel, listen
- `36c7c297` guide, module notes, changelog, audit, A15 and this report
- `3d597108` records the documentation commit (the hashes above are the ones on main after the board rebase)

### DevTools items in Phase 66

Built in the working tree and committed with this section (items 1, 2, 12, and the capture half of 5 from `docs/research/devtools-review-2026-12-14.md`).

- **Item 1.** `audit` of a `file:` or `about:blank` page uses Lighthouse snapshot mode (A21). Lighthouse is pinned at 12.8.2 (A17). `--mode navigation` on those pages is `E_INPUT` and the cause names snapshot mode. `--live` needs `session start --debug-port` (A19). `agentic-browsing` is `E_INPUT` because 12.8.2 does not ship it. Flagged nodes keep a selector, capped at 5. Cancelling leaves the session open. The CLI `--mode` flag stays human or full unless the operation declares its own `mode` (audit, device).
- **Item 2.** `cdp` keeps one session for the page. `cdp.subscribe` writes kind `cdp` on `watch`. `cdp.describe` and `cdp.methods` read the installed protocol and return candidates for a misspelled method. `cdp.sessions` stays at 1 across two evaluates. The cursor is `watch --since` (A22). `events.wait` stays the person topic.
- **Item 12.** A cross-site iframe cookie issue and a cross-site iframe long task are on `watch`. A worker CORS issue is on `watch`. Chrome refuses violation reports on a worker, so that case is not claimed. WebSocket and EventSource text is cut to `frameBytes` (default 200) and `bytes` is the full length.
- **Item 5, capture.** A `step` reply includes the counter change. Ten Add clicks: min 2 ms, median 2 ms, max 8 ms, grew on all ten. The default stays on (A23). `--counters false` turns it off. Writing the same numbers into a saved-test record needs `src/steps/run.ts`, which grokbuild-1213 still claims. That write is not in this phase.

### Tests (DevTools)

| Test | Result |
| --- | --- |
| `node --test` on `src/agent/protocol.test.ts`, `src/agent/counters.test.ts`, `src/steps/audit.test.ts`, `src/agent/receipt.test.ts`, `src/cli/agentguide.test.ts`, `src/cli/cli.test.ts`, `scripts/checks.test.ts` | pass (31) |
| `node --test src/agent/cdp.e2e.ts` (Chrome) | pass (~2.9 s) |
| `node --test src/agent/counters.e2e.ts` (Chrome) | pass (~2.9 s); diagnostic `counter ms min=2 median=2 max=8 grew=10` |
| `node --test src/watch/frames.e2e.ts` (Chrome) | pass (2 tests, ~1.4 s) |
| `node --test src/watch/iframe.e2e.ts` (Chrome) | pass (3 tests, ~2.8 s) |
| `node --test --test-name-pattern file: src/agent/audit.e2e.ts` (Chrome) | pass (6641 ms). The http categories test and the cancel test passed earlier in this phase |
| `npm run check:licenses` | pass (`license check ok`) |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept |
| `npm run check` | not re-run as a whole. The lint and boundary failures named under Phase 65 are unchanged (see item 9 under "Not done") |

### Measurements (DevTools)

Recorded under "Agent control build, phase 66", "DevTools items in the same phase". `ops` grew from 2026 bytes to 2154 bytes (621 ms this run). No saving. Counter median 2 ms keeps the default on.

### Judgment calls (DevTools)

- A17 updated: `npm run check:licenses` passes on the 12.8.2 pin.
- A22 (2026-12-14 4:55 AM MST): `watch --since` is the CDP cursor; iframe long tasks use Playwright's frame session; workers do not support violation reports.
- A23 (same time): counters stay on. Median 2 ms, max 8 ms.
- A24 (same time): `parse-cache-control@1.0.1` is BSD-3-Clause; `LOCKFILE_OMITS` names it because the lockfile is blank.

### Commits (DevTools)

- `a5f04f53` pin Lighthouse at 12.8.2 and record the omitted BSD licence
- `cbecfda8` snapshot audits, one CDP session, frame rows, and step counters
- `b0aee622` document the DevTools capture, the measurements, and calls A22 to A24

## Phase 67: breadcrumbs, windows, queries and views

Built. No new grammar template (A25). Hash `48aca361479a` kept.

- A reply from the session host may add `attention`: at most four pointers (`watch:<seq>`) and a short reason, for rows since the last call. Shipped rules cover a page error, a failed request, an HTTP error, a dialog, a navigation, a popup, a crash, a blocked cookie, CORS, mixed content, a certificate error and a back-forward cache miss. Violation and preload ship off. A project file `.playblocks/attention.json` turns a rule on or off. A flag already shown is not repeated. `--fields` that omits attention leaves it off. A budget that the flags would break drops them and does not mark them shown (A26).
- `runs.window` merges logs, calls, signals, pictures and steps around `failure`, an entry pointer or a time. `--back` moves the window to the first step whose key differs from the last pass. It reads the log and the signal file through the record tools, not by opening screenshots.
- `log.find` and `search.narrow` take `--category` (error, network, console, signal, call, pw), `--from`/`--to` (and the existing `t1000..5000` pointer), and `--sentence`. The sentence is read by the grammar. The match is the step key's hash. A sentence that does not read is `E_INPUT`.
- `view.set`, `view.list` and `view.drop` keep a step sentence on the session. `snap --view`, `watch --view` and `events.wait --view` resolve it when they run. `snap --view` uses the existing element query.
- `state.digest` and `state.diff` return names, sizes and 12-character hashes. Values are hashed in the page. A diff against an empty baseline lists whatever is present.
- A finished network row adds `dns`, `conn`, `tls`, `ttfb`, `dl`, protocol, cache or service-worker source, render-blocking, initiator and up to six redirects. The first frame of a page error is rewritten to the original file when the script is served on loopback and names a source map. A crash and a back-forward cache miss are log rows.

`net.get` and `net.search` are Phase 68. Saved-test counter records still wait on `src/steps/run.ts` (grokbuild-1213's claim).

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/agent/attention.test.ts`, `src/agent/state.test.ts`, `src/agent/views.test.ts`, `src/record-tools/sentence.test.ts`, `src/record-tools/window.test.ts`, `src/watch/timing.test.ts`, `src/watch/sourcemap.test.ts` | pass (12) |
| `node --test src/cli/agentguide.test.ts src/cli/coverage.test.ts` | pass |
| `node --test --test-concurrency=1 --test-force-exit --test-timeout=180000 src/agent/phase67.e2e.ts` (Chrome) | pass (2.3 s): a page error's flag, no repeat, a view that keeps Go and drops Other, a digest that hides the stored value, a stack rewritten to `app.ts`, a finished row whose extra timing JSON is under 150 bytes |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept |
| `npm run check` | not run as a whole. The lint and boundary failures named under Phase 65 are unchanged (see item 9 under "Not done") |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 67".

| Question | Before | After |
| --- | --- | --- |
| `ops` index | 2154 bytes, 621 ms | 2154 bytes, 630 ms (no saving, no byte growth) |
| A view's snap | 230 bytes | 187 bytes (43 bytes on a two-button page; stays opt-in) |
| Isolate a seeded failure | 3 calls, 436 bytes | 1 call, 236 bytes, in a process already loaded. Three fresh processes: not shown |

### Judgment calls

- A25 (2026-12-14 5:25 AM MST): a sentence matches by the grammar's hash. A view is a whole step. No new template.
- A26 (same time): breadcrumbs are attached by the host after `invoke`. A budget that drops them does not mark them shown.

### Commits

- `514d385e` step-sentence queries and `runs.window`
- `77ae7ce0` request timings and source-mapped frames
- `22b5bb03` attention flags, standing views, and the storage digest
- `b4366112` guide, module notes, changelog, audit, A25, A26 and this report
- `b1427e5c` records that documentation commit in this report

## Phase 68: pictures, identity and the live page

Built. `shots.diff --box` was already committed as `9fe3f236`. The rest is in the commits named below.

- `shots.diff --box` and `screenshot.diff` report a percent, a shift or a new region, and boxes. No picture is returned.
- `search.exact --box --min` and `shots.similar --against` score a region by normalized cross-correlation and return boxes and scores.
- `shots.text` reads words and boxes with the Windows OCR engine. Another platform gets `E_UNSUPPORTED`.
- An outline line and the parked-window line end with `fp:<12 hex>`. `act` and `find` accept it. Two matches refuse `act`. `snap --since` stays opt-in (A8): the measurement does not show a token win for making it the default.
- `screenshot --marks` numbers the controls and returns the list.
- A snapshot's picture is `img:<hash>` on `log.find` and `runs.window`.
- `net.get` returns redacted headers and `body:<hash>` (256 KB, or 4 MB after `session start --dense`). `net.search` searches the stored text. `perf.trace` / `perf.insights`, `emulate`, `styles`, `listeners` and `ax.query` read the live page. `ax.query --full` writes the tree and returns a count.
- `ax-cdp` is derived from the DOM (A28). A theme change is one colour line on `snap.diff` (A29).
- No new grammar template. The proof hash stays `48aca361479a`.
- Writing the full accessibility tree into a saved failure record still waits on `src/steps/run.ts` (grokbuild-1213's claim). On-demand `ax.query` does not.

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/snapshot/fp.test.ts`, `src/snapshot/snapshot.test.ts`, `src/snapshot/diff.test.ts`, `src/select/marks.test.ts`, `src/search-core/core.test.ts`, `src/agent/trace.test.ts`, `src/agent/devtools.test.ts`, `src/record-tools/window.test.ts`, `src/records/shots.test.ts`, `src/cli/agentguide.test.ts` | pass (50) |
| `node --test --test-concurrency=1 --test-force-exit --test-timeout=180000 src/agent/phase68.e2e.ts` (Chrome, both tests in one run) | pass (7.8 s): bodies and a redacted secret, fingerprints, marks, `screenshot.diff`, OCR of "Hello"; colour line and reset, viewport 390, slow-4g, styles, listeners, a trace that names `block.js`, `ax.query` and `--full` |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept |
| `npm run check` | not run as a whole. Biome was run on the files this phase edited, except `src/snapshot/outline.ts` (a pre-existing lint failure, not introduced here). The lint and boundary failures named under Phase 65 were not edited |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 68". Before is the Phase 67 after column.

| Question | Before | After |
| --- | --- | --- |
| `ops` index | 2154 bytes, 630 ms | 2155 bytes, 708 ms (one extra byte; the slower wall time is one run) |
| Full snap | 230 bytes | 241 bytes (the fingerprint; not a saving; `snap --since` stays opt-in) |
| A visual question | a PNG of 7252 bytes | `screenshot.diff` 80 bytes, or `shots.text` 95 bytes |
| `net.get` | the body would be in the reply | 385 bytes with a pointer; the HTML is 187 bytes, so a token saving is not shown |

### Judgment calls

- A27 (2026-12-14 6:06 AM MST): response bodies are stored on the computer. The reply is a pointer and a size.
- A28 (same time): `ax-cdp` is derived from the DOM. The full tree is only `ax.query --full`.
- A29 (same time): outline lines end with the fingerprint, and a theme change is one colour line.

### Commits

- `83f299de` a picture diff can be limited to a box and names a shift or a new region
- `04cd1d2b` fingerprints on outline lines, and one colour line when the background changes
- `23c6bbe0` picture matching, OCR, and `img:` pointers on the log
- `9a37c91a` `net.get`, `net.search`, `perf.trace`, `perf.insights`, `emulate`, `styles`, `listeners`, `ax.query`
- `f5746bfd` guide, module notes, changelog, audit, A27 to A29 and this section

## Phase 69: baselines, trends, export and spec alignment

Built.

- `runs.diff --baseline last-pass|golden|rolling:N` compares a run with a known-good one. The default with no `--baseline` is still the last pass, including a history row when no earlier record exists. `runs.baseline set|clear` writes the golden tag on `record.json`. The index does not keep a baseline of its own.
- The script version is 12 hex of the ordered `key|hash|def`. The index column is `script` (schema 6). A rebuild and an incremental update write the same value. When the versions differ, the diff says the baseline is of another definition and names added, removed and changed steps. The commit and `changes.diff` are named on `runs.trend`, not folded into the version (A33).
- Divergence is a longest common subsequence on the step key. The first matched step whose status, error or duration differs is the divergence. A duration counts only past 50 ms and half the shorter step (A30). The older `spans()` lines on `runs.diff` stay, so the template comparison is still there.
- `runs.trend --test <id> --last N` is a short table: result, duration, script version, commit, and what changed between the last pass and the later fail. Rows name the record id, because the short pointer is the same for every run of one test (A33).
- `export.har` writes HAR 1.2 beside the run. Secret headers are `[redacted]`. The body is not copied. `export.otel` writes OTLP-JSON traces and logs for one run (one document) or a launch (a list). A step whose category is `agent` carries `gen_ai.tool.name`. No dependency and no network call.
- MCP negotiates `2026-07-28` first, then `2025-06-18`, `2025-03-26` and `2024-11-05`. On `2026-07-28`, a listen that sends `notifications` is acknowledged first and completes when the stream ends. Older clients still get a cursor. Cancellation was already the spec's stdio shape (A32).

### Not in this phase, and why

DevTools item 5 asked for a trend of per-step counters in the index, and item 6 for insight scores in the index. Those numbers are not on the saved record, and `src/steps/run.ts` is held by grokbuild-1213 (`grammar-core-failures`, not stale). A31 records the wait. The trend that landed uses what the record already stores. No new grammar template. The proof hash stays `48aca361479a`.

A fresh consumer spec was not run. The Calculator records already on disk show the stale-baseline line and a real divergence, and launching Calculator would touch a desktop window. The unit fixture covers golden, rolling, the trend, HAR redaction and OTLP.

### Tests

| Test | Result |
| --- | --- |
| `node --test` on `src/records/diverge.test.ts`, `src/records/export.test.ts`, `src/record-tools/trend.test.ts`, `src/record-tools/cause.test.ts`, `src/mcp/persist.test.ts`, `src/dashboard/dashboard.test.ts` | pass |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept |
| `npm run check` | not run this phase |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 69".

| Question | Before | After |
| --- | --- | --- |
| `ops` index | 2155 bytes, 708 ms | 2156 bytes, 793 ms (no saving) |
| `runs.diff` | no such baseline flag | 179 bytes on the fixture (9 ms); 1342 bytes on the consumer Calculator records (379 ms) |
| `runs.trend` | no such call | 352 bytes on the fixture (5 ms); 1235 bytes on the consumer test (185 ms) |
| Index rebuild | not measured before the column | 733 ms for 399 consumer records |

### Judgment calls

- A30 (2026-12-14 6:33 AM MST): a duration differs only past 50 ms and half the shorter step.
- A31 (same time): no counter or insight-score columns while those numbers are not on the record.
- A32 (same time): MCP `2026-07-28` acknowledges a listen and completes it when the stream ends. Older clients keep the cursor.
- A33 (same time): the script version is the steps. The commit is named beside it. A missing hash is not another script.

### Commits

- `e86770ab` compare runs by step key, and build HAR and OTLP from plain rows
- `fa805ab8` baselines, a trend, and HAR and OTLP export
- `9c201c43` keep each run's script version on the index
- `b80f1b6d` negotiate MCP 2026-07-28 and acknowledge a listen
- `e5c06eab` document baselines, the measurements, and calls A30 to A33

## Phase 70: routes, logpoints, memory and a pure eval

Built.

- `net.mock`, `net.block` and `net.throttle` install a Playwright route on the session page. `net.rules` lists them. `net.clear` removes one id, or all of them, and leaves any other `page.route` in place. A throttle waits and then calls `route.fallback()`, so the next handler still runs. The step receipt adds `routes=` while any of these rules are active.
- `logpoint.set <url> <line> <expr>` sets a breakpoint whose condition is `(console.info(<expr>), false)`. The line counts from 1. `logpoint.list` and `logpoint.drop` manage them. A debugger pause, including one from an uncaught exception, is resumed. Dense mode reads local values first, with a 300 ms cap, and puts them on the page-error row.
- `mem.snapshot` writes `.playblocks/heaps/<session>-<time>.heapsnapshot` and returns the eight largest classes, the detached count and the eight largest retainers. A snapshot over 48 MB is left on disk and not parsed. `mem.counters` reads `JSHeapUsedSize`, `Nodes`, `Documents` and `JSEventListeners`. `--gc` collects garbage first. `mem.diff` compares two class lists, or two snapshot files, and does not need a session.
- `eval --pure` sends the expression to `Runtime.evaluate` with `throwOnSideEffect` and `returnByValue`. A write is `E_STATE`. The ordinary `eval` is unchanged.

### Not in this phase, and why

Item 17's WebMCP, webauthn family, JS coverage, animations flag and Recorder import are not built (A34, 2026-12-14 6:57 AM MST). The agent `step` driver already refuses network sentences (`src/steps/ondriver.ts`, not edited). A saved test's network step still uses `page.route`, and the e2e shows that route still answering after `net.clear`. No new grammar template. The proof hash stays `48aca361479a`. Debugger pause-on-exception does not leave the page paused (A20).

### Tests

| Test | Result |
| --- | --- |
| `node --test src/agent/phase70.test.ts` | pass (7) |
| `node --test --test-concurrency=1 --test-force-exit --test-timeout=180000 src/agent/phase70.e2e.ts` | pass (3). Chrome, headless. The first run failed on `block requests to` because the agent step driver refuses network sentences; the collision check was moved to `page.route` on the same page and the rerun passed |
| `node --test src/cli/agentguide.test.ts` | pass |
| `npm run typecheck` | pass |
| `npm run backbone` | pass, hash `48aca361479a` kept |
| `npm run check` | not run this phase |

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase 70".

| Question | Before | After |
| --- | --- | --- |
| `ops` index | 2156 bytes, 793 ms | 2173 bytes, 730 ms (no saving) |
| `mem.diff` | no such call | 108 bytes, operation `ms` 0 |
| Live snapshot and routes | not separated | the e2e finished in 3595 ms. Reply bytes of the live snapshot were not captured. A saving is not shown |

### Judgment calls

- A34 (2026-12-14 6:57 AM MST): `eval --pure` is built. WebMCP, webauthn, coverage, animations and Recorder import are not.

### Commits

- `d2365732` mock routes, logpoints, a heap summary, and a pure eval
- `c3168b45` document the measurements and call A34

## Final step: discovery, audit and report

Built. No new operation and no new grammar template.

- `guide/tools.md` is the layered map: the `ops` index, look, isolate, see, compare, control, and the devtools group. One line per tool and the call that comes next. `guide/README.md` names the chapter, and `src/cli/agentguide.ts` says the file is that map. `guideChapters()` picks the file up with the others.
- `guide/strategies.md` says which layer to start in and what each layer costs. The strategies that were already there are unchanged.
- `guide/debugging.md` traces a leak: `runs.diff` for the first divergence, `runs.window --back` for that moment, `state.digest`, `state.diff`, signals, entities and the counters for what earlier steps left behind, `step` for the one sentence, then a confirming change and `snap.diff`.
- `AGENTS.md` points at those three chapters. The first page went from 8161 bytes to 8253.
- The efficiency summary of phases 65 to 70, and this step's own before and after, are in the audit.
- `CHANGELOG.md`, `docs/plan.md`, `docs/review/gaps.md` (G199 to G205), a short current state at the top of `docs/handover.md`, and the synthesis status line.

### Tests

| Test | Result |
| --- | --- |
| `node --test src/cli/agentguide.test.ts` | 4 pass, 0 fail |
| `node --test src/cli/gaps.test.ts` | 1 pass, 0 fail |
| `npm run typecheck` | pass |
| `npm run backbone` | pass. 136 templates, 395 words, 2260 states. Hash `48aca361479a` kept |

No new template.

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, summary" and "Agent control build, final step".

| Question | Before | After |
| --- | --- | --- |
| `ops` index | 2173 bytes, 733 ms | 2173 bytes, 734 ms (no saving) |
| First page | 8161 bytes | 8253 bytes (92 more, so the page names `tools`) |

### Judgment calls

None in this step. G199 to G205 record the earlier calls A1, A4, A13, A18, A31 and A34 as gaps.

### Commits

- `14cefa58` the layered tool map, strategies, and leak tracing

## Dogfood

Two rounds through the CLI and MCP, Windows and Chrome, against a page this session served. No product code changed. The loop stops here: round 2 found nothing this chat can change.

Round 1 drove a live session (navigate, a missing button, `find`, click, ensure), saved the sentences with `make.into` and `spec.save`, and checked the file. The live calls succeeded. The saved-file rerun then timed out with no request at the server. That was the harness: `spawnSync` blocked the server's event loop, so Chrome's request was never answered. A plain `chromium.launch` of the same Chrome, and the same file run with the server left on the event loop, both got HTTP 200. The generated spec is `async () =>` with three `pb()` sentences. Requesting the page fixture was tried and is not required.

Round 2 repeated the live isolate, saved `dogfood-round-two.spec.ts`, and reran that file while the server could accept connections. The file passed (1 passed, 0 failed) in 4942 ms. `make.into` refuses to overwrite an existing file (`E_INPUT`, and the cause is present). That is the existing behaviour, and it is not a defect.

The one product defect in the loop is the empty `err.cause` on `E_NOT_FOUND` for a missing control. A35 leaves it while grokbuild-1213 holds the step path.

### Tests

No library test was added. The dogfood file run is the check.

| Run | Result |
| --- | --- |
| Round 1 live CLI and MCP | session start, navigate, find, click, ensure, `make.into`, `spec.open`, `spec.save`, `check` all ok. The missing step returned `E_NOT_FOUND` as expected |
| Round 1 file rerun under `spawnSync` | failed, 0 server hits. Harness, not the product |
| File rerun with the server on the event loop | pass, 4676 ms wall, 1 passed, hits `GET /` and `GET /favicon.ico` |
| Round 2 live path plus `cli test` of the saved spec | pass, 1 passed, 0 failed, 4942 ms |

`npm run typecheck` and `npm run backbone` were not re-run for this record. No source file changed. The final step's proof still stands (hash `48aca361479a`).

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, dogfood". The `ops` index stayed 2173 bytes. A saving is not shown. No opt-in feature became a default.

### Judgment calls

A35. The empty possibleCause stays blocked.

### Commits

- `5d7eaa9d` the dogfood record and A35

## Workbench menus

A one-line group opens as the grammar writer's lines. `spec.open` sets `phrase.shown` from `writeLine` (each member, and the joiner between them). The block draws those labels. They are not fields, so an untouched save keeps the typed sentence: the file still says `Spinner`, and the row says `Loading`. The compare menu is `compareWords()` on `phrases.schema`: `(no adverb)`, `loosely`, `literally`, stored as `normal`, `ignore-case` and `exact`. A label stays only while that word is an adverb in the project's grammar. The verb menu says `set … to` (the key stays `overwrite`) and `set the saved to`. The Phrases menu stays the phrase table. Of 87 template examples, 31 read as sentences, and 162 of 165 phrase examples are not template examples, so that menu was not replaced. No new template. The proof hash stayed `48aca361479a`.

### Tests

| Run | Result |
| --- | --- |
| `node --test src/workbench/held1211.test.ts` | 4 passed |
| `node --test --test-concurrency=1 --test-force-exit --test-timeout=180000 src/workbench/lexrows.e2e.ts` (Chrome) | 5 passed, including the until-then row and the Spinner sentence still in the file |
| `node --test --test-concurrency=1 --test-force-exit --test-timeout=180000 src/workbench/pills.e2e.ts` (Chrome) | 3 passed, including the adverb labels and `set … to` |
| `npm run typecheck` | passed |
| `npm run backbone` | passed, hash `48aca361479a` kept |

`npm run check` was not run. The lint and boundary failures that were on main when the build began were left as they were (item 9 under "Not done").

### Measurements

Recorded in `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, menus". The `ops` index stayed 2173 bytes (774 ms before, 745 ms after, one run each). A saving is not shown. No opt-in feature became a default.

### Judgment calls

A36. Rows and menus use the writer's words. The phrase list stays the phrase table. `precisely`, `numerically` and `letters only` are not offered.

### Commits

- `f3fcbc31` the writer lines on a group row, the compare adverbs, and `set … to`

## Resumed build (`claude-1214`, 2026-12-14 9:40 to 10:30 AM MST)

What was checked first. This chat checked main against the "Not done" list and the code each item touches. It did not re-audit the code of each earlier phase item by item; playblocks-bot had checked each phase's pushed code against its plan at the pause. Differences found against the plan and the earlier reports:

- The `npm run check` failures were 7 lint errors and 1 boundary error in files from `grokbuild-1213` (and `src/snapshot/outline.ts` from Phase 68), as the pause update said.
- The shipped `cert` attention rule could never fire. It looked for the letters `cert` in DevTools issue rows, but a certificate failure is a failed request (`net::ERR_CERT_…`), and `failed-request` came first.
- The empty `err.cause` of A35 came from `queryOne` in `src/snapshot/query.ts`, not from `src/steps/ondriver.ts`.
- A page dialog froze an agent session with no message. The watch listens for dialogs, so Playwright no longer dismisses them, and nothing reported the open one.
- `.playblocks/attention.json` was a definition file in a git-ignored folder.
- Playwright always launches Chrome with `--disable-back-forward-cache`, so the `bfcache` flag may never fire in a PlayBlocks session (the new e2e will tell).

Done, in order (each item claimed and released on the board; calls in the judgment file):

| Item | Commit | Call | Tests run here |
| --- | --- | --- | --- |
| `npm run check` lint and boundary errors | `ea84bf4` | (no call: no rule loosened) | typecheck, lint, boundaries, `migrate`/`ondriver` units |
| Attention rules as definitions, `attention.rules`, cert fixed | `d2fcc20` | A37 | `attention.test.ts` (8), `agentguide.test.ts`, watch units |
| A35 cause; a page dialog as a blocking state, `dialog` | `cc9bcc5` | A38 | `snapshot.test.ts` (22), `dialog.test.ts`, `receipt.test.ts`, `ondriver.test.ts` |
| Composite snapshot as one timeline entry | `3b3255c` | A39 | `window.test.ts` (one hit carries `snap:` and `img:`) |
| Saved-record items: counters, scores, state digest, `ax.json`, `state.clear` | `3455fd7` | A40 | `dashboard.test.ts` (schema 7, rebuild), `watch/state.test.ts`, `records.test.ts`, agent `state`/`counters` units |
| Dense DevTools items, `net.resend`, `audit.forms`, `emulate --sensor` | `6dc8d38` | A41 | `dense.test.ts` |
| Desktop safety: a pre-existing window is never closed; Notepad tests own their window or skip | `7c5d9cb` | A42 | `windows.test.ts` (41) |
| Workbench compare and path menus from the binder's adverbs | `daa9001` | A43 | `held1211.test.ts`, `core.test.ts`, `held-2026-12-11.test.ts`, `apps.test.ts` |

`npm run backbone` after the grammar-adjacent changes: 136 templates, 395 words, 2260 states, no conflict, hash `48aca361479a` kept (no template was added). Typecheck, lint (`biome check src scripts`) and the boundary and licence checks pass. Only the unit tests for the files changed were run (Dan, 9:52 AM MST: targeted tests, no duplicates); the full unit suite was not.

Written, not run (Windows and Chrome, for Grok): `src/agent/attention.e2e.ts` (cert, bfcache, crash, a reason from `attention.json`, a blocking confirm), the new cases in `src/agent/phase67.e2e.ts` (`state.clear`), `src/agent/phase70.e2e.ts` (`net.resend`, `audit.forms`, `emulate --sensor`) and `src/records/records.e2e.ts` (state at start and end). This session runs on Linux, and Dan's rule is Windows and Chrome only, so no browser ran here.

Measurements: the `ops` index is 2,173 bytes before and after (`b927e0f` against `daa9001`); the operations went from 329 to 334 (`attention.rules`, `dialog`, `state.clear`, `net.resend`, `audit.forms`). No live call was timed, because no browser ran here.

## Windows test fixes (`claude-1214b`, 11:05 AM MST)

Grok's Windows and Chrome run found G-1 to G-10. Fixed under A44: G-1 (a step that opens a dialog hung), G-2 (`attention`/`dialog` missing from the groups and the catalog), G-4 (`notepadTitle()` on a clean machine), G-5 (`attention.e2e.ts` split into four tests) and G-8 (text-node fingerprints). G-3 is most likely a stale `dist/`: rerun `records.e2e` after `npm run build`. G-6, G-7, G-9, G-10 and the proposals in that report wait for Dan.

## Proposals built (`claude-1214c`, 11:20 AM MST)

Dan approved the recommended proposals from Grok's report at 11:11 AM MST. Built under A45: 1 (the dialog answer as the grammar's sentence), 2 (`step --diff`), 4 as an opt-in only (`snap --fp none`), 5, 6, 7, 8, 9, 10, 11, and 12 as a guide change. Waiting for Dan: 3 (a smaller MCP default tool list) and a fingerprint default change (4). Not built by decision: 13 (views from a bare description). Unit tests only; the Windows run is Grok's.

## Not done

1. **Desktop reruns** (G207): `45-windows-apps`, `notepad.e2e`, `graft.e2e` and `44-desktop-apps`, once each on Windows. The Notepad tests now skip with a reason when a Notepad window is already open; close it first to run them.
2. **Real Windows runs of Phase 69** (G212): the two-run stale-baseline test and the consumer test run twice, once changed.
3. **Dogfood round 3** (G212): the Windows desktop and the Workbench UI through the CLI and MCP, a test built from live sentences and saved with `spec.save`, a failure isolated on the live session, fresh metrics, repeated until a round finds nothing.
4. **Reruns on Windows after `npm run build`:** `attention.e2e` (four tests now; the bfcache one may fail as A37 foresaw), `records.e2e` (G-3), and `notepad.e2e` with the G207 desktop reruns.
5. **`letters only` in the menus** (G213, needs Dan): it has no adverb in the grammar.
6. **Dan decided proposals 3 and 4 on the voice call (A46):** the smaller MCP list is built; fingerprints stay on by default.
7. **A Windows run of the A45 changes**: the armed dialog sentence on a live page, `step --diff`, `batch` word lists, `--help`, lines mode, `ops` through a host, `watch` `dt`, `screenshot.diff` with no argument, `snap --fp none`.

Also not done, by decision (call numbers in the judgment file): the MCP SDK (A1), `chrome-devtools-mcp` (A18), a CLI daemon (A15), BiDi (A16), pausing breakpoints (A20), DuckDB and Parquet (A13), WebMCP, a `webauthn` family, JS coverage, an animations flag and Recorder import (A34), the Lighthouse `agentic-browsing` category (refused on the pinned 12.8.2). Not run: the full regression (A14) and its per-part timings.

Test integrity (checked 2026-12-14 against commits since 9 PM on 2026-12-13): no test was skipped or deleted. Edits that changed an existing check, for Dan to review: the letters-only check removed in `examples/consumer/tests/3-checks-and-lists.spec.ts` (`0c26b53f`, older wording with no template); expectations changed to match locked or held rules in `52-tense`, `15-repeat-and-waits` and `36-lists-and-conditions` (`a3e88d49`); ledger sentences replaced by API calls in `src/steps/runlevel.e2e.ts` (`0c26b53f`); a regex loosened in `src/driver-windows/windows.test.ts` (five stronger assertions added beside it); Phase 68 changed two tests to require `fp:` and a protocol test was renamed for 2026-07-28.
