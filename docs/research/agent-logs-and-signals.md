# Research: layered logs, signals and screenshot economy for agents

Dan's request (2026-12-06): study one narrow part of pickleball (AI-agent-oriented logging and communication) as inspiration only, then design the PlayBlocks version. Most of pickleball is "garbage, messy, overly complex and buggy"; nothing of its architecture, design or code is taken. Dan has already locked the PlayBlocks ideas (layered logs, scoped depth, a passive signal registry, a back-scan on failure, screenshot dedupe and change scores, the ReportPortal picture rule). This note designs them; it does not re-open them. Nothing here is built.

Sources:

- pickleball `3.0.0` at `7f2abc0` and `master` at `e3434d9`, shallow read-only clones. Paths below are relative to the pickleball repository root. Where a path exists on one branch only, it says so.
- PlayBlocks `main` at `7579d52`: AGENTS.md, docs/design.md, docs/plan.md, and the code in `src/records`, `src/watch`, `src/mcp`, `src/record-tools`, `src/dashboard`, `src/select/pixels.ts`, `src/steps/run.ts`, `src/steps/investigate.ts`, `src/steps/triggers.ts`.

## 1. What pickleball did

### 1.1 Diagnostic mode and the file layout

- One run-wide switch, `pkb_reportingmode=diagnostic`, turned on a second evidence pipeline beside the normal reports. It captured TRACE to ERROR whatever the console level was, and it bypassed the normal HTML, ReportPortal and XLSX outputs (`docs/diagnostic-reporting.md`, "Enable diagnostic mode").
- There was no per-step or per-block switch for this. Separate per-subsystem log switches existed (`pkb_engine_log=run|match|...`, `pkb_composite_log=...`, `pkb_store_log=...`), each with its own file, entity filter and size cap (AGENTS.md, "Execution engine" and "Control engine").
- Layout (`docs/diagnostic-reporting.md`, "Diagnostic layout"; same in `docs/ai-diagnostic-reporting-plan.md`):
  - `reports/diagnostic-runs/run-catalog.json`, the list of runs;
  - per run: `manifest.json`, `run-index.json`, `run-events.jsonl`, `configuration.json`, `environment.json`, `source-provenance.json`, `clusters.json`;
  - per scenario: `summary.json`, `events.jsonl`, `trace.jsonl.gz`, `screenshots/`, `fingerprints/`.
- Dense entries were split by log level only. TRACE and DEBUG log events went to `trace.jsonl`, gzipped after the run; everything else went to plain `events.jsonl` (`src/main/java/tools/dscode/common/reporting/diagnostic/DiagnosticReporter.java`, `recordScenarioEvent` and `isDeepTrace`).
- Every event carried `schemaVersion`, `runId`, a global `eventSeq`, an ISO `timestamp`, a `monotonicOffsetNanos`, the `thread`, the `type`, and inside a scenario a `scenarioExecutionId`, a `scenarioSeq` and a `nestedInvocationId` (`DiagnosticReporter.java`, `event` and `recordScenarioEvent`). The sequence numbers stayed authoritative across the plain and the deep file (`docs/diagnostic-reporting.md`, "Event ordering and deep trace").
- Retention: `pkb_reportretention=all|failed|none`. `failed` kept dense evidence only for failed or interrupted scenarios and a sparse summary for passes (`docs/diagnostic-reporting.md`, "Retention"; `ReportRetentionPolicy.java` in the same folder).
- Derived files could be rebuilt from what survived (`DiagnosticIndexRebuilder.java`, `DiagnosticCli rebuild`).

### 1.2 The thin top and the evidence ladder

- Agents were told to use "the shallowest evidence layer that completely answers the question" and to stop there (`docs/diagnostic-reporting.md`, "AI evidence access protocol"; the same list in root `AGENTS.md`, "Diagnostic investigation protocol"):
  1. `run-catalog.json` to choose runs;
  2. `run-index.json` and `clusters.json` for outcomes, identities, failure groups and representative pictures;
  3. a scenario `summary.json`;
  4. that scenario's `events.jsonl`;
  5. recorded picture comparisons;
  6. one representative PNG, only when what changed matters;
  7. `trace.jsonl.gz` last.
- Failures were grouped by a signature: the normalized error class and message plus a stable site key (feature source, Gherkin line, resolved step method). Without a site the class and message alone were used (`docs/diagnostic-reporting.md`, "Failure clustering"). On `3.0.0` a SQL view `exception_clusters` grouped failed runs by signature, scope and hour (`src/main/java/tools/dscode/store/sql/SqlConnections.java`, `ExceptionCluster.java`; not on master).
- The workbench navigator modeled the same ladder as an enum the GUI could walk: `CATALOG, RUN_INDEX, CLUSTERS, SUMMARY, EVENTS, COMPARISON, SCREENSHOT, TRACE` (`pickleball-workbench/src/main/java/tools/dscode/workbench/diagnostics/DiagnosticEvidenceNavigator.java`, `Layer`). It also rebuilt an indented execution tree from `events.jsonl` (`ReplayBeat`, `ReplayNode`, `replayModel`).
- An investigation handoff (`investigation.json` plus a one-page `report.html`) held pointers, not copies: `runIndexPath`, at most two linked screenshots, no image bytes (`docs/diagnostic-reporting.md`, "Diagnostic CLI"; `pickleball-control-protocol/.../InvestigationHandoff.java`).

