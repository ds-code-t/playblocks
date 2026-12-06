Grok Heavy (grok.com web chat, Heavy mode), run by Dan's orchestrator on 2026-12-06; copied verbatim. Sources: heavy-sources.md.
**Session A: screenshots and images — practical findings for a Playwright Node.js library**

AI agents should call ready-made API/MCP endpoints that return hashes, change scores, regions, or references. Agents should not grep or pixel-search screenshots themselves. Runtime dependencies stay on MIT, Apache-2.0, BSD, ISC (or BlueOak/0BSD). GPL/AGPL is research-only.

### 1. Exact and perceptual dedupe

**Exact.**  
Node’s built-in `crypto.createHash('sha256')` (or faster non-crypto hashes) on the raw PNG/JPEG bytes. Identical pixels produce identical hashes. This is the first filter and is essentially free. Store the hash as the primary key for every image.

**Perceptual.**  
- dHash (difference hash) is the practical default: fast, simple, good for screenshots. 64-bit hashes compared by Hamming distance. Typical “same image” threshold on screenshots is ≤4–6 bits out of 64.  
- pHash (DCT-based) is more robust to compression and mild resize but slower and usually unnecessary for UI screenshots.  
- Wavelet hashes exist in pure-JS ports but are less battle-tested than dHash for this use case.

**Libraries (all permissive):**  
- `@claudiu-ceia/dhash` (MIT) — pure 64-bit dHash, Node/Bun/Deno. https://github.com/ClaudiuCeia/dhash  
- `photo-hash` (MIT, uses sharp) — dHash with helpers. https://www.npmjs.com/package/photo-hash  
- `imghash` (MIT) — simple block-mean perceptual hash. https://github.com/pwlmc/imghash  
- `sharp-phash` (MIT, peer on sharp which is Apache-2.0) — popular pHash. https://www.npmjs.com/package/sharp-phash  
- Zero-dependency pure-JS options also exist (`@stabilityprotocol.com/phash`, MIT).

Classic C++ pHash is GPL-3.0 — research-only. https://github.com/aetilius/pHash

**Blinking caret and ticking clock.**  
Playwright already helps: `caret: 'hide'`, `animations: 'disabled'`, and `mask: [locator]` for clocks, timestamps, or spinners. Combine with a small Hamming threshold (≤5 on 64-bit dHash) or pixelmatch threshold 0.1 + ignore small regions. Pure perceptual hash alone is not enough; the capture options do most of the work.

**Numbers (from published benchmarks on real screenshots):**  
- Perceptual hash generation: typically a few milliseconds. Comparison: sub-millisecond.  
- pixelmatch on 1440×900 desktop screenshot: ~28 ms. On full-page or large images it can reach several seconds.  
- odiff (SIMD, Zig): 3–4 ms on the same 1440×900, and 5–7× faster than pixelmatch on large real-world pages (cypress.io example: ~1.17 s vs 7.7 s).  
- SSIM implementations: ~85 ms on 1440×900 (more perceptual but slower).  

pHash is best used as a cheap pre-filter; pixel-level tools are better for the final “did it really change” decision.

### 2. Change score between consecutive steps and “image spans”

A change score is simply `(diffPixels / totalPixels) * 100`.  

odiff and pixelmatch both return the raw count and percentage. odiff can also return the set of changed lines/columns, giving a rough bounding box of the change.  

**Image spans.** Group consecutive steps whose change score is below a threshold (for example <0.1 % or <0.5 %) as an “unchanged stretch.” Store one representative image (or just its hash) plus the start/end timestamps or step IDs. This collapses long idle periods for the agent and the dashboard.

pixelmatch’s newer `windowSize` option also reports the densest N×N window of differences, which helps ignore scattered anti-aliasing noise.

### 3. Element-focused pictures instead of whole screens

Playwright already supports this:  
- `locator.screenshot()` captures only the element (scrolls it into view, waits for stability).  
- `page.screenshot({ clip: { x, y, width, height } })` for arbitrary rectangles.  
- `mask: [locators]` paints dynamic regions (clocks, ads, user-specific data) with a solid color so they do not create noise.  

Storing only the changed element or a tight clip dramatically reduces size and focuses the AI agent on the relevant region. Prefer element screenshots whenever the interesting area is a known locator.

