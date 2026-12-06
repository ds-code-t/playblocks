# Round 3, session 5 (hacker): print text, forced pseudo-states, layers and tracing (Grok)

Status: part of the PLA-15 round 3 write-ups, batch 3. Build's report is copied unchanged below. I checked it against Build's output, re-ran the five cheapest results on the box, and added the cross-check in section 9. The raw answers are in `grok-round3-raw/`.

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix, UTC-7). Two machines. Do not mix their numbers.

Date: 2026-12-05 (America/Phoenix). Loop 1 runs finished 2026-12-06 00:07–00:12 UTC. Loop 2 runs finished 2026-12-06 00:28–00:30 UTC. Local fixtures only. Nothing pushed. No PlayBlocks imports.

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+, x86_64, glibc 2.36 |
| Browser | Google Chrome for Testing 159.0.8154.6 at `/tmp/pw-browsers/chromium-1255/chrome-linux64/chrome`, headless |
| UA the page saw | Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36 |
| Playwright | 1.65.2 (`/tmp/hacker/node_modules/playwright`) |
| Node | v22.23.3 |
| Python | 3.10.22 |
| PDF readers | pypdf 7.2.0 (BSD-3-Clause), pdfminer.six 20260107 (MIT), pdfjs-dist 4.10.38 (Apache-2.0) |
| Pixel tools | pngjs 7.0.0 (MIT). jpeg-js 0.4.4 (BSD-3-Clause) for the trace JPEG only. Playwright's ffmpeg could not open that JPEG |
| GPU | none. WebGL: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` |
| Not installed | `pdftotext`, `pdfinfo`, `mutool`. `apt-get` is not usable here |

Could not run, exact text:

- Firefox `/tmp/pw-browsers/firefox-1572/firefox/firefox --version`: exit 255, `XPCOMGlueLoad error for file /tmp/pw-browsers/firefox-1572/firefox/libmozgtk.so: libgtk-3.so.0: cannot open shared object file: No such file or directory` / `Couldn't load XPCOM.`
- WebKit `/tmp/pw-browsers/webkit-2388/pw_run.sh --version`: exit 127, `MiniBrowser: error while loading shared libraries: libgstreamer-1.0.so.0: cannot open shared object file`

Headless. Viewport 900×700. Observer installed before load. F1 is prepared (typed Ada, Agree checked, Large) then the observer is reset. F3 is the page's own script: value Ada, dialog open, button text `Save changes`. Truth keys are not used as hit tests.

Observer "all zero" means `{resize:0, vvResize:0, ro:0, mutation:0, focus:0, blur:0, scroll:0, beforeprint:0, afterprint:0, mediaChange:0}` and no new globals.

Loop 2 used the same binary, the same Playwright, the same server (`node /tmp/hacker/server.mjs 8801`), and the same observer. No new browser.

### 1b. My re-run environment

| Item | Value |
|---|---|
| OS | Debian 13 (trixie), Linux, x86_64, 8 vCPU, 16 GB RAM, no GPU |
| Browser | Google Chrome 156.0.8078.47, `/usr/bin/google-chrome`, new headless mode (full Chrome, not the headless shell). Build used Chrome for Testing 159.0.8154.6 |
| Playwright / Node | 1.65.2 / v24.22.1 |
| PDF readers | pypdf 7.2.0 (BSD-3-Clause), pdfminer.six 20260107 (MIT), in a Python venv. Not pdfjs-dist |
| Fixtures | the round 3 lab, `lab/server.mjs` on port 8801, with `observer.mjs` and `prepare.mjs` (F1 and F3) |
| Firefox / WebKit | Not used for this session. (They run on my box, see session 6. Build's S5 box could not start them.) |

## 2. Summary

Checked summary (mine):

- This session tests print-to-PDF text, `CSS.forcePseudoState`, `LayerTree`, `DOM.getTopLayerElements`, tracing and `--dump-dom` on local fixtures. It is a research map, not a ship list.
- I re-ran the five cheapest results. All five HELD. Counts and strings match Build. Timings and byte sizes differ because of the machine and the Chrome version.
- HELD: force `:hover` on a copy that already has the rule, then `getComputedStyle(...)::after` gives `"REAL HOVER MENU"` in 2.0 ms (Build 2.1). The observer stays at zero. On the live page, with no such rule, it is `none`.
- HELD: `getTopLayerElements` is empty until a deep `getDocument`. Then F1 gives backdrop and `#pop`. F3 gives backdrop, `#pop`, backdrop, `#dlg`.
- HELD: the canvas layer reason and the `makeSnapshot` throw (`Layer does not produce picture`) are the same under paused animations and paused virtual time. `__ticks` did not move in the pause (16, 16). After the unfreeze it jumped (16 to 98,331 here; 17 to 78,840 there).
- HELD: on F3 the AX tree is 30 nodes with three names. The tagged PDF still has `Save changes` and `Closed shadow action` (86 words, 8 structure nodes). Each print gives `beforeprint` 1, `afterprint` 1, `mediaChange` 2.
- DIDN'T MATCH (a number, not a claim): the F3 PDF is 34,740 bytes here, not 29,194. Different Chrome and fonts.
- Not re-run: the tagged against plain F1 PDFs, tracing, `--dump-dom`, the pdf.js walk, the moving `#anim` command log.
- Rows with only code fragments are UNVERIFIED. Heavy's final differs from Build's loop 2 file by 2 lines.
- Ethics and licences: local fixtures only. Nothing here is aimed at third-party bot protection. Every library is on the ship list (section 6).

Build's own summary, unchanged:

- Tagged and plain PDFs have the same text (73 words, 448 characters). Tagged adds `/MarkInfo /Marked`, 77 structure nodes (57 of them `/NonStruct`), one `/Figure` with no alt text, and 56 `/MCID` markers. Playwright `tagged:true` and CDP `generateTaggedPDF:true` wrote the same 35173 bytes.
- That text disagrees with the AX tree in useful ways. PDF has aria-hidden text, inert text, and content-visibility text. AX has those missing, and AX has `Scroll line 11`, which the PDF does not. Neither has `CANVAS TOTAL 42`. Both have closed-shadow text, the typed value, and below-the-fold text.
- F3's AX tree collapses to the dialog (30 nodes, names `Lab f3` / `Are you sure?` / `OK`). The F3 tagged PDF still has the rest of the page, including `Save changes` and `Closed shadow action`. The F3 structure tree does shrink (8 nodes, 11 MCIDs).
- Every print fires `beforeprint` 1, `afterprint` 1, `mediaChange` 2. Inside `beforeprint`, `matchMedia('print').matches` is `false`.
- F1 has no hover-only text. Forcing `:hover:focus:focus-visible` on 14 controls adds nothing. A probe rule planted on a static copy does paint `HOVER MENU Alpha` (AX, DOMSnapshot, 3078 pixels). The live page's observer stays at zero. `getComputedStyle` on the live page still reads the forced `::after`. Inserting a real `<style>` is the thing that increments `mutation` (1).
- `LayerTree.getLayersForNode` does not exist. The canvas is its own layer and `makeSnapshot` throws `Layer does not produce picture`. Command logs have `drawTextBlob` and none of the fixture strings. `#glass` is not its own layer; the hit at its center is `#under`.
- A 300 ms trace in `disabled-by-default-devtools.screenshot,blink,cc` returns 18 JPEG frames (500×388) and the observer stays at zero, same as one `Page.captureScreenshot`. It is slower (median 333.8 ms including the wait, vs 29.5 ms) and about 680 KB. The canvas crop of the trace frame is not blank.
- `--dump-dom` is HTML plus scripts. `#host` is empty. `Ada Lovelace` on F3 is only the script source. Closed shadow is only the script source.
- Loop 2. A `:hover` rule baked into the copy's HTML before the force still paints `REAL HOVER MENU` (AX names, layout text, 3052 pixels) and the copy observer stays at zero. Force plus `getComputedStyle` alone is enough: median 2.1 ms, content `"REAL HOVER MENU"`, observer zero. The live page without that rule returns `none`.
- Loop 2. F3 again: AX 30 names are only `Lab f3`, `OK`, `Are you sure?`. Tagged PDF still has `Save changes` and `Closed shadow action`. Structure nodes 8, not 77. Print median 16.4 ms. The file is 29193 or 29194 bytes across five runs.
- Loop 2. After a deep `getDocument`, `getTopLayerElements` returns the backdrop and `#pop` on F1, and both the popover and the dialog (two backdrops) on F3. That list is not the AX collapse and it is not the PDF's word list. Observer stays zero. The call is empty before the deep document.
- Loop 2. With playback rate 0 and virtual time paused, the canvas reason is still the accelerated-canvas sentence and `makeSnapshot` still throws `Layer does not produce picture`. Ticks do not move during the pause. After unfreeze, `__ticks` jumped from 17 to 78840 and the observer stayed zero. The moving `#anim` command log is one `drawPaint` and no fixture strings.

## 3. Results table

Tags in this file:

- **RAN**: the file shows the full code and its exact output, or I ran my own code and show both. A row that has output but only a code fragment is **UNVERIFIED**.
- **UNVERIFIED**: no complete runnable code in the file for that row, or I did not run it. It is Grok-only.
- **HELD** / **DIDN'T HOLD** / **NOT RUN**: my own re-run on the box (section 7).
- No row is tagged SOURCE or IDEA. The file has no outside citations to resolve (checked: no URL other than local ones).

Times are milliseconds. Licence "none" means a browser or CDP surface, not a library you ship.

| # | Claim | Tag (this file) | Tier | What the page could notice | Numbers | Build's verdict |
|---|---|---|---|---|---|---|
| S0 | F1 loads: 31 light-DOM truth nodes, 8 rows, popover open, dialog closed, value Ada, page cannot see closed shadow, ticks move, no page errors | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | page | idle 120 ms after reset: all zero | ticks 13 then 15 | fixture ok |
| S1 | Tagged PDF text equals plain PDF text. Tagged adds a coarse structure tree. Text hits and misses are in §4 | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | page | each print: beforeprint 1, afterprint 1, mediaChange 2, and `matchMedia('print')` was false inside beforeprint. Same on all 5 tagged runs | CDP tagged median 18.0 min 17.1 max 19.8, n=5, 35173 bytes. Plain one call 15.5 ms, 25704 bytes. Playwright tagged median 19.6 min 19.4 max 19.8, n=5, same 35173 bytes | keep the text layer. Tags are not an AX tree |
| S1b | F3 AX collapses to the dialog. F3 tagged PDF text does not | RAN (my code, R4) · HELD for counts. Bytes differ (34,740, not 29,194) | page | beforeprint 1, afterprint 1, mediaChange 2, printMedia `[false]` | AX 30 nodes. PDF 29194 bytes, 86 words, 8 struct nodes, one call 19.4 ms | keep the disagreement |
| S2a | Forcing hover/focus on F1's own controls adds no text | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | copy | copy observer all zero. Live page, unread since `page.content()`, all zero | 14 nodes, 0 errors, one pass 35.4 ms. AX 138 before and after | F1 has no hover menu. Not a method failure |
| S2b | A planted `:hover` rule on the copy paints `HOVER MENU Alpha` only after `forcePseudoState` | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | copy | force+recapture, all 5: all zero. Load of the copy, before that loop, resize 1 and vvResize 1 | median 41.6 min 27.7 max 71.4, n=5. Pixel diff 3078 / 630000 at threshold 24 | keep, on a copy. The menu was planted |
| S2c | Same rule via CDP on the live page: observer stays zero, `getComputedStyle` sees it | UNVERIFIED (fragment) · the live bare force, content `none`, HELD (R1) | out | all zero after the sheet and after the force | one force 0.8 ms. `document.styleSheets` stayed 1 | surprise: the force is quiet. A page that reads style can still see it |
| S2d | Inserting a `<style>` on the live page is a mutation | RAN (my code, R1) · HELD | page | mutation 1, everything else 0 | one insert | do not inject through the DOM |
| S2e | JS disabled, rule baked into HTML, force still paints the menu | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | copy | no observer: init script did not run. Live page still zero from S2c's "before" | pixel diff 1758 / 630000. AX gains the menu | CDP force does not need page JS |
| S3 | Canvas is its own layer. `#glass` is not. Hit at the glass center is `#under`. Command logs have no strings | RAN (my code, R5) · HELD | out | all zero, including after `elementFromPoint` | 13 layers. Reasons call median 0.6 min 0.6 max 0.7, n=5. Snapshot of a drawing layer median 1.3 min 1.0 max 3.1, n=5. Hit grid median 154.1 min 147.0 max 159.3, n=5 | keep the canvas reason and the hit-test. Do not read text from the command log |
| S4 | Screenshot-category trace returns frames. Notice equals one screenshot. Cost does not | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | out | all zero on all 5 traces and on the screenshot | trace median 333.8 min 330.7 max 450.6, n=5, includes a 300 ms wait. 18 frames, ~680 KB, JPEG 500×388. Screenshot 29.5 ms. Canvas-crop dark pixels 475 (trace) and 1057 (screenshot) | usable, not cheaper |
| S5 | `--dump-dom` after a virtual-time budget is the light DOM plus scripts. No shadow tree, no typed value | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | out | other process. The live page was not instrumented | median 759 min 664 max 871, n=5, exit 0, 4499 bytes. F3 one run 803 ms, 4795 bytes, exit 0 | skip for state |
| S6 | pdf.js walks a role tree and the same words as pypdf | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | out | post-process, no page | median 17.0 min 12.7 max 102.8, n=5. 86 nodes, 56 content items, 73 words | keep as a shippable parser. Not a new source |
| Side | `DOM.getTopLayerElements` is `[]` until `DOM.getDocument({depth:-1, pierce:true})`, then backdrop + `#pop` | RAN (my code, R2) · HELD | out | not separately reset | deep document one call 2.5 ms | same bug as the prior session |
| L2-1 | Baked `#stage:hover #under::after { content: "REAL HOVER MENU" }` on an F1 copy. Before force: computed `none`, AX does not have the menu. After `forcePseudoState` hover: AX gains it, 3052 pixels differ | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | copy | all 5 force+recapture notices all zero. `page.content()` on the live page, before the live force, all zero | force+AX+snapshot+shot median 41.7 min 27.3 max 54.7, n=5. AX 138 then 144 | stuck line held. The rule was baked, not invented by the force |
| L2-1b | Live F1 has no such rule. Bare force: computed `none`. After an inspector sheet with the same rule, force, computed `"REAL HOVER MENU"`, AX has it, `document.styleSheets` stays 1 | UNVERIFIED (fragment) · live bare force gives `none`, HELD (R1) | out | bare force all zero. After the sheet, all zero. After the force, all zero | bare force 1.1 ms once. Sheet force 1.0 ms once. Not medians | the planning line "the live page sees the content" is true only after the rule exists |
| L2-2 | F3: AX stays collapsed. Tagged PDF text does not. Structure tree stays small | RAN (my code, R4) · HELD for counts. Bytes differ | page | each of 5 prints: beforeprint 1, afterprint 1, mediaChange 2, printMedia `[false]`. AX read itself all zero | AX median 1.6 min 1.4 max 4.6, n=5, 30 nodes, 22 ignored. Print median 16.4 min 16.3 max 30.5, n=5. Bytes 29193, 29194, 29194, 29194, 29193. 8 struct nodes, 86 words, 11 MCIDs | stuck line held. Loop 1's 29194 / 19.4 ms was one call. This loop's size wobbles by 1 byte |
| L2-3 | Deep `getDocument` then `getTopLayerElements`. F1: backdrop + `#pop`. F3: backdrop, `#pop`, backdrop, `#dlg` | RAN (my code, R2) · HELD | out | deep document all zero. The 5 top-layer calls all zero. Both pages | F1 deep 2.0 ms once, then median 0.7 min 0.6 max 0.8, n=5. F3 deep 2.2 ms once, then median 0.8 min 0.7 max 2.7, n=5. Before the deep document both lists were `[]` | stuck line held, and the "or" was too small: F3 returns the popover and the dialog. The list matches neither the PDF words nor the AX collapse |
| L2-4 | Pause animations and virtual time. Canvas layer reason stays the canvas sentence. `makeSnapshot` still throws | RAN (my code, R3) · HELD (pause held; the unfreeze jump is a different size) | out | observer all zero on all 5 frozen windows. `__ticks` did not change during a 180 ms wall wait inside the pause. After a later unfreeze, `__ticks` went 17 to 78840 and the observer was still zero | reasons+throw median 2.0 min 1.8 max 2.4, n=5. Throw text below | stuck line held. Unfreeze is quiet to the observer and loud to a page that reads `__ticks` |
| L2-5 | Force then `getComputedStyle(#under, '::after').content`. No AX, no screenshot | RAN (my code, R1) · HELD | copy | all 5 probes all zero, including after clearing the force. Cleared content is `none` | median 2.1 min 2.0 max 2.6, n=5. Content `"REAL HOVER MENU"` every time | stuck line held. Cheaper than L2-1 |
| L2-X | Extra. Command log of `#anim` while it is moving | UNVERIFIED (code is a fragment; the full scripts were not supplied). NOT RUN by me | out | all zero | one snapshot, not a median. 1 command, `drawPaint`, color `#FFCC3333`. String hits all false. Reason: active accelerated transform animation. Same reason string after `playbackRate` 0 (one look) | the "no strings" claim holds while the layer is moving. First try recorded 0 layers; the rerun is the result |

## 4. Experiments

Loop 1 experiments are unchanged and follow as they were run. Loop 2 experiments are after them.

### S0 fixture

```js
const check = await page.evaluate(() => ({
  truth: document.querySelectorAll('[data-truth]').length,
  rows: document.querySelectorAll('#vlist .row').length,
  rowText: [...document.querySelectorAll('#vlist .row')].map((n) => n.textContent),
  popoverOpen: document.getElementById('pop').matches(':popover-open'),
  dialogOpen: document.getElementById('dlg').open,
  name: document.getElementById('name').value,
  agree: document.getElementById('agree').checked,
  size: document.getElementById('size').value,
  shadowFromPage: !!document.getElementById('host').shadowRoot,
  ticks: window.__ticks,
}));
```

```json
{"truth":31,"rows":8,"rowText":["Order 1000","Order 1001","Order 1002","Order 1003","Order 1004","Order 1005","Order 1006","Order 1007"],"popoverOpen":true,"dialogOpen":false,"name":"Ada Lovelace","agree":true,"size":"Large","shadowFromPage":false,"ticks":13}
```

120 ms later `ticks` was 15. `errors` was `[]`. Idle observer all zero.

### S1 tagged PDF vs plain, vs AX

Paper A4, margins 0, `printBackground: true`, `generateDocumentOutline: false`. CDP `generateTaggedPDF` true vs false. Playwright `page.pdf({format:'A4', printBackground:true, tagged})`.

```js
await page.evaluate(() => { window.__printMedia = []; window.__resetSeen(); });
addEventListener('beforeprint', () => window.__printMedia.push(matchMedia('print').matches));
const res = await cdp.send('Page.printToPDF', {
  printBackground: true, generateTaggedPDF: true, generateDocumentOutline: false,
  paperWidth: 8.27, paperHeight: 11.7,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
  preferCSSPageSize: false, scale: 1,
});
```

Notice, identical for the 5 CDP tagged runs, the plain run, and the 5 Playwright tagged runs: beforeprint 1, afterprint 1, mediaChange 2, `printMedia: [false]`, no new globals.

| | CDP tagged | CDP plain | Playwright tagged | Playwright plain |
|---|---|---|---|---|
| bytes | 35173 | 25704 | 35173 | 25704 |
| time | median 18.0, min 17.1, max 19.8, n=5 | 15.5 (n=1) | median 19.6, min 19.4, max 19.8, n=5 | 16.2 (n=1) |
| pages | 3 | 3 | 3 | 3 |
| `/Marked` | true | null | true | null |
| struct nodes | 77 | 0 | 77 | 0 |
| `/MCID` / `BDC` / `EMC` | 56 / 56 / 56 | 0 | 56 | 0 |
| words / text length | 73 / 448 | 73 / 448 | 73 / 448 | 73 / 448 |

Roles on both tagged files: `/NonStruct` 57, `/Form` 9, `/LI` 3, `/Lbl` 3, `/Figure` 1, `/L` 1, `/Div` 1, `/P` 1, `/Document` 1. Structure nodes had no `/ActualText` and no `/Alt` (`textSamples` was `[]`). The words are in the content stream.

pdfminer boxes on the tagged file (plain file, same boxes):

| text | page | bbox |
|---|---|---|
| `Name  Ada Lovelace` | 0 | [0, 737.2, 94.5, 747.7] |
| `Closed shadow action` | 0 | [6, 721.5, 103.8, 731.5] |
| `Ghostwhite secret Clearink note` | 0 | [0, 662.9, 148.8, 673.4] |
| `Scroll line 0` | 0 | [0.7, 622.4, 55, 632.9] |
| `Save` | 0 | [6, 385.5, 28.8, 395.5] |
| `Content-visibility text, far down` | 1 | [0, 830.9, 142.4, 841.4] |
| `Bottom text far below the fold` | 2 | [0, 830.9, 136, 841.4] |

`Scroll line 11` had no box. `CANVAS TOTAL 42` had no box.

AX on the same prepared F1, `Accessibility.getFullAXTree`, median 3.6 min 3.4 max 24.0, n=5. 147 nodes, 12 ignored. Observer all zero. Names include `Closed shadow action`, `Ada Lovelace` (via the textbox), `Ghostwhite secret`, `Clearink note`, `Scroll line 0` through `Scroll line 11`, `Bottom text far below the fold`, `Save`, `Popover content `.

| needle | AX name | tagged PDF text | plain PDF text |
|---|---|---|---|
| Closed shadow action | yes | yes | yes |
| Ada Lovelace | yes | yes | yes |
| Bottom text, below the fold | yes | yes | yes |
| Content-visibility text | no | yes | yes |
| Decorative label (`aria-hidden`) | no | yes | yes |
| Inert action | no | yes | yes |
| Scroll line 11 (clipped) | yes | no | no |
| Scroll line 0 | yes | yes | yes |
| CANVAS TOTAL 42 | no | no | no |
| Hidden panel text (`display:none`) | no | no | no |
| Details body (closed `<details>`) | no | no | no |
| Are you sure? (dialog closed) | no | no | no |
| Order 1199 (not drawn) | no | no | no |
| data-truth / window.__ticks | no | no | no |

DOMSnapshot on that page: 1 document, 150 strings. `inputValue` strings were `Ada Lovelace` and `on`. `page.content()` of the same page has `<input id="name" data-truth="name">` with no `value` attribute. The snapshot string table also contains script source and hidden HTML (`CANVAS TOTAL 42`, `window.__ticks`, `Hidden panel text`, `data-truth`), so a string hit there is not a paint hit.

Catch: the tagged tree is real and it is not an accessibility tree. `/Figure` does not carry the canvas words. The useful disagreement with AX is content-visibility and aria-hidden/inert (PDF has them, AX does not) and the clipped scroll line (AX has it, PDF does not). Print is not quiet. `pdftotext -bbox` was not run. `pdftotext` is not installed. pdfminer.six produced the boxes.

### S1b F3, one tagged print

Page script had already set the value, opened the dialog, and renamed the button. No extra prepare.

AX: 30 nodes, 22 ignored. Names: `Lab f3`, `OK`, `Are you sure?`, repeated. `Save changes`, `Under the glass`, `Ada Lovelace`, and `Closed shadow action` were absent.

PDF: 29194 bytes, 19.4 ms, 3 pages, `/Marked` true, 8 struct nodes (`/Document` 1, `/NonStruct` 5, `/P` 1, `/Form` 1), 11 MCIDs, 86 words, 512 characters. Text present: `Save changes`, `Are you sure?`, `Ada Lovelace`, `Closed shadow action`, `Content-visibility text`, `Bottom text far below the fold`. Canvas words absent. Boxes: `Save changes` page 0 `[6, 348, 69.4, 358]`, `Are you sure?` page 0 `[265.1, 422.9, 330.4, 433.4]`, `Closed shadow action` page 0 `[6, 684, 103.8, 694]`, `Name  Ada Lovelace` page 0 `[0, 699.7, 94.5, 710.2]`.

Notice: beforeprint 1, afterprint 1, mediaChange 2, printMedia `[false]`.

Catch: a modal collapses `getFullAXTree`. It does not collapse `printToPDF` text. It does shrink the tag tree (8 nodes vs 77).

### S2 forcePseudoState, copy vs live

F1's CSS has no `:hover` text. The menu below was added by the probe.

Copy construction: `page.content()` (4497 bytes), scripts stripped, then the typed state written back as attributes because the serialization had dropped it. Raw snippets:

```text
<input id="name" data-truth="name">
<input type="checkbox" id="agree" data-truth="agree">
<div id="host" data-truth="host"></div>
```

`page.content()` contained `Closed shadow action` and `CANVAS TOTAL 42` only inside the script. After the strip, both were gone. Adopted sheet on the live page was `#save { background: rgb(10, 120, 60); color: rgb(255, 255, 255); }` (`styleSheets` 1, `adoptedStyleSheets` 1). That adopted sheet is not in `page.content()`. The copy got a normal `<style id="freeze">` with the same rule. Reading `page.content()` left the live observer at zero.

**S2a.** Fresh copy, no planted rule. `CSS.forcePseudoState` with `['hover','focus','focus-visible']` on `button, a, input, select, summary, [popover], #stage` (14 nodes, no protocol errors). AX count 138 before and after. Added names `[]`. DOMSnapshot did not gain `HOVER MENU Alpha`. Copy observer all zero. 35.4 ms for the force plus AX plus snapshot.

**S2b.** Same kind of copy. CDP:

```js
const sheet = await cdp.send('CSS.createStyleSheet', { frameId, force: true });
await cdp.send('CSS.addRule', {
  styleSheetId: sheet.styleSheetId,
  ruleText: '#stage:hover #under::after { content: "HOVER MENU Alpha"; color: rgb(200,0,0); }',
  location: { startLine: 0, startColumn: 0, endLine: 0, endColumn: 0 },
});
```

Before force: `getComputedStyle(#under, '::after').content` was `none`, AX did not have the menu, `document.styleSheets.length` was 2 (page style plus the freeze style). After `forcePseudoState` hover on `#stage`: content was `"HOVER MENU Alpha"`, AX had it, DOMSnapshot had it. Added AX names included `HOVER MENU Alpha` and `Under the glassHOVER MENU Alpha`. Five runs of unforce, reset, force, AX, DOMSnapshot, screenshot: median 41.6, min 27.7, max 71.4. Each of those five notices was all zero. PNG diff of forced vs unforced: 3078 pixels of 630000, both 900×700, threshold 24.

The copy's `setContent` itself, recorded before that loop, was resize 1, vvResize 1. That is the load, not the force.

A second planted sheet, `button:hover::after, summary:hover::after, a:hover::after { content: "TIP from hover sheet" }`, then force on those nodes: 22 AX names contained `TIP from hover sheet`. Observer all zero. Also synthetic. F1 does not have those tips.

**S2c.** Live page, after the copy work (live observer still all zero). Same CDP sheet and force. After the sheet: all zero. After the force: all zero. `getComputedStyle` returned `"HOVER MENU Alpha"`. `document.styleSheets.length` stayed 1, `adoptedStyleSheets` stayed 1. AX had the menu. One force call, 0.8 ms, not a median.

**S2d.** `document.head.appendChild` of a `<style>`: mutation 1, everything else 0.

**S2e.** Context `javaScriptEnabled: false`, rule baked into the HTML. `page.evaluate` for the observer threw `page.evaluate: TypeError: window.__newGlobals is not a function`. Force error was null. AX menu before false, after true. Pixel diff 1758 / 630000. Page errors `[]`.

Catch: `CSS.forcePseudoState` paints, and the observer does not see it, on the live page or the copy. The page's own `getComputedStyle` does. A DOM-inserted sheet is the noisy path. F1 did not contain a hidden menu; the positive result is a planted rule. Do the force on a copy if you do not want the live page to be able to read the computed style. The original live page stayed at zero through S2a–S2e until S2c touched it.

### S3 LayerTree vs boxes vs hit-test

```js
cdp.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers?.length) layers = e.layers; });
await cdp.send('LayerTree.enable');
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
await cdp.send('Page.captureScreenshot', { format: 'png' });
```

13 layers. Collect 205.3 ms (includes the screenshot and a 150 ms wait). Observer all zero.

| size | draws | node | reason |
|---|---|---|---|
| 0×0 | yes | none | (none) |
| 900×700 | no | `#document` | visual viewport, accelerated scroll |
| 900×700 | no | `#document` | accelerated scroll |
| 900×4963 | yes | `#document` | root scroller, accelerated scroll |
| 260×40 | yes | `CANVAS#cv2` | accelerated canvas, or display-list canvas promoted on a heuristic |
| 30×30 | yes | `DIV#anim` | active accelerated transform animation |
| 900×60 | yes | `DIV#stage` | overlaps other composited content |
| 900×162 | yes | `DIV#vlist` | overlaps other composited content |
| 900×120 | no | `SECTION#cv` | overlaps other composited content |
| 900×32 | yes | `HEADER` | overlaps other composited content |
| 900×700 | yes | `::backdrop` | overlaps other composited content |
| 192×28 | yes | `DIV#pop` | overlaps other composited content |
| 900×700 | no | none | visual viewport |

Layer offsets were all 0,0. They are layer-local, not page coordinates. DOM boxes for comparison: `#cv2` 260×40 at (0, 165), `#glass` 180×40 at (600, 72), `#under` 164×34 at (608, 75), `#pop` 184.8×21 at (526.5, 206.5), `#stage` 900×60 at (0, 62). `#dlg` threw `Protocol error (DOM.getBoxModel): Could not compute box model.` (dialog closed). `#glass` has no layer. The popover layer is 192×28 against a CSS box of 184.8×21. The root scroller layer is 4963 px tall, which is the document, not the viewport. `#cv` (content-visibility, below the fold) is a layer that does not draw.

Canvas snapshot, exact:

```text
Protocol error (LayerTree.makeSnapshot): Layer does not produce picture
```

The 0×0 layer, exact:

```text
Protocol error (LayerTree.makeSnapshot): Layer does not draw content
```

`LayerTree.compositingReasons` on the canvas layer: median 0.6, min 0.6, max 0.7, n=5. `makeSnapshot` + `releaseSnapshot` on the root-scroller layer: median 1.3, min 1.0, max 3.1, n=5.

Command log on the root scroller: 90 commands, `drawTextBlob` 23, hits `false` for `CANVAS TOTAL 42`, `Save`, `Closed shadow action`, `HOVER MENU`, `Under the glass`. A `drawTextBlob` param was `{"x":0,"y":138,"paint":{"color":"#FF000000",...}}` with no string. Stage layer: 11 commands, one `drawTextBlob`, same miss. Animation layer: one `drawPaint`, color in the prior session was the red square; this run's blob had no text. Backdrop: rects only.

`getLayersForNode`, exact:

```text
Protocol error (LayerTree.getLayersForNode): 'LayerTree.getLayersForNode' wasn't found
Protocol error (DOM.getLayersForNode): 'DOM.getLayersForNode' wasn't found
```

100-point `DOM.getNodeForLocation` grid, five times: median 154.1, min 147.0, max 159.3. Histogram of the first grid: `DIV` 32, `BODY` 24, `HEADER` 10, `LI` 9, `DIV#stage` 9, `DIV#host` 8, `BUTTON` 3, `BUTTON#under` 1, `SPAN#ghost` 1, `SPAN` 1, `DIV#pop` 1, `UL#rows` 1. No `#glass`. The grid spacing also missed the canvas. Center samples: `#glass` at (690, 92) hit `BUTTON#under`. `#under` at the same point hit `BUTTON#under`. `#cv2` at (130, 185) hit `CANVAS#cv2`. `#pop` hit `DIV#pop`. `document.elementFromPoint(690, 92)` returned the same button. That evaluate left the observer at zero. Hit-grid notice all zero.

Catch: the canvas reason is the fact DOM boxes do not carry. The click-through overlay is a hit-test fact, not a layer. Paint records do not contain the strings. Empty `getLayersForNode` is "method missing", not "no layers".

### S4 tracing, screenshot category

```js
await cdp.send('Tracing.start', {
  categories: 'disabled-by-default-devtools.screenshot,blink,cc',
  transferMode: 'ReturnAsStream',
  streamFormat: 'json',
});
await new Promise((r) => setTimeout(r, 300));
await cdp.send('Tracing.end');
```

`Tracing.end` returned `{}`. `Tracing.tracingComplete` carried `stream`, `dataLossOccurred`, `traceFormat`, `streamCompression`. No start error, no read error, no timeout.

| run | ms (includes the 300 ms wait) | bytes | events | Screenshot events | notice |
|---|---|---|---|---|---|
| 1 | 450.6 | 686504 | 1542 | 18 | all zero |
| 2 | 330.7 | 678704 | 1504 | 18 | all zero |
| 3 | 332.9 | 703518 | 1648 | 18 | all zero |
| 4 | 341.4 | 679108 | 1504 | 18 | all zero |
| 5 | 333.8 | 694476 | 1585 | 18 | all zero |

Median 333.8, min 330.7, max 450.6. Top event names were compositor tasks (`MainFrame.Draw` 52 on the first trace), not page DOM events. First `Screenshot` args keys: `expected_display_time`, `frame_sequence`, `snapshot`, `source_id`. Category `disabled-by-default-devtools.screenshot`. Snapshot magic `ffd8ffe0` (JPEG), 500×388, file 13747 bytes, SOI and EOI present.

`Page.captureScreenshot` on the same page, before the traces: 29.5 ms, PNG 900×700, observer all zero. Canvas box (0, 165, 260×40) had 1057 dark pixels of 10400 (luminance under 200).

Playwright ffmpeg on the JPEG, exact:

```text
Error opening input file /tmp/hacker/out/s5/trace-frame.jpg.
Error opening input files: Invalid data found when processing input
```

exit 183. jpeg-js decoded it. Nearest-neighbor compare onto the 900×700 shot, threshold 24: 28277 pixels differed of 630000. The trace frame is 0.556× the screenshot, and `#anim` moves, so that number is not a same-frame diff. Scaled canvas crop of the trace frame: 475 dark pixels of 3335. The ink is in the frame.

Catch: frames are real and the page notice matches a normal screenshot (both zero). The trace is not cheaper and not cleaner. Eighteen frames in 300 ms is a filmstrip, not a still.

### S5 dump-dom

```text
chrome --headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu \
  --dump-dom --virtual-time-budget=10000 --timeout=15000 \
  http://127.0.0.1:8801/f1
```

`--no-sandbox` and `--disable-dev-shm-usage` are this container, not part of the question. Five runs, all exit 0, all 4499 bytes: median 759, min 664, max 871. stderr is D-Bus (`Failed to connect to the bus: Failed to connect to socket /run/dbus/system_bus_socket: No such file or directory`), not a page error.

`#host` in every run: `<div id="host" data-truth="host"></div>`. `#name` has no `value`. Counts of strings in the raw dump vs the dump with the one `<script>` removed:

| string | F1 raw | F1 DOM only | F3 raw | F3 DOM only |
|---|---|---|---|---|
| Closed shadow action | 1 | 0 | 1 | 0 |
| Ada Lovelace | 0 | 0 | 1 | 0 |
| CANVAS TOTAL 42 | 1 | 0 | 1 | 0 |
| Hidden panel text | 1 | 1 | 1 | 1 |
| Order 1000 | 1 | 1 | 1 | 1 |
| Are you sure? | 1 | 1 | 1 | 1 |
| Save changes | 0 | 0 | 1 | 1 |
| window.__ticks | 2 | 0 | 2 | 0 |

F3 one run: 803 ms, exit 0, 4795 bytes. `<dialog id="dlg" ... open="">` is real. `Save changes` is real button text. `Ada Lovelace` is only `document.getElementById('name').value='Ada Lovelace'` inside the script. Order 1199 is absent (not drawn). Order 1000 is present (the virtual list script ran).

Same prepared F1 via Playwright, for the comparison the dump does not win: `page.content()` also lacks the value attribute and has an empty `#host`. DOMSnapshot `inputValue` is `Ada Lovelace` and `on`.

Catch: virtual time ran the page script far enough to draw eight rows and, on F3, to set the `open` attribute. It did not serialize closed shadow or input values. Stuck line failed.

### S6 pdf.js structure walk

First call threw, exact:

```text
DataCloneError: Cannot transfer object of unsupported type.
    at structuredClone (node:internal/worker/js_transferable:126:26)
    at LoopbackPort.postMessage (pdfjs-dist/legacy/build/pdf.mjs:17272:13)
    at MessageHandler.sendWithPromise (...:10641:19)
```

That call had installed a `DOMMatrix` polyfill and passed `disableWorker: true` plus `useSystemFonts: true`. Not bisected. The retry dropped all three.

```js
const data = new Uint8Array(raw.byteLength);
data.set(raw);
const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
const tree = await page.getStructTree();
const tc = await page.getTextContent();
```

pdfjs-dist 4.10.38. Five parses of the CDP tagged PDF: median 17.0, min 12.7, max 102.8. 3 pages, 86 struct nodes, 56 content items, 73 words, 457 characters. Roles: `Root` 3, `Document` 3, `NonStruct` 59, `Form` 9, `Figure` 1, `L` 1, `LI` 3, `Lbl` 3, `Div` 3, `P` 1. Presence matches pypdf, including closed shadow and Ada, excluding canvas, scroll line 11, hidden panel, and details body.

The extra nodes against pypdf's 77 are per-page `Root`/`Document` wrappers, not new roles. `/ActualText` is still absent. pdf.js does not beat pdfminer at boxes (this script did not ask it for positions) and does not beat pypdf at roles.

Licence: Apache-2.0. Shippable. It is a parser, not a capture.

### Loop 2 shared code

Runnable file: `/tmp/hacker/loop2.mjs`. It launches the same Chrome, installs the same observer, and writes `/tmp/hacker/out/loop2/result.json`. The follow-ups are `/tmp/hacker/loop2b.mjs` and `/tmp/hacker/loop2c.mjs`. Server was already up on 127.0.0.1:8801. `node loop2.mjs` printed `{"ok":true,"elapsedMs":8100}`.

The baked rule, the only HTML added on top of the loop 1 copy:

```js
const BAKED_CSS = '#stage:hover #under::after { content: "REAL HOVER MENU"; color: rgb(200,0,0); }';
const html = patchState(stripScripts(await live.page.content()))
  .replace('</head>', `<style id="baked-hover">${BAKED_CSS}</style></head>`);
```

`patchState` writes `value="Ada Lovelace"`, `checked` on `#agree`, `selected` on Large, and `<style id="freeze">#save{background:rgb(10,120,60);color:#fff}</style>`. Scripts are removed. The copy is loaded with `page.setContent`. Observer is reset after load, before the force.

### L2-1 baked hover menu

Question: does `forcePseudoState` surface a `:hover` rule that was already in the HTML, with zero observer events, and is the live page the same?

```js
await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
await page.evaluate(() => window.__resetSeen());
const t0 = performance.now();
await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
afterAx = await axPack(cdp);
afterSnap = await snapMenu(cdp);
shotOn = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
runs.push(performance.now() - t0);
notices.push(await seen(page));
```

Exact output, from `result.json` `l2_1` (five notices were the same all-zero object; one is shown):

```json
{
  "copyErrors": [],
  "sheets": { "styleSheets": 3, "baked": true },
  "before": {
    "computed": "none",
    "axCount": 138,
    "axHasMenu": false,
    "snap": { "documents": 1, "stringCount": 153, "stringTableHasMenu": false, "layoutOrValueHasMenu": true }
  },
  "after": {
    "computed": "\"REAL HOVER MENU\"",
    "axCount": 144,
    "axHasMenu": true,
    "snap": { "documents": 1, "stringCount": 157, "stringTableHasMenu": true, "layoutOrValueHasMenu": true },
    "addedNames": ["Under the glassREAL HOVER MENU", "REAL HOVER MENU", "REAL ", "HOVER MENU"]
  },
  "timeForceRecapture": { "median": 41.7, "min": 27.3, "max": 54.7, "n": 5, "samples": [27.3, 38.5, 41.7, 51.8, 54.7] },
  "notice": { "seen": { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }, "globals": [] },
  "pixelDiff": { "diffPixels": 3052, "compared": 630000, "a": [900, 700], "b": [900, 700], "thresh": 24 }
}
```

`layoutOrValueHasMenu: true` before the force is not painted text. `loop2b.mjs` split the fields. Before force, layout hits were `[]` and the only string containing the phrase was the style node's value:

```json
{
  "beforeStringHits": [{ "i": 20, "s": "#stage:hover #under::after { content: \"REAL HOVER MENU\"; color: rgb(200,0,0); }" }],
  "beforeFieldHits": { "nodeValue": ["#stage:hover #under::after { content: \"REAL HOVER MENU\"; color: rgb(200,0,0); }"], "textValue": [], "inputValue": [] },
  "beforeLayoutHits": []
}
```

After force, `loop2c.mjs` (observer was not reset, so its resize counts are the load, not the force):

```json
{ "exactCount": 1, "layout": ["REAL HOVER MENU"], "nodeValue": ["#stage:hover #under::after { content: \"REAL HOVER MENU\"; color: rgb(200,0,0); }"], "textValue": [] }
```

Live page, same script, exact `l2_1.live`:

```json
{
  "bareForceMs": 1.1,
  "bareContent": { "content": "none", "sheets": 1 },
  "bareNotice": "all zero",
  "afterSheetNotice": "all zero",
  "sheetsAfter": { "styleSheets": 1, "adopted": 1 },
  "forceMs": 1,
  "computed": "\"REAL HOVER MENU\"",
  "axHasMenu": true,
  "afterForceNotice": "all zero"
}
```

The three live notices in the file are the all-zero object with `globals: []`. The saved `result.json` has the objects.

Catch: the planning half's stuck line held for the copy (new AX names, 3052 pixels, observer zero) and for the live observer. It did not hold for "the live page sees the content" until the same rule was added through `CSS.createStyleSheet`. A bare force on F1 returns `none`. AX also splits the generated string into `REAL ` and `HOVER MENU` besides the full string. A DOMSnapshot search of `nodeValue` sees the menu before it is painted, because that is the stylesheet.

### L2-5 force plus getComputedStyle, no snapshot

Question: can the content string alone tell us the hover text exists, with the observer staying zero?

```js
await page.evaluate(() => window.__resetSeen());
const t0 = performance.now();
await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
const content = await page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
const ms = performance.now() - t0;
const notice = await seen(page);
await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
```

Exact `l2_5.time`: `{"median":2.1,"min":2,"max":2.6,"n":5,"samples":[2,2,2.1,2.3,2.6]}`.

Each of the five probes: `content` was `"REAL HOVER MENU"`, `contentCleared` was `none`, `notice` all zero, `afterClear` all zero, `globals` `[]`. Probe times were 2.6, 2, 2.3, 2, 2.1.

Catch: this is the quiet probe. It does not need AX or a screenshot. It does need the rule to already be in the copy. `getComputedStyle` runs as page JS, so the copy can see the read. The observer still does not.

### L2-2 F3 PDF versus AX

Question: does the modal leave the PDF text intact while AX stays collapsed, and how big is the structure tree?

```js
const ax = await axPack(cdp); // Accessibility.getFullAXTree, five times
await page.evaluate(() => { window.__printMedia = []; window.__resetSeen(); });
const res = await cdp.send('Page.printToPDF', {
  printBackground: true, generateTaggedPDF: true, generateDocumentOutline: false,
  paperWidth: 8.27, paperHeight: 11.7,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
  preferCSSPageSize: false, scale: 1,
});
```

Text extract: `python3 /tmp/hacker/s5/pdf_parse.py` (pypdf 7.2.0) and pdfminer `extract_text`.

Exact AX names: `["Lab f3", "OK", "Are you sure?"]`. Count 30, ignored 22. Time median 1.6, min 1.4, max 4.6, n=5. AX notice all zero.

Needles absent from AX and present in the PDF: `Save changes`, `Closed shadow action`, `Ada Lovelace`, `Under the glass`, `Decorative label`, `Content-visibility text`, `Bottom text far below the fold`, `Inert action`, `Ghostwhite secret`, `Popover content`. `Are you sure?` is in both. `CANVAS TOTAL 42` is in neither. `axNotPdf` was `{}`.

Print time: median 16.4, min 16.3, max 30.5, n=5, samples 16.3, 16.3, 16.4, 17.5, 30.5. Bytes: 29193, 29194, 29194, 29194, 29193. Every print notice was beforeprint 1, afterprint 1, mediaChange 2, printMedia `[false]`, globals `[]`.

Structure of the last file (29193 bytes), from pypdf: pages 3, `/Marked` true, struct nodes 8, roles `/Document` 1, `/NonStruct` 5, `/P` 1, `/Form` 1, `actualTextNodes` 0, words 86, text length 512, MCID 11, BDC 11, EMC 11.

pdfminer words, exact:

```text
Under the glass Popover content Pop action Composite lab New banner Name Ada Lovelace Closed shadow action Agree Large Decorative label Ghostwhite secret Clearink note Inert action More Scroll line 0 Scroll line 1 Scroll line 2 Scroll line 3 Order 1000 Order 1001 Order 1002 Order 1003 Order 1004 Order 1005 Order 1006 Edit Gamma Edit Alpha Edit Beta Save changes Are you sure? OK Content-visibility text, far down Popover content Are you sure? Bottom text far below the fold Popover content Are you sure?
```

That is 86 words. `Popover content` and `Are you sure?` repeat because those boxes are painted on more than one page. Scroll lines stop at 3. `Scroll line 11` is absent. No canvas words.

Catch: loop 1's one-call 29194 bytes and 19.4 ms is the same claim, not a contradiction. Five runs here are 16.4 ms median and the byte size is not stable (29193 or 29194). The planning stuck line held: PDF has `Save changes` and `Closed shadow action`, AX does not, structure nodes 8 against F1's 77. F1's popover, measured again in `loop2b.mjs`, does not collapse AX: 147 nodes, 12 ignored, popover name present, `Are you sure?` absent. So a top-layer popover is not the thing that collapses AX. The modal is.

### L2-3 getTopLayerElements

Question: after `DOM.getDocument({depth:-1, pierce:true})`, what does `getTopLayerElements` return, and does that match the PDF or the AX collapse?

```js
await cdp.send('DOM.enable');
const before = await cdp.send('DOM.getTopLayerElements');
await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
// then five times:
const last = await cdp.send('DOM.getTopLayerElements');
```

Exact F1: `state` popoverOpen true, dialogOpen false. `beforeIds` `[]`. Deep document 2.0 ms, notice all zero. Then median 0.7, min 0.6, max 0.8, samples 0.6, 0.6, 0.7, 0.7, 0.8. Rows:

```json
[
  { "nodeName": "::backdrop", "pseudo": "backdrop", "id": null },
  { "nodeName": "DIV", "pseudo": null, "id": "pop" }
]
```

Notice after the five calls: all zero.

Exact F3: popoverOpen true, dialogOpen true. `beforeIds` `[]`. Deep document 2.2 ms, notice all zero. Then median 0.8, min 0.7, max 2.7, samples 0.7, 0.8, 0.8, 0.9, 2.7. Rows:

```json
[
  { "nodeName": "::backdrop", "pseudo": "backdrop", "id": null },
  { "nodeName": "DIV", "pseudo": null, "id": "pop" },
  { "nodeName": "::backdrop", "pseudo": "backdrop", "id": null },
  { "nodeName": "DIALOG", "pseudo": null, "id": "dlg" }
]
```

Notice all zero. Page errors `[]` on both.

Catch: the planning question asked whether this list matches the PDF's non-collapsed text or the AX collapse. It matches neither. F3's list is four nodes (popover and dialog). AX on that page has three names and drops `Popover content`, which is still in the top-layer list. The PDF has 86 words, including page text that is not in the top layer. F1's list is the popover, and F1's AX tree stays at 147 nodes. The useful fact is the precondition: before the deep document the list is `[]` even while `:popover-open` is true. The call itself is quiet.

### L2-4 frozen canvas layer

Question: with `Animation.setPlaybackRate` 0 and virtual time paused, does the canvas reason stay, and does `makeSnapshot` still throw?

```js
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
await cdp.send('LayerTree.enable');
const reasons = await cdp.send('LayerTree.compositingReasons', { layerId: canvasLayer.layerId });
await cdp.send('LayerTree.makeSnapshot', { layerId: canvasLayer.layerId });
```

Five cycles. Each found the 260×40 canvas layer inside 13 layers. Reason, every cycle:

```text
Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic.
```

`reasonIds`: `["Canvas"]`. Snapshot error, every cycle, exact:

```text
cdpSession.send: Protocol error (LayerTree.makeSnapshot): Layer does not produce picture
```

Times for reasons plus the throw: 2.4, 2, 1.8, 1.8, 2. Median 2.0, min 1.8, max 2.4. Observer all zero each frozen window. `__ticks` at pause and after a 180 ms wall wait: (16, 16), (541, 541), (1253, 1253), (2201, 2201), (3390, 3390). The pause holds. The jumps between cycles are the unfreeze.

`loop2b.mjs` then set policy back to `advance` and playback rate to 1, waited 200 ms of wall time, and read the page:

```json
{ "ticksAtPause": 17, "afterUnfreeze": { "ticks": 78840, "seen": { "resize": 0, "vvResize": 0, "ro": 0, "mutation": 0, "focus": 0, "blur": 0, "scroll": 0, "beforeprint": 0, "afterprint": 0, "mediaChange": 0 }, "globals": [] } }
```

I do not know why the jump is 17 to 78840. The observer did not see it. A page that reads `window.__ticks` does.

Same follow-up, `#anim` while frozen, one look: still 30×30, `drawsContent` true, reason still `Has an active accelerated transform animation or transition.` Pausing did not change that string.

### L2-X animation command log while moving

First attempt inside `loop2.mjs` recorded `layerCount: 0` and `animLayerFound: false`. No throw. The listener did not see a layer tree before the freeze. That run is a miss, not a result about strings.

Rerun, `loop2b.mjs`: `LayerTree.enable`, two animation frames, 150 ms. 13 layers. `#anim` is 30×30 and draws. Reason: `Has an active accelerated transform animation or transition.`

```json
{
  "commandCount": 1,
  "methods": ["drawPaint"],
  "sample": [{ "method": "drawPaint", "params": { "paint": { "color": "#FFCC3333", "strokeWidth": 0, "strokeMiter": 4, "flags": "none", "strokeCap": "Butt", "strokeJoin": "Miter", "styleName": "Fill" } } }],
  "stringHits": { "CANVAS TOTAL 42": false, "Save": false, "Closed shadow action": false, "Under the glass": false, "Composite lab": false, "REAL HOVER": false }
}
```

Notice all zero. One run, not a median.

Catch: the moving layer still has no fixture strings. The paint is a fill, color `#FFCC3333`.

## 5. What failed

Loop 1:

- `pdftotext`, `pdfinfo`, `mutool`: not on `PATH`. Boxes are from pdfminer.six instead.
- Firefox: `libgtk-3.so.0: cannot open shared object file`. Exit 255.
- WebKit: `libgstreamer-1.0.so.0: cannot open shared object file`. Exit 127.
- `LayerTree.makeSnapshot` on `#cv2`: `Layer does not produce picture`.
- `LayerTree.makeSnapshot` on the 0×0 layer: `Layer does not draw content`.
- `LayerTree.getLayersForNode` and `DOM.getLayersForNode`: `'…' wasn't found`.
- `DOM.getBoxModel` on the closed `#dlg`: `Could not compute box model.`
- First pdf.js load: `DataCloneError: Cannot transfer object of unsupported type` inside `LoopbackPort.postMessage`.
- Playwright ffmpeg on the trace JPEG: `Invalid data found when processing input`, exit 183. jpeg-js decoded the same bytes.
- `--dump-dom` does not contain a closed shadow tree or a typed value. The stuck line failed. D-Bus noise is not a page failure; exit code was 0.
- S2a stuck line ("a hover menu that was already in F1") failed. F1 has no such menu. S2b meets it only for a rule the probe inserted.
- `chrome.automation` was not re-run. The prior session's extension got `automation: "undefined"`.
- DOMSnapshot string presence is not a visibility oracle. It contains script source.

Loop 2:

- First animation-layer collect: `{"animLayerFound": false, "layerCount": 0}`. No error string. The rerun is L2-X.
- Live bare `forcePseudoState` on F1 does not create `REAL HOVER MENU`. Exact computed style: `none`. The expectation that the unmodified live page would show that string was wrong.
- DOMSnapshot `nodeValue` contains the baked CSS rule before the force. A substring search of the whole snapshot is a false hit. Layout text before the force was empty for that phrase.
- Virtual-time `advance` after `pause` moved `window.__ticks` from 17 to 78840 in 200 ms of wall time. Not a protocol error. The observer stayed zero, so the observer is the wrong instrument for that side effect.
- `loop2c.mjs` notice was resize 1, vvResize 1 because that script did not reset after `setContent`. Not a force event. The five L2-1 notices, which did reset, were all zero.

Mine, from the re-runs:

- Two lines in my first R5 draft used a variable before it was declared. I deleted them before the first run. No result was affected.
- R3: the observer was zero during and after the unfreeze, as Build said. It is the wrong instrument for the clock jump, as Build said.

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| `Page.printToPDF` / `page.pdf({tagged:true})`, then a text extract | page | median 18–20 ms on F1. F3 loop 2 median 16.4 ms | beforeprint, afterprint, two media events. Text equals the untagged PDF. No canvas. Has aria-hidden, inert, content-visibility, shadow, typed value, below-the-fold. Misses clipped `Scroll line 11` | CDP. pypdf BSD-3-Clause or pdfjs-dist Apache-2.0 to read it. pdfminer.six is MIT |
| Same print against a modal page | page | loop 1 one call 19.4 ms. Loop 2 median 16.4 min 16.3 max 30.5 | AX collapses to 30 nodes. PDF text does not. Tag tree shrinks to 8 | same |
| `CSS.forcePseudoState` on a copy, after a sheet that only reveals on `:hover` | copy | loop 1 median 41.6 ms with AX, snapshot, and a shot. Loop 2 baked rule median 41.7 ms the same way. Force plus `getComputedStyle` only: median 2.1 ms | Observer stays zero. `getComputedStyle` sees it. F1 itself had nothing to reveal. A snapshot `nodeValue` hit can be the stylesheet | CDP |
| Do not insert the sheet with `appendChild` | page | | mutation 1 | |
| Canvas compositing reason, including while virtual time is paused | out | loop 1 median 0.6 ms. Loop 2 frozen reasons-plus-throw median 2.0 ms | distinct layer, no text, snapshot throws `Layer does not produce picture`. Unfreeze can fast-forward `__ticks` | CDP |
| `DOM.getNodeForLocation` at overlay centers | out | a point is cheap; 100 points median 154 ms | `#glass` is not a layer and is not the hit | CDP |
| `Accessibility.getFullAXTree` | out | F1 loop 1 median 3.6 ms. F3 loop 2 median 1.6 ms | misses canvas, aria-hidden, inert, display:none, content-visibility. Has the clipped scroll line. A modal collapses it. A popover does not (F1 stayed 147) | CDP |
| `DOM.getTopLayerElements` after a deep pierced document | out | median 0.7 ms (F1) and 0.8 ms (F3), plus one ~2 ms document call | empty until that document call. Returns overlays only. Not an AX stand-in and not a PDF stand-in | CDP |
| Do not use | | | | |
| Tagged roles as an AX tree | | | 57/77 are `/NonStruct`. No ActualText. F3 is 5/8 `/NonStruct` | |
| `--dump-dom` for shadow or values | out | median 759 ms | scripts and hidden HTML only | Chrome |
| LayerTree command log for strings | out | snapshot median 1.3 ms. Moving `#anim` was one `drawPaint` | blobs have coordinates and colors, or a fill. No fixture strings | CDP |
| Tracing screenshots as a still | out | median 334 ms and ~680 KB for 18 JPEGs | quiet, heavier than one screenshot, different size | CDP |
| `getLayersForNode` | | | method missing on Chrome 159 | |
| Firefox / WebKit accessibility walk | | | libraries missing, no apt | |
| DOMSnapshot substring search for a menu whose rule is in a `<style>` | | | the rule text is `nodeValue` before the force | CDP |

No GPL or AGPL library was used. Ship-safe readers used here: pdfjs-dist Apache-2.0, pdfminer.six MIT, pngjs MIT. pypdf is BSD-3-Clause, also ship-safe. jpeg-js is BSD-3-Clause.

Ethics and licence check (mine):

- All fixtures are local. No row visits a third-party site. No row targets bot protection. Nothing to leave out.
- Libraries named: pypdf BSD-3-Clause, pdfminer.six MIT, pdfjs-dist 4.10.38 Apache-2.0, pngjs 7.0.0 MIT, jpeg-js 0.4.4 BSD-3-Clause. I resolved all of them on the package indexes. The licences match. All are on the ship list. No GPL or AGPL.
- `CSS.forcePseudoState`, `Page.printToPDF`, `LayerTree` and `DOM.getTopLayerElements` are browser protocol calls, not libraries.

## 7. Cheapest to re-run

### 7a. My re-runs (all on Chrome 156.0.8078.47, Playwright 1.65.2)

| # | Build's id | What I ran | Result here | Verdict |
|---|---|---|---|---|
| R1 | C1, L2-5, S2d, L2-1b | bake a `:hover` rule into a copy, force hover, read `::after` | `"REAL HOVER MENU"`, median 2.0 ms (1.5 to 2.6, n=5). Cleared: `none`. Live bare: `none`. Observer zero on every probe. A `<style>` insert on the live page: mutation 1 | HELD |
| R2 | C2, L2-3 | top layer before and after a deep document, F1 and F3 | first call `[]` on both. F1: `::backdrop`, `DIV#pop`, median 0.6 ms. F3: `::backdrop`, `DIV#pop`, `::backdrop`, `DIALOG#dlg`, median 0.3 ms. Observer zero | HELD |
| R3 | C3, L2-4 | pause animations and virtual time, canvas layer reason, `makeSnapshot` | reason: the accelerated canvas sentence. Throw: `Layer does not produce picture`. `__ticks` 16 then 16 over 180 ms. After unfreeze 98,331. Observer zero | HELD |
| R4 | C4, L2-2, S1b | F3 AX names, then five tagged prints, pypdf and pdfminer | AX 30 nodes (22 ignored), names `Lab f3`, `OK`, `Are you sure?`. Print median 18.6 ms. Bytes 34,739 to 34,740. Each print: `beforeprint` 1, `afterprint` 1, `mediaChange` 2, `printMedia` `[false]`. PDF: 3 pages, 8 structure nodes (5 `/NonStruct`), 86 words, `Save changes` yes, `Closed shadow action` yes, `Scroll line` 0 to 3 | HELD for counts. Bytes and time differ |
| R5 | C5, S3 | canvas reason, snapshot, `getLayersForNode`, hit at the glass centre | 13 layers. Reason as above (median 1.1 ms). Snapshot throws. `getLayersForNode`: `wasn't found`. Glass centre (690, 92): `BUTTON#under`. Glass is not its own layer. Observer zero | HELD |


### R1. Force hover on a baked copy and read `::after`  (Build: C1, L2-5, S2d)

```js
// S5 C1 / L2-5: bake a :hover rule into a copy, force :hover over CDP, read ::after content. Copy observer stays zero.
import { open, stats, seen, CHROME } from './lib.mjs';
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
const live = await open('/f1');
// Build the copy the way the file describes: serialized HTML, scripts stripped, typed values written back, plus the rule.
let html = await live.page.content();
html = html.replace(/<script[\s\S]*?<\/script>/g, '');
html = html.replace('</head>', '<style>#stage:hover #under::after { content: "REAL HOVER MENU"; position:absolute; top:40px; left:0; background:#fc3; color:#000; padding:4px; }</style></head>');
const liveBare = await live.page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
await live.browser.close();
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
await ctx.addInitScript(OBSERVER);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await page.setContent(html);
await page.evaluate(() => { document.getElementById('name').value = 'Ada Lovelace'; document.getElementById('agree').checked = true; document.getElementById('size').value = 'Large'; });
await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
const doc = await cdp.send('DOM.getDocument', { depth: 1 });
const { nodeId: stageId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#stage' });
const before = await page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
const times = []; const out = [];
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__resetSeen());
  const t0 = performance.now();
  await cdp.send('CSS.forcePseudoState', { nodeId: stageId, forcedPseudoClasses: ['hover'] });
  const content = await page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
  times.push(performance.now() - t0);
  const notice = await seen(page);
  await cdp.send('CSS.forcePseudoState', { nodeId: stageId, forcedPseudoClasses: [] });
  const cleared = await page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
  out.push({ content, cleared, notice });
}
console.log(JSON.stringify({ liveBareContent: liveBare, copyBeforeForce: before, time: stats(times), contents: [...new Set(out.map(o => o.content))], cleared: [...new Set(out.map(o => o.cleared))], noticeAllZero: out.every(o => Object.values(o.notice).every(v => v === 0)), noticeFirst: out[0].notice }));
// the insert-a-style mutation (S2d)
const live2 = await open('/f1');
await live2.page.evaluate(() => { const s = document.createElement('style'); s.textContent = '#stage:hover #under::after{content:"X"}'; document.head.appendChild(s); });
console.log('style insert on live page ->', JSON.stringify(await seen(live2.page)));
await live2.browser.close(); await browser.close();
```

Output:

```text
{"liveBareContent":"none","copyBeforeForce":"none","time":{"median":2,"min":1.5,"max":2.6,"n":5},"contents":["\"REAL HOVER MENU\""],"cleared":["none"],"noticeAllZero":true,"noticeFirst":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}
style insert on live page -> {"resize":0,"vvResize":0,"ro":0,"mutation":1,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}
```

### R2. Top layer after a deep document  (Build: C2, L2-3, Side)

```js
// S5 C2 / L2-3: getTopLayerElements empty until a deep pierced getDocument; then overlays.
import { open, stats, seen } from './lib.mjs';
for (const path of ['/f1', '/f3']) {
  const { browser, page, cdp } = await open(path);
  await cdp.send('DOM.enable');
  const first = await cdp.send('DOM.getTopLayerElements');
  const t0 = performance.now();
  await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const deepMs = +(performance.now() - t0).toFixed(1);
  const names = []; const times = [];
  for (let i = 0; i < 5; i++) {
    const a = performance.now();
    const r = await cdp.send('DOM.getTopLayerElements');
    times.push(performance.now() - a);
    if (i === 0) for (const id of r.nodeIds) { const d = await cdp.send('DOM.describeNode', { nodeId: id }); names.push(d.node.nodeName + (d.node.attributes ? '#' + (d.node.attributes[d.node.attributes.indexOf('id') + 1] || '') : '')); }
  }
  console.log(path, JSON.stringify({ firstCall: first.nodeIds, deepMs, names, time: stats(times), notice: await seen(page), popoverOpen: await page.evaluate(() => document.getElementById('pop').matches(':popover-open')), dialogOpen: await page.evaluate(() => document.getElementById('dlg').open) }));
  await browser.close();
}
```

Output:

```text
/f1 {"firstCall":[],"deepMs":1.5,"names":["::backdrop#","DIV#pop"],"time":{"median":0.6,"min":0.3,"max":1.2,"n":5},"notice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"popoverOpen":true,"dialogOpen":false}
/f3 {"firstCall":[],"deepMs":3.1,"names":["::backdrop#","DIV#pop","::backdrop#","DIALOG#dlg"],"time":{"median":0.3,"min":0.3,"max":0.9,"n":5},"notice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"popoverOpen":true,"dialogOpen":true}
```

### R3. Pause animations and virtual time, then the canvas layer  (Build: C3, L2-4)

```js
// S5 C3 / L2-4: animations paused and virtual time paused; canvas layer reason; makeSnapshot throws; ticks during pause and after unfreeze.
import { open, stats, seen } from './lib.mjs';
const { browser, page, cdp } = await open('/f1');
await cdp.send('DOM.enable'); await cdp.send('Animation.enable'); await cdp.send('LayerTree.enable');
const doc = await cdp.send('DOM.getDocument', { depth: 1 });
const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#cv2' });
const { node } = await cdp.send('DOM.describeNode', { nodeId });
let layers = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers) layers = e.layers; });
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
await new Promise((r) => setTimeout(r, 150));
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
const res = []; 
const layer = layers.find((l) => l.backendNodeId === node.backendNodeId);
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  const reasons = await cdp.send('LayerTree.compositingReasons', { layerId: layer.layerId });
  let thrown = null;
  try { await cdp.send('LayerTree.makeSnapshot', { layerId: layer.layerId }); } catch (e) { thrown = String(e.message).split('\n')[0]; }
  res.push({ ms: performance.now() - t0, reason: reasons.compositingReasons.join(' | '), thrown });
}
const ticks0 = await Promise.race([page.evaluate(() => window.__ticks), new Promise((r) => setTimeout(() => r('evaluate hung'), 2000))]);
await new Promise((r) => setTimeout(r, 180));
const ticks1 = await Promise.race([page.evaluate(() => window.__ticks), new Promise((r) => setTimeout(() => r('evaluate hung'), 2000))]);
console.log(JSON.stringify({ layerFound: !!layer, layerCount: layers.length, time: stats(res.map(r => r.ms)), reasons: [...new Set(res.map(r => r.reason))], thrown: [...new Set(res.map(r => r.thrown))], ticksBeforeWait: ticks0, ticksAfterWait: ticks1, notice: await seen(page) }));
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 0 }).catch(() => {});
await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
await new Promise((r) => setTimeout(r, 200));
console.log('after unfreeze: ticks', await page.evaluate(() => window.__ticks), 'notice', JSON.stringify(await seen(page)));
await browser.close();
```

Output:

```text
{"layerFound":true,"layerCount":13,"time":{"median":1.1,"min":0.8,"max":3,"n":5},"reasons":["Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic."],"thrown":["cdpSession.send: Protocol error (LayerTree.makeSnapshot): Layer does not produce picture"],"ticksBeforeWait":16,"ticksAfterWait":16,"notice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}
after unfreeze: ticks 98331 notice {"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}
```

### R4. F3 print text versus AX names  (Build: C4, L2-2, S1b)

```js
// S5 C4 / L2-2: F3 print text versus AX names. Five prints. Notice per print.
import { open, stats, seen } from './lib.mjs';
import { writeFileSync } from 'node:fs';
const { browser, page, cdp } = await open('/f3');
await page.evaluate(() => { window.__printMedia = []; addEventListener('beforeprint', () => window.__printMedia.push(matchMedia('print').matches)); });
await page.evaluate(() => window.__resetSeen());
const axT = []; let ax;
for (let i = 0; i < 5; i++) { const t0 = performance.now(); ax = await cdp.send('Accessibility.getFullAXTree'); axT.push(performance.now() - t0); }
const axNoticed = await seen(page);
const names = [...new Set(ax.nodes.filter((n) => !n.ignored && n.name && n.name.value).map((n) => n.name.value))];
const pt = [], sizes = [], notices = [];
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => { window.__resetSeen(); window.__printMedia = []; });
  const t0 = performance.now();
  const res = await cdp.send('Page.printToPDF', { printBackground: true, generateTaggedPDF: true, generateDocumentOutline: false, paperWidth: 8.27, paperHeight: 11.7, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, preferCSSPageSize: false, scale: 1 });
  pt.push(performance.now() - t0);
  const buf = Buffer.from(res.data, 'base64'); sizes.push(buf.length);
  notices.push({ ...(await seen(page)), printMedia: await page.evaluate(() => window.__printMedia) });
  if (i === 0) writeFileSync('/tmp/s5-f3.pdf', buf);
}
console.log(JSON.stringify({ axTime: stats(axT), axNodes: ax.nodes.length, axIgnored: ax.nodes.filter((n) => n.ignored).length, axNamesUnique: names, axReadNotice: axNoticed, printTime: stats(pt), sizes, notice: notices[0], allSame: notices.every((n) => JSON.stringify(n) === JSON.stringify(notices[0])) }));
await browser.close();
```

Output:

```text
{"axTime":{"median":1.2,"min":1,"max":7.8,"n":5},"axNodes":30,"axIgnored":22,"axNamesUnique":["Lab f3","OK","Are you sure?"],"axReadNotice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0},"printTime":{"median":18.6,"min":17.5,"max":22.6,"n":5},"sizes":[34740,34739,34739,34740,34740],"notice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":1,"afterprint":1,"mediaChange":2,"printMedia":[false]},"allSame":true}
```

### R5. Canvas layer reason, snapshot throw, glass hit  (Build: C5, S3)

```js
// S5 C5 / S3: compositingReasons on the canvas layer (page not frozen), makeSnapshot throws, glass is not the hit, getLayersForNode missing.
import { open, stats, seen } from './lib.mjs';
const { browser, page, cdp } = await open('/f1');
await cdp.send('DOM.enable'); await cdp.send('LayerTree.enable');
let layers = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers) layers = e.layers; });
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
await new Promise((r) => setTimeout(r, 200));
const doc = await cdp.send('DOM.getDocument', { depth: 1 });
const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#cv2' });
const { node } = await cdp.send('DOM.describeNode', { nodeId });
const layer = layers.find((l) => l.backendNodeId === node.backendNodeId);
const t = []; let reason; 
for (let i = 0; i < 5; i++) { const a = performance.now(); reason = (await cdp.send('LayerTree.compositingReasons', { layerId: layer.layerId })).compositingReasons; t.push(performance.now() - a); }
let snap; try { await cdp.send('LayerTree.makeSnapshot', { layerId: layer.layerId }); snap = 'no throw'; } catch (e) { snap = String(e.message).split('\n')[0]; }
let gl; try { await cdp.send('LayerTree.getLayersForNode', { nodeId }); gl = 'no throw'; } catch (e) { gl = String(e.message).split('\n')[0]; }
const r = await page.evaluate(() => { const b = document.getElementById('glass').getBoundingClientRect(); return { x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2) }; });
const hit = await cdp.send('DOM.getNodeForLocation', r);
const hd = await cdp.send('DOM.describeNode', { backendNodeId: hit.backendNodeId });
const gdoc = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#glass' });
const gnode = (await cdp.send('DOM.describeNode', { nodeId: gdoc.nodeId })).node;
console.log(JSON.stringify({ layerCount: layers.length, canvasLayerFound: !!layer, reasonTime: stats(t), reason, makeSnapshot: snap, getLayersForNode: gl, glassCentre: r, hit: hd.node.nodeName + '#' + hd.node.attributes[hd.node.attributes.indexOf('id') + 1], glassIsOwnLayer: !!layers.find((l) => l.backendNodeId === gnode.backendNodeId), notice: await seen(page) }));
await browser.close();
```

Output:

```text
{"layerCount":13,"canvasLayerFound":true,"reasonTime":{"median":1.1,"min":1,"max":1.4,"n":5},"reason":["Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic."],"makeSnapshot":"cdpSession.send: Protocol error (LayerTree.makeSnapshot): Layer does not produce picture","getLayersForNode":"cdpSession.send: Protocol error (LayerTree.getLayersForNode): 'LayerTree.getLayersForNode' wasn't found","glassCentre":{"x":690,"y":92},"hit":"BUTTON#under","glassIsOwnLayer":false,"notice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}
```

Text extract used by R4 (`pdf_parse.py`, pypdf 7.2.0 and pdfminer.six 20260107, in a venv):

```python
import sys, json
from pypdf import PdfReader
from pdfminer.high_level import extract_text
p = sys.argv[1]
r = PdfReader(p)
root = r.trailer['/Root']
st = root.get('/StructTreeRoot')
roles = {}
def walk(n, d=0):
    n = n.get_object()
    if isinstance(n, dict):
        s = n.get('/S')
        if s is not None: roles[str(s)] = roles.get(str(s), 0) + 1
        k = n.get('/K')
        if k is not None: walk(k, d+1)
    elif isinstance(n, list):
        for x in n: walk(x, d+1)
if st: walk(st)
txt = extract_text(p)
print(json.dumps({'marked': str(root.get('/MarkInfo')), 'pages': len(r.pages), 'structNodes': sum(roles.values()), 'roles': roles, 'words': len(txt.split()), 'hasSaveChanges': 'Save changes' in txt, 'hasClosedShadow': 'Closed shadow action' in txt, 'scrollLines': sorted(set(__import__('re').findall(r'Scroll line (\d+)', txt)), key=int)}))
```

Output, on the first F3 PDF from R4:

```text
{"marked": "{'/Type': '/MarkInfo', '/Marked': True}", "pages": 3, "structNodes": 8, "roles": {"/Document": 1, "/NonStruct": 5, "/P": 1, "/Form": 1}, "words": 86, "hasSaveChanges": true, "hasClosedShadow": true, "scrollLines": ["0", "1", "2", "3"]}
```

Shared helper `lib.mjs`:

```js
import { chromium } from 'playwright';
import { OBSERVER } from './observer.mjs';
import { prepare } from './prepare.mjs';
export const CHROME = '/usr/bin/google-chrome';
export const ZERO = { resize:0, vvResize:0, ro:0, mutation:0, focus:0, blur:0, scroll:0, beforeprint:0, afterprint:0, mediaChange:0 };
export async function open(path, { prep = true } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(OBSERVER);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto('http://127.0.0.1:8801' + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready);
  if (prep && path === '/f1') await prepare(page);
  await page.evaluate(() => window.__resetSeen());
  return { browser, ctx, page, cdp };
}
export const stats = (a) => { const s = [...a].sort((x, y) => x - y); return { median: +s[Math.floor(s.length/2)].toFixed(1), min: +s[0].toFixed(1), max: +s.at(-1).toFixed(1), n: s.length }; };
export const seen = (page) => page.evaluate(() => ({ ...window.__seen }));
```


### 7b. Build's own cheapest list, unchanged

Re-picked across both loops. Each block is the call that produced the output under it. Server: `node /tmp/hacker/server.mjs 8801`. Chrome: `/tmp/pw-browsers/chromium-1255/chrome-linux64/chrome`. Playwright 1.65.2. Full scripts: `/tmp/hacker/loop2.mjs`, `/tmp/hacker/loop2b.mjs`.

### C1. L2-5. Force, then read `::after` content. Copy observer stays zero

Setup is the baked copy in L2-1 (scripts stripped, Ada / Agree / Large written back, plus the hover rule in a `<style>`). Then:

```js
await page.evaluate(() => window.__resetSeen());
const t0 = performance.now();
await cdp.send('CSS.forcePseudoState', { nodeId: stageId, forcedPseudoClasses: ['hover'] });
const content = await page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
const ms = +(performance.now() - t0).toFixed(1);
const notice = await page.evaluate(() => window.__seen);
await cdp.send('CSS.forcePseudoState', { nodeId: stageId, forcedPseudoClasses: [] });
const cleared = await page.evaluate(() => getComputedStyle(document.getElementById('under'), '::after').content);
```

Output of the five-run loop in `loop2.mjs`:

```json
{"time":{"median":2.1,"min":2,"max":2.6,"n":5,"samples":[2,2,2.1,2.3,2.6]},"content":"\"REAL HOVER MENU\"","contentCleared":"none","notice":{"resize":0,"vvResize":0,"ro":0,"mutation":0,"focus":0,"blur":0,"scroll":0,"beforeprint":0,"afterprint":0,"mediaChange":0}}
```

Every probe returned that content and that notice.

### C2. L2-3. Top layer after a deep document

```js
await cdp.send('DOM.enable');
console.log(await cdp.send('DOM.getTopLayerElements'));
await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
console.log(await cdp.send('DOM.getTopLayerElements'));
```

F1 output: first call `nodeIds: []`. After the deep document, describeNode of the ids was `::backdrop` then `DIV#pop`. Five calls: median 0.7, min 0.6, max 0.8. Observer all zero. Popover was open. Dialog was closed.

F3 output: first call `nodeIds: []`. After the deep document: `::backdrop`, `DIV#pop`, `::backdrop`, `DIALOG#dlg`. Five calls: median 0.8, min 0.7, max 2.7. Observer all zero. Dialog was open and the popover was still open.

### C3. L2-4. Frozen canvas snapshot still throws

```js
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
await cdp.send('LayerTree.enable');
// canvas layer is the 260×40 layer whose backendNodeId is canvas#cv2
console.log(await cdp.send('LayerTree.compositingReasons', { layerId }));
await cdp.send('LayerTree.makeSnapshot', { layerId });
```

Output, all five cycles: reason `Is an accelerated canvas, or is a display list backed canvas that was promoted to a layer based on a performance heuristic.` Throw:

```text
cdpSession.send: Protocol error (LayerTree.makeSnapshot): Layer does not produce picture
```

Times 2.4, 2, 1.8, 1.8, 2. Observer all zero. `__ticks` unchanged across a 180 ms wait inside the pause.

### C4. L2-2. F3 print text versus AX names

```js
const ax = await cdp.send('Accessibility.getFullAXTree');
const res = await cdp.send('Page.printToPDF', {
  printBackground: true, generateTaggedPDF: true, generateDocumentOutline: false,
  paperWidth: 8.27, paperHeight: 11.7,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
  preferCSSPageSize: false, scale: 1,
});
```

AX unique names: `Lab f3`, `OK`, `Are you sure?`. Count 30. Print median 16.4 ms, n=5. pdfminer text contains `Save changes` and `Closed shadow action`. pypdf struct nodes: 8. Notice of each print: beforeprint 1, afterprint 1, mediaChange 2, and `matchMedia('print')` was false inside beforeprint.

### C5. Loop 1 S3, still the cheapest layer fact

`LayerTree.compositingReasons` on the canvas layer, page not frozen: median 0.6, min 0.6, max 0.7, n=5. `makeSnapshot` throws `Layer does not produce picture`. `DOM.getNodeForLocation` at the center of `#glass` returns `#under`. `LayerTree.getLayersForNode` throws `'LayerTree.getLayersForNode' wasn't found`.

## 8. Open questions

Answered by loop 2:

- The F3 structure tree stays small (8 nodes, 11 MCIDs) while the PDF word list stays large (86 words, including `Save changes` and `Closed shadow action`). AX stays at 30 nodes and three names. That disagreement held on a second run. It was not tried on a non-modal `show()` or on a popover-only print.
- `getComputedStyle` after `forcePseudoState` is a zero-notice probe for hover-generated text. Median 2.1 ms. It returns `"REAL HOVER MENU"` only when that rule already exists. No AX and no screenshot.
- `getTopLayerElements` is stable after one deep `getDocument` (five calls, none empty, observer zero). It lists overlay elements. It does not list the PDF's extra words and it does not match the AX collapse. On F3 it lists both `#pop` and `#dlg`. On F1 it lists `#pop` while AX stays at 147.
- Freezing virtual time does not change the canvas reason or the `makeSnapshot` throw. The observer stays zero during the pause. `__ticks` does not move during the pause.
- A command log of the moving animation layer has no fixture strings. One `drawPaint`, color `#FFCC3333`.

Still open:

- Why does `Emulation.setVirtualTimePolicy` `advance` after `pause` move `window.__ticks` from 17 to 78840, and does a page clock (`performance.now`, `Date.now`) jump with it?
- Does a non-modal dialog, or a popover with no dialog, shrink the PDF structure tree the way `showModal` does?
- F3's pdfminer words include `Scroll line 0` through `Scroll line 3` only. Is that the 50 px banner changing the print clip, and does it stay at 3?
- AX split `REAL HOVER MENU` into the names `REAL ` and `HOVER MENU` as well as the whole string. Does every spaced `content:` value split that way?
- The frozen `#anim` layer still reported an active transform animation after `playbackRate` 0. One look, not five.

## 9. Cross-check (mine)

1. **Environment.** Build used Chrome for Testing 159.0.8154.6 (Playwright chromium 1255), Debian 12, 4 GB. I used full Chrome 156.0.8078.47 on Debian 13. Strings, counts and event counts matched. Times and bytes did not.
2. **PDF size.** Build: 29,193 or 29,194 bytes for the F3 tagged PDF. Mine: 34,739 or 34,740. Build also says the size wobbles by 1 byte. Mine wobbles by 1 byte too. The size itself is not a stable number across machines.
3. **Unfreeze clock jump.** 17 to 78,840 (Build) against 16 to 98,331 (mine). Same effect, different size. It depends on the wall time of the unfreeze.
4. **Fragments.** Build points to `/tmp/hacker/loop2.mjs`, `loop2b.mjs`, `loop2c.mjs`, `server.mjs` and `s5/pdf_parse.py`. None of them was supplied. So most rows are UNVERIFIED. My R1 to R5 are new code written from Build's fragments, not Build's scripts.
5. **Numbers I could not check.** The tagged PDF tables for F1 (35,173 bytes, 77 nodes, 56 MCIDs), the trace (18 frames, 680 KB), `--dump-dom` (759 ms) and pdf.js (86 nodes).
6. **Internal consistency.** The summary, the table and sections 4 and 7 agree on the numbers I read (30 nodes, 86 words, 8 nodes, 13 layers, 2.1 ms). No invented number found. The Build text says `getLayersForNode` is "missing on Chrome 159". It is also missing on 156 (R5).
7. **Firefox and WebKit.** Build's section 5 says they would not start (missing libraries). On my box both start (session 6). That is a box difference, not a result.
8. **Heavy's final.** Two lines differ from Build's loop 2 file (`r3-5-final.md`). No new result.
9. **Citations.** None to resolve. Package names and versions resolve (section 6).

## Ledger links

- Confirms M15 and G38 (a print gives `beforeprint`, `afterprint` and media changes; the PDF text includes closed-shadow, typed and below-the-fold text and not canvas text).
- Consistent with G4 (the top layer must be read each time; the backdrop is not in a snapshot) and G30 (`LayerTree` is weak: the canvas has no picture).
- Adds, Grok-only: tagged PDF structure is not an accessibility tree (57 of 77 nodes are `/NonStruct`); `forcePseudoState` is quiet for the page but not for a page that reads computed style.
- Contradicts nothing in the ledger.
- Claude's later entries (after main moved): G57 (top layer), G58 (forced pseudo-state), G62 (tagged PDF and the modal) and G63 (LayerTree dead ends) are held by my R2, R1, R4 and R5. The trace and `--dump-dom` parts of G63 were not re-run.
