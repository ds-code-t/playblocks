Grok Heavy (grok.com web chat, Heavy mode), run by Dan's orchestrator on 2026-12-06; copied verbatim. Sources: heavy-sources.md.
**Drain-style log template mining is the practical win for grouping the same failure across tests.** Pure TypeScript ports of Drain (fixed-depth prefix tree, online, one pass) extract templates like “connection from <IP> port <NUM>” without hardcoded regex and without a training phase. They run entirely in Node with zero runtime dependencies.

The strongest candidate is `@agentix-e/drain-ts` (MIT). It is a 1:1 port of Python Drain3 v0.9.11. On the HDFS 2 000-line sample it finishes in ~5 ms (~420 k logs/sec) versus Python Drain3’s ~9 ms (~228 k logs/sec) and produces nearly identical cluster counts. On Loghub-2k it reports grouping accuracy (GA) 0.991 and parsing-template accuracy (PTA) 0.828. Other MIT ports exist (`drain3-js`, `@ananotherdeveloper/drain3js`, Hamdan-Khan/drain-ts). Original Drain paper (He et al., ICWS 2017) and LogPAI benchmarks established Drain as the best speed/accuracy balance among online statistical parsers; later Loghub-2.0 evaluations still rank it among the strongest non-LLM methods for grouping, although absolute parsing accuracy drops on rare or parameter-heavy templates at full scale.

Store the resulting cluster IDs, template strings, and extracted parameter lists per run. An MCP call can then answer “group all failures that match template X” or “show the parameter values that differed” without the agent grepping raw logs.

**Similarity spans (where runs of the same test agree or diverge, and across tests) are best handled by sequence alignment on the already-mined templates, not on raw text.** After Drain, each run becomes a short sequence of template IDs (or template + key parameters). Pure-JS libraries compute local or global alignment and highlight the spans that match versus the spans that diverge.

Useful libraries (all permissive):
- `@nlptools/distance` (MIT) — Smith-Waterman, Needleman-Wunsch, and other alignment algorithms on tokenized sequences.
- `strsimkit` (MIT, zero deps) — Levenshtein, Jaro-Winkler, LCS, Jaccard, Dice.

These are fast on typical test-log lengths (hundreds of lines). Simple token-overlap or LCS already surfaces “this test’s log pattern diverged after step 7.” Store the aligned spans (start/end indices + similarity score) so an agent can request “show the first point of divergence versus the last successful run” in one call.

**Anomaly detection against a baseline of earlier runs works well with classical methods on compact features.** Features can be: counts of each Drain template, timing/duration, error-keyword counts, or (for visual) pixel-diff percentage + number of changed regions. Train or compare against the distribution of prior successful runs.

Practical Node options:
- Isolation Forest implementations (`ml-isolation-forest` MIT from mljs; `isolation-forest` MIT; `@kanaries/ml` MIT pure JS/TS with IsolationForest, LOF, DBSCAN). Scores near 1 flag anomalies; the method is unsupervised and near-linear.
- Statistical baselines (z-score, modified z-score, IQR, MAD) via `simple-statistics` (ISC) or `divinator` (Apache-2.0, also includes Isolation Forest and LOF).

These give significant gains over naïve “any new log line is anomalous” rules because they learn normal variation (parameter values, occasional rare templates) and only flag true outliers. For visual change sequences, use Playwright’s built-in `toHaveScreenshot` / pixelmatch (MIT) or region-grouping diffs, then feed the resulting metrics (percent changed, bounding-box counts, or perceptual hashes) into the same Isolation Forest or threshold model. The pattern “this test’s visual change sequence shifted today” becomes a comparison of feature vectors, not a full image re-analysis by the agent.

**Light pure-JS / WASM machine-learning libraries (workbench-only, post-scenario, served via MCP) rarely beat the classic methods above for this domain.** They are useful only when you need semantic similarity on free-text error messages that Drain’s token overlap misses.

- `@huggingface/transformers` (Transformers.js, Apache-2.0) + `onnxruntime-web` (MIT). Runs ONNX models via WASM (and WebGPU where available) in Node with no native binary install. Small embedding models (e.g., all-MiniLM-L6-v2 ~23 MB) can be fetched from Hugging Face Hub or hosted locally; standard `fetch` respects corporate proxies. Inference for short texts is fast on WASM. Model licenses must be checked individually (most common small embeddings are Apache-2.0 or MIT).
- `ml.js` / mljs organization packages (MIT) and `@kanaries/ml` (MIT) supply pure-JS clustering, PCA, Isolation Forest, etc., with zero native dependencies.
- Larger generative or vision models (hundreds of MB to GB) are not worth shipping for log or screenshot analysis; they do not clearly outperform Drain + alignment + Isolation Forest on the metrics that matter (grouping the same failure, spotting divergence spans, flagging pattern shifts).

**Data-storage recommendation that lets the tools run at their best.** Persist per run: (1) Drain cluster ID + template + parameter list for every log line, (2) the sequence of cluster IDs, (3) compact numeric features (template histogram, duration, visual-diff metrics), (4) optional short embeddings only for free-text errors that failed template matching. Index by test ID and timestamp. MCP endpoints then answer grouping, similarity-span, and anomaly queries directly.

### Top 5 findings
1. Drain ports (especially `@agentix-e/drain-ts`, MIT) give the largest practical gain: online template extraction at hundreds of thousands of logs per second with high grouping accuracy and zero dependencies.
2. Sequence alignment on the resulting template sequences (LCS / Smith-Waterman via MIT pure-JS libs) cleanly surfaces agreement and divergence spans within and across tests.
3. Isolation Forest or simple statistical baselines on Drain-derived features (and visual-diff metrics) detect “this run’s pattern changed” far better than raw string rules, while remaining pure JS.
4. Transformers.js + ONNX Runtime Web (Apache-2.0 + MIT) is viable for optional semantic embeddings, but model sizes of ~20–50 MB and the need for proxy-aware fetching make it secondary; classic methods win for the core use cases.
5. Storing templates, sequences, and compact feature vectors (not raw logs or images) is what makes the MCP calls cheap and accurate.

### Libraries to adopt (with licenses)
- `@agentix-e/drain-ts` — MIT (log template mining).
- `@nlptools/distance` or `strsimkit` — MIT (similarity spans).
- `ml-isolation-forest` / `@kanaries/ml` / `isolation-forest` — MIT (anomaly detection).
- `simple-statistics` — ISC (statistical baselines).
- `onnxruntime-web` — MIT and `@huggingface/transformers` — Apache-2.0 (optional embeddings, workbench only).

### What not to adopt and why
- Any GPL/AGPL libraries (research-only under the stated constraint).
- Native-binary ML packages that trigger security scanners or require install steps.
- Large neural models (>100 MB) or full vision transformers for visual sequences — they add download, proxy, and latency cost without clear accuracy gains over Drain + pixelmatch/region features + Isolation Forest on typical test-automation data.
- Python-only stacks (Drain3 itself, loglizer, etc.) — the goal is pure Node runtime dependencies.

### Open questions
- Exact encoding of visual change sequences that maximizes signal for anomaly detection (region feature vectors vs. perceptual hashes vs. short embeddings of diff descriptions).
- Whether small embeddings measurably improve grouping of rare free-text failures once Drain + alignment are in place (needs a small internal evaluation on real test logs).
- Long-term stability of the pure-TS Drain ports and whether a maintained in-house subset is preferable to a dependency.
- Corporate proxy and offline caching strategy for any ONNX models that are adopted.