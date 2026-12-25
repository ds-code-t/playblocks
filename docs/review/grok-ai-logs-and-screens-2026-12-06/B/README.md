# Rerun the session B log-query bench

The numbers in `results.json` and `followup.json` are from one run on this PC on 2026-12-06.

- Node `v22.18.0` (SQLite `3.50.2` inside `node:sqlite`)
- 32 logical processors, 64 GB RAM, as `os.cpus()` and `os.totalmem()` reported
- Seed `20261206`, 100 attempts, 600 events each, 60,000 events, 7,202,351 byte JSONL file

The corpus is synthetic. It is not a PlayBlocks run and it contains no project data. The bench deletes its 4x temp file. It leaves `corpus.jsonl`, `corpus.db`, `corpus-fts.db`, and `plain.db` in the scratch folder.

## Setup

From any directory:

```
npm i --prefix C:\pb\gcc\ai\scratch-B minisearch@7.1.2 flexsearch@0.7.43 lunr@2.3.9 fuse.js@7.1.0 sql.js@1.13.0
node --expose-gc C:\pb\gcc\ai\B\repo\docs\review\grok-ai-logs-and-screens-2026-12-06\B\bench.mjs
node C:\pb\gcc\ai\B\repo\docs\review\grok-ai-logs-and-screens-2026-12-06\B\followup.mjs
```

`followup.mjs` reads `corpus.db` from the bench, so run the bench first.

Outputs go to `C:\pb\gcc\ai\scratch-B` unless `PB_BENCH_DIR` is set. On Node 22.18, `node:sqlite` does not need `--experimental-sqlite`. It still prints `ExperimentalWarning`.

The bench installs nothing into the PlayBlocks repo. Licenses of the five packages, from each installed `package.json`: MiniSearch MIT, FlexSearch Apache-2.0, Lunr MIT, Fuse.js Apache-2.0, sql.js MIT.

## What each file does

- `bench.mjs` builds the corpus and times a byte scan, a JSON parse, an offset index, SQLite with FTS5, compression, and the four JavaScript search libraries.
- `followup.mjs` reopens `corpus.db`. It quotes the trigram query, checks that the unicode61 tokenizer does not find `error` inside `TimeoutError`, lists page sizes with `dbstat`, and opens a table with no FTS5 under sql.js.
- `results.json` is the bench output. `followup.json` is the follow-up output.

The unquoted trigram query in `bench.mjs` is the one that produced `results.json` (`no such column: 408`). Leave it that way if you want the same error. `followup.mjs` is the quoted query.
