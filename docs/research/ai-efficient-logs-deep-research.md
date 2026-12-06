# Deep research: dense logs that are cheap for agents to query

Dan's request (voice, 2026-12-06 13:09 to 13:15). Agents in consumer projects should spend as little of their own context, tokens and work as possible. They should lean on PlayBlocks' ready-made API and MCP calls. Only once a call has isolated an issue should an agent zoom in with its own tools, and only if it needs to. Today agents run many grep and text searches to find things. PlayBlocks should offer ready-made text matching and lookup tools instead.

Dan's additions, folded in:

1. **Tools first.** Survey the tools and libraries first. Then design the stored structure so those tools run at their best. Adopt a tool only for a significant, practical gain.
2. **Analysis close to machine learning**, within one test and across tests: log template mining, spans where runs agree and where they diverge, anomalies against a baseline, and grouping the same failure across tests.
3. **Element-focused screenshots**: store only the element or region that changed.
4. **A flipbook of the composite snapshot**: the screenshot with element boxes over it, a new frame only when the snapshot changes.
5. **References instead of duplicates everywhere**: dashboard storage, ReportPortal uploads, remote machines.
6. **Light ML and neural-net libraries** (pure JavaScript or WebAssembly), Workbench only. They would run after a scenario ends and serve results through MCP.

This note refines `docs/research/agent-logs-and-signals.md` (called "the first note" below). It does not reopen what Dan locked in design part 6. Nothing here is built. No file in the repository was changed except this one.

