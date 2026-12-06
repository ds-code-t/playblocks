**What surprised you?**

I expected the tagged PDF to be little more than the plain print plus some metadata, and that is what happened: identical 73-word text, with a coarse structure tree that is mostly `/NonStruct` and carries no canvas words or `/ActualText`. What I did not expect was the clean disagreement with the AX tree. The PDF keeps aria-hidden, inert, and content-visibility text that `getFullAXTree` drops, while the AX tree keeps the clipped `Scroll line 11` that the PDF drops. Even more useful: when F3 opens the dialog, AX collapses to 30 nodes and loses `Save changes` and the closed-shadow text; the PDF text does not collapse. That is a real, cheap signal that a modal is active without reading the AX collapse reason.

I expected `CSS.forcePseudoState` to be at least a little noisy. It is not. On both the live page and the copy the observer stays at zero after the force; only a later `getComputedStyle` call (or an AX/DOMSnapshot) sees the planted `::after`. Inserting a real `<style>` via `appendChild` is the thing that fires a mutation. That makes the force a quieter probe than most style changes.

I expected LayerTree to be coarse and it is, but the concrete failure modes are useful: the canvas is its own accelerated layer, yet `makeSnapshot` throws “Layer does not produce picture”, and the command log’s `drawTextBlob` entries contain coordinates and colors but never the fixture strings. `#glass` is not a layer; the hit at its center is `#under`. The tracing screenshot category also surprised me by producing 18 quiet JPEG frames with the same zero notice as one `Page.captureScreenshot`, just slower and larger.

`--dump-dom` failing to serialize closed shadow or typed values was expected; the PDF modal disagreement and the completely silent force were not.

**What would you push further?**

1. The quiet forcePseudoState path. Because the observer never sees it, a second loop can plant several `:hover` / `:focus` rules on a copy (or even the live page if we accept the `getComputedStyle` leak) and measure exactly which newly painted nodes appear, then drop the sheet. That is a cheap way to expand the “reachable” set without real pointer events.

2. The PDF-versus-AX disagreement under a modal, and the structure tree size. F3 already shows the text layer stays full while AX collapses and the tag tree shrinks. Worth measuring the structure-node count and the exact text that survives on a few more modal/popover states, and checking whether `DOM.getTopLayerElements` (which only returned data after a deep `getDocument`) lines up with the PDF or the AX collapse.

3. Odd/creative thread: treat the force + `getComputedStyle` pair as a silent probe for “does this element have a hover style that produces new text or a new box”. Run it on a copy that also has a real `:hover` menu baked in (small fixture variant), and compare the pixel or AX delta to a normal hit-test. Also try one short LayerTree command-log dump on the animation layer while it is moving, just to confirm the “no strings” claim holds under animation.

**What should a second Build loop run?**