### 4. Sub-image matching for known error pictures

**Template matching** (find a known red icon or “something went wrong” panel):  
- OpenCV `matchTemplate` with `TM_CCOEFF_NORMED` is the standard.  
- `opencv-wasm` (BSD-3-Clause) ships a prebuilt OpenCV 4.3.0 WASM module. No native install. Works in Node. Size is large (tens of MB). Suitable for occasional targeted checks, not every step. https://github.com/echamudi/opencv-wasm  
- Modern OpenCV itself is Apache-2.0 (≥4.5). Older versions were BSD.  

**Feature matching** (ORB, AKAZE, etc.): available in the same OpenCV WASM builds. SIFT is now free but still heavier. For static error icons, template matching is usually enough and cheaper.

Pure-JS options are limited. Most complete pure-JS template matchers are GPL or too slow for production screenshots. Prefer element screenshots + known templates hashed or compared with pixelmatch first; fall back to OpenCV WASM only for rare “does this exact error panel appear” checks.

Cost: OpenCV WASM is significantly slower than a pure pixelmatch/odiff pass because of the WASM overhead and the sliding-window nature of template matching. Use it sparingly.

### 5. References instead of duplicates

**Dashboard / your own storage.**  
Content-addressable storage (CAS): compute SHA-256 of the image bytes, store the blob once under that hash, and everywhere else store only the hash + metadata (step ID, bounds, change score, element selector). Identical screenshots become references. This is the single biggest storage and transfer win.

**ReportPortal.**  
The public API and the Playwright agent (`agent-js-playwright`, Apache-2.0) require the full binary content (multipart log request or base64) every time. There is no documented endpoint to say “reuse attachment ID X” or “this is the same as hash Y.” Each log receives its own copy.  

What a remote machine should send:  
1. Compute SHA-256 locally.  
2. Ask the dashboard (or your own service) “do you already have this hash?”  
3. If yes, send only the hash + metadata.  
4. If no, upload the bytes once and record the hash.  

For ReportPortal specifically you still have to re-upload unless you put a deduplicating proxy in front of it.

### Top 5 findings

1. Exact SHA-256 first, then a cheap dHash (Hamming ≤5) as the near-duplicate filter. This eliminates almost all redundant work for agents.  
2. odiff (MIT) for change percentage and rough regions — 5–7× faster than pixelmatch on real screenshots while supporting anti-aliasing and ignore regions.  
3. Prefer Playwright locator screenshots + `mask` over full-page captures. Store only the relevant region.  
4. Content-addressable storage (hash → blob) so every picture is stored once and referenced. ReportPortal still forces re-upload.  
5. Template matching of known error images via OpenCV WASM is usable but expensive; keep it for rare targeted checks.

### Libraries to adopt (with licenses)

- `odiff-bin` — MIT. Fast change scores and regions. https://github.com/dmtrKovalenko/odiff  
- `pixelmatch` — ISC. Already used by Playwright; good fallback or when you need the exact algorithm Playwright uses. https://github.com/mapbox/pixelmatch  
- `@claudiu-ceia/dhash` or `photo-hash` — MIT. Lightweight perceptual dedupe.  
- Node `crypto` (built-in) for exact SHA-256.  
- `opencv-wasm` — BSD-3-Clause. Occasional template matching only.  

### What not to adopt and why

- Classic pHash C++ bindings or any GPL-3.0 perceptual-hash library — license incompatible with the runtime dependency rule.  
- Full feature matching (SIFT/ORB) on every screenshot — overkill and expensive for UI error detection.  
- SSIM as the primary comparison — slower and the accuracy gain does not justify the cost for most screenshot workflows.  
- Any library that forces a system OpenCV install for the common path — heavier than necessary.

### Open questions

- Empirical Hamming thresholds and false-positive rates on a few hundred real Playwright screenshots that contain blinking carets and ticking clocks (the published numbers are close but not from your exact corpus).  
- Whether a small custom pure-JS template matcher for fixed-size error icons would be faster than the OpenCV WASM path for your specific templates.  
- Exact size of the opencv-wasm package in a production bundle after tree-shaking (the raw WASM is large).  

These changes (hash-first, odiff change scores, element shots, CAS) give the largest reduction in agent tokens and tool calls with minimal new runtime surface.