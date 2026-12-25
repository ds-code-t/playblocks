# Rerun the screenshot experiments

These scripts are research only. They do not change PlayBlocks. Screenshots stay in a scratch folder and are not committed. `results/summary.json`, `results/pairs.jsonl`, and `results/match.json` are the numbers the report cites.

Engine for the run on 2026-12-06: Grok CLI (Build), model Grok 4.7. Base commit `1bc9a73`.

## Setup

Node 22.18. One browser. The scripts use Playwright's own Chromium.

```powershell
New-Item -ItemType Directory -Force -Path C:\pb\gcc\ai\scratch-A | Out-Null
npm i --prefix C:\pb\gcc\ai\scratch-A playwright@1.65.2 pixelmatch@8.0.0 pngjs@7.0.0 jpeg-js@0.4.4 odiff-bin@4.5.0 @techstark/opencv-js@5.0.0-release.1
npx --prefix C:\pb\gcc\ai\scratch-A playwright install chromium
```

Do not install those packages into the PlayBlocks repo.

Optional: set `PB_SCRATCH` to another folder. The default is `C:\pb\gcc\ai\scratch-A`.

## Run

From the repo root:

```powershell
node docs/review/grok-ai-logs-and-screens-2026-12-06/A/capture.mjs
node docs/review/grok-ai-logs-and-screens-2026-12-06/A/analyze.mjs
node docs/review/grok-ai-logs-and-screens-2026-12-06/A/match.mjs
```

`capture.mjs` serves `page.html` on `127.0.0.1` at a free port, opens headless Chromium at 1280×720, and writes `shots/` plus `manifest.json` under the scratch folder. It records the Node pid and the browser pid in `pids.txt`, then clears that file after `browser.close()`.

On this PC the capture took 9.1 seconds for 303 full-page PNGs. Analyze took about 23 seconds. Match took 1.6 seconds.

## What each script does

- `page.html` is the only page. Sixty steps are 20 phases times 3 header colours. It also draws a clock, a synthetic caret, a hover state, and white plates that hold the error icon and the error panel.
- `lib.mjs` is the pure Node code: PNG decode, SHA-256, dHash, aHash, pHash, Haar wavelet hash, the 64×36 grid, SSIM, and the noise filter.
- `jpegdc.mjs` reads only the DC term of a baseline JPEG.
- `analyze.mjs` scores every pair and writes `results/summary.json` and `results/pairs.jsonl`.
- `match.mjs` searches for the 28×28 icon and the 520×67 panel. It writes `results/match.json`.

## Licences of the scratch packages

Used for the experiment, not proposed as PlayBlocks dependencies.

| Package | Version | Licence |
| --- | --- | --- |
| playwright | 1.65.2 | Apache-2.0 |
| pixelmatch | 8.0.0 | ISC |
| pngjs | 7.0.0 | MIT |
| jpeg-js | 0.4.4 | BSD-3-Clause |
| odiff-bin | 4.5.0 | MIT (ships a native binary) |
| @techstark/opencv-js | 5.0.0-release.1 | Apache-2.0 |
