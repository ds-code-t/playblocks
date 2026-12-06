# Session B: dense logs and query tools that replace grep

Engine: Grok CLI (Build), model Grok 4.7. Grok Heavy (grok.com) was not reachable from this run. This is the Grok Build session for B.

Research base: `main` at `1bc9a73` (`1bc9a73cab53e341f1ae158990d25560234de578`), subject "Grok prompt: light ML libraries for Node (session D)". This clone was already on `review/grok-ai-logs-and-screens-2026-12-06` at that commit. No checkout, merge, or pull was used to move the branch.

`docs/research/ai-efficient-logs-deep-research.md` is not in the tree at that commit. There is no Claude write-up here to line up against. The comparison below is with `docs/research/agent-logs-and-signals.md` and with `docs/design.md` (Decisions from the review, part 6, and Composite snapshots). Those win where this note disagrees with them. Nothing here is built.

The rule used: name the question an agent asks, then the tool that answers it, then the file that makes that tool cheap. A library earns a place only when the gain is large. A few milliseconds on one test does not.

Raw numbers and the scripts: `docs/review/grok-ai-logs-and-screens-2026-12-06/B/`. How to rerun: `B/README.md`.

## What was measured

One Node process, synthetic logs, seed `20261206`.

- 100 attempts, 600 events each, 60,000 events.
- JSONL file: 7,202,351 bytes.
- Planted once: `CHK-408-UNIQUE-TOKEN` at id 24451, run 40, step 9.
- Planted 80 times: a `TypeError` stack (20 failed attempts, 4 copies each).
- Planted error codes: `ERR_CONNECTION_RESET` 15, `ERR_CERT_AUTHORITY_INVALID` 10, `ERR_NETWORK_CHANGED` 8.
- Each attempt also has 60 identical `webpack-hmr heartbeat 200` lines, network rows, DOM summaries, one Lighthouse score line, and one vitals line.

Times are the median of 5 runs after one warmup, except builds (one run) and the 240,000-event parse (median of 2). The machine reported 32 logical processors and 64 GB. The bench used one process. Node `v22.18.0`, SQLite `3.50.2`, FTS5 compiled in (`ENABLE_FTS5` from `PRAGMA compile_options`).

A "rough token estimate" below is the UTF-8 byte length divided by 4. It is an estimate, not a tokenizer count.

## 1. One dense log, or several files with one index

An agent debugging a failed PlayBlocks test asks six questions:

1. What failed, in a few lines?
2. Where did this text first appear?
3. Where has this error shown up in other runs?
4. What changed between this step and the one before?
5. What did the browser do around that step (console, network, DOM)?
6. Was the page slow, or did Lighthouse flag something?

Those questions already have homes in this repo. Putting every source into one JSONL file makes each of them worse.

| Question | Tool that already fits | File that tool wants | Leave out of the line |
| --- | --- | --- | --- |
| What failed | A short summary, then `records.errors` and `diagnose` | `record.json` field `summary`, plus the error rows | Stacks, pictures, DOM |
| Where did this text first appear | A forward scan that stops, ordered by entry id | `log.jsonl`, one JSON object per line | A second copy of the same text inside SQLite |
| Same error across runs | Columns: run, test, step, code, message head | The dashboard SQLite index, which already has `errors` and `logs` (`src/dashboard/indexer.ts`) | Full-text rank |
| What changed since the last step | A filter on `(run, step)` and a diff of status, url, and error heads | Those columns, plus the entry id | A search engine |
| Console, network, DOM | `watch` (`src/watch/README.md`): one flat row, `seq` cursor, DOM already summarised four times a second, network joined by id | `watch.ndjson` for a failed test | A second copy of every row inside `log.jsonl` |
| Slow page, audits | `vitals` (one small object) and `audit` (scores, full HTML on disk) | One log line with the scores and a path | The Lighthouse JSON tree and the HTML |
| Replay one action | Playwright's trace viewer | The trace zip linked from the run record, which the design already says to link and not copy (`docs/design.md`, Run records) | `trace.trace`, DOM snapshots, screencast frames |
| What was on screen | The composite snapshot and its pre-map (role, name, text, id, section) | The snapshot file | The canonical HTML inside the log |

