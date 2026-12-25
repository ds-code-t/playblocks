# AI-efficient logs, text search, and screenshots

Research for PlayBlocks, Sunday 2026-12-06. Four Grok CLI sessions measured screenshots, log queries, a flipbook, and light analysis. Four Grok Heavy web chats answered the same questions. This note is the summary.

When a Heavy claim and a CLI measurement disagree, trust the CLI session. The sessions ran the code, kept the scripts, and wrote the raw numbers. Heavy often cites a benchmark from a different corpus. A few of its figures are not what the cited page says. The row-by-row check is in each session's `heavy-comparison.md`.

Claude's `docs/research/ai-efficient-logs-deep-research.md` is not in this clone. There is no line-up against it.

The design these notes have to fit is already written: `docs/design.md` (Decisions from the review, part 6, and Composite snapshots) and `docs/research/agent-logs-and-signals.md`. Open items 32 to 38 in `docs/open-items.md` stay open. Nothing here locks them.

## How this was run

Sessions A to D each ran as a separate headless Grok CLI (Build) session on Dan's Windows PC (Casita), in parallel, in their own clones, from `main` at `1bc9a73`. Grok Heavy was used for research through four web chats, one per session, and those answers are folded in here. This summary was written by a fifth Grok CLI session. No PlayBlocks source was changed.

## Five findings

1. The 64×36 grid, at brightness 24 and colour distance 36, is the picture test that earns a place. On session A's fixture it called every caret, every clock tick, and every reshoot the same picture (0 of 237 false "different") and missed 3 of 76 real changes, all of them the single letter "a". A 64-bit dHash does not. At distance 5 it called 62 of 76 real changes the same, and a header-colour change that moved 21.1% of the pixels had dHash median 0. Session A, section 1, `A/results/summary.json`.

2. The 2-cell noise drop and the 30% "big change" bar hide changes a person can see. Session A: the drop removes the focus ring (2 cells), a three-row scroll (2 cells), and the error panel becoming the warning panel (3 cells). In that same trace, dashboard to accounts is `chg` 0.020. Only the modal crosses 30% (`chg` 0.708). Session C: the same drop hides the word "mug" (530 pixels, 0 cells), the name "Ava", and twelve card keystrokes. Session D, on a real Chromium screenshot: the banner "Something went wrong" is `chg` 0.059 and 4 bits of dHash. The dark page after it is `chg` 0.861 and 12 bits. The 30% flag and the 10-bit flag catch the dark page. They miss the banner. Session A section 2, session C section 1, session D "Pixels".

3. The large saving for an agent is a short answer, not a faster index. On 60,000 synthetic events (7,202,351 bytes), folding 80 copies of one TypeError went from 51,635 bytes to 173. Folding sixty heartbeat lines went from 5,964 bytes to 45. The diff of two steps was 239 bytes against 11,816 for the raw events. A byte scan found a planted code in 0.607 ms. FTS5 counted a whole word in 0.027 ms and then missed `error` inside `TimeoutError`, and its trigram index was 7,041,024 bytes. The dashboard's sql.js 1.13.0 cannot open an FTS5 file. Session B, sections 2 to 4, `B/results.json`.

4. The flipbook is a JSON manifest over the JPEGs the grid already kept, played by the still viewer with a playhead. Session C's checkout: 13 frames, holds 18,600 ms, manifest 2,849 bytes, kept JPEGs 202,821 bytes. A lossy animated WebP of those frames is 90,930 bytes. The animation wrapper adds 200 bytes over the stills, so the codec, not the animation, is the saving, and the file is an export for a person. APNG was 552,758 bytes. A continuous WebM was 605,402 bytes. Headless Chromium played WebP and APNG in an `<img>`. Copying that image into a canvas stayed on the first frame. An agent does not watch the film. "What was on screen at step 12" was 328 characters of text. Session C, `C/results.json`.

