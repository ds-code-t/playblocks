# Grok: research on AI-efficient logs, text search and screenshots (2026-12-06)

Dan asked for this research to run in parallel: Claude researches the same ground in `docs/research/ai-efficient-logs-deep-research.md`, and you split it across your parallel sessions (Grok Heavy and Grok Build), one session per part below. Research only. Write only under `docs/review/` on the branch `review/grok-ai-logs-and-screens-2026-12-06`; never merge, never push to `main`, never edit PlayBlocks source. Cite every source with a link. Where you run an experiment, put its script and raw numbers beside your report and say exactly how to rerun it. Plain English, short sentences.

## Context to read first

PlayBlocks is a Node.js library on Playwright, with a Workbench (Blockly), a dashboard and an MCP server for agents. Read `AGENTS.md`, `docs/design.md` (the sections "Decisions from the review, part 6" and "Composite snapshots"), and `docs/research/agent-logs-and-signals.md` (the first pass, inspired by the old project; take nothing from that project's code).

Dan's guiding principle: AI agents in consumer projects should use as little of their own context, tokens and work as possible. They should rely on PlayBlocks' ready-made API and MCP calls for most things, and only zoom in with their own tools once a call has isolated an issue. Today agents run many grep and text-search commands to find things; PlayBlocks should answer those questions itself.

Work tools-first. Do not start from a storage layout and fit queries to it. First survey what tools and libraries exist and what they are best at, then design the stored structure so they run at their best. Practical gains only: ignore tiny speed differences; a tool earns its place only by a significant improvement. Runtime dependencies must be MIT, Apache, BSD or ISC (BlueOak and 0BSD allowed); say each library's license.

## Session A: screenshots and images

1. Exact and perceptual dedupe: content hashes, perceptual hashes (pHash, dHash, wavelet), SSIM, pixelmatch, odiff, and others. Tolerance for a blinking caret and a ticking clock. Speed and accuracy numbers on realistic screenshots (run them on a few hundred real browser screenshots if you can).
2. A change score between consecutive steps (the share of the screen that changed, where it changed), and "image spans": stretches where the screen did not change.
3. Element-focused pictures instead of whole screens: Playwright locator screenshots, clips and masks; storing only the element or region that changed.
4. Sub-image matching for known error pictures (a red icon, a "something went wrong" panel): template matching and feature matching usable from Node (OpenCV builds, WASM ports, pure JavaScript), and their cost.
5. References instead of duplicates: how a dashboard stores each picture once and refers to it; whether ReportPortal's API can reuse an attachment already uploaded instead of receiving it again (check its API docs and the Playwright agent's source); what a remote machine should send.

Report: `docs/review/grok-ai-logs-and-screens-2026-12-06/A-screenshots.md`.

## Session B: dense logs and query tools that replace grep

1. Dense logs combining everything: DevTools (console, network, performance, DOM changes), Lighthouse, Playwright traces, PlayBlocks' step log and composite snapshots.
2. Query engines and formats usable from Node: JSON Lines with indexes, SQLite with FTS5, DuckDB, Parquet, columnar stores, compression. Which questions each answers fast.
3. Text matching and lookup: exact, fuzzy, regex, ranked full-text (FlexSearch, MiniSearch, Lunr, Fuse.js, FTS5, tantivy bindings, ripgrep-style engines). Questions such as "where did this text first appear", "find this error across runs", "what changed between this step and the last".
4. Token-efficient answers: summaries first, paging, byte budgets, pointers into the data, folding repeats and stack traces, diff-style answers. What existing MCP servers do (Playwright MCP, Chrome DevTools MCP, observability and log MCP servers), and what research says about LLM context efficiency.
5. Propose the MCP tools: names, inputs, outputs, and a token budget for each.

Report: `docs/review/grok-ai-logs-and-screens-2026-12-06/B-logs-and-queries.md`.

## Session C: the flipbook

1. A very light video: a frame stored only when the screen changes, each frame shown for as long as that state lasted. Formats: animated WebP, APNG, or a JSON manifest of deduplicated frames played by a tiny viewer. Size, encode cost, browser support.
2. A flipbook of the composite snapshot itself: the screenshot with the page's element boxes laid over it, a new frame only when the snapshot changes, stored as a diff or reference where possible, with each frame's time. Is it practical? How compact? How would a viewer play it, and how would an agent query it ("what was on screen at step 12", "when did this element first appear")?
3. How ReportPortal and PlayBlocks' dashboard could show it.

Report: `docs/review/grok-ai-logs-and-screens-2026-12-06/C-flipbook.md`.

## Session D: analysis close to machine learning

1. Log template mining and clustering (Drain and its kin), grouping the same failure across tests.
2. Spans of similarity: where runs of the same test agree and where they diverge; within one test and across tests.
3. Anomaly detection against a baseline of earlier runs, for logs and for the visual change sequence ("this test's pattern changed today").
4. Libraries usable from Node, with licenses, and whether each gives a significant improvement over simple rules.
5. Light machine-learning and neural-net libraries for Node that need no native binary or install and trigger no security alert (pure JavaScript or WebAssembly: Transformers.js, ONNX Runtime Web, ml.js, others). Workbench-only, never in saved test scripts: analysis that runs on its own after a scenario ends and is served to agents through an MCP call, so they spend none of their own tokens on it. Model sizes, how to ship or fetch models on corporate networks (proxies), licenses, speed, and whether each clearly beats the classic methods above.

Report: `docs/review/grok-ai-logs-and-screens-2026-12-06/D-analysis.md`.

## Summary

When all sessions are done, write `docs/review/grok-ai-logs-and-screens-2026-12-06.md`: the five most significant findings, the libraries you would adopt (with licenses), what you would not adopt and why, the open questions for Dan, and a list of the session reports. Open it as a pull request against `main` for Claude to read; do not merge it.
