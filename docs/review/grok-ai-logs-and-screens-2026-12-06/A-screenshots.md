# Session A: screenshots and images

Engine: Grok CLI (Build), model Grok 4.7. Grok Heavy (grok.com) is not reachable from this run. This is the Grok Build session for A.

Research base: `main` at `1bc9a73` ("Grok prompt: light ML libraries for Node (session D)"). Branch `review/grok-ai-logs-and-screens-2026-12-06`. Date of the run: Sunday 2026-12-06, times in MST (UTC-7).

Claude's `docs/research/ai-efficient-logs-deep-research.md` is not in this clone. Comparison with that file: NOT RUN.

The fixture is a local page, `A/page.html`. It is a flat CSS app (dashboard, table, form, modal, error panel), not a photograph and not Casita. 303 full-page screenshots at 1280×720, plus element crops. How to rerun is in `A/README.md`. Raw numbers are in `A/results/`.

## What I would adopt

No new runtime dependency. The useful pieces are a content hash, a 64×36 grid, and a small normalised-correlation search. PlayBlocks already owns the PNG path and an SSIM in `src/select/pixels.ts`. Those stay dependency-free.

| Library | Version tried | Licence | Adopt? |
| --- | --- | --- | --- |
| pixelmatch | 8.0.0 | ISC | No. 2.6 ms per pair and a good pixel count, and it does not say where the change is. The grid does. |
| pngjs | 7.0.0 | MIT | No. The repo already decodes PNG. |
| jpeg-js | 0.4.4 | BSD-3-Clause | No. The DC reader below matched it closely enough for the grid. |
| odiff-bin | 4.5.0 | MIT | No. The licence is fine. It ships a native binary, and it did not beat the grid on the question the design asks. |
| @techstark/opencv-js | 5.0.0-release.1 | Apache-2.0 | No. `dist/opencv.js` is 13,298,869 bytes. Pure JS found the same icon. |
| sharp | not installed | Apache-2.0 code, libvips is LGPL-2.1+ | No. Research-only if anyone tries it. Do not propose it. |

Playwright is already the peer dependency (Apache-2.0).

## 1. Exact and perceptual dedupe

### Setup

One headless Chromium, viewport 1280×720, `deviceScaleFactor` 1, `scale: 'css'`, `animations: 'disabled'`, `caret: 'initial'` (what `attachScreenshot` passes today). PNG for every frame. JPEG quality 60 for steps 0–19, which is the quality in `src/steps/run.ts`. Capture: 303 frames in 9,137 ms.

The page has 20 phases and 3 header colours (60 steps). Each step was shot twice (reshoot), with the clock one second ahead, and with the clock eight seconds ahead. Form phases also have a synthetic caret (a 2×18 px bar) and caret-plus-clock. Pair count used for the rules: 316. "Same" pairs: 237 (reshoot, clock, caret, identical dashboard). "Different" pairs: 76 (real UI steps, plus the same phase in another colour). Hover is scored on its own and is not in those two totals.

Hashes: SHA-256 of the file bytes, SHA-256 of decoded pixels, dHash (64-bit horizontal gradient), aHash (64-bit average), pHash (DCT, low 8×8), Haar wavelet hash (low 8×8). The grid is the one in `docs/research/agent-logs-and-signals.md` §5.6: 64×36 cells, about 20×20 px here. A cell changes when brightness moves by 24 or more, or when the Euclidean distance in CbCr moves by 36 or more. Cb and Cr are the usual Rec.601 centred values. The design says "colour moves 36" and does not give a formula. Euclidean CbCr is the definition this run used. Noise drops a 4-connected group of at most N cells.

Self-check on `s00-base`: dHash distance to itself is 0. Grid distance to itself is 0 cells.

### Speed

| Step | Time |
| --- | --- |
| PNG decode, median of 297 frames | 9.0 ms (2,746 ms for all of them) |
| dHash + aHash + pHash + wavelet, per frame | 18.1 ms |
| Build the 64×36 grid, per frame | 4.4 ms |
| pixelmatch 8.0.0, threshold 0.1, per pair | 2.62 ms (316 pairs) |
| SSIM, per pair | 13.1 ms |
| odiff 4.5.0, persistent process, per pair | 7.4 ms |