5. "Same failure" and "this run changed" are a phrase list, a regex mask, and three counted rules. They do not need a Drain package or a neural net. On 40,000 lines, a linear scan at similarity 0.5 tied a Drain-shaped tree: 15.8 ms against 12.5 ms, grouping accuracy 0.8858 both times. The signal list scored cause ARI 0.6607 and purity 1. The rules "new template, count above the baseline max, or an unseen pair" scored precision 0.9574 and recall 1, and they say which rule fired. Cosine distance scored precision 0.75 and recall 0.333. Similarity 0.6 minted false new templates, because a masked GET line scores 0.5 against its own template. Session D, sections 1 to 3, `D/results/summary.json`.

## Libraries to adopt

No new runtime dependency.

The pieces to write are first-party, in the reporter and the Workbench, off the test path:

- SHA-256 of the file bytes, with Node's built-in `crypto`, after the grid says the frame is new. Session A, "Store each picture once".
- The 64×36 grid already described in `docs/research/agent-logs-and-signals.md` section 5.6. Session A measured it. Session C and session D used the same rule.
- A short normalised-correlation search for a known icon, next to the SSIM already in `src/select/pixels.ts`. It found the 28×28 icon in 22 ms. Session A, section 4.
- A DC-only JPEG reader only if the stored file stays JPEG quality 60. On 40 Chromium JPEGs the mean absolute error against jpeg-js was 1.84 grey levels, and the reader took 7.4 ms against jpeg-js at 18.3 ms. Session A's preference for a new file is PNG, because PlayBlocks already decodes PNG, a reshoot was byte-identical (60 of 60), and on this flat UI JPEG quality 60 was not smaller (median ratio 1.051, JPEG larger). A photo page was not measured.
- Gzip for `deep.jsonl`, through Node `zlib`. zstd was faster (6.8 ms against 35.4 ms) and 44 KB smaller on the bench file. The API is experimental, and that gap is not enough. Session B, "Compression".
- A regex mask, a same-length merge at similarity 0.5, the signal list, and the three change rules. Session D, `D/mine.mjs`. No package.
- The flipbook manifest: frame id, start step, duration, and the box-list id. Session C. No codec.

Already in the tree, and not added by this research: Playwright, Apache-2.0, as the peer dependency. sql.js, MIT, for the dashboard, with FTS3 only. The PNG decoder and the small SSIM in `src/select/pixels.ts`.

## What not to adopt, and why

Screenshots. `odiff-bin` 4.5.0 is MIT and ships a native binary. On the 1280×720 pairs it took 7.4 ms against pixelmatch at 2.62 ms, and it does not name the cells. Heavy's "5–7× faster" and "1.17 s vs 7.7 s" do not match the DEV post it cites, which says 4.247 s vs 7.712 s. `A/heavy-comparison.md`. pixelmatch 8.0.0 is ISC. It is a good pixel count and a poor "where". A dHash package does not separate screens on this fixture. `@techstark/opencv-js` is Apache-2.0 and 13,298,869 bytes. ORB found 0 keypoints on the error icon. The pure-JS search hit the same pixel. `opencv-wasm` is BSD-3-Clause and OpenCV 4.3.0 ([repo](https://github.com/echamudi/opencv-wasm)). Same decision: the bytes do not earn it. sharp is Apache-2.0 and links libvips, which is LGPL-2.1-or-later ([COPYING](https://github.com/libvips/libvips/blob/master/COPYING)). LGPL is outside the allowed list. Do not mask the clock at capture. The grid already ignores it, and a mask edits the evidence (606 bytes saved). Session A, section 3.

