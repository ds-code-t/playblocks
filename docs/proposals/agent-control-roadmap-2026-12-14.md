# Agent-control roadmap (2026-12-14)

Phases 65 to 70 and a final step. Written by the PlayBlocks bot on 2026-12-14 for an unattended build, from Dan's word "Make your own judgment calls and implement everything fully with no excuses" and his priority of 1:26 AM MST: direct, dynamic agent control through the Workbench, MCP and CLI is the top and only build priority.

**Status (2026-12-14, 9:20 AM MST): paused.** Built on main: Phases 65 to 70, the final step, two dogfood rounds and the Workbench rows (calls A1 to A36; commits and measurements in `docs/review/grok-build-2026-12-14-agent-control.md`). Not done: attention rules as overridable definitions, the saved-record counter, score and accessibility-tree items, A35, dialogs as a blocking state, snapshot entries on the timeline, the remaining dense DevTools items, the desktop safety changes and reruns, the real Windows runs of Phase 69, dogfood round 3, `npm run check` green and the missing menu adverbs. The list, with sources, is in `docs/handover.md` ("What's next") and `docs/review/gaps.md` (G204, G206 to G213).

Read with:

- `docs/research/agent-control-synthesis-2026-12-14.md`: the current state, the five Grok proposals, the four Expert findings, Dan's additions (a) to (f), his hard constraints and the open tensions.
- `docs/review/judgment-calls-agent-control-2026-12-14.md`: calls A1 to A14, the decisions this roadmap carries out. Where this page and a call differ, the call wins.
- `docs/review/agent-efficiency-audit-2026-12-14.md`: the measurements and the method each phase repeats.

## Rules for every phase

- **Grammar rule (Dan):** stick strictly to the grammar engine and template approach, keeping it mathematically verifiable as never conflicting or ambiguous. No ad-hoc matching. Principles 22 (everything definable, every definition a function), 23 (lazy evaluation) and 24 (the grammar is the logic) apply. A view, a wait, a window or a query that is written as a sentence is read by the backbone (`src/backbone/`, `grammar.read`). Reuse an existing template before adding one. A new template is added to `src/backbone/definitions.ts`, `npm run backbone` re-runs the proof, `src/backbone/proof.json` is committed with it, and `docs/research/grammar-changes-log.md` gets a line (call A4).
- **Dan's hard constraints:** no per-OS binaries; nothing that triggers a security alert; Node.js libraries only; black-box encapsulation (a module is used through its `index.ts` only); heavy computation on the computer side, never the AI side (diffs, matching, OCR, windows and trends return results, not data to crunch); CLI first (principle 9: every new operation is a `defineOp` in `src/registry/`, the CLI, MCP and Workbench forward to it, so nothing exists only on MCP); modular, standalone tools (principle 1 and 21: a generic core with thin adapters, tested on plain inputs); tools and instructions that any AI agent can find (the layered `ops` index and the guide).
- **Operations:** each new operation is one `defineOp` with its four tags (see `AGENTS.md`, "Operation tagging"), exported in the module's `ops` array and listed in `src/cli/catalog.ts`. A human-mode surface never widens its view.
- **Dependencies:** none new unless MIT, Apache-2.0, BSD, ISC, BlueOak-1.0.0 or 0BSD, with no native binary and no download. Prefer none. PNG decoding already exists in `src/select/pixels.ts` (`node:zlib`).
- **Tests:** Windows and Chrome only; the full regression stays on hold (A14). Every phase adds unit tests (`*.test.ts`) and, where a live session or browser matters, end-to-end tests (`*.e2e.ts`, run through `scripts/e2e-windows-chrome.mjs` or the single file). Each phase ends with `npm run typecheck`, the new and changed unit tests, the targeted e2e, `npm run backbone`, and `npm run check` when time allows. No test is weakened, skipped or deleted. Desktop tests may use the PC's desktop and must not touch windows the build did not open.
- **Measure:** at the start and the end of each phase, repeat the audit method (wall time per call, reply bytes, tokens about bytes divided by 4, the 650 ms CLI start, the `ops` index size) and write a before and after table into `docs/review/agent-efficiency-audit-2026-12-14.md` under "Agent control build, phase N".
- **Docs:** describe only what is built, in plain words, rewritten in place. History goes in `CHANGELOG.md`. Each phase updates `guide/` (which `src/cli/agentguide.test.ts` checks), `src/<module>/README.md`, and where it changes how an agent works, `AGENTS.md`'s "Current state" text.
- **Commits:** small, one logical change each; `git fetch` and `git rebase origin/main` right before each push; push to `main`; never force-push.