How this was researched: web sources (linked in each section), source code read directly (ReportPortal's service API, Playwright 1.65.2 as installed), and small experiments run in `/tmp`, outside the checkout, on Node 22.23.5. The experiments are labelled "measured here". They are indicative, not benchmarks.

Pages I could not read (each fetch was retried once):

- The ReportPortal guides `reportportal.io/docs/log-data-in-reportportal/HowToSendLogsWithAttachments/` (a "Page Not Found" stub) and the API reference pages, which list endpoint titles only. I read the server's source code instead (section 7.6).
- The Chrome DevTools Protocol `Page` domain page (it returned only a redirect stub). The screencast behaviour comes from Playwright's docs, Playwright's source and my own experiment instead.
- The DuckDB "lts" docs page (a redirect). The 2.0 page was read instead.

---

## 1. The answer in one paragraph

Keep plain JSON Lines files as the record (principle 11). Next to them, build one disposable SQLite index per launch, plus one for history. Use the SQLite that already ships inside Node (`node:sqlite`). Its FTS5 engine does ranked word search, substring search (the trigram tokenizer) and regular expressions (through a small JavaScript function). It needs no new dependency. Store every repeated thing once and point to it: log templates, pictures, picture patches, stack traces and snapshot keyframes. Run the cheap classic analysis when each test ends: template mining, run-length folding, step-by-step diffs against a baseline of earlier runs, picture change scores, and failure signatures. Then an agent's first call already holds the answer in a few hundred tokens, with exact next calls attached. Neural models are not worth their cost here. Classic methods are 100 to 1,000 times faster, need nothing installed, and answer the questions that matter. A small text-embedding model is a possible later, opt-in Workbench extra for "find similar failures".

---

## 2. Tools first: what exists and what it is good for

### 2.1 Text search and matching

| Tool | License | Install | Fit for PlayBlocks | Verdict |
|---|---|---|---|---|
| **SQLite FTS5 in `node:sqlite`** | public domain (inside Node) | nothing; Node 22.13+ | Ranked word search (`bm25`), phrase and `NEAR`, prefix, `snippet()` and `highlight()`, substring search with the trigram tokenizer, indexed `LIKE` and `GLOB`. Works on disk, so a CLI call needs no warm-up. | **Adopt** as the main engine |
| `@sqlite.org/sqlite-wasm` (official build) | Apache-2.0 on npm (SQLite itself is public domain) | 3.0 MB unpacked, no deps | The same FTS5 and trigram engine in the browser, for the dashboard. | **Adopt** for the dashboard (replaces `sql.js`) |
| `sql.js` (current dashboard engine) | MIT | 31.7 MB unpacked | Its stock build has FTS3 and FTS4 but **no FTS5** (measured here, 1.13.0 and 1.17.0). | Replace |
| FlexSearch | Apache-2.0 | 2.3 MB, no deps | Fast in-memory index. It must be loaded or built in each process. | Skip (no gain over FTS5) |
| MiniSearch | MIT | 0.8 MB, no deps | In-memory, fuzzy and prefix search, small. | Skip for logs. Possible for tiny lists in the GUI. |
| Lunr | MIT | 1.0 MB | Static in-memory index, no longer actively developed. | Skip |
| Fuse.js | Apache-2.0 | 0.4 MB | Fuzzy search over a list; it scans every item. | Skip for logs |
| uFuzzy (`@leeoniya/ufuzzy`) | MIT | 0.13 MB, no deps | Very fast fuzzy matching over short strings (step names, keys, selectors, signal names). | **Adopt later, optional**: "did you mean" over names |
| Orama | Apache-2.0 | 2.2 MB | In-memory full-text and vector search. | Skip |
| ripgrep (`@vscode/ripgrep`) | MIT | downloads a native binary during install | Fast raw-file grep. Install-time downloads trip corporate security scanners. | Skip (PlayBlocks searches its index instead) |
| tantivy | MIT (Rust) | no maintained Node binding | Native. | Skip |

Facts behind the verdicts:

- FTS5's trigram tokenizer "extends FTS5 to support substring matching in general", and such tables "also support indexed GLOB and LIKE pattern matching". Fragments shorter than 3 characters do not match. It can be case-sensitive or not. `bm25` ranks results, and `snippet()` cuts a short fragment around the match. ([sqlite.org/fts5](https://sqlite.org/fts5.html))
- `node:sqlite` no longer needs a flag from v22.13.0. It became a release candidate (stability 1.2) in v25.7.0. ([nodejs.org/api/sqlite](https://nodejs.org/api/sqlite.html)) PlayBlocks already uses it for `index.db` (`src/dashboard/README.md`).
- Measured here, Node 22.23.5 (SQLite 3.54.1): FTS5, the trigram tokenizer, `fts5vocab` (the list of indexed terms, useful for "did you mean") and a `regexp` function registered with `db.function()` all work. `spellfix1` is not included.

**Measured here (200,000 synthetic log lines, about 23 MB of text):**

| Thing | Result |
|---|---|
| Building both indexes | 2.2 s |
| Word index (FTS5 default) | 7.2 MB, about 0.3 times the text |
| Trigram index | 43 MB, about 2 times the text |
| Substring query, first 20 hits | 0.5 ms |
| Count of a substring | 0.2 ms |
| "First appearance" (`min(rowid)` of a match) | 0.4 ms |
| Ranked word query, top 10 | 1.9 ms |
| Unindexed `LIKE '%…%'` scan over all rows | 24 to 29 ms |

What this means: on one test's log (thousands of lines, not hundreds of thousands), even a plain scan is fast enough. The index matters for whole launches, history across runs and the browser dashboard. The trigram index costs disk, so index only short text there (messages, step text, URLs, error first lines). Keep bodies out of the trigram index (section 3.4).

**Regex without scanning everything.** Russ Cox's trigram technique pulls the literal parts out of a regex, uses the trigram index to find candidate rows, and runs the real regex only on those. ([swtch.com/~rsc/regexp/regexp4.html](https://swtch.com/~rsc/regexp/regexp4.html)) With FTS5 this is easy. Take the literal runs of 3 or more characters, `MATCH` them, then apply `regexp`. A regex with no usable literal falls back to a capped scan. The reply says it was capped.

### 2.2 Structured query engines

| Tool | License | Install | Verdict |
|---|---|---|---|
| SQLite (`node:sqlite`, JSON functions included) | public domain | none | **Adopt.** Joins, group by, window functions and JSON functions are enough for every question in this note. |
| DuckDB (`@duckdb/node-api`) | MIT | native binaries per platform through `@duckdb/node-bindings` (8 platforms) ([duckdb.org](https://duckdb.org/docs/2.0/clients/node_neo/overview.html)) | Skip. It shines on large analytic scans, and PlayBlocks' data is small per launch. A native binary goes against "one dependency, no install alerts". |
| Parquet: `hyparquet` (reader) and `hyparquet-writer` | MIT, pure JS, no deps, Node and browsers ([README](https://cdn.jsdelivr.net/npm/hyparquet@1.33.2/README.md)) | small | Skip for now. Columnar files pay off for millions of rows in long-term history. Possible later for a hosted, long-retention dashboard. |
| Apache Arrow JS | Apache-2.0 | 5.8 MB | Skip |
| JSONata (already a dependency) | MIT | already in | Keep for data templates, not for log queries. |

### 2.3 Compression (measured here, 460 KB of repetitive JSON lines)

| Codec | Size | Notes |
|---|---|---|
| none | 460 KB | |
| gzip | 41 KB | Works everywhere. Browsers decompress it natively (`DecompressionStream`). |
| zstd | 30 KB | In `node:zlib` from v22.15.0 and v23.8.0, still "Experimental" ([nodejs.org/api/zlib](https://nodejs.org/dist/latest/docs/api/zlib.html)) |
| brotli | 18 KB | Best ratio, slower to write |

Verdict: gzip for deep files, as the first note proposed. It is universal and easy to read in gzip members. Revisit zstd when Node marks it stable. Brotli suits files written once and shipped (a published dashboard bundle).

### 2.4 Image tools

| Tool | License | Install | What it gives | Verdict |
|---|---|---|---|---|
| SHA-256 of bytes | Node | none | Exact identity. Measured here: two Chrome JPEG shots of an unchanged page had identical bytes. | **Adopt** (first note, step 4) |
| A coarse grid of brightness and colour (64 by 36 cells) | own code | none | Change share and changed boxes. Measured here: 6.6 ms per 1280 by 720 frame, including the JPEG decode. | **Adopt** as the one change measure |
| dHash and pHash (64-bit) | own code (about 30 lines) | none | Rough identity across runs: 0 to about 5 bits apart is almost surely the same image; above about 12 is different ([mixpeek guide](https://mixpeek.com/guides/perceptual-image-hashing-near-duplicate-detection.md)). They see the whole picture coarsely, so a small red error line in a corner barely moves the hash. | Use dHash only as a cheap cross-run filter, never for "did anything change" |
| `jpeg-js` | BSD-3-Clause | already in `node_modules` through Lighthouse | Pure JS JPEG decoder | **Adopt as a direct dependency** (answers the first note's open question 1 without new code) |
| pixelmatch | ISC | 37 KB, 1 dep | Pixel diff with anti-aliasing detection and a perceptual threshold ([README](https://raw.githubusercontent.com/mapbox/pixelmatch/main/README.md)). Playwright already bundles it, plus its own `ssim-cie94` comparator, for `toHaveScreenshot` (seen in Playwright 1.65.2's `coreBundle.js`). | Use for exact region diffs when asked (`shots.diff --exact`) |
| odiff (`odiff-bin`) | MIT | native binary picked at install | About 6 times faster than pixelmatch on its own benchmark; ignore regions; a server mode ([README](https://raw.githubusercontent.com/dmtrKovalenko/odiff/main/README.md)) | Skip (native; the grid is already fast enough) |
| `ssim.js` | MIT | 0.3 MB | SSIM. PlayBlocks has its own in `src/select/pixels.ts`. | Skip |
| Template matching (normalized cross-correlation) | own code, or `@techstark/opencv-js` (Apache-2.0, 14.7 MB) | none, or a 14.7 MB wasm | "Where is this small picture on the screen?" OpenCV's `matchTemplate` slides the template over the image and scores each place ([OpenCV.js tutorial](https://docs.opencv.org/4.x/d8/dd1/tutorial_js_template_matching.html)). Same scale only; Appium's image plugin needs ORB features for scaled or rotated images ([Appium docs](https://cdn.jsdelivr.net/npm/@appium/images-plugin@4.2.8/docs/image-comparison.md)). | **Own code**: reduced grey NCC, then the SSIM check (as the first note said). Search **only inside changed patches** (section 7). |
| OCR: OS engines (existing plugin) or `tesseract.js` | Apache-2.0 | about 2 MB of language data per language, more for some ([tesseract.js docs](https://unpkg.com/tesseract.js@6.0.1/docs/performance.md)) | Text from pixels. Reuse workers; a worker per job can crash the app. | Keep the plugin. OCR only changed patches, cached by patch hash. |
| `upng-js` (APNG) | MIT | small | Lossless or 256-colour APNG with a delay per frame ([README](https://raw.githubusercontent.com/photopea/UPNG.js/master/README.md)) | **Adopt for flipbook export** (section 8) |
| Animated WebP (libwebp `img2webp`, `webp-wasm`) | BSD (libwebp), MIT (`webp-wasm`) | wasm | Smaller than APNG for photographic frames | Later, optional |

### 2.5 Classic analysis ("close to machine learning")

| Method | Library | Verdict |
|---|---|---|
| **Log template mining (Drain)**: a fixed-depth parse tree groups lines into templates, and variables (numbers, IPs, ids) become wildcards ([Drain3, MIT](https://github.com/logpai/Drain3)) | JS ports exist (`drain3-js` MIT, `@ananotherdeveloper/drain3js` MIT; both young). The algorithm is a few hundred lines. | **Own small implementation**, with PlayBlocks' masks (ids, URLs, hashes, times, quoted values) |
| Masking alone (measured here) | own code | 200,000 lines into templates in 179 ms. It also showed the limit: a numeric id of 6 or more digits was mistaken for a hex id, so one message became two templates. Drain's per-position merging repairs such splits. Plain masking is not enough by itself. |
| Sequence diff (Myers) to find where two runs agree and diverge | `diff` (BSD-3-Clause), `fast-myers-diff` (MIT) | **Adopt `fast-myers-diff` or own code** over step and template sequences |
| Near-duplicate text (MinHash or SimHash over template tokens) | own code (about 50 lines) | **Adopt** for "same failure, different wording" |
| Robust baselines (median and MAD, percentiles) | own code, or `simple-statistics` (ISC) | **Own code** (a few lines) |
| Isolation forest | `ml-isolation-forest` (MIT, v0.1.0) | Skip. Too few, too different features per test; simple baselines explain themselves. |
| Clustering (k-means, DBSCAN, HDBSCAN) | `ml-kmeans`, `density-clustering`, `hdbscan-ts` (all MIT) | Skip at first. Signature equality plus MinHash buckets groups failures well; revisit with real data. |

### 2.6 Neural networks (Dan's 13:15 addition)

| Library | License | Pure JS or wasm in Node? | Install footprint | Notes |
|---|---|---|---|---|
| Transformers.js (`@huggingface/transformers` 4.3.2) | Apache-2.0 | **No.** In Node it runs only on `onnxruntime-node` (native); asking for `wasm` fails: "Unsupported device: "wasm". Should be one of: cuda, webgpu, cpu." (measured here) | **744 MB** of `node_modules` (measured here): `onnxruntime-node` 548 MB, `onnxruntime-web` 141 MB, `sharp` with native libvips 29 MB. `onnxruntime-node` has a `postinstall` that downloads binaries (its `script/install.js`). | Would trigger install-time downloads and native-binary alerts. Not acceptable as a dependency. |
| `onnxruntime-web` alone | MIT | **Yes.** Its wasm build runs in Node (measured here) | One 14.3 MB `.wasm` file is enough; the npm package is 141 MB because it ships many variants | The usable route: load only the plain SIMD wasm |
| TensorFlow.js (`@tensorflow/tfjs-backend-wasm`) | Apache-2.0 | yes | 13 MB wasm backend; the full `@tensorflow/tfjs` is 147 MB | No advantage over ONNX for this |
| `@mlc-ai/web-llm` | Apache-2.0 | needs WebGPU | models of hundreds of MB to GBs | Out of scope |
| `ml.js` family (`ml-matrix`, `ml-kmeans`, `ml-pca`) | MIT | pure JS | small | Classic ML; see 2.5 |
| `brain.js` | MIT | pure JS (GPU optional) | 4.6 MB | Skip |

Model sizes (ONNX files on Hugging Face, checked here):

| Model | Use | Size | License |
|---|---|---|---|
| `Xenova/all-MiniLM-L6-v2` | sentence embeddings (similar text) | 23 MB int8, 90 MB full | Apache-2.0 |
| `Xenova/bge-small-en-v1.5` | sentence embeddings | 34 MB int8 | (model card) |
| `Xenova/mobilevit-small` | image classification | 6.3 MB quantized | (model card) |
| `Xenova/clip-vit-base-patch32` | image and text in one space ("does this look like an error page?") | 89 MB vision plus 64 MB text, quantized | MIT |
| `Xenova/trocr-small-printed` | OCR of one text line | about 62 MB encoder plus decoder, quantized | (model card) |
| `onnx-community/Florence-2-base-ft` | captions, OCR, detection | about 90 to 140 MB at q4 or int8, all parts | MIT |

Speed (measured here, 200 short log lines, MiniLM int8):

| Runtime | Load | Embed 200 lines |
|---|---|---|
| `onnxruntime-node` (native, through Transformers.js) | 0.85 s | 0.49 s |
| `onnxruntime-web` wasm, 1 thread, in Node | 0.48 s | 1.6 s (about 8 ms a line) |
| Template masking (classic, for comparison) | 0 | 200,000 lines in 0.18 s (about 0.001 ms a line) |

Corporate networks: Transformers.js fetches models from `https://huggingface.co/` by default (`env.remoteHost`). It can read only local files (`env.allowLocalModels`, `env.localModelPath`, `allowRemoteModels: false`) (seen in its `dist/transformers.node.mjs`). Hugging Face is often blocked at work. A PlayBlocks model would need a `playblocks models fetch` command that can use a mirror URL, a local folder or an internal artifact store, with a checksum per file.

**Does a neural model beat the classic methods here?**

- **Log grouping:** no. Drain-style templates are exact, explainable ("these 40 lines differ only in the id"), streaming and about 10,000 times cheaper. Embeddings group by meaning, not structure, so different-ID lines may still split or unrelated lines may merge.
- **Same failure, different wording, across tests:** sometimes. For "Cannot read 'price' of undefined" against "price is undefined", an embedding helps where MinHash misses. Sentry also offers AI-enhanced grouping that merges new issues with similar existing ones, but only on top of fingerprints, never splitting them ([Sentry grouping](https://docs.sentry.io/concepts/data-management/event-grouping/)). This is the one place a small model (MiniLM, 23 MB, wasm) could add value, as an opt-in Workbench extra.
- **Anomalies:** no. With a handful of earlier runs, "this template is new", "this count is 5 times usual" and "this step took 4 times its median" are clearer and need no training.
- **Screenshots:** no for change and identity; the grid and hashes are exact and fast. A CLIP-style "is this an error page?" check is 150 MB and slow on CPU. The text signals (DOM text, OCR of changed patches) already catch error pages more reliably and explain why.
- **OCR:** OS engines and the existing plugin first. Neural OCR is heavier with no clear gain on clean UI text.

Verdict: build nothing neural now. Keep one seam: an optional `similar` provider interface that the classic MinHash fills by default. A Workbench-only provider using `onnxruntime-web` and MiniLM could fill it later, fetched on demand, never in saved scripts (principles 3, 17 and 19).

---

## 3. The stored structure, designed around those tools

### 3.1 Principles

1. **Plain files are the record**; every index is derived and can be deleted and rebuilt (principle 11; same as the first note).
2. **One timeline for everything.** Every source writes rows into the same entry stream with a `src` column: step log, phrases, saves, console, page errors, network, WebSocket, DOM mutation batches, performance marks, Lighthouse audits, trace actions, signal hits, picture changes. One query then answers "what happened around step 9". The tool replies, not the agent, join the sources.
3. **Store once, point everywhere.** Repeated log lines become a template id plus parameters. Repeated runs of the same line fold into one row with a count. Pictures, patches, stack traces and large values are content-addressed blobs.
4. **Big native formats stay whole, beside the record**, with a short extract indexed: the Playwright trace, the Lighthouse JSON, frozen pages and the watch stream. A pointer opens the original.

This matches how a large session-replay product stores recordings. PostHog writes each session's rrweb events as newline-delimited JSON in Snappy-compressed blocks. Playback fetches a block by byte range, and a warehouse table keeps each block's timestamps, URLs, byte offsets and counts ([PostHog handbook](https://posthog.com/handbook/engineering/session-replay/session-replay-architecture.md)). PlayBlocks would do the same: compressed JSONL members, an offset table and an index.

### 3.2 Files per test attempt (refines the first note's 5.1)

| File | What | Changed from the first note |
|---|---|---|
| `record.json` | small fields plus `summary` (L1) and `files` | same |
| `log.jsonl` | L2 entries (steps, phrases, saves, calls, errors, shots, signals, folded repeats) | Entries now carry `tpl` (template id) and `n` (fold count); browser events join here as entries with `src` |
| `deep.jsonl.gz` | L3, gzip members of 256 entries | same |
| `blobs/` (per launch) | content-addressed large values, stack traces, bodies | stack traces stored once per launch, folded (section 4.4) |
| `shots/` (per launch) | distinct pictures and patches by hash | adds patches and element crops (section 7) |
| `flip.json` | the flipbook manifest (section 8) | new |
| `analysis.json` | results of the end-of-test analysis (section 6) | new |
| `watch.ndjson`, trace, Lighthouse, frozen pages | as today | indexed as extracts only |

### 3.3 Entry shape additions

The first note's entry stays (`id`, `t`, `k`, `p`, `st`, `msg`, `d`, `ref`). Additions:

- `src`: where it came from: `pb` (PlayBlocks), `console`, `pageerror`, `net`, `ws`, `dom`, `perf`, `lh` (Lighthouse), `trace`, `server`. Left out for `pb`.
- `tpl`: the template id (`T17`), when the message matched one. `msg` keeps the original text.
- `n`, `last`: a folded run. "e300, n 40, last e339: wait poll for "Spinner" visible." The writer folds consecutive lines with the same template inside the same parent. Deep mode keeps every line in `deep.jsonl.gz`.
- `sig`: a failure signature on error entries (section 6.3).

### 3.4 The index (`index.db` per launch, `history.db` across launches)

Built by the reporter when a test attempt ends (cheap: one transaction per test) and rebuildable by `playblocks index rebuild`.

| Table | Rows | Indexed for |
|---|---|---|
| `entries` | one per log entry: run, test, attempt, id, parent, step, kind, src, level, time, template, short message, file offset | filters, joins, "around e212" |
| `text_words` | FTS5 (unicode61 tokenizer, external content on `entries.msg` plus step text) | ranked word search, `snippet` |
| `text_sub` | FTS5 trigram over the same short text, URLs and error first lines | substring, `LIKE`, regex prefilter, "first appearance" |
| `templates` | template id, pattern, first and last seen (run, entry), count per run | patterns view, "new since baseline" |
| `sigs` | failure signature, normalized message, site, tests, runs, first seen | "this failure elsewhere" |
| `shots` | picture hash, test, step, change share, boxes, same-as, dHash | timelines, cross-run |
| `patches` | patch hash, base picture, box, OCR text | text-in-picture search, image signals |
| `frames` | flipbook frame time, picture or patch refs, snapshot delta ref | "what did the screen show at t" |
| `signals` | hits (as in the first note) | dashboard and MCP |
| `bodies_sub` | FTS5 trigram over response bodies and large values, **built lazily** the first time someone searches bodies in that launch | keeps the default index small |

Sizes: trigram costs about 2 times the indexed text (measured above). Messages clipped at 160 characters keep it small. A launch with 1,000 tests of 500 entries is 500,000 short lines, roughly 40 MB of text and 80 to 100 MB of index. That is acceptable for a local, disposable file, and retention prunes it with the launch. Bodies stay out unless asked for.

The dashboard reads the same `index.db` in the browser with `@sqlite.org/sqlite-wasm` (FTS5 included, 3 MB) instead of `sql.js` (no FTS5, 31.7 MB). One search module serves the CLI, MCP and the browser, as today.

---

## 4. Presenting results to agents with few tokens

### 4.1 What the sources say

- Anthropic: for tools that can return a lot, use "some combination of" pagination, range selection, filtering and truncation, with sensible defaults. Claude Code caps a tool reply at 25,000 tokens by default. When truncating, steer the agent with instructions such as making many small targeted searches. A `response_format` choice of "concise" or "detailed" cut one example from about 206 to 72 tokens. Error replies should say how to fix the call, not dump a traceback. Prefer readable names over raw UUIDs. ([Writing tools for agents](https://anthropic.com/engineering/writing-tools-for-agents))
- Anthropic: context is "a finite resource with diminishing marginal returns". Aim for "the smallest set of high-signal tokens". Agents should keep "lightweight identifiers (file paths, stored queries, web links, etc.)" and load data just in time. Clearing old tool results is the safest light form of compaction. ([Effective context engineering](https://anthropic.com/engineering/effective-context-engineering-for-ai-agents))
- Chroma tested 18 models. Performance "grows increasingly unreliable as input length grows", and distractors hurt even more ([Context rot](https://www.trychroma.com/research/context-rot)). Related: models use information in the middle of a long context worse than at its start or end ([Lost in the middle, arXiv 2307.03172](https://arxiv.org/abs/2307.03172)). So it is not enough to fit under a limit; fewer, sharper rows give better answers.
- Playwright MCP costs most where full page snapshots come back after every action and pile up in history. The fixes are a snapshot mode of `none`, saving snapshots to files, a depth limit, a find tool that returns only matching nodes, and loading only the tool groups needed ([itnext](https://itnext.io/why-does-playwright-mcp-use-so-many-tokens-da56b6dbd2db)). The Playwright CLI writes snapshots to files and offers `find <text>` with 3 lines of context ([playwright-cli README](https://raw.githubusercontent.com/microsoft/playwright-cli/main/README.md)). By late 2026 a hands-on comparison found little difference between MCP and CLI, since both defer tool loading and keep snapshots on disk ([Checkly](https://www.checklyhq.com/blog/mcp-vs-cli-token-efficiency/)). GitHub's agentic workflows moved to the CLI mainly to avoid paying for the tool schemas on every turn ([gh-aw blog](https://github.github.com/gh-aw/blog/2026-09-01-why-playwright-cli-replaces-playwright-mcp/)).
- Chrome DevTools MCP pages network lists (`pageSize`, `pageIdx`), filters by resource type, saves bodies to files instead of returning them, and limits body text to 10,000 characters ([DeepWiki](https://deepwiki.com/ChromeDevTools/chrome-devtools-mcp/4.6-network-inspection-tools)).
- Datadog's Log Patterns cluster logs by shared format, highlight the parts that vary, sort clusters by frequency, and open the member lines on click ([Datadog](https://datadoghq.com/blog/log-patterns)).
- Sentry groups events by fingerprint, then stack trace using only in-app frames, then exception type and value, then message ([Sentry grouping](https://docs.sentry.io/concepts/data-management/event-grouping/)). Sentry's MCP narrows tools when connected to a project URL, and unnecessary discovery tools are hidden ([mcp.sentry.dev](https://mcp.sentry.dev/)).
- Exotic compact formats are a trap. A 2026 benchmark found TOON saved only 2 to 18% of tokens and cost about 9 accuracy points on average, worse over many turns; the authors call it "not safe as a default" ([arXiv 2605.29676](https://arxiv.org/html/2605.29676)).
- MCP itself: a tool result may hold `resource_link` items (a URI the client can fetch later) instead of embedding content. Annotations carry audience and priority. `structuredContent` SHOULD also be sent as serialized text, so a client may show the model both ([MCP tools spec, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/server/tools.md)).

### 4.2 Reply rules for every PlayBlocks read tool

1. **Lines by default, JSON on request.** Each row is one line: a pointer, a few fields and a clipped message. `format: json` returns the same rows as objects. No custom notation.
2. **Budgets in tokens, defaults per tool** (table in section 10). Internally the registry's `budget` is characters; tokens are estimated at characters divided by 4. Every reply states its size: `~380 tok`.
3. **A footer that is the next call.** For example: `+37 more · next: log.find run=r7f3a step=12 next=c2` or `open: log.get r7f3a/e212 around=3`. The agent copies a call instead of planning one.
4. **Fold repeats** in replies, even outside deep mode: `e300..e339 ×40 wait poll "Spinner" visible (T17)`.
5. **Fold stacks.** Show the first frame in the project's own code, then `… 14 frames (playwright, node)`, then the throw site. The full trace is a `blob:` pointer, stored once per launch. Frames under `node_modules`, Node internals and PlayBlocks itself count as framework, like Sentry's in-app rule.
6. **Answer with differences.** When there is a baseline, a reply says what is new: "same as the last pass except: steps 9 to 12, 2 new templates (T88, T91), 1 new signal".
7. **No images, bodies or absolute paths by default.** Each is one more call, or a `resource_link`.
8. **Plain text only by default, not text plus `structuredContent`.** Offer `structured: true`. If the client puts both in context the tokens double; check with Claude Code and other common clients (open question 7).
9. **Errors steer.** "No entries for step 30; this test has 18 steps. Try runs.summary r7f3a."
10. **Honest unknowns:** "not checked: images (budget)".

### 4.3 The ladder is the tool order

`runs.summary` (L0 and L1) → `log.tree` / `log.find` / `find.*` → `log.get` → `log.deep`, `shots.get`, `blob.get`. Each reply's footer points one rung down. The server's short instructions say one thing: start at `runs.summary` and follow the pointers.

### 4.4 Example: the whole first answer for a failed test (about 120 tokens)

```text
FAIL checkout > pays by card  r7f3a  4.2s  ~120 tok
  step 12/18 e212  click "Pay" Button: covered by "Cookie banner"
  first sign: "Something went wrong" step 9 (e140, img:3fa9c1) 3 steps earlier
  vs last pass r7e01: same until step 8; step 9 new request POST /api/cart 500 (e138); 2 new log patterns
  same failure: 3 other tests this launch (sig:9c2e)
  visual: big change at step 9 (41%); steps 10-12 same picture
  next: log.get r7f3a/e138 around=2 | find.across sig:9c2e | shots.get img:3fa9c1 as=thumb
```

---

## 5. Lookup tools that replace grep

Every tool searches the index and returns pointers, never whole files. Quote styles follow the step grammar: double quotes keep case, single quotes ignore case, `/…/` is a regex.

| Need | Tool | How |
|---|---|---|
| Ranked search over everything | `find.text` | FTS5 word query, `bm25`, `snippet`; scope a run, test, launch or history; filters by kind, src, step and level |
| Exact substring, case on or off | `find.text` with a quoted string | trigram `MATCH`, or `LIKE` and `GLOB` |
| Regex | `find.text` with `/…/` | trigram prefilter on the literals, then `regexp`; capped scan otherwise, with the cap stated |
| Where did this text first appear | `find.first` | the earliest match across the log, network, console, **DOM text of frozen pages and snapshots**, and **OCR of picture patches**, in time order: "first seen step 9 (e140) on screen; in the network body at e138, 120 ms earlier" |
| Same error across runs and tests | `find.across` | by signature (`sig:`), template (`T…`) or text; grouped by test with counts and first and last run |
| Similar, not identical | `find.similar` | same template, then MinHash over template tokens; optional embedding provider later |
| Structure in snapshots | existing `select` and `find.explain` | already built (query language) |
| Names: keys, steps, signals, selectors | `find.name` | uFuzzy over the catalogs (later) |
| Patterns | `log.patterns` | templates by count in a scope, with one example each and the parts that vary |

Grep remains possible (`log.files` gives paths). The guide tells agents they should rarely need it.

---

## 6. Analysis when a test ends ("close to ML", all classic)

It runs in the reporter, or in the Workbench's background worker after a scenario, inside a time budget (default 2 s a failed test, 200 ms a passed one). It writes `analysis.json` and index rows. It is passive: it never changes a test (principles 17 and 19).

### 6.1 Within one test

- **Templates and folding**: Drain-style mining with PlayBlocks' masks. Output: templates with counts, and folded runs.
- **Timing**: each step's duration against the same step key's median and MAD over the last N passes (default 10): "step 7 took 4.1 s, usual 0.6 s".
- **Bursts**: a template whose count in this test is far above its usual count (more than 5 times, and at least 10 more lines).

### 6.2 Across runs of the same test (spans of agreement)

- **Baseline:** the last N passing runs of the same test (by test id), from `history.db`.
- **Alignment:** a Myers diff of the sequence of (step key, sorted set of templates seen in that step) against the most recent pass. Output: spans. "Steps 1 to 8 agree. Step 9 diverges (new templates T88 and T91, request 500). Steps 10 to 12 only here." The same diff over the visual change pattern gives the visual spans.
- **New things:** templates, signals, URLs and request statuses never seen in the baseline.

### 6.3 Across tests (the same failure)

- **Signature:** the normalized error template plus the first in-app frame (file and function, no line numbers), plus the step's phrase template ("click {element}"). Without an in-app frame, use the template and the step. This is Sentry's order adapted to tests.
- **Grouping:** equal signatures group at once. MinHash buckets join near-equal ones and are marked "similar", never merged silently.
- **Launch summary (L0)**: "38 failures in 3 groups: sig:9c2e (31 tests, first at 10:42, all on machine CASITA-2)". This feeds the health checks' end-of-run post-mortem that Dan locked (batch 2, item 7).

### 6.4 Why not anomaly-detection libraries

There are few runs per test, and the features are discrete (templates, steps, statuses). Simple rules with stated thresholds explain themselves ("new", "5 times usual", "4 times median"). That beats an isolation-forest score an agent cannot interpret. Revisit when there is a year of history.

---

## 7. Screenshots: element-focused, stored once

### 7.1 Measured here

A test page with a focused input (blinking caret), a ticking clock, and a click at 3 s that shows "Something went wrong". Chrome 1280 by 720, CDP screencast, JPEG quality 60.

| Result | Value |
|---|---|
| Screencast frames in 6 s | 14 (frames arrive only when the page repaints: about every 500 ms for the caret, 1 s for the clock) |
| Average frame | 26 KB |
| Frames with a real change after the noise filter | 3 of 14 (the first, the clock's first tick and the click result) |
| Viewport JPEG at quality 60 / PNG | 28 KB / 47 KB |
| Element crop (the message, PNG) | 2.5 KB |
| Two step shots of an unchanged page | byte-identical |
| Grid scoring, including JPEG decode | 6.6 ms a frame |

Two lessons:

- The first note's noise rule (ignore changed groups of at most 2 cells) **did not hide the clock**. Its text covered 4 cells. A fixed size limit is not enough.
- The caret was hidden by the rule (1 cell).

### 7.2 Noise: learn the volatile regions

A region that changes **by itself while nothing is happening** is volatile. During the quiet time after a step (the step is done and no input follows), PlayBlocks already waits briefly. If two frames in that window differ only in small areas, those boxes are marked volatile for that page (keyed by URL pattern and the element the box falls on, from the snapshot). They are ignored in later comparisons on that page. The project's `visual.ignore` list remains for known cases. The rule for small changes stays as a backstop. This catches clocks, carets, spinners and ad rotators without hand tuning. It is reported ("ignored 1 volatile area: #clock"), so nothing is hidden.

### 7.3 Element-focused storage: keyframe plus patches

- Each step's viewport shot is hashed; identical bytes are stored once (unchanged from the first note).
- When it differs from the previous step's picture, the grid gives the changed boxes. Each box is grown to the nearest snapshot element around it (from the composite snapshot's boxes), so a patch is "the error message" and not an arbitrary rectangle.
- Store the **patch** (a crop, PNG or WebP, often 1 to 10 KB) plus its box and its base picture. If more than about 40% of the screen changed, store a new **keyframe** (the whole picture) instead.
- The acted-on element gets its own crop on failure (first match of the failing step), useful in reports.
- Crops are cut from the shot PlayBlocks already took. Do not use Playwright's `mask` or `style` options for this. `mask` draws an overlay box over elements and `style` applies a stylesheet during capture ([Playwright Locator.screenshot](https://playwright.dev/docs/api/class-locator#locator-screenshot)). Both change the page while it is captured, which principle 19 counts as intrusive (the same reason the design keeps `caret: 'initial'`). `locator.screenshot` also scrolls the element into view first, which a passive capture must not do. Cropping afterwards costs nothing in the page.
- A full picture can always be rebuilt (keyframe plus patches) for `shots.get as=image`.

### 7.4 Change scores and image spans

- `chg` per step stays as in the first note, after volatile areas are removed.
- An **image span** is a stretch of steps (or flipbook frames) whose pictures are "the same as a person sees it": `steps 10-12 same as 9`. It is stored as one row with a from-step and a to-step. The timeline draws it as one wide tile.

### 7.5 Known error pictures (image signals)

Search only **new patches**, never every full screenshot. A template is matched against a patch only if the patch is at least the template's size. Reduce both, run normalized correlation, then confirm with SSIM at full size. Cost falls from "every picture, every template" to "the few changed patches". OCR follows the same rule: only new patches, cached by patch hash. The text found goes to `patches.ocr` and the trigram index, so `find.first` sees on-screen text from desktop apps and canvas too.

### 7.6 ReportPortal: can it reference an already-uploaded picture?

**No, not through its log API.** Read in the server's source (`reportportal/service-api`, branch `develop`):

- A log's `file` object has only a `name` (its `content` and `contentType` are filled from the upload) ([SaveLogRQ.java](https://raw.githubusercontent.com/reportportal/service-api/develop/src/main/java/com/epam/reportportal/base/reporting/SaveLogRQ.java)).
- The multipart batch endpoint matches each log's `file.name` to an uploaded part. If none is found it fails with "There is no request part or file with name {}". A part matched by request-part name is removed after use ([LogController.java](https://raw.githubusercontent.com/reportportal/service-api/develop/src/main/java/com/epam/reportportal/base/ws/controller/LogController.java), [ControllerUtils.java](https://raw.githubusercontent.com/reportportal/service-api/develop/src/main/java/com/epam/reportportal/base/util/ControllerUtils.java)).
- Each attached file is saved again for its log (`saveFileAndAttachToLog`) ([CreateLogHandlerImpl.java](https://raw.githubusercontent.com/reportportal/service-api/develop/src/main/java/com/epam/reportportal/base/core/log/impl/CreateLogHandlerImpl.java)).
- The API lists a "Create public file stream link" endpoint under File Storage ([API index](https://developers.reportportal.io/api-docs/service-api/file-storage)); I could not read its details.

What PlayBlocks can do:

1. The locked rule already keeps uploads small: at most the failure picture and the step before if it differs.
2. A repeated picture inside a launch is sent once. Later log lines carry text: "same picture as step 9 (see the log above)". To check: whether a markdown link to the first attachment, or a public file link from the endpoint above, renders usefully in ReportPortal's log view.
3. For a fuller view, one **flipbook image per failed test** (APNG, section 8) replaces many separate pictures with one upload. The JavaScript client accepts any `image/*` type for inline display ([client-javascript README](https://raw.githubusercontent.com/reportportal/client-javascript/master/README.md)). Whether ReportPortal's viewer animates an APNG or an animated WebP inline needs a quick check on Dan's instance.
4. Dan's rule stands: measure traffic before optimizing further.

### 7.7 The dashboard and remote machines: store once, reference by hash

- Per launch: `shots/<sha12>.<ext>` (pictures, keyframes, patches), referenced by hash from entries, frames and the index.
- Published dashboard (the data branch): Git stores identical file contents once (a blob is named by its content hash). Repeated pictures across launches therefore cost no extra repository space, even when each launch folder has its own copy. Retention that deletes a launch then needs no reference counting. Keep per-launch folders, as the first note chose.
- Remote machines and uploads: a "have list" exchange. The sender offers hashes, the receiver answers with the missing ones, and only those are sent. The same applies to blobs (stack traces, bodies) and flipbook frames. One small endpoint pair serves the machine server, the dashboard upload and the ledger.

---

## 8. The flipbook

### 8.1 Two flipbooks, one format

| | Step flipbook | Live flipbook |
|---|---|---|
| Source | the step shots PlayBlocks already takes | the browser's own screencast: CDP `Page.startScreencast` (Chromium), or Playwright's `Screencast` API, added in v1.59, with an `onFrame` callback that receives JPEG data and a `timestamp` "of when the frame was presented by the browser" ([Playwright Screencast](https://playwright.dev/docs/api/class-screencast)) |
| Frames | one per step whose picture changed | only when the page repaints (measured: 14 in 6 s, 3 after the noise filter) |
| Cost | none extra | the browser encodes frames continuously; PlayBlocks hashes and scores each |
| Default | on | off; a setting (`flipbook: live`) for the Workbench, or kept only on failure like `keepDeep` |
| Desktop apps | step shots | periodic captures diffed the same way (later) |

Frame display time: each frame shows from its own timestamp until the next frame's. A step flipbook uses the step's end time. That is exactly "display time taken from when the change happened".

Playwright's trace already records screencast frames, each stored as a JPEG file named by page and time with a timestamp (seen in Playwright 1.65.2's trace recorder). Its frames are not deduplicated by content. When the trace is on, the live flipbook can **reference the trace's frames by file name** instead of capturing its own, keeping only its dedupe map and scores.

### 8.2 Format: a manifest plus deduped frames

```json
{"v":1,"w":1280,"h":720,"t0":1733490000000,
 "frames":[
  {"t":0,"img":"3fa9c1d2e4b5","st":1},
  {"t":1180,"base":"3fa9c1d2e4b5","patch":[{"img":"77b0e2","box":[412,220,380,28]}],"st":9,"chg":0.06},
  {"t":3010,"same":true},
  {"t":4200,"img":"c01d5e","st":12,"chg":0.41,"key":true}
 ],
 "snap":[{"t":0,"ref":"fz:001"},{"t":1180,"delta":"blob:5e1f"}]}
```

- A frame is a keyframe (`img`), a patch on a base, or `same` (it only ends the previous span's display; omitted when nothing marks time).
- `snap` links each frame to the composite snapshot at that moment. The first is a full snapshot; later ones are deltas keyed by the snapshot's own node ids (added, removed, changed boxes and text). Most steps change a few nodes, so deltas are small. A new full snapshot is stored every 20 deltas, or when more than half the nodes changed, so seeking stays cheap.
- Size from the sample: 3 kept frames, 79 KB of JPEG. Patches instead of full frames shrink that further.

### 8.3 Playing it

- **Dashboard and Workbench:** a tiny viewer (a few KB of plain JS). It draws the keyframe, lays patches over it, waits each frame's display time, and draws the element boxes from the snapshot layer on top (SVG), coloured by provenance in the Workbench. A scrubber shows change bars and signal pins. Clicking a box opens that node in the snapshot. Clicking a frame opens its log entry. The URL hash is the pointer (`#r7f3a/fr12`).
- **Exports for other tools:** APNG through `upng-js` (pure JS, MIT): the 14 sample frames came to 68 KB at 256 colours. That is one file, playable in any browser, and a candidate for ReportPortal (section 7.6). Animated WebP is smaller for photo-like pages but needs a wasm encoder; later, if APNG proves too big. No video codecs, no ffmpeg.

### 8.4 Agents query it, they do not watch it

- `flip.timeline run` returns spans and changes as lines: "0.0s keyframe · 1.2s patch "Something went wrong" (e140) · 4.2s big change 41% (step 12)".
- `flip.at run t` returns the frame at a time, with the snapshot's visible text around a box, not the picture.
- `flip.when run text|signal` gives the first frame where a text or signal appears (DOM text, OCR of patches).
- `shots.get` fetches a picture or a crop only when meaning matters.

### 8.5 Is the composite flipbook practical?

Yes, with two limits. Snapshot capture per repaint is too costly for a live flipbook. The snapshot layer is therefore captured per step (as now) and on big visual changes, not per frame. Frames between snapshots reuse the nearest snapshot's boxes, marked as possibly stale. Desktop apps get step-level flipbooks first.

---

## 9. The Workbench for people (drill-down over the same data)

Patterns from established tools, all reading the same index through the same operations:

- **Summary first, then the tree.** L1 at the top. Then the block tree, each block one row with status, time and counts, expanding one level at a time (as in the first note).
- **Patterns tab.** Templates sorted by count, with the varying parts highlighted; a click opens the member lines, as in Datadog's Log Patterns ([Datadog](https://datadoghq.com/blog/log-patterns)). Badges mark "new since baseline" and "5 times usual".
- **Compare to baseline.** Pick a span in this run and see which attributes differ from the baseline runs (templates, URLs, statuses, machines, step durations), ranked. This follows Honeycomb's BubbleUp, which compares a selection with everything outside it field by field and shows which values are over-represented ([Honeycomb](https://docs.honeycomb.io/investigate/analyze/identify-outliers.md)).
- **Run diff view.** Two runs side by side, aligned by step key. Agreeing spans are collapsed. The divergence is expanded with its new templates, requests and picture change.
- **Filmstrip.** The flipbook as a strip with change bars, spans as wide tiles, signal pins; the box overlay on hover.
- **One search box** using the same syntax as `find.text` (quote styles, `/regex/`, `sig:`, `T…`, `machine:`, `step:`), with results as pointer rows.
- **Failure groups page.** Signatures with test counts over time and first-seen. A click lists the tests and opens the first.

---

## 10. MCP tools

All are registry operations (CLI first; MCP and the Workbench forward to them). MCP names use underscores (`find_text`). Every read accepts `fields`, `limit`, `next`, `budget`, `format` (`lines` or `json`). Budgets are defaults in estimated tokens (characters divided by 4); a caller may raise one up to the hard cap of 6,000 (Claude Code's own cap is 25,000). Rows marked **core** join `CORE_TOOLS`. The rest are reached through `ops` and `op`, as today. Tools from the first note not repeated here keep their shape.

| Tool | Inputs | Output | Default budget |
|---|---|---|---|
| `runs.summary` **core** | `launch?`, `test?`, `status?`, `baseline?` (default: last pass) | L0 or L1 with baseline differences, failure groups and next calls (example in 4.4) | 400 |
| `log.tree` | `ref`, `depth` (1) | children with counts and folds | 800 |
| `log.find` **core** | `run`/`test`/`launch`, `kind?`, `src?`, `step?`, `level?`, `from?`, `to?` | entry heads with folds | 1,200 |
| `log.get` **core** | `ref` or `refs`, `around?`, `expand?` | full entries, stacks folded | 1,500 |
| `log.deep` | `ref`, `kinds?` | deep entries under one entry | 1,500 |
| `log.patterns` **core** | scope, `new?` (only new against the baseline), `min?` | templates: count, example pointer, varying parts, new or burst flags | 800 |
| `find.text` **core** | `q` (words, "exact", 'any case', /regex/), scope (`run`/`test`/`launch`/`history`), `kind?`, `src?`, `in?` (`log`, `net`, `bodies`, `screen`, `dom`) | ranked pointer rows with snippets; for regex, how many rows were checked | 1,000 |
| `find.first` **core** | `q`, `run` | earliest appearance in each source, in time order | 500 |
| `find.across` | `sig` or `tpl` or `q`, `since?`, `launch?` | tests and runs grouped, counts, first and last seen | 800 |
| `find.similar` | `ref` (an error or entry), scope | similar entries by template, then MinHash, marked "same" or "similar" | 800 |
| `find.name` | `q`, `in` (`keys`, `steps`, `signals`, `selectors`) | fuzzy matches | 300 |
| `runs.diff` **core** | `a`, `b` (default: this run and the last pass of the same test) | agreeing spans, the divergence point, new templates, requests, signals, timing outliers, visual spans | 700 |
| `failures.groups` | `launch` or `since` | signatures with test counts, first seen, machines | 800 |
| `shots.timeline` | `run` | per step: picture, `chg`, spans, volatile areas ignored | 600 |
| `shots.diff` | `a`, `b`, `exact?` | change share, boxes, the element under each box | 400 |
| `shots.get` | `ref`, `as` (`meta`, `thumb`, `crop`, `image`), `box?` | metadata, or a picture as an image item or `resource_link` | meta 200; images on request only |
| `flip.timeline` | `run`, `from?`, `to?` | frames and spans as lines with pointers | 600 |
| `flip.at` | `run`, `t` or `ref` | the frame's pictures as pointers, visible text near the changed boxes | 500 |
| `flip.when` | `run`, `text` or `signal` | the first frame where it appears | 300 |
| `blob.get` | `ref`, `range?` | a stored large value, paged | 1,500 |
| `index.rebuild` | `launch?` | rebuilds `index.db` from the records | 100 |

Signals tools from the first note (`signals.first`, `signals.list`, `signals.registry`, `signals.scan`, `signals.try`) stay as proposed, with the same reply rules. `signals.first` may fold into `runs.summary` and `find.first`.

Tool-list cost: about 8 new core tools at around 100 tokens of definition each. Keep descriptions to one sentence plus parameters.

---

## 11. What changes from the first note

**Kept:** layers L0 to L3, entry ids, pointers and the one resolver, scoped depth (`logDepth`, `keepDeep`), the signal registry, the back-scan on failure, the per-launch `shots/` store, the ReportPortal rule, and the build-step idea of small usable increments.

**Changed:**

1. The index is SQLite **FTS5 with two text tables** (words and trigrams) and is the engine of every lookup. The browser moves from `sql.js` to the official SQLite wasm build so the dashboard gets the same search.
2. Browser events and other sources become **entries in one timeline** with `src`, not separate streams the agent must join.
3. **Templates and folding** in the writer and in every reply.
4. **Noise in pictures:** volatile regions learned from quiet frames, replacing a fixed "2 cells" rule that failed on a clock (measured).
5. **Patches instead of whole pictures** after the first keyframe, snapped to snapshot elements; template matching and OCR only on new patches.
6. JPEG decoding: use `jpeg-js` (BSD-3-Clause, already in `node_modules` through Lighthouse) instead of writing a decoder.
7. `runs.summary` includes the **baseline difference and failure group** by default.

**Added:** `find.*` tools, `log.patterns`, `runs.diff`, `failures.groups`, the flipbook (manifest, viewer, APNG export), `blob.get`, the have-list exchange, end-of-test analysis (`analysis.json`), and an optional seam for a later embedding provider.

---

## 12. Build order

Each step works on its own.

1. **Entries, `src`, templates, folding** in `log.jsonl`; offset table; `record.json` drops `events` (first note step 1, extended).
2. **`index.db` with FTS5** (word and trigram), `index.rebuild`; `find.text`, `find.first`, `log.find`, `log.get`, `log.tree`; reply rules (lines, budgets, footers, folds, folded stacks).
3. **`runs.summary`** (L0, L1) with stack folding and next-call footers.
4. **History and baseline:** `history.db`; `runs.diff`, `log.patterns` with "new"; signatures; `failures.groups`, `find.across`.
5. **Pictures stored once by hash; `jpeg-js`; grid; volatile regions; patches; spans;** `shots.timeline`, `shots.diff`, `shots.get`. The ReportPortal block uses them.
6. **Step flipbook:** `flip.json`, the viewer in the dashboard and Workbench, `flip.*` tools, APNG export.
7. **Signals** (first note steps 7 to 9) on top of patches and the index: text from DOM and patch OCR, images in patches, logs from entries.
8. **Dashboard on SQLite wasm with FTS5**; patterns tab, run diff, failure groups page, filmstrip.
9. **Have-list exchange** for remote machines and dashboard uploads.
10. **Live flipbook** (screencast, or the trace's frames when the trace is on) and composite snapshot deltas.
11. **Later, measured first:** `find.similar` with an embedding provider (Workbench only, `onnxruntime-web` plus MiniLM fetched on demand); Parquet history for a long-lived hosted dashboard; zstd once Node marks it stable.

---

## 13. Open questions for Dan

1. **Dashboard engine.** Replace `sql.js` (MIT, no FTS5) with the official `@sqlite.org/sqlite-wasm` (Apache-2.0, FTS5 included, 3 MB)? Or keep `sql.js` and accept FTS4 without substring search in the browser?
2. **`jpeg-js` as a direct runtime dependency** (BSD-3-Clause, pure JS, already installed through Lighthouse)?
3. **Trigram index size.** About 2 times the indexed text. Index only short text by default and build the body index on first use, as proposed?
4. **Live flipbook default.** Off everywhere, on in the Workbench, or "record always, keep on failure" like `keepDeep`?
5. **Volatile regions.** Learn them automatically from quiet frames (reported in the log), or only from the project's `visual.ignore` list?
6. **Neural extras.** Agree to build nothing neural now, with one optional Workbench-only "similar failures" provider later? It would use `onnxruntime-web` (MIT, wasm, no install scripts) and a 23 MB model fetched by a command that accepts a mirror. Transformers.js itself is out: in Node it pulls native `onnxruntime-node` with a download at install time (744 MB in all, measured).
7. **Text only, or text plus structured.** Return plain text by default and structured content only on request? This depends on whether common clients feed both to the model; worth one check with Claude Code.
8. **ReportPortal.** Try a one-file APNG flipbook per failed test, and check that it animates inline on your instance? Also check whether a link to an earlier attachment works in RP's log view.
9. **Baseline.** The last 10 passing runs of the same test as the default baseline, or something else (same branch only, same machine)?

---

## 14. Summary

**Main findings**

- The engine PlayBlocks needs is already inside Node. `node:sqlite` has FTS5 with ranked word search, substring search (trigram) and regex through a JS function, with sub-millisecond lookups (measured). The browser can get the same engine with the official SQLite wasm build. `sql.js` lacks FTS5. No new runtime dependency is needed on the Node side.
- Agents save the most when replies are short lines with pointers and an exact next call, repeats are folded, stacks are folded to the project's own frames, and the answer is a difference against a baseline. Published guidance (Anthropic, Chroma, the Playwright and DevTools MCP experience) agrees. Exotic compact formats such as TOON hurt accuracy.
- Classic analysis is enough and far cheaper than neural models: template mining, sequence diffs against earlier runs, robust timing baselines and failure signatures. Transformers.js in Node needs native binaries and installs 744 MB. Pure-wasm `onnxruntime-web` works but is about 10,000 times slower per line than template masking.
- For pictures, exact hashes plus a coarse grid give identity and change. A fixed small-area noise rule missed a ticking clock (measured), so volatile regions should be learned from quiet frames. Storing patches of changed elements, cut from the shot already taken, beats Playwright's `mask` and `style`, which change the page.
- ReportPortal's log API cannot reference an earlier upload: each log's file must be in the same request. Send each distinct picture once per launch, refer to it in text, and consider one APNG flipbook per failed test.
- A flipbook is practical and small: the browser's screencast emits frames only on repaint (14 in 6 s, 3 after filtering, about 79 KB). A JSON manifest plus deduped frames, patches and snapshot deltas plays in a few KB of viewer code and can be queried by agents as text.

**Recommendations**

Build in this order: the entry timeline with templates, the FTS5 index and the `find.*` tools, `runs.summary` with baseline differences, history and failure groups, then pictures (patches, volatile regions, spans), the step flipbook, signals and the dashboard on SQLite wasm. Use references by hash everywhere (dashboard, uploads, remote machines through a have-list). Leave neural models out for now, with one seam for a later, opt-in "similar failures" provider in the Workbench.