Logs. Do not add `better-sqlite3`, DuckDB, Parquet, FlexSearch, MiniSearch, Lunr, Fuse.js, Tantivy, or ripgrep. FlexSearch 0.7.43 (Apache-2.0) spent 201 ms and about 49 MB building an index. The scan had already answered. Fuse.js 7.1.0 (Apache-2.0) took 100 ms on 20,000 documents. `ripgrep-node` is GPL-3.0-or-later. Research only. DuckDB and Parquet were not timed. DuckDB needs a native binary. Parquet is a poor file to append one line to ([format](https://parquet.apache.org/docs/file-format/)). One JSONL of every DevTools source makes the byte scan worse. Keep the watch file, the trace zip, and the snapshot as they are. Session B, "Where this differs".

Flipbook. Do not store APNG (552,758 bytes), baked-in boxes (428,032 bytes against 4,030 of box JSON), a patch chain, or the continuous WebM (605,402 bytes) as the record. Do not add a video MCP tool. `shots.timeline`, `shots.at`, and `shots.find` answer in text. Session C, "What not to adopt". UPNG.js and imagescript are named by Heavy with no source this summary could tie to a sentence. See `C/heavy-comparison.md`.

Analysis. `@agentix-e/drain-ts` 1.1.1 is MIT, and its README's Loghub-2k averages (grouping accuracy 0.991, template accuracy 0.828) are real ([drain-ts](https://github.com/AgentiX-E/drain-ts)). The package is 1,267,583 bytes unpacked for an algorithm the linear scan tied. Isolation Forest and `simple-statistics` were not shown to beat the three rules. That "significant gain" sentence is unsourced. `@huggingface/transformers` 4.3.2 is Apache-2.0 and depends on native `onnxruntime-node` and on sharp. `onnxruntime-web` 1.21.0 is MIT and wasm, and the install was 96,395,633 bytes, with nothing scored. Node 22.18 does not apply `HTTPS_PROXY` to `fetch` unless a later Node is used with the env-proxy flag ([Node docs](https://nodejs.org/learn/http/enterprise-network-configuration)). `brain.js` is MIT. Installing it pulled a 51,536,384 byte `dawn.node`. Session D, sections 4 and 5.

ReportPortal cannot point a second log at a file already uploaded. `SaveLogRQ.File` has name, content, and content type ([javadoc](https://www.javadoc.io/static/com.epam.reportportal/client-java/5.4.15/com/epam/ta/reportportal/ws/model/log/SaveLogRQ.File.html)). Dedupe before the send. Session A section 5 and session C section 3 agree. Heavy agrees on the API and then says "ask with the hash". The hash is not enough. A caret is a new hash and the same picture.

## Open questions for Dan

These are `docs/open-items.md` items 32 to 38, plus item 16. The sessions inform them. They do not close them.

- **32. JPEG or PNG.** For a new screenshot file, session A would store PNG. A reshoot was byte-identical, the PNG decoder is already in the repo, and JPEG quality 60 was slightly larger on this flat UI. If the attachment stays JPEG, the small DC reader is enough and jpeg-js (BSD-3-Clause) is not. A photo page was not measured.
- **33. Which pictures get attached.** Attach and upload only a new picture id. "New" means the grid said so, then the hash. Sixty of sixty reshoots were the same bytes. The caret and the clock are the same picture and different bytes.
- **34. Log depth.** Session B does not choose `normal` or `deep` kept only on failure. The tools assume `deep.jsonl.gz` exists when `logDepth` was raised. The default is still yours.
- **35. When to scan.** Session D's three analysis calls run in the Workbench after the scenario, and the result is information, not an alert. The session does not say whether a passing test is scanned at the end of the attempt. That timing is still yours.
- **36. Thresholds.** Brightness 24 and colour distance 36 did the caret and clock job in session A and again in session D (22 pixels and 131 pixels, 0 cells). The 2-cell drop and the 30% bar are the two to revisit. Noise of 4 cells deleted every theme change in session A (the theme was one group of 3). A banner at 5.9% of the cells should not depend on the 30% flag. The timeline should show the share.
- **37. What the first signals read.** Session B agrees with the suggestion: the PlayBlocks log and the browser watch stream. Server logs wait. The watch stream already carries console, network, and a DOM summary.
- **38. Setting names.** No session proposes different names for `logDepth`, `keepDeep`, `signals`, `signalScan`, or `visual`.
- **16. The light video, still paused.** Session C would leave it paused. The practical view is the manifest and the existing viewer. A film of the whole test, attached to ReportPortal, would go past the locked failure rule: the picture after the failure, and the previous step only when it looks different.

Two further choices the sessions recommend, if you want them in the same sitting. No cross-launch pool of pictures. Retention deletes a launch, and a pool would keep the bytes after that. And no FTS5 file in the first build. Add one on the Node side later only if a real retained log makes the byte scan slow.

## Checks

Checked against `docs/review/grok-prompt-ai-logs-and-screens-2026-12-06.md`. Gaps are listed here. The session reports were not edited.

Numbered questions. A has 5, B has 5, C has 3, D has 5. Each report has a section for each of them. Sub-measurements the prompt allowed and the sessions skipped, and said so: full-resolution SSIM and a photo page (A), a captured Playwright trace, a Lighthouse run, and any DuckDB or Parquet timing (B), animated AVIF, a finished VP9 slideshow, four-box patches, and ReportPortal's own page playing `image/webp` (C), model-file sizes and a paraphrase test (D). D's prompt asked for model sizes. The report records the package sizes it installed and refuses published weight sizes it did not measure. That sub-question has no number.

Sources. External claims in the four reports are links, with these gaps. Session B names `tiny-trie` as MIT and gives no URL. Session D names `ml-kmeans`, `brain.js`, `natural`, `compromise`, and the `ml` meta-package with versions and licences and no URL on those rows. Session A's scratch-package licences live in `A/README.md`, taken from each installed `package.json`, with no link to the licence file. Session C's note that Playwright's ffmpeg tree contains an LGPL-2.1 text points at a local `COPYING.LGPLv2.1`, not a URL.

Experiments. Each session has scripts, raw JSON, and a rerun note: `A/README.md`, `B/README.md`, `C/README.md`, `D/README.md`. The raw files are `A/results/`, `B/results.json`, `B/followup.json`, `C/results.json`, and `D/results/`.

Licences of anything a session would actually ship. No new runtime package. The libraries that were installed for the benches and then rejected are MIT, Apache-2.0, BSD-3-Clause, or ISC, except where the report flags the exception: libvips LGPL-2.1-or-later (via sharp), Playwright's existing ffmpeg build LGPL-2.1, and `ripgrep-node` GPL-3.0-or-later (named, not installed, research only). `brain.js` is MIT and its install pulled native binaries. jpeg-js, the package session A measured and does not want, is BSD-3-Clause. pixelmatch is ISC. Heavy's session D answer calls pixelmatch MIT. That is wrong. Heavy's own session A answer says ISC.

Heavy's session C claims stay unsourced unless session C measured the same fact. `C/heavy-sources.md` is the panel dump, not a citation list. It is 65,139 bytes and 473 URLs, under 1 MB, so it was copied whole.

## Session reports

- [A. Screenshots](grok-ai-logs-and-screens-2026-12-06/A-screenshots.md). Experiments in [A/](grok-ai-logs-and-screens-2026-12-06/A/README.md). [Heavy answer](grok-ai-logs-and-screens-2026-12-06/A/heavy-answer.md), [sources](grok-ai-logs-and-screens-2026-12-06/A/heavy-sources.md), [comparison](grok-ai-logs-and-screens-2026-12-06/A/heavy-comparison.md).
- [B. Logs and queries](grok-ai-logs-and-screens-2026-12-06/B-logs-and-queries.md). Experiments in [B/](grok-ai-logs-and-screens-2026-12-06/B/README.md). [Heavy answer](grok-ai-logs-and-screens-2026-12-06/B/heavy-answer.md), [sources](grok-ai-logs-and-screens-2026-12-06/B/heavy-sources.md), [comparison](grok-ai-logs-and-screens-2026-12-06/B/heavy-comparison.md).
- [C. Flipbook](grok-ai-logs-and-screens-2026-12-06/C-flipbook.md). Experiments in [C/](grok-ai-logs-and-screens-2026-12-06/C/README.md). [Heavy answer](grok-ai-logs-and-screens-2026-12-06/C/heavy-answer.md), [sources](grok-ai-logs-and-screens-2026-12-06/C/heavy-sources.md), [comparison](grok-ai-logs-and-screens-2026-12-06/C/heavy-comparison.md).
- [D. Analysis](grok-ai-logs-and-screens-2026-12-06/D-analysis.md). Experiments in [D/](grok-ai-logs-and-screens-2026-12-06/D/README.md). [Heavy answer](grok-ai-logs-and-screens-2026-12-06/D/heavy-answer.md), [sources](grok-ai-logs-and-screens-2026-12-06/D/heavy-sources.md), [comparison](grok-ai-logs-and-screens-2026-12-06/D/heavy-comparison.md).
