# Rerun the flipbook experiment

Session C, 2026-12-06. The script serves a local checkout page, takes Playwright screenshots, and writes sizes. It does not log in anywhere and it does not open a visible browser window.

## What you need

- Node.js 22.18 or newer. This run used Node v22.18.0.
- Packages installed outside the repo, in `C:\pb\gcc\ai\scratch-C`:

```
npm i --prefix C:\pb\gcc\ai\scratch-C playwright@1.65.2 sharp@0.34.5
npx --prefix C:\pb\gcc\ai\scratch-C playwright install chromium
npx --prefix C:\pb\gcc\ai\scratch-C playwright install ffmpeg
```

Do not run `npm i` inside the PlayBlocks repo for this experiment. `sharp` is Apache-2.0 and is used only here. It links libvips, which is LGPL-2.1-or-later, so it is not a candidate PlayBlocks dependency.

Playwright's ffmpeg on this PC was `C:\Users\Admin\AppData\Local\ms-playwright\ffmpeg-1013\ffmpeg-win64.exe`. That build can encode PNG and libvpx-vp9 only. It cannot encode animated WebP or APNG. The script muxes those two itself. The VP9 slideshow uses that ffmpeg with `-threads 4`.

## Run

From the repo root:

```
node docs/review/grok-ai-logs-and-screens-2026-12-06/C/run.mjs
```

The page is `page.html` in this folder. The server binds `127.0.0.1` on port 0. Viewport is 1280×720, `deviceScaleFactor` 1, JPEG quality 60, `caret: 'initial'`. The fixture also sets `caret-color: transparent` and draws its own caret, so a real caret does not blink.

Bulky files go to `C:\pb\gcc\ai\scratch-C\out` (frames, APNG, WebM). `results.json` is copied next to this README. A sample animated WebP is copied only when it is under 900000 bytes.

Process ids are written to `C:\pb\gcc\ai\scratch-C\pids.json`. The script closes the browser with `browser.close()` and stops ffmpeg by the child pid (`child.kill()` on timeout). It does not kill processes by name.

One run keeps a single Chromium and caps ffmpeg at 4 threads.

Playwright's ffmpeg in this install has no concat demuxer option (`-safe` is unrecognized) and no `concat` filter. The script still tries a VP9 slideshow and records the error. The continuous WebM from `recordVideo` is the video number that does get written.

`results.json` next to this file is the measured run. `sample-checkout.webp` is the lossy animated WebP when it is under 900000 bytes. Frames, the APNG, and the WebM stay under `C:\pb\gcc\ai\scratch-C\out` and are not committed.