SSIM here is the same shape as `src/select/pixels.ts`: both images are area-averaged to at most 64×64, then scored in 8×8 windows. It is not a full-resolution SSIM. Full-resolution SSIM was not run.

The grid is the one that is cheap after the first build. Comparing two grids is a loop over 2,304 cells. The 4.4 ms is the build.

### What each test got wrong

False "same" on a real change is the bad error. False "different" on a caret, a clock, or a reshoot stores a duplicate. Hover is left out of this table. The full sweep is in `results/summary.json` under `sweep` and `rules`.

| Rule | Called a real change "same" | Called a caret, clock, or reshoot "different" |
| --- | --- | --- |
| SHA-256 of bytes, or of pixels | 0 / 76 | 171 / 237 |
| dHash distance 0 | 32 / 76 | 0 / 237 |
| dHash ≤ 5 | 62 / 76 | 0 / 237 |
| dHash ≤ 10 | 68 / 76 | 0 / 237 |
| aHash ≤ 5 or ≤ 10 | 76 / 76 | 0 / 237 |
| pHash ≤ 5 | 63 / 76 | 0 / 237 |
| pHash ≤ 10 | 70 / 76 | 0 / 237 |
| wavelet ≤ 5 | 51 / 76 | 0 / 237 |
| wavelet ≤ 10 | 62 / 76 | 0 / 237 |
| grid, brightness 24, no noise filter | 3 / 76 | 0 / 237 |
| grid, noise drops groups of 1 | 12 / 76 | 0 / 237 |
| grid, noise drops groups of 2 | 18 / 76 | 0 / 237 |
| grid, noise drops groups of 4 | 44 / 76 | 0 / 237 |
| pixelmatch < 0.1% of pixels | 12 / 76 | 0 / 237 |
| odiff < 0.1% of pixels | 12 / 76 | 0 / 237 |
| SSIM ≥ 0.99 (64×64) | 9 / 76 | 0 / 237 |

Reshoot: 60/60 were the same SHA-256, PNG and, for the one pair checked (`s00-base.jpg` and `s00-reshoot.jpg`), JPEG too. A second screenshot of a stable page is byte-identical with this Chromium. The other 98 JPEG pairs were not hashed. That check is one pair.

Caret and clock are not byte-identical. They are identical to the grid at brightness 24.

| Pair | n | Byte-identical | Grid cells (max) | pixelmatch |
| --- | --- | --- | --- | --- |
| Reshoot | 60 | 60 | 0 | 0 |
| Clock, +1 second | 60 | 0 | 0 | 38 pixels (0.0041%) |
| Clock, +8 seconds | 60 | 0 | 0 | 15 pixels (0.0016%) |
| Synthetic caret, 2×18 px | 27 | 3 | 0 | 29 pixels (0.0031%) |
| Caret and clock together | 27 | 0 | 0 | 67 pixels (0.0073%) |
| Button hover, `brightness(1.25)` | 3 | 0 | 0 | 144 pixels (0.0156%) |

The 3 byte-identical caret pairs are phase 12, the review page, which has no email field, so the fixture draws no bar. The other 24 carets do change pixels. The grid still scores them as 0 cells.

A real text caret was also tried. Step 7, focus the email field, eight shots about 180 ms apart, `caret: 'initial'`, `animations: 'disabled'`. All eight decoded to one pixel hash. `caret: 'hide'` produced a different hash (18,287 bytes vs 18,300). The caret was on the screen and it did not blink during about 1.4 seconds. Inference: `animations: 'disabled'`, or the headless screenshot path, held the caret in one state. This is not a full blink-cycle measurement. The synthetic bar is the stand-in, and the grid ignores it.

### Hashes do not earn a place

aHash distance was 0 on every class, including a page change and a theme change. It is blind at 8×8.

dHash distance 10 is the cross-run cut suggested in `agent-logs-and-signals.md`. On this fixture:

- A header-colour change (blue `#1f4e79` vs green `#1e3a34`, same page) had dHash median 0, max 1, across 20 phases. pixelmatch saw 21.1% of the pixels.
- Going from the dashboard to the accounts table had dHash 9.
- The focus ring had dHash 0.
- "Paid" replacing the spinner had dHash 1.
- The modal overlay had dHash 20.