## Phase 65: one-call combinations and receipts

Aim: fewer round trips and fewer tokens on the common isolation path. No new dependency, no protocol change.

Functionality:

1. **`snap.diff`** next to `snap` (`src/agent/ops.ts`). Compares two snapshots of the live session (`--from <snapshot id>`, `--to`, or `--since <id>` against the latest) and returns only the lines that appeared, changed or vanished, with refs, capped by `--max`. The comparison is a generic core over two outlines (principle 21, in `src/snapshot/` with a plain-input test); `snap.diff` is its adapter. It also accepts two stored snapshot pointers (`snap:<id>/n<n>`) from a run.
2. **`runs.cause`** beside `runs.summary` and `runs.diff`. For a run, returns the first failing step, the earlier step where it diverged from the last pass (the `runs diff` result), and the first signal (`signals first`), in one small envelope with the next call. No other data.
3. **`batch`**, a generic operation that takes an ordered list of `{op, input}`, runs them in order on the same session, and returns one envelope with one result per entry. Options: stop on the first error (default) or continue; a total `--budget`; a cap on the number of entries. Every entry goes through the same registry filter as a direct call, so the surface (human mode or full) and the tags are unchanged. Nested `batch` is refused.
4. **Compact replies on MCP.** `tools/call` accepts an optional `encoding: "lines"` argument that returns the envelope in the CLI's key=value form (`asLines` in `src/cli/main.ts`; move the function to where both the CLI and `src/mcp/` may import it under `src/modules.json`, so there is one implementation). JSON stays the default (A7). `tools/list` documents the argument once, not per tool.
5. **`step` receipt** (A3): the success reply adds one line with the ref, the box and a changed flag, from the step's own result in `src/agent/drivestep.ts`. `--receipt false` (and the same MCP argument) turns it off.

Docs: `guide/README.md` (the first page: the new calls, one line each), `guide/debugging.md` ("Isolate a failure" uses `step` plus its receipt, `snap.diff`, `runs.cause`), `src/mcp/README.md`, `src/agent/README.md`, `CHANGELOG.md`.

Tests: unit tests for the snapshot diff core (added, changed, removed, moved, empty), `runs.cause` on fake records (`src/dashboard/fakerecords.ts` or the records test fixtures), `batch` (order, stop on error, the filter, the nesting refusal), `encoding: "lines"` through `src/mcp/mcp.test.ts`, and the receipt. An e2e test on a live Chrome session: `snap`, `step`, `snap.diff` shows the change the step made.

Measure: calls and tokens for "step, then check what changed" and "why did this run fail", before (separate calls) and after (one call); reply bytes with and without `encoding: "lines"`.

## Phase 66: persistent connection

Aim: remove the process start from every call and let long operations report progress and be cancelled. Built on the hand-written server (A1, A12), with no SDK.

Functionality:

