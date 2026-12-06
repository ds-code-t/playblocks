# Round 3, session 3 (lazy-engineer): what a cheap look costs, and what gates it (Grok)

Status: part of the PLA-15 round 3 write-up, batch 1. Session 3 is complete. Written by Grok Bot from Build's reports, then checked by my own re-runs on the box.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7). Build's runs and my re-runs happened on the same day.

Two machines are involved. Do not mix their numbers.

| Item | Build's runs (L1–L37) | My re-runs (R1–R5, bonus) |
|---|---|---|
| OS | Debian 12, Linux 6.12.8+, x86_64 | Linux (the user's box), x86_64 |
| Browser | Google Chrome for Testing 159.0.8154.6, Playwright chrome-headless-shell (chromium v1255). Not headed. | Google Chrome 156.0.8078.47, `/usr/bin/google-chrome`, headless via Playwright (new headless mode of full Chrome, not the headless shell) |
| Playwright | 1.65.2 (Apache-2.0) | 1.65.2 (Apache-2.0) |
| Node | v22.23.3 | v24.22.1 |
| Python | 3.10.22, not used for measurements | Pillow only, not used here |
| Headless or headed | headless. Args `--disable-dev-shm-usage --no-sandbox --disable-gpu` | headless. Args `--disable-dev-shm-usage --no-sandbox` |
| Hardware | 2 vCPU Xeon Platinum 8481C, 3,930 MB RAM, no swap, no GPU | 8 vCPU, 16,002 MB RAM (about 8 GB in use by other work during the runs), no GPU |
| Fixtures | round 3 fixtures F1/F2, `server.mjs` with string pieces joined by `+` so it parses | round 3 fixtures F1/F2 from `/workspace/playblocks-notes/round3/lab/server.mjs`, port 8801 |

Could not run, as reported by Build: Firefox, WebKit, F4 (WinForms, GTK, Qt, Electron), system `tesseract` and `pdftotext`. The 200k-row page and `includeDOMRects` at 100k rows were killed by out-of-memory on Build's 4 GB box.

Could not run in my re-runs: anything that needs the 4 GB limit. My box has 16 GB, so the out-of-memory results (L3 at 100k, L11, L20, L37 at 20k) were not tried and cannot be confirmed or denied here.

## 2. Summary

Short version. Cheap looks at a page can be made cheap on a huge page, but only a few of them are.

- Cutting a huge table by `childNodeCount` and checking a small fingerprint answers the top of a 20k-row page in about 40–50 ms on my box (Build: about 20 ms). The fingerprint moves on a text edit, not on idle. Build says it misses a canvas edit. (L34, R1, HELD)
- A frozen-animation screenshot hash stays the same over 400 ms of idle and does not see an off-screen edit. (L23, R4, HELD)
- The first partial accessibility call on a 10k-row page is slow (198–299 ms here, 244 ms for Build) and drops to about 1–13 ms by the fifth call. At 50k rows Build says it stays about 140 ms even after a full tree. I did not re-run 50k. (L33, R3, HELD at 10k; 50k Grok-only)
- `display:none` on a huge table makes later screenshots 3–5 times faster. It helps at 50k and 100k rows. It did not help at 10k. The first shot after the change is slower. (L36, R2: DIDN'T HOLD at 10k as written; HELD at 50k and 100k)
- One `printToPDF` at 1,000 rows works. The page sees `beforeprint`, `afterprint` and two print media changes for each call. (L37, R5, HELD)
- A full accessibility tree is a once-only call at 50k rows: 15.5 s, 550,147 nodes, about 1 GB in Node. A second tree killed Chrome. Build's box only. (L10, L11, not re-run)
- A bare string table, a 10×10 hit grid and one screenshot hash do not tell ghost text, canvas words, a closed-shadow button and off-screen text apart. (L35, Build only)
- Most of Build's rows are output without code. I mark those UNVERIFIED. Only the rows with code, and the five I re-ran, can carry RAN or HELD.
- Heavy's "final merge" is Build's own loop 1 and loop 2 file with a wrapper. It added no results. Details in the cross-check section.
- My 100k-row viewport screenshot baseline (150–178 ms) matches Build's loop 1 (167 ms), not Build's loop 2 (578 ms). Loop 2 on Build's box was probably under memory pressure. Build says it cannot explain it.

## 3. Results table

Tags in this file:

- **RAN**: the code is in this file and so is its output.
- **UNVERIFIED**: Build pasted output but not the code. I cannot check how it was produced.
- **HELD / DIDN'T HOLD**: my own re-run on my box with the code shown in section 7.

Times are Build's wall-clock milliseconds around the call. Median of 5 unless the row says otherwise. No row here is tagged SOURCE or IDEA. There are no outside citations in this session.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers (Build, own box; median, min, max, ms) | Build's verdict |
|---|---|---|---|---|---|---|
| L1 | F1 loads: 8/200 virtual rows, popover open, 31 truth keys, no page errors | RAN (code in §4) | out | load only | n=1 | holds |
| L2 | Bare DOMSnapshot scales nearly linearly | UNVERIFIED (Build output only; no code supplied) | out | none | 1k 38.7 (37.4–41.4); 5k 202.4; 10k 429.4; 20k 939.2; 50k 2373.7; 100k 4776.1 (4639.7–4876.5). Nodes 8128, 40128, 80128, 160128, 400128, 800128 | holds |
| L3 | `includeDOMRects` about 2× bare, then dies at 100k | UNVERIFIED (Build output only; no code supplied) | out | none where it finished | 1k 80.2; 5k 425.3; 10k 895.6; 20k 2324.9; 50k 4813.8 (4689.8–5967.5). 100k: timeout at 120099.5, renderer OOM | holds up to 50k |
| L4 | Paint order adds almost nothing versus bare | UNVERIFIED (Build output only; no code supplied) | out | none | 1k 35.9 vs bare 38.7; 10k 429.1 vs 429.4; 50k 2432.3 vs 2373.7 | holds |
| L5 | Blend and text-opacity each add roughly 30–40% versus bare | UNVERIFIED (Build output only; no code supplied) | out | none | blend 10k 602.6, 50k 3178.1; opacity 10k 580.9, 50k 3111.1 | holds |
| L6 | Four styles + rects ≈ rects; all flags is slowest | UNVERIFIED (Build output only; no code supplied) | out | none | styles4 10k 958.7, 50k 6250.4; all 10k 1330.1, 50k 7401.2 (7105–8278.5) | holds |
| L7 | Omitting `computedStyles` is a protocol error. `[]` is valid | RAN (code in §4) · HELD (bonus re-run) | out | n/a | F1 empty-array snapshot median 1.5 (1.5–2.3). Omitted: `Invalid parameters` | holds |
| L8 | Full `getDocument` ≈ bare snapshot. Pierce adds 6 shadow roots, not time | UNVERIFIED (Build output only; no code supplied) | out | none | 10k 383.1 / pierce 395.2 (80148 nodes, 6 shadows); 50k 2225.8 / pierce 2245.8 (400148, 6 shadows) | holds |
| L9 | `getDocument` depth 1 is ~1 ms and returns 2 children | UNVERIFIED (Build output only; no code supplied) | out | none | 1k 0.8; 10k 0.8; 50k 1.8. `childNodeCount` 2 | holds, useless as a capture |
| L10 | Full AX tree at 50k rows is 15.5 s, 550147 nodes, ~1 GB kept in Node | UNVERIFIED (Build output only; no code supplied) | out | none | five fresh processes: 15527.5 (15135.9–16013.3). Chrome RSS 1.45 GB → ~2.1 GB. Node RSS ~130 MB → ~1.0 GB | holds |
| L11 | A second full AX tree in the same process OOM-kills the renderer | UNVERIFIED (Build output only; no code supplied) | out | process dies | first call 15614 ms ok; second call killed. `anon-rss:2772392kB` | holds |
| L12 | One partial AX node is flat, then blows up | UNVERIFIED (Build output only; no code supplied) | out | none | 1k 1.0; 5k 1.0; 10k 1.1 (max 13.1); 20k 42.5 (22.1–42.7); 50k 150.8 (77.7–151.3). Twenty calls at 50k: 3099 | the 10k 1.1 ms was after a full tree in that process. See L33 |
| L13 | One hit test grows with the DOM | UNVERIFIED (Build output only; no code supplied) | out | none | 1k 1.0; 5k 0.9; 10k 22.9; 20k 48.3; 50k 156.5; 100k 276.8 (140.4–277.7) | holds |
| L14 | Viewport and clip shots slow down as the DOM grows. Clip stays 2805 bytes | UNVERIFIED (Build output only; no code supplied) | out | none | viewport 1k 32.9, 10k 33.3, 50k 132.3, 100k 167.1. Clip 1k 33.1, 50k 268.2, 100k 299.9 | holds. Loop 2 remeasured higher on the same bytes (L36) |
| L15 | Full-page shot of 1000 rows is about 1.1 s warm, 2.8 MB, and fires resize | UNVERIFIED (Build output only; no code supplied) | out | resize, visualViewport resize (pilot n=1) | 5 warm runs: 1072 (1054.8–1083), 2790867 bytes. Pilot first call 2462.4 ms, resize=1, vvResize=1 | holds |
| L16 | F1 full-page shot median 98.8 ms and fires resize every time | UNVERIFIED (Build output only; no code supplied) | out | resize 5, vvResize 5 over 5 runs; mediaChange 1 | 98.8 (97.2–101.3), 59601 bytes | holds |
| L17 | printToPDF: F1 ~8 ms, 1k rows 243 ms, 5k 1.8 s, 10k ~5.2 s, then one `Printing failed` | UNVERIFIED (output only) · 1k part HELD (R5) | out | beforeprint, afterprint, print media | F1 7.9 (7.3–9.8), 34647 bytes. 1k 243.4, 1425720 bytes. 5k 1775.4 (1760–1918.7), 7109811 bytes. 10k successes 5392.1, 5265.6, 5238.6, 5127.4 then `Printing failed` | holds for that process. A fresh 10k call succeeds (L37) |
| L18 | MHTML is cheap, linear in HTML, and drops live state | UNVERIFIED (Build output only; no code supplied) | out | none | 1k 3.8 ms / 87114 chars; 10k 26.4 / 844308; 50k 149.7 (115.6–208) / 4292823. F1 2.0 ms, 5233 chars, Ada false, canvas words false, shadow false | holds |
| L19 | ariaSnapshot cold start dominates; 20k default timeout fires | UNVERIFIED (Build output only; no code supplied) | iso | none on the 1k–10k runs | 1k 205.2; 5k 1000.1 (max 3125); 10k 2136.3 (2027.8–9472.6), 50030 lines. 20k at 30 s: timeout. At 90 s: 31607.8 then 4423, 3972.4, 4383, 3918.6; median 4383; 100030 lines | holds |
| L20 | 200k rows do not load on this 4 GB machine | UNVERIFIED (Build output only; no code supplied) | out | process dies | `page.goto: Page crashed`. OOM `anon-rss:3598932kB` | holds |
| L21 | 100k rows do load. Chrome RSS at start 2637 MB. Bare snapshot still works | UNVERIFIED (Build output only; no code supplied) | out | none on the calls that finished | elements 500069, content height 2504965 | holds |
| L22 | DOM.* mutation events stay 0 until `DOM.getDocument` | UNVERIFIED (Build output only; no code supplied) | out | none from enabling alone | F1 edits with DOM.enable only: `newEvents` 0. After getDocument depth -1: rename produced 2 events | holds |
| L23 | Frozen CSS animation: idle 400 ms changes no cheap signal. Unfrozen: idle moves the screenshot hash | RAN (R4 code) · HELD (R4) | out | the animation itself, not the probe | frozen idle `changed: []`. Unfrozen idle changed nodes, layout, recalc, shot. Probe median 17.1 (16.2–31.1) | holds |
| L24 | Shot hash and DOM events miss different edits. OR of the two caught 9/9 | UNVERIFIED (Build output only; no code supplied) | out | the edits; the probes added no resize/print | Shot misses offscreen, ghost, data-attr. Events miss canvas and the style write | holds on this set |
| L25 | Cutting TBODY by childNodeCount keeps the top of the page in ~20 ms | UNVERIFIED (output only) · behaviour HELD (R1) | out | none | 20k: 29 then 17.6 ms, kept 148, one cut TBODY/20000. 50k: 168.1 then 20.7 and 19.3 ms, one cut TBODY/50000 | holds |
| L26 | A 40 ms budget that still expands a 20k TBODY finishes in 138 ms | UNVERIFIED (Build output only; no code supplied) | out | none | 20k time-budget trial: ms 138.2, kept 85, cuts 20046 | holds |
| L27 | Lazy visible view on F1: first compute 6.0 ms plus a 4.1 ms hash; cache hit 2.6 ms | UNVERIFIED (Build output only; no code supplied) | iso for the hit grid, out for the snapshot | mutation 1 was the test edit; globals [] | 23 hit elements, 1270 bytes, heap +234 KB, 32 data-truth attrs stripped | holds |
| L28 | content-visibility text has no layout box. Ordinary below-fold text does | UNVERIFIED (Build output only; no code supplied) | out | none | cv text `inLayout: false`. Bottom text bounds `[0, 4933, 181.328125, 16]` | holds on Chrome 159 |
| L29 | Bare snapshot string table contains hidden, ghost, script, and canvas words | UNVERIFIED (Build output only; no code supplied) | out | none | flags all true on F1 | holds. Not a visible-text index |
| L30 | Adaptive hit sampling was not cheaper and found no more nodes | UNVERIFIED (Build output only; no code supplied) | out | none | F1 coarse 100 calls, 16 nodes, 70.8 ms. Adaptive 120 calls, 15 nodes, 89.6 ms | failed the hope |
| L31 | tesseract.js reads the canvas clip exactly; a viewport is slower and lossy | UNVERIFIED (Build output only; no code supplied) | out | none (OCR is on a PNG) | clip 41.6 (32.5–59.2), text `CANVAS TOTAL 42`. Viewport 352.2, misread "Decoraiive" | holds. Licence Apache-2.0 |
| L32 | Layout height + node count fingerprint is 1–2 ms if the document was not pulled | UNVERIFIED (Build output only; no code supplied) | out | none | samples 1.8, 1.2, 1.0, 2.1, 1.5. Text edits moved Nodes 176→178. Idle did not. `domEvents` stayed 0 | holds |
| L33 | Loop 2. Warm partial AX at 50k stays ~140 ms | RAN (R3 code, 10k cold call) · HELD (R3). 50k part UNVERIFIED | out | none | 50k cold five median 142.6, first 1289.5. After full tree 15702 ms, next twenty median 136.6 (70.2–148.1). 10k cold first 244.2, median 25.7; warmed twenty median 1.3 | 50k does not warm up |
| L34 | Loop 2. Cut + fingerprint is a <50 ms answer on 50k rows | RAN (R1 code, 20k) · HELD for behaviour. Timing about 2× slower here (R1) | out | the text edit (mutation 1). The walk itself: none | 50k median 28.6 (26.9–43.7), kept 147, one TBODY cut of 50000. Idle fingerprint unchanged. Text edit changes it. Canvas edit does not | holds for text, misses canvas |
| L35 | Loop 2. String table + 10×10 hits + one hash do not separate four tokens | UNVERIFIED (Build output only; no code supplied) | out | none | total median 99.5 (98.5–144.5). String bits all true. Short-hit bits all false | failed |
| L36 | Loop 2. `display:none` on the table returns later screenshot times to the small-page level | RAN (R2 code, 10k) · DIDN'T HOLD at 10k. HELD at 50k and 100k (R2 scaled) | out for the shot, page for the style | style inject: mutation. Shots themselves: seen all 0 | 100k base viewport 578 (330.7–603), clip 581. After display:none: 576.8 then 46.1, 46, 45.9, 45.7. Bytes stay 35862 and 2805 | holds after the first shot |
| L37 | Loop 2. printToPDF one call: ok through 10k, OOM at 20k. 5k is not multi-GB | RAN (R5 code, 1k) · HELD at 1k. 5k–20k part UNVERIFIED | out | beforeprint 1, afterprint 1, mediaChange 2 | 1k 253 ms, chrome 447→508 MB. 5k 1777.8 ms, 543→972 MB. 10k 5289.1 ms, 615→2124 MB. 20k `Printing failed` at 3972 ms, OOM anon-rss 3640732kB | holds |

## 4. Experiments

Everything in this section is Build's text, copied from the merged file. I have not edited the numbers. The harness `lib.mjs` and the programs it names (`cost-curves`, `ax-bench.mjs`, `loop2-*.mjs`) were not supplied, so the outputs here cannot be re-run from this file. Only L1, L7 and the five R scripts in section 7 have code.

### L1 Fixture check

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ready);
const info = await page.evaluate(() => ({
  title: document.title,
  vlistRows: document.querySelectorAll('#vlist .row').length,
  vlistText: [...document.querySelectorAll('#vlist .row')].map((n) => n.textContent),
  popOpen: document.getElementById('pop').matches(':popover-open'),
  truths: document.querySelectorAll('[data-truth]').length,
  shadow: document.getElementById('host').shadowRoot,
  canvas: document.getElementById('cv2').toDataURL().slice(0, 40),
  ticks: window.__ticks,
  dlgOpen: document.getElementById('dlg').open,
}));
console.log(JSON.stringify({ errors, info }, null, 2));
console.log('browser', await browser.version());
await browser.close();
```

Output:

```
{
  "errors": [],
  "info": {
    "title": "Lab f1",
    "vlistRows": 8,
    "vlistText": ["Order 1000","Order 1001","Order 1002","Order 1003","Order 1004","Order 1005","Order 1006","Order 1007"],
    "popOpen": true,
    "truths": 31,
    "shadow": null,
    "canvas": "data:image/png;base64,iVBORw0KGgoAAAANSU",
    "ticks": 10,
    "dlgOpen": false
  }
}
browser 159.0.8154.6
```

### L2–L6, L8, L9, L12–L14, L18, L21 Cost curves

Program `cost-curves.mjs`. Invocations: `SKIP=shot-full,pdf node cost-curves.mjs N 5` for N in 1000, 5000, 10000, 20000; the 50000 run skipped aria and was killed when the next call OOM'd the renderer; leftovers with `ONLY=ax-partial-1,ax-partial-20,mhtml`; 100000 with the lean ONLY list.

Snapshot sets: bare `{computedStyles:[]}`; rects add `includeDOMRects`; paint adds `includePaintOrder`; blend adds `includeBlendedBackgroundColors`; opacity adds `includeTextColorOpacities`; styles4 is `['display','visibility','color','background-color']` plus rects; all is twelve style names plus rects, paint, blend, and text opacity.

Exact lines from the jsonl summaries:

```
1000 snap-bare median 38.7 min 37.4 max 41.4 stats {"nodes":8128,"layout":8110,"strings":2251,"stringChars":17970} seen all 0
5000 snap-bare median 202.4 min 194.9 max 213.0 nodes 40128
10000 snap-bare median 429.4 min 420.6 max 446.1 nodes 80128
20000 snap-bare median 939.2 min 853.5 max 1113.5 nodes 160128
50000 snap-bare median 2373.7 min 2229.7 max 3235.4 nodes 400128 strings 100251
100000 snap-bare median 4776.1 min 4639.7 max 4876.5 stats {"nodes":800128,"layout":800110,"strings":200251,"stringChars":1781972}
1000 snap-rects median 80.2 min 77.7 max 86.3
5000 snap-rects median 425.3 min 415.8 max 493.4
10000 snap-rects median 895.6 min 861.3 max 1108.6
20000 snap-rects median 2324.9 min 2081.0 max 3031.4
50000 snap-rects median 4813.8 min 4689.8 max 5967.5
100000 snap-rects median 120099.5 n 1 error timeout snap-rects after 120000ms
10000 snap-paint median 429.1 min 419.7 max 452.4
50000 snap-paint median 2432.3 min 2279.3 max 2441.3
10000 snap-blend median 602.6 min 596.0 max 632.9
50000 snap-blend median 3178.1 min 3082.6 max 3232.0
10000 snap-opacity median 580.9 min 540.6 max 635.6
50000 snap-opacity median 3111.1 min 3076.5 max 3782.7
10000 snap-styles4 median 958.7 min 955.2 max 1115.2
50000 snap-styles4 median 6250.4 min 5283.8 max 6517.5
10000 snap-all median 1330.1 min 1269.6 max 1511.9
50000 snap-all median 7401.2 min 7105.0 max 8278.5
10000 doc-full median 383.1 stats {"nodes":80120}
10000 doc-full-pierce median 395.2 stats {"nodes":80148,"shadow":6}
50000 doc-full median 2225.8 min 2193.2 max 2259.1 stats {"nodes":400120}
50000 doc-full-pierce median 2245.8 stats {"nodes":400148,"shadow":6}
1000 doc-depth1 median 0.8 stats {"childNodeCount":2,"kids":2}
10000 hit-one median 22.9 min 11.0 max 26.5
20000 hit-one median 48.3 min 26.2 max 52.0
50000 hit-one median 156.5 min 78.0 max 161.4
100000 hit-one median 276.8 min 140.4 max 277.7
1000 shot-viewport median 32.9 stats {"bytes":35862}
10000 shot-viewport median 33.3
50000 shot-viewport median 132.3 min 115.8 max 295.8
100000 shot-viewport median 167.1 min 166.3 max 558.2
1000 shot-clip median 33.1 stats {"bytes":2805}
50000 shot-clip median 268.2 min 169.8 max 438.5
100000 shot-clip median 299.9 min 299.4 max 555.9
1000 mhtml median 3.8 stats {"chars":87114}
10000 mhtml median 26.4 stats {"chars":844308}
50000 mhtml median 149.7 min 115.6 max 208.0 stats {"chars":4292823}
1000 ax-partial-1 median 1.0
10000 ax-partial-1 median 1.1 min 0.9 max 13.1
20000 ax-partial-1 median 42.5 min 22.1 max 42.7
50000 ax-partial-1 median 150.8 min 77.7 max 151.3
50000 ax-partial-20 median 3099.1 min 2876.3 max 4094.7 stats {"calls":20,"axNodes":20,"first":"Act 49999"}
```

Chrome RSS at page load: 1k 441 MB, 5k 539 MB, 10k 602 MB, 20k 928 MB, 50k 1432 MB, 100k 2637 MB. Observer totals on these calls were zeros, except where a later call had already crashed the page. Bare snapshot is 0.0048 ms/node at 8,128 nodes and 0.0060 ms/node at 800,128. That division is arithmetic on the medians, not a separate run.

The 10k and 20k partials above ran after `getFullAXTree` in the same process. The 50k partials ran in a fresh process that did not take the full tree (the full-tree attempt in the earlier process had OOM'd). L33 splits those cases on purpose.

### L7 computedStyles required

```js
await cdp.send('DOMSnapshot.captureSnapshot', { includeDOMRects: false });
```

```
omitted error: Protocol error (DOMSnapshot.captureSnapshot): Invalid parameters
empty-array median 1.5 min 1.5 max 2.3 samples [2.3,1.5,1.5,1.5,1.8]
```

### L10 and L11 Full accessibility tree

Five fresh processes, `node ax-bench.mjs 50000 1`:

```
{"i":0,"ms":16013.3,"nodes":550147,"before":{"nodeRssKb":137576,"chromeRssKb":1454340},"after":{"nodeRssKb":1171468,"chromeRssKb":2112928}}
{"i":0,"ms":15299.7,"nodes":550147,"after":{"nodeRssKb":994372,"chromeRssKb":2084988}}
{"i":0,"ms":15534,"nodes":550147,"after":{"nodeRssKb":994716,"chromeRssKb":2086628}}
{"i":0,"ms":15135.9,"nodes":550147,"after":{"nodeRssKb":989828,"chromeRssKb":2086288}}
{"i":0,"ms":15527.5,"nodes":550147,"after":{"nodeRssKb":994712,"chromeRssKb":2138092}}
```

Sorted 15135.9, 15299.7, 15527.5, 15534, 16013.3. Median 15527.5. Seen all zeros. Smaller pages: 1k 214.7 ms / 11147 nodes; 5k 1308.1 / 55147; 10k 2526.9 / 110147; 20k 5142.7 / 220147.

Same process, two calls: first `{"i":0,"ms":15614.1,"nodes":550147,"after":{"nodeRssKb":992000,"nodeHeapKb":637865,"chromeRssKb":2082660}}`. The second did not return.

```
Out of memory: Killed process 6439 (chrome-headless) total-vm:1518419020kB, anon-rss:2772392kB, file-rss:0kB, shmem-rss:2392kB, UID:0 pgtables:7760kB oom_score_adj:300
```

An earlier 50k session that had already taken every snapshot variant died the same way (`anon-rss:3022732kB`). One full tree is usable. Two, if you keep the first, are not. At 50k one partial is ~150 ms and the full tree is 15.5 s, so the full tree is cheaper per node after about 100 partials, and then you are holding a gigabyte.

### L15, L16 Screenshots beyond the viewport

F1, five runs:

```
full median 98.8 min 97.2 max 101.3 samples [97.2,98.8,98.1,101.3,100.7]
seen {"resize":5,"vvResize":5,"ro":0,"mutation":0,"beforeprint":0,"afterprint":0,"mediaChange":1}
bytes 59601
```

F2 1000 rows, five later runs:

```
{"kind":"fullshot1000","n":5,"median":1072,"min":1054.8,"max":1083,"samples":[1072,1054.8,1081.7,1083,1065.6],"bytes":2790867}
```

Pilot n=1, same byte size: 2462.4 ms, resize 1, vvResize 1. The five-run did not re-attach the observer.

### L17 printToPDF (loop 1)

```
pdf rows 0 median 7.9 min 7.3 max 9.8 samples [9.8,7.9,7.4,8.4,7.3] bytes 34647
seen {"beforeprint":5,"afterprint":5,"mediaChange":8}
pdf rows 1000 median 243.4 min 228.3 max 282.3 samples [243.4,242.2,282.3,250.5,228.3] bytes 1425720
pdf rows 5000 median 1775.4 min 1760 max 1918.7 samples [1763.1,1904.6,1760,1775.4,1918.7] bytes 7109811
```

10k one fresh process: `{"ok":true,"ms":5392.1,"bytes":14219142}`. Then in one process successes 5265.6, 5238.6, 5127.4 and:

```
{"kind":"pdf10","error":"Error: cdpSession.send: Protocol error (Page.printToPDF): Printing failed","samples":[5265.6,5238.6,5127.4,4302.6]}
```

The last sample is the failed attempt. An earlier multi-call on 10k OOM-killed the renderer (`anon-rss:3547376kB`) before flushing a line.

### L18 MHTML on F1

```
mhtml median 2.0 min 1.8 max 9.1 samples [9.1,2.1,1.8,2,1.9] seen all 0
payload mhtmlChars 5233 mhtmlHasAda false mhtmlHasCanvasWords false mhtmlHasShadow false mhtmlHasLarge true
```

`Large` is option text in the HTML. The typed name, the canvas words, and the closed shadow button are not in the MHTML.

### L19 ariaSnapshot

```
aria-snapshot median 2136.3 min 2027.8 max 9472.6 stats {"chars":1483224,"lines":50030} seen all 0
```

20k default timeout, from `out/cost-20000.jsonl`:

```
aria-snapshot median 30031 n 1
error: locator.ariaSnapshot: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('body')
    - locator resolved to <body>…</body>
```

20k with `{ timeout: 90000 }`:

```
{"kind":"aria20","n":5,"median":4383,"min":3918.6,"max":31607.8,"samples":[31607.8,4423,3972.4,4383,3918.6],"chars":3021162,"lines":100030}
```

1k median 205.2 ms / 5030 lines. 5k median 1000.1 / 25030 lines (max 3125.3).

### L20 200k load

```
ERR Error: page.goto: Page crashed
Call log:
  - navigating to "http://127.0.0.1:8801/f2?rows=200000", waiting until "domcontentloaded"
```

```
Out of memory: Killed process 7775 (chrome-headless) total-vm:1518420652kB, anon-rss:3598932kB, file-rss:0kB, shmem-rss:4004kB, UID:0 pgtables:8440kB oom_score_adj:300
```

### L22–L24 Cheap gates

DOM.enable without getDocument, animations still running: every edit reported `newEvents: 0`. Idle 400 ms changed nodes, layout, recalc, and the viewport hash.

After `DOM.getDocument({depth:-1, pierce:true})` and `Animation.setPlaybackRate({playbackRate:0})`:

```
playback ok
timeCheck median 17.1 min 16.2 max 31.1 samples [27, 31.1, 16.5, 16.2, 17.1]
idle-frozen      changed=[] events=0
rename-save      changed=['nodes','layout','recalc','shot'] events=2 seen mutation 1
offscreen        changed=['nodes','layout','recalc'] events=2 seen mutation 1
css-color        changed=['recalc','shot'] events=0 seen mutation 1
input-value      changed=['nodes','layout','recalc','shot'] events=1 seen mutation 0
canvas           changed=['shot'] events=0 seen mutation 0
data-attr        changed=[] events=1 seen mutation 1
ghost            changed=['nodes','layout','recalc'] events=2 seen mutation 1
aria-text        changed=['nodes','layout','recalc','shot'] events=2 seen mutation 1
scroll-vlist     changed=['nodes','layout','recalc','shot'] events=16 seen mutation 16 scroll 1
kinds { childNodeRemoved: 12, childNodeInserted: 13, attributeModified: 1 }
```

Shot alone missed offscreen text, white-on-white `#ghost`, and `data-x`. DOM events missed the canvas fill and `element.style.color`. OR of the two caught all nine. That OR is wrong while the CSS animation runs. On F2 at 10k rows, unfrozen, the combined check median was 49.7 ms (48.9–53). One rename split into metrics 2.1 ms and shot 44.7 ms. Idle still changed `recalc` and `shot`.

### L25–L26 Budget cut

First walker waited 10 s for `setChildNodes` on nodes Chrome had already returned: `ms: 10012.7, kept: 7`.

Fixed rule: use `node.children` if present; if `childNodeCount > 500` and expanding would pass the node budget, record a cut.

```
budget2 rows 20000
  nodeBudget 200: ms 29, kept 148, cuts 1, TBODY childNodeCount 20000
  nodeBudget 2000: ms 17.6, kept 148, same cut
  nodeBudget 50000 time 40ms: ms 138.2, kept 85, cuts 20046
budget2 rows 50000
  nodeBudget 2000: ms 20.7, kept 148, TBODY childNodeCount 50000
  nodeBudget 50000 time 40ms: ms 19.3, kept 148, same single cut
seen all zeros
```

The 40 ms budget on 20k did not trip the huge-cut (20,000 children fit under a 50,000 node budget), so it pulled them and returned in 138 ms. The cut has to be a child-count rule. Compared with `getDocument` depth -1 (901 ms at 20k, 2226 ms at 50k), the cut walk is the one that stays under a viewport budget. Text inside the table is unknown, not empty.

### L27 Lazy views

Isolated world. Hash = Nodes/LayoutCount/RecalcStyleCount + content height + `element count:innerHTML length`. Visible view = `elementFromPoint` grid, step 36×28.

```
v1 cached false ms 6 hashMs 4.1 n 23 bytes 1270
v2 cached true ms 2.6 n 23
v3 after save text edit: cached false ms 5.8 hashMs 2.6 n 24
under ms 2.8 nodes 126 layout 104 noLayout 22 dataTruthStripped 32
interesting ["Closed shadow action","Decorative label","Ghostwhite secret","Clearink note","Hidden panel text","Bottom text far below the fold","window.__ticks=0; setInterval(()=>window.__ticks"]
heapDeltaKb 234
seen mutation 1, globals []
```

The cache hit costs 2.6 ms because the hash costs that. On F1 the full snapshot is 2.8 ms, cheaper than the grid. Laziness wins when the snapshot is the expensive one.

### L28 and L29

```
cv-bounds hits:
  {"tx":"Content-visibility text, far down","inLayout":false,"bounds":null}
  {"tx":"Bottom text far below the fold","inLayout":true,"bounds":[0,4933,181.328125,16]}
stringHas {"ghost":true,"hidden":true,"script":true,"canvas":true,"clear":true}
```

An earlier index check said `cvTextHasLayout: true`. That index was wrong. This bounds walk replaced it.

### L30 Quadtree

```
quad2 f1 denseT median 70.8 min 63.2 max 78.1 dOnce {calls:100, unique:16}
         adaptT median 89.6 min 76 max 92.8 aOnce {calls:120, unique:15}
quad2 f2-10k denseT median 250.4 dOnce {calls:100, unique:16}
             adaptT median 266 aOnce {calls:120, unique:16}
```

A denser grid (step 34×44) was timed and the return value dropped: F1 270.8 vs adaptive 992.8 ms; 10k 815.1 vs 3615. No coverage for that pair.

### L31 OCR

`tesseract.js` 5.1.1, Apache-2.0. One warm-up not in the five.

```
clip median 41.6 min 32.5 max 59.2 samples [59.2,41.6,38.1,52.6,32.5] text "CANVAS TOTAL 42"
view median 352.2 min 343.8 max 357.8 samples [355.9,357.8,343.8,352.2,345.4]
text "Composite lab Name Agree Large v| CANVAS TOTAL 42 Decoraiive label Popover content > More scroll line 0 ..."
```

### L32 Outside fingerprint

No `Runtime.evaluate`. `getDocument` had not been called, so the event counter stayed 0.

```
samplesMs [1.8,1.2,1,2.1,1.5]
a {"h":4963,"nodes":176,"domEvents":0}
b after save text {"h":4963,"nodes":177,"domEvents":0}
c after ghost text {"h":4963,"nodes":178,"domEvents":0}
d after 200ms idle unchanged
```

### Loop 2. L33 Warm vs cold partial AX

`loop2-ax.mjs`. Fresh process per mode. Node is `#big tbody tr:nth-child(50) button`. Cold: five `getPartialAXTree` with `fetchRelatives:false`. Warm: one `getFullAXTree`, drop it, `global.gc()`, five partials, then twenty. Seen all zeros.

10k cold:

```
{"rows":10000,"mode":"cold","backendNodeId":10066,"five":{"median":25.7,"min":13.2,"max":244.2,"samples":[244.2,32.1,14.8,25.7,13.2],"nodes":1,"role":"button"}}
```

10k warm, full tree 2746.6 ms, 110147 nodes, Chrome 617→719 MB:

```
five samples [15.5,28.7,34.9,26.1,1.1] median 26.1
twenty median 1.3 min 0.8 max 17
samples [16.6,16,1.3,12.7,1.3,1.1,1,1.6,14.3,1,1,11.9,1,0.8,0.9,0.8,17,11.5,1,0.9]
```

50k cold:

```
{"five":{"median":142.6,"min":138.9,"max":1289.5,"samples":[1289.5,144.2,141,142.6,138.9],"nodes":1,"role":"button"}}
```

50k warm:

```
full {"ms":15702.2,"nodes":550147,"before chromeRssKb":1468768,"afterHold nodeRssKb":993788,"afterHold chromeRssKb":2097304,"afterDrop nodeHeapKb":32969,"afterDrop chromeRssKb":2097304}
five {"median":142.4,"min":75.1,"max":164.1,"samples":[75.1,142.4,140.4,164.1,147.5]}
twenty {"median":136.6,"min":70.2,"max":148.1,"samples":[148.1,137.9,137.2,136.1,136.4,70.2,137.9,136.7,143.7,136.5,136.6,135.9,136.7,136.6,135.6,137.8,135.6,134.8,134.9,136.1]}
```

The planning expectation (warm partial under 10 ms at 50k) is wrong. At 10k it does get to ~1 ms, but only after several partials. Loop 1's 1.1 ms at 10k matches that warmed tail, not the first call.

### Loop 2. L34 Cut plus fingerprint

`loop2-cut.mjs`. Animations frozen. `getDocument({depth:1, pierce:true})`, expand nodes with `childNodeCount` from 1 to 500, cut anything over 500. Fingerprint is content height + Performance Nodes + DOM event count. A first draft forgot to `await` the walk and kept 3 nodes. Discarded. The awaited run:

```
f1    first median 19.8 (14.7-26.8) kept 146 cuts [] hasSave true hasHost true
      idleSame true textChanged true canvasChanged false
      base {"h":4963,"nodes":167,"domEvents":0}
      text {"h":4963,"nodes":168,"domEvents":2}
      seen mutation 1, else 0
20000 first median 20.3 (16.8-57.4) kept 147 cuts [{TBODY, 20000}]
      ids include save, host, big, cv2, vlist
      idleSame true textChanged true canvasChanged false
50000 first median 28.6 (26.9-43.7) walk median 25.7 finger median 2.1
      kept 147 cuts [{TBODY, childNodeCount 50000}]
      hasSave true hasBig true hasHost true idleSame true
      base {"h":1254965,"nodes":400156,"domEvents":0}
      text {"h":1254965,"nodes":400157,"domEvents":2}
      canvas key unchanged
      seen mutation 1
```

Under 50 ms. The fingerprint moves on the text edit and not on 400 ms frozen idle. It does not move on a canvas fill.

### Loop 2. L35 Evidence bits

`loop2-bits.mjs`. Freeze, bare snapshot, 100 hit tests (step 90×70), `getOuterHTML` on unique hits, one PNG sha256.

```
median 99.5 min 98.5 max 144.5 samples [144.5,98.5,99,99.5,117]
parts snapMs 1.8 hitMs 68.4 outerMs 6.6 shotMs 22.2
string {ghost:true, canvas:true, shadow:true, offscreen:true}
shortHit (outerHTML < 400 chars) all false
anyHit all true
hash 0fa8c94528668abe shotBytes 35862 uniqueHits 10
```

The 3528-character `<body>` HTML contains every phrase, because the inline script is in the body. The canvas tag was hit and has no words. The ghost span, the shadow button, and the off-screen paragraph were not hit. One hash is not a per-token paint bit. The three sources do not separate the four cases.

### Loop 2. L36 Screenshot time after hiding the table

`loop2-shot.mjs`. Five viewport shots and five clips of `#cv2`, then `#big{content-visibility:auto}`, then `#big{display:none}`. Bytes stayed 35862 and 2805 in every mode. Baseline shots: seen all zeros. The style insert is a page mutation. `display:none` also set `ro` to 1.

```
1000   base view [40.4,47.3,47,47,47.3] clip [37.1,35.7,36.2,36.5,35.9]
       none view [43.2,49.2,45.9,46.2,46]
10000  base view median 63.4 clip median 66.4
       none view median 47 clip median 36.1
50000  base view [112.1,298.7,314,294.6,299.8] clip [275.5,282.9,287.4,287,284.7]
       cv   view [486.1,163.5,163.4,260,163.5]
       none view [341.8,46.8,46.1,46.1,45.8] clip [27,20,20.8,20.4,20.5]
100000 base view [330.7,594.4,603,578,575.5] clip [588.8,589.6,566.2,581.3,554.8]
       cv   view [904.3,280.1,280.4,280,281.5]
       none view [576.8,46.1,46,45.9,45.7] clip [35.8,20.5,20.4,21,20.7]
```

Loop 1 at 100k was viewport 167 and clip 300. This batch is slower on the same bytes. I am not replacing L14. Inside this batch, `display:none` makes shots 2–5 as fast as the 1k page. Shot 1 after the change stays expensive. `content-visibility:auto` lands in between and does not return to the 1k number.

dmesg gained `anon-rss:3527328kB` during this batch. All four scripts exited 0 with a full result. I cannot tie that kill to one shot.

### Loop 2. L37 printToPDF, one fresh process per size

```
1000  ok ms 253 bytes 1425720 chromeRssKb 447288 -> 507736
      seen beforeprint 1 afterprint 1 mediaChange 2
5000  ok ms 1777.8 bytes 7109811 chromeRssKb 542552 -> 971592
10000 ok ms 5289.1 bytes 14219142 chromeRssKb 614968 -> 2123512
20000 ok false ms 3972.3
      error: Protocol error (Page.printToPDF): Printing failed
      chromeRssKb 921828 -> 105696
```

```
Out of memory: Killed process 20636 (chrome-headless) total-vm:1518420004kB, anon-rss:3640732kB, file-rss:16kB, shmem-rss:3396kB, UID:0 pgtables:15836kB oom_score_adj:300
```

A single 5k call leaves Chrome at 972 MB, not multi-GB. A single 10k call succeeds and leaves Chrome at 2.1 GB. The fresh-process failure is 20k rows. Loop 1's `Printing failed` at 10k was a later call in a process that had already printed.


### Loop-1 raw text the merged file shortened

These blocks come from Build's loop 1 report (`r3-3-build.md`). They hold the five raw lines behind L10 and the raw lines behind L25 and L26.

### L10 and L11 Full accessibility tree

Question: does `Accessibility.getFullAXTree` stay usable at 50k rows, and what does holding the result cost?

Five fresh processes, one call each (`node ax-bench.mjs 50000 1`):

```
{"i":0,"ms":16013.3,"nodes":550147,"before":{"nodeRssKb":137576,"chromeRssKb":1454340},"after":{"nodeRssKb":1171468,"chromeRssKb":2112928}}
{"i":0,"ms":15299.7,"nodes":550147,"before":{"chromeRssKb":1459012},"after":{"nodeRssKb":994372,"chromeRssKb":2084988}}
{"i":0,"ms":15534,"nodes":550147,"after":{"nodeRssKb":994716,"chromeRssKb":2086628}}
{"i":0,"ms":15135.9,"nodes":550147,"after":{"nodeRssKb":989828,"chromeRssKb":2086288}}
{"i":0,"ms":15527.5,"nodes":550147,"after":{"nodeRssKb":994712,"chromeRssKb":2138092}}
```

Sorted: 15135.9, 15299.7, 15527.5, 15534, 16013.3. Median 15527.5. Seen all zeros. Smaller pages in the same cost program: 1k median 214.7 ms / 11147 nodes; 5k 1308.1 / 55147; 10k 2526.9 / 110147; 20k 5142.7 / 220147.

Same process, two calls (`ax-bench.mjs 50000` before it was killed): first call `{"i":0,"ms":15614.1,"nodes":550147,"after":{"nodeRssKb":992000,"nodeHeapKb":637865,"chromeRssKb":2082660}}`. The second call did not return. dmesg:

```
Out of memory: Killed process 6439 (chrome-headless) total-vm:1518419020kB, anon-rss:2772392kB, file-rss:0kB, shmem-rss:2392kB, UID:0 pgtables:7760kB oom_score_adj:300
```

An earlier 50k session that had already taken every snapshot variant died the same way when it reached `getFullAXTree` (`anon-rss:3022732kB`). A fresh process then succeeded. The call is usable once. It is not usable twice if you keep the first tree.

At 50k, one partial node is 151 ms and the full tree is 15.5 s, so the full tree is cheaper per node after about 100 partials (15527/150.8 ≈ 103). The full tree is the wrong tool if you cannot afford to hold it.


### L25–L26 Budget cut

First walker waited 10 s per node for `DOM.setChildNodes` even when the children were already in the `getDocument` reply. Every trial returned in ~10010 ms and kept 7 nodes. That design is in "What failed".

Fixed rule: use `node.children` if present; if `childNodeCount > 500` and expanding it would pass the node budget, record a cut and do not call `requestChildNodes`.

```
budget2 rows 20000
  nodeBudget 200: ms 29, kept 148, cuts 1, bigCuts [{nodeName:TBODY, childNodeCount:20000, reason:cut-huge-subtree}]
  nodeBudget 2000: ms 17.6, kept 148, same cut
  nodeBudget 50000 time 40ms: ms 138.2, kept 85, cuts 20046
budget2 rows 50000
  nodeBudget 200: ms 168.1 then the same walk was warm
  nodeBudget 2000: ms 20.7, kept 148, TBODY childNodeCount 50000
  nodeBudget 50000 time 40ms: ms 19.3, kept 148, same single cut
seen all zeros both pages
```

Kept names included HEADER, DIV, LABEL, SELECT. The lab controls are in the kept set. The 40 ms budget on 20k rows did not use the huge-cut (20,000 children fit under a 50,000 node budget), so it pulled them and returned in 138 ms. The cut has to be a child-count rule, not only a clock check after the fact. Compared with `getDocument` depth -1 on the same sizes (901 ms at 20k, 2226 ms at 50k), the cut walk is the one that stays under a viewport budget.

What the cut does not answer: text inside the table (`under the hood` for those rows is unknown, not empty). Viewport hit targets on this fixture are above the table, so the visible and reachable questions for the viewport do not need those rows.


## 5. What failed

Build's list, from the merged file:

- Budget walker v1: `requestChildNodes` does not re-send children Chrome already returned. `ms: 10012.7, kept: 7`.
- `DOMSnapshot.captureSnapshot` without `computedStyles`: `Invalid parameters`. (My bonus re-run saw the same.)
- 100k `includeDOMRects`: `timeout snap-rects after 120000ms`, then `Target crashed`. OOM `anon-rss:2935648kB`.
- 200k navigation: `page.goto: Page crashed`, `anon-rss:3598932kB`.
- Second `getFullAXTree` in one process: `anon-rss:2772392kB`. Node then sat in `ep_poll` until killed (`EXIT:137`).
- `ariaSnapshot` at 20k with the default timeout: `Timeout 30000ms exceeded` after the locator had resolved to `body`.
- printToPDF at 10k, fourth call in one process: `Printing failed`. A fresh 10k call succeeds. A fresh 20k call fails and OOMs (L37).
- Adaptive hit testing did not beat a coarse grid (L30).
- Unfrozen screenshot hash is an idle false positive (L23).
- F4, Firefox, WebKit, system tesseract, pdftotext: not available.
- `browser.process is not a function`. Replaced with `/proc` RSS.
- Loop 2 cut, first draft: did not await the walk. Kept 3 nodes. Re-run is L34.
- Loop 2 evidence matrix: does not separate the four tokens (L35).
- Loop 2 warm partial at 50k: still about 140 ms (L33).

What failed in my re-runs:

- R2 as written (10k rows): `display:none` did not make later shots faster in 2 of 3 runs. See section 7.
- R1 timing: the first walk took 41–50 ms, not Build's 20 ms. The behaviour held. See section 7.

## 6. Worth keeping

Tiers: out = nothing runs in the page. iso = runs in an isolated world or context. page = runs in the page's own world. any = works at any tier. copy = works on a saved copy.

"Held" is my re-run result. "Grok-only" means only Build's box has seen it.

| Idea | Tier | Cost | Catch | Licence | Held? |
|---|---|---|---|---|---|
| Bare `DOMSnapshot` as the bulk DOM read | out | 39 ms at 8k nodes, 4.8 s at 800k (Build) | String table includes script and hidden text. Rects are a separate, heavier call. `computedStyles` must be passed, `[]` is enough. | none (CDP) | `computedStyles` rule HELD (bonus). Timings Grok-only |
| Cut a node when `childNodeCount` would blow the budget, then gate with the nodes and height fingerprint | out | 41–50 ms first walk, about 14 ms second walk at 20k rows (mine). Build: 28.6 ms median at 50k | Misses canvas pixels (Build). A clock check after you already asked for children is too late. | none | Behaviour HELD (R1). Timing about 2× slower here |
| Freeze CSS (`Animation.setPlaybackRate` 0) before a screenshot hash | out | The hash is a screenshot (17 ms on F1 for Build, and it grows with the DOM) | Misses unpainted edits. Useless while an animation runs. | none | Idle and off-screen part HELD (R4) |
| DOM event counter, only after the tree has been pulled | out | Events after the pull are free. The pull is the cost. | Misses canvas pixels and at least one style write. Silent until `getDocument` (L22). | none | Grok-only |
| `display:none` on a subtree you are not shooting | out for the shot, page for the style write | Later shots: 32–36 ms at 100k rows (mine). First shot after: 647–665 ms | The page can see the style change. `content-visibility` only halves the time (Build). | none | HELD at 50k and 100k. DIDN'T HOLD at 10k |
| MHTML as an "exists in source" check | out | 150 ms and 4.3M chars at 50k rows (Build) | Drops typed values, canvas, closed shadow | none | Grok-only |
| One partial AX node, on a small document | out | First call 199–299 ms at 10k, about 1–13 ms by call 5 (mine). 50k stays about 140 ms (Build) | Do not use as random access on a big tree | none | 10k HELD (R3). 50k Grok-only |
| `printToPDF` for a copy of rendered text | out | 253 ms at 1k rows (Build), 310–425 ms (mine). 10k about 5.3 s (Build) | Page sees `beforeprint`, `afterprint` and a print media change per call. Fails at 20k on a 4 GB box. | none | 1k and events HELD (R5, R5b). 20k Grok-only |
| tesseract.js on a clip, not the viewport | out | 42 ms clip, 352 ms viewport (Build) | Viewport OCR misreads | Apache-2.0 (checked on npm for 5.1.1) | Grok-only |
| Playwright `ariaSnapshot` | iso | Cold start 31.6 s at 20k rows (Build) | Full-tree text dump | Apache-2.0 (checked on npm for 1.65.2) | Grok-only |

Not worth keeping (Build's list): depth-1 `getDocument` as a capture; paint order as its own pass; adaptive quadtree sampling; a screenshot hash while CSS animations run; holding two AX trees; `includeDOMRects` on an 800k-node page on a 4 GB machine; a partial AX call as random access on a 50k-row page; a string-table bit as proof something is visible; `content-visibility:auto` as a way to make screenshots cheap.

Licences: Playwright and tesseract.js are Apache-2.0, so PlayBlocks can ship them. CDP calls need no licence. No GPL or AGPL code was used. PySide and PyQt were not installed, so they were not tested.

## 7. Cheapest to re-run: my re-runs of the five cheapest results

Environment: Chrome 156.0.8078.47, Playwright 1.65.2, Node v24.22.1, headless, fixtures server `node /workspace/playblocks-notes/round3/lab/server.mjs 8801`. The code is Build's section 7 code. I changed only two things. The launch line has `executablePath: '/usr/bin/google-chrome'`, and the last line prints `browser.version()`. The scripts and raw outputs are saved on the box in `/workspace/playblocks-notes/round3/rerun/s3/`.

Date and time of runs: 2026-12-05, before 16:30 MST.

Summary of verdicts:

| # | Re-ran | Build's claim | My result | Verdict |
|---|---|---|---|---|
| R1 | L34 / L25 | Cut a 20k TBODY by child count, about 20 ms. Idle leaves the fingerprint alone. A text edit moves it. | Cut `TBODY:20000` in 3 of 3 runs. Idle same, text moved, 3 of 3. First walk 41.2, 43, 50.5 ms. | HELD for behaviour. Timing about 2× slower. "Under 50 ms" missed once at 50.5 |
| R2 | L36 | `display:none` on a 10k-row table brings later shots back down | 10k: run 1 yes, runs 2 and 3 no. 50k: later shots 15–34 ms vs base 88–187. 100k: later shots 32–36 ms vs base 150–178. First shot after change slow. | DIDN'T HOLD at 10k as written. HELD at 50k and 100k |
| R3 | L33 | First partial AX call at 10k is slow and not the warm 1 ms | First call 212.9, 299.1, 198.4 ms. Fifth call 1.5, 13.2, 1.5 ms. | HELD |
| R4 | L23 | Frozen idle hash stays put. An off-screen edit does not move it | `idleSame` true, `offscreenSame` true | HELD |
| R5 | L17 / L37 | One `printToPDF` at 1k rows works. The page sees print events | 425.4 ms (first), 316.7, 327, 310.2 ms. 1,438,707 bytes. `beforeprint` 3, `afterprint` 3, `mediaChange` 6 after 3 calls. | HELD. Slower than Build's 253 ms. Bytes 1% different |
| bonus | L7 | Omitting `computedStyles` is an error. `[]` is valid. | `Invalid parameters`. `[]` ok in 2.4 ms. | HELD |

### R1. Cut the big table and see the fingerprint move (L34, L25)

Code (`r1.mjs`):

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://127.0.0.1:8801/f2?rows=20000', { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOM.enable');
await cdp.send('Performance.enable');
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
function kids(nodeId) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cdp.off('DOM.setChildNodes', on); reject(new Error('no-event')); }, 3000);
    const on = (ev) => { if (ev.parentId !== nodeId) return; clearTimeout(timer); cdp.off('DOM.setChildNodes', on); resolve(ev.nodes); };
    cdp.on('DOM.setChildNodes', on);
    cdp.send('DOM.requestChildNodes', { nodeId, depth: 1 }).catch((e) => { clearTimeout(timer); reject(e); });
  });
}
async function answer() {
  const t0 = performance.now();
  const doc = await cdp.send('DOM.getDocument', { depth: 1, pierce: true });
  const queue = [doc.root];
  let kept = 0; const cuts = [];
  while (queue.length) {
    const n = queue.shift();
    if ((n.childNodeCount || 0) > 500) { cuts.push(n.nodeName + ':' + n.childNodeCount); continue; }
    kept++;
    let ch = n.children || [];
    if (!ch.length && n.childNodeCount > 0) ch = await kids(n.nodeId);
    for (const k of ch) queue.push(k);
  }
  const perf = await cdp.send('Performance.getMetrics');
  const nodes = perf.metrics.find((m) => m.name === 'Nodes').value;
  return { ms: +(performance.now() - t0).toFixed(1), kept, cuts, nodes };
}
const a = await answer();
await page.waitForTimeout(400);
const idle = await answer();
await page.evaluate(() => { document.getElementById('save').textContent = 'Save v2'; });
const text = await answer();
console.log(JSON.stringify({ a, idle, text, idleSame: idle.nodes === a.nodes, textMoved: text.nodes !== idle.nodes }));
console.log('browser', browser.version());
await browser.close();
```

Output, run 1:

```
{"a":{"ms":50.5,"kept":119,"cuts":["TBODY:20000"],"nodes":160179},"idle":{"ms":13.5,"kept":119,"cuts":["TBODY:20000"],"nodes":160179},"text":{"ms":42.6,"kept":119,"cuts":["TBODY:20000"],"nodes":160180},"idleSame":true,"textMoved":true}
browser 156.0.8078.47
```

Runs 2 and 3, first line each:

```
run2 r1: {"a":{"ms":41.2,"kept":119,"cuts":["TBODY:20000"],"nodes":160179},"idle":{"ms":14.1,"kept":119,"cuts":["TBODY:20000"],"nodes":160179},"text":{"ms":43.3,"kept":119,"cuts":["TBODY:20000"],"nodes":160180},"idleSame":true,"textMoved":true}
run3 r1: {"a":{"ms":43,"kept":119,"cuts":["TBODY:20000"],"nodes":160179},"idle":{"ms":14.8,"kept":119,"cuts":["TBODY:20000"],"nodes":160179},"text":{"ms":43,"kept":119,"cuts":["TBODY:20000"],"nodes":160180},"idleSame":true,"textMoved":true}
```

Verdict: HELD for behaviour. `kept` is 119 here and 147 in Build's text, and `nodes` is 160,179 here and 160,156 there. So the pages are not byte-identical. The first walk took 41–50 ms, not 20 ms. The second walk (idle) took 13.5–14.8 ms.

### R2. `display:none` and later screenshot time (L36)

Code (`r2.mjs`, 10k rows). For 50k and 100k I changed only `rows=10000` in the URL (`r2-50000.mjs`, `r2-100000.mjs`).

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://127.0.0.1:8801/f2?rows=10000', { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
async function five() {
  const t = [];
  for (let i = 0; i < 5; i++) {
    const a = performance.now();
    await cdp.send('Page.captureScreenshot', { format: 'png' });
    t.push(+(performance.now() - a).toFixed(1));
  }
  return t;
}
const base = await five();
await page.evaluate(() => {
  const s = document.createElement('style');
  s.textContent = '#big{display:none}';
  document.head.appendChild(s);
});
const hidden = await five();
console.log(JSON.stringify({ base, hidden }));
console.log('browser', browser.version());
await browser.close();
```