```
BUILD LOOP 2

Re-tests and extensions of the cheapest useful claims from loop 1. Same environment, same observer, same F1 prepare (Ada / Agree / Large) unless noted. Median of 5, min, max. Report exact error text on any throw.

1. Quiet forcePseudoState on a copy that already contains a real hover menu (re-test of S2b, plus a planted menu that exists before force)
   Question: Does forcePseudoState surface a pre-existing :hover rule’s content with zero observer events, and is the AX/DOMSnapshot delta the same as on the live page?
   Fixture: F1 copy (scripts stripped, typed values restored) plus one extra <style> baked into the HTML that has #stage:hover #under::after { content: "REAL HOVER MENU"; }.
   Method: Load copy, reset observer. Record AX + DOMSnapshot + screenshot. CSS.forcePseudoState hover on #stage. Re-record. Diff. Also call getComputedStyle on the live original page after a parallel force and confirm it sees the content while observer stays zero.
   Measure: time for force+recapture (5 runs), new AX names, pixel diff at threshold 24, observer counts.
   Stuck: new text appears in AX and pixels, copy observer all zero, live observer all zero. Failed: mutation >0 or no new text.
   Tier: copy (and one live force). Licence: none.

2. PDF text vs AX collapse on F3, plus structure-node count (re-test of S1b)
   Question: Confirm the modal leaves PDF text intact while collapsing AX and shrinking the tag tree, and count the exact surviving words.
   Fixture: F3 (dialog open, button renamed).
   Method: Accessibility.getFullAXTree. Then Page.printToPDF generateTaggedPDF:true. Extract text with pdfminer or pdf.js. Count structure nodes. Compare names present in PDF but absent in AX.
   Measure: AX node count, PDF word list, structure-node count, print events (5 runs for the print).
   Stuck: PDF contains “Save changes” and “Closed shadow action”, AX does not, structure nodes << F1’s 77. Failed: PDF also collapses or AX stays full.
   Tier: page. Licence: pdfminer.six MIT or pdfjs-dist Apache-2.0.

3. DOM.getTopLayerElements after deep getDocument (side note from loop 1, cheap)
   Question: After DOM.getDocument({depth:-1, pierce:true}), does getTopLayerElements reliably return the backdrop and open popover/dialog, and does that list match the PDF’s non-collapsed text or the AX collapse?
   Fixture: F1 (popover open) and F3 (dialog open).
   Method: Deep getDocument, then DOM.getTopLayerElements. Record node ids/names. Compare to AX root and to PDF text presence.
   Measure: time (5 runs), returned elements, whether the call itself changes observer counts.
   Stuck: returns backdrop + #pop (or #dlg) and observer stays zero. Failed: empty array even after deep document, or mutation.
   Tier: out. Licence: none.

4. LayerTree compositing reason on the canvas while the page is frozen (extension of S3)
   Question: With animations paused (Animation.setPlaybackRate 0 then virtual time paused), does the canvas layer reason stay “accelerated canvas” and does makeSnapshot still throw?
   Fixture: F1, freeze sequence first.
   Method: Freeze, LayerTree.enable, wait for layerTreeDidChange, call compositingReasons on the canvas layer, attempt makeSnapshot, release. Unfreeze.
   Measure: reason string, exact throw text, time (5 runs), observer during freeze.
   Stuck: reason still mentions canvas, throw is still “does not produce picture”, observer zero. Failed: different throw or layer disappears.
   Tier: out. Licence: none.

5. Creative: forcePseudoState + getComputedStyle as a silent “has-hover-text” probe without any snapshot
   Question: Can we detect the presence of a hover-generated text node by forcing then reading getComputedStyle(::after).content, with the observer remaining zero the whole time?
   Fixture: the copy from experiment 1.
   Method: forcePseudoState, then page.evaluate getComputedStyle on the ::after. Reset force. Repeat 5 times. Never take AX or screenshot.
   Measure: time per probe (5 runs), content string returned, observer counts.
   Stuck: content is the expected string and observer all zero. Failed: mutation or empty content.
   Tier: copy (or out if done via CDP only). Licence: none.
```

**Your final version of the session file.**

