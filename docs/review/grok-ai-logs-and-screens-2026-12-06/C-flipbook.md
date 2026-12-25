Engine: Grok CLI (Build), model Grok 4.7.

Grok Heavy (the grok.com chat) is not reachable from this run. This is the Grok Build session for C.

Research base: `main` commit `1bc9a73` ("Grok prompt: light ML libraries for Node (session D)"). Branch `review/grok-ai-logs-and-screens-2026-12-06`. Working copy `C:\pb\gcc\ai\C\repo`. Numbers below are from one run at `2026-12-06T20:49:08.625Z` (UTC).

Claude's `docs/research/ai-efficient-logs-deep-research.md` is NOT FOUND on this branch. There is no second-opinion text to line up against. Repo docs win where they already decide something. Open item 16 in `docs/open-items.md` (the video or light-video idea) stays paused. This report does not close it and does not change a locked decision.

## What this is

A flipbook is a view over pictures PlayBlocks already takes. A new frame exists only when the screen looks different. Each frame stays on screen for as long as that state lasted. It is not a second capture pipeline, and it is not a copy of Playwright's trace.

The stored form that fits the repo is a JSON manifest plus the JPEGs already kept once per distinct picture (`docs/research/agent-logs-and-signals.md` section 5.6, and `docs/design.md` "Decisions from the review, part 6"). Animated WebP and APNG are optional exports for a person. An agent does not watch the film. It calls the query tools.

## Fixture

Local page only: `docs/review/grok-ai-logs-and-screens-2026-12-06/C/page.html`, served on `127.0.0.1` with port 0. No login. Viewport 1280×720, `deviceScaleFactor` 1, JPEG quality 60, `scale: 'css'`, `caret: 'initial'`. The page sets `caret-color: transparent` and draws its own 2×18 caret, so a real caret does not blink. The clock is text the script changes. The spinner is a static border, so two spinner steps are the same pixels. A seeded canvas (seed `20261206`) keeps the JPEGs from being tiny flat files.

Checkout: 20 steps, holds sum to 18600 ms. Typing, separate: 12 keystrokes of `411111111111`, 200 ms each.

The grid is the locked rule from section 5.6. 64×36 cells. A cell changes when average luma moves by 24 or more, or either chroma channel moves by 36 or more. A 4-connected group of 1 or 2 cells is dropped. `chg` is the remaining cells divided by 2304. "Same" means nothing remains. The script also counts luma-only (threshold 24, same 2-cell drop). On this fixture the luma-only decision matched the full rule on every step. Chroma did not create or remove a frame.

Pixel dirt is separate: a pixel counts when any RGB channel moves by 24 or more. That box is the one rectangle around every such pixel. Section 5.6 keeps up to four boxes. This run did not split the rectangle. A single rectangle is larger than four boxes when two distant spots change. Those patch sizes are an upper bound.

Encoders differ. Full-frame JPEGs are Playwright's Chromium encoder at quality 60. Crops and WebP stills are sharp 0.34.5 (libjpeg-turbo and libwebp through libvips). Do not treat a crop byte count as the same codec as a Playwright JPEG.

## 1. A very light video

### Formats