1. **Long-lived stdio session.** `src/mcp/server.ts` (`serveMcp`) already stays up for as long as the client is connected. Make it a real concurrent server: requests are handled without blocking each other (a map of in-flight requests, each with an `AbortController`), responses are matched by id, and one slow `step` does not hold up a `ping` or a `snap`. It stays bound to the live session host (`src/mcp/ops.ts` already joins the running hub or becomes it).
2. **Progress.** When a request carries a progress token, long operations send `notifications/progress`: `step`, `wait`, `events.wait`, `chat.wait`, `watch --wait`, `audit`, `batch` and `test`. Operations report through one small callback in the operation context, so the CLI can print the same progress to stderr with a flag, and no operation knows about MCP (principle 9).
3. **Cancellation.** `notifications/cancelled` aborts the matching in-flight request: the abort reaches the operation (the host call, the wait, the driver step) and a cancelled `step` leaves the session open and consistent. This extends what the host already does for a client that goes away.
4. **Opt-in subscription stream** (A2). A listen-style request opts one connection in to hub topics with a filter (topic, type, run or session). The server sends them as notifications; it sends nothing to a connection that did not opt in. Events are the same `HubEvent`s the Workbench stream and `events wait` use (`src/agent/hub.ts`), with the same cursors, so an agent that misses a notification reads it with `events wait --after <cursor>`. The poll operations are unchanged.
5. **CLI stays first.** Measure where the roughly 650 ms of a CLI call goes (Node start, module loading, the host round trip). Make the forwarding path load only what it needs: when a host is running, `npx playblocks <op>` parses its arguments and forwards without loading the whole registry (principle 23), using the schema the host already serves. A persistent CLI client or daemon is built only if lazy loading cannot reach a call under 250 ms on this machine, and it must use the same host and the same operations (principle 9). Record the choice as a judgment call (A15).

Docs: `src/mcp/README.md` and `src/agent/README.md` (the connection, progress, cancellation, the stream), `guide/README.md` ("How to reach the tools": a persistent MCP connection, and the poll fallback for clients that ignore notifications), `guide/workbench.md` if the Workbench shows the stream, `AGENTS.md`'s current-state text.

Tests: unit tests with a fake registry and an in-memory stdio pair: out-of-order responses, progress notifications, a cancel mid-call, a subscription with a filter and none without one, unknown methods, the three protocol versions still negotiating. An e2e test: start the MCP server on the live host, run a slow `step` with a progress token, cancel it, then run a `snap` on the same connection.

