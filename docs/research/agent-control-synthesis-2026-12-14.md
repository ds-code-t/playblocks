# Agent control: synthesis of the Grok research and Dan's additions (2026-12-14)

## 1. Purpose and status

The research on direct agent control through the Workbench, MCP and CLI, with Dan's additions and constraints, gathered for review.

- **Status (2026-12-14, 9:20 AM MST): the build is paused. Phases 65 to 70, the final step, two dogfood rounds and the Workbench rows are built.** Written 2026-12-14 (MST). On 2026-12-14 at about 3:10 AM MST, after Dan said "Make your own judgment calls and implement everything fully", the judgment calls A1 to A14 were recorded in `docs/review/judgment-calls-agent-control-2026-12-14.md` and the phased roadmap in `docs/proposals/agent-control-roadmap-2026-12-14.md`. The build added A15 to A36. The layered tool map is `guide/tools.md`. Not done: attention rules as overridable definitions, the saved-record counter, score and accessibility-tree items, A35, dialogs as a blocking state, the remaining dense DevTools items, the desktop reruns, the real Windows runs of Phase 69, a third dogfood round and `npm run check` green; the list is in `docs/handover.md`, "What's next". This page is the research those pages answer; it is otherwise as written.
- **SDK decision:** on 2026-12-14 at 2:35 AM MST Dan approved adopting the official MCP TypeScript SDK with five conditions. At 2:36 AM MST he paused all implementation of that adoption until the research results are reviewed. Judgment call A1 then chose not to adopt it now and to build on the hand-written server (see section 3.1); Dan can overturn that.
- Regression testing is on hold until Dan says otherwise.
- The build order is in the roadmap; Dan can change it.
- Sources: five Grok research sessions of 2026-12-14 (one repo-aware, four clean-context Expert), the agent efficiency audit (`docs/review/agent-efficiency-audit-2026-12-14.md`), `AGENTS.md`, the guide, and the code named below.

## 2. Current state

**Records and versions.**

- Run records are the source of truth; indexes and dashboards are derived views rebuildable from records (`AGENTS.md`, principle 11).
- Each launch records its Git commit, branch and dirty flag in `launch.json`. When the working tree is dirty, the reporter also writes `changes.diff` (`src/records/reporter.ts`).
- The project library (`.playblocks/library.db`, DoltLite when available, else `node:sqlite`) makes two commits per launch on DoltLite: the files at the Git commit (the base), then the working tree, "so the diff between them is the uncommitted changes" (`src/records/library.ts`). That diff is the script change that ran.

**The dashboard index.**

- `index.db` is a query index built with `node:sqlite` and "always rebuildable: records are the source of truth" (`src/dashboard/indexer.ts`, schema version 5).
- `launches` carries `commit_sha`, `branch` and `dirty`; `runs` carries `commit_sha`.
- `steps` has `hash` and `def` columns. Each step has a stable key of its file, line and sentence hash, "same step, same id, across runs" (`src/records/model.ts`).
- Other tables: `entities`, `errors`, `logs`, `calls`, `targets`, `signals`, `sigs`, `styles`, and `pictures` (indexed by picture hash). Step pictures are stored once per launch, by byte hash.

**Baselines and comparison today.**

- `runs diff` compares a run with its last pass: which steps agree, where it diverges, and which of three change rules fired (a new template, a count above the baseline, an unseen pair).
- `shots diff`, `shots similar`, `shots timeline`, `visual compare`, `log cut` (`--around errors|failure|signals|calls`) and `signals first` already cover parts of the baseline and cascade questions; `index rebuild` rebuilds the baseline history.

**Agent surfaces.**

- The MCP server (`src/mcp/server.ts`) is hand-written JSON-RPC 2.0 over stdio, about 290 lines, no dependencies. It speaks 2024-11-05, 2025-03-26 and 2025-06-18, implements only `initialize`, `ping`, `tools/list` and `tools/call`, and has no progress, cancellation or notifications. It always returns JSON text; the CLI's compact `--lines` (key=value) form is not offered on MCP.
- The CLI starts a new Node process per call and forwards session calls to the session host. Agents long-poll for events (`events wait`, `chat wait`, `watch --wait`); the hub's Server-Sent Events stream serves the Workbench GUI.
- Search has three tiers: `search find`, then `search narrow` (inside a pointer, span or time range `r1a2b/t1000..5000`), then `search exact` (log fields, a picture template or change inside a box).

