Grok Heavy (grok.com web chat, Heavy mode), run by Dan's orchestrator on 2026-12-06; copied verbatim. Sources: heavy-sources.md.
**Session C: the flipbook**

**1. Light video (frame only on screen change, duration = time that state lasted)**

Store a new frame only when pixels differ above a small threshold. Hold each frame for the real duration of that state.

Formats:
- **Animated WebP**: Usually the smallest. Google data and tests show lossy animated WebP often 30–70% smaller than GIF (one claim of ~64% smaller lossy vs GIF); lossless also smaller. Full 8-bit alpha. Browser support ~96–97% global (Chrome 32+, Firefox 65+, Edge 18+, Safari 14+). Native `<img>` playback. Encode with sharp (Apache-2.0; dynamically links LGPL libvips—accepted for server-side use by most policies, no pure GPL). Example: 24-frame GIF ~2.8 MB → WebP q80 ~407 KB. Effort 2–4 is a good speed/size trade-off (~60–200 ms range for typical screenshot batches; higher effort buys small extra compression at higher CPU cost).
- **APNG**: Lossless, full alpha, fallback to first frame on old clients. Support also ~96–97%. Often larger than WebP for photo-like content, competitive or smaller for flat UI. Encode with UPNG.js (MIT, pure JS) or imagescript (MIT option / dual AGPL).
- **JSON manifest of deduplicated frames**: Best for variable durations and agent queries. Store unique frames as WebP (or PNG), manifest lists frame id/hash, durationMs, start time/step. Tiny viewer (canvas loop or timed `<img>`) plays it. No extra codec dependency. Most flexible when frames are sparse.

Change detection: pixelmatch (ISC, pure JS, no deps, used by Playwright; tens of ms on typical screenshots) or odiff-bin (MIT, SIMD-native, often several times faster). Threshold (e.g. >0.5–1% mismatched pixels, ignore AA) decides a new frame. Idle periods collapse to one long-duration frame.

Encode cost is low relative to test runtime. Storage gains are large for typical UI tests (5–20× smaller than per-step PNGs or continuous video).

**2. Composite snapshot flipbook (screenshot + element boxes)**

Practical and compact. Capture screenshot + element data (Playwright `ariaSnapshot` with boxes, or bounding boxes via locators / `page.evaluate`). New frame only when snapshot changes (pixel threshold or structural/box change).

Storage:
- Deduplicated WebP frames (or diffs if needed; full frames are simpler and WebP compresses near-identical frames well).
- Parallel JSON (or SQLite rows) per frame: timestamp/step, duration, list of elements `{role/selector, text, box:[x,y,w,h], ...}`.
- Typical test with 10–20 unique states stays well under 1 MB.

Viewer: timed sequence of images + SVG/canvas overlay of boxes (or pre-composited frames). Seek by time or step index.

Agent queries (via library API / MCP, not grep):
- “What was on screen at step 12” → lookup by step/cumulative time → return elements list + image URL/base64.
- “When did this element first appear” → scan indexed frames for first match on role/text/selector → return step/time.
Pre-index in SQLite (PlayBlocks already builds an index from records). One call answers; agents spend almost no tokens.

**3. Showing it in ReportPortal and PlayBlocks dashboard**

- **ReportPortal**: Attach animated WebP (plays as image in modern browsers) or the manifest + frames. Screenshots/videos are first-class attachments; video inline play has had CSP/history issues, so animated WebP or a link to a hosted viewer is more reliable. Rich artifacts docs confirm screenshots and videos are supported.
- **PlayBlocks dashboard**: Already has a rewindable timeline, SQL index (sql.js), run records with screenshots, and MCP. Add a flipbook player in the run/step details panel (tiny JS viewer for the manifest or native `<img>` for WebP). Index frames in the existing SQLite so dashboard query and MCP tools can answer time/step/element questions directly. Agents already query the index; extend with frame-specific tools.

**Top 5 findings**
1. Change-only + animated WebP (or JSON manifest of WebP frames) gives the biggest practical size win for sparse UI changes.
2. sharp (Apache-2.0) is the fast, practical encoder for animated WebP; pixelmatch (ISC) or odiff (MIT) for change detection.
3. Composite flipbook is practical: store frames + structured element/box JSON; agents query the index, not the pixels.
4. Browser support for both animated WebP and APNG is ~96–97%; native playback works.
5. PlayBlocks already has the dashboard/index/MCP surface; ReportPortal handles attachments. Small extensions surface the flipbook.

**Libraries to adopt**
- sharp — Apache-2.0 (note: prebuilt dynamically links LGPL libvips; fine for server/runtime, pure-JS fallback if policy is absolute).
- pixelmatch — ISC.
- odiff-bin / odiff — MIT (faster alternative).
- UPNG.js — MIT (APNG if preferred).
- imagescript — MIT option available (pure TS fallback for WebP/APNG).

**What not to adopt and why**
- Pure GPL/AGPL tools or runtimes (flagged as research-only per constraints).
- Heavy video codecs (FFmpeg etc.) for this use case — larger, harder to seek precisely, more dependencies; sparse change-only frames do not need them.
- Continuous full-frame video or per-step PNG dumps — wasteful storage with little agent benefit.

**Open questions**
- Exact pixel/structural threshold for “changed” (AA sensitivity, ignore regions).
- How much element detail to store per frame (full aria tree vs boxes + key text) vs size.
- Seek/performance limits for very long tests (hundreds of unique states).
- Whether pre-composited overlays or separate SVG layer is better for text sharpness and agent use.
- Pure-JS encode path if LGPL via sharp is a hard blocker in a given environment.