Measure: per-call wall time over the persistent connection against the CLI for the same ten calls (the audit's list); the five-call isolation path end to end; the CLI start before and after the lazy-loading change.

## Phase 67: breadcrumbs, cascade windows, queries and standing views (all grammar-backed)

Aim: let an agent see what needs attention and ask for one slice of a run or a page. Every sentence form is a grammar definition (A4).

Functionality:

1. **Attention flags as breadcrumbs** (A2, Dan's addition (a)). A reply carries an `attention` list of at most a few pointers (`r1a2b/e212`, `snap:s1-3/n12`, `img:…`) with a short reason, for what happened in the session since that client's last call: a page error, a failed request, a dialog, a navigation, a new window, a signal. It never blocks a call and never repeats an item already shown. The rules that decide what raises a flag are definitions with shipped defaults a project can override (principle 22). `--fields` and `--budget` can drop it.
2. **Timeline-aware cascade windows** (addition (b)). One operation, `runs.window` (name open to the build, recorded as a call), takes a pointer (`--at failure`, `--at <pointer>`, `--at <time>`), a span before and after, and the kinds to merge (logs, calls, signals, pictures, steps), and returns the merged window on the one timeline. `--back` walks to the earlier divergence from the baseline (the step before the failure whose outcome differs from the last pass), so an agent follows a failure back to its cause. It builds on `log cut --around`, `log get --around`, `signals first` and the timeline in `src/records/`; it does not read raw files.
3. **Query by category, time range and step sentence** (addition (c)). Extend `log find` and `search narrow` (and `runs.window`) so one call can restrict to a kind or category (error, network, console, signal, call, `pw`), a time range (the existing `r1a2b/t1000..5000` form, or `--from` and `--to` in milliseconds), and a step named by its sentence. The sentence is read by the backbone into its wording and matched to the step by the stable step key's sentence hash; no text matching of the sentence. Add a new operation only where an existing one cannot take the restriction.
4. **Standing views.** `view.set <name> "<query>"` registers a filter once on a live session; `view.list` and `view.drop` manage them; `snap --view <name>`, `events wait --view <name>` and `watch --view <name>` return only that slice. A view's query is a grammar sentence of the kind `find` and `step` already read (an element description), checked with `grammar.read` when it is set and resolved only when used (principle 23). Views live in the session host's state, not in records.
5. **Grammar and proof.** Prefer existing templates. For anything the grammar cannot say, add the template to `src/backbone/definitions.ts`, run `npm run backbone`, commit `proof.json`, and add the line to `docs/research/grammar-changes-log.md`. If a change would alter a lock, that item is blocked and listed in the report, and the rest goes on.

Docs: `guide/debugging.md` (the breadcrumb rule: a flag is a pointer to follow, not an instruction; the cascade walk), `guide/README.md`, `guide/strategies.md` (when to use a view or a window), the grammar docs the proof regenerates (`docs/research/grammar-backbone.md`), `src/agent/README.md`, `src/record-tools/` README.

Tests: unit tests for the attention rules (what raises a flag, no repeat, `--fields` drops it), the window merge (ordering across kinds, spans, the walk back on fake records), the query restrictions, view registration and lazy use, and grammar tests (each new template reads, no conflict, the proof passes). An e2e test: a page that logs an error and a failed request; the next reply carries the breadcrumb; `runs.window` returns the cascade.

Measure: calls and tokens to isolate a seeded failure with and without the new tools (the audit's Notepad or a Chrome page); bytes of a view's `snap` against the full outline.

## Phase 68: server-side visual tools, composite snapshots as logs, identity and delta

Aim: let the computer do the picture and layout work and hand the agent a result (additions (d) and (e)). Pure JavaScript, no new binary (A5).

Functionality:

1. **Scoped-region diff.** `shots.diff` and a live twin for a session (`screenshot.diff`, the audit's proposal 4) take `--box x,y,w,h` and report the percent changed, the bounding box of the change and whether it is a shift or a new region, without returning a picture. It uses the picture store and `src/select/pixels.ts`.
2. **Template and image matching.** Extend `search.exact` (the picture template query) and `shots.similar` with a region limit and a score, using normalized cross-correlation over decoded pixels in plain JavaScript, on the computer side. Returns boxes and scores only.
3. **OCR invoked on the computer side.** A `shots.text` operation (name open) reads the text inside a box of a stored or live picture with the Windows OCR engine through the existing desktop helper (`src/driver-windows/`, `backend.ocr`): extend the helper script to read a picture file as well as a screen rectangle, if it cannot already. Returns words with boxes. On a platform with no engine it fails with a clear message (principle 19 style: no silent fallback). No new engine, no download (A5).
4. **Composite snapshots as queryable logs.** Each snapshot, its picture hash and its outline are one entry on the timeline with a pointer (`snap:<id>/n<n>`, `img:<hash>`), so `search.find`, `search.narrow`, `runs.window` and `log find` reach them like log entries and a hit couples the picture to the structure. Work through the search adapters in `src/search/adapters.ts` (principle 21). The derived index stays rebuildable.
5. **Stable element identity** (A9). Each node gets a fingerprint (role, name, a structural hash; the test id when present) next to its ref. `act`, `find` and `snap.diff` accept `fp:<value>`, so an agent can name an element across snapshots. Refs stay as they are.
6. **Delta snapshots** (A8). `snap --since <id>` returns the change-only form, built on the Phase 65 diff core; opt-in. The full outline is always available. The default changes only if the measurement shows a net token win, and then through a setting, not a rule (principle 22).
7. **Marked screenshot** (A10). `screenshot --marks` draws numbered boxes over the actionable nodes in pure JavaScript (a small PNG encoder over `node:zlib`) and returns the picture pointer plus the index list. On demand only.

Docs: `guide/debugging.md` (the visual rung of the ladder), `guide/README.md`, `src/snapshot/README.md`, `src/search/README.md`, `src/driver-windows/README.md` for the OCR picture mode, `docs/research/composite-compendium.md` and the findings ledger (`AGENTS.md` requires composite findings to update both).

Tests: unit tests with generated PNGs (a region change, a shifted block, a template found and not found, the score order), the fingerprint (stable across a re-snap, changes when role or name change), the delta against the full outline (applying the delta rebuilds the outline), the marks (count and index match the actionable nodes). Windows e2e: Notepad or the test app for OCR; a Chrome page for the rest.

Measure: time and bytes of each tool on the audit's Notepad window and a Chrome page; tokens for a visual question answered by a result against by returning a picture; delta bytes against full outlines over a five-step session.

## Phase 69: baselines, trends, export and spec alignment

Aim: compare a run with a known-good run and follow a test over time, all from the existing Git-linked index (A6), plus export and protocol alignment.

Functionality:

1. **Golden and rolling baselines.** `runs.diff --baseline last-pass|golden|rolling:N`. The golden marker is a tag on the run's record (derivable from records and read into the `tags` table), set and cleared by an operation (`runs.baseline`, name open); the index keeps no state of its own.
2. **Versioning by hashes.** A run's script version is derived from its ordered step hashes (`steps.hash`, `def`) and its launch commit and dirty delta (`changes.diff`). When the script version of two runs differs, `runs.diff` says the baseline is of another definition, names the steps that were added, removed or changed, and compares only the steps that match. Any new index column is derivable from records; bump `SCHEMA_VERSION` in `src/dashboard/indexer.ts` and make `index rebuild` restore it.
3. **Divergence by step-key sequence diff.** Align the two runs' step keys (file, line, sentence hash) with a standard longest-common-subsequence diff, so added, removed and reordered steps do not shift every later step. The first matched step whose status, duration (beyond a margin) or error differs is the divergence. This replaces any position-by-position comparison in `runs.diff`.
4. **Trends.** `runs.trend --test <id> --last N` lists one test over time: result, duration, script version, commit, first divergence from the baseline, and what changed between the last pass and the first fail (the commit delta and the changed steps). Only a small table is returned.
5. **OpenTelemetry export** (A11). An `export.otel` operation writes OTLP-JSON trace and log files for a run or launch into the results folder: a run is a trace, a step a span, a log entry a log record, with attribute names from the OpenTelemetry semantic conventions where one exists (including GenAI for agent operations). No dependency and no network call.
6. **MCP 2026-07-28 alignment** (A12). Add the spec's cancellation and listen-style subscription semantics where Phase 66 did not follow them exactly, and accept its version string in negotiation, while still negotiating 2025-06-18, 2025-03-26 and 2024-11-05. Read the spec pages listed in the synthesis; if the build cannot read them, implement the shape the synthesis records, say so in the report, and keep every older path working.

Docs: `guide/debugging.md` and `guide/strategies.md` (baselines, the trend question, what a stale baseline means), `src/dashboard/README.md`, `docs/design.md` ("Index and dashboard") where the index changes, `src/mcp/README.md`.

Tests: unit tests for the sequence diff (insert, delete, reorder, identical, all different), script-version hashing, the stale-baseline message, golden tags, the rolling baseline, the trend table, the OTLP-JSON shape (parses; every span has a parent or is the root; times are consistent), `index rebuild` giving the same columns as an incremental index, and the older protocol versions still negotiating. A Windows run of a small consumer test twice, once changed, to see the divergence and the stale-baseline message.

Measure: `runs.diff` and `runs.trend` time and bytes on the consumer project's records; index rebuild time before and after the new columns.

## Phase 70: DevTools routes, logpoints, memory and a pure eval

Added on 2026-12-14 from Dan's 3:57 AM MST ask and `docs/research/devtools-review-2026-12-14.md` (the items marked "Phase 70" there); the build wrote it up after it was built. Calls A16 to A24 and A34 govern it. Tiers as that review says: A always-on capture only if measured cheap, B opt-in dense diagnostics (`session start --dense`), C an on-demand operation.

Functionality (built):

1. **Exception values (item 10).** In dense mode a page error row carries local values read at the throw, with a 300 ms cap; the page is resumed and never left paused (A20).
2. **Routes (item 11).** `net.mock`, `net.block`, `net.throttle`, `net.rules` and `net.clear` over Playwright's route on the session page; rules live in the session host; `net.clear` leaves other routes in place; the step receipt names the active rules.
3. **Logpoints (item 13).** `logpoint.set|list|drop`: a breakpoint whose condition logs and returns false.
4. **Heap (item 14).** `mem.snapshot` (a summary: the eight largest classes, the detached count, the eight largest retainers; a snapshot over 48 MB is left on disk), `mem.counters`, `mem.diff`.
5. **Pure eval (part of item 17).** `eval --pure` uses Chrome's side-effect check and refuses a write.

Not built from item 17 (A34): WebMCP, a `webauthn` family, JS coverage, an animations flag, Recorder JSON import.

Tests: `src/agent/phase70.test.ts` and `src/agent/phase70.e2e.ts` (Chrome). Measurements: `docs/review/agent-efficiency-audit-2026-12-14.md`, "Agent control build, phase 70".

## Final step: discovery, audit and report

1. **Layered tool map.** A guide chapter (`guide/tools.md`, listed in `guide/README.md`'s chapters and in `src/cli/agentguide.ts`) that shows the tools in layers: the `ops` index, then look (search), isolate (the live session, `snap.diff`, `runs.cause`, `runs.window`), see (pictures, OCR, marks), compare (baselines and trends), and control (the stream, views, `batch`). One line per tool and the call that comes next.
2. **Strategies.** `guide/strategies.md`: which layer to start in for each kind of question, and the cost of each layer.
3. **Leak-tracing protocol.** `guide/debugging.md`: a short protocol for tracing a failure to where it started, a state, a value or a screen that leaked from an earlier step or test: find the first divergence from the baseline, open its window, check what the earlier steps left behind (entities, saved values, signals), rerun the single sentence on the live session, and confirm by changing it. Each rung names the call.
4. **Agent instructions.** `AGENTS.md`'s current-state text and `guide/README.md`'s first page describe what is built, in plain words and in place, so any agent finds the tools from the first page (the first page must stay small: record its bytes before and after).
5. **Efficiency audit.** Refresh `docs/review/agent-efficiency-audit-2026-12-14.md` with the before and after numbers of every phase and a short summary table at the top of the new section.
6. **Housekeeping.** `CHANGELOG.md` (one line per phase), `docs/plan.md` (mark phases 65 to 70 as built, or say what is not), `docs/review/gaps.md` for anything written down and not built (`src/cli/gaps.test.ts` requires a status on every row), `docs/handover.md` (the state in a few lines), the synthesis' status line.
7. **Build report.** `docs/review/grok-build-2026-12-14-agent-control.md`: the first line is `STATUS: FINISHED` or `STATUS: BLOCKED — <reason>`; then, for each phase, its commits, its tests and results, its measurements, the judgment calls it made (continuing A15), and what is not finished.

## Order and dependencies

Phases run in order (Phase 70 comes after Phase 69 and before the final step). Phase 65's diff core is reused by Phases 66 (progress over `batch`), 67 and 68 (delta snapshots). Phase 66's connection carries Phase 67's breadcrumbs and views. Phase 68's pointers feed Phase 67's windows, so Phase 67 first builds windows over the kinds that exist and Phase 68 adds the picture kinds. Phase 69 comes last because the trend and diff changes need the earlier operations in place.

## Not built, on purpose (calls A1 and A13)

The MCP SDK, binary encodings, all 290 operations as MCP tools, a sentence-grammar command language for every operation, inlined pictures, and DuckDB or Parquet.