**Measured (Windows + Chrome, audit of 2026-12-14).**

| Measure | Value |
| --- | --- |
| CLI process start per call | about 650 ms |
| Host time for warm tools | 0 to 160 ms (second `snap`: 15 ms host, 651 ms wall) |
| `ops` group index | about 499 tokens |
| `ops --all` (290 operations) | about 14,304 tokens |
| Notepad outline | 960 bytes, 29 lines |
| `step` success reply | 73 to 76 bytes |

**OCR today.** The Windows desktop helper has an `ocr` command using Windows OCR (WinRT); a reduced desktop tree tries OCR first (plan C10, built 2026-12-05). macOS Vision and an optional PP-OCR download are still open.

## 3. The five original Grok proposals

From the repo-aware Grok session of 2026-12-14, ranked there by value per effort.

| # | Proposal | Main idea | Effort given |
| --- | --- | --- | --- |
| 1 | Persistent MCP connection with progress, cancellation and a subscription channel | Keep stdio; add an optional Streamable HTTP (or named-pipe / socket) transport over one Node process. Long ops (`step`, `audit`, `watch --wait`, `events wait`) send `notifications/progress` and honour cancellation. One subscription delivers filtered hub topics (person, records, dialog, navigation, element appeared). Polling ops stay. | M |
| 2 | One-call combos and batch | `snap.diff` (structural diff of two outlines or "since cursor"), `runs.cause` (first failing step, earlier divergence, first signal), and a generic `batch` of ordered ops. Optional one-line receipt on `step`. | S to M |
| 3 | Compact key=value replies on MCP | Optional `encoding: "lines"` on `tools/call`, with JSON kept as default. Estimated 20 to 40 % fewer tokens on small envelopes. | S |
| 4 | Standing views and stable refs | The agent registers a filter once (`snap.view` by CSS, role, section or a proved grammar sentence); later snaps or events return only that view. Identity strategies keep refs stable longer. | M |
| 5 | MCP spec 2026-07-28 alignment | Stateless protocol with `server/discover`, `subscriptions/listen`, multi round-trip requests. For remote or multi-agent hosts; after 1 and 2. | not given |

**What should stay:** the layered `ops` index, short core MCP tool list plus generic `op`, screenshots never inlined, one reply envelope, `--fields` / `--budget` / `--limit`, the grammar proof, principle 24, records as truth, search first.

**Recommended against:** binary encodings (MessagePack/CBOR) at current payload sizes, all 290 ops as MCP tools, a sentence-grammar command language for every op, inlining PNGs, and structural sharing while outlines are under 3 kB.

**Open questions from that session:**

| Q | Question | Grok's suggestion |
| --- | --- | --- |
| Q1 | May the official MCP SDK be a dependency? | Allow it; keep the hand-written server as fallback. Approved with conditions, then paused (3.1). |
| Q2 | For true push, a `subscriptions/listen`-style stream, or long-poll `events wait` only? | Add the stream, opt-in; keep poll ops. |
| Q3 | Should `step` return a one-line receipt (ref and box it acted on) by default, or only under a flag? | Flag first (`--receipt`), measure, then default if trials like it. |
| Q4 | A grammar-level command language for waits and subscriptions, or typed ops plus the `step` sentence bridge? | Typed ops first; expand the grammar only after Dan approves the templates and the proof is re-run. |

### 3.1 The SDK question (Q1): approved, then paused

`@modelcontextprotocol/sdk` 1.32.2:

| Item | Value |
| --- | --- |
| License | MIT |
| Unpacked size | about 4.5 MB |
| Runtime dependencies | 17: express, hono, @hono/node-server, zod, ajv, ajv-formats, jose, cors, express-rate-limit, eventsource, eventsource-parser, cross-spawn, raw-body, content-type, pkce-challenge, json-schema-typed, zod-to-json-schema |
| Peer dependencies | zod, @cfworker/json-schema |
| Releases | 84 |
| Licenses of dependencies | not yet checked |

Dan's five conditions: (1) wrap the SDK behind PlayBlocks' own interface; (2) key=value replies opt-in, JSON default; (3) hand-written server kept as a selectable fallback; (4) full dependency-tree license check before shipping; (5) AGENTS.md rules, no force-push. Implementation is paused pending review of the research. No SDK code is on main.

## 4. Findings from the four Expert sessions

**Session 1: persistent connections.** MCP over stdio is the common long-lived local tool-server pattern, modelled on LSP and DAP. In spec 2026-07-28 a long call can stream `notifications/progress` on a request-scoped SSE stream, and closing the stream cancels it; on stdio, `notifications/cancelled` cancels. `subscriptions/listen` gives a long-lived stream of opted-in events. A process-per-call CLI costs 100 to 650+ ms overhead; persistent stdio is near pipe latency (about 2 to 5 ms mean in cited benchmarks). Client support for progress and events is uneven, so keep a poll or cursor fallback. Sources: [MCP transports](https://modelcontextprotocol.info/specification/2026-07-28/basic/transports/), [subscriptions](https://modelcontextprotocol.info/specification/2026-07-28/basic/patterns/subscriptions/), [cancellation](https://modelcontextprotocol.info/specification/2026-07-28/basic/patterns/cancellation/).

**Session 2: hierarchical logging.** Agents get a tiny L0 summary by default and drill down by IDs, offsets or template keys. Template folding (Drain) cut a 25,509-token sample to 629 tokens (about 97.5 %); stack folding cut about 91 % (6,300 to 540 tokens); TOON cuts 30 to 60 % versus pretty JSON on uniform arrays. Agent success fell from 40.1 % to 6.7 % when failure text reached about 40 % of context. Baseline change detection is part of the pattern. Sources: [OpenTelemetry GenAI conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/), [Drain3](https://github.com/logpai/Drain3), [TOON](https://github.com/toon-format/toon).

**Session 3: critique of PlayBlocks snapshots and logs.** Judged strong, in places best in class: compact outlines (300 B to 2 KB), one small envelope with a next-call hint, the layered tool index, hash-stored screenshots, signals with back-scan, three-tier search. Weaknesses: per-snapshot refs, the full outline resent each time, pure text missing icons, canvas, desktop layout and some occlusion, no OpenTelemetry GenAI alignment, and 290 tools as a large surface. Ranked improvements: incremental or delta snapshots by default, hybrid stable element identity, an optional Set-of-Mark visual layer, OpenTelemetry alignment or export, and deeper progressive tool disclosure. Sources: [Playwright MCP snapshots](https://playwright.dev/mcp/snapshots), [Playwright MCP vision mode](https://playwright.dev/mcp/vision-mode), [Set-of-Mark](https://arxiv.org/abs/2310.11441).

**Session 4: SQLite for baselines and trends.** SQLite was judged the best main store for local run history; JSON Lines is simpler but weak at queries, and DuckDB over Parquet suits long trend scans as a later add-on. Preferred hybrid: SQLite for index and metadata, screenshots and large logs as content-addressed files. The sketch links scripts, script versions (content hash), runs (baseline pointer, golden flag), steps (stable step key) and records. Divergence aligns two runs' step keys with a sequence diff; baselines tie to the script or step hash and are flagged when it changes. Sources: [DuckDB vs SQLite](https://hikmahtechnologies.com/blog/duckdb-vs-sqlite), [Allure history](https://allurereport.org/docs/how-it-works-history-files), [Playwright snapshots](https://playwright.dev/docs/test-snapshots).

Checked against the repo, session 4 mostly describes what PlayBlocks already has (derived SQLite index, hash-stored pictures, stable step keys, `runs diff`), so it fits as a refinement of that index, not a new store.

## 5. Dan's additions

| Addition | What it means | Where it maps today |
| --- | --- | --- |
| (a) Proactive attention flags as breadcrumbs, not alarms | Pointers an agent may choose to follow; they do not interrupt or push. | Signals, the next-call hint in every reply, `signals first` |
| (b) Timeline-aware cascade windows | When something goes wrong, look at a window around it in time across logs, calls, screens and signals, then move backward to the cause. | `log cut --around errors\|failure\|signals\|calls`, `signals first`, `log get --around`, `log tree`, the timeline with `input` and `delta` kinds |
| (c) Query tools by category, time range and step sentence | Fetch only entries of one kind, one time range, or one step named by its sentence. | `search narrow` on a time range, step or span; `log find --kind`; `search exact` log fields |
| (d) Scoped-region diff and image-matching/OCR tools, run server-side | Compare or read only a region of a picture, match a template image, or read text from pixels; PlayBlocks does the work and returns only the result. | `search exact` picture template or change inside a box; `shots diff`; `shots similar`; Windows OCR in the desktop helper (section 2) |
| (e) Composite snapshots as queryable logs | Snapshots kept as logged, queryable records that tie the picture to the outline, so an agent queries them like logs. | Composite snapshots and their files, `snap:<id>/n<n>` pointers, the flipbook, the `delta` timeline kind |
| (f) Baseline-and-trend analysis through the existing Git-linked SQLite index | Compare runs with baselines and follow a test over time in the dashboard index, which already links launches and runs to the commit. Not a new database. | `index.db`, `runs diff`, `shots similar`, `index rebuild`, the DoltLite library's per-launch commits |

## 6. Constraints

**Dan's hard constraints.**

1. No per-OS binaries.
2. Nothing that triggers security alerts.
3. Node.js libraries only.
4. Black-box encapsulation.
5. All heavy calculation runs on the computer side, not on the AI side.
6. CLI-first is the guiding principle.
7. Tools are modular and standalone.
8. How tools and instructions are exposed to any AI agent.

**Repo constraints.**

- Grammar rule: stick strictly to the grammar engine and template approach, mathematically verifiable as never conflicting or ambiguous. No ad-hoc matching.
- Principle 22: everything is definable, and every definition is a function, with a shipped default a project can override.
- Principle 23: nothing resolves until it is needed (lazy evaluation).
- Principle 24: the grammar is the logic, not a check run afterwards; one grammar model, no second logic space.
- Principle 9: CLI first, per component; MCP tools and the GUI are thin layers over the same operations.
- Principle 11: records are the source of truth; indexes are rebuildable.
- Runtime licenses: only MIT, Apache-2.0, BSD, ISC, BlueOak-1.0.0 or 0BSD; few dependencies. GPL and AGPL are research-only.

## 7. Open tensions for the reviewers

1. **Persistent MCP versus CLI-first.** A persistent connection removes the roughly 650 ms per-call start. Principle 9 makes MCP a thin layer over the same operations; any long-lived process should keep that one code path.
2. **SDK dependency weight versus Node-libraries-only and black box.** The SDK is MIT and Node, but brings 17 runtime dependencies and about 4.5 MB, with licenses unchecked. A wrapper behind PlayBlocks' interface is one of Dan's conditions; the hand-written server is about 290 lines, no dependencies.
3. **Spec alignment versus client support.** The 2026-07-28 spec is stateless, while the local session host is long-lived; session 1 notes uneven client support for progress and events.
4. **OCR and image matching under Node-only and no per-OS binaries.** Most OCR engines are native or WebAssembly. Today's OCR is the Windows OS engine (WinRT), per-OS by nature; PP-OCR would be an optional download. Any new image or OCR library needs a license, distribution and download check.
5. **Push versus breadcrumbs.** Proposal 1 and session 1 favour a push subscription; Dan's addition (a) asks for breadcrumbs the agent may follow, not alarms. Whether they combine depends on how clients surface pushes.
6. **New tables versus the derived-index rule.** Baseline pointers, golden flags or script-version hashes from session 4 would be new columns or tables. They must stay derivable from records to keep principle 11; the same holds for any separate baseline store.
7. **Standing views and sentence queries versus the grammar rule.** A view or wait written as a sentence must be a grammar-engine definition with the proof re-run; grammar changes go to Dan (Q4).
8. **Compact key=value replies versus the open plain-text trial.** The plain-text replies trial has not yet run with real agents.
9. **Delta snapshots versus reply size.** Session 3 ranks incremental snapshots first; the original session notes outlines are already small (under 3 kB).
10. **Heavy calculation on the computer side.** Server-side diffs, image matching, cascade windows and trend queries fit this constraint, at the cost of host storage and latency.