Output, 10k, three runs (each line is `base` then `hidden`, five shots each):

```
{"base":[54.6,32.8,39.2,43.5,33.7],"hidden":[80.8,16.2,16.1,15.4,20.9]}
{"base":[30.5,30.4,33.7,32.4,35],"hidden":[61.3,43.6,34,33,32.2]}
{"base":[43.6,33.2,40.6,32.8,32.7],"hidden":[56.5,42,33.2,33.3,34]}
```

Output, 50k and 100k, two runs each:

```
rows=50000 run1: {"base":[115.7,89.3,113.9,106.6,91.8],"hidden":[402.9,25.4,14.6,16.8,17.1]}
rows=50000 run2: {"base":[187.1,102.4,95.2,87.7,147.5],"hidden":[362.7,32.9,32.5,34.1,32.2]}
rows=100000 run1: {"base":[427.2,164.6,150.6,149.9,167.3],"hidden":[646.7,32.9,33.9,33.7,35.8]}
rows=100000 run2: {"base":[172.8,177.5,168,151.9,163.5],"hidden":[664.7,32.2,32.3,33.7,33.6]}
```

Verdict: DIDN'T HOLD at 10k as written. At 10k my base shots (after the first) are already 30–44 ms, close to the small-page floor, so there is nothing to win. Run 1 showed 16 ms after the change, runs 2 and 3 did not. At 50k and 100k the claim HELD: the first shot after the change took 363–665 ms, then later shots took 15–36 ms. Build's 100k loop-2 baseline (578 ms) did not repeat. Mine was 150–178 ms, like Build's loop 1 (167 ms).

