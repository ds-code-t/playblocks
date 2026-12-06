# Round 3, session 4 (compositor): pixels and structure together (Grok)

Status: part of the PLA-15 round 3 write-up, batch 2. Written by Grok Bot from Build's loop 1 and loop 2 report. Then I re-ran the cheapest claims on the box.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7).

Two machines are involved. Do not mix their numbers.

| Item | Build's runs | My re-runs |
|---|---|---|
| OS | Debian 12, Linux 6.12.8+, x86_64 | Linux (the user's box), x86_64 |
| Browser | Chromium 159.0.8154.6, Playwright default headless (headless shell). Firefox 159.0 headless, started from hand-extracted debs. WebKit did not start | Google Chrome 156.0.8078.47, `/usr/bin/google-chrome`, new headless mode. A full Chrome, not the headless shell. No Firefox or WebKit installed |
| Playwright | 1.65.2 | 1.65.2 |
| Node | v22.23.3 | v24.22.1 |
| Python | 3.10.22, Pillow 12.3.0, numpy 2.2.6 | Pillow 12.3.0, numpy 2.5.5 |
| OCR, diff libraries | tesseract.js 5.1.1 (Apache-2.0), pixelmatch 6.0.0 (ISC), pngjs 7.0.0 (MIT) | not used |
| Viewport | 900×700 CSS px unless noted. `page.screenshot({ scale: 'device', caret: 'initial' })` unless noted | same |
| Hardware | 2 vCPU, about 4 GB RAM, no GPU, software rendering | 8 vCPU, 16 GB RAM, no GPU |
| Fixtures | round 3 fixtures at 127.0.0.1:8801. Template pieces joined with `+` | the same fixtures, from `/workspace/playblocks-notes/round3/lab/server.mjs`, port 8801 |

Could not run, as reported by Build: WebKit (missing host libraries), system tesseract, F4 desktop apps, headed mode. Could not run by me: Firefox and WebKit (not installed). So the Firefox results (C8, and the 18 px taller full-page picture) are not re-run.

## 2. Summary

- Viewport screenshot cost grows slower than the pixel count: 31.4, 80.1 and 130.9 ms at device scale 1, 2 and 3 (Build). CSS boxes do not move. HELD (R4): 32.5, 80.7, 138.0 ms.
- `caret: 'hide'` (Playwright's default) writes 4 DOM mutations on every shot. `caret: 'initial'` writes none. HELD (R1b).
- A Chrome full-page shot fires one `resize` and one visual-viewport `resize` every time. Firefox fires nothing (not re-run). HELD for Chrome (R1b).
- Freezing: `Animation.setPlaybackRate 0` alone makes two shots byte-identical and does not stop timers. HELD (R5). Virtual time paused alone stops timers and not CSS. HELD (R5).
- Build says the two together (rate 0, then virtual time paused) give two byte-identical shots 300 ms apart, in either order, and recommends it as the freeze. DIDN'T HOLD on my Chrome 156: the first shot works and the second never returns, in Playwright and in a raw CDP call, in either order (R1). I cannot tell whether the cause is the Chrome version or the headless-shell build Build used.
- A full-page shot leaves the `content-visibility: auto` box blank when it is off screen, and paints it while it intersects the viewport. HELD (R2).
- Forced colours repaints CSS and not canvas pixels, and the `change` event arrives within 50 ms (0 on a same-turn read, 1 after). HELD (R3).
- Copies, diffs and stitching (C20–C32, L2-3, L2-4), fonts, screencast, WebKit: output only, no code. UNVERIFIED. Not re-run.
- OCR of the canvas clip reads `CANVAS TOTAL 42` at scale 1, 2 and 3 with confidence 96 (L2-5). UNVERIFIED. Not re-run.
- Only one complete script was supplied (`cheap.mjs`, section 7b). I ran it verbatim.
- Heavy's final matches Build's loop 2 file apart from a two-line preamble. `r3-4-final-stale.md` is a loop 1 file and is not used.
- No invented numbers. Every number with a decimal point or four digits in the final is in Build's files.

## 3. Results table

Tags in this file:

- **RAN**: complete code is in this file with its output.
- **UNVERIFIED**: Build pasted output, or a code fragment, but not a runnable script.
- **HELD / DIDN'T HOLD**: my own re-run on my box, with the code in section 7.

Only `cheap.mjs` is a complete script. It covers C6, C7, C14 and part of C33. No row is tagged SOURCE or IDEA. There are no outside citations.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers | Build's verdict |
|---|---|---|---|---|---|---|
| C1 | F1 in Chrome and Firefox: 8 drawn rows, popover open, 31 light-DOM truth elements | UNVERIFIED (output only; no runnable code) | out | Load only | Chrome launch-to-ready was part of smoke, not a 5-shot bench | Holds |
| C2 | Pasted `server.mjs` throws `variant is not a function` until template literals are joined with `+` | UNVERIFIED (output only; no runnable code) | copy | n/a | Error text in section 1 | Holds. Fixture as pasted does not serve |
| C3 | Viewport shot cost at deviceScaleFactor 1 / 2 / 3 | UNVERIFIED (code fragment only) · timings HELD (R4) | out | Observer all zeros, 5/5 each. CSS rects of header, canvas, button identical. `devicePixelRatio` is 1, 2, 3 from first paint | 31.4 (29.2–35.9); 80.1 (72.7–92.3); 130.9 (129–149.5). PNG 900×700 / 1800×1400 / 2700×2100. Bytes 36890 / 101756 / 166002 | Holds. Slower than linear in pixels, not >10× at scale 3 |
| C4 | Unique colours and channel std of that viewport | UNVERIFIED (output only; no runnable code) | out | None beyond C3 | Unique 549 / 692 / 722. Mean channel std 47.5 / 46.5 / 46.6. Canvas unique 215 / 255 / 256. Ghost unique 1 at every scale, std 0 | Modest colour rise. Ghost has no ink |
| C5 | Box-downscale of scale 2 and 3 back to 900×700 versus the scale-1 shot | UNVERIFIED (output only; no runnable code) | out | n/a (offline) | Scale 2: channel>24 is 1.24%, SSIM 0.993, aHash distance 0. Scale 3: 1.09%, SSIM 0.993, aHash 0 | Same CSS layout, different raster |
| C6 | `caret: 'hide'` vs `caret: 'initial'` | RAN (cheap.mjs) · HELD (R1b) | out | hide: mutation 4 on every shot, 5/5, at scale 1, 2 and 3. initial: all zeros | hide scale 1: 27.9 (24.4–38.1). Re-run: 30.1 (23.8–31.6), mutation 4 each time | Holds. Default caret is visible to a mutation observer |
| C7 | Chrome full-page shot fires resize | RAN (cheap.mjs) · HELD (R1b) | out | resize 1, visualViewport resize 1, ResizeObserver 0, others 0, 5/5 after reset | 99.4 (96.5–109.6). PNG 900×4963, 59600 bytes. Re-run: 110.1 (105.9–123.3), same event counts, same PNG size | Holds |
| C8 | Firefox full-page shot is quiet | UNVERIFIED (output only; no runnable code) | out | All observer counters 0, 5/5 | Viewport 29.8 (27.8–45.5). Full page 132.8 (96.0–197.2). PNG 900×4981, 72922 bytes | Holds on Firefox 159 with the extracted GTK libs |
| C9 | `CSS.getPlatformFontsForNode` names the real font and sees no canvas glyphs | UNVERIFIED (code fragment only) | out | Not counted (the call is CDP). First try failed: `CSS.enable` before `DOM.enable` | After `DOM.enable`: header Liberation Sans, 13 glyphs; `#save` 4; `#ghost` 17; `#cv2` empty list. Median 0.6 ms over 8 calls (min 0.6, max 2.8) | Holds |
| C10 | Two shots 300 ms apart while the animation runs differ only in the red square | UNVERIFIED (output only) · HELD (R5) | out | Timers keep running (ticks 13 then 20). `playState` stays `running` | Not byte-equal. Channel>24: 0.2905% (1860 px at >0). Box [89,32]–[163,61]. pixelmatch 0.1: 0.276% | Holds |
| C11 | `Animation.setPlaybackRate 0` freezes pixels at scale 1 and 2, not timers | UNVERIFIED (output only) · HELD (R5) | out | Observer 0. `playbackRate` stays 1, `playState` stays `running`, `currentTime` stops. Ticks still advance (13→20 at scale 1, 15→22 at scale 2) | Byte-identical both scales. Shot after the freeze: scale 1 median 33.3 (29.7–33.4); scale 2 median 83.6 (79.3–85.1) | Holds. The page can see a stalled clock if it reads `currentTime` |
| C12 | `Animation.setPaused` on the animation id, and `getAnimations()[0].pause()`, also freeze pixels | UNVERIFIED (output only; no runnable code) | out for CDP, page for WAAPI | CDP: `playState` becomes `paused`. Ticks still advance (13→19). WAAPI same (ticks 13→20) | Both byte-identical across 300 ms | Holds. Pause is visible. Timers are not stopped |
| C13 | Virtual time pause alone stops timers and not CSS | UNVERIFIED (output only) · HELD (R5) | out | Ticks stay 13. Animation `currentTime` 666.7→1000.0. Observer not the point; the timer is | Shots not equal. Channel>24 0.2905%, same anim box as C10. Wall 372 ms for the pair | Holds |
| C14 | Rate 0, then virtual time pause: byte-identical at scale 1 and 2, timers stopped | RAN (cheap.mjs) · DIDN'T HOLD on Chrome 156 (R1: the second shot never returns) | out | Observer all zeros. Ticks stay 13. `currentTime` stays put. `playState` still `running` | Byte-identical. Pair wall 374 ms (scale 1) and 481 ms (scale 2), including the 300 ms sleep. Cheap re-run also byte-identical | Holds |
| C15 | Virtual time pause, then rate 0, does not hang here | UNVERIFIED (output only) · DIDN'T HOLD (R1 reverse order: the second shot never returns) | out | Same as C14: ticks frozen, clock frozen, observer 0 | Byte-identical. Wall 375 ms. This is the order an earlier note said broke screenshots | Does not fail on Chrome 159.0.8154.6 headless |
| C16 | `emulateMedia({ reducedMotion: 'reduce' })` does not freeze this animation | UNVERIFIED (output only; no runnable code) | out | `mediaChange` 1. `matchMedia` is true. Ticks still move | Shots not equal. Channel>24 0.2905% | Holds. The fixture has no reduced-motion CSS |
| C17 | Waiting until two shots match | UNVERIFIED (output only; no runnable code) | out | Nothing in the observer beyond the shots | Live: 6 pairs, 521 ms, no match. After rate 0: first pair matches, 115 ms | Holds |
| C18 | Screencast under the C14 freeze yields one frame, pixel-identical to `Page.captureScreenshot`, not byte-identical | UNVERIFIED (code fragment only) | out | Virtual time is paused, so timers are stopped | 1 frame in 400 ms. First frame at 11.1 ms. Frame 50196 bytes, capture 36890 bytes, channel delta 0, SSIM 1. Capture median 32.9 (20.7–33.5) | Holds. Cheaper first frame, same pixels, different PNG encoding |
| C19 | Screencast with only rate 0 (time still running) is still one frame in 400 ms | UNVERIFIED (code fragment only) | out | Animation clock is stopped; timers are not | n=1, first frame 15.7 ms, 50183 bytes. A capture after that was 33.0 ms, 36885 bytes | One frame is a headless behaviour, not only a paused-time behaviour |
| C20 | Sticky header pixels match across scrolled tiles. The full-page shot has one blue band. A naive stitch repeats it | UNVERIFIED (output only; no runnable code) | out | Tile pass: scroll 7, resize 0. Full page after: resize 1, visualViewport resize 1 | 8 tiles, one pass 427.9 ms (not a 5-run median). Header crop tile0 vs tile1: channel delta 0, SSIM 1. Full-page blue rows 0–31 only. Naive stitch: 8 bands, channel>24 vs full page 4.88%. Sticky-cropped stitch: 1 band, 0.39% | Holds. Full page is the cheaper tall picture (about 99–117 ms) and it does not repeat the header |
| C21 | The fixed popover is stamped identically in every viewport tile | UNVERIFIED (output only; no runnable code) | out | Same scroll events as C20 | Popover crop tile0 vs tile1: channel delta 0, SSIM 1. A second pass that tries to copy those document rows from a tile where the popover does not cover them filled 1 hole and missed 7 | The stamp is real. This step size cannot uncover it. Loop 2: a second offset of 34 px fills all 8. See L2-3 |
| C22 | `content-visibility: auto` text is missing from the full-page shot and present in an on-screen tile | UNVERIFIED (output only) · from top 0 and on-screen painted HELD (R2) | out | The tile scroll. The full-page resize from C7 | Full-page box at document y=1813, 900×120: 0 pixels with a channel < 240, before scroll, after `scrollIntoView`, and after the tile pass. Tile at scrollY 1336, viewport y=477: 944 dark pixels. Bottom text at y=4933: 895 dark pixels in the full-page shot | Holds for a full-page shot taken from the top, including after the box was on screen and scrolled away. Loop 2: the same full-page APIs paint 944 dark pixels while the box intersects. See L2-1 |
| C23 | Forced colours changes CSS paint, not canvas pixels, and reveals white-on-white | UNVERIFIED (output only) · same-turn 0 then 1, canvas unchanged, ghost 1 to 195 colours HELD (R3) | out | `matches` becomes true. Computed background of `#anim`, `#save` and the header becomes `rgb(255,255,255)`. Same-turn read: the `change` listener had not run yet (`mediaChange` 0, and a listener added after load also stayed 0). Loop 2: both listeners are 1 after 50 ms | Canvas mean abs delta 0, unique stays 215. Anim mean abs 139, 93% of pixels channel>24. Ghost unique 1→198, mean abs 48 | The CSS-versus-canvas split holds. Loop 2 correction: the event is deferred, not absent. A same-turn read is 0. See L2-2 |
| C24 | Achromatopsia and deuteranopia change CSS and not the canvas, in the screenshot | UNVERIFIED (output only; no runnable code) | out | No media query in the observer for this. The shot after a reset showed all zeros. The emulation itself was not separately instrumented | Achromatopsia: canvas mean abs 0; anim 74.6 (100% of pixels >24); save 33.1. Deuteranopia: canvas 0; anim 55.2 (100% >24); header mean abs 5.3 and 0% >24 | Holds for the screenshot. Not a full-framebuffer filter on this path |
| C25 | `page.content()` drops values, the open popover, and the closed shadow. The script source still contains the canvas words and the shadow markup | UNVERIFIED (output only; no runnable code) | page for `content()` and `toDataURL`; out for the CDP shadow read | The read itself | F1 HTML length 4497. `Ada Lovelace` absent (it is not in the F1 script). Checkbox `checked` absent. Popover `open` absent. `DOM.getOuterHTML` of `#host` is the empty div. CDP pierce `getOuterHTML` of the closed root is the button element. `body.innerText` has the ghost words and not the hidden panel, the closed details body, the canvas words, or the shadow words | Holds |
| C26 | A patched static copy matches the live viewport once the animation phase matches | UNVERIFIED (output only; no runnable code) | copy | The copy is a different document. Live observer on the source shot was all zeros | Phase-matched: channel>0 0.0251%, >24 0.0224%, box [226,125]–[238,137] (the checkbox glyph). pixelmatch 0.1: 114 px, 0.0181%. SSIM of the earlier anim-masked pair was 0.999994. aHash 0 | Holds. Budget for "same picture" is about 0.05% |
| C27 | `animation: none` or `animation-play-state: paused` on a fresh copy does not keep the live phase | UNVERIFIED (output only; no runnable code) | copy | Copy only | Both put `#anim` at x=0. Live frozen x was 84.4 and, on the phase run, 80.0. Unmasked live vs that copy: channel>24 0.313%. pixelmatch 0.1: 0.299% | The style sheet freezes a new copy at the start frame |
| C28 | An unpatched copy is a few percent off, not a near match | UNVERIFIED (output only; no runnable code) | copy | Copy only | Channel>24 3.42% (3.13% with the anim band masked). pixelmatch 0.1: 2.413%. SSIM 0.882. Missing: typed value, check, chosen option, shadow button, canvas bitmap, adopted green on Save, open popover. `save` background `rgb(239,239,239)` | Holds |
| C29 | Renaming Save to "Save changes" is a small, real diff. aHash does not see it | UNVERIFIED (output only; no runnable code) | copy | Copy only | Whole viewport channel>24 0.181% (box y=592–612). pixelmatch 0.1: 0.158% (994 px). aHash 0, dHash 0. Whole-page SSIM 0.998. The original 46×21 button crop only covers the edge of the wider label (about 5% of that crop) | Holds. Do not use a 64-bit hash for a label edit |
| C30 | Live F1 vs live F3 (modal open, banner, reorder, rename) | UNVERIFIED (output only; no runnable code) | out | Each page's own load | Channel>0 98.23%, >24 91.64%, SSIM 0.822, aHash distance 2, dHash 15. pixelmatch 0.1: 12.05%. pixelmatch threshold 0: 96.52% | The backdrop is a real change. Default pixelmatch under-calls it |
| C31 | Patched F3 copy vs live F3 | UNVERIFIED (output only; no runnable code) | copy | Copy only. `showModal` throws if the serialized `open` attribute is left in: dialog is already non-modal | After stripping `open` and calling `showModal`: modal true, popover true, banner present, rows Edit Gamma / Alpha / Beta, save text "Save changes", no page errors. Channel>24 0.291%, box [0,82]–[103,111], which is the anim under the 50 px banner (copy used `animation: none`, not a phase match) | The modal picture copies. The leftover is the square's phase |
| C32 | Unfolding a copy: hidden panel, details, and the virtual-list spacer | UNVERIFIED (output only; no runnable code) | copy | Copy only | Naive (show hidden, open details, `overflow: visible`, keep the 4800 px spacer and the 8 rows): scrollHeight 9767, 8 text rows, spacer height 4800, PNG 900×9767, 99% near-white, 99247 bytes. Honest (200 static rows, spacer removed): also scrollHeight 9767 and row box height 4802, 200 text rows, 314685 bytes, white fraction 0.983 vs 0.991. `body.innerText` on the live page does not include "Hidden panel" or "Details body". The hidden element's own `innerText` does, and it has 0 client rects | The spacer is a blank of the same height as 200 real rows. `innerText` on the element itself is not a visibility test |
| C33 | DOMSnapshot boxes plus a colour rule, then OCR | RAN (cheap.mjs, snapshot part) · HELD (R1b). OCR and colour-rule parts UNVERIFIED | out for the snapshot and the shot; the OCR reads the PNG | Snapshot observer all zeros | Snapshot median 2.5 (2.2–3.1), re-run 2.1 (2.0–2.6). 150 strings, no canvas words, shadow words present, ghost words present. 108 layout boxes, 46 text boxes. 90 candidates in the viewport. 4 with no layout text. Rule `unique>=12 OR (edge>=8 AND unique>=6)` flags INPUT (152 colours), SELECT (108), CANVAS (215) and skips the anim DIV (3 colours, edge 5.28). OCR: canvas `CANVAS TOTAL 42` conf 96; input `Ada Lovelace` conf 83; select empty conf 0; anim empty. Warm canvas median 32.2 (31.5–36.5). First canvas call 82.1 ms | Canvas is found. The select is a false OCR positive. Savings are 87/90 against every box, and 1/4 against the no-text set |
| C34 | `canvas.toDataURL()` vs an element screenshot | UNVERIFIED (output only; no runnable code) | page for `toDataURL`, out for the element shot | `toDataURL` runs in the page | Data-URL PNG is RGBA, alpha mean 20. Naive RGB convert (transparent → black) disagrees with the shot by channel>24 on 95.6% of pixels. Composited on white: channel>24 is 0%. pixelmatch on the PNGs: 0 mismatch | The bitmaps match. Dropping alpha does not |
| C35 | WebKit does not start | UNVERIFIED (output only; no runnable code) | n/a | n/a | Host library error, section 1 | Not measured |
| L2-1 | Full-page paint of `content-visibility: auto` depends on whether the box intersects the viewport at capture | UNVERIFIED (output only) · HELD for the direction (R2) | out | Full page: resize and visualViewport resize, usually 1. Two nopause shots were 2/2/2 (a.pw sample 1, and c CDP sample 3). Viewport while intersecting: scroll 1 on the first shot only. Pause batches: the post-shot observer read was not taken (the evaluate hung; see section 5) | No pause, dark pixels in the 900×120 box, 5/5 identical. (a) never scrolled: pw full 107.5 (102.7–117.7) dark 0; CDP full 99.8 (97.9–111.5) dark 0; bottom 895. (b) into view then back: viewport 20.3 (17.1–34.7) dark 944; pw full 113.9 (108.7–135.5) dark 0; CDP 95.8 (93.3–99.4) dark 0. (c) full page while intersecting: viewport 21.1 (17.9–23.9) dark 944; pw full 109 (107.1–117.1) dark 944; CDP 103.7 (94.9–115.8) dark 944. Virtual-time pause: (a) pw 113.2 (108.7–118.4) dark 0; CDP 108.4 (95.7–121.8) dark 0. (b) viewport 18.8 (15.4–35.2) dark 944; full after back 116.4 (113.6–130.1) dark 0, bottom 895. (c) pw full 112.7 (110.1–126.7) dark 944; one CDP full 102.4 ms dark 944 | Planning stuck condition failed. Full page paints the text while the box intersects, and not otherwise. Pause does not change that split |
| L2-2 | Forced-colours `change` is deferred under 50 ms. Canvas pixels stay put on both screenshot APIs. Vision deficiency is the same canvas split | UNVERIFIED (output only) · HELD (R3) | out | Immediate read: listeners 0, `mediaChange` 0, `matches` already true, styles already restyled. After 50 ms: fcInit 1, fcAfter 1, mediaChange 1. Turning it off is the same delay. Reduced motion is the same delay. First forced-colour shot in the exp2 bench saw mediaChange 1; later shots, reset first, saw 0 | Canvas mean abs 0, unique stays 215, both APIs, forced colours and both vision modes. Forced colours: header mean abs 186.074, ghost unique 1→198 mean abs 47.59. pw shot median 29.6 (25.5–32.6), CDP 31.4 (30.8–31.6), both 38927 bytes. Achromatopsia canvas 0, anim 68.237. Deuteranopia canvas 0, anim 46.742, header 5.287 with 0% >24. Ghost stays 1 unique colour under vision | Planning "listeners stay 0" is only the same-turn read. Canvas-unchanged holds. CSS regions move. Ghost gains colours only under forced colours |
| L2-3 | A second scroll offset of the popover height fills the fixed-layer holes | UNVERIFIED (output only; no runnable code) | out | Tile runs: scroll 15, then 16, 16, 16, 16. Resize 0. The full-page shot in that session: resize 2, vvResize 2, ro 2 | Step 668, offset 34, maxScroll 4263. One pass: 7 footprints unpainted 6732 each, last footprint filled (same 3212, differ 3520). channel>24 vs full page outside `#cv` 1.0811% (47124 px). Two pass: unpainted 0 on all 8, each same 3212 / differ 3520. channel>24 0.072% raw (3215 px), 0.0534% with `#cv` masked (2329 px). Both composites: one blue band, rows 0–31. Both-pass bench 529.6 (526.2–530.8) ms. Full page in that session 120.6 ms | Planning stuck condition holds. Diff is under 1% outside the content-visibility box |
| L2-4 | A real `page.check` removes the 13×13 checkbox residual. The `checked` attribute and the `.checked` property do not | UNVERIFIED (output only; no runnable code) | copy | The copy is a different document. Live source shot: observer all zeros, 34.6 ms. Copy shots have no observer | Checkbox integer crop (rect 226.125,125,13×13 → x 226–239, y 125–137, n=182): attr / prop / propChange n24=141; click and clickFocus n24=0, and the +4 px pad is also 0. Whole image n24: attr 437 (only y 124–142, x 226–339); prop and propChange 617 (180 anim + 437); click 476 (180 anim + 296 at x 283–339); clickFocus 180 (anim only, box y 32–61, x 77–109). clickFocus pixelmatch 0.1: 90 px, 0.0143%. Attr phase-matched the live shot (x 77.7749). The other copies matched a later `currentTime` (x 79.997) | Split. The planning stuck condition holds for a real check. It fails for the property and the attribute. Loop 1's residual was the property path |
| L2-5 | deviceScaleFactor 2 or 3 does not change the canvas OCR string and does not raise confidence | UNVERIFIED (output only; no runnable code) | out | Observer all zeros at each scale. The OCR reads a PNG, not the page | Scale 1 crop 260×40: shot 32.9 (31.3–34), first OCR 85.4 ms conf 96, warm 34.0 (32.3–42.6). Scale 2 crop 520×80: shot 82.8 (80.5–87.9), first 44.6 ms conf 96, warm 40.1 (39.9–40.1). Scale 3 crop 780×120: shot 143.9 (135.9–148.6), first 48.5 ms conf 96, warm 49.3 (48.6–52.3). Text `CANVAS TOTAL 42` on every call | Planning stuck condition holds. Confidence stays 96. It does not go up |

## 4. Experiments

This is Build's text, copied from the merged file (`r3-4-final.md`, which equals `r3-4-build2.md` apart from two preamble lines). I have not edited the numbers. Only the snippets shown are code. Most programs it names (`metrics.py`, `loop2a.mjs`, `loop2b.mjs`) were not supplied.


Versions for every block: Node v22.23.3, Playwright 1.65.2, Chrome 159.0.8154.6 headless, unless the block says Firefox. Observer installed with `context.addInitScript` before `goto`. Reset with `window.__resetSeen()` after `prepare` and again before the measured call.

### C1–C2 Fixture

Question: does the pasted server serve F1?

Output of the unmodified server on the first request:

```
TypeError: variant is not a function
    at page (file:///tmp/compositor/server.mjs:31:1)
```

After joining the return templates with `+`:

```
f1 200 4076
f3 200 4364
api 200 2601
```

Chrome smoke: `{"rows":8,"pop":true,"truths":31,"font":"sans-serif","dpr":1}` version `159.0.8154.6`, errors `[]`. Firefox smoke, same object, version `159.0`.

### C3–C5 Scale

Question: what do scale factors 1, 2 and 3 cost, and do they change layout or only the raster?

Code that produced the timings (one context per scale):

```js
const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: dsf });
await context.addInitScript(OBSERVER);
// goto /f1, prepare, reset
const t0 = performance.now();
const buf = await page.screenshot({ caret: 'initial', scale: 'device' });
```

Five shots each. Exact benches are C3 in the table. Rects at all three scales: header `{x:0,y:0,w:900,h:32}`, canvas `{x:0,y:165,w:260,h:40}`, `#under` `{x:600,y:72,w:180,h:40}`.

Colour counts are from Pillow on those PNGs. Ghost crop is one colour, standard deviation 0, at every scale. The red square is 3 colours at scale 1 (edge anti-alias) and 1 colour at scale 2 and 3. Canvas unique colours 215, 255, 256. Edge energy of the canvas falls (26.4, 12.1, 8.7) because a mean neighbour-diff is not scale-invariant: more interior pixels.

Downscale used Pillow `BOX` to 900×700. Scale 2 versus scale 1: channel>24 1.2375%, SSIM 0.993152, aHash Hamming 0, 16 px block-mean failures 0.332%. Scale 3: channel>24 1.086%, SSIM 0.993039, aHash 0. For a composite: scale is a sharper raster of the same CSS boxes, not a new layout, and it is not a supersample of the scale-1 PNG.

### C6–C8 Shots the page can see

`caret: 'initial'` viewport, five shots, scale 1: every `seen` is all zeros. Median 31.4 ms.

`caret: 'hide'`, five shots: `mutation: 4` every time, everything else 0. Same 4 at scale 2 and 3.

Chrome `fullPage: true`, reset first, five shots. Every `seen` is `{resize:1, vvResize:1, ro:0, mutation:0, ...}`. Median 99.4 ms. PNG 900×4963.

The cheap re-run (section 7) got median 110.1 ms and the same event counts. A full-page shot taken without resetting first also picked up load mutations. Those were not counted as the shot.

Firefox, same script, five shots: viewport median 29.8, all zeros; full page median 132.8, all zeros; PNG 900×4981. Firefox is 18 px taller. I did not pixel-diff the two engines.

### C9 Fonts

First call failed:

```
Protocol error (CSS.enable): DOM agent needs to be enabled first.
```

Then:

```js
await client.send('DOM.enable');
await client.send('CSS.enable');
await client.send('CSS.getPlatformFontsForNode', { nodeId });
```

Output:

```
header: Liberation Sans / LiberationSans, custom false, 13 glyphs
#save: 4 glyphs
#ghost: 17 glyphs
#cv2: []
median 0.6 ms (8 calls, min 0.6, max 2.8)
```

`getComputedStyle(document.body).fontFamily` is `sans-serif`. The canvas string is not a platform font. For a composite: a font probe will not find canvas ink.

### C10–C17 Freeze

Question: which clock actually stops?

`document.getAnimations()` after load is one animation, name `slide`, `playState: "running"`, `playbackRate: 1`.

| Procedure | Byte-identical 300 ms apart | Ticks | currentTime | playState reported to the page |
|---|---|---|---|---|
| nothing | no, 0.2905% in the square | 13→20 | advances ~333 ms | running |
| `Animation.setPlaybackRate {playbackRate:0}` | yes, scale 1 and 2 | still advances | frozen | stays running, rate stays 1 |
| `Animation.setPaused {animations:[id], paused:true}` | yes | still advances | frozen | paused |
| `getAnimations()[0].pause()` | yes | still advances | frozen | paused |
| `Emulation.setVirtualTimePolicy {policy:'pause'}` only | no, same 0.2905% square | stays 13 | advances ~333 ms | running |
| rate 0, then virtual time pause | yes, scale 1 and 2 | stays 13 | frozen | stays running |
| virtual time pause, then rate 0 | yes, scale 1. Did not time out | stays 13 | frozen | stays running |
| `emulateMedia({reducedMotion:'reduce'})` | no, 0.2905% | still moves | moves | running. `mediaChange` 1 |

`Animation.enable` before navigation produced id `"1"`. `setPaused` needs that id. There is no argument-less pause in this protocol.

Wait-until-match, 60 ms apart, stop at the first equal pair or 6 tries: live flags `[false,false,false,false,false,false]` in 521 ms. After rate 0: `[true]` in 115 ms.

Catch: rate 0 is invisible to the observer and to `animation.playbackRate`, and visible to anyone who polls `currentTime`. Pause is visible as `playState`. Only virtual time stops `__ticks`. The combination is the one that freezes both the picture and the timers. On this build the order does not matter for the screenshot. I would still do rate 0 first, because that is the order that was already known to be safe, and this is one Chrome.

### C18–C19 Screencast

Under the C14 freeze:

```js
await client.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
// 400 ms, then stopScreencast, ack each frame
```

1 frame, at 11.1 ms, 50196 bytes, 900×700. `Page.captureScreenshot` median 32.9 ms (20.7, 31.2, 32.9, 33.0, 33.5), 36890 bytes. Pixel delta 0, SSIM 1, bytes not equal.

With only rate 0: also 1 frame in 400 ms (15.7 ms, 50183 bytes). Headless is not delivering a frame stream here. The single frame is usable. It is not a video.

### C20–C22 Tiles, sticky, fixed, content-visibility

Rate 0 first so the square does not move between tiles. Scroll step `700-32`. No `requestAnimationFrame` after a virtual-time pause (that would not fire). This pass did not pause virtual time.

`scrollHeight` 4963. Eight tiles. Scroll events: 7. One pass 427.9 ms. A later single viewport shot, five times: median 32.0 ms (29.6–35.6).

Header colour `#246` is rgb(34, 68, 102), tolerance 18, row kept if more than 40% of the row matches. Full-page PNG: one band, rows 0–31. Naive paste of each viewport at `scrollY`: bands at 0, 668, 1336, 2004, 2672, 3340, 4008, 4263. Channel>24 versus the full-page PNG: 4.883%. Cropping the top 32 px off every tile after the first: one band, channel>24 0.389%.

Popover rect `{x:520, y:200, w:197.8, h:34}`. That crop is identical on tile 0 and tile 1. The fixed layer is in every tile. Trying to refill those document rows from a tile where they fall outside the popover and below the header filled 1 of 8 and missed 7. The scroll step is too coarse. For a composite: take sticky and fixed from one viewport, and do not stamp them down the page. The full-page shot already did the sticky part (one band) and it was faster. Loop 2 ran the second offset this paragraph did not. See L2-3. The one-pass miss of 7 is reproduced there. The two-pass fill is not a correction of these numbers.

`content-visibility` section document box `{x:0,y:1813,w:900,h:120}`. Dark means any channel < 240.

| Picture | Dark pixels in that box |
|---|---|
| Full page, never scrolled | 0 |
| Full page after `scrollIntoView` then back to top | 0 |
| Full page after the tile pass had shown it | 0 |
| Tile scrollY 1336, viewport y 477, height 120 | 944 |

Bottom line at document y=4933: 895 dark pixels in the full-page shot. Same 895 in the last tile. Ordinary off-screen text is in the tall picture. `content-visibility: auto` text is not, unless the tile is taken while it is inside the viewport.

### C23–C24 Colour filters

Rate 0 first, so the square does not move between shots.

Forced colours, listener added after load, no reset before the read:

```
{"seen":{all zeros},"fc":0,"mq":true,"anim":"rgb(255, 255, 255)"}
```

`fc` is the `change` handler on `(forced-colors: active)`. It had not run on this same-turn read. `matches` is true. The same silence happened for the init-script listener. Reduced motion's listener did run (C16). Loop 2 correction: that silence is the turn the emulation returns on, not a missing event. A read 50 ms later sees both listeners at 1, and reduced motion is delayed the same way. See L2-2. The sentence "the listener never fires" was wrong. The pixel table below was not.

Region mean absolute channel delta versus the unfiltered shot:

| Region | Forced colours | Achromatopsia | Deuteranopia |
|---|---|---|---|
| canvas | 0 (unique stays 215) | 0 | 0 |
| `#anim` | 139.4 (93% of px >24) | 74.6 (100% >24) | 55.2 (100% >24) |
| `#save` | 132.6 | 33.1 | 26.3 |
| header | 186.1 | 23.1 | 5.3 (0% >24) |
| ghost (white on white) | 48.0, unique 1→198 | 0, unique stays 1 | 0, unique stays 1 |

For a composite: forced colours is a mask that moves CSS paint and leaves canvas ink, and it is also a way to see white-on-white. Vision deficiency, on this screenshot path, is a weaker version of the same split. It does not reveal the ghost. Do not read the `change` counter in the same turn as `emulateMedia`. Loop 2 shows the event arrives within 50 ms.

### C25–C32 Copies

Patches, all measured: strip `<script>`, set the input value, checkbox and select in the copy page, inject the CDP shadow HTML as a light-DOM child of `#host`, replace the canvas with an `<img>` whose `src` is `toDataURL()`, append the adopted sheet `#save { background: rgb(10, 120, 60); color: rgb(255, 255, 255); }`, call `showPopover()`.

`page.content()` on F1 does not contain the typed value. On F3 the string `Ada Lovelace` is in the file because the fixture script assigns it. That is source text, the same trap as `CANVAS TOTAL 42` inside the F1 script (`hasCanvasWords` on the raw HTML is true for that reason).

Phase match, the step that removed the square from the diff:

```js
const ct = await live.evaluate(() => document.getAnimations()[0].currentTime);
// on the copy, after setContent, no animation:none sheet:
await copy.evaluate((ct) => {
  const a = document.getAnimations()[0];
  a.currentTime = ct;
  a.pause();
}, ct);
```

Live x and copy x were both 79.9997329711914. `playState` on the copy was `paused`.

Pixel diffs, 900×700, 630000 pixels:

| Pair | >0 | >24 | pixelmatch 0.1 | pixelmatch 0 | aHash |
|---|---|---|---|---|---|
| Phase-matched copy vs live | 0.0251% | 0.0224% | 0.0181% (114) | 0.0184% | 0 |
| `animation:none` copy vs live | 0.3162% | 0.3129% | 0.299% | 0.299% | 0 |
| Raw copy vs live | 4.862% | 3.423% | 2.413% | 3.683% | 2 |
| Rename only | 0.1857% | 0.1813% | 0.158% (994) | 0.163% | 0 |
| Live F1 vs live F3 | 98.23% | 91.64% | 12.05% | 96.52% | 2 |
| Live F3 vs patched F3 copy | 0.291% | 0.2905% | 0.281% | 0.281% | n/a |

SSIM (8×8 windows, luminance): phase-masked earlier pair 0.999994; rename 0.997681; raw 0.882; F1 vs F3 0.822.

The phase-match leftover box is 13×13 at (226, 125). The zoom is the blue checked checkbox. The two pictures both show a check. The differing pixels are inside that glyph, not sprinkled over the text. So anti-aliasing of body text is not the budget. The budget is one native control.

Suggested test, from these numbers only:

- Freeze or phase-match before you diff. A moving square is 0.28–0.31%, which is larger than a renamed button (0.16%).
- Call the pictures the same when pixelmatch 0.1 is under 0.05% (measured same-picture: 0.018%) or when channel>24 is under 0.05% (measured 0.022%).
- A label change clears that bar (0.16%). An unpatched copy clears it by a lot (2.4%).
- Do not use aHash or dHash for a label. Both distances were 0 on the rename. They did move for the modal (2 and 15) and the raw copy (2 and 5).
- Do not use whole-page SSIM for a label. 0.998 still looks like a match.
- For a modal backdrop, channel>24 (92%) or pixelmatch threshold 0 (96.5%) tell the truth. pixelmatch's default 0.1 reports 12%. That is still far above 0.05%, so it would not say "same picture", but it hides most of the dimming. The dimming is stronger than 24 per channel and mostly under YIQ 0.1.

F3 `setContent` failure, before the `open` attribute was stripped:

```
InvalidStateError: Failed to execute 'showModal' on 'HTMLDialogElement':
The dialog is already open as a non-modal dialog, and therefore cannot be opened as a modal dialog.
```

`page.content()` had written `open` on `<dialog>`. The parser opens that as non-modal, so there is no backdrop. Stripping `open` and calling `showModal()` produced a modal copy. That is the 0.29% row, and the box is the animation at y=82 (header 32 + banner 50).

Unfold. Naive keeps `.spacer` (4800 px) and the 8 drawn rows, sets `#nodisp` to `display:block`, opens `<details>`, sets the scroll box to `height:auto; overflow:visible`. Honest replaces the list with 200 in-flow rows. Both end at scrollHeight 9767 because 200×24 equals the spacer. The lie is the bytes and the text count: 99247 bytes and 8 lines versus 314685 bytes and 200 lines. White fraction of the tall PNG: 0.9913 versus 0.9832.

Live `body.innerText`: hidden panel false, details body false, canvas false, shadow false, ghost true. The hidden node's own `innerText` is `"Hidden panel text"` and `getClientRects().length` is 0. Spec behaviour for an element that is not rendered: its own `innerText` falls back to `textContent`. It is not evidence that the words are painted.

### C33 Ink and OCR

`DOMSnapshot.captureSnapshot({ computedStyles: [], includeDOMRects: true })`, five times, rate 0, scroll 0. Median 2.5 ms (2.2, 2.4, 2.5, 2.7, 3.1). Observer all zeros. Re-run under virtual time pause: median 2.1 ms (2.0–2.6). 150 strings. `CANVAS TOTAL 42` absent. A string containing `Closed shadow` present. Ghost words present. The name `data-truth` occurs once and was removed from the copy of the list used for the canvas check. Bounds were the only input to the rule.

Candidates: positive area, at least 200 px, under half the viewport, on screen, de-duplicated. "Has layout text" means the layout node's own text or any text-box rect that intersects it. 90 candidates, 4 without layout text.

Measured features of those four:

| Box | unique | mean std | edge | flagged at unique≥12 |
|---|---|---|---|---|
| INPUT 177×21 | 152 | 61.6 | 43.0 | yes |
| SELECT 57×19 | 108 | 75.6 | 70.9 | yes |
| CANVAS 260×40 | 215 | 61.7 | 26.4 | yes |
| DIV 30×30 (the square) | 3 | 41.5 | 5.28 | no |

The rule was applied in the same metrics run, before OCR. OCR (tesseract.js 5.1.1, `eng`, cache `/tmp/compositor/tesscache`) on the flagged clips and on the square:

```
clips/canvas.png  82.1 ms  "CANVAS TOTAL 42"  conf 96
clips/flag-0.png  20.2 ms  "Ada Lovelace"     conf 83   (the input)
clips/flag-1.png   1.8 ms  ""                 conf 0    (the select)
clips/flag-2.png  43.9 ms  "CANVAS TOTAL 42"  conf 96
clips/anim.png     1.4 ms  ""                 conf 0
warm canvas ×5: median 32.2, min 31.5, max 36.5
```

Calls the rule makes: 3. Calls if every candidate were sent to OCR: 90. Saved: 87 (96.7%). Calls if only the no-text set were sent: 4, of which the rule skips 1. That is 25%, not 50%. The no-text set is already tiny, and three of the four really are painted. The select is the miss: lots of colours, no text returned. From the same unique-colour column, a cutoff of 140 would keep the input and the canvas and drop the select. That cutoff was not the one that chose the OCR list.

Form values are not layout text in this snapshot, and they are ink. The input OCR is the useful case. Canvas text is the other. The flat CSS square is the one to skip.

### C34 Canvas alpha

`toDataURL` PNG is mode RGBA, alpha min 0, max 255, mean 19.9. Element screenshot is RGB. Comparing them as RGB without compositing: channel>24 on 95.6%, SSIM about 0. Composite the RGBA image on white: channel>24 is 0%, channel>0 is 5.86%. pixelmatch on the two PNGs: 0 pixels, at threshold 0.1 and at threshold 0. The copy used the data URL as an `<img>` and the phase-matched viewport diff above is the evidence that this survives contact with the page.

### C35 WebKit

```
Error: browserType.launch:
Host system is missing dependencies to run browsers.
Missing libraries:
    libgstreamer-1.0.so.0
    libgtk-4.so.1
    libpangocairo-1.0.so.0
    libgdk_pixbuf-2.0.so.0
    libcairo-gobject.so.2
    libgraphene-1.0.so.0
    libxslt.so.1
```

The list continues through the Playwright webkit dependency set. Not measured.

### Loop 2

Same Chrome 159.0.8154.6, Playwright 1.65.2, Node v22.23.3. Observer from `observer.mjs` via `context.addInitScript` before `goto`. `prepare` fills `#name`, checks `#agree`, selects Large. Reset with `window.__resetSeen()` before the measured call. Dark pixel: any channel < 240. Scripts: `/tmp/compositor/loop2a.mjs` (L2-1 without pause, and L2-2), `/tmp/compositor/loop2b.mjs` (L2-3, L2-4, L2-5), `/tmp/compositor/loop2-pause.mjs` and `loop2-pause-quick.mjs` (L2-1 under pause). `loop2a.mjs pause` hung and was not used. Nothing pushed.

#### L2-1 content-visibility

Question: does any full-page path paint the `content-visibility: auto` box, or only a viewport shot taken while it intersects?

Document box of `#cv`: `{x:0, y:1813, w:900, h:120}`. Text `Content-visibility text, far down`. `contentVisibility` computed `auto`. `scrollHeight` 4963. Bottom `[data-truth="bottom"]` at y=4933, h=16.

Rate 0 first, no virtual time. Full page is `page.screenshot({ fullPage: true, caret: 'initial', scale: 'device' })` and `Page.captureScreenshot` with `captureBeyondViewport: true` and the document clip `{x:0,y:0,width:900,height:4963}`. Five shots each. Exact benches from `/tmp/compositor/out/loop2/loop2a-nopause.json` (version `159.0.8154.6`):

| Variant | Picture | Median ms (min–max) | Dark in the cv box | Bottom dark |
|---|---|---|---|---|
| (a) never scrolled | pw full | 107.5 (102.7–117.7) | 0, min channel 255, 5/5 | 895 |
| (a) | CDP full | 99.8 (97.9–111.5) | 0, 5/5 | 895 |
| (b) `scrollIntoView({block:'center'})` then viewport | viewport | 20.3 (17.1–34.7) | 944, mean 253.71, 5/5 | n/a (700 px tall) |
| (b) then scroll back to 0 | pw full | 113.9 (108.7–135.5) | 0, 5/5 | 895 |
| (b) | CDP full | 95.8 (93.3–99.4) | 0, 5/5 | 895 |
| (c) while intersecting, scrollY 1523 before the shot and 1765 after `fullPage` | viewport | 21.1 (17.9–23.9) | 944, 5/5 | n/a |
| (c) | CDP full | 103.7 (94.9–115.8) | 944, 5/5 | 895 |
| (c) | pw full | 109 (107.1–117.1) | 944, 5/5 | 895 |

`scrollIntoView` left `scrollY` 1523, `intersects` true, viewport box `{x:0,y:290,w:900,h:120}`. The `seen` read immediately after that scroll was all zeros. The following viewport shot recorded `scroll` 1 on the first sample and 0 after that. Full-page seens were `resize` 1, `vvResize` 1, `ro` 0 except two shots: (a) pw sample index 1 was `resize` 2, `vvResize` 2, `ro` 2; (c) CDP sample index 3 was the same 2/2/2. (c) pw full was `resize` 1, `vvResize` 1, `scroll` 0 on all five. PNG 900×4963. Ticks in this no-pause session went 12 → 156.

Extra, not one of the three variants. A CDP clip of only the cv box, `captureBeyondViewport: true`, at scroll 0: dark 0 on all five, PNG 900×120, times 33.9, 27.6, 28.3, 28.3, 28.3 (median 28.3). Each of those clips fired `resize` 1 and `vvResize` 1. The first also fired `scroll` 1. The same clip while the box was on screen: 22.4 ms, dark 944, `resize` 1, `vvResize` 1, `scroll` 1. `locator('#cv').screenshot()` from scroll 0 scrolled it into view (`scrollYAfter` 1523), 81.3 ms, dark 944, `scroll` 2, no resize.

Variant (d), virtual time already paused. Rate 0, then `Emulation.setVirtualTimePolicy {policy:'pause'}`. Ticks stayed 12 at the pause. These numbers are the log lines, not a JSON file, because a later `page.evaluate` after the full-page batch never returned (section 5). Per-shot observer counts for these pause batches were not read.

`loop2-pause.mjs`, variant (a). Exact log lines for the shots (`/tmp/compositor/out/loop2/pause-a.log`):

```
2026-12-05T23:10:47.601Z a-pw 0 114.3 dark 0
2026-12-05T23:10:47.846Z a-pw 1 108.7 dark 0
2026-12-05T23:10:48.080Z a-pw 2 113.2 dark 0
2026-12-05T23:10:48.300Z a-pw 3 118.4 dark 0
2026-12-05T23:10:48.513Z a-pw 4 113.2 dark 0
2026-12-05T23:10:48.726Z a-cdp 0 95.7 dark 0
2026-12-05T23:10:48.956Z a-cdp 1 108.4 dark 0
2026-12-05T23:10:49.163Z a-cdp 2 108.4 dark 0
2026-12-05T23:10:49.359Z a-cdp 3 102.3 dark 0
2026-12-05T23:10:49.604Z a-cdp 4 121.8 dark 0
```

Median pw 113.2 (108.7–118.4), CDP 108.4 (95.7–121.8). Dark 0 on all ten.

`loop2-pause-quick.mjs`, the (b) shape under pause. Exact log (`pq.log`). After `scrollIntoView`, `seen` was all zeros even though `scrollY` was 1523 and `intersects` was true:

```
2026-12-05T23:14:16.861Z moved {"scrollY":1523,"view":{"x":0,"y":290,"w":900,"h":120},"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"intersects":true}
2026-12-05T23:14:16.925Z view 0 35.2 {"n":944,"png":[900,700]}
2026-12-05T23:14:16.961Z view 1 18.8 {"n":944,"png":[900,700]}
2026-12-05T23:14:16.992Z view 2 15.4 {"n":944,"png":[900,700]}
2026-12-05T23:14:17.024Z view 3 17.8 {"n":944,"png":[900,700]}
2026-12-05T23:14:17.059Z view 4 19.0 {"n":944,"png":[900,700]}
2026-12-05T23:14:17.062Z back {"scrollY":0,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}
2026-12-05T23:14:17.358Z fullTop 0 113.6 {"n":0,"png":[900,4963]} bot 895
2026-12-05T23:14:17.662Z fullTop 1 119.6 {"n":0,"png":[900,4963]} bot 895
2026-12-05T23:14:17.948Z fullTop 2 116.4 {"n":0,"png":[900,4963]} bot 895
2026-12-05T23:14:18.261Z fullTop 3 130.1 {"n":0,"png":[900,4963]} bot 895
2026-12-05T23:14:18.553Z fullTop 4 115.5 {"n":0,"png":[900,4963]} bot 895
```

Viewport median 18.8 (15.4–35.2). Full-page median 116.4 (113.6–130.1).

Variant (c) under pause, scroll first, then five full pages, then one CDP, and no evaluate after the shots. Exact log (`pc.log`):

```
INFO {"ticks":12,"scrollY":1523,"cv":{"x":0,"y":1813,"w":900,"h":120},"intersects":true,"seen":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}
PW 0 119.5 {"n":944,"png":[900,4963]}
PW 1 110.1 {"n":944,"png":[900,4963]}
PW 2 112.4 {"n":944,"png":[900,4963]}
PW 3 126.7 {"n":944,"png":[900,4963]}
PW 4 112.7 {"n":944,"png":[900,4963]}
CDP 102.4 {"n":944,"png":[900,4963]}
TIMES [119.5,110.1,112.4,126.7,112.7]
CLOSED
```

pw median 112.7 (110.1–126.7).

Planning stuck condition (full page stays 0 in every variant) failed. The failed condition was "any full-page path shows the text." That happened, and only while the box intersects. C22's from-the-top procedure is still 0, including after the box was shown and scrolled away. Virtual-time pause does not change the split.

#### L2-2 forced colours and vision

Question: is the `change` event silent while styles and pixels update, and does `Page.captureScreenshot` leave the canvas unchanged?

`loop2a.mjs` exp2, rate 0, listeners in the init script (`__fcInit`, `__rmInit`) and after load (`__fcAfter`). Same-turn read after `page.emulateMedia({ forcedColors: 'active' })`, from `loop2a-exp2.json`:

```
before: fc false, fcInit 0, fcAfter 0, anim rgb(204, 51, 51), header rgb(34, 68, 102), save rgb(10, 120, 60), ghost color rgb(255, 255, 255)
after:  fc true,  fcInit 0, fcAfter 0, mediaChange 0, anim/header/save background rgb(255, 255, 255), ghost color rgb(0, 0, 0)
emulateMs 2.1
```

The five shots after that: first `seen.mediaChange` is 1, the next four are 0 (reset before each). So the event landed during the first shot, not in the read that followed `emulateMedia`. Direct CDP `Emulation.setEmulatedMedia` with `forced-colors: active` was the same immediate silence: `fcInit` 0, `fcAfter` 0, styles already white.

Region mean abs, Playwright shot versus CDP shot, identical to 3 decimals. Forced colours:

| Region | meanAbs | pct channel>24 | unique before → after |
|---|---|---|---|
| canvas `#cv2` | 0 | 0 | 215 → 215 |
| header | 186.074 | 99.972 | 162 → 180 |
| `#anim` | 140.978 (playwright path) / 148.086 (CDP `setEmulatedMedia` path, the square had moved slightly) | 93.548 / 100 | 3 → 1 |
| `#save` | 129.761 | 72.34 | 102 → 106 |
| ghost | 47.59 | 30.586 | 1 → 198 |

Shot bench under forced colours: pw 29.6 (25.5–32.6), CDP 31.4 (30.8–31.6), 38927 bytes both. Direct CDP media path: pw 31.7 (28.5–31.9), CDP 31.4 (28.2–31.9), same 38927 bytes, canvas still 0, ghost still 198.

Vision, both APIs identical. `getComputedStyle` of `#anim` stays `rgb(204, 51, 51)`. Listeners stay 0. Ghost unique stays 1.

| Mode | canvas | anim | save | header | ghost | pw median | CDP median |
|---|---|---|---|---|---|---|---|
| achromatopsia | 0 | 68.237 (100% >24) | 32.358 | 23.098 (98.715% >24) | 0 | 31.3 (31.2–51.2) | 32.1 (27–42.3) |
| deuteranopia | 0 | 46.742 (96.774% >24) | 25.713 | 5.287 (0% >24) | 0 | 32.3 (30.9–40.8) | 31.1 (27.9–31.9) |

The exp2 toggle loop is not a clean delay measurement. The next `emulateMedia` was issued after the five shots, and the counters were already 2 (`fcInit` 2, `fcAfter` 2) on that following read. That shows the event is delivered. It does not time it.

The 50 ms timing was a separate run, same listeners, rate 0, no virtual time. Exact stdout:

```
{
  "version": "159.0.8154.6",
  "shotMs": 80.6,
  "before": {
    "fc": false,
    "fcInit": 0,
    "fcAfter": 0,
    "rm": false,
    "rmInit": 0,
    "media": 0,
    "anim": "rgb(204, 51, 51)"
  },
  "immediate": {
    "fc": true,
    "fcInit": 0,
    "fcAfter": 0,
    "rm": false,
    "rmInit": 0,
    "media": 0,
    "anim": "rgb(255, 255, 255)"
  },
  "after50": {
    "fc": true,
    "fcInit": 1,
    "fcAfter": 1,
    "rm": false,
    "rmInit": 0,
    "media": 1,
    "anim": "rgb(255, 255, 255)"
  },
  "afterShot": {
    "fc": true,
    "fcInit": 1,
    "fcAfter": 1,
    "rm": false,
    "rmInit": 0,
    "media": 0,
    "anim": "rgb(255, 255, 255)"
  },
  "offImmediate": {
    "fc": false,
    "fcInit": 1,
    "fcAfter": 1,
    "rm": false,
    "rmInit": 0,
    "media": 0,
    "anim": "rgb(204, 51, 51)"
  },
  "off50": {
    "fc": false,
    "fcInit": 2,
    "fcAfter": 2,
    "rm": false,
    "rmInit": 0,
    "media": 1,
    "anim": "rgb(204, 51, 51)"
  },
  "rmImmediate": {
    "fc": false,
    "fcInit": 2,
    "fcAfter": 2,
    "rm": true,
    "rmInit": 0,
    "media": 0,
    "anim": "rgb(204, 51, 51)"
  },
  "rm50": {
    "fc": false,
    "fcInit": 2,
    "fcAfter": 2,
    "rm": true,
    "rmInit": 1,
    "media": 1,
    "anim": "rgb(204, 51, 51)"
  }
}
```

`afterShot.media` is 0 because `__resetSeen` ran before that one screenshot. The event had already been counted at `after50`. `offImmediate` shows the style reverts in the same turn, while the counters stay at 1 until the 50 ms read. Reduced motion matches: `matches` is true immediately, `rmInit` is 0 until 50 ms, then 1, and `mediaChange` is 1. `shotMs` 80.6 is one shot, not a bench.

Code that produced that object:

```js
await page.evaluate(() => window.__resetSeen());
const before = await read();
await page.emulateMedia({ forcedColors: 'active' });
const immediate = await read();
await new Promise((r) => setTimeout(r, 50));
const after50 = await read();
await page.evaluate(() => window.__resetSeen());
const t0 = performance.now();
await page.screenshot({ caret: 'initial', scale: 'device' });
const shotMs = +(performance.now() - t0).toFixed(1);
const afterShot = await read();
await page.evaluate(() => window.__resetSeen());
await page.emulateMedia({ forcedColors: 'none' });
const offImmediate = await read();
await new Promise((r) => setTimeout(r, 50));
const off50 = await read();
await page.evaluate(() => window.__resetSeen());
await page.emulateMedia({ reducedMotion: 'reduce' });
const rmImmediate = await read();
await new Promise((r) => setTimeout(r, 50));
const rm50 = await read();
```

`read()` returns `matchMedia('(forced-colors: active)').matches`, `__fcInit`, `__fcAfter`, the reduced-motion pair, `__seen.mediaChange`, and `getComputedStyle(#anim).backgroundColor`.

Planning stuck condition "listeners stay 0" is the same-turn read only. It is not what a later task sees. "Canvas delta 0, CSS regions move, ghost gains colours" holds, on both screenshot APIs. Vision deficiency does not gain ghost colours. C23's pixel row stands. C23's "did not fire" does not.

#### L2-3 second scroll offset

Question: with a second scroll offset of about the popover height, can a tile stitch fill the holes the coarse step missed?

Rate 0. No virtual time (a virtual-time probe inside this function hung before the JSON write; it was removed and the function rerun). Header 32. Popover `{x:520, y:200, w:197.84375, h:34}`. Integer popover box x 520–718, y 200–234. Offset 34. Step `700-32` = 668. maxScroll `4963-700` = 4263.

Pass 1 scrolls: 0, 668, 1336, 2004, 2672, 3340, 4008, 4263. Pass 2: those plus 34, last clamped to 4263 (34, 702, 1370, 2038, 2706, 3374, 4042, 4263).

Paint writes only pixels whose alpha is still 0. Skip sticky rows (`viewportY < 32` and `documentY >= 32`) except the real header at scroll 0. Skip the popover's viewport rect. Pass 1, then pass 2, without overwriting. A footprint is filled when fewer than half its pixels still match the popover stamp (white-on-white same, ink differ).

From `loop2b.json` exp3:

| Pass | Footprints filled | Unpainted px | channel>24 vs full page, raw | channel>24 outside `#cv` |
|---|---|---|---|---|
| one | 1 of 8 (the last, scroll 4263, already overlapped) | 7 × 6732 = 47124 | 1.0748% (48010 / 4466700) | 1.0811% (47124 / 4358700) |
| two | 8 of 8 | 0 | 0.072% (3215 / 4466700) | 0.0534% (2329 / 4358700) |

Each filled footprint versus the popover stamp: same 3212, differ 3520, total 6732. The raw two-pass remainder above the masked remainder is the content-visibility text: the tiles were taken while that box was inside a viewport, and the full-page shot was taken at scroll 0, so the tiles have 944 dark pixels the full-page shot does not. Both composites have one blue band, rows 0–31.

Both passes together, five times: median 529.6 ms (526.2, 527.8, 529.6, 530.5, 530.8). Scroll events: 15, 16, 16, 16, 16. The full-page shot in this session was 120.6 ms, 900×4963, 59599 bytes, `resize` 2, `vvResize` 2, `ro` 2. That is one shot, not the C7 bench.

Planning stuck condition holds. The last footprint is not a hole at this step: the clamped previous tile already covers it. C21's "this step size cannot uncover it" remains true of the one pass. It is not true of the two pass.

#### L2-4 checkbox residual

Question: does the residual disappear if the copy is checked by a real click, or by setting the property after the page is live, rather than by the `checked` attribute?

Loop 1's phase-matched copy set `.checked = true` after `setContent`. It did not write the attribute. The planning contrast was half-wrong before this run.

Live shot after rate 0: 34.6 ms, observer all zeros, `#agree` `{x:226.125, y:125, w:13, h:13}`, `#anim` x 77.77493286132812, `currentTime` 583.312. Copies strip scripts, inject the closed-shadow outerHTML, replace the canvas with an `<img>` of `toDataURL()`, inject the adopted sheet, set the input and select values, `showPopover()`, then set `currentTime` and `pause()`.

The attribute copy uses that first `currentTime` and matches x 77.7749. The property and click copies were built from a second read, `currentTime` 599.978, x 79.9970703125. They match that later reading. They do not match the earlier screenshot. That is the 180 px cluster at y 32–61, x 77–109, and it is not the checkbox.

`diffBox` integer window of the 13×13 CSS rect is x 226–239 by y 125–137 (n=182), because the rect starts at 226.125 and the crop uses floor/ceil. Channel>24 inside it:

| Mode | How it was checked | Focus left on | n24 in the 182 px crop | n24 in the +4 px pad | Whole image n24 | pixelmatch 0.1 |
|---|---|---|---|---|---|---|
| attr | `checked` written into the HTML | `#size` | 141 | 141 | 437 (0.0694%) | 374 (0.0594%) |
| prop | `.checked = true` after `setContent` | `#size` | 141 | 141 | 617 (0.0979%) | 464 (0.0737%) |
| propChange | `.checked = true` plus a `change` event | `#size` | 141 | 141 | 617 (0.0979%) | 464 (0.0737%) |
| click | `page.check('#agree')`, then focus `#size` | `#size` | 0 | 0 | 476 (0.0756%) | 350 (0.0556%) |
| clickFocus | `page.check('#agree')`, focus left on `#agree` | `#agree` | 0 | 0 | 180 (0.0286%) | 90 (0.0143%) |

Row clusters, channel>24, live PNG versus copy PNG:

```
attr:       y 124–142, x 226–339, n=437
prop:       y 32–61, x 77–109, n=180;  plus y 124–142, x 226–339, n=437
propChange: same as prop
click:      y 32–61, x 77–109, n=180;  plus y 124–142, x 283–339, n=296
clickFocus: y 32–61, x 77–109, n=180
```

141 + 296 = 437. The 296 px cluster is the select focus, and it is present whenever the copy focuses `#size`. The live page had also focused `#size` via `selectOption`. The pixels still differ. That cluster is not the checkbox question. clickFocus has none of it, and none of the glyph. Its 180 px is the animation phase only, and 0.0143% is under the 0.05% same-picture bar. The attribute and property copies are not under that bar.

Copy shot medians: attr 32.3 (29.2–33.9), prop 32.8 (30.8–34), propChange 32.9 (17.6–34.7), click 30.6 (17.8–33.5), clickFocus 32.9 (23.3–34). Page errors: none. `hasCheckedAttr` is true only for attr.

Planning stuck condition (residual drops to 0) holds for `page.check`. It fails for the attribute and for `.checked = true`. C26's 141 px residual is reproduced by the property path. It is not a reason to distrust a copy that was checked with `page.check`.

#### L2-5 scale and OCR

Question: does deviceScaleFactor 2 or 3 raise tesseract.js confidence, or change the string, on the canvas clip?

Rate 0. Five viewport shots. Crop `#cv2` by the CSS box times `devicePixelRatio`. One worker, `createWorker('eng', 1, { cachePath: '/tmp/compositor/tesscache' })`, LSTM traineddata already on disk (5199098 bytes). From `loop2b.json` exp5, version `159.0.8154.6`. Every `text` is `CANVAS TOTAL 42`. Every `conf` is 96. Observer all zeros.

| Scale | Crop | Shot median (min–max) | First OCR | Warm median (min–max) |
|---|---|---|---|---|
| 1 | 260×40 | 32.9 (31.3–34) | 85.4 ms, conf 96 | 34.0 (32.3–42.6) |
| 2 | 520×80 | 82.8 (80.5–87.9) | 44.6 ms, conf 96 | 40.1 (39.9–40.1) |
| 3 | 780×120 | 143.9 (135.9–148.6) | 48.5 ms, conf 96 | 49.3 (48.6–52.3) |

The scale-1 first call is slower because it is the worker's first recognize. Scale 2 and 3 are not. Confidence does not move. The string does not break. Planning stuck condition holds. Scale does not buy confidence on this line.

## 5. What failed

Build's list, from the merged file:

- Unmodified fixture server. `TypeError: variant is not a function` at the second template literal. Fixed by inserting `+`. HTML after that matches the intended page (C1).
- `apt-get` install of GTK and Tesseract. `dpkg` error configuring systemd, exit status 1. Archive directory `/var/cache/apt/archives/partial` is mode `700` and owned by `nobody`, so downloads die with `Permission denied`. Firefox was started from debs extracted with `dpkg-deb -x` into `/tmp/ffroot` plus `LD_LIBRARY_PATH`. WebKit was not.
- `CSS.enable` before `DOM.enable`. `Protocol error (CSS.enable): DOM agent needs to be enabled first.`
- F3 copy, first attempt. `showModal` InvalidStateError because `page.content()` had left the dialog `open`, which parses as non-modal. Fixed by removing that attribute, then `showModal()`.
- `metrics.py` first stitch loop referenced `VIEW_H` before assignment. That block was deleted before the metrics run. The numbers in C20 are from the second stitch.
- An early `live-f3.png` was an F1 page, because `fresh()` defaulted the variant to `f1`. The F3 rows in the table are from the later run that checked the banner, the row order and `matches(':modal')`.
- Screencast did not produce a frame every vsync. One frame in 400 ms, with time paused and with time running.
- De-fixed popover refill missed 7 of 8 holes. Loop 2 one-pass reproduces that. The two-pass offset fills all 8. Not a failure of the two-pass method.
- Select OCR returned an empty string. The colour rule had flagged it.
- Forced-colours `change` listeners read 0 in the same turn as `emulateMedia`. Loop 1 called that "did not fire." Loop 2: the event is delivered within 50 ms. The same-turn 0 is real. The "never fires" reading is not.
- Order "virtual time, then playback rate" was expected to break the screenshot. It did not, on this Chrome. Reported as C15, not hidden.
- Loop 2. `browser.close()` after a long no-pause session hung (node in `epoll`, CPU flat). Killed with SIGKILL. The in-memory no-pause object was lost once; the PNGs were on disk, and the run was repeated. The saved `loop2a-nopause.json` is that repeat.
- Loop 2. After several full-page shots under virtual-time pause, a later `page.evaluate` never returns. An 8 s `Promise.race` around it did not fire. `loop2a.mjs pause` hung after `setVirtualTimePolicy` returned, on the next evaluate. A short script that pauses, screenshots, and scrolls once finishes in about 200 ms. Workaround that produced the pause numbers: do the scroll and the box read before the full-page batch, and do not evaluate after the batch. Pause observer counts for those batches were therefore not taken. GNU `timeout` and `kill -9` of the node pid and `chrome-headless-shell` were required. `browser.close()` is raced at 4 s and then `browser.process().kill('SIGKILL')`.
- Loop 2. An extra virtual-time probe at the end of the stitch function hung before `loop2b.json` was written. The probe was deleted. The rerun wrote the hole counts. The first stitch PNGs from the hung process were not the ones measured.
- Loop 2. Property and attribute checks do not clear the checkbox glyph (141 stays). That is the result, not a crash. Focusing `#size` on the copy leaves a 296 px cluster the live `selectOption` does not match. It is not the glyph. It is in the writeup so the whole-image count is not mistaken for one.

What failed in my re-runs:

- R1: the second screenshot after `setPlaybackRate 0` and `setVirtualTimePolicy pause` timed out three times out of three in `cheap.mjs`, and every time in my two small tests. Error text: `page.screenshot: Timeout 30000ms exceeded.` with `waiting for fonts to load...` and `fonts loaded` in the call log.
- My first count of dark pixels for R2 included the sticky header, which the full-page shot paints over the box when the scroll position is at the box. I changed the scroll position to Build's 1523 and used a count of pixels that differ from the background.

## 6. Worth keeping

Build's table, unchanged:

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| Viewport screenshot, `caret: 'initial'`, `scale: 'device'` | out | 31 / 80 / 131 ms at scale 1 / 2 / 3 | Default caret writes 4 mutations | Playwright, Apache-2.0. Shipable |
| Full-page screenshot for the tall picture | out | ~100–110 ms on F1 | Fires resize and visualViewport resize, usually 1, sometimes 2. Omits `content-visibility: auto` text unless the box intersects the viewport at capture. One sticky band, which is what you want | same |
| Viewport tiles only where full-page is blank (content-visibility), or a full page taken while that box is on screen | out | one tile ~20 ms; 8+8 tiles median 530 ms | The page sees `scroll`. Fixed layers repeat unless you skip them and take a second pass at +popover height. That two-pass is 0.0534% channel>24 vs full page outside `#cv` | same |
| `Animation.setPlaybackRate 0` then virtual time `pause` | out | one extra CDP round trip; shots then ~33 ms | `playState` stays `running`. `currentTime` stops. Timers stop. Do this before two shots you intend to diff | Chrome CDP. No extra library |
| Phase match on a copy: set `currentTime`, then `pause()` | copy | one evaluate | A freeze style sheet alone parks the square at x=0 | none |
| pixelmatch threshold 0.1, same-picture bar 0.05% | offline | sub-ms on 900×700 here (the call was not benched alone) | Default 0.1 under-reports a modal backdrop (12% vs 92% channel>24). Use channel>24 or threshold 0 when a dimmer might be the change. Do not use aHash for labels | pixelmatch ISC. Shipable. pngjs MIT. Shipable |
| Channel delta > 24 as the strict pixel test | offline | numpy | A phase-matched copy checked with `page.check` and left focused on the checkbox is 0 in the 13×13 glyph. The 0.022% leftover in C26 was `.checked = true`, not a real check. AA of body text was not the leftover | numpy BSD. Research-side is fine. Pillow HPND, the historical Pillow licence is not in the ship list. Use it to measure, not as a runtime dependency, unless you re-check the licence |
| DOMSnapshot for boxes, not for canvas words | out | 2.1–2.5 ms on F1, observer 0 | String table holds hidden text, script text, and `data-truth`. Strip that name before any matcher. No canvas ink | CDP |
| Forced colours as a CSS-versus-canvas mask, and as a white-on-white reveal | out | one emulate plus one shot (~30 ms) | The `change` event arrives within 50 ms. A same-turn read sees 0. Read `getComputedStyle` immediately, or wait a task before trusting the counter. Canvas mean abs was 0 on both `page.screenshot` and `Page.captureScreenshot`. Vision deficiency does not reveal the ghost | CDP / Playwright |
| tesseract.js on clips the colour rule flags, not on the whole viewport | out (the PNG is already taken) | warm 32 ms median for the 260×40 canvas; first call 82 ms. Scale 2 and 3 stay at confidence 96 on this canvas line (L2-5) | Select chrome can pass a colour test and return no text. Flat CSS shapes (3 colours) can be skipped. A bigger device scale does not raise this confidence | Apache-2.0. Shipable |
| `CSS.getPlatformFontsForNode` after `DOM.enable` | out | 0.6 ms median | Empty list means "no CSS glyphs", not "no ink". Canvas is the empty case | CDP |

PlayBlocks runtime licences that showed up here and are allowed: Apache-2.0 (Playwright, tesseract.js), ISC (pixelmatch), MIT (pngjs). Numpy is BSD (allowed). Pillow was only used in this research process. System Tesseract was not installed; its usual licence is Apache-2.0 as well, but that binary never ran. GTK debs were used only to start Firefox for the research process. PySide/PyQt were not used.

Which of these my re-runs touched:

- Viewport screenshot with `caret: 'initial'` and `scale: 'device'`: HELD (R4, R1b).
- Full-page screenshot for the tall picture: resize events HELD (R1b). The `content-visibility` blank HELD (R2).
- `Animation.setPlaybackRate 0` then virtual time `pause`, "do this before two shots you intend to diff": **DIDN'T HOLD on Chrome 156** (R1). Rate 0 alone works for two shots (R5). Build's own failed list (section 5) already records `page.evaluate` hanging after several full-page shots under virtual-time pause, so the risk was known. The worth-keeping row does not say so.
- Forced colours as a CSS-versus-canvas mask: HELD (R3).
- DOMSnapshot for boxes, not for canvas words: HELD (R1b: shadow words present, canvas words absent, 2.1 ms).
- Copies, phase match, pixelmatch bar, channel delta, tesseract.js on flagged clips, platform fonts: not re-run.
- Tier note: screenshots, snapshot, fonts and screencast are tier out. `page.screenshot` with `caret: 'hide'` and the scrolled tiles are visible to the page. The copy rows are tier copy.
- Licences: Playwright, tesseract.js (Apache-2.0), pixelmatch 6.0.0 (ISC), pngjs 7.0.0 (MIT): all shippable, and I checked them on npm. Pillow (HPND) is not on the ship list and was research only. numpy is BSD. GTK debs and system tesseract were research only. No GPL or AGPL code was shipped or run, apart from the box's own system tools (not part of PlayBlocks).

## 7. Cheapest to re-run: my re-runs

Environment: Chrome 156.0.8078.47 (full Chrome, new headless), Playwright 1.65.2, Node v24.22.1, fixtures server `node /workspace/playblocks-notes/round3/lab/server.mjs 8801`. Scripts and raw outputs are on the box in `/workspace/playblocks-notes/round3/rerun/s4/`. Run on 2026-12-05 between about 17:25 and 17:45 MST.

R1 is Build's own script, verbatim except the launch line (`executablePath: '/usr/bin/google-chrome'`). R2 to R5 are mine, from Build's descriptions.

| # | Re-ran | Build's claim | My result | Verdict |
|---|---|---|---|---|
| R1 | C14, C15 | Rate 0 then virtual time paused: two shots 300 ms apart are byte-identical. The reverse order does not hang | The first shot returns, the second never does. Playwright and raw CDP, both orders. 3 of 3 runs of `cheap.mjs` timed out | DIDN'T HOLD on Chrome 156 |
| R1b | C6, C7, C33 (snapshot) | Full-page: resize 1, vvResize 1, 5 of 5. `caret: 'hide'`: 4 mutations each. Snapshot has the shadow words and not the canvas words | Full-page: resize 1, vvResize 1, 5 of 5, median 119.9 ms, PNG 900×4963, 59,603 bytes. Hide: mutation 4 each, median 29.2 ms. Snapshot: shadow words true, canvas words false, median 2.1 ms, 152 strings | HELD |
| R2 | L2-1, C22 | A full-page shot paints the `content-visibility` box only while the box intersects the viewport | From the top: 0 ink pixels in the box. Scrolled to 1523: 1,072 ink pixels. Back at the top: 0. Bottom text: 995 ink pixels each time. `resize` 1 each time | HELD for the direction. The counts differ from Build's 944 and 895 because my pixel test differs |
| R3 | L2-2, C23 | Forced colours: the listener reads 0 on a same-turn read and 1 after 50 ms. Canvas mean abs delta 0. Ghost 1 to 198 colours | Same turn 0, after 50 ms 1, `matches` true both times. Canvas mean abs 0. Ghost 1 to 195 colours | HELD |
| R4 | C3, C4 | Viewport shot at scale 1, 2, 3: 31.4, 80.1, 130.9 ms. Observer zero. CSS boxes identical | 32.5, 80.7, 138.0 ms. PNG 900×700, 1800×1400, 2700×2100. Bytes 36,867, 101,669, 165,934. Observer zero. Same rects | HELD |
| R5 | C10, C11, C13 | Running: two shots differ. Rate 0: byte-identical at scale 1 and 2, timers still run. Virtual time alone: timers stop, CSS does not | Running: differ, ticks 12 to 19. Rate 0: byte-identical at scale 1 and 2, ticks still move. Virtual alone: ticks 11 to 11, shots differ | HELD |

### R1. Build's `cheap.mjs`, verbatim

Code (`r1-cheap.mjs`, the one change is the launch line):

```js
import { chromium } from 'playwright';

const OBSERVER = () => {
  const zero = () => ({ resize: 0, vvResize: 0, ro: 0, mutation: 0, focus: 0, blur: 0, scroll: 0, beforeprint: 0, afterprint: 0, mediaChange: 0 });
  window.__seen = zero();
  addEventListener('resize', () => window.__seen.resize++);
  window.visualViewport?.addEventListener('resize', () => window.__seen.vvResize++);
  addEventListener('focus', () => window.__seen.focus++, true);
  addEventListener('blur', () => window.__seen.blur++, true);
  addEventListener('scroll', () => window.__seen.scroll++, true);
  addEventListener('beforeprint', () => window.__seen.beforeprint++);
  addEventListener('afterprint', () => window.__seen.afterprint++);
  for (const q of ['print', '(forced-colors: active)', '(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)'])
    matchMedia(q).addEventListener('change', () => window.__seen.mediaChange++);
  document.addEventListener('DOMContentLoaded', () => {
    new ResizeObserver(() => window.__seen.ro++).observe(document.documentElement);
    new MutationObserver((m) => (window.__seen.mutation += m.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  window.__resetSeen = () => Object.assign(window.__seen, zero());
};
function med(xs) {
  const t = [...xs].sort((a, b) => a - b);
  return { median: +t[Math.floor(t.length / 2)].toFixed(1), min: +t[0].toFixed(1), max: +t[t.length - 1].toFixed(1), samples: t.map((x) => +x.toFixed(1)) };
}
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
await context.addInitScript(OBSERVER);
const page = await context.newPage();
const client = await context.newCDPSession(page);
await client.send('Animation.enable');
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready);
await page.fill('#name', 'Ada Lovelace');
await page.check('#agree');
await page.selectOption('#size', 'Large');
const fullTimes = [], fullSeens = [];
let fullBuf;
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__resetSeen());
  const t0 = performance.now();
  fullBuf = await page.screenshot({ fullPage: true, caret: 'initial', scale: 'device' });
  fullTimes.push(performance.now() - t0);
  fullSeens.push(await page.evaluate(() => window.__seen));
}
const hideTimes = [], hideSeens = [];
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__resetSeen());
  const t0 = performance.now();
  await page.screenshot({ caret: 'hide', scale: 'device' });
  hideTimes.push(performance.now() - t0);
  hideSeens.push(await page.evaluate(() => window.__seen));
}
await page.evaluate(() => window.__resetSeen());
await client.send('Animation.setPlaybackRate', { playbackRate: 0 });
await client.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
const a = await page.screenshot({ caret: 'initial' });
await new Promise((r) => setTimeout(r, 300));
const b = await page.screenshot({ caret: 'initial' });
let ticks = null;
try { ticks = await page.evaluate(() => window.__ticks); } catch (e) { ticks = String(e).split('\n')[0]; }
const snapTimes = [];
let snap;
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  snap = await client.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includeDOMRects: true });
  snapTimes.push(performance.now() - t0);
}
const strings = snap.strings;
console.log(JSON.stringify({
  version: browser.version(),
  full: { bench: med(fullTimes), png: { bytes: fullBuf.length, w: fullBuf.readUInt32BE(16), h: fullBuf.readUInt32BE(20) }, seens: fullSeens },
  caretHide: { bench: med(hideTimes), seens: hideSeens },
  freeze: { byteEqual: a.equals(b), bytes: a.length, ticks },
  snapshot: { bench: med(snapTimes), nStrings: strings.length, hasCanvasWords: strings.includes('CANVAS TOTAL 42'), hasShadow: strings.some((s) => String(s).includes('Closed shadow')), truthName: strings.filter((s) => s === 'data-truth').length },
}, null, 2));
await browser.close();
```

Output, three runs. Each one ended the same way (`r1-cheap-run1.txt`):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^

page.screenshot: Timeout 30000ms exceeded.
Call log:
  - taking page screenshot
  - waiting for fonts to load...
  - fonts loaded

    at /workspace/playblocks-notes/round3/rerun/s4/r1-cheap.mjs:58:22 {
  log: [
    '  - taking page screenshot',
    '  - waiting for fonts to load...',
    '  - fonts loaded'
  ],
  name: 'TimeoutError'
}

Node.js v24.22.1
```

Which line hangs, in smaller tests. Each test pauses virtual time and then takes up to three shots 300 ms apart. `pw` is `page.screenshot` and `cdp` is `Page.captureScreenshot`, with an 8 s limit. The tests are `r1-debug2.mjs` (rate 0 first, then pause) and `r1-debug3.mjs` (pause first, then rate 0).

```js
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
const mode = process.argv[2]; // 'pw' or 'cdp'; 'rate0' or 'norate'
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
await context.addInitScript(OBSERVER);
const page = await context.newPage();
const client = await context.newCDPSession(page);
await client.send('Animation.enable');
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready);
if (process.argv[3] === 'rate0') await client.send('Animation.setPlaybackRate', { playbackRate: 0 });
await client.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
const shot = async () => mode === 'pw' ? (await page.screenshot({ caret: 'initial', timeout: 8000 })).length
  : Buffer.from((await Promise.race([client.send('Page.captureScreenshot', { format: 'png' }), new Promise((_, rej) => setTimeout(() => rej(new Error('cdp timeout 8000ms')), 8000))])).data, 'base64').length;
for (const n of [1, 2, 3]) { try { console.log(mode, process.argv[3], 'shot', n, 'ok', await shot()); } catch (e) { console.log(mode, process.argv[3], 'shot', n, String(e).split('\n')[0]); break; } await new Promise((r) => setTimeout(r, 300)); }
await browser.close();
```

Output of `r1-debug2.mjs`:

```
pw rate0 shot 1 ok 35846 pw rate0 shot 2 TimeoutError: page.screenshot: Timeout 8000ms exceeded. 
pw norate shot 1 ok 35846 pw norate shot 2 ok 35845 pw norate shot 3 ok 35841 
cdp rate0 shot 1 ok 35846 cdp rate0 shot 2 Error: cdp timeout 8000ms
```

Output of `r1-debug3.mjs` (the reverse order; same script with the two freeze calls swapped):

```
pw rate0 shot 1 ok 35846 pw rate0 shot 2 TimeoutError: page.screenshot: Timeout 8000ms exceeded. 
cdp rate0 shot 1 ok 35846 cdp rate0 shot 2 Error: cdp timeout 8000ms
```

Verdict: DIDN'T HOLD. Pause alone is fine (`pw norate`: three shots). Rate 0 and pause together stop the second shot, in both orders. A single shot under the freeze works, which fits ledger entry M11 ("a screenshot while both frozen"). I did not test the headless-shell build Build used, so I cannot say whether this is the 156 against 159 version difference or the binary.

### R1b. The same script without the freeze block

`r1b-cheap-no-freeze.mjs` is `r1-cheap.mjs` with everything between `await client.send('Animation.setPlaybackRate'...` and `const snapTimes = [];` replaced by `let a = Buffer.alloc(0), b = Buffer.alloc(0), ticks = 'freeze block removed';`. Output (raw JSON, trimmed to the claim fields):

```
{
  "version": "156.0.8078.47",
  "full": {
    "bench": {
      "median": 119.9,
      "min": 108,
      "max": 133,
      "samples": [
        108,
        116.6,
        119.9,
        122.4,
        133
      ]
    },
    "png": {
      "bytes": 59603,
      "w": 900,
      "h": 4963
    },
    "seens": [
      {
        "resize": 1,
        "vvResize": 1,
        "ro": 0,
        "mutation": 0,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 1,
        "vvResize": 1,
        "ro": 0,
        "mutation": 0,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 1,
        "vvResize": 1,
        "ro": 0,
        "mutation": 0,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 1,
        "vvResize": 1,
        "ro": 0,
        "mutation": 0,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 1,
        "vvResize": 1,
        "ro": 0,
        "mutation": 0,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      }
    ]
  },
  "caretHide": {
    "bench": {
      "median": 29.2,
      "min": 28.6,
      "max": 33.6,
      "samples": [
        28.6,
        28.9,
        29.2,
        32.2,
        33.6
      ]
    },
    "seens": [
      {
        "resize": 0,
        "vvResize": 0,
        "ro": 0,
        "mutation": 4,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 0,
        "vvResize": 0,
        "ro": 0,
        "mutation": 4,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 0,
        "vvResize": 0,
        "ro": 0,
        "mutation": 4,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 0,
        "vvResize": 0,
        "ro": 0,
        "mutation": 4,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      },
      {
        "resize": 0,
        "vvResize": 0,
        "ro": 0,
        "mutation": 4,
        "focus": 0,
        "blur": 0,
        "scroll": 0,
        "beforeprint": 0,
        "afterprint": 0,
        "mediaChange": 0
      }
    ]
  },
  "freeze": {
    "byteEqual": true,
    "bytes": 0,
    "ticks": "freeze block removed"
  },
  "snapshot": {
    "bench": {
      "median": 2.1,
      "min": 1.7,
      "max": 3,
      "samples": [
        1.7,
        1.9,
        2.1,
        2.3,
        3
      ]
    },
    "nStrings": 152,
    "hasCanvasWords": false,
    "hasShadow": true,
    "truthName": 1
  }
}
```

Verdict: HELD for C6 (mutation 4 on every `hide` shot), C7 (resize 1 and vvResize 1, five of five, 900×4963) and the snapshot half of C33. Note: Build's own cheap-run output has `nStrings` 150 and 59,600 bytes. Mine are 152 and 59,603.

### R2. `content-visibility` box in a full-page shot (L2-1, C22)

Code (`r2-cv.mjs`). The ink count is pixels that are not the most common colour in the box.

```js
// S4 L2-1: does a full-page shot paint the content-visibility box? Count dark pixels in the #cv box.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { OBSERVER } from './observer.mjs';
import { execFileSync } from 'node:child_process';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
await ctx.addInitScript(OBSERVER);
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready);
const box = () => page.evaluate(() => { const r = document.getElementById('cv').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; });
const bottom = () => page.evaluate(() => { const r = document.querySelector('[data-truth=bottom]').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; });
function dark(file, b) {
  return JSON.parse(execFileSync('python3', ['-c', `
import sys,json
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); x,y,w,h=map(int,sys.argv[2:6])
n=0
from collections import Counter
c=Counter()
px=[]
for yy in range(y,min(y+h,im.height)):
    for xx in range(x,min(x+w,im.width)):
        p=im.getpixel((xx,yy)); px.append(p); c[p]+=1
        if sum(p)/3<100: n+=1
bg=c.most_common(1)[0][0]
ink=sum(1 for p in px if p!=bg)
print(json.dumps({"dark":n,"inkNotBackground":ink,"background":bg,"w":im.width,"h":im.height}))`, file, b.x, b.y, b.w, b.h]).toString());
}
const out = {};
async function full(label) {
  await page.evaluate(() => window.__resetSeen());
  const buf = await page.screenshot({ fullPage: true, caret: 'initial', scale: 'device' });
  writeFileSync(`/tmp/s4-${label}.png`, buf);
  const cv = await box(), bt = await bottom();
  out[label] = { scrollY: await page.evaluate(() => scrollY), cvBox: cv, cvDark: dark(`/tmp/s4-${label}.png`, cv), bottomDark: dark(`/tmp/s4-${label}.png`, bt), seen: await page.evaluate(() => window.__seen) };
}
await full('fromTop');
await page.evaluate(() => scrollTo(0, 1523)); // Build's scrollY while #cv intersects the viewport
await page.waitForTimeout(100);
await full('whileOnScreen');
await page.evaluate(() => scrollTo(0, 0));
await page.waitForTimeout(100);
await full('backAtTop');
console.log(JSON.stringify(out, null, 1));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{
 "fromTop": {
  "scrollY": 0,
  "cvBox": {
   "x": 0,
   "y": 1813,
   "w": 900,
   "h": 120
  },
  "cvDark": {
   "dark": 0,
   "inkNotBackground": 0,
   "background": [
    255,
    255,
    255
   ],
   "w": 900,
   "h": 4963
  },
  "bottomDark": {
   "dark": 460,
   "inkNotBackground": 995,
   "background": [
    255,
    255,
    255
   ],
   "w": 900,
   "h": 4963
  },
  "seen": {
   "resize": 1,
   "vvResize": 1,
   "ro": 0,
   "mutation": 0,
   "focus": 0,
   "blur": 0,
   "scroll": 0,
   "beforeprint": 0,
   "afterprint": 0,
   "mediaChange": 0
  }
 },
 "whileOnScreen": {
  "scrollY": 1523,
  "cvBox": {
   "x": 0,
   "y": 1813,
   "w": 900,
   "h": 120
  },
  "cvDark": {
   "dark": 472,
   "inkNotBackground": 1072,
   "background": [
    255,
    255,
    255
   ],
   "w": 900,
   "h": 4963
  },
  "bottomDark": {
   "dark": 460,
   "inkNotBackground": 995,
   "background": [
    255,
    255,
    255
   ],
   "w": 900,
   "h": 4963
  },
  "seen": {
   "resize": 1,
   "vvResize": 1,
   "ro": 0,
   "mutation": 0,
   "focus": 0,
   "blur": 0,
   "scroll": 0,
   "beforeprint": 0,
   "afterprint": 0,
   "mediaChange": 0
  }
 },
 "backAtTop": {
  "scrollY": 0,
  "cvBox": {
   "x": 0,
   "y": 1813,
   "w": 900,
   "h": 120
  },
  "cvDark": {
   "dark": 0,
   "inkNotBackground": 0,
   "background": [
    255,
    255,
    255
   ],
   "w": 900,
   "h": 4963
  },
  "bottomDark": {
   "dark": 460,
   "inkNotBackground": 995,
   "background": [
    255,
    255,
    255
   ],
   "w": 900,
   "h": 4963
  },
  "seen": {
   "resize": 1,
   "vvResize": 1,
   "ro": 0,
   "mutation": 0,
   "focus": 0,
   "blur": 0,
   "scroll": 0,
   "beforeprint": 0,
   "afterprint": 0,
   "mediaChange": 0
  }
 }
}
browser 156.0.8078.47
```

Verdict: HELD. 0 ink pixels from the top and after returning. 1,072 while `#cv` intersects the viewport (scrollY 1523). Build counts 944 for the box and 895 for the bottom text. Mine are 1,072 and 995 with a different pixel test. The ratio is similar.

### R3. Forced colours (L2-2, C23)

Code (`r3-forced.mjs`):

```js
// S4 L2-2: forced colours. Listener is 0 on a same-turn read, 1 after 50 ms. Canvas pixels do not change.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { OBSERVER } from './observer.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
await ctx.addInitScript(OBSERVER);
const page = await ctx.newPage();
const client = await ctx.newCDPSession(page);
await client.send('Animation.enable');
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready);
await client.send('Animation.setPlaybackRate', { playbackRate: 0 });
const rect = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }, sel);
const cv = await rect('#cv2'), ghost = await rect('#ghost');
await page.evaluate(() => window.__resetSeen());
const a = await page.screenshot({ caret: 'initial' });
writeFileSync('/tmp/s4-fc-a.png', a);
await page.emulateMedia({ forcedColors: 'active' });
const immediate = await page.evaluate(() => ({ mediaChange: window.__seen.mediaChange, matches: matchMedia('(forced-colors: active)').matches }));
await new Promise((r) => setTimeout(r, 50));
const later = await page.evaluate(() => ({ mediaChange: window.__seen.mediaChange, matches: matchMedia('(forced-colors: active)').matches }));
const b = await page.screenshot({ caret: 'initial' });
writeFileSync('/tmp/s4-fc-b.png', b);
const py = `
import sys,json
from PIL import Image
a=Image.open('/tmp/s4-fc-a.png').convert('RGB'); b=Image.open('/tmp/s4-fc-b.png').convert('RGB')
def crop(r): x,y,w,h=r; return (x,y,x+w,y+h)
cv=json.loads(sys.argv[1]); gh=json.loads(sys.argv[2])
def meanabs(r):
    ca=a.crop(crop(r)); cb=b.crop(crop(r)); s=0;n=0
    for p,q in zip(ca.getdata(),cb.getdata()):
        s+=sum(abs(i-j) for i,j in zip(p,q))/3; n+=1
    return round(s/n,3)
def uniq(im,r): return len(set(im.crop(crop(r)).getdata()))
print(json.dumps({"canvasMeanAbs":meanabs(cv),"ghostUniqueBefore":uniq(a,gh),"ghostUniqueAfter":uniq(b,gh)}))`;
const px = JSON.parse(execFileSync('python3', ['-c', py, JSON.stringify(cv), JSON.stringify(ghost)]).toString());
console.log(JSON.stringify({ immediate, after50ms: later, ...px }));
console.log('browser', browser.version());
await browser.close();
```

Output (Pillow prints a deprecation warning on stderr; the JSON line is the result):

```
<string>:9: DeprecationWarning: Image.Image.getdata is deprecated and will be removed in Pillow 14 (2027-10-15). Use get_flattened_data instead.
<string>:12: DeprecationWarning: Image.Image.getdata is deprecated and will be removed in Pillow 14 (2027-10-15). Use get_flattened_data instead.
{"immediate":{"mediaChange":0,"matches":true},"after50ms":{"mediaChange":1,"matches":true},"canvasMeanAbs":0,"ghostUniqueBefore":1,"ghostUniqueAfter":195}
browser 156.0.8078.47
```

Verdict: HELD.

### R4. Screenshot cost at three device scales (C3, C4)

Code (`r4-scale.mjs`):

```js
// S4 C3/C4: viewport shot cost at deviceScaleFactor 1, 2, 3, five shots each; observer stays at zero.
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
const med = (xs) => { const t = [...xs].sort((a, b) => a - b); return { median: +t[2].toFixed(1), min: +t[0].toFixed(1), max: +t[4].toFixed(1) }; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const res = {};
for (const dsf of [1, 2, 3]) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: dsf });
  await ctx.addInitScript(OBSERVER);
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
  await page.fill('#name', 'Ada Lovelace'); await page.check('#agree'); await page.selectOption('#size', 'Large');
  const rects = await page.evaluate(() => ['header', '#cv2', '#under'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(','); }));
  await page.evaluate(() => window.__resetSeen());
  const t = []; let bytes = 0, w = 0, h = 0;
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); const buf = await page.screenshot({ caret: 'initial', scale: 'device' }); t.push(performance.now() - t0); bytes = buf.length; w = buf.readUInt32BE(16); h = buf.readUInt32BE(20); }
  const seen = await page.evaluate(() => window.__seen);
  res[dsf] = { bench: med(t), png: `${w}x${h}`, bytes, dpr: await page.evaluate(() => devicePixelRatio), rects, seenAllZero: Object.values(seen).every((v) => v === 0) };
  await ctx.close();
}
console.log(JSON.stringify(res, null, 1));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{
 "1": {
  "bench": {
   "median": 32.5,
   "min": 29.8,
   "max": 37.8
  },
  "png": "900x700",
  "bytes": 36867,
  "dpr": 1,
  "rects": [
   "0,0,900,32",
   "0,165,260,40",
   "600,72,180,40"
  ],
  "seenAllZero": true
 },
 "2": {
  "bench": {
   "median": 80.7,
   "min": 75.2,
   "max": 86.9
  },
  "png": "1800x1400",
  "bytes": 101669,
  "dpr": 2,
  "rects": [
   "0,0,900,32",
   "0,165,260,40",
   "600,72,180,40"
  ],
  "seenAllZero": true
 },
 "3": {
  "bench": {
   "median": 138,
   "min": 128.1,
   "max": 141.5
  },
  "png": "2700x2100",
  "bytes": 165934,
  "dpr": 3,
  "rects": [
   "0,0,900,32",
   "0,165,260,40",
   "600,72,180,40"
  ],
  "seenAllZero": true
 }
}
browser 156.0.8078.47
```

Verdict: HELD. Build: 31.4, 80.1, 130.9 ms; PNG bytes 36,890, 101,756, 166,002.

### R5. Freeze matrix (C10, C11, C13)

Code (`r5-freeze.mjs`):

```js
// S4 C10-C13: freeze matrix. Two shots 300 ms apart: running, animation rate 0, virtual time paused alone.
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
async function trial(mode, dsf) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: dsf });
  await ctx.addInitScript(OBSERVER);
  const page = await ctx.newPage();
  const client = await ctx.newCDPSession(page);
  await client.send('Animation.enable');
  await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
  await page.fill('#name', 'Ada Lovelace'); await page.check('#agree'); await page.selectOption('#size', 'Large');
  await page.evaluate(() => window.__resetSeen());
  if (mode === 'rate0') await client.send('Animation.setPlaybackRate', { playbackRate: 0 });
  if (mode === 'virtual') await client.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  let t1, t2, a, b;
  try {
    t1 = await page.evaluate(() => window.__ticks);
  } catch (e) { t1 = 'evaluate failed'; }
  a = await page.screenshot({ caret: 'initial' });
  await new Promise((r) => setTimeout(r, 300));
  b = await page.screenshot({ caret: 'initial' });
  try { t2 = await page.evaluate(() => window.__ticks); } catch (e) { t2 = 'evaluate failed'; }
  const seen = await page.evaluate(() => window.__seen).catch(() => 'n/a');
  const r = { mode, dsf, byteEqual: a.equals(b), ticksBefore: t1, ticksAfter: t2, seenAllZero: seen === 'n/a' ? 'n/a' : Object.values(seen).every((v) => v === 0) };
  await browser.close();
  return r;
}
for (const [mode, dsf] of [['running', 1], ['rate0', 1], ['rate0', 2], ['virtual', 1]]) console.log(JSON.stringify(await trial(mode, dsf)));
```

Output:

```
{"mode":"running","dsf":1,"byteEqual":false,"ticksBefore":12,"ticksAfter":19,"seenAllZero":true}
{"mode":"rate0","dsf":1,"byteEqual":true,"ticksBefore":12,"ticksAfter":19,"seenAllZero":true}
{"mode":"rate0","dsf":2,"byteEqual":true,"ticksBefore":12,"ticksAfter":21,"seenAllZero":true}
{"mode":"virtual","dsf":1,"byteEqual":false,"ticksBefore":11,"ticksAfter":11,"seenAllZero":true}
```

Verdict: HELD. Rate 0 alone gives byte-identical shots at scale 1 and 2. Virtual time alone stops the timer and not the CSS animation.

Shared observer (`observer.mjs`) is the round 3 fixture observer, copied from the lab folder.

### 7b. Build's own list of cheapest re-runs

This includes the full `cheap.mjs` and its output on Chrome 159. R1 above is my run of that script.

Re-picked across both loops. Five claims. The first is the loop 1 script, kept verbatim. The next three are the cheapest loop 2 claims that are not already inside that script. The stitch (L2-3) is the result to keep if the tall picture matters, and it is not cheap (16 screenshots, median 530 ms).

Server: the fixture `server.mjs` with `+` between the template literals in `page()`, listening on 127.0.0.1:8801. Then, from a directory where `playwright@1.65.2` is installed. `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` on this machine.

1. The script below was run as `/tmp/compositor/cheap.mjs`. Output is verbatim. It still covers C6, C7, C14 and C33.

```js
import { chromium } from 'playwright';

const OBSERVER = () => {
  const zero = () => ({ resize: 0, vvResize: 0, ro: 0, mutation: 0, focus: 0, blur: 0, scroll: 0, beforeprint: 0, afterprint: 0, mediaChange: 0 });
  window.__seen = zero();
  addEventListener('resize', () => window.__seen.resize++);
  window.visualViewport?.addEventListener('resize', () => window.__seen.vvResize++);
  addEventListener('focus', () => window.__seen.focus++, true);
  addEventListener('blur', () => window.__seen.blur++, true);
  addEventListener('scroll', () => window.__seen.scroll++, true);
  addEventListener('beforeprint', () => window.__seen.beforeprint++);
  addEventListener('afterprint', () => window.__seen.afterprint++);
  for (const q of ['print', '(forced-colors: active)', '(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)'])
    matchMedia(q).addEventListener('change', () => window.__seen.mediaChange++);
  document.addEventListener('DOMContentLoaded', () => {
    new ResizeObserver(() => window.__seen.ro++).observe(document.documentElement);
    new MutationObserver((m) => (window.__seen.mutation += m.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  window.__resetSeen = () => Object.assign(window.__seen, zero());
};
function med(xs) {
  const t = [...xs].sort((a, b) => a - b);
  return { median: +t[Math.floor(t.length / 2)].toFixed(1), min: +t[0].toFixed(1), max: +t[t.length - 1].toFixed(1), samples: t.map((x) => +x.toFixed(1)) };
}
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
await context.addInitScript(OBSERVER);
const page = await context.newPage();
const client = await context.newCDPSession(page);
await client.send('Animation.enable');
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready);
await page.fill('#name', 'Ada Lovelace');
await page.check('#agree');
await page.selectOption('#size', 'Large');
const fullTimes = [], fullSeens = [];
let fullBuf;
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__resetSeen());
  const t0 = performance.now();
  fullBuf = await page.screenshot({ fullPage: true, caret: 'initial', scale: 'device' });
  fullTimes.push(performance.now() - t0);
  fullSeens.push(await page.evaluate(() => window.__seen));
}
const hideTimes = [], hideSeens = [];
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__resetSeen());
  const t0 = performance.now();
  await page.screenshot({ caret: 'hide', scale: 'device' });
  hideTimes.push(performance.now() - t0);
  hideSeens.push(await page.evaluate(() => window.__seen));
}
await page.evaluate(() => window.__resetSeen());
await client.send('Animation.setPlaybackRate', { playbackRate: 0 });
await client.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
const a = await page.screenshot({ caret: 'initial' });
await new Promise((r) => setTimeout(r, 300));
const b = await page.screenshot({ caret: 'initial' });
let ticks = null;
try { ticks = await page.evaluate(() => window.__ticks); } catch (e) { ticks = String(e).split('\n')[0]; }
const snapTimes = [];
let snap;
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  snap = await client.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includeDOMRects: true });
  snapTimes.push(performance.now() - t0);
}
const strings = snap.strings;
console.log(JSON.stringify({
  version: browser.version(),
  full: { bench: med(fullTimes), png: { bytes: fullBuf.length, w: fullBuf.readUInt32BE(16), h: fullBuf.readUInt32BE(20) }, seens: fullSeens },
  caretHide: { bench: med(hideTimes), seens: hideSeens },
  freeze: { byteEqual: a.equals(b), bytes: a.length, ticks },
  snapshot: { bench: med(snapTimes), nStrings: strings.length, hasCanvasWords: strings.includes('CANVAS TOTAL 42'), hasShadow: strings.some((s) => String(s).includes('Closed shadow')), truthName: strings.filter((s) => s === 'data-truth').length },
}, null, 2));
await browser.close();
```

Exact output:

```
{
  "version": "159.0.8154.6",
  "full": {
    "bench": { "median": 110.1, "min": 105.9, "max": 123.3, "samples": [105.9, 107.6, 110.1, 117.9, 123.3] },
    "png": { "bytes": 59600, "w": 900, "h": 4963 },
    "seens": [
      { "resize": 1, "vvResize": 1, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 1, "vvResize": 1, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 1, "vvResize": 1, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 1, "vvResize": 1, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 1, "vvResize": 1, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }
    ]
  },
  "caretHide": {
    "bench": { "median": 30.1, "min": 23.8, "max": 31.6, "samples": [23.8, 29, 30.1, 30.8, 31.6] },
    "seens": [
      { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 4, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 4, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 4, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 4, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 },
      { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 4, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }
    ]
  },
  "freeze": { "byteEqual": true, "bytes": 36891, "ticks": 27 },
  "snapshot": { "bench": { "median": 2.1, "min": 2, "max": 2.6, "samples": [2, 2.1, 2.1, 2.3, 2.6] }, "nStrings": 150, "hasCanvasWords": false, "hasShadow": true, "truthName": 1 }
}
```

Four claims in that one run: full-page resize (C7), caret mutations (C6), freeze byte identity (C14), snapshot has shadow words and not canvas words (C33). `ticks: 27` is one reading after the pause, not a before/after pair. The before/after pair is C14 in the table (13 stayed 13).

Firefox full-page silence (C8) still needs `LD_LIBRARY_PATH=/tmp/ffroot/usr/lib/x86_64-linux-gnu`. Without those libraries Firefox exits in about 100 ms. It is not in the cheap set.

2. L2-1c. One `scrollIntoView` of `#cv`, then one full-page screenshot, dark count in the document box. 944 versus 0 is the whole claim. Repeat under virtual-time pause only if the scroll happens before the shot batch, and do not `page.evaluate` after the batch. Nopause numbers: pw full median 109 ms, dark 944, bottom 895, five times out of five. From the top, the same box is 0.

3. L2-2. Rate 0, screenshot, `emulateMedia({ forcedColors: 'active' })`, read the listeners immediately and again after a 50 ms node timeout, screenshot again. Canvas mean abs 0. Listeners 0, then 1. Both `page.screenshot` and `Page.captureScreenshot` agreed (mean abs identical to 3 decimals). The exact 50 ms object is in L2-2.

4. L2-4 clickFocus. Phase-match the copy to the screenshot's `currentTime`, `page.check('#agree')`, do not move focus, diff the checkbox crop. Measured n24 in that crop: 0. The property-set copy, same crop: 141. If the copy's `currentTime` is read again later, budget 180 px for the red square (clickFocus whole-image pixelmatch 0.1 was 90 px, 0.0143%, and that remainder was the square).

5. L2-5 is one warm worker and three crops if the eng traineddata is already cached. Not cheaper than 2–4. Confidence stayed 96. Do not re-run it to chase a higher score.

## 8. Open questions

From Build:

Closed by loop 2, on this Chrome:

- Forced-colours `change` is not silent. It is deferred by under 50 ms of wall time. `matches` and `getComputedStyle` update on the same turn. Reduced motion has the same delay. A same-turn read of 0 is what loop 1 recorded.
- Vision deficiency leaves canvas pixels at mean abs 0 on `Page.captureScreenshot` as well as `page.screenshot`. It does not reveal the white-on-white ghost. Forced colours does.
- A full-page path paints `content-visibility: auto` text only while the box intersects the viewport (944 dark pixels). From the top, including after a visit, it stays 0. Virtual-time pause does not change that. A beyond-viewport clip of the off-screen box stays 0 and still fires resize.
- A second scroll offset of the popover height (34 px), painting only unpainted pixels and skipping the sticky strip and the fixed rect, fills all 8 footprints. Channel>24 versus the full-page shot is 0.0534% outside `#cv`.
- The checkbox residual is removed by `page.check` (crop n24 0) and not by the `checked` attribute or by `.checked = true` (n24 141). Loop 1 measured the property path.

Still open:

- WebKit full-page behaviour is still unknown on this machine. The host libraries are missing and `apt` cannot finish.
- Firefox's full-page PNG is 18 px taller (4981 vs 4963). I did not find which element grew.
- Screencast delivered one frame in 400 ms even with virtual time running. Is that headless-only?
- DOMSnapshot on this page was 2 ms. The cost curve past a few hundred nodes was not re-measured.
- Why does `page.evaluate` sometimes never return after several full-page shots under virtual-time pause, and why does a `Promise.race` timeout not abort that await? A short script with the same CDP calls does not hang. Not known whether this is headless-only.
- Why does focusing `#size` on the copy leave a 296 px cluster (y 124–142, x 283–339) that the live `selectOption` focus does not match? It is separate from the checkbox glyph.
- A full-page shot's resize count is usually 1 and was 2 on a few loop 2 shots, including one that had been reset immediately before. I do not know what the second resize is.

From my cross-check:

- Does the second-shot hang depend on the Chrome version (156 against 159), or on the binary (new headless full Chrome against the headless shell)? Build saw a related hang itself (`page.evaluate` never returning after several full-page shots under pause).
- What does Playwright's `screenshot` wait for under paused virtual time that never happens after the first call? The raw `Page.captureScreenshot` also hangs, so it is not only Playwright.
- Is one screenshot under pause the only safe use? That would match M11 and make the worth-keeping row wrong for "two shots you intend to diff".
- My R2 ink counts are about half Build's. What pixel test does Build use for "dark"?
- Firefox's 18 px taller full-page picture and the quiet Firefox full-page shot (C8) have not been re-run by anyone else.

## 9. Cross-check against Build's reports

What the files are:

- `r3-4-heavy.md`: Heavy's plan.
- `r3-4-build.md` (48,121 chars): Build's loop 1 report. `r3-4-heavy2.md` (54,701 chars): Heavy's reflection, the loop 2 prompt for Build, and Heavy's loop 1 version of the session file.
- `r3-4-build2.md` (80,570 bytes, 874 lines): Build's loop 1 plus loop 2 report. It is complete: it has all eight sections and ends with the open questions. Its last change is 16:47 MST and nothing newer exists for S4, so I see no sign of a still-running background task. Its only difference from the final is a two-line preamble.
- `r3-4-final.md` (80,124 bytes): Heavy's merge. It equals `r3-4-build2.md` without that preamble.
- `r3-4-final-stale.md` (48,283 bytes, 532 lines): Build's loop 1 report with one extra header line ("Final merge ... All RAN claims carry the exact code and exact output"). It has no loop 2 content. Not used. Anyone who copied it by mistake would miss all of loop 2.

I checked every number with a decimal point or four digits in the final and in Heavy's merge (`r3-4-heavy2.md`). All are in Build's files. I found no invented number.

Citations: none outside the session. Licences checked on npm: pixelmatch 6.0.0 ISC, pngjs 7.0.0 MIT, tesseract.js 5.1.1 Apache-2.0.

Flags:

1. **Only `cheap.mjs` is a complete script.** The stale file's header claims "all RAN claims carry the exact code and exact output". That is not true of either file. Most rows are output only.
2. **C14 and C15 do not repeat on Chrome 156** (R1). C14 also says "cheap re-run also byte-identical". That is the same script on the same machine.
3. **Build's own failures point the same way.** Section 5 records `page.evaluate` never returning after several full-page shots under virtual-time pause, a hung `browser.close()`, and an extra probe that hung. The advice in section 6 does not carry this warning.
4. **Loop 2 corrected loop 1** on three points (C22 and C23 and the screencast reading). Build discloses each one in the file.
5. **C22 numbers.** C22 says 0 pixels with a channel below 240 in the box from the top. L2-1 says the box paints 944 dark pixels when it intersects. Both are consistent with my R2.
6. **Different browser build.** Build used Chromium 159.0.8154.6 headless shell. I used full Chrome 156.0.8078.47 in new headless mode. Cost numbers belong to the machine and build.
7. **Firefox claims** (C8, the 4,981 px tall picture) used hand-extracted libraries and were not re-run by me.
8. **Resize counts** of 2 on a few loop 2 full-page shots are noted by Build as unexplained.

## Ledger links

Entries in `docs/research/composite-findings-ledger.md`.

- **M7, G17, G28** (a Chrome full-page shot fires `resize`): C7 and R1b agree. HELD. 1 `resize` and 1 visual-viewport `resize`, five of five.
- **M10** (virtual time paused stops page timers but not CSS animations; rate 0 freezes CSS): R5 agrees. HELD.
- **M11, G26** (freeze in sequence works; captures still work while paused): **R1 qualifies this.** On my Chrome 156 a first screenshot works under rate 0 plus pause and the second never returns. M11 took one screenshot while frozen, so it is not contradicted. G26's "captures still work while paused" holds for the first capture only, on this machine. Build's C14 and C15 are contradicted.
- **G16** (scripts off does not stop CSS animations): agrees with C16 (reduced motion does not stop this animation). Not re-run.
- **G3** (Playwright's `mask` makes the page see DOM changes): related to C6. `caret: 'hide'` also writes 4 mutations. HELD (R1b). New for the ledger.
- **G6** (children of `content-visibility` have no layout box): related to C22 and L2-1. R2 shows the pixels are also missing from a full-page shot while the box is off screen. New.
- **M25, M40** (device scale factor): R4 agrees that device scale gives larger pictures, with no layout change. M40's OCR result at 3× is a different test from L2-5.
- **M18** (Firefox and WebKit full-page shots fire no resize): C8 agrees for Firefox. Not re-run.
- **M31** (forced colours): R3 adds that the `change` event is 0 on a same-turn read and 1 after 50 ms. Refines M31.
- New, no ledger entry: C26–C32 copy diffs and the 0.05% same-picture bar; two-pass tile stitching (0.0534%); checkbox residual by `page.check`. Grok-only.