Animated WebP is a RIFF file. [RFC 9649](https://www.rfc-editor.org/rfc/rfc9649) (November 2024) gives each frame an `ANMF` chunk. Frame duration is a 24-bit count of milliseconds, so the longest hold is 16777215 ms (about 4.66 hours). Duration 0, and often a duration of 10 ms or less, is up to the reader. Many tools copy GIF and stretch those short frames. Frame X and Y are stored in units of 2 pixels. This muxer writes full-frame replaces: X and Y are 0, width and height are stored minus one, the blend flag is "do not blend", and disposal is "leave the canvas". The animation flag in `VP8X` is the bit RFC 9649 labels A, value `0x02`. Loop count 0 means forever. Each frame's payload is a padded `VP8 ` or `VP8L` chunk, not a raw bitstream. Media type `image/webp`.

[caniuse WebP](https://caniuse.com/webp), data fetched 2026-12-06 from the [feature file](https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webp.json): global support 97.22% + 0.08% = 97.3%. Chrome is `y` from 32 (23–31 are partial, note 2: no animated WebP). Edge is supported from 18. Firefox is `y` from 65. Opera is `y` from 19. Safari 14 through 15.6 is partial with note 3: "full support of WebP, but requires macOS 11 Big Sur or later." Safari is `y` from 16.0. iOS Safari is `y` from 14. The Google [WebP FAQ](https://developers.google.com/speed/webp/faq) lists animation support in Chrome 32+, Edge 18+, Firefox 65+, Opera 19+, and Safari 14+.

APNG is a PNG with `acTL` and `fcTL` chunks. [The PNG specification](https://www.w3.org/TR/png/) defines `delay_num` and `delay_den` as unsigned 16-bit values. With `delay_den` 1000, one frame can hold up to 65.535 seconds. The frames in this run are under that. Where a browser has no APNG, it shows the first frame. [caniuse APNG](https://caniuse.com/apng), fetched 2026-12-06: 97.36%. Chrome 59+, Firefox 3+, Safari 8+, Edge 79+. APNG is lossless, so a photographic screen stays large.

GIF was not encoded. A 256-colour palette cannot hold these screens. It is not a candidate.

Animated AVIF was NOT RUN. This toolchain has no AVIF animation encoder.

Playwright's own video is a continuous WebM. [The video docs](https://playwright.dev/docs/videos) attach it from `recordVideo` on the context. The trace viewer ([docs](https://playwright.dev/docs/trace-viewer)) is a filmstrip of before and after action screenshots inside a zip. That is a different thing from a change-gated film with real holds. The flipbook should link to a trace when one exists, and should not copy it.

### What was encoded

The lossy WebP is 13 independent stills (sharp quality 60) wrapped by the script's RIFF muxer. There is no cross-frame prediction. Playwright's ffmpeg at `C:\Users\Admin\AppData\Local\ms-playwright\ffmpeg-1013\ffmpeg-win64.exe` encodes `png` and `libvpx-vp9` only (inventory taken on this PC during this session). It has no `libwebp`. A change-gated VP9 file was NOT RUN to completion. Two attempts failed: `-safe` is an unrecognized option, and the `concat` filter is absent. The continuous WebM from `recordVideo` is the video baseline that did encode.

APNG is the script's own writer: colour type 6, zlib level 6, `delay_den` 1000. Node's `zlib` is enough. No extra package.

### Sizes, checkout, 18600 ms of holds

| Store | Bytes | Frames or files | Encode |
| --- | ---: | ---: | --- |
| Every step JPEG | 314415 | 20 | shot pass 2283 ms for JPEG, PNG, and boxes |
| Unique JPEG by SHA-256 | 271505 | 17 | hash only |
| Perceptual JPEG + manifest | 202821 + 2849 | 13 | grid in the shot pass |
| Lossy animated WebP, no inter-frame | 90930 | 13 | 434 ms |
| Sum of those still WebPs | 90730 | 13 | included above |
| Lossless animated WebP | 332404 | 13 | 311 ms |
| APNG, zlib level 6 | 552758 | 13 | 96 ms |
| Continuous Playwright WebM | 605402 | one file | wall 19072 ms for 18600 ms of holds |
| VP9 slideshow | NOT RUN |  | concat filter missing |

The mux adds 200 bytes over the still WebPs (90930 − 90730). Animation did not compress the film. The size win over JPEG is the still codec: WebP quality 60 versus JPEG quality 60, about 202821 / 90930 = 2.23 times smaller on the kept frames. That is a real saving for a human export. It is not a reason to make the video the stored record.

APNG is 552758 / 90930 = 6.08 times the lossy WebP, and 552758 / 202821 = 2.73 times the kept JPEGs. Encode was cheap because deflate of these frames is fast. The files are still too big for the default store.

The continuous WebM is 605402 bytes for 18.6 seconds, including the time the screen sat still. The manifest stores that idle time as a number. Perceptual JPEG plus the manifest is 205670 bytes. The WebM is 2.94 times that.

sharp decoded the animated WebP as 13 pages of 1280×720. Mean absolute error per RGB channel against the source PNG, first three kept frames: 0.693, 0.286, 0.735 (0–255 scale). The lossy export is close to the PNG on this page. Lossless WebP (332404) is larger than the kept JPEGs (202821). It does not earn a place here.

### Playback in headless Chromium

Chromium 159.0.8154.6, headless, one `<img>` of 1280×720. A two-frame file: red (220, 30, 30) for 3000 ms, then blue (30, 60, 200) for 500 ms. The script's duration reader returned `[3000, 500]`. sharp reported 2 pages.

Center pixel from a page screenshot:

| Clock | WebP painted | APNG painted |
| --- | --- | --- |
| 400 ms | 221, 30, 31, 255 | 220, 30, 30, 255 |
| 3400 ms | 31, 60, 201, 255 | 30, 60, 200, 255 |

The `<img>` advanced. WebP quality 60 moved the flat colours by a few levels. APNG matched.

`canvas.drawImage` of the same `<img>` stayed on the first frame at both times (WebP 221, 30, 31; APNG 220, 30, 30). A viewer that copies the image into a canvas does not see the current frame. The element itself paints it. Confirmed with a screenshot of the page, not with `getImageData` on a canvas.

`sample-checkout.webp` next to the script is that 13-frame checkout film (90930 bytes).

### What the perceptual rule kept

Thirteen frames. Durations in ms: 3600, 1000, 1000, 800, 1000, 1400, 1500, 800, 2400, 2300, 1000, 800, 1000. They sum to 18600.

The first frame holds 3600 ms and covers five steps: home, clock, caret on, caret off, and the search text "mug".

| Step | What changed in pixels | Cells kept | Same as kept frame | JPEG crop of the dirty box |
| --- | --- | ---: | --- | ---: |
| clock | 62 px, box 8×9 | 0 | yes | 326 |
| caret on | 36 px, box 2×18 | 0 | yes | 268 |
| caret off | 36 px, box 2×18 | 0 | yes | 324 |
| search text "mug" | 530 px, box 97×13 | 0 | yes | 516 |
| name "Ava" | 146 px, box 26×11, 1 cell before the drop | 0 | yes | 504 |
| error banner | 13259 px, 38 cells, chg 0.0165 | 38 | no | 8680 |
| red icon 48×48 | 1805 px, 7 cells, chg 0.003 | 7 | no | 857 |
| modal open | chg 0.8941 | 2060 | no | 14742 |

The clock and the 2×18 caret behave as section 5.6 describes. Zero cells move by the threshold. I agree with that part of the research.

The same rule also drops text a person can read. "mug" changed 530 pixels and 0 cells. "Ava" changed 1 cell, and the 2-cell noise drop removed it. The 12-keystroke card sequence is one perceptual frame. Each new character changed 27 to 38 pixels, in a box about 5×11 or 6×11, and 0 cells. Twelve JPEGs are 175586 bytes. The one kept JPEG is 14306 bytes. A crop of each new character is 325 to 335 bytes, 3632 bytes for the eleven characters after the first, 17938 bytes if the first full JPEG is kept as well.

Exact JPEG identity is weaker than the grid, and it already removes some of this. SHA-256 of the JPEG bytes left 17 files (271505 bytes) from 20 shots. The caret-off JPEG matches the clock JPEG (`74182f31bd28`). The second spinner matches the first (`4ab6f0c08807`, 0 changed pixels). The modal-closed JPEG matches the success-clock JPEG (`99c05b59e834`). Quality 60 erased the 2×18 caret on the way back to the clock frame. The caret-on JPEG is a different file (18297 bytes) and the grid still drops it.

Page changes stayed under the default `visual.bigChange` of 0.3. Results chg 0.0777, detail 0.0864, cart 0.1029. The header stayed, so most of the screen did not change. Only the modal crossed 0.3 (0.8941, both open and close). That is an observation about this fixture. It is not a proposal to change the default.

Typing crops are the one place a pixel patch is much smaller than full frames (17938 versus 175586). On navigations the single dirty rectangle is often most of the content column. The toast changed 5190 pixels (chg 0.0087) inside a 1105×681 rectangle, and the crop was 16387 bytes against a 20904 byte JPEG. Two distant edits (toast and cart count) blow the rectangle up. Four boxes, as section 5.6 already describes, would be the shape to measure next. NOT RUN: a four-box patch.

A patch chain is a poor way to answer "what was on screen at step 12". Step 12 needs the frame decoded from every earlier crop. The kept JPEG is already the full picture. I would store one JPEG per perceptual frame. A crop export can exist beside it for a human who wants every keystroke. It should not be the record.

The light video follows "same". It will not show character-by-character typing, a one-second clock tick, a 2×18 caret, the word "mug", or the name "Ava". The snapshot's text and field values answer those. `visual.keepExact` and `shots.get` remain the way to force the exact JPEG. I agree with section 5.6 that the caret and the clock are not a new picture. The measured limit is that short text falls through the same hole.

## 2. A flipbook of the composite snapshot

Practical. The picture stays the untouched screenshot. Boxes stay data drawn on top, which is what `viewerHtml` in `src/snapshot/viewer.ts` already does for one still: the screenshot is not modified, and a click on a box can show the element's name. Baking the boxes into the pixels made a second JPEG set of 428032 bytes, against 314415 bytes of clean JPEGs. Unique box lists were 10 files, 4030 bytes. All 20 lists were 7955 bytes. The baked set is larger, and the boxes can no longer be turned off or clicked.

The manifest for this checkout is 2849 bytes. It names each kept frame, the step it starts on, and the duration, then one row per step with time, frame id, `chg`, and box-list id. Adding the unique box JSON gives 2849 + 4030 = 6879 bytes beside the 202821 bytes of JPEGs.

A viewer plays it like this. Load the manifest. Show frame `id` as an `<img>` of the JPEG already stored for that id. Leave it up for `durationMs`. Draw the box list for the step under the playhead as HTML on top of the image, in the same CSS pixels as the screenshot (`data-pb-box` in the real snapshot; this fixture used `getBoundingClientRect`). A scrubber seeks by summing durations. Seeking does not decode a chain. Pause on a step index. The dashboard already has a still viewer. The flipbook adds a playhead and a list of frame ids.

This fixture's box list is not the snapshot engine. It collects `a`, `button`, `input`, `h1`, `h2`, `label`, and `[role=alert]`. Names are the accessible name, not the typed value. The real snapshot keeps typed values and walks the captured tree (`docs/design.md`, "Composite snapshots"). NOT RUN: passing these screenshots through `src/snapshot`. The query demo below uses the fixture list.

### What an agent asks

No image in the answer. The film is for a person.

Measured answers from the checkout rows:

- "What was on screen at step 12?" Step 12, name `error`, t = 8800 ms, frame `b0569f94153c`, hold 1500 ms. The fixture list is 275 characters of `role "name" x,y,w,h` lines, plus a 53-character head, 328 characters together. It includes `alert "Something went wrong"` at 24,123,1232×48 and `button "Pay now"`.
- "When did Pay now first appear?" Step 10, `form`, t = 7400 ms, frame `484674f2777d`, box 24,270, 87×36.
- "When did Something went wrong first appear?" Step 12, t = 8800 ms, the alert box above.
- "When did the error icon appear?" The pixels became a new frame at step 20 (7 cells, chg 0.003, frame `e055f1366b8f`). The fixture list does not include that `div`, so a name search for "Error" returned nothing. The film shows it. The text query does not, until the box list includes that node. The real tree should. This run did not prove that.

The 20-step timeline, one line per step with id, hold, `chg`, and the same-flag, is 1175 characters.

Inference, not a measurement of a tokenizer: at about 4 characters per token, step 12 is about 80 tokens and the timeline is about 300 tokens.

Proposed tools, fitted to section 5.8. No video tool.

| Tool | Input | Output | Budget |
| --- | --- | --- | --- |
| `shots.timeline` | `run` | Per step: picture id, `chg`, `big`, repeats collapsed. Already proposed. | 1500 characters. No image. |
| `shots.at` | `run`, and `step` or `time` | Frame id, t0, t1, `chg`, element lines (role, name, box). | 2000 characters. No image. Step 12 used 328. |
| `shots.find` | `run`, `role`, `name` | First and last step, time, box, frame id. | 800 characters. |
| `shots.get` | `ref`, `as` | Already proposed. `meta` or `thumb` by default. `image` or `crop` only when the text answer is not enough. | Thumb, not the full JPEG, unless asked. |

`shots.diff` stays as proposed: change share and up to four boxes, no image.

An agent that wants the card number reads the snapshot value. It does not step through twelve pictures. The flipbook's job is to show a person the states the grid kept, for the time they lasted.

## 3. ReportPortal and the dashboard

### Dashboard

The dashboard is a static site. The player can be a page next to `viewerHtml`: the same untouched JPEG, the same HTML boxes, plus the manifest's playhead. Frame files are the JPEGs section 5.6 already stores once per launch (`shots/<sha12>.jpg`). The manifest and the box lists are small JSON. Nothing is re-encoded for playback. A step bar highlights the step whose interval contains the playhead. Turning boxes off is the control the still viewer already implies.

Work stays off the test. Section 5.6 puts the grid and the score in the reporter, after the attempt, or in the remote uploader. The flipbook reads that output. It does not take another screenshot.

### ReportPortal

The official Playwright agent is [agent-js-playwright](https://github.com/reportportal/agent-js-playwright) (Apache-2.0). The batch log API takes the file bytes in the same request. [The reporting guide](https://github.com/reportportal/docs/blob/develop/docs/developers-guides/ReportingDevelopersGuide.md) shows `file.name`, `file.content`, and `file.contentType` on the save-log body. There is no field for an id of a binary already stored. [Issue 1176](https://github.com/reportportal/reportportal/issues/1176) records the service side: stored files are renamed on purpose, and the service does not query the database to dedupe, because that lookup would sit in front of the transfer. The [attachments guide](https://reportportal.io/docs/developers-and-api/AttachmentsGuide/) shows JavaScript agents sending the file with the log.

So ReportPortal will not reuse an upload by id. A remote machine should still send each distinct JPEG once to PlayBlocks. It should not expect ReportPortal to do that dedupe. Sending the film as N attachments uploads N bodies.

The locked ReportPortal rule (`docs/design.md`, part 6) is: nothing for a passing step; on failure, the picture after the failure, plus the previous step only when it looks different. A full-test film is the "every step" choice, not the default.

What can play inside ReportPortal without a custom page: one `<img>`. This session showed headless Chromium animates `image/webp` and APNG in an `<img>`. NOT confirmed: that the current ReportPortal log view uses an `<img>` for those types. If it only offers a download, the file is still one attachment. An HTML player uploaded as an attachment is a script in their UI. Do not do that.

Recommendation for the default failure policy: attach at most two pictures, or one animated WebP of those two frames when they differ, with the real holds. Build that file only for the failed test. Keep the manifest and the JPEGs inside PlayBlocks, where the dashboard and the MCP tools read them. Do not attach the continuous WebM as the flipbook. Playwright's video upload is a different switch and a different file.

A remote runner sends the record, the manifest, and each JPEG whose id the receiver does not have. That is the section 5.6 rule. The flipbook adds no second upload set.

## Libraries

No new PlayBlocks runtime dependency.

| Piece | Licence | Use |
| --- | --- | --- |
| sharp 0.34.5, experiment only | Apache-2.0 ([licence](https://github.com/lovell/sharp/blob/main/LICENSE)) | Still WebP and crops. Links libvips. |
| libvips | LGPL-2.1-or-later ([COPYING](https://github.com/libvips/libvips/blob/master/COPYING)) | Flagged. Not a PlayBlocks dependency. |
| libwebp | BSD-3-Clause ([COPYING](https://github.com/webmproject/libwebp/blob/main/COPYING)) | The codec behind the WebP stills. Not shipped here. Playwright's ffmpeg does not include it. |
| Playwright ffmpeg-1013 | LGPL-2.1 text in that install's `COPYING.LGPLv2.1` | Already downloaded for Playwright video. Flagged. Not a new package. Cannot mux this film. |
| Node `zlib` | Node itself | APNG experiment only. |

GPL, AGPL, SSPL, and BUSL: none proposed.

## What not to adopt

- APNG as the store or the usual export. Measured 552758 bytes against 90930 for the lossy WebP and 202821 for the kept JPEGs.
- An animated file as the source of truth. The mux did not beat the sum of the stills (200 bytes of wrapper). Seeking and "what was on screen at step 12" want a frame id, which the manifest already has.
- Baked-in boxes. Measured 428032 bytes of overlay JPEGs against 4030 bytes of unique box JSON.
- A patch chain as the stored form. The typing crops are small (3632 bytes). Random access and the locked "same" rule both argue for one JPEG per kept state.
- Continuous WebM as the light video. Measured 605402 bytes, and idle time is paid for in the file.
- sharp, libvips, or a new ffmpeg as a runtime dependency.
- A video MCP tool. The text tools answer the questions. `shots.get` already covers the rare picture.

## Open points for the summary session

These are notes for the later summary. They are not questions sent to Dan.

- Open item 16 stays paused. The practical view is the manifest plus the existing viewer. A full-test film in ReportPortal would go past the locked failure rule.
- The 2-cell rule hides "mug", "Ava", and card keystrokes on this page, not only the caret and the clock. The snapshot text is the record of that. `visual.keepExact` is the escape hatch for pixels.
- ReportPortal UI playback of `image/webp` was not confirmed in their frontend.
- Four-box patches were NOT RUN. Animated AVIF was NOT RUN. A VP9 slideshow was NOT RUN (ffmpeg has no concat filter and rejects `-safe`).
- On this fixture only the modal reached `chg` 0.3. Content navigations were about 0.08 to 0.10.

## How to rerun

See `docs/review/grok-ai-logs-and-screens-2026-12-06/C/README.md`. From the repo root, after installing playwright 1.65.2 and sharp 0.34.5 under `C:\pb\gcc\ai\scratch-C`:

```
node docs/review/grok-ai-logs-and-screens-2026-12-06/C/run.mjs
```

Raw rows, durations, and the playback pixels are in `C/results.json` (39187 bytes). The sample film is `C/sample-checkout.webp` (90930 bytes).

## Cleanup

Scratch `C:\pb\gcc\ai\scratch-C` is deleted at the end of this session, after `results.json` and `sample-checkout.webp` were copied into `C/`. The shared Playwright browser cache under `%LOCALAPPDATA%\ms-playwright` was left in place.

Pids this session started. All were dead when checked with `process.kill(pid, 0)` after the runs. None were killed by name.

First attempt, crashed on `browser.process` before any measurement. Stopped by pid in the earlier part of this session: node 18860, chrome-headless-shell 12584, 37684, 54740.

Second attempt, completed, no VP9 slideshow yet: node 39764, ffmpeg 51368. `browser.close()` ran. The Chromium pid was not on `browser.process` (in-process Playwright has no such method).

Third attempt, the numbers in this report: node 13540. Children recorded from Win32: chrome-headless-shell 18364, 55264, 40280; powershell 80824 (the pid query); ffmpeg 80672. `killedAfterClose` was empty. `browser.close()` had already reaped the browser. ffmpeg had exited on the concat error.

Checked dead: 18860, 12584, 37684, 54740, 39764, 51368, 13540, 18364, 80824, 55264, 40280, 80672.