```markdown
# docs/research/grok-round3-hacker.md
loop 1 — 2026-12-05

## 1. Title, date, environment

Date: 2026-12-05 (America/Phoenix). Runs finished 2026-12-06 00:07–00:12 UTC. Local fixtures only. Nothing pushed. No PlayBlocks imports.

| Item | Value |
|---|---|
| OS | Debian 12 (bookworm), Linux 6.12.8+, x86_64, glibc 2.36 |
| Browser | Google Chrome for Testing 159.0.8154.6 at `/tmp/pw-browsers/chromium-1255/chrome-linux64/chrome`, headless |
| UA the page saw | Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36 |
| Playwright | 1.65.2 |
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

## 2. Summary

- Tagged and plain PDFs have the same text (73 words, 448 characters). Tagged adds `/MarkInfo /Marked`, 77 structure nodes (57 of them `/NonStruct`), one `/Figure` with no alt text, and 56 `/MCID` markers. Playwright `tagged:true` and CDP `generateTaggedPDF:true` wrote the same 35173 bytes.
- That text disagrees with the AX tree in useful ways. PDF has aria-hidden text, inert text, and content-visibility text. AX has those missing, and AX has `Scroll line 11`, which the PDF does not. Neither has `CANVAS TOTAL 42`. Both have closed-shadow text, the typed value, and below-the-fold text.
- F3's AX tree collapses to the dialog (30 nodes, names `Lab f3` / `Are you sure?` / `OK`). The F3 tagged PDF still has the rest of the page, including `Save changes` and `Closed shadow action`. The F3 structure tree does shrink (8 nodes, 11 MCIDs).
- Every print fires `beforeprint` 1, `afterprint` 1, `mediaChange` 2. Inside `beforeprint`, `matchMedia('print').matches` is `false`.
- F1 has no hover-only text. Forcing `:hover:focus:focus-visible` on 14 controls adds nothing. A probe rule planted on a static copy does paint `HOVER MENU Alpha` (AX, DOMSnapshot, 3078 pixels). The live page's observer stays at zero. `getComputedStyle` on the live page still reads the forced `::after`. Inserting a real `<style>` is the thing that increments `mutation` (1).
- `LayerTree.getLayersForNode` does not exist. The canvas is its own layer and `makeSnapshot` throws `Layer does not produce picture`. Command logs have `drawTextBlob` and none of the fixture strings. `#glass` is not its own layer; the hit at its center is `#under`.
- A 300 ms trace in `disabled-by-default-devtools.screenshot,blink,cc` returns 18 JPEG frames (500×388) and the observer stays at zero, same as one `Page.captureScreenshot`. It is slower (median 333.8 ms including the wait, vs 29.5 ms) and about 680 KB. The canvas crop of the trace frame is not blank.
- `--dump-dom` is HTML plus scripts. `#host` is empty. `Ada Lovelace` on F3 is only the script source. Closed shadow is only the script source.

## 3. Results table

Times are milliseconds. Licence "none" means a browser or CDP surface, not a library you ship.