DevTools, as far as an agent needs them, are already the watch stream: console, page errors with up to 20 frames, network, WebSocket, dialog, download, navigation, popup, the person's input, DOM mutation summaries, and Chromium's violation log. `diagnose` turns the recent rows into a short text. `vitals` reads Performance observers and `Performance.getMetrics` (JS heap, nodes, layouts, style recalcs, script and task time). That is the right depth for a log line. A Chrome performance trace or a Playwright trace is the thing you open when the one-line vitals are not enough.

Playwright's trace is a zip of JSONL plus blobs: `trace.trace`, `trace.network`, `trace.stacks`, and `resources/` (DOM snapshots and screencast frames). The viewer shows before, action, and after snapshots per action. Documented at [Trace viewer](https://playwright.dev/docs/trace-viewer) and [Tracing](https://playwright.dev/docs/api/class-tracing). A local trace was not captured in this session (NOT RUN: the format is documented, and a browser download was not needed for the query questions). Copying that zip into `log.jsonl` would mix multi-megabyte DOM snapshots into a file whose useful operation is a byte scan.

Lighthouse was not run here (NOT RUN). Chrome DevTools MCP already splits it the way PlayBlocks' `audit` does: `lighthouse_audit` returns scores and failing audits, and writes the full report to disk. Performance is a different tool (`performance_start_trace`), and the raw trace goes to `trace.json` or `trace.json.gz` only if a path is set ([tool reference](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md)).

The composite snapshot stays a tree. Its pre-map is the index for "what text was on screen". A log search does not replace `select`. Design: `docs/design.md`, Composite snapshots, Pre-map and Offline queries.

### The log line