dHash ≤ 10 calls 12 of 18 big steps the same, and all 20 theme pairs the same. I disagree with using a 64-bit dHash, at distance 10, as evidence that two screens differ. pHash and the wavelet hash miss the same theme change (median 0). They are fine as a rough fingerprint beside the grid. They are the wrong test for "store this picture again or not".

### The grid, and the noise filter

Brightness 24 with no noise filter is the best cut I measured.

- It calls every caret, every clock tick, and every reshoot the same. False "different": 0 of 237.
- It misses 3 of 76 real changes. All three are the same phase: the email field going from empty to the single letter "a" (about 17 pixels, 0.0018% of the screen, pixelmatch and odiff both report a match). The full address `ava@northwind.example` is 12 cells and is kept.
- It keeps the focus ring (2 cells), a three-row table scroll (2 cells), the spinner rotating from 20° to 200° (1 cell), and the red error panel changing into the warning panel (3 cells).

Dropping groups of 2 cells, which is the suggested default, still has 0 false "different", and it then misses 18 of 76 real changes: 12 of 21 small ones and 6 of 15 medium ones. On skin 0 those misses are the extra letters in "acme" (1 cell), the table scroll (2 cells), the focus ring (2 cells), the single letter (0 cells), the error-to-warning panel (3 cells, in groups of at most 2), and the spinner (1 cell).

Dropping groups of 4 is worse. It marks every theme pair the same (20/20). The theme is 7 raw cells and one group of 3 after the size-2 filter. A 4-cell ignore deletes the whole theme.

A lower brightness cut sees the single letter and also sees the caret.

| Brightness | Noise | Real changes called same | Caret called same | Clock (+1s) called same |
| --- | --- | --- | --- | --- |
| 8 | 0 | 0 / 76 | 3 / 27 | 40 / 60 |
| 12 | 0 | 0 / 76 | 6 / 27 | 60 / 60 |
| 24 | 0 | 3 / 76 | 27 / 27 | 60 / 60 |
| 24 | 2 | 18 / 76 | 27 / 27 | 60 / 60 |
| 36 | 0 | 18 / 76 | 27 / 27 | 60 / 60 |

At brightness 12 the clock is still ignored and the single letter is seen, and 21 of 27 carets are flagged. The letter and the caret are the same kind of mark (about 17 pixels and about 29 pixels). This grid cannot treat one as a change and the other as nothing. Brightness 24 puts both under the line. That matches the locked rule: a blinking caret is no difference. The price is a one-character edit.

The hover is a separate case. `filter: brightness(1.25)` on `#1f4e79` moves Y by about 17 on a cell that is filled by the button (calculated from the CSS hex, not measured off the bitmap). That is under 24, and the measured cell count at 24/36 is 0. The hover is invisible to the grid because the colour move is small, not because a noise filter deleted it. A sweep of the hover at brightness 8 and 12 was NOT RUN.

### JPEG, and open question 1

`attachScreenshot` stores JPEG quality 60. The repo decodes PNG only. The open question is whether to decode that JPEG with a small own decoder, with jpeg-js, or to store PNG.

On 40 Chromium JPEGs (the first 40 of the 99, steps 0 through the early form):

- The DC-only reader accepted all 40. Failures: 0. These files are baseline Huffman JPEGs. Progressive and restart markers were not in this set. The reader returns null on those, and that path was not hit.
- Mean absolute error of the DC block average against a full jpeg-js decode, on the 64×36 Y grid: 1.84 grey levels. Median cells where that DC grid and the PNG grid differ by 24 or more: 0. Maximum: 2.
- Warm, 20 reps of one file: jpeg-js full decode 18.3 ms, own PNG decode 9.0 ms, DC reader 7.4 ms.

Paired file size on those 40 frames: JPEG bytes 1,090,485, PNG bytes 1,049,507, ratio 1.039. Median per-file ratio 1.051 (JPEG larger). This is a flat UI. A photo page would not look like this. That case was NOT RUN.

JPEG vs the PNG of the same frame, at the grid: median changed cells 0, so quality-60 codec noise sits under the brightness-24 rule. dHash usually moves by 1. About 85% of pixels differ by at least one level (median pixel share 0.85 at tolerance 0). Exact hash cannot dedupe a JPEG against a PNG. The grid can.