| # | Claim | Tag | Tier | What the page could notice | Numbers | Verdict |
|---|---|---|---|---|---|---|
| S0 | F1 loads: 31 light-DOM truth nodes, 8 rows, popover open, dialog closed, value Ada, page cannot see closed shadow, ticks move, no page errors | RAN | page | idle 120 ms after reset: all zero | ticks 13 then 15 | fixture ok |
| S1 | Tagged PDF text equals plain PDF text. Tagged adds a coarse structure tree. Text hits and misses are in §4 | RAN | page | each print: beforeprint 1, afterprint 1, mediaChange 2, and `matchMedia('print')` was false inside beforeprint. Same on all 5 tagged runs | CDP tagged median 18.0 min 17.1 max 19.8, n=5, 35173 bytes. Plain one call 15.5 ms, 25704 bytes. Playwright tagged median 19.6 min 19.4 max 19.8, n=5, same 35173 bytes | keep the text layer. Tags are not an AX tree |
| S1b | F3 AX collapses to the dialog. F3 tagged PDF text does not | RAN | page | beforeprint 1, afterprint 1, mediaChange 2, printMedia `[false]` | AX 30 nodes. PDF 29194 bytes, 86 words, 8 struct nodes, one call 19.4 ms | keep the disagreement |
| S2a | Forcing hover/focus on F1's own controls adds no text | RAN | copy | copy observer all zero. Live page, unread since `page.content()`, all zero | 14 nodes, 0 errors, one pass 35.4 ms. AX 138 before and after | F1 has no hover menu. Not a method failure |
| S2b | A planted `:hover` rule on the copy paints `HOVER MENU Alpha` only after `forcePseudoState` | RAN | copy | force+recapture, all 5: all zero. Load of the copy, before that loop, resize 1 and vvResize 1 | median 41.6 min 27.7 max 71.4, n=5. Pixel diff 3078 / 630000 at threshold 24 | keep, on a copy. The menu was planted |
| S2c | Same rule via CDP on the live page: observer stays zero, `getComputedStyle` sees it | RAN | out | all zero after the sheet and after the force | one force 0.8 ms. `document.styleSheets` stayed 1 | surprise: the force is quiet. A page that reads style can still see it |
| S2d | Inserting a `<style>` on the live page is a mutation | RAN | page | mutation 1, everything else 0 | one insert | do not inject through the DOM |
| S2e | JS disabled, rule baked into HTML, force still paints the menu | RAN | copy | no observer: init script did not run. Live page still zero from S2c's "before" | pixel diff 1758 / 630000. AX gains the menu | CDP force does not need page JS |
| S3 | Canvas is its own layer. `#glass` is not. Hit at the glass center is `#under`. Command logs have no strings | RAN | out | all zero, including after `elementFromPoint` | 13 layers. Reasons call median 0.6 min 0.6 max 0.7, n=5. Snapshot of a drawing layer median 1.3 min 1.0 max 3.1, n=5. Hit grid median 154.1 min 147.0 max 159.3, n=5 | keep the canvas reason and the hit-test. Do not read text from the command log |
| S4 | Screenshot-category trace returns frames. Notice equals one screenshot. Cost does not | RAN | out | all zero on all 5 traces and on the screenshot | trace median 333.8 min 330.7 max 450.6, n=5, includes a 300 ms wait. 18 frames, ~680 KB, JPEG 500×388. Screenshot 29.5 ms. Canvas-crop dark pixels 475 (trace) and 1057 (screenshot) | usable, not cheaper |
| S5 | `--dump-dom` after a virtual-time budget is the light DOM plus scripts. No shadow tree, no typed value | RAN | out | other process. The live page was not instrumented | median 759 min 664 max 871, n=5, exit 0, 4499 bytes. F3 one run 803 ms, 4795 bytes, exit 0 | skip for state |
| S6 | pdf.js walks a role tree and the same words as pypdf | RAN | out | post-process, no page | median 17.0 min 12.7 max 102.8, n=5. 86 nodes, 56 content items, 73 words | keep as a shippable parser. Not a new source |
| Side | `DOM.getTopLayerElements` is `[]` until `DOM.getDocument({depth:-1, pierce:true})`, then backdrop + `#pop` | RAN | out | not separately reset | deep document one call 2.5 ms | same bug as the prior session |

## 4. Experiments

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

Catch: the tagged tree is real and it is not an accessibility tree. `/Figure` does not carry the canvas words. The useful disagreement with AX is content-visibility and aria-hidden/inert (PDF has them, AX does not) and the clipped scroll line (AX has it, PDF does not). Print is not quiet.
`pdftotext -bbox` was not run. `pdftotext` is not installed. pdfminer.six produced the boxes.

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
`Tracing.end` returned `{}`. `Tracing.tracingComplete` carried `stream` (`dataLossOccurred`, `traceFormat`, `streamCompression`). No start error, no read error, no timeout.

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

The extra nodes against pypdf's 77 are per-page `RootDocument` wrappers, not new roles. `/ActualText` is still absent. pdf.js does not beat pdfminer at boxes (this script did not ask it for positions) and does not beat pypdf at roles.

Licence: Apache-2.0. Shippable. It is a parser, not a capture.

## 5. What failed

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

## 6. Worth keeping