Agree with `docs/research/agent-logs-and-signals.md` section 5.1 and 5.2 on the shape: one JSON object per line, numeric `id` per attempt, `t` as milliseconds since the attempt started, short kind, parent, step index, message clipped on write, large values as blob pointers. JSON Lines is the right body because a writer appends and a reader can stop at the first hit ([jsonlines.org](https://jsonlines.org/)).

Each line that points at another store carries one pointer and nothing else:

| Pointer | Points at |
| --- | --- |
| `w118` | watch row 118 of this attempt |
| `img:` plus a content hash | the picture store (session A; this note does not design it) |
| `fz:` | a frozen page |
| `audit:` | the Lighthouse HTML path |
| `trace:` | the Playwright trace zip |
| `snap:` | the composite snapshot for that step |

`record.json` keeps the summary and the file sizes. It stops carrying the full `events` array, as that research note already says. The dashboard index stays a derived view (principle 11 in `AGENTS.md`).

Deep rows (polls, candidate lists, driver calls) stay in `deep.jsonl.gz`, written only where `logDepth` was raised, and kept only on failure when `keepDeep` says so. That matches open items 34 and 38, which are still open. This session does not pick those defaults.

## 2. Query engines

The questions, and the engine that answered them on the 7.2 MB file:

| Question | Winner on this file | Median | What lost, and why it still matters |
| --- | --- | --- | --- |
| Where did `CHK-408-UNIQUE-TOKEN` first appear | Byte scan (`Buffer.indexOf`) | 0.607 ms, 1 hit | SQLite `LIKE` 1.686 ms. FTS5 is the wrong tool until the text is quoted and tokenised. |
| How many `TypeError` lines | FTS5 `MATCH 'TypeError'`, count | 0.027 ms, 80 hits | Byte scan 0.511 ms. Both are far under 100 ms. |
| Same code, exact | `codes` table, `min(id)` | 0.022 ms, id 24451 | Trigram index, below. |
| Step 12 errors and HTTP 400+ for run 40 | SQLite index on `(run, step)` | 0.030 ms, 5 rows | In-memory scan of the 60,000 objects: 0.293 ms, same 5 rows. |
| Regex `ERR_[A-Z0-9_]{3,}` | Scan the buffer with a JavaScript `RegExp` | 1.964 ms, 33 hits | The same pattern registered as a SQLite function: 22.5 ms. FTS5 has no regex ([FTS5 query syntax](https://www.sqlite.org/fts5.html#full_text_query_syntax)). |
| Entry by id | Offset table, one slice of the buffer | 0.001 ms | Building the table: 4.726 ms, 240,000 bytes (one `uint32` per line). |
| Parse every line to an object | `JSON.parse` on each line | 37.8 ms for 60,000 lines; 0.341 ms for one attempt (600 lines) | This is the cost of loading the log into a JavaScript search library. |

A 4x file (28,809,404 bytes, the same bytes repeated, 240,000 lines) took 3.07 ms to count the token and 144 ms to parse. The 4x file was read just after it was written, so the pages were warm. A cold 2 GB disk read was not measured.

Inference, labelled as such, from the warm 4x point: a byte count over a 2 GB log would be about 3.07 ms × (2 × 1024³ / 28,809,404) ≈ 230 ms. Parsing that file would be about 144 ms × the same ratio ≈ 11 s. The design's retention cap is 2 GB or 3 days for the whole run record, pictures included (`docs/design.md`, Run records), so a log file alone is smaller than that. The practical reading: scanning bytes stays cheap up to the cap; parsing the whole cap into objects does not.

### SQLite, and the dashboard's sql.js

`node:sqlite` on this Node has FTS5, the trigram tokenizer, `snippet()`, and `bm25()`. SQLite is public domain ([copyright](https://www.sqlite.org/copyright.html)). No new package.

Build of the full database (rows, two indexes, a code table, unicode61 FTS5, trigram FTS5): 248 ms, file 15,917,056 bytes. Page sizes from `dbstat`:

| Object | Bytes |
| --- | --- |
| `events_tri_data` (trigram index) | 7,041,024 |
| `events` (full messages stored again) | 4,546,560 |
| `events_fts_data` (unicode61) | 1,208,320 |
| `ix_k` | 1,032,192 |
| `ix_run_step` | 782,336 |
| `events_tri_docsize` | 589,824 |
| `events_fts_docsize` | 589,824 |
| `codes` plus the small FTS config pages | 4,096 each |

A second database with the messages, a `(run, step)` index, and one FTS5 table at `detail=none`: 5,959,680 bytes, built in 214 ms. `detail=none` is the FTS5 option that stores only the row id per term ([detail option](https://www.sqlite.org/fts5.html#the_detail_option)).

The trigram index is larger than the JSONL file it indexes, and the byte scan was already 0.6 ms. It does not earn its bytes.

`snippet()` on the first TypeError returned 97 characters:

```text
[TypeError]: Cannot read properties of undefined (reading 'total')
    at checkout (https://shop…
```

That is the right shape for a reply. It is also available by slicing the JSONL line. FTS5 is not required for it.

PlayBlocks' dashboard uses `sql.js` `1.13.0` (`package.json` and `package-lock.json`). That build's `PRAGMA compile_options` lists `ENABLE_FTS3` and `ENABLE_FTS3_PARENTHESIS`. It does not list `ENABLE_FTS5`. Opening the FTS5 database with sql.js failed: `no such module: fts5`. A plain table (3,101 error, network, and log rows, message heads cut at 160 characters, 241,664 bytes) opened and answered the step-12 filter in 9.1 ms with 5 rows.

So: FTS5 can live in a Node-only index file. It cannot live in the database the dashboard opens with sql.js 1.13.0. The dashboard search stays ordinary SQL, which it already is (`src/dashboard/site/search.js`).

`better-sqlite3` was not installed. It is MIT and it also has FTS5, and it is a native addon. `node:sqlite` already answers the same queries. A second SQLite does not earn a dependency.

### DuckDB and Parquet

NOT RUN. Neither was installed.

DuckDB's Node API is MIT and it needs a native binary ([@duckdb/node-api](https://www.npmjs.com/package/@duckdb/node-api), [@duckdb/node-bindings](https://www.npmjs.com/package/@duckdb/node-bindings)). Published sizes for the Windows x64 bindings are on the order of tens of megabytes unpacked. DuckDB adds columnar scans, `read_ndjson`, a JSON type, SQL regex, and approximate aggregates ([JSON loading](https://duckdb.org/docs/2.0/data/json/overview.html), [regex](https://duckdb.org/docs/stable/sql/functions/regular_expressions.html)). On this corpus the slow questions were already under 2 ms with a scan or with SQLite. A native engine does not clear the bar.

Parquet is a column file with a footer written after the row groups ([file format](https://parquet.apache.org/docs/file-format/)). Appending one log line rewrites the footer or starts a new file. The live log is appended while the test runs (`src/records/events.ts` appends one line at a time). Parquet is a reasonable export. It is a poor live log. `hyparquet` and `hyparquet-writer` are MIT; `parquet-wasm` is MIT OR Apache-2.0. None was installed. NOT RUN.

ClickHouse, Loki, and VictoriaLogs are servers. A plain `npx playwright test` has to keep working with files in the results folder (principle 12). They stay out.

### Compression

Whole-file compression of the 7,202,351 byte JSONL, in Node's `zlib`, no extra package. zstd is in this Node (`process.versions.zstd` is `1.5.7`). The zstd APIs are marked experimental in the Node 22 zlib docs ([zlib](https://nodejs.org/docs/latest-v22.x/api/zlib.html)).

| Codec | Compress | Compressed bytes | Ratio | Decompress |
| --- | --- | --- | --- | --- |
| gzip | 35.4 ms | 543,778 | 13.2× | 6.2 ms |
| brotli, quality 4 | 24.5 ms | 511,227 | 14.1× | 6.9 ms |
| zstd, default | 6.8 ms | 500,099 | 14.4× | 6.2 ms |

The deep file should be gzip. The 44 KB gap between gzip and zstd on a 7.2 MB file is not a reason to depend on an experimental API. Decompressing the whole file costs about 6 ms, then a scan works. That is fine for a deep file read at the end of an investigation. It is a bad fit for "read entry 212" on the hot log, which is why `log.jsonl` stays plain and the deep file is the one that is compressed. Member-wise gzip (the 256-entry members in the existing research note) was not measured (NOT RUN). The idea still matches the tool: `log.deep` should read one member.

Public JSON compression ratios were not used. The table is this file only. Repetition is high here (the heartbeat line, the copied stack), so a log of unique lines will compress less. Do not treat 13× as a forecast.

## 3. Text matching

Four libraries were installed in the scratch folder and timed. Licenses are from each package's `package.json`.

| Library | Version | License | Build | Query | Found the planted rows? |
| --- | --- | --- | --- | --- | --- |
| MiniSearch | 7.1.2 | MIT | 149 ms, RSS about +22 MB, JSON export 5,270,083 bytes | `TypeError`: 0.053 ms, 80 hits. The unique code: 3.079 ms, hit id 24451 | Yes, on all 60,000 rows |
| FlexSearch | 0.7.43 | Apache-2.0 | 201 ms, RSS about +49 MB | `TypeError`: 0.002 ms, 80 hits. The unique code: 0.232 ms, hit id 24451 | Yes |
| Lunr | 2.3.9 | MIT | 194 ms for ids 20001–40000 only (20,000 docs) | `TypeError`: 0.069 ms, 28 hits. `CHK`: 0.017 ms, id 24451 | Yes, inside that window. 28 is all of the TypeErrors in that id range (7 failed attempts × 4) |
| Fuse.js | 7.1.0 | Apache-2.0 | 11.8 ms to wrap the same 20,000 docs, threshold 0.3 | `TypeError`: 35.7 ms. The unique code: 100 ms, top hit id 24451, score 0.060 | Yes, and it was the slow one |

RSS is after `global.gc()`. The SQLite build's RSS delta was negative, so these RSS figures are a rough look, not a precise size.

The build is the whole story. An agent that asks one question pays 150–200 ms and tens of megabytes to build MiniSearch, FlexSearch, or Lunr, then gets an answer the byte scan already had in 0.6 ms. Fuse scans on every query: 100 ms on 20,000 documents, and its own docs describe it for small and medium in-memory lists ([Fuse](https://www.fusejs.io/getting-started.html)). Lunr's index is immutable; a new line means a rebuild ([prebuilding](https://lunrjs.com/guides/index_prebuilding.html)). None of these is a regex engine.

### Tokenisers drop the match, or they match the wrong line

A one-row check in the follow-up:

| Stored text `TimeoutError: deadline exceeded` | Result |
| --- | --- |
| unicode61 FTS5 `MATCH 'error'` | no row |
| unicode61 `MATCH 'TimeoutError'` | the row |
| trigram `MATCH 'error'` | the row |
| `LIKE '%error%'` | the row |

unicode61 splits on punctuation and matches tokens ([unicode61](https://www.sqlite.org/fts5.html#unicode61_tokenizer)). `error` is not a token of `TimeoutError`. A byte scan and `LIKE` both see it.

The trigram query `MATCH 'CHK-408-UNIQUE-TOKEN'` threw `no such column: 408`. The hyphen is minus to the FTS5 query parser unless the string is quoted. Quoted, `MATCH '"CHK-408-UNIQUE-TOKEN"'` returned id 24451 in 0.099 ms. The short query `MATCH 'UNIQUE'` returned ids 21, 22, and 23 first. Those lines are the React warning "Each child in a list should have a unique key", which contains the letters `unique`. The real code is id 24451. A trigram query is a substring search, so a short piece of an error code hits ordinary words.

Error codes belong in their own column. The `codes` table answered `CHK-408-UNIQUE-TOKEN` in 0.022 ms and does not depend on quoting rules.

### The three questions

**Where did this text first appear?** Scan `log.jsonl` in id order and stop. On one attempt that scan is a fraction of a millisecond (the first attempt, which does not contain the planted code, scanned in 0.002 ms). If the text is an `ERR_…` or `CHK-…` code, look it up in the code column and take `min(id)`. Ranked search returns a score order. FTS5's own docs say a `MATCH` without `ORDER BY` is an arbitrary order, and `ORDER BY rank` is relevance, where `bm25()` is lower-is-better ([bm25](https://www.sqlite.org/fts5.html#the_bm25_function)). First appearance is `ORDER BY id`, or a scan that stops.

**Find this error across runs.** The dashboard tables `errors` and `logs` already have run, step, and message. A code column on top answers the exact code. A byte scan or `LIKE` answers a phrase. FTS5 answers a word (`TypeError`) faster (0.027 ms versus 0.511 ms) and can return a snippet. At this size both are instant. Build that FTS5 file only as a Node-side index, at the end of the run, the same way the dashboard index is rebuilt. Do not open it with sql.js.

**What changed between this step and the last?** A diff of two step slices. For run 40, step 12 against step 11, the useful answer is: `POST /api/checkout` went from 200 to 500, and the TypeError appeared, with the first application frame kept. Dumping every event of those two steps was 11,816 bytes. The diff was 239 bytes. Text search does not produce that diff. The `(run, step)` index does.

### Libraries named in the brief, not installed

Checked from their project pages by a research pass, not from a local install. NOT RUN as benchmarks.

| Library | License | Why it stays out |
| --- | --- | --- |
| `@orama/orama` | Apache-2.0 ([npm](https://www.npmjs.com/package/@orama/orama)) | Another in-memory index. The four that were timed already lost to a scan. |
| Rust `tantivy` and Node bindings (`tantivy`, `@harperfast/fulltext`) | Rust crate MIT; bindings MIT or Apache-2.0 ([tantivy](https://github.com/quickwit-oss/tantivy)) | Native addon, several small bindings. FTS5 is already in Node. |
| `@vscode/ripgrep` | MIT ([repo](https://github.com/microsoft/vscode-ripgrep)) | Ships an `rg` binary. The bench's `indexOf` and `RegExp` are the same kind of scan, inside the process, with no binary. |
| `ripgrep` on npm (WASM build) | MIT ([npm](https://www.npmjs.com/package/ripgrep)) | Same job as the in-process scan. |
| `ripgrep-node` | GPL-3.0-or-later ([npm](https://www.npmjs.com/package/ripgrep-node)) | Research only. Not a runtime dependency. |
| `re2` | BSD-3-Clause ([npm](https://www.npmjs.com/package/re2)) | Native addon. Worth it only if agents pass untrusted patterns and a backtracking `RegExp` is a risk. PlayBlocks' own `watch` match is `re:<regex>` today. A linear-time engine is a later hardening, not a search feature. |
| `tiny-trie` | MIT | Membership of a word list. It does not record where a line was. |

## 4. Token-efficient answers

On this corpus the engine times are small. The answer size is not.

| Answer | Bytes | Lines | Rough tokens (bytes ÷ 4) |
| --- | --- | --- | --- |
| All 80 TypeError lines, full stacks | 51,635 | 80 | 12,909 |
| The same error, folded: message, first app frame, count, first id, last id | 173 | 3 | 44 |
| First 20 hits, each message clipped to 160 characters | 1,711 | 20 | 428 |
| Five-line summary with pointers | 289 | 5 | 73 |
| 60 heartbeat lines from one run | 5,964 | 60 | 1,491 |
| Those 60 lines folded to one span | 45 | 1 | 12 |
| Every event of steps 11 and 12 | 11,816 | 80 | 2,954 |
| The step diff | 239 | 5 | 60 |

Folding the stack is 298 times fewer bytes (51,635 / 173). Folding the heartbeat is 132.5 times fewer (5,964 / 45). The step diff is 49 times fewer (11,816 / 239). That is the gain that changes what an agent can do. A faster index does not.

The fold used here keeps the error line and the first frame that is outside `node_modules` and `playwright-core`, then a count and the first and last ids. The same rule is what `docs/research/agent-logs-and-signals.md` describes as a one-line stack head.

### What other MCP servers do

Playwright MCP ([capabilities](https://playwright.dev/mcp/capabilities)): `browser_console_messages`, `browser_network_requests`, and `browser_network_request` (the list, then one body). `browser_snapshot` can take a `filename` and stay out of the reply. `browser_find` searches the snapshot and returns a few lines, which is cheaper than the whole tree. Tool groups are capabilities so the model does not see every tool. The README's argument for a short tool list matches PlayBlocks' `CORE_TOOLS` (`src/mcp/server.ts`).

Chrome DevTools MCP ([tool reference](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md)): `list_console_messages` and `list_network_requests` return every row unless `pageSize` is set. `includeStackTraces` is opt-in because it grows the reply. `get_console_message` and `get_network_request` fetch one. Network and console bodies can be written to a path instead of inlined. `lighthouse_audit` returns scores and saves the full report. `performance_analyze_insight` returns one named insight, and the raw trace is a file. Input tools default `includeSnapshot` to false.

Grafana's `query_loki_logs` defaults to 10 lines and a server max of 100, asks for one extra row to detect truncation, and returns `linesReturned`, `maxLinesAllowed`, and a truncated flag ([mcp-grafana](https://github.com/grafana/mcp-grafana)). `query_loki_stats` and `query_loki_patterns` return counts and patterns, not lines. There is no cursor, because Loki has none ([issue 761](https://github.com/grafana/mcp-grafana/issues/761)).

ClickHouse MCP caps result bytes with `CLICKHOUSE_MCP_MAX_RESULT_BYTES` and sets `truncated` ([README](https://github.com/ClickHouse/mcp-clickhouse/blob/main/README.md)). `list_tables` pages with `page_size` default 50 and a `page_token`.

Datadog splits `search_datadog_logs` (lines) from `analyze_datadog_logs` (SQL aggregates) ([tools](https://docs.datadoghq.com/mcp_server/tools/)). CloudWatch's `execute_log_insights_query` returns a query id; `get_logs_insight_query_results` fetches the rows ([cloudwatch-mcp-server](https://github.com/awslabs/mcp/blob/main/src/cloudwatch-mcp-server/README.md)).

Elastic's Agent Builder `execute_api` returns the raw body and truncates oversized responses; the docs tell the agent to narrow with filters and field lists ([tools](https://www.elastic.co/docs/explore-analyze/ai-features/agent-builder/tools)).

PlayBlocks already has the same pieces: `fields`, `where`, `limit`, `next`, and `budget` (reply characters). When the budget cuts a reply, the full JSON goes to `.playblocks/out/` and `trunc.file` points at it (`docs/design.md`, Operation registry). The log tools should use that path, and they should fold before they spend the budget. A page of 20 clipped rows in this bench was 1,711 bytes, which fits in a 4,096 character budget with room for a "N more" line.

### What the research says

Lost in the Middle (Liu et al.) found a U-shaped accuracy curve: relevant text at the start or the end is used more than the same text in the middle ([arXiv 2307.03172](https://arxiv.org/abs/2307.03172)). A long tool result pushes the question into the middle. A short result with the pointer at the end avoids that.

Anthropic's tool-writing note says to return the high-signal fields and to paginate, filter, or truncate. It says Claude Code restricts tool responses to 25,000 tokens by default ([Writing tools for agents](https://www.anthropic.com/research/writing-tools-for-agents)). The context-engineering note says Claude Code keeps lightweight identifiers and uses `head` and `tail` so the full object stays out of context, and that clearing old tool results is a light form of compaction ([context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)). 25,000 tokens is a ceiling. Dan's rule is stricter: the default reply should be the summary, and 4,096 characters is about 1,000 rough tokens.

SWE-agent shows at most 100 lines of a file, and collapses older observations to one line. In their ablation, 100 lines scored 18.0, the full file scored 12.7, and keeping the full history scored 15.0 ([arXiv 2405.15793](https://arxiv.org/abs/2405.15793)). The Complexity Trap reports that, in their SWE-bench Lite-50 runs, observation tokens were about 84% of an average SWE-agent turn, and that masking old observations halved cost against the raw agent ([arXiv 2508.21433](https://arxiv.org/abs/2508.21433)).

LLMLingua reports up to 20× prompt compression with little task loss on its benchmarks ([EMNLP 2023](https://aclanthology.org/2023.emnlp-main.825/)). That is a model in front of the prompt. PlayBlocks can get a larger cut by folding stacks and repeats before the model sees them, which needs no model. A compression model is out of scope for this session (session D).

## 5. MCP tools

Names are the registry's dotted form. MCP shows underscores (`log_find`). Every one is a read. Each reply is the usual envelope. Text in a row is clipped at 160 characters. Repeats collapse to `e300 to e359: 60 × webpack-hmr heartbeat 200`. Stacks collapse to the message plus the first frame outside `node_modules` and Playwright. Images and trace bytes are never in the default reply. `budget` is characters, which is what the registry already counts. The rough token column is bytes ÷ 4 of that character budget, an estimate.

Default page is 20 rows. Hard max is 100, matching the Grafana cap and the SWE-agent 100-line view. A cut reply ends with the count still waiting and `next`. Raising `budget` is allowed. The default is the small one.

| Tool | Inputs | Output | Default budget | Rough tokens |
| --- | --- | --- | --- | --- |
| `runs.summary` | `launch?`, `test?`, `status?`, `limit` | Passed test: one line. Failed test: at most about six lines, each ending in a pointer (`e212`, `w118`). Signal hits as "first sign", when that scan exists. | 1,500 | 375 |
| `log.find` | `run` or `launch`, `kind?`, `level?`, `step?`, `text?`, `from?`, `to?` (entry id or ms), `limit`, `next` | Heads: pointer, kind, step, clipped message. `text` is a byte scan in id order, so the first row is the first appearance. Set `order` to `rank` only if an FTS index exists. | 4,096 | 1,024 |
| `log.get` | `ref` or a short list, `around?` (default 0) | The entry. A stack is folded. `around` adds that many neighbours, also folded. Blobs stay pointers. | 4,096 | 1,024 |
| `log.diff` | `run`, `step`, `against?` (default the previous step) | Status and url changes, new error heads, DOM added/removed totals, folded repeats. The measured diff was 239 bytes; the budget leaves room for a few more hunks. | 1,500 | 375 |
| `log.codes` | `code`, `launch?` or `since?`, `limit`, `next` | Exact code column. First id, count, run, step. No FTS query syntax. | 2,000 | 500 |
| `log.tree` | `ref` (test, block, or step), `depth` (default 1) | One line per child: pointer, status, time, counts. | 4,096 | 1,024 |
| `log.deep` | `ref`, `kinds?`, `limit`, `next` | Deep rows under that entry. Read one gzip member. | 4,096 | 1,024 |
| `log.files` | `run` | Names and sizes of the log, the watch file, the trace, the audit, the snapshots. Paths only when asked. | 2,000 | 500 |

Tools that stay as they are:

| Tool | Budget to apply | Why it stays |
| --- | --- | --- |
| `diagnose` | 2,000 | It is already the short text for the live session. |
| `watch` | 4,096, and the existing `since` cursor | Live console, network, DOM. `match` of `re:` stays the regex path. |
| `runs.log` | 4,096 | The spec's step and value view. It should read `log.jsonl` once that file exists. |
| `records.errors` | 2,000 | Failures with the kinds it already returns. |
| `vitals` | 1,500 | One object. It is already small. |
| `audit` | 2,000 for the scores and the failed audit titles. The HTML stays behind `audit.report`. | Same split Chrome uses. |
| `snap`, `find`, `select` | Existing `limit` and `budget` | The composite. A log tool does not search the HTML. |

`runs.summary`, `log.find`, `log.get`, and `log.diff` belong on the default MCP list, next to `diagnose` and `runs.log`. The others are reached with `ops` and `op`, which is how the long tail already works. A long default list costs tokens before the first call. Playwright MCP hides tool groups for that reason.

`log.find` with a `text` and no rank replaces the grep an agent runs today. `log.codes` replaces the grep for `ERR_` and `CHK-` codes. `log.diff` replaces reading two steps and comparing them by eye. `log.get` is the zoom. The guide line for agents is: start at `runs.summary`, follow the pointer, stop when the line answers the question.

A pointer is the same string the Workbench and the dashboard can open. Agree with the existing note's pointer table (`e212`, `r7f3a/e212`, `w118`, `img:…`). This session adds nothing to the picture pointers.

## Where this agrees with the existing log note

`docs/research/agent-logs-and-signals.md` is the design these tools should extend.

- The ladder is right: summary, then entries, then deep, and the tool stops at the first layer that answers.
- `log.jsonl` plus an offset table is right. Measured: 4.7 ms to build, 0.001 ms to read one entry, 240 KB of offsets for 60,000 lines.
- Folding repeats, clipping at 160, a page, a cursor, and a character budget are right. The folded answers in section 4 fit in a few hundred bytes.
- The trace stays a link. Watch stays its own file. The snapshot stays a tree.
- Step, kind, and time as columns are what make "what changed" a filter.
- A JavaScript search library is not in that note. This session agrees with leaving them out. The timings are the reason.

## Where this differs

- Trigram FTS5 does not belong in the first build. The index was 7,041,024 bytes, an unquoted code threw `no such column: 408`, and `MATCH 'UNIQUE'` hit "unique key" before the planted code. Exact codes go in a column.
- unicode61 FTS5 is optional and Node-only. It is faster for a whole word (0.027 ms versus a 0.511 ms scan) and both are instant at 7.2 MB. sql.js 1.13.0 cannot open the file. Ship the column index and the byte scan first. Add a Node-side FTS5 file later if a real retained log makes the scan slow. The warm-file inference at 2 GB is still a fraction of a second for a byte count.
- Do not store the message body twice. The `events` table with full messages was 4,546,560 bytes beside a 7,202,351 byte JSONL. Store id, run, step, time, kind, status, url, code, and the byte offset. Read the message from the line.
- `log.diff` and `log.codes` are tools the earlier note does not list. They are the two questions a search box gets wrong.
- Gzip the deep file. zstd was faster to compress (6.8 ms versus 35.4 ms) and 44 KB smaller. That gap is not enough to use the experimental zstd API.
- DuckDB, Parquet, FlexSearch, MiniSearch, Lunr, Fuse, Orama, and Tantivy bindings stay out. Fuse was the one that was actually slow (100 ms on 20,000 docs) and it still only ties a scan that is correct.

## NOT RUN

| Item | Reason |
| --- | --- |
| Claude's `docs/research/ai-efficient-logs-deep-research.md` | Not in the tree at `1bc9a73`. |
| A real Playwright trace zip, with sizes | Format taken from the Playwright docs. No browser was started. |
| A Lighthouse run, with the JSON size | `audit` already stores HTML and returns scores. Chrome's MCP docs are the source for the split. |
| DuckDB, Parquet, Tantivy, ripgrep binaries, Orama | The in-process scan and SQLite already answered the questions. DuckDB and Tantivy need native binaries. Parquet does not append. |
| Member-wise gzip of `deep.jsonl` | Whole-file gzip, brotli, and zstd were measured. Members were not. |
| A cold read of a 2 GB file | The 2 GB figure in section 2 is an inference from a warm 29 MB file. |
| sql.js FTS5 from a newer fork | The locked dependency is 1.13.0, which has FTS3 only. A fork was not tried. |

## Cleanup

Scratch folder `C:\pb\gcc\ai\scratch-B` was removed after this report was written, including its `node_modules`, the 7.2 MB corpus, and the SQLite files. The committed copies of the scripts and the JSON results are under `B/`.

No browser was started. Processes this session started, all exited on their own, none killed:

| Pid | What | Exit |
| --- | --- | --- |
| 80852 | A one-line Node check that failed to parse (quoting). SQLite was not opened. | non-zero, immediate |
| 19176 | `fts-probe.mjs` (FTS5, trigram, bm25) | 0 |
| 29868 | `npm i` into the scratch folder (parent) | 0 |
| 79692 | `npm i` (child node) | 0 |
| 5296 | `bench.mjs` | 0 |
| 45156 | `followup.mjs` with `--experimental-sqlite` | 0 |
| 20264 | `followup.mjs` without the flag, to confirm the warning still prints | 0 |

Checked before exit: those pids were not running. Nothing was killed by name.