I agree with the research note's "small decoder, no dependency" if the stored file stays JPEG. The reader worked on these Chromium files, and jpeg-js (BSD-3-Clause, allowed) is slower and not more useful for a 24-level test. I would still store PNG for a new screenshot file. PlayBlocks already decodes PNG, a reshoot is byte-identical so the exact hash works with no decoder, and on this UI JPEG quality 60 is not smaller. If the attachment stays JPEG quality 60, run the DC reader off the test path and feed the grid. Do not add jpeg-js.

## 2. Change score and image spans

The score in the design is the share of cells that remain after the noise filter. There are 2,304 cells. `visual.bigChange` default 0.3 means 692 cells.

Skin 0, each step against the one before, at brightness 24. `raw` is cells before the noise filter. `kept` drops groups of 2 or fewer. `chg` uses `kept`.

| Step | What changed | raw | kept | chg | pixelmatch | Where (up to 4 boxes) |
| --- | --- | --- | --- | --- | --- | --- |
| 0→1 | Same dashboard | 0 | 0 | 0 | 0 | |
| 1→2 | Dashboard to accounts | 79 | 45 | 0.020 | 2.48% | Nav items, and two spots in the table |
| 2→3 | Search filter "a" | 23 | 10 | 0.004 | 1.09% | Three places in the table, y=220 |
| 3→4 | "a" to "acme" | 1 | 0 | 0 | 0.55% | Dropped (1 cell) |
| 4→5 | Table scrolled 3 rows | 2 | 0 | 0 | 0.49% | Dropped (2 cells) |
| 5→6 | Table to empty form | 35 | 26 | 0.011 | 0.97% | 160×80 over the form |
| 6→7 | Focus ring on email | 2 | 0 | 0 | 0.19% | Dropped (2 cells) |
| 7→8 | Typed "a" | 0 | 0 | 0 | 0.0018% | Under the threshold |
| 8→9 | Full email and name | 12 | 12 | 0.005 | 0.059% | 160×20 on the email, 80×20 on the name |
| 9→10 | Country list opened | 39 | 33 | 0.014 | 0.99% | 160×80 and 160×60 |
| 10→11 | Canada and the terms check | 39 | 33 | 0.014 | 0.81% | Same region |
| 11→12 | Review page | 42 | 36 | 0.016 | 1.07% | Form area, 160×80 |
| 12→13 | Pay modal | 1632 | 1632 | 0.708 | 70.4% | 1260×660 overlay |
| 13→14 | Card number filled | 7 | 7 | 0.003 | 0.030% | 140×20 on the card field |
| 14→15 | Modal to error panel | 1624 | 1621 | 0.704 | 69.2% | 1080×660 |
| 15→16 | Error panel to warning panel | 3 | 0 | 0 | 0.38% | Dropped (groups of ≤2) |
| 16→17 | Warning to spinner | 11 | 9 | 0.004 | 0.34% | 100×60 |
| 17→18 | Spinner 20° to 200° | 1 | 0 | 0 | 0.016% | Dropped (1 cell) |
| 18→19 | Spinner to "Paid" | 12 | 12 | 0.005 | 0.17% | Three small boxes on the message |
| 19→20 | Success, other theme, dashboard | 54 | 46 | 0.020 | 22.5% | Content plus a 80×20 header piece |

The other two themes repeat these shapes. The modal is the only step in this list with `chg` ≥ 0.3. A real navigation is about 2% of cells. I would keep 0.3 as the mark for "most of the page changed" (the overlay). I would not read 0.3 as "the user went to another screen". The timeline should show the share. A page change and a focus ring are both under 0.3, and they are not the same event. The share, plus the boxes, is the difference.

The theme pair (same phase, other header colour) is 7 raw cells and 3 kept, so `chg` is 0.0013, while pixelmatch is 21.1%. Calculated from the CSS, the header Y moves by about 20 (`#1f4e79` vs `#1e3a34`), which is under 24, so most of the chrome never flips a cell. The score says "tiny" for a recolour a person sees at once. It does still say "different" as long as the noise filter is smaller than that group of 3. This is the main limit of one cell-share number.