| Item | Tier | Cost | Catch | Licence |
|---|---|---|---|---|
| `Page.printToPDF` / `page.pdf({tagged:true})`, then a text extract | page | median 18–20 ms | beforeprint, afterprint, two media events. Text equals the untagged PDF. No canvas. Has aria-hidden, inert, content-visibility, shadow, typed value, below-the-fold. Misses clipped `Scroll line 11` | CDP. pypdf BSD-3-Clause or pdfjs-dist Apache-2.0 to read it |
| Same print against a modal page | page | one call 19.4 ms | AX collapses. PDF text does not. Tag tree shrinks | same |
| `CSS.forcePseudoState` on a copy, after a sheet that only reveals on `:hover` | copy | median 42 ms including AX, snapshot, and a shot. Force alone on the live page was 0.8 ms once | Observer stays zero. `getComputedStyle` sees it. F1 itself had nothing to reveal | CDP |
| Do not insert the sheet with `appendChild` | page | | mutation 1 | |
| Canvas compositing reason | out | median 0.6 ms | distinct layer, no text, snapshot throws | CDP |
| `DOM.getNodeForLocation` at overlay centers | out | a point is cheap; 100 points median 154 ms | `#glass` is not a layer and is not the hit | CDP |
| `Accessibility.getFullAXTree` | out | median 3.6 ms | misses canvas, aria-hidden, inert, display:none, content-visibility. Has the clipped scroll line. Modal collapses it | CDP |
| Do not use | | | | |
| Tagged roles as an AX tree | | | 57/77 are `/NonStruct`. No ActualText | |
| `--dump-dom` for shadow or values | out | median 759 ms | scripts and hidden HTML only | Chrome |
| LayerTree command log for strings | out | snapshot median 1.3 ms | blobs have coordinates and colors | CDP |
| Tracing screenshots as a still | out | median 334 ms and ~680 KB for 18 JPEGs | quiet, heavier than one screenshot, different size | CDP |
| `getLayersForNode` | | | method missing on Chrome 159 | |
| Firefox / WebKit accessibility walk | | | libraries missing, no apt | |

No GPL or AGPL library was used.

## 7. Cheapest to re-run

Server: `node /tmp/hacker/server.mjs 8801`. Then one node process with Playwright 1.65.2 and the Chrome path above. Prepare F1 the same way (fill Ada, check Agree, select Large) and reset the observer before the print.

### R1. Tagged text equals plain text, and both disagree with AX

Print once with `generateTaggedPDF: true` and once with `false`, A4, background on, margins 0. Extract text. The words match. `Closed shadow action`, `Ada Lovelace`, and `Content-visibility text, far down` are in both. `CANVAS TOTAL 42` and `Scroll line 11` are in neither. `getFullAXTree` on the same page has `Scroll line 11` and does not have `Decorative label` or `Content-visibility text`. One print's observer is beforeprint 1, afterprint 1, mediaChange 2, and `matchMedia('print')` is false inside beforeprint.

### R2. Planted hover is quiet

Save `page.content()`, strip scripts, load it in a second page. Add `#stage:hover #under::after { content: "HOVER MENU Alpha"; color: rgb(200,0,0); }` with `CSS.createStyleSheet` / `CSS.addRule`. AX does not have the menu. `CSS.forcePseudoState` hover on `#stage`. AX has the menu. The copy observer stays at zero if you reset it after `setContent`. The first page, if you never touch it again, stays at zero. `getComputedStyle(under, '::after').content` on a page you do touch returns `"HOVER MENU Alpha"`.

### R3. Canvas layer throws, glass is not a layer
`LayerTree.enable`, wait for `layerTreeDidChange`. The 260×40 layer's reason mentions an accelerated canvas. `LayerTree.makeSnapshot` on it throws `Layer does not produce picture`. `DOM.getNodeForLocation` at the center of `#glass` returns `#under`. `LayerTree.getLayersForNode` throws `'LayerTree.getLayersForNode' wasn't found`.

## 8. Open questions

- Does the structure-tree size (or the set of surviving PDF words) stay a reliable modal detector across more dialog/popover combinations?
- Can a pure getComputedStyle read after forcePseudoState be used as a zero-notice probe for hover-generated text without ever taking an AX tree or screenshot?
- After a deep DOM.getDocument, is DOM.getTopLayerElements stable, and does its list line up with the PDF text that survives a modal?
- On a frozen page, does the canvas layer reason or the makeSnapshot throw change?
- (IDEA) Would a short command-log dump while the animation layer is moving still contain no fixture strings?
```