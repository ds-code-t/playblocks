# Session D: analysis close to machine learning

Engine: Grok CLI (Build), model Grok 4.7

This is the Grok Build session for D. Grok Heavy (grok.com) is not reachable from this run.

Research base: `main` at `1bc9a73cab53e341f1ae158990d25560234de578` ("Grok prompt: light ML libraries for Node (session D)"). Branch `review/grok-ai-logs-and-screens-2026-12-06`. Date of the runs: 2026-12-06. Node v22.18.0.

`docs/research/ai-efficient-logs-deep-research.md` is not in this clone. There is no parallel Claude write-up here to agree or disagree with.

This file is research. It does not change PlayBlocks source. Analysis belongs in the Workbench, after a scenario ends, and is served to an agent through an MCP call. It is not saved into a test script (AGENTS.md principles 3, 6, 17, and 19).

Locked decisions stay locked. Layers, the signal list, screenshot dedupe, the 64×36 change score, and "cross-run visual compare is information, never an alert" are in [docs/design.md](https://github.com/ds-code-t/playblocks/blob/1bc9a73cab53e341f1ae158990d25560234de578/docs/design.md) ("Decisions from the review, part 6" and "Composite snapshots") and [docs/research/agent-logs-and-signals.md](https://github.com/ds-code-t/playblocks/blob/1bc9a73cab53e341f1ae158990d25560234de578/docs/research/agent-logs-and-signals.md). Open items 32–38 stay open: [docs/open-items.md](https://github.com/ds-code-t/playblocks/blob/1bc9a73cab53e341f1ae158990d25560234de578/docs/open-items.md). Item 36's thresholds are measured below and left as they are.

Numbers below come from `D/results/summary.json`, `D/results/browser.json`, and `D/results/libs.json` unless a sentence says it is an inference or a cited paper. How to rerun is `D/README.md`.

## Recommendation

Ship about 80 to 150 lines of Workbench-only code. No new runtime dependency.

1. Mask UUIDs, hex, IPv4, URLs, and numbers with a regex.
2. Merge same-length lines at similarity 0.5 (the linear scan). Group a failure by template id plus the stable step key.
3. Keep the signal dictionary for paraphrases. It was the best cause grouping on this corpus.
4. Call a run changed when it has a new template, a count above that template's baseline max, or an adjacent pair the baseline never had. Say which. This is information for the agent, in the same spirit as visual compare.
5. Keep the locked pixel grid. A real error banner was 5.9% of the cells and 4 dHash bits. The 30% bar and the 10-bit bar are large-shift detectors.

## 1. Log templates and the same failure

### What the literature measured

Drain (He, Zhu, Zheng, Lyu, ICWS 2017) is an online fixed-depth parse tree. The paper reports accuracy on 2,000-line sets of about 0.99 (BGL), 0.84 (HPC), 0.99 (HDFS), 0.99 (Zookeeper), and 0.86 (Proxifier): [PDF](https://www.cse.cuhk.edu.hk/lyu/_media/conference/phe_icws2017_drain.pdf).

Loghub-2.0 (Jiang et al.) rebuilds the benchmark at about 3.6 million lines per set and finds that every parser drops versus the old 2,000-line sets: [arxiv 2308.10828](https://arxiv.org/abs/2308.10828). A later preprocessing paper quotes those averages: Drain grouping accuracy 0.840 and parsing accuracy 0.470; the LLM parser LogPPT parsing accuracy 0.760 and grouping accuracy 0.560. The same paper says a general regex preprocessor raised Drain's template-accuracy F1 by 108.9% relative: [arxiv 2412.05254](https://arxiv.org/html/2412.05254v1).

PlayBlocks needs the grouping, not a perfect template string. Parsing accuracy is the wrong target. An LLM parser that names the template better and groups worse is the wrong trade.

The Loghub-2k Drain README is a different, smaller protocol: [logpai Drain README](https://github.com/logpai/logparser/blob/main/logparser/Drain/README.md). Those F1 scores move a lot once the regex mask changes. Treat them as "preprocessing dominates," which matches the preprocessor paper.

Spell (Du and Li, ICDM 2016) merges by longest common subsequence and can join different lengths: [IEEE 7837891](https://ieeexplore.ieee.org/document/7837891). It is slower and it can shrink a template down to the shared words.

Drain3 is MIT. The header is on [drain.py](https://github.com/logpai/Drain3/blob/master/drain3/drain.py). IBM's note is [this blog post](https://developer.ibm.com/blogs/how-mining-log-templates-can-help-ai-ops-in-cloud-scale-data-centers). The raw `LICENSE` URL on that repo returned 404 in an earlier fetch, so this report does not cite a guessed license file. `@agentix-e/drain-ts` 1.1.1 is MIT, unpacked size 1,267,583 bytes (`npm view` on 2026-12-06). The registry document did not list a dependencies object. Leave both out. The algorithm is short enough to live in the Workbench. `mine.mjs` follows the control flow and is not a copy of that source.

### This corpus

40,000 lines, seed 20261206, 35 patterns, 11 failure causes, round-robin then shuffled. Variable pieces are button names, selectors, users alice–erin, hosts, UUIDs, URLs, and stack frames. Two stack lengths share the cause `stack`. Login and payment are different causes and differ by one word. Console errors are quoted on purpose, so a quote-mask can collapse them.

Scores:

- Grouping accuracy, as in Zhu et al.: a predicted cluster counts only when it equals exactly one ground-truth template group. [Tools and Benchmarks for Automated Log Parsing](https://arxiv.org/abs/1811.03509).
- Adjusted Rand index on template ids, and again on the coarser cause labels.
- Cause purity: share of error lines whose cluster's majority cause is their own cause.
- Cause keptTogether: size of the largest predicted cluster for that cause, divided by the cause size, then averaged.

Error lines sum to 29,713 (six causes at 3,429, plus 2,286, 2,285, 2,284, 1,142, and 1,142).

| Method | ms | lines/s | clusters | grouping acc. | cause ARI | purity | kept |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| exact | 11.1 | 3,617,585 | 20,354 | 0.1714 | 0.1962 | 1 | 0.1417 |
| mask-narrow | 26.1 | 1,535,296 | 844 | 0.3429 | 0.314 | 1 | 0.2327 |
| mask-wide | 23.4 | 1,709,453 | 338 | 0.4 | 0.4369 | 0.9231 | 0.3858 |
| signature, first line | 19.0 | 2,109,771 | 101 | 0.3715 | 0.3473 | 1 | 0.2772 |
| drain3 sim 0.4 | 16.7 | 2,394,521 | 32 | 0.8572 | 0.5128 | 0.9616 | 0.5 |
| drain3 sim 0.5 | 12.5 | 3,209,088 | 35 | 0.8858 | 0.5128 | 0.9616 | 0.5 |
| drain3 mask sim 0.5 | 21.6 | 1,849,788 | 30 | 0.7715 | 0.5128 | 0.9616 | 0.5 |
| drain3 mask sim 0.6 | 142.9 | 279,937 | 3,462 | 0.8571 | 0.5109 | 1 | 0.5 |
| paper tree sim 0.5 | 17.2 | 2,331,954 | 42 | 0.9143 | 0.4859 | 0.9634 | 0.359 |
| paper tree, masked, sim 0.5 | 15.5 | 2,577,353 | 40 | 0.8286 | 0.4859 | 0.9634 | 0.359 |
| linear sim 0.5 | 15.8 | 2,537,491 | 35 | 0.8858 | 0.5128 | 0.9616 | 0.5 |
| linear mask sim 0.5 | 16.9 | 2,371,607 | 30 | 0.7715 | 0.5128 | 0.9616 | 0.5 |
| linear mask sim 0.6 | 295.7 | 135,284 | 3,462 | 0.8571 | 0.5109 | 1 | 0.5 |
| drain3 sim 0.65, no mask | 84.1 | 475,762 | 928 | 0.8857 | 0.511 | 1 | 0.5 |
| guarded stoplist | 22.2 | 1,798,213 | 28 | 0.7714 | 0.446 | 0.8846 | 0.5303 |
| signals, design-doc phrases | 32.2 | 1,242,387 | 833 | 0.1429 | 0.4854 | 1 | 0.42 |
| signals, practical list | 28.5 | 1,402,446 | 811 | 0.0857 | 0.6607 | 1 | 0.5873 |

Spell, first 8,000 lines only: 58.9 ms, about 135,923 lines/s, 34 clusters, grouping accuracy 0.769, cause ARI 0.5443, purity 0.9666. That cause ARI is on a smaller sample. It is not a fair win over the 40,000-line Drain run. Leave Spell out.

k-means on every 5th error line (5,943 rows, 48-bin hashed bag, k set to the true cause count 11, 25 iterations): ARI 0.2581 in 42.2 ms. The k is an optimistic ceiling. It still loses to mask-narrow (cause ARI 0.314) and to the practical signals (0.6607).

### The tree and the linear scan tied

Drain3 here uses depth 4: root, token count, one prefix token, then the clusters (`maxNodeDepth = depth - 2`). The ICWS tree at depth 4 walks about three prefix tokens, so a user name in the prefix splits the tree.

On the sanity lines:

- `Timeout 10ms exceeded...` and `Timeout 20ms exceeded...`: Drain3, the paper tree, and the linear scan all return 1 cluster, `Timeout <*> exceeded while waiting`.
- `user alice logged in` and `user bob logged in`: Drain3 and linear return `user <*> logged in`. The paper tree returns 2 clusters.
- `user alice failed login at 100` and `user bob failed payment at 200`: Drain3 and linear return one cluster, `user <*> failed <*> at <*>`. The paper tree keeps them apart because `alice` and `bob` are in the prefix. The same paper tree merges login and payment when the user name matches, because those two lines share the prefix `user alice failed`.

On the full 40,000 lines, drain3 sim 0.5 and linear sim 0.5 produced the same scores: 35 clusters, grouping accuracy 0.8858, cause ARI 0.5128, purity 0.9616. The tree was faster by 3.3 ms (12.5 vs 15.8). At a few thousand lines that gap does not earn a second implementation. Use the linear scan.

The paper tree's grouping accuracy is higher (0.9143) because it keeps the user name. Login keptTogether is 0.2329 across 5 clusters. Payment is 0.2154 across 5. That splits one failure by the user who hit it. Cause keptTogether falls to 0.359. Higher template accuracy, worse "same failure."

### Similarity 0.6 rejects a line and its own template

`seqDist` skips `<*>` in the numerator and still divides by the full length. A mask that has already written `<*>` therefore lowers the score of a line against a template that looks just like it.

Measured on the stability stream (8 true templates, 1,600 lines, seed 20261213). After the narrow mask, every GET line is the four tokens `GET`, `<*>`, `<*>`, `<*>ms`. Two of the four tokens are wildcards, so the score against an identical template is 2/4 = 0.5. Threshold 0.5 accepts it (`0.5 >= 0.5`). Threshold 0.6 rejects it. The probe printed 200 GET singletons and one cluster of 200 for each of the other seven templates: 207 clusters. The last run has five GET lines, and `newIdsOnLastRun` for linear-mask sim 0.6 is 5. Those five are false "new template" alerts on a stream the miner has already seen 39 times.

Login stays together at 0.6, because `user <*> failed login at <*>` still scores 4/6 = 0.667. The footgun is the lines that are mostly parameters: GET, navigation, WebSocket. On the 40,000-line corpus both drain3-mask sim 0.6 and linear-mask sim 0.6 made 3,462 clusters and slowed down (142.9 ms and 295.7 ms). Purity rose to 1 because almost nothing merged. drain3 sim 0.65 with no mask made 928 clusters.

Leave the threshold at 0.5. Counting wildcards as matches would lift GET to 1.0 and would also lift login-versus-payment. That flag is a poor fix.

### Login versus payment, and a stoplist that lost

Drain3 sim 0.5 purity is 0.9616. `1 - 0.9616` times 29,713 is 1,141 lines, which rounds to the 1,142-line causes. Login and payment each have keptTogether 1 (each cause sits inside one cluster). The two-line sanity check merges them. Inference: they share one cluster, and that one mix is the whole purity gap.

A guarded merge was added to test a fix: refuse to wildcard a token if either side is in a stoplist (login, payment, timeout, visible, detached, denied, error, failed, click, fill, expect, and a few more), and refuse when more than one non-digit token differs. On the corpus it did separate login and payment (each keptTogether 1, one cluster). Overall it got worse: 28 clusters, cause ARI 0.446, purity 0.8846, keptTogether 0.5303. `1 - 0.8846` times 29,713 is 3,429 lines, one full cause sitting as the minority in mixed clusters. This report does not name that cause. The pairs were not traced line by line. The stoplist is not a win. It is left in `mine.mjs` so the loss can be rerun.

### Signals beat the miners on "same failure"

The practical list adds timeout, `ERR_CONNECTION_REFUSED` / `ECONNREFUSED` / `ERR_`, detached, `not visible` / `toBeVisible`, and `401` / `unauthorized` on top of the design-doc phrases (snag wording, denied wording, 404, certificate, proxy, covered / intercepts). Unmatched lines fall through to the narrow mask.

Cause ARI 0.6607, purity 1, 28.5 ms. Grouping accuracy is 0.0857 because one cause is several phrasings, so the metric that wants one cluster per template punishes a dictionary. That is the right punishment for template mining and the wrong one for "same failure."

What the list still splits:

- Stacks: 744 clusters, keptTogether 0.0127. Drain cannot merge `stack2` and `stack4` because the token counts differ (keptTogether 0.5, two clusters). A first-line signature still splits on `reading 'id'` versus `reading 'name'` (101 clusters overall, stack keptTogether 0.2579 in the signature row of the big run). Group stacks by the exception type plus the step key, and mask the quoted property. That rule was not coded here. Inference: it is a few lines, and it is the gap the miners leave.
- Login and payment: 5 clusters each, one per user name. The signal list has no login/payment phrase, so they fall through to the mask.
- Snag: keptTogether 0.6667 in 2 clusters. "We hit a snag" does not match "something went wrong" or "try again later." The dictionary only catches the phrases it contains.

mask-wide (quotes become `<*>` before the narrow mask) put every snag line in one cluster (keptTogether 1) and dropped purity to 0.9231. A quoted snag and a quoted denial can become the same `console error: "<*>"`. Leave quote-masking out.

### Stability

Forty runs of forty lines, eight true templates.

| Method | clusters | new ids on the last run |
| --- | ---: | ---: |
| exact | 1,394 | 35 of 40 lines |
| mask-narrow | 84 | 0 |
| mask-wide | 31 | 0 |
| drain3 sim 0.4 | 8 | 0 |
| drain3 mask sim 0.5 | 8 | 0 |
| paper tree sim 0.5 | 12 | 0 |
| linear sim 0.5 | 8 | 0 |
| linear mask sim 0.6 | 207 | 5 |
| guarded | 8 | 0 |
| first-line signature | 27 | 0 |

Exact lines invent a new template on almost every repeated line. Mask-plus-sim-0.5 does not. Sim 0.6 does, for GET.

## 2. Spans of similarity

Twelve step keys, `s01`–`s12`. Compared after templates are assigned.

Identical runs, and the same templates with different parameters: one agree span, `s01`–`s12`. Flat edit 13 equal, Jaccard 1. (A step log of 12 steps has 13 template tokens in this fixture because the log line and the step key are both in the flat sequence. The span that matters is the step-key span.)

Divergence at `s05` and `s06`:

- Step keys: agree `s01`–`s04` (4), diverge `s05`–`s06` (2), agree `s07`–`s12` (6).
- Flat edit: 11 equal, 2 deleted, 2 inserted.
- Jaccard of the bag of templates: 0.8571.

An extra retry inserted inside `s04`:

- Step keys: diverge at `s04` only.
- Flat edit: 13 equal, 0 deleted, 2 inserted. The edit spans are 4 equal, 2 inserted, 9 equal.
- Jaccard: 0.8571, the same number as the two-step content change.

The bag cannot tell an insertion from a replacement. The step key can. A full edit script can, and it is worth computing only for the run pair the agent already asked about. An earlier scorer marked only base indexes and reported the insertion as a perfect match. `lcsEdit` in `run-all.mjs` counts inserts. Use that version.

A bad parser that mints a new id per line: all 12 steps diverge, Jaccard 0, edit 13 deleted and 13 inserted. Template stability from section 1 is what keeps spans honest. Exact-line ids would paint every repeat as a divergence.

Across tests, computed rather than hardcoded: shared templates `open`, `fill`, `shot`. The other test also has `timeout`. Jaccard with checkout is 0.4286. Forcing the other test onto checkout's twelve step keys diverges all 12 keys. The agent answer is "shared open/fill/shot; the other test adds timeout." Aligned step keys answer "did this step change." The template set answers "do these tests share a prefix."

## 3. Anomaly against a baseline

### Log sequences

Eighty baseline runs of click, get200, fill, get200, click, expect, get200, shot. Probability 0.15 of an extra click after the first click. Probability 0.10 of a trailing debug. Baseline max counts: click 3, get200 3, fill 1, expect 1, shot 1, debug 1. Median debug count 0. Cosine cutoff 0.02166, set from the baseline cloud before the eval labels were scored.

Eval: 40 normal, 15 borderline (one extra debug, labeled normal), 15 with a new template `strict`, 15 with a debug surge of +20, 15 with fill and expect swapped.

| Rule | precision | recall | tp | fp | fn | tn |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| new template, or count above max by 5 or more, or an unseen adjacent pair | 0.9574 | 1 | 45 | 2 | 0 | 53 |
| count above max, no pair check | 0.9375 | 0.6667 | 30 | 2 | 15 | 53 |
| cosine distance only | 0.75 | 0.3333 | 15 | 5 | 30 | 50 |
| unseen pair only | 0.9574 | 1 | 45 | 2 | 0 | 53 |

The two false positives are borderline extra-debug runs (2 of 15). Normal runs: 0 of 40 flagged by the count/pair rules. The new template, the surge, and the swap were each 15 of 15 under the combined rule.

The count-only rule misses all 15 swaps. Cosine catches the surge (15/15) and misses every new template and every swap. One rare token does not move cosine past 0.02166. Cosine also flagged 1 of 40 normal runs and 4 of 15 borderline runs.

The unseen-pair row matches the combined row's totals because a new template and a debug surge also introduce a new pair (debug repeated, `strict` appended). The swap is the case the pair check adds on top of a count check. Report the reason (`new:`, `surge:`, `order:`) so the agent can see which rule fired.

Le and Zhang, ICSE 2022, show that deep log models with published F1 above 0.9 on HDFS do not keep that score once training selection, grouping, class balance, noise, and early detection change: [arxiv 2202.04301](https://arxiv.org/abs/2202.04301). This corpus agrees in direction: the count and pair rules beat a vector distance, and they say why. DeepLog, LogAnomaly, and LogBERT stay out.

### Visual change

The anomaly block also scored synthetic per-step `chg` values. Its "banner at s4" is `s4: 0.22` written in `run-all.mjs`. Baseline max at s4 is 0.0481. Margins 0.02, 0.05, and 0.15 all flag that 0.22 and a full-page step, and they leave clock jitter alone. An inserted step is reported as `new-step:s3b`. Index alignment of that insertion marked 4 other steps changed. Align by step key, which is the rule already in `visual.compare`.

Those margins do not transfer to the measured banner. The measured banner is about 0.056 to 0.059 (next section), which is only about 0.01 above the synthetic s4 max of 0.0481. A global margin of 0.05 or 0.15 would miss it. A margin tight enough to catch 0.056 will also sit close to the synthetic clock step, whose baseline max is 0.0199. Per-step bands plus the signal list are the banner detector. A single global margin is not. This agrees with the locked design: a big `chg` is a large shift, and a banner is a signal.

## 4. Libraries against the rules

Allowed runtime licenses are MIT, Apache-2.0, BSD, ISC, BlueOak, and 0BSD. GPL, AGPL, SSPL, and BUSL are research-only. LGPL is outside the allowed list too.

| Library | Version checked | License | What it did here | Verdict |
| --- | --- | --- | --- | --- |
| (none) mask + linear sim 0.5 | this repo's `mine.mjs` | n/a, first-party | Tied Drain3. 15.8 ms for 40,000 lines. Stable 8/8. | Adopt the idea. No package. |
| practical signal regexes | first-party | n/a | Best cause ARI, 0.6607, purity 1. | Adopt. Extends the list already in the design doc. |
| count + unseen pair | first-party | n/a | Precision 0.9574, recall 1 on the labeled set. | Adopt. |
| `@agentix-e/drain-ts` | 1.1.1 | MIT | Not run. Same algorithm as the 30 lines above. | Leave out. |
| Drain3 (Python) | master | MIT | Not run. Same algorithm. | Leave out. |
| `ml-kmeans` | 7.0.1 | MIT | Log ARI 0.2581 with oracle k. Package itself is pure JS, 66,200 bytes, no `.node`/`.wasm`. | Leave out. The library runs. The method loses. |
| `brain.js` | 2.0.0-beta.24 | MIT | 15 iterations, 40 toy sentences, 16 ms. Output was not the next template. Two runs disagreed (`expet200...` then ` expect shot`). | Leave out. See section 5 for the native peer. |
| `natural`, `compromise` | 8.2.6 / 14.21.0, npm view only | MIT | Not installed. General NLP. | Leave out. No log-specific gain was shown. |
| `ml` meta-package | 8.0.0 | MIT | Not installed. It is a bundle of many `ml-*` packages. | Leave out. |

`ml-kmeans` on an easy 11-blob matrix (the probe in `libs.json`) scored ARI 1.0 in 7.8 ms and 10.8 ms on two runs. That only shows the package executes. It is not a log result.

A tool earns a place by a significant improvement. On this corpus the significant improvements over exact lines are the regex mask, similarity 0.5, the signal list, and the count/pair rules. Packaged miners and k-means did not add one.

## 5. Light ML in Node, with no native install

The bar from the brief: pure JavaScript or WebAssembly, no native binary, no install-time security alert, Workbench-only, and it has to beat the rules above by a lot.

### What was installed, in `C:\pb\gcc\ai\scratch-D` only

`npm i --prefix C:\pb\gcc\ai\scratch-D ml-kmeans@7.0.1 brain.js@2.0.0-beta.24 onnxruntime-web@1.21.0 playwright@1.65.2` added 186 packages. Chromium install exited 0.

`run-libs.mjs` walked the scratch tree:

- `ml-kmeans` 7.0.1, MIT, 66,200 bytes, no binary.
- `brain.js` 2.0.0-beta.24, MIT, 4,552,787 bytes, no binary inside its own folder. Its only direct dependency is `thaw.js`. It declares `gpu.js` as a peer. npm installed the peer.
- `gpu.js` 2.24.1, MIT, depends on `webgpu` 0.2.9 (MIT) and optionally on `gl` 8.1.6 (BSD-2-Clause).
- `gl` is headless-gl. Its install script is `prebuild-install || node-gyp rebuild`. The tree contains `webgl.node` (1,014,784 bytes) and ANGLE DLLs (`libEGL.dll`, `libGLESv2.dll`, `d3dcompiler_47.dll`).
- `webgpu` contains `win32-x64.dawn.node` at 51,536,384 bytes, plus darwin and linux `.node` files.
- `onnxruntime-web` 1.21.0, MIT, 96,395,633 bytes in this install. Two wasm files and no `.node`/`.dll` inside that package: `ort-wasm-simd-threaded.jsep.wasm` (23,914,392 bytes) and `ort-wasm-simd-threaded.wasm` (12,666,427 bytes). npm view of 1.31.1 (not installed): MIT, unpacked size 150,622,959 bytes.

`brain.js` itself is pure JS. Installing it on this npm pulled a native GPU stack through the peer. That fails the "no native binary, no security alert" bar. The LSTM probe also failed the accuracy bar: 16 ms of training did not produce a stable next token, while four bigram counts on the same sentences are deterministic.

### Not installed, on purpose

`npm view` on 2026-12-06:

- `@huggingface/transformers` 4.3.2, Apache-2.0. Dependencies: `sharp` ^0.35.4, `onnxruntime-web` 1.31.0-dev, `onnxruntime-node` 1.30.0, `@huggingface/jinja`, `@huggingface/tokenizers`. Docs for the ONNX backend: [transformers.js backends](https://huggingface.co/docs/transformers.js/api/backends/onnx). v4 notes: [transformers.js v4](https://huggingface.co/blog/transformersjs-v4).
- `onnxruntime-node` 1.31.1, MIT, unpacked size 307,626,018 bytes. Native. Leave out.
- `sharp` 0.35.6, Apache-2.0 on npm. The install page says ready-compiled sharp and libvips binaries ship for Windows x64 and the other common platforms: [sharp installation](https://sharp.pixelplumbing.com/install). libvips is LGPL-2.1-or-later: [libvips README](https://github.com/libvips/libvips). LGPL is outside the allowed list. The optional `@img/sharp-wasm32` package is documented there as unsupported in browsers and unsupported in single-threaded environments. Leave sharp out. Native file listing of a transformers install was NOT RUN, because the package was not installed. The dependency list is enough.
- `@tensorflow/tfjs` 4.22.0, Apache-2.0, unpacked size 147,474,474 bytes. `@tensorflow/tfjs-node` is the native build. Neither was installed. The pure-JS build is large and was not shown to beat the rules. Leave out.
- `ml` 8.0.0, MIT. Not installed.

Model weights were NOT RUN. Nothing was downloaded from huggingface.co. Published file sizes for MiniLM or CLIP are not repeated here, because this session did not measure them. A paraphrase test (does "We hit a snag" embed near "Something went wrong") was NOT RUN. The signal list already has the design-doc phrases. A model would have to catch a large set the list misses, at a cost of a fetched weight file, before it would earn a place. That experiment was skipped to avoid a corporate-proxy fetch and a native install.

### Proxies

PlayBlocks requires Node >= 22.18. This clone is 22.18.0. Node's built-in `fetch` honors `HTTPS_PROXY` only from v22.21.0 / v24.0.0, and only when `NODE_USE_ENV_PROXY=1` or `--use-env-proxy` is set: [Node.js enterprise network configuration](https://nodejs.org/learn/http/enterprise-network-configuration). On 22.18.0 a Transformers.js download can fail while `npm` still works, because npm has its own proxy config. A live fetch was NOT RUN.

If a model is ever used, ship the files with the Workbench or cache them on an internal host. Do not call huggingface.co from a test run. `env.remoteHost` in Transformers.js defaults to huggingface.co. The usual cache path is `~/.cache/huggingface/hub/`. That path was not written here.

### Does any of it beat the classic methods?

No result in this session says yes.

- Template identity: linear sim 0.5, 15.8 ms, grouping accuracy 0.8858, zero new ids on a repeated stream.
- Same failure across phrasings: the signal list, cause ARI 0.6607.
- "This run changed": new template, surge, unseen pair. Precision 0.9574, recall 1, with a reason string.
- k-means at the true k: ARI 0.2581.
- A 15-iteration LSTM: not a usable next-token model, and its install pulled native binaries.

`onnxruntime-web` is MIT and its 1.21.0 package is wasm. It is also 96 MB here and 151 MB unpacked at 1.31.1. Nothing was scored with it. Leave it out until a model beats the signal list on a fixed threshold chosen in advance. That run was NOT RUN.

## Pixels, because the anomaly section needs a real banner

Open item 36 stays a starting point: cell change at brightness ≥ 24 or Cb/Cr distance ≥ 36, drop 8-connected components of 1 or 2 cells, big change at 30%, dHash flag at more than 10 of 64 bits. Grid 64×36 on 1280×720.

Synthetic bitmaps in `run-all.mjs` (bitmap font, no antialiasing):

| Pair | kept cells | chg | dHash bits |
| --- | ---: | ---: | ---: |
| identical, caret, clock at scale 2, 4, and 8 | 0 | 0 | 0 |
| two digits typed | 0 (1 raw cell dropped) | 0 | 0 |
| 48×48 red icon | 9 | 0.0039 | 1 |
| 640×72 banner | 128 | 0.0556 | 3 |
| other light layout | 332 | 0.1441 | 16 |
| dark page | 2,304 | 1 | 21 |

The synthetic clock scales scored 0 cells. Scale 8 is drawn from x=1040 and is wide enough that part of the glyph can fall past x=1280. That pair may be clipped. Scale 2 and scale 4 fit on the canvas and still scored 0, which is the threshold, on a bitmap font. The browser run is the one to quote for real text.

Chromium, `D/page.html`, viewport 1280×720, deviceScaleFactor 1, PNG screenshots, same grid. Playwright screenshot `caret`: [page.screenshot option](https://playwright.dev/docs/api/class-page#page-screenshot-option-caret). Two runs agreed on the pixel counts below (node pids 9752 and 70860).

| Pair | changed pixels | raw cells | kept | chg | dHash |
| --- | ---: | ---: | ---: | ---: | ---: |
| caret shown vs hidden, both focused | 22 | 0 | 0 | 0 | 0 |
| clock `10:41:02` to `10:41:03`, same focus | 131 | 0 | 0 | 0 | 0 |
| focus ring, caret hidden, vs idle | 2,055 | 2 (sizes 1 and 1) | 0 | 0 | 0 |
| caret shown vs idle (ring plus caret) | 2,077 | 3 (sizes 2 and 1) | 0 | 0 | 0 |
| red banner "Something went wrong" | 48,572 | 136 | 136 | 0.059 | 4 |
| dark page after that banner | 766,064 | 1,984 | 1,984 | 0.8611 | 12 |

A real caret is 22 pixels and does not flip a cell. A real seconds tick is 131 pixels and does not flip a cell. A focus ring is about 2,000 pixels and two or three cells, which the "drop components of size ≤ 2" rule removes. The banner is 5.9% and 4 bits: under the 30% bar and under the 10-bit bar. The dark page is 86.1% and 12 bits. The header stayed dark blue, so it is not 100% the way the synthetic full-frame dark page was.

Inference, labeled: signals catch the banner text. Per-step `chg` bands catch a step whose pattern moved. The 30% flag and the 10-bit flag catch a layout or theme change. Using either flag as a banner alarm would miss the banner that was actually drawn.

## MCP calls to add

Session B owns search (`log.find` and neighbours). These three are the analysis calls. They run in the Workbench after the scenario. Token figures are estimates of a short JSON answer, not measured tokenizer counts.

- `log.templates`. Input: run id, optional test, limit (default 8). Output: template, count, tests, one example line, step keys. About 200 tokens for eight groups.
- `log.spans`. Input: run id, the previous passing run. Output: agree and diverge step ranges, plus insert counts. About 80 tokens.
- `analysis.changed`. Input: run id. Output: a list of reasons (`new:`, `surge:`, `order:`, `new-step:`, `chg:` above that step's band). Empty list when nothing tripped. About 120 tokens. Information, not an alert, including when the only hit is visual.

`visual.compare` stays the design-doc tool. Extend its text with the measured caveat: a banner can be 4 dHash bits and `chg` 0.059, and a dark page can be 12 bits and `chg` 0.86.

## Left undone

- MiniLM / CLIP download and the paraphrase threshold. NOT RUN. Reason: Transformers.js 4.3.2 depends on native `onnxruntime-node` and on `sharp`/libvips, and this Node does not honor `HTTPS_PROXY` for `fetch`.
- `onnxruntime-node`, `sharp`, `@tensorflow/tfjs`, and `@tensorflow/tfjs-node` were not installed. Sizes and licenses are from `npm view` and the sharp install page.
- brain.js was not trained on the real anomaly sequences. The 40-sentence probe was enough to see an unstable toy result and a native peer.
- Which cause the guarded stoplist mixed was not traced. Purity arithmetic says it is about 3,429 lines. The name would be a guess.
- A head-signature that also masks quotes, for stacks, was not coded.
- Corporate proxy behaviour was not exercised live. The version boundary is from the Node.js docs.
- Claude's parallel research file was absent, so no comparison with it was possible.

## Cleanup

Scratch `C:\pb\gcc\ai\scratch-D` was deleted after the first push of this report. A follow-up `Get-Item` could not find that path. Packages lived only there. The recorded pids in the table below were absent when checked again after that delete.

Processes this session started, and how they stopped. None were killed by name.

| Pid | What | Stop |
| --- | --- | --- |
| 31656 | Node, first browser launch. `browser.process` is not a function on Playwright 1.65, and the throw sat outside `try/finally`, so `browser.close()` did not run. Chromium pid was NOT recorded. | Node exited. A later query for children of 31656 returned none. |
| 9752 | Node, browser rerun. | `browser.close()`, then the process exited. |
| 67700, 81612, 37560 | `chrome-headless-shell.exe`, children of 9752. | Closed with the browser. Absent in the later pid check. |
| 71080 | `powershell.exe` used to list those children. | Exited with 9752. |
| 70860 | Node, browser rerun with the isolated caret and clock pairs. | `browser.close()`, then exited. |
| 26828, 31096, 48280 | `chrome-headless-shell.exe`, children of 70860. | Closed with the browser. Absent when checked with 22128. |
| 46516 | `powershell.exe` for that listing. | Exited with 70860. |
| 23384, 22128 | Node, `run-libs.mjs`. | Exited 0. |
| 83852 | Node, a scratch probe of the sim 0.6 GET lines. | Exited 0. |
| 3068, 33892, 55472, 73676, 56684, 2384, 8692, 74532, 61476, 17516, 34032, 50688, 75756, 51148, 54084, 48200, 74392, 77572 | Short `npm view` processes. | Exited 0. |

Earlier `run-all.mjs` Node processes from the previous turn of this session had already exited before these pids were recorded. No display setting was changed. No window of Dan's was touched. No screenshot of his desktop was taken. The only page was `D/page.html`.