### Spans

A span is a run of frames whose grid says "same" as the previous frame, using the size-2 noise filter.

| Sequence | Frames | Spans | Bytes of all PNGs | Bytes if one PNG is kept per span | Longest span |
| --- | --- | --- | --- | --- | --- |
| Skin 0, each step plus its caret and its +1s clock | 49 | 13 | 1,072,492 | 297,259 (28%) | 9 |
| All 60 base frames, three themes | 60 | 39 | 1,335,955 | 884,691 (66%) | 3 |

The 21 collapsed base steps are the identical dashboard (3 themes) plus, in each theme, "acme", the scroll, the focus ring, the single letter, the error-to-warning panel, and the spinner. Those are the same misses as the noise filter. The caret frames and the clock frames join the step they belong to, which is what we want.

With "any changed cell" instead of the size-2 filter, the identical dashboard, the single letter, the carets, and the clocks still collapse, and the focus ring, the scroll, and the warning panel each start a new span. I did not rewrite the span counter for that rule. The pair table has the cells, so the count is direct from the table above.

Anchor check (frame 5 still matches frame 1 after a chain of "sames"): NOT RUN as its own pass. The clock from +0s to +8s is still 0 cells, so on this fixture the clock does not drift off the anchor.

## 3. Element pictures, clips, and masks

Playwright 1.65.2. `locator.screenshot` accepts `caret`. It also scrolls the element into view before the shot, which can change the page. `page.screenshot({ clip })` does not scroll. Docs: [page screenshot](https://playwright.dev/docs/api/class-page#page-screenshot), [locator screenshot](https://playwright.dev/docs/api/class-locator#locator-screenshot).

On this page the targets were already in view. Locator crop and clip were the same file (same SHA-256) for the banner, the icon, and the email field.

| Target | Box | Element PNG | Full page PNG | Share |
| --- | --- | --- | --- | --- |
| Error panel, step 15 | 520×67 at (218, 116) | 5,420 | 17,872 | 30% |
| Error icon, step 15 | 28×28 at (236, 129) | 859 | 17,872 | 4.8% |
| Email field, step 9 | 280×34 at (218, 146) | 1,662 | 19,976 | 8.3% |

Masking `#clock` with the default pink `#FF00FF` produced a 17,266 byte PNG against an 17,872 byte full page of the same step. The saving is 606 bytes. The stored picture no longer shows the clock.

I would store the full frame once, and store the boxes from the grid for "where it changed". Store a crop when the question is the control itself (the signal icons in §5.7, or a failure attachment of one field). Take that crop with `clip`, so the page is not scrolled. Do not mask at capture. A mask answers the compare by editing the evidence. The compare-time ignore list (`visual.ignore`) keeps the picture honest. The clock is the example: the grid already ignores it, so a mask is not needed for dedupe.

## 4. Finding a known error picture

Template: the 28×28 red circle with a white cross, cut from a white plate. Also the 520×67 "Something went wrong" panel. Search: normalised correlation on a 4× shrink, then ±4 px at full size, then SSIM of the winner against the template. The design's starting likeness is 0.9.

| Screen | Icon NCC | Icon SSIM | Time | Hit |
| --- | --- | --- | --- | --- |
| Dashboard, no icon | 0.379 | 0.198 | 25 ms | Wrong place (420, 153) |
| Error page, step 15 | 0.9997 | 0.9997 | 22 ms | (236, 129), the DOM box |
| Warning page, step 16 | 0.419 | 0.224 | 22 ms | Not the triangle. At the triangle's box, NCC is 0.314 |
| Success page | 0.419 | 0.224 | 16 ms | No icon there |
| Same icon at 24 px | 0.712 | 0.652 | 22 ms | Near it, under 0.9 |
| Same icon at 36 px | 0.343 | 0.288 | 21 ms | Miss |
| Warning triangle plate | 0.366 | 0.173 | 22 ms | Miss |
| Broken-image plate | 0.388 | 0.166 | 22 ms | Miss |

The panel, same method:

| Screen | NCC | SSIM | Time | Hit |
| --- | --- | --- | --- | --- |
| Dashboard | 0.345 | 0.541 | 215 ms | No |
| Error page | 0.9999 | 0.9999 | 229 ms | (218, 116), the DOM box |
| Warning page | 0.482 | 0.816 | 226 ms | Same coordinates, under 0.9 |

A likeness of 0.9 on NCC accepts the real icon and the real panel, and rejects the warning, the success page, the dashboard, the other glyphs, and the two wrong sizes. SSIM of the warning panel is 0.816 because the layout matches. NCC is what rejects it. Require both, as the design says (correlation, then SSIM on the best places).

Wrong size is the hole. 24 px scores 0.71. One extra scale is another 22 ms for this icon. A scale loop was NOT RUN beyond these two sizes.

OpenCV.js 5.0.0-release.1 (Apache-2.0) loaded in 167 ms. `matchTemplate` (`TM_CCOEFF_NORMED`) found the icon in 28 ms at (236, 129), score 0.9997, and the panel in 20 ms at (218, 116), score 0.9999. On the dashboard the best icon score was 0.404. ORB on the 28×28 icon produced 0 keypoints. The screen produced 500. Feature matching does not see a flat UI glyph. Template matching does.

The wasm file is 13.3 MB and the pure JS search already hits the right pixel in 22 ms (icon) or 229 ms (panel). OpenCV does not earn a dependency. ORB does not answer this question. I would keep a few dozen lines of normalised correlation next to `pixels.ts`, and run it off the test path when a signal asks "is this known error picture on screen".

## 5. Store each picture once

### Inside one launch

Exact hash first, then the grid.

1. Build the grid. If no cell changed against the previous frame, reuse that frame's id and drop the new file. Caret and clock land here.
2. Otherwise SHA-256 the bytes. If that hash is already in the launch, reuse the id. Reshoots land here.
3. Otherwise write `playblocks-results/<launch>/shots/<sha12>.jpg` (or `.png`) and keep the grid.

Do the perceptual step before the have-list. A have-list of hashes still uploads every caret frame, because those bytes differ. The locked rule says those frames are the same picture.

There is no cross-launch pool in the design, and I would not add one. Retention deletes whole launches. A pool would keep a picture alive after its launch is gone.

The dashboard today links each attachment by its file path (`src/dashboard`). The library hashes blobs when a run is imported (`src/records/library.ts`), and the results folder does not. The view the agent and the dashboard share should be the id, resolved to one URL per picture per launch. A repeat step carries the id and `same: true`. It does not carry a second file.

Open question 2: attach a picture to Playwright only when the id is new. Measured reason: 60 of 60 reshoots were the same bytes, and the caret and the clock are the same picture under the grid while being different bytes. Attaching every step uploads duplicates the design has already decided not to keep.

### ReportPortal

ReportPortal's reporting API takes the file bytes in the log. `SaveLogRQ.File` has `name`, `content`, and `contentType`. It has no field for an existing binary id. Creating a log does not accept an attachment id you already uploaded. A later GET can read `/v1/data/{projectKey}/{dataId}`, and that id is server state, not a client input.

Sources:

- [Reporting API](https://reportportal.io/docs/developers-and-api/ReportingDevelopersGuide/) (version 26.1; the path uses the project key).
- [Attachments](https://reportportal.io/docs/developers-and-api/AttachmentsGuide/).
- [SaveLogRQ.File javadoc, client-java 5.4.15](https://www.javadoc.io/static/com.epam.reportportal/client-java/5.4.15/com/epam/ta/reportportal/ws/model/log/SaveLogRQ.File.html).

`@reportportal/agent-js-playwright` (Apache-2.0) reads every attachment body and sends it. `getAttachments` returns `{ name, type, content }` with no hash and no skip. `sendLog` calls `client.sendLog(tempId, { message, level, time }, file)`. The comment about a bulk log request is still a byte upload.

Sources:

- [utils.ts on develop](https://github.com/reportportal/agent-js-playwright/blob/develop/src/utils.ts)
- [reporter.ts on develop](https://github.com/reportportal/agent-js-playwright/blob/develop/src/reporter.ts)
- [README](https://github.com/reportportal/agent-js-playwright)

A log line with no file does not render as an image. So the first time a picture must appear in ReportPortal, the bytes have to go. There is no API to point a second log at that upload. The only saving is to not call `sendLog` with a file on later steps. That is the same rule as the locked design: send the failure picture, and send the picture before it only when it looks different. Dedupe before the agent, because the agent cannot dedupe.

### What a remote machine sends

Per launch, the receiver keeps the set of ids it has. The sender sends the id with every step. It sends the bytes only when the receiver does not have that id. The id is the one from the two-step check above, so a caret frame never becomes a new id and is never uploaded.

The receiver answers with the ids it has. A full-file hash inside the bytes is the check that a transfer landed. The grid stays on the sender. The receiver should not need to decode a JPEG to decide whether it already holds the picture.

## Where this agrees with the earlier research

Agree with `docs/research/agent-logs-and-signals.md` on these points:

- One change number, the share of the screen, rather than pickleball's five weighted measures. The boxes answer "where".
- Exact hash, then a perceptual collapse, then one file per distinct picture in the launch.
- Caret and clock should not produce a new file. At brightness 24 they produce 0 cells, with no noise filter required.
- ReportPortal cannot reuse an uploaded attachment. Dedupe first, then send.
- A crop belongs on a signal (a known icon), and the step log keeps the full frame.

Disagree, on this fixture:

- A noise filter of 2 cells hides the focus ring, a short table scroll, and the change from the error panel to the warning panel. Those are real changes. The caret does not need that filter: it is already 0 cells. I would keep brightness 24 and colour distance 36, and I would not drop 2-cell groups until a real app shows a caret or a cursor that occupies one cell.
- `visual.bigChange` of 0.3 marks the modal (chg 0.71) and does not mark a navigation (chg 0.020). Use it as "most of the page", and show the share itself on the timeline.
- dHash distance 10 does not separate screens that a person would call different. The theme change is distance 0. I would not use it as the cross-run "these runs diverged" test. The sequence of cell-change scores is the fingerprint that actually moves.
- Masking the clock at capture is the wrong layer. Ignore it at compare time.

Open questions this run informs, and does not lock:

- Q1. Prefer PNG for a new file, because size did not improve and the decoder is already in the repo. If the file stays JPEG quality 60, the DC reader is enough and jpeg-js is not. Both statements are for this flat UI. A photo page was not measured.
- Q2. Attach and upload only a new picture id. "New" includes the grid test, not only the hash.
- Q5. Brightness 24 and colour 36 did the caret and clock job. The 2-cell noise cut and the 30% "big change" cut are the two I would revisit on Casita. Noise of 4 cells deleted every theme change here.

## NOT RUN

- Claude's parallel write-up. The file is not in this clone.
- Photo pages, Casita, or any third-party site. The prompt allows local pages. This is a generated UI.
- Full-resolution SSIM.
- A brightness sweep of the hover button below 24.
- JPEG byte-identity for all 99 pairs. One pair matched.
- Anchor-versus-every-frame inside a long span, as a separate loop.
- Template search at scales other than 24, 28, and 36.
- Feature detectors other than ORB.
- A second colour formula (`max(|dCb|, |dCr|)`) beside Euclidean CbCr.

## Cleanup

Scratch `C:\pb\gcc\ai\scratch-A` was deleted after the numbers were written into `A/results/`. It is not in git. Processes this session started, and their end state:

| Pid | What | End state |
| --- | --- | --- |
| 48904 | capture Node, first try | Exited. Playwright's ESM import had no `chromium`. No browser. |
| 16464 | capture Node, second try | Exited. `browser.process` is not a function on Playwright 1.65 `Browser`. No `ms-playwright` Chrome was left in the process list. |
| 6992 | capture Node, successful run | Exited after `browser.close()`. |
| 52888 | Chromium from `launchServer` | Exited after `browserServer.close()`. |
| 75492 | analyze Node, first run | Exited. |
| 78776 | odiff server, first run | Exited when `stop()` ran (code null). |
| 57884 | match Node | Exited. OpenCV wasm was in-process. |
| 81768 | analyze Node, rerun | Exited. |
| 31336 | odiff server, rerun | Exited when `stop()` ran (code null). |

Helper Node processes for one-off number dumps (54904, 15472, 76368, 83664) exited on their own. No process was killed by name.