### 1.3 The query tools

- One reader, `DiagnosticQuery`, sat behind both the CLI verb `query` and the MCP tools (`pickleball-control-protocol/src/main/java/tools/dscode/control/protocol/DiagnosticQuery.java`; `docs/diagnostic-query.md`).
- MCP tools (`pickleball-workbench/src/main/java/tools/dscode/workbench/mcp/WorkbenchMcpTools.java`, both branches):
  - `wb_runs` {limit, cursor, fields, status}: catalog runs with id, outcome, purpose, failed count;
  - `wb_get` {runId, kind, scenarioId, id}: one record of kind run, scenario, step, event, property, artifact, error or log;
  - `wb_query` {runId, scenarioId, kind, text, status, fields, limit, cursor}: filtered records;
  - `wb_search` {text, runId, kind, limit, cursor}: substring search over events, errors, scenarios and the short log;
  - `wb_props` {runId}: the run's settings, clipped;
  - `wb_errors` {runId, scenarioId}: failures with `message`, a one-line `stackHead` (the first frame outside the framework) and the top `cause`.
- What made them efficient (`docs/diagnostic-query.md`; `DiagnosticQuery.java` constants):
  - default page of 20 rows, at most 100, with a cursor; a short page ends with `...+N more, use cursor`;
  - a byte budget of 4096 per page (`DEFAULT_BUDGET_BYTES`); extra rows move to the next page;
  - `fields` projection; an unknown field name is an error that lists the valid ones;
  - text clipped at 160 characters (`TEXT_LIMIT`), with zero-width characters and a stray BOM removed;
  - screenshot bytes, traces and absolute paths never in the default reply; an artifact row is an id plus a relative path;
  - a disposable full-text index (`reports/diagnostic-runs/diagnostics.db`, SQLite FTS5) rebuilt from the files when they are newer, with the files as fallback (`DiagnosticSqliteIndex.java`).