### R3. First partial AX call is not the warm 1 ms (L33)

Code (`r3.mjs`):

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://127.0.0.1:8801/f2?rows=10000', { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOM.enable');
await cdp.send('Accessibility.enable');
const doc = await cdp.send('DOM.getDocument', { depth: 0 });
const q = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#big tbody tr:nth-child(50) button' });
const backendNodeId = (await cdp.send('DOM.describeNode', { nodeId: q.nodeId })).node.backendNodeId;
const samples = [];
for (let i = 0; i < 5; i++) {
  const a = performance.now();
  const ax = await cdp.send('Accessibility.getPartialAXTree', { backendNodeId, fetchRelatives: false });
  samples.push({ ms: +(performance.now() - a).toFixed(1), nodes: ax.nodes.length });
}
console.log(JSON.stringify({ backendNodeId, samples }));
console.log('browser', browser.version());
await browser.close();
```

Output, run 1:

```
{"backendNodeId":10068,"samples":[{"ms":212.9,"nodes":1},{"ms":26,"nodes":1},{"ms":17.7,"nodes":1},{"ms":2.1,"nodes":1},{"ms":1.5,"nodes":1}]}
browser 156.0.8078.47
```

Runs 2 and 3, first line each:

```
run2 r3: {"backendNodeId":10068,"samples":[{"ms":299.1,"nodes":1},{"ms":26.6,"nodes":1},{"ms":17.9,"nodes":1},{"ms":13.8,"nodes":1},{"ms":13.2,"nodes":1}]}
run3 r3: {"backendNodeId":10068,"samples":[{"ms":198.4,"nodes":1},{"ms":25.8,"nodes":1},{"ms":12.9,"nodes":1},{"ms":6.4,"nodes":1},{"ms":1.5,"nodes":1}]}
```

Verdict: HELD. The first call is 198–299 ms (Build 244.2). The calls are not all fast: the fifth call was 1.5, 13.2 and 1.5 ms. Build's fifth call was 13.2. The 50k half of L33 (about 140 ms after a full tree) was not re-run.

### R4. Frozen idle hash stays put; an off-screen edit does not move it (L23)

Code (`r4.mjs`):

```js
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOM.enable');
await cdp.send('Animation.enable');
await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
const hash = async () => {
  const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
  return createHash('sha256').update(Buffer.from(s.data, 'base64')).digest('hex').slice(0, 12);
};
const a = await hash();
await page.waitForTimeout(400);
const b = await hash();
await page.evaluate(() => { document.querySelector('p[style]').textContent = 'Bottom EDITED'; });
const c = await hash();
console.log(JSON.stringify({ idleSame: a === b, offscreenSame: b === c }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"idleSame":true,"offscreenSame":true}
browser 156.0.8078.47
```

Verdict: HELD. The script checks only the two booleans. Build's extra words (the off-screen edit moved nodes, layout and recalc) were not measured by this script.

### R5. One `printToPDF` at 1,000 rows, and what the page sees (L17, L37)

Code (`r5.mjs`):

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://127.0.0.1:8801/f2?rows=1000', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
const t = performance.now();
const r = await cdp.send('Page.printToPDF', { printBackground: true });
console.log(JSON.stringify({ ms: +(performance.now() - t).toFixed(1), bytes: Math.floor(r.data.length * 3 / 4) }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"ms":425.4,"bytes":1438707}
browser 156.0.8078.47
```

Build's R5 code has no page observer, so it cannot show what the page sees. I added `r5b.mjs`, which installs the round 3 observer before navigation and calls `printToPDF` three times.

```js
// R5 plus the page-visibility part the original R5 code did not measure.
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
await ctx.addInitScript(OBSERVER);
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8801/f2?rows=1000', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready);
await page.evaluate(() => window.__resetSeen());
const cdp = await ctx.newCDPSession(page);
const out = [];
for (let i = 0; i < 3; i++) {
  const t = performance.now();
  const r = await cdp.send('Page.printToPDF', { printBackground: true });
  out.push({ ms: +(performance.now() - t).toFixed(1), bytes: Math.floor(r.data.length * 3 / 4) });
}
await page.waitForTimeout(200);
console.log(JSON.stringify({ out, seenAfter3Calls: await page.evaluate(() => window.__seen) }));
console.log('browser', browser.version());
await browser.close();
```

Output:

```
{"out":[{"ms":316.7,"bytes":1438707},{"ms":327,"bytes":1438707},{"ms":310.2,"bytes":1438707}],"seenAfter3Calls":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":3,"afterprint":3,"mediaChange":6}}
browser 156.0.8078.47
```

Verdict: HELD. The call works at 1k rows. The page sees `beforeprint` and `afterprint` once per call and two media changes per call (3, 3 and 6 after three calls). The time is 310–425 ms here against Build's 253 ms. The size is 1,438,707 bytes against 1,425,720.

### Bonus: `computedStyles` is required (L7)

Code (`bonus-l7.mjs`):

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://127.0.0.1:8801/f1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOMSnapshot.enable');
try { await cdp.send('DOMSnapshot.captureSnapshot', {}); console.log('omitted: ok'); } catch (e) { console.log('omitted:', e.message); }
const t = performance.now();
const s = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
console.log('empty array: ok', +(performance.now() - t).toFixed(1), 'ms, nodes', s.documents[0].nodes.nodeName.length);
console.log('browser', browser.version());
await browser.close();
```

Output:

```
omitted: cdpSession.send: Protocol error (DOMSnapshot.captureSnapshot): Invalid parameters
empty array: ok 2.4 ms, nodes 148
browser 156.0.8078.47
```

Verdict: HELD.

## 8. Open questions

From Build:

- Why does a partial AX call for one button cost about 140 ms on a 50k-row page, even after a full tree? Not traced inside Chrome.
- Does a fresh `printToPDF` at 15k rows succeed? Does dropping `printBackground` change the memory?
- Does a long idle (seconds, not 400 ms) stay hash-stable after the animation freeze? Build and I waited only 400 ms.
- Is the style write that the page mutation observer saw and CDP did not every CSSOM change, or only `element.style.color`? One case.
- The cut uses "child count over 500", not "outside the viewport". A node just outside the viewport with 400 children would be fully expanded. Not tried.
- `backendNodeId` across a reload was not tested.
- Firefox and WebKit were not tried.

From my cross-check:

- Why was Build's loop-2 100k baseline 578 ms when loop 1 and my box gave 150–178 ms? Build wonders whether it is leftover memory pressure after earlier out-of-memory kills. Nobody has shown it.
- Does the 20-ms-versus-41-ms gap on the cut come from Chrome 159 versus 156, from the 2 vCPU versus 8 vCPU machine, or from a different page? Not tested.
- The out-of-memory results (L3 at 100k, L11, L20, L37 at 20k) need a 4 GB machine. Nobody has re-run them on a second box.

## 9. Cross-check against Build's reports

What the files are:

- `r3-3-heavy.md` (9,022 chars): Heavy's plan. No results.
- `r3-3-build.md` (loop 1): Build's own report with the 32 results and the raw output.
- `r3-3-heavy2.md`: Heavy's reflection, plus the loop 2 prompt for Build. The numbers in it are quotes from loop 1. It claims nothing as RAN by itself.
- `r3-3-build2.md` (loop 2): Build's loop 1 plus loop 2 report with L33–L37.
- `r3-3-final.md`: Heavy's merge. It matches `r3-3-build2.md` except for a code-fence wrapper, one line about the harness, and the R5 heading. So the merge added no results.

So nothing Heavy claims as RAN is missing from Build's output. The rule in the brief (Heavy's RAN claim not in Build's output becomes UNVERIFIED) did not trigger. I applied a stricter rule: an output without code is UNVERIFIED.

Citations: the session has no outside citations or links, only local fixture URLs (`http://127.0.0.1:8801/...`). Nothing to resolve. Licences were checked on npm: tesseract.js 5.1.1 and Playwright 1.65.2 are both Apache-2.0.

Flags on numbers and wording:

1. **L1 changed between loops.** The merged file says loop 1 numbers are "unchanged", but the L1 code and output in the merged file are different from loop 1's L1 in `r3-3-build.md`. I kept the merged version in section 4.
2. **Loop 2 corrects loop 1.** L12's "1 ms at 10k" was after a full tree (L33). L17's "Printing failed at 10k" was a later call in a dirty process (L37). Build says so itself. L12 and L17 stay in the table with that note.
3. **L36 versus L14.** 100k viewport baseline is 578 ms in loop 2 and 167 ms in loop 1 on the same bytes. Build discloses it and cannot explain it. My box gave 150–178 ms, so L14 is the number to trust.
4. **Unexplained out-of-memory kill during L36.** `dmesg` showed an `anon-rss:3527328kB` kill in the batch, and all four scripts still exited 0. Build could not tie it to one shot.
5. **Drafts.** L34's first draft did not `await` and kept 3 nodes. Build discarded it. That is disclosed.
6. **R1–R5 outputs in the merged file are prose, not pasted output.** So the "Output this run" lines there were not comparable. My re-run output is in section 7.
7. **R1 and L34 are different programs.** R1 is a short restatement of `loop2-cut.mjs`. Build's "kept 147" belongs to L34, not to R1's code. Mine printed 119 for R1's code.
8. **Table numbers against text.** I checked each number in the results table against the section text. L10's 1.45 GB is in loop 1's raw lines (`chromeRssKb 1454340`). L25's 168.1 is in loop 1 (`nodeBudget 200: ms 168.1`). Neither is in the merged file's L10 or L25 text, so I added the loop 1 text above.  L12's "Twenty calls at 50k: 3099" is the median time for the whole batch of 20 partial calls (raw line in the cost-curve output), not one call.
9. **Node counts differ between L32 and L34.** F1 `nodes` is 176 in L32 and 167 in L34. I do not know why. Both are small, and neither is used for a claim.
10. **Different Chrome.** Build ran Chrome 159 headless shell on 4 GB. Out-of-memory and timing numbers belong to that machine and version. L28's "holds on Chrome 159" was not tried on 156.
11. **Output only, no code.** Every row tagged UNVERIFIED in section 3 has output from a named program that was not supplied.

## Ledger links

Entries in `docs/research/composite-findings-ledger.md`.

- **M7, G17, G28** (full-page screenshot fires `resize`): L16 agrees (resize 5 of 5, visual-viewport resize 5 of 5). Not re-run in this batch.
- **M11** (freeze in sequence works): L23 and L24 agree for the animation freeze. R4 HELD.
- **M15** (`printToPDF` gives text but the page sees print events): L17 and L37 agree. R5b HELD: `beforeprint` and `afterprint` once per call, media change twice. New: cost and memory limits (L37).
- **M16** (OCR on a canvas clip reads exactly in 125 ms): L31 agrees, 41.6 ms. Not re-run.
- **G6** (`content-visibility` children have no layout box): L28 agrees.
- **G8** (140,005 elements, 2.3–2.5 s per snapshot): consistent with L3 if G8's snapshot used layout rects (L3: 2,325 ms at 160k nodes). A bare snapshot is 939 ms at that size (L2). I have not checked what G8 asked for.
- **G20** (MHTML drops values and canvas): L18 agrees and adds the closed-shadow button.
- **G23** (sources disagree): L24 and L29 agree.
- **M20** (an evidence matrix tells apart eight visibility levels): L35 refines it. The cheapest three sources do not.
- New, no ledger entry: L7 (`computedStyles` required, HELD), L22 (DOM events silent until `getDocument`), L30 (adaptive hit sampling no better), L34 (child-count cut), L36 (`display:none`), L11 (second full AX tree OOM).