- Navigation links: `workbench_go` took one link object, or the same fields as `wb://explorer?run=&seq=&node=`, and one resolver served report clicks, explorer clicks and MCP (`docs/pickleball-workbench.md`, around line 611; `pickleball-workbench/.../nav/WorkbenchGoLink.java`, `3.0.0` only).
- On `3.0.0` the dashboard added `dashboard xref` (one element's history across runs: runs, log excerpts, screenshot paths) and `dashboard overlap` (runs that overlapped in time and shared failure text), both forwarded to MCP (`docs/dashboard.md`; not on master).

### 1.4 Screenshots and fingerprints

- Every diagnostic screenshot was stored as a full PNG plus a binary fingerprint sidecar `.pkbf`, "~7.8 KB per image" (`src/main/java/tools/dscode/common/reporting/diagnostic/VisualFingerprint.java`). Identical screenshots were stored again each time; nothing was shared (`DiagnosticReporter.java`, `captureScreenshotBytes`). The store's artifact id was a hash of run id and path, not of the content (`src/main/java/tools/dscode/store/StoreArtifacts.java`, `3.0.0`).
- The fingerprint (`VisualFingerprint.java`): a 64 by 36 grid of area-averaged YCbCr, a 32 by 18 edge grid, a 64-bin colour histogram, a 64-bit difference hash (dHash), and a SHA-256 of the decoded pixels (so two PNGs whose bytes differ but whose pixels match count as equal).
- The comparison (`VisualFingerprintComparator.java`): pixel hash equal means `IDENTICAL`. Otherwise a weighted similarity (luminance 0.45, colour 0.20, edges 0.15, histogram 0.10, dHash 0.10) and a changed-cell ratio (a cell changes at luminance difference 24, or colour difference 36), sorted into `VERY_SIMILAR`, `SOMEWHAT_SIMILAR`, `VERY_DIFFERENT`.
- Each capture was compared with the one before at capture time and the result stored on the event as `comparisonToPrevious`. Up to 8 "representative" screenshots per scenario were picked with a reason: `FIRST_VISUAL_STATE`, `VISUAL_CHANGE_<category>`, `FAILURE`, `FINAL_VISUAL_STATE` (`DiagnosticReporter.java`, `captureScreenshotBytes` and the summary writer).
- Across runs, `DiagnosticRunComparator.java` listed scenario transitions (pass to fail, new), failure-cluster transitions and `representativeVisualTransitions` (pairs of representative pictures compared by fingerprint).
- Agents were told in prose: never open a PNG just to learn whether two pictures differ; use the recorded comparison; open one picture only when the meaning of a change matters (`AGENTS.md`, "For visual evidence"; `docs/diagnostic-reporting.md`, "Screenshots and fingerprints").
- Blinking cursors and clocks were not handled specially. The thresholds were the only tolerance.
- Image matching: on `3.0.0` only, the Java DOM engine had a pure-Java template match by normalized cross-correlation and a cheap prefilter (dHash within 10 bits and mean brightness within 18) used for `image=` queries over element crops (`dom-engine/src/main/java/dev/domengine/image/TemplateMatch.java`, `dom-engine/.../premap/PreMapLookup.java`, `image`). It searched element crops, not whole screens, and nothing used it to flag known error pictures.
- OCR (`3.0.0` only) ran on icon-like elements, cached by the SHA-256 of the crop's pixels, shared by both views (AGENTS.md, "Composite snapshot v2").

### 1.5 Short logs and other files

- A one-line-per-call short log, `.pickleball/agent-log` (tab-separated: time, agent, run, event, purpose, record path), was what agents were told to read instead of the dense log (`pickleball-control-protocol/.../AgentLog.java`; AGENTS.md, "Workbench controller-isolation invariant").
- Replies over 2 KiB were cut to a compact object, the full text kept under `.pickleball/agent-full/` (`docs/pickleball-workbench.md`, line 40).
- Other JSONL streams grew beside it: `.pickleball/agent-events.jsonl` (rotated at 16 MiB), `.pickleball/logs/fallback-chain.jsonl`, `.pickleball/logs/step-timing.jsonl`, `.pickleball/logs/agent-fast.log`, `.pickleball/engine/engine.log`, `.pickleball/history.log`, plus `runstate.db` and a user-wide `cross.db` (`docs/collaborative-recording.md`; `docs/pickleball-workbench.md`; AGENTS.md "Store").

### 1.6 How master and 3.0.0 differ in this aspect

The core is the same on both branches. `VisualFingerprint.java`, `VisualFingerprintComparator.java`, `DiagnosticRunComparator.java`, `DiagnosticCli.java`, `docs/ai-diagnostic-reporting-plan.md` and the six `wb_*` tools are identical. The differences:

| Area | master | 3.0.0 |
|---|---|---|
| Source of truth for `query` | the diagnostic JSON files | the SQLite store (`runstate.db`); the JSON fills what the store lacks (`docs/diagnostic-query.md`, first paragraph) |
| Run events | none beyond the scenario stream | `recordRunEvent` adds run-level events such as `composite.fallback`, copied into `run-index.json` (`DiagnosticReporter.java`) |
| Step text in events | from step metadata only | falls back to the running step's text when metadata is missing (`DiagnosticReporter.java`, `frameText`) |
| Failure groups | `clusters.json` | also the `exception_clusters` SQL view |
| Dashboard | none | `dashboard query`, `xref`, `overlap` (`docs/dashboard.md`) |
| Image matching and OCR | none (no `dom-engine` module) | `TemplateMatch`, `image=` prefilter, OCR cache |
| Navigation | navigator only | `workbench_go` and `wb://` links |
| MCP tool count in `WorkbenchMcpTools.java` | 44 | 166 |

## 2. Worth taking, as concepts

1. **A ladder of layers with a rule to stop early.** A thin top, sparse summaries, dense entries, deep entries last. PlayBlocks should make the ladder the shape of its tools, not a paragraph of advice.
2. **Plain dense file and compressed deep file.** Cheap navigation stays plain; the bulky part is compressed after the run.
3. **Sequence numbers as the one pointer.** A monotonic number per attempt that stays valid across files.
4. **"Keep dense evidence only on failure."** A pass keeps its summary; dense detail is the price paid only when something broke.
5. **Rebuildable, disposable indexes.** Records are the truth; any index can be deleted and rebuilt. PlayBlocks already works this way (principle 11).
6. **Query replies with hard limits.** Default page size, a byte budget, a cursor, a "+N more" line, fields, clipped text, a one-line stack head that skips framework frames, no binary in default replies.
7. **Comparison stored at capture time.** The change against the previous picture is a number on the screenshot entry, so nobody opens images to learn that.
8. **Identity by decoded pixels, magnitude by a coarse grid.** Two cheap measures answer "same?" and "how different?".
9. **Representative pictures with a reason.** First, big change, failure, final.
10. **Failure signatures.** Normalized message plus a stable site, grouped across runs.
11. **Pointers in handoffs.** A handoff names records and pictures; it never copies them.
12. **One link resolver for GUI, report and agent.** The same pointer opens the same place in every surface.
13. **Element history across runs and runs that overlapped in time** (`dashboard xref`, `overlap`). Useful views for signals.

## 3. What to avoid

- **A second pipeline behind a mode flag.** Diagnostic mode replaced the normal reports. In PlayBlocks depth is one more inherited setting on the same record.
- **Run-wide depth only.** No per-block or per-step control.
- **Several sources of truth.** On `3.0.0` the store was the truth with JSON filling gaps, while master read JSON; agents also had to know which of several `run-index.json` candidates was "live" (`docs/diagnostic-reporting.md`, line 61; `RunIndexFinder.java` walks to depth 6).
- **Log sprawl.** More than ten log files and databases, each with its own rotation, cap and toggle (section 1.5).
- **Storing every screenshot in full, plus a 7.8 KB sidecar each.** The sidecar was close to the size of a small JPEG. Nothing was shared between identical pictures.
- **A weighted score with four categories.** Five hand-picked weights and three thresholds produced labels with no stated evidence behind them, and the reply exposed the internals (`decodedPixelsExactlyEqual`, raw bytes versus decoded pixels) for the agent to interpret.
- **Rules in prose instead of tools.** "Never open a PNG", "do not decode `.pkbf`", "read the short log, not the dense one". A tool that answers the question makes the rule unnecessary.
- **Dangling contracts.** Three docs require a "six-line bottom-line block from `docs/consumer-agent-guide.md`" (`docs/pickleball-workbench.md` line 602, `docs/diagnostic-reporting.md` line 154, `docs/workbench-agent-detail.md` line 76); that guide has no such block.
- **Deprecated aliases kept forever** (`workbench_diagnostic_catalog`, `_run`, `_summary` beside `wb_runs` and `wb_get`). Nobody uses PlayBlocks yet, so it keeps no aliases.
- **File paths in every row.** `where` on each query row leaks the layout. PlayBlocks replies carry ids; a path comes only when asked.
- **Deep detail decided by log level alone.** Pickleball sent TRACE and DEBUG to the deep file whatever block they came from. PlayBlocks decides by scope (which block asked for depth) and by kind.

## 4. What PlayBlocks has today

- **Event log per attempt.** Workers append JSON lines to `<outputDir>/.playblocks-events/<testId>-<retry>.jsonl`; each event carries `type`, `at` (epoch ms) and `step` (the step path). Values are cut at 2,000 characters (`src/records/events.ts`, `cutValue`). The reporter folds them into `record.json` (`steps` with stable ids `file:line:hash`, `errors`, `entities`, `logs`, `events`, `attachments`) (`src/records/model.ts`, `src/records/reporter.ts`).
- **Watch stream.** One flat JSON row per browser event with `seq` as the cursor, the running step and redaction; `watch.ndjson` per failed test; `diagnose()` writes `diagnosis.md` (`src/watch/README.md`).
- **Failure recording** (`diagnosis`: off, light, full) and the **"needs investigation" marker** with a fixed list of known failure causes (`src/steps/investigate.ts`, `KNOWN_CAUSES`).
- **Frozen pages** with assets stored once by SHA-256 and an `index.json` updated only when the page changed.
- **Screenshots** after each page interaction: JPEG, quality 60, visible page, `caret: 'initial'` on purpose (Playwright's default hides the caret by writing a style into the page; principle 19), attached to the test as `after: <phrase>` (`src/steps/run.ts`, `attachScreenshot`). Nothing is shared between identical shots today.
- **Pixels.** PNG decode and encode, crop, grey, SSIM, paint share, spread (`src/select/pixels.ts`). Screen blocks compare pages with SSIM (`likeness` 0.9).
- **OCR** as a plugin, OS engines first, cached by image hash.
- **MCP server** over the operation registry, with a short default tool list (`CORE_TOOLS`) and `fields`, `where`, `limit`, `next`, `budget` on every read (`src/mcp/server.ts`).
- **Record tools:** `records.list|open|entities|errors`, `runs.log`, `frozen.steps`, `triage`, `diagnose`, `dashboard query` with one search module shared by CLI and browser (`src/record-tools/ops.ts`, `src/workbench/ops.ts`, `src/dashboard`).
- **Dashboard index** in SQLite: `launches`, `runs`, `steps`, `entities`, `errors`, `logs`, `calls`, `attachments`, `tags`, `targets`, `stepmeta` (`src/dashboard/indexer.ts`).
- **Triggers** (live, cheap conditions, cascading like hooks) and the **tracked map** (`src/steps/triggers.ts`, `src/steps/tracked.ts`).
- **ReportPortal block** (locked, built separately): on failure, the picture after the failure plus the step before only if it looks different, "a loose comparison: a blinking cursor or a ticking clock is no difference" (docs/design.md, "ReportPortal block").

So the parts exist: a stable step key, a per-attempt JSONL, a cursor-based stream, content addressing, pixel tools, OCR, a registry-driven MCP server and a SQLite index. What is missing: one id scheme across them, a thin top level, a deep layer with scope, screenshot sharing and change scores, and signals.

## 5. Proposed design

### 5.1 The layers

| Layer | What | Where | Read by |
|---|---|---|---|
| L0 | Launch summary: counts, failed tests (up to 10, then "+N more"), new and top signals | `launch.json`, field `summary` | `runs.summary` |
| L1 | Test summary: status, the failing step, first signs, visual notes, pointers | `record.json`, field `summary` | `runs.summary`, `runs.test` |
| L2 | Entries: steps, phrases, saves, resolves, calls, logs, errors, shots, signal hits | `log.jsonl` in the test's record folder | `log.find`, `log.get`, `log.tree` |
| L3 | Deep entries, only where depth was raised: polls, candidates, full values, driver calls, debug and trace logs | `deep.jsonl.gz` in the same folder | `log.deep` |
| Side | Browser events (`watch.ndjson`), frozen pages, pictures, the Playwright trace | as today, plus `shots/` per launch | their own tools, reached through pointers |

`record.json` stops carrying the full `events` array. It keeps its current small fields (steps, errors, entities, attachments) and gains `summary` and `files` (what exists and how big). The dense part moves to `log.jsonl`. Records stay the source of truth; the dashboard index stays derived.

### 5.2 Entry shape

One JSON object per line. Short keys, plain values, defaults left out.

```json
{"id":212,"t":4180,"k":"phrase","p":205,"st":12,"msg":"click the \"Pay\" Button","ok":false,"err":"covered by \"Cookie banner\"","ref":["img:3fa9c1d2e4b5","fz:007"]}
```

- `id`: a number, counted from 1 per test attempt, never reused. Written by the worker, so it costs nothing.
- `t`: milliseconds since the attempt started (smaller than an epoch time; the attempt's start is in `record.json`).
- `k`: kind: `test`, `block`, `step`, `phrase`, `save`, `resolve`, `call`, `log`, `error`, `shot`, `signal`, `trigger`, `hook`, `note`.
- `p`: the parent entry. Every block, flow, step and phrase opens an entry; what happens inside points to it. The tree comes free, and it matches PlayBlocks' blocks all the way down (principle 18).
- `st`: the step's index in the test (1-based), on every entry, so "error at step 12" is one field. The stable step key (`file:line:hash`) is written once, on the step's own entry, as `key`.
- `lvl`: only when not `info`.
- `ok`: only when false. `ms`: only on entries that end (blocks, steps, phrases, calls).
- `msg`: one line, clipped at 160 characters on write if longer; the full text goes to `d` or to a blob.
- `d`: the entry's own detail. Values over 2,000 characters (today's cut) go to a blob `blob:<sha12>` instead of being cut, so nothing is lost and nothing large sits in the line.
- `ref`: pointers to other things (section 5.3).

The closing state of a block or step is written as a second line with the same `id` and `end: true` (the JSONL stays append-only). Readers merge the two.

### 5.3 Pointers

One short string form, the same in log entries, MCP replies, the Workbench and the dashboard URL hash:

| Pointer | Means |
|---|---|
| `e212` | entry 212 of the current test attempt |
| `r7f3a/e212` | entry 212 of run `7f3a` (any unique fragment of a run id, as `records` already accepts) |
| `d212.4` | the 4th deep entry under entry 212 |
| `w118` | row 118 of the test's watch stream |
| `img:3fa9c1d2e4b5` | a picture, by the first 12 hex characters of its content hash |
| `img:3fa9c1d2e4b5@120,40,300,60` | a box inside that picture (CSS pixels) |
| `fz:007` | the frozen page of that test numbered 007 |
| `blob:9be1…` | a stored value too large for its entry |
| `sig:http-404` | a signal definition |
| `g3` | signal hit 3 of the attempt |

One resolver (library side, no Workbench dependency) turns any pointer into a location. The Workbench and the dashboard use it to open the right place; MCP tools accept pointers wherever they take an id.

### 5.4 Depth, by scope

A new cascading setting, `logDepth`, beside `diagnosis` (which stays the failure recording):

- `normal` (default): today's events, as entries.
- `deep`: adds wait polls, candidate lists from finds, every resolve with full values, hook and trigger checks, timing of each phrase part.
- `trace`: adds driver calls (Playwright actions, CDP messages where captured) and the page's own debug and trace console lines.

Set on the master block for a run, on any block, on a step, or with `PLAYBLOCKS_LOG_DEPTH` for one run (the launch block), like every setting (principle 18). Nested blocks inherit it; a lower `normal` turns it back down.

A second setting, `keepDeep`: `onFailure` (default) or `always`. Deep entries are written to a temporary file while the test runs and moved into the record only when the test, or the step that raised depth, failed or soft-failed. A pass keeps its L1 and L2 only. This is pickleball's "retain dense evidence for failures" idea, applied per block.

Deep entries go to `deep.jsonl.gz` as gzip members of 256 entries each, with an offset table at the end of the record (`files.deep.members`). `log.deep` reads one member, not the whole file.

### 5.5 The top-level summary

L1, written by the reporter when the attempt ends, in `record.json` as `summary`:

```json
{
  "status": "failed",
  "line": "FAIL at step 12/18 (e212): click the \"Pay\" Button: covered by \"Cookie banner\"",
  "first": [{ "sig": "something-went-wrong", "step": 9, "at": "e140", "img": "img:3fa9c1d2e4b5" }],
  "visual": "big change at step 9 (41%); steps 10 to 12 look the same as step 9",
  "investigate": false,
  "more": ["e212", "g1", "img:3fa9c1d2e4b5"]
}
```

The text form, used by `runs.summary --lines` and by the reporter's console line for failed tests:

```text
FAIL checkout > pays by card  4.2s  r7f3a
  step 12/18 e212  click the "Pay" Button: covered by "Cookie banner"
  first sign: "Something went wrong" at step 9 (e140, img:3fa9c1d2e4b5), 3 steps before
  visual: big change at step 9 (41%); 10 to 12 same picture
  more: log.get r7f3a/e212 | signals.first r7f3a | shots.timeline r7f3a
```

Rules: a passed test is one line; a failed test is at most about six lines; L0 lists only failed tests and signal counts. Every line ends in pointers, never in content.

### 5.6 Screenshots: stored once, compared step by step

**Identity "as a person sees it".** Two steps:

1. Exact: SHA-256 of the JPEG bytes, in the worker, right after the shot (it is a hash of bytes already in memory). Same hash, same file: the entry gets `img:<sha12>` and no new file is written or attached.
2. Perceptual: done off the test's path (section 5.6, "Where the work runs"). The picture is reduced to a 64 by 36 grid of average brightness and two colour channels, as pickleball did, which is about 7 KB of numbers in memory and nothing on disk. A cell changes when its brightness moves 24 or more (of 255), or its colour moves 36 or more. Then noise is removed: a group of changed cells that touch each other and cover at most 2 cells (on a 1280 by 720 page, about 40 by 40 pixels) is ignored. A blinking caret, a ticking seconds digit or a cursor's hover tint is that small. When nothing is left, the picture "looks the same" as the one it was compared with: the entry points at the earlier picture with `same: true`, and the new file is dropped (setting `visual.keepExact: true` keeps it). A project can also list volatile areas (selectors or boxes, `visual.ignore`) such as a clock in a header.

**Change score.** For each step with a shot: `chg`, the share of the screen that changed against the previous step's shot after noise removal, 0 to 1, shown as a percentage. It is step by step, so leaving a screen and coming back is two changes. `big: true` when `chg` is at or above `visual.bigChange` (default 0.3; a setting like any other). The changed areas are kept as up to 4 boxes, so a tool can say where without an image.

**Storage.**

- Pictures: `playblocks-results/<launch>/shots/<sha12>.jpg`, one file per distinct picture in the launch. Content addressing across launches is left out on purpose: retention prunes whole launches (3 days or 2 GB), and a shared pool would need reference counting.
- Grids: `playblocks-results/<launch>/shots/grids.bin`, one 6.9 KB grid per distinct picture, appended, with an offset table. Never in replies. Used by `shots.diff` and the cross-run comparison.
- Per test: each `shot` entry carries `img`, `chg`, `big`, `same`, `boxes`. Plus a small sequence for cross-run comparison in `record.json`: per step key, a 64-bit dHash and `chg` (16 bytes a step).
- Playwright attachments: a new picture is attached as today (`after: <phrase>`); a repeat is not attached again (the HTML report then shows fewer pictures; the PlayBlocks log shows all steps with their picture). This is an open question (section 7).

**Remote machines.** The runner on a remote machine sends the record and only pictures whose `img` id the receiver does not have yet (a "have" list per launch). Identical screens are sent once. This fits `docs/research/remote-machines.md` without a new channel.

**Where the work runs.** Never inside a step. The worker only hashes bytes. The grid, the change score and the perceptual dedupe run in the reporter (the main process) when the attempt ends, or in the remote runner's uploader before sending. JPEG decoding is needed for that; PlayBlocks decodes only PNG today (open question 1).

**Why not pickleball's measure.** One number (share of screen changed, after noise) is what the locked rules need: "looks different" for ReportPortal, "big change" for the timeline, "same picture" for dedupe. A weighted mix of five measures adds tuning without a decision it improves.

**Cross-run fingerprint.** For one test, the sequence of (step key, dHash, `chg`) from two runs, aligned by step key so an inserted step does not shift everything. `visual.compare` reports steps whose dHash distance is above 10 bits, and steps whose `chg` pattern differs (a step that used to change the screen and now does not). Information only, shown on the dashboard as a small strip per test; never an alert, never a failure.

**The ReportPortal rule** uses the same pieces: the failure's picture, plus the previous step's picture only when its `img` differs and `same` is not true.

### 5.7 Signals

**One registry, a cascading setting.** `signals` is a map of named items, like `hooks` and `triggers`: set on the master block, added to, switched off (`off`) or emptied (`inherit: false`) on any block below, readable as text and as blocks. PlayBlocks' defaults are a built-in definition, a locked block that a project references and can copy (principle 20).

```yaml
signals:
  something-went-wrong:
    about: >-
      The page showed a general error message. The app hit an error it did not explain.
      Look at failed requests and page errors around this step first.
    level: error            # info, warn or error: for sorting and colour only, never fails a test
    on:
      text: ["'something went wrong'", "'an unexpected error'", "'an error occurred'"]
  red-error-icon:
    about: A red error icon appeared on the screen.
    level: warn
    on:
      image: { file: signals/red-error-icon.png, likeness: 0.9 }   # whole picture or a crop
  server-5xx:
    about: A request to the server failed with a 5xx status.
    level: error
    on:
      log: { source: network, status: '>=500' }
  checkout-timeout:
    about: Our checkout service logged its own timeout code.
    on:
      log: { source: server, text: '"CHK-408"' }
    where: { url: '*/checkout/*' }        # optional: only where this holds
```

**Match kinds.**

- `text`: text on the screen. Read from the DOM where a frozen page or snapshot exists for that step, from OCR on the screenshot otherwise (desktop apps, canvas). The same quote styles as steps: double quotes keep case, single quotes ignore case, and the grammar's other styles. A plain string without quotes is a word match ignoring case. Visible text only (the human view), so a hidden error template in the DOM does not count.
- `image`: a picture file, whole or a crop, matched on screenshots. Search: both images reduced by 4, normalized correlation over the reduced screen, then the best few places checked at full size with the SSIM in `src/select/pixels.ts`. Scale is CSS pixels, as PlayBlocks' screenshots are.
- `log`: entries in PlayBlocks' log (L2 and L3), the watch stream (console, page errors, network, WebSocket), server logs a project points at (a file, or a service call that returns lines), and failure messages. Fields: `source`, `level` (any level, trace included, when it was recorded), `status`, `code`, `class`, `text` (quote styles, or `/regex/`).
- `where` (optional): limits a signal to URLs, apps, tags or steps.

`KNOWN_CAUSES` in `src/steps/investigate.ts` becomes a set of built-in `log` signals on failure messages. The "needs investigation" rule then reads one registry.

**Default signals** (each with an `about` written for people and agents):

- Text: "page not found" or "404"; "internal server error" or "500"; "something went wrong"; "an error occurred" or "unexpected error"; "try again later"; "service unavailable"; "access denied", "forbidden" or "not authorized"; "session expired", "you have been logged out" or "please sign in again"; browser error pages ("This site can't be reached", `ERR_` codes).
- Images: a red circle with a cross; a red or orange warning triangle; a broken-image icon. Small PNG templates shipped with PlayBlocks.
- Picture: a blank screen (one colour over 98% of the visible page, using `spread` from `pixels.ts`), not at the first step.
- Log: uncaught page errors; console errors; failed requests; 5xx responses; 4xx on fetch or XHR; certificate and proxy errors (from `KNOWN_CAUSES`).
- Composite, later: a spinner or loading text present across 3 or more consecutive steps.

A project switches any of these off on any block (`signals: { 404: off }` on a test that checks a 404 page on purpose).

**Hits.** Each hit is an entry of kind `signal`, written to `signals.jsonl` beside `log.jsonl`, so a later scan never rewrites the log:

```json
{"id":"g1","k":"signal","sig":"something-went-wrong","src":"text","st":9,"at":"e140","img":"img:3fa9c1d2e4b5","box":[412,220,380,28],"m":"Something went wrong","t":3120,"scan":"end"}
```

- `at` is the entry the evidence belongs to; `img` and `box` say where on which picture; `w118` or a line number when it came from a log.
- A picture shared by several steps (section 5.6) is scanned once. The hit lists the step range: `"st":[9,12]`.
- `scan` says when it was found: `end` (when the attempt ended), `later` (a later scan), `live` (a trigger checked it during the run).

**Passive, never in the way.** Signals never run inside a step and never change what a test does. Scans run:

- when an attempt ends, in the reporter, for failed tests (always) and for passed tests when `signalScan.passed` is `end`;
- later, for a whole launch, with `signals.scan` (CLI, MCP, or the dashboard's Rerun where it is live);
- within a time budget, `signalScan.budgetMs` (default 2,000 ms per failed test), cheapest first: log matches, then DOM text, then OCR, then images. A scan that ran out says so ("not checked: images, budget"), following the "honest unknowns" rule.

**The failure back-scan.** When a test fails, the reporter scans that test's distinct pictures and its log in step order and writes, for each signal that hit, where it first appeared and whether it was still there at the failure. This becomes `summary.first` and the "first sign" line in L1. An agent starts from "the error banner appeared at step 9, three steps before the failure", not from a raw log.

**Triggers stay separate.** Triggers are live and run inside the test by design. A trigger may use a signal as its condition (`on: signal "server-5xx"`); the trigger then pays the cost of checking it live, at its own safe point, under its own limits. The matcher is one library function, used by the passive scan and by triggers alike. A signal alone never acts.

**Hits as tracked things.** The dashboard index gains a `signals` table (run, test, launch, machine, signal, source, step, entry, picture, time, first). Hits are counted per signal over time and linked to runs, tests and machines (the machine comes from `$SYSTEM.host` in `launch.json`).

### 5.8 MCP tools

All are registry operations (CLI first, MCP and the Workbench forward to them, principle 9). Names follow PlayBlocks' dotted form (MCP shows `log_get`). Every reply is the usual envelope with `fields`, `limit`, `next` and `budget`; text clipped at 160 characters; a "+N more" line when cut. Every row carries its pointer. Images only when asked.

| Tool | Inputs | Output |
|---|---|---|
| `runs.summary` | `launch?`, `test?`, `status?`, `limit` | L0 for a launch, or L1 per test; `--lines` gives the text form |
| `log.find` | `run` or `launch`, `kind?`, `level?`, `step?`, `text?` (quote styles), `from?`/`to?` (entry or time), `limit`, `next` | entry heads: pointer, kind, step, `msg` |
| `log.get` | `ref` or `refs`, `around?` (n entries before and after), `fields?` | full entries; blobs stay pointers unless `expand: true` |
| `log.tree` | `ref` (a test, block or step), `depth` (default 1) | children, one line each, with counts: "e205 step 12 click … FAIL, 4 phrases, 1 error" |
| `log.deep` | `ref`, `kinds?`, `limit`, `next` | deep entries under one entry, reading one gzip member |
| `log.files` | `run` | paths and sizes, for direct access when really needed |
| `shots.timeline` | `run` | per step: picture id, `chg`, `big`, repeats collapsed ("steps 10 to 12: same as 9") |
| `shots.diff` | `a`, `b` (pictures or steps) | change share and up to 4 boxes; no image |
| `shots.get` | `ref`, `as`: `meta` (default), `thumb` (320 px wide), `image`, `crop` with `box` | metadata, or the picture |
| `signals.first` | `run` | for a failed test: each signal's first step, entry and picture, and whether it was there at the failure |
| `signals.list` | `run`, `test`, `launch` or `since`; `sig?`; `machine?`; `limit`, `next` | hits with pointers and counts |
| `signals.registry` | `at?` (a block, step or test; default the master block) | the effective signals there, each with where it was set (as `settings.show` does) |
| `signals.scan` | `run` or `launch`, `sigs?`, `budgetMs?` | runs the passive scan now and writes hits |
| `signals.try` | a signal definition, a `ref` (picture, run or launch) | dry run: what it would hit; for writing new signals |
| `visual.compare` | `test`, `runs` (two run ids; default: this run and the last pass) | steps whose picture or change pattern differs |

What makes them efficient:

- A pointer fetch is a seek, not a scan: the reporter writes an offset table for `log.jsonl` (entry id to byte offset, every 64 entries) into `record.json` under `files.log.offsets`.
- Repeated entries are collapsed in replies: "e300 to e340: 40 × wait poll for "Spinner" visible".
- Default replies hold ids, kinds, steps and one-line messages. Details, values, boxes and images are each one more call.
- The guide (`guide/`) gets one short chapter: start at `runs.summary`, follow the pointers it prints. The ladder is the tool order, not a rule to remember.

Today's `records.errors`, `runs.log`, `frozen.steps`, `diagnose` and `triage` stay; `runs.log` reads `log.jsonl` instead of the `events` array. `runs.summary`, `log.find`, `log.get` and `signals.first` join `CORE_TOOLS`; the rest are reached through `ops` and `op`, as today.

### 5.9 Workbench and dashboard

Both read the same files through the same operations; nothing is implemented twice.

- **Run view (Workbench).** The test's L1 at the top. Below it the block tree from `log.tree`: each block collapsed to one row with its status, time and counts; expanding a block calls `log.tree` one level down; a row with deep entries shows a "deep" marker that calls `log.deep`. A picture strip beside the steps: a thumbnail per distinct picture, a bar per step for `chg`, big changes marked, repeated pictures drawn as one wide tile. Signal hits are coloured pins on the steps and on the picture boxes. Clicking any pointer opens its place (the one resolver).
- **Dashboard.** The timeline gains signal marks on run bars, and a Signals page: each signal with its `about`, a count over time, the tests, runs and machines it hit, and "new in this launch". Clicking a hit opens the run at its entry with the picture and the box drawn. The search gains `signal:` and `machine:` keys (same `search.js`). A per-test strip shows the cross-run picture comparison as information.
- **Links.** The dashboard URL hash is the pointer (`#r7f3a/e212`, `#img:3fa9c1d2e4b5@412,220,380,28`), so an agent can hand a person a link that opens the right place.

## 6. Build order

Each step is usable on its own.

1. **Entry ids and `log.jsonl`.** Ids, parents, step index, short keys, append-only end lines; the reporter writes `log.jsonl` and the offset table; `record.json` drops `events` and gains `files`. `runs.log` and the dashboard indexer read the new file.
2. **Pointers and the resolver**, plus `log.get`, `log.find`, `log.tree`.
3. **L1 and L0 summaries**, `runs.summary`, and the reporter's console line for failed tests.
4. **Screenshots stored once by exact hash** in the worker; `img:` ids; `shots/` per launch; attachments only for new pictures.
5. **Grids, change scores, perceptual dedupe and noise removal** in the reporter; `shots.timeline`, `shots.diff`, `shots.get`. The ReportPortal block uses them.
6. **`logDepth` and `keepDeep`**, `deep.jsonl.gz` in members, `log.deep`.
7. **The signal registry and matchers** (log first, then DOM text, then OCR, then images), `signals.jsonl`, `signals.registry`, `signals.try`; `KNOWN_CAUSES` moved into it.
8. **The failure back-scan** and `summary.first`; `signals.first`.
9. **Later scans and the dashboard**: `signals.scan`, the `signals` index table, the Signals page, timeline marks.
10. **Cross-run comparison** (`visual.compare`, dashboard strip) and triggers that react to signals.
11. **Remote "send once"**, with the remote-machine runner when that work is locked.

## 7. Open questions for Dan

1. **JPEG decoding.** Change scores need the pictures decoded. Options: (a) the `jpeg-js` package (pure JavaScript; its license must be checked against the allowed list before use); (b) a small decoder of our own that reads only each 8 by 8 block's average (enough for a 64 by 36 grid, no full decode); (c) store PNG instead of JPEG (larger files). Recommendation: (b), no new dependency.
2. **Playwright attachments for repeated pictures.** Attach only new pictures (smaller reports and uploads, but Playwright's HTML report shows fewer pictures), or attach every step as today and share only inside PlayBlocks' own files?
3. **Default `logDepth` for Workbench runs.** `normal` everywhere, or `deep` with `keepDeep: onFailure` for Workbench runs, since only failures pay for it?
4. **Scanning passed tests.** At the end of each attempt (costs main-process time on big runs), or only in a later `signals.scan` (default off)?
5. **Default thresholds.** Cell change 24 brightness or 36 colour, noise up to 2 cells, big change at 30%. Fine as starting values, to be tuned against real runs on Casita PC?
6. **Server logs as a signal source.** Should the first version read only PlayBlocks' log and the browser's watch stream, with server logs (files, service calls) later?
7. **Setting names.** `logDepth`, `keepDeep`, `signals`, `signalScan`, `visual` (with `bigChange`, `keepExact`, `ignore`). Any you would rather call differently?
