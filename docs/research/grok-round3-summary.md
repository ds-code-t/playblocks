# Round 3 experiments in isolation (Grok): summary

Status: final delivery from Grok Bot for round 3. The owner ended the composite snapshot research on 2026-12-05 at 7:46 PM MST (America/Phoenix, UTC-7) and handed the findings to Claude. Nothing here is a plan to run more. Sessions 7, 8, 10 and 12 are raw and unchecked. Session 11 is checked but not re-run.

Last updated: 2026-12-05, 8:30 PM MST.

## How to read this

- **Checked** means: Build's report was cross-checked (no code means UNVERIFIED; invented numbers and citations flagged) and the cheapest five results were re-run on the box (full Chrome 156.0.8078.47, Playwright 1.65.2; Firefox 159.0 and WebKit 27.2 for session 6 and one check in session 9). Each re-run is HELD or DIDN'T HOLD.
- **Raw** means: Grok's text, copied as written and trimmed of chat clutter. Everything in it is Grok-only (UNVERIFIED). I read the summaries only. Nothing was re-run.
- Build ran on a 2-core, 4 GB box with the headless shell (Chrome 156 or 159). The re-runs used a different machine and the full Chrome build. A difference can come from either.

## Session status

| # | Session | Status | Re-runs | File |
|---|---|---|---|---|
| 1 | probabilist | Checked. No code for the statistics, so none re-run | 5 behaviour checks of mine: 5 HELD | [grok-round3-probabilist.md](grok-round3-probabilist.md) |
| 2 | geometer | Checked | 5 HELD, 1 DIDN'T HOLD (the paint-predictor numbers), plus 1 bonus HELD | [grok-round3-geometer.md](grok-round3-geometer.md) |
| 3 | lazy-engineer | Checked | 4 HELD, 1 DIDN'T HOLD as written (`display:none` at 10k rows; HELD at 50k and 100k) | [grok-round3-lazy-engineer.md](grok-round3-lazy-engineer.md) |
| 4 | compositor | Checked | 5 HELD, 1 DIDN'T HOLD (the two-step freeze hangs the second screenshot on Chrome 156) | [grok-round3-compositor.md](grok-round3-compositor.md) |
| 5 | hacker | Checked | 5 HELD (counts and strings; byte sizes and timings differ) | [grok-round3-hacker.md](grok-round3-hacker.md) |
| 6 | cross-browser | Checked, on all three browsers | 5 HELD (Firefox inert figure 1.78 against 2.21) | [grok-round3-cross-browser.md](grok-round3-cross-browser.md) |
| 7 | desktop | Raw, unchecked (Claude read it: G66) | none | [r3-7-build-full.md](grok-round3-raw/r3-7-build-full.md) |
| 8 | wildcard | Raw, unchecked (Claude read it: G67) | none | [r3-8-build-full.md](grok-round3-raw/r3-8-build-full.md) |
| 9 | prober | Checked | 4 HELD, 1 DIDN'T HOLD (Build's box could not start Firefox and WebKit; mine can) | [grok-round3-prober.md](grok-round3-prober.md) |
| 10 | lens-maker | Raw, unchecked (Claude read it: G61, G69) | none | [r3-10-build-full.md](grok-round3-raw/r3-10-build-full.md) |
| 11 | framework-whisperer | Checked, NOT re-run (stopped by the owner). Package versions and licences checked | 0 of 5 (all NOT RUN) | [grok-round3-framework-whisperer.md](grok-round3-framework-whisperer.md) |
| 12 | chaos-engineer | Raw, unchecked (Claude read it: G71) | none | [r3-12-build-full.md](grok-round3-raw/r3-12-build-full.md) |

The older raw files for sessions 5 to 12 (Heavy's ideas, Build's first and second passes, Heavy's finals) are in [grok-round3-raw/](grok-round3-raw/README.md).

Totals for the checked sessions (1 to 6 and 9): 37 re-runs, counting each session's cheapest five and the bonus ones. 33 HELD. 4 DIDN'T HOLD (S2 predictor numbers, S3 at 10k rows, S4 freeze pair, S9 launch claim). None contradicted a ledger entry outright. Session 11 has none.

## Top 10 findings

Held means I re-ran it and it held. Grok-only means no re-run, or no code.

| # | Finding | Status | Where |
|---|---|---|---|
| 1 | Print-to-PDF is the only capture call the page can see (`beforeprint`, `afterprint`, two media changes). It also gives every rendered word: closed shadows, typed values, below-the-fold text, white-on-white. Not canvas ink. About 16 to 25 ms | Held (S1, S3, S5) | grok-round3-hacker.md |
| 2 | Under a modal the accessibility tree collapses (F1 147 nodes to 30; named nodes 89 to 6) while the PDF text stays complete. The gap is a modal detector | Held (S1, S5) | probabilist, hacker |
| 3 | `CSS.forcePseudoState` is quiet to the page and costs about 2 ms per element, against about 66 ms for a real hover. It reveals hover-only text only when a `:hover` rule exists. Reading `getComputedStyle(...)::after` after the force is 2 ms. Inserting a `<style>` is a mutation | Held (S5, S9) | hacker, prober |
| 4 | Hit tests need integer CSS pixels in document space (also at scale 2). Two modes (default and ignore pointer-events) find click-through glass. A modal backdrop is a third thing: both modes return it, and the snapshot does not contain it | Held (S2, S5) | geometer, hacker |
| 5 | Screenshot calls write to the page. Playwright's default hides the caret (2 to 4 mutations). WebKit always adds then removes `<style>body {}</style>`, on every path tried; `animations: 'disabled'` adds 4 more. Chrome's `caret: 'initial'` and DevTools' screenshot write nothing | Held (S4, S6) | compositor, cross-browser |
| 6 | The freeze allows one screenshot. Animations at rate 0 plus paused virtual time: the first shot returns and the second never does. Unfreezing fast-forwards page timers (a tick count jumps from 16 to 98,331) | Held (S4, S5) | compositor, hacker |
| 7 | Raw Firefox BiDi `locateNodes` reads a closed shadow root from outside the page, with no mutation and no getter hit, but only with both `maxDomDepth` and `includeShadowTree: "all"`. About 2 ms. Playwright's own API cannot | Held (S6) | cross-browser |
| 8 | A static copy of F1 differs from the live page by about 3% on Chromium, Firefox and WebKit. Pasting the known closed button drops it to 0.02%. The gap is the closed shadow. A modal page copies badly (about 90% differ) because the backdrop is not in the HTML | Held for F1 (S6) | cross-browser |
| 9 | Finding clickable controls: `isClickable` is false for all 9 F1 buttons (it reflects listeners). A real pointer click costs about 33 ms. An in-page `click()` of 1,000 buttons costs about 5 ms and changes nothing unless the control really toggles state. A state search needs a blur before each action or it misses controls | Held (S9) | prober |
| 10 | The accessibility tree already names MUI, Material and Shoelace widgets. Framework internals beat it in 2 of 9 widgets, and dev builds name components while production builds mostly do not | Grok-only (S11, not re-run) | framework-whisperer |

## Confirms and contradicts (ledger ids)

Confirms:

- **M15, G38**: print gives words and print events. Held again (S5 R4).
- **G4**: the top layer must be read each time; `getTopLayerElements` is empty until a deep `getDocument` (S5 R2).
- **G30**: `LayerTree` is weak. The canvas layer has no picture (`Layer does not produce picture`), `getLayersForNode` does not exist, and the glass is not a layer (S5 R3, R5).
- **M36**: forced hover about 2 ms each against real about 66 ms. S9 R4 gives 2.1 against 66.7. Session 8 (unverified) gives 1.8.
- **M27**: `isClickable` follows listeners. S9 R1 gives 0 of 9 buttons, true for the summary.
- **M18, M21, G10**: Firefox and WebKit leave out closed roots through the public API (S6 row 5; not re-run, consistent). The F1 copy gap that follows from it did hold in all three browsers (S6 R2).
- **G45 to G55** (Claude's entries for sessions 1, 2 and 4): nothing in sessions 5, 6, 9 contradicts them.
- **M4**: HAR replay reloads the page but loses clicks. S9's loop 2 replays from a HAR with the server stopped.

Qualifies:

- **G10** says `outside` is not possible on Firefox and WebKit through Playwright's public API. That stays true. Claude's G56 and M51 already add the raw BiDi path on Firefox, and my S6 R1 holds it. WebKit has none.
- **M36 and G68** give 2 and 3.4 ms. Three measurements (1.8 in session 8, 2.1 mine, 3.4 in session 9) put it at 1.8 to 3.4 ms per element. The ratio to real hover is 20 to 37 times.
- **M49, G52**: WebKit has no zero-write screenshot path in the set tried (S6 R4). Claude's M49 fix (`caret: 'initial'`) is a Chromium fix only. See G59 above for the 2 against 6 difference.

Contradicts: nothing in the ledger.

## Claude's integration (G56 to G71, M51 to M57) against my checked results

Claude had already read the raw answers for sessions 5 to 12 and re-ran some of them (M51 to M57). This table says which of those Grok-only entries my re-runs now also hold. Nothing contradicts.

| Ledger | What it says | My re-run | Result |
|---|---|---|---|
| G56 (M51) | Firefox raw BiDi reads a closed root with both flags | S6 R1, Firefox 159 | Held again. 467 bytes, text present, 2.2 ms median, 0 mutations. Either flag alone: nothing. Open roots need both too (445 bytes) |
| G57 (M52) | `getTopLayerElements` empty until the document is pulled | S5 R2 | Held. First call `[]` on F1 and F3 after `DOM.enable`. After a deep `getDocument`: F1 backdrop and `#pop`; F3 backdrop, `#pop`, backdrop, `#dlg` |
| G58 (M53) | forced pseudo-state is quiet to observers; computed style sees it | S5 R1 | Held. Observer zero on 5 of 5. Content `"REAL HOVER MENU"` in 2.0 ms. A `<style>` insert is 1 mutation |
| G59 (M54) | WebKit screenshots always write a style pair | S6 R4 | Held for the pair (2 mutations). One difference: S6 shows `caret: 'initial'` alone gives 2 and `animations: 'disabled'` alone gives 6. Claude's M54 gives 6 for the default call. S6 never tested the default (caret hide). So the extra 4 `style` edits on the inputs come from `animations: 'disabled'`, and maybe from the default caret hide. Open |
| G60 (M55, M27) | `isClickable` reflects listeners | S9 R1 | Held on F1: false for all 9 buttons, true for the summary |
| G62 | tagged PDF text equals plain; structure tree coarse; AX collapses under a modal, PDF does not | S5 R4 | Held for F3: AX 30 nodes with 3 names; PDF 86 words, 8 structure nodes (5 `/NonStruct`). The F1 tagged against plain tables were not re-run |
| G63 | trace, dump-dom, LayerTree dead ends | S5 R5 | Part held: canvas layer has no picture, `getLayersForNode` does not exist, glass has no layer. The trace and dump-dom were not re-run |
| G64 | `contentScript: true` realm; 40×40 grid agrees 99.9% | S6 R3 | Part held: the hit grid agrees 1,598 to 1,600 of 1,600 on all three browsers, 1,600 of 1,600 with a modal. The realm checks (rows 1 to 3) were not re-run |
| G65 | static copy about 3% off; 0.02% with the button; modal about 90% | S6 R2 | Held for F1 in all three browsers (2.94, 2.48, 3.22%; 0.022, 0.023, 0.022%). The F3 figure was not re-run |
| G68 (M35, M36) | click channels disagree; blur needed; forced hover 3.4 against 66.7 ms; 1,000 clicks 5 ms | S9 R1, R3, R4, R5 | Part held: forced hover 2.1 ms against 66.7 (so 3.4 was the high end; session 8 says 1.8); in-page 1,000 clicks 5.5 ms; BFS 4 and 11 states; sweep flags `#agree` and the summary. The click-channel table and the keyboard rows were not re-run |
| G66, G67, G69, G71 | sessions 7, 8, 10, 12 | none | Still Grok-only. Raw reports are in `grok-round3-raw/` |
| G70 | frameworks | none | Still Grok-only. Session 11 is checked for packages and licences only |

## New rows not yet in the ledger

Claude assigns the ids. Checked unless marked.

| Proposed | Row | Tier | Status |
|---|---|---|---|
| N1 | Under a modal: AX tree 147 to 30 nodes, PDF structure tree 77 to 8 nodes, PDF word list unchanged (86 words on F3) (S5) | out | Held for F3 |
| N2 | `LayerTree.compositingReasons` names the canvas layer in about 1 ms; the glass has no layer; the hit at the glass centre is the button under it (S5) | out | Held |
| N3 | A 40×40 hit grid costs 14 to 17 ms with the modal closed and 3 to 16 ms open, on Chromium, Firefox and WebKit (S6) | iso | Held |
| N4 | Forced hover costs 1.8 to 3.4 ms per element in three measurements against 66.7 for a real hover. The real figure is almost all wait time (S9, S8 unverified) | copy | Held |
| N5 | A BFS with a blur before each action finds 4 states on F1 and 11 on the extra page in 3,899 and 9,116 ms. Without the blur it misses `#confirm` (S9) | copy | Held for the clean run; the no-blur run not re-run |
| N6 | An unfreeze after virtual time is paused fast-forwards page timers (tick count 16 to 98,331 here) and the observer sees nothing (S5) | out | Held |
| N7 | Playwright's bundled Firefox 159 and WebKit 27.2 both run headless on Debian 13 once WebKit's missing shared libraries are in a local folder. Build's box could not start either (S6, S9) | n/a | Held (a box fact) |
| N8 | All 19 packages and licences in session 11 resolve on npm and are MIT, BSD-3-Clause or Apache-2.0 (S11) | n/a | Checked |
| N9 | Session 10 visited two public pages (the Playwright TodoMVC demo and the Shoelace docs), no logins, nothing aimed at bot protection (S10) | n/a | Raw |

## Merged cost table

Medians in milliseconds, from my box (Chrome 156.0.8078.47, 8 vCPU) unless the last column says Build or Raw. "Held" rows were re-run.

| Operation | Cost | Tier | Source |
|---|---|---|---|
| DOMSnapshot, small page | 2.4 | out | S1 R2 |
| Full accessibility tree, small page | 1.2 to 7 | out | S1 R2, S5 R4 |
| `LayerTree.compositingReasons` | 1.1 | out | S5 R5 |
| `getTopLayerElements` (after a 1.5 to 3 ms deep document call) | 0.3 to 0.6 | out | S5 R2 |
| Force hover then `getComputedStyle` | 2.0 | copy | S5 R1 |
| Force hover, per element (100 hosts) | 2.1 | copy | S9 R4 |
| Real hover, per element | 66.7 | copy | S9 R4 |
| Raw Firefox BiDi closed-shadow read | 2.2 | out | S6 R1 |
| 40×40 hit grid, Chromium / Firefox / WebKit | 16.5 / 14.4 / 14.1 | iso | S6 R3 |
| In-page `click()` of 1,000 buttons | 5.5 | copy | S9 R1 |
| Playwright pointer click, per control | about 33 | copy | S9 (Build, not re-run) |
| Fresh context per click | 110 to 180 | copy | S9 (Build, not re-run) |
| Print to PDF, F1 or F3 | 16 to 25 | page | S1, S5 |
| Viewport screenshot at scale 1, 2, 3 | 32, 80, 138 | out | S4 R4 |
| Full-page screenshot, 900×4963 | 120 | page | S4 R1b |
| WebKit viewport screenshot (quiet / full page) | 22 to 26 / 133 | page | S6 R4 |
| Tesseract on a viewport / canvas clip (command line) | 337 / 149 | out | S1 R2 |
| Static copy build and pixel diff | 190 (Chromium), 350 (Firefox), 276 (WebKit) | copy | S6 R2 |
| BFS over F1 (4 states) / extra page (11 states) | 3,899 / 9,116 | copy | S9 R5 |
| First partial AX call at 10k rows | 198 to 299 | out | S3 |
| Full AX tree at 50k rows | 15,500 (Build only; killed the next call) | out | S3 (Build) |
| Cost-ordered evidence stopping at 90% | 3.1 sources of 6 | iso | S1 (Grok-only) |
| Framework lens (React walk, Vue walk) | 2.5 to 3 | page | S11 (Grok-only) |
| Session 7: GTK `GetItems` | 0.1 to 1.2 per node; Chrome 0.10 per node | out | Raw, unchecked |
| Session 8: 40 px lattice of 828 hit tests | 559 | out | Raw, unchecked |
| Session 12: `waitForFunction` with `{timeout}` as the 2nd argument | waits 30,000 | n/a | Raw, unchecked |

## Claims in the raw sessions (unverified)

Read from the summaries of Build's full reports. Treat all of it as Grok-only.

- **S7 desktop.** The AT-SPI tree of a GTK window: `GetItems` 6 nodes against a 12-node walk; a GTK modal grows the tree and Chrome's HTML dialog shrinks it. Chrome joins AT-SPI only with `IsEnabled` set before launch and `--force-renderer-accessibility`. `xwd -id` does not read through a cover. Tesseract reads canvas ink (about 969 ms).
- **S8 wildcard.** The REST body has 200 orders while the string table and layout text have 8. Rate 0 stops `#anim` bounds but timers run; virtual time stops timers. A 50 px vertical shift aligns F3 to F1 (6.1% differ) with the dialog closed. `#save` backend node id is 47 across the dialog and 108 after reload. The PDF text layer has 7 of the 200 orders. Clean BFS: 4 and 11 states (matches S9).
- **S10 lens maker.** `isMobile: true` with no viewport meta lays out at 980 px. Touch emulation turns on `hover: none` and `pointer: coarse` at once. `Page.setFontSizes` and `setEmulatedOSTextScale` return success and change nothing. `--blink-settings=minimumFontSize=24` works. Forced colours changed 0 characters of text on TodoMVC and Shoelace. A full-page shot keeps forced colours. S10 also visited two public demo pages (the Playwright TodoMVC demo and the Shoelace docs), with no logins and nothing aimed at bot protection.
- **S12 chaos engineer.** F1 does not check `r.ok`: a 500 with a JSON array still draws 8 rows. `page.clock.install` does not freeze timers or CSS; `pauseAt` freezes `__ticks` and `Date.now` but not the CSS animation. A `{timeout}` second argument to `waitForFunction` is not a timeout.

Where these overlap a checked session they agree: S8's clean BFS (4 and 11 states), S8's hover force (1.8 ms per element), S7's AX and snapshot reads, S12's `pauseAt` (consistent with S5's virtual-time pause).

## Open questions

1. Why does rate 0 plus paused virtual time hang the second screenshot on Chrome 156 and 159 (S4), and is there a pair of calls that allows two shots?
2. Does an unfreeze always fast-forward page timers, and does `performance.now` or `Date.now` jump with it (S5)?
3. Can a getter on the closed tree itself, not on `Element.prototype`, see Firefox's `script.callFunction` read (S6)? Does `sharedId` survive a reload?
4. Is there any WebKit screenshot path that writes nothing, outside Playwright's pipe (S6)?
5. Does a popover-only or non-modal `show()` shrink the PDF structure tree the way `showModal` does (S5)?
6. The F1 copy gap is the closed button. What fills the F3 backdrop gap without running script in the copy (S6)?
7. Statistics (S1): Build's 97-row table was never supplied, so no Brier score or accuracy was re-run. Rebuilding it needs a labelled corpus.
8. The predictor from snapshot boxes and paint order reached 66% here, not 90% (S2). Which rules matter besides the spacer, inert skipping and overflow clipping?
9. Do the framework lenses (S11) survive on a real production app? Nothing was re-run.
10. Sessions 7, 8, 10 and 12 have never been cross-checked. The cheapest re-runs would be S7's AT-SPI read, S8's lattice and S12's `pauseAt`.

## Known limits

- Build and the re-runs used different machines and Chrome builds (headless shell 156 or 159 against full Chrome 156). I note each place a number differs.
- Heavy's finals add no results beyond Build's. Where they differ (S2's lost punctuation, S4's stale file, S9's missing script) the session file says so.
- No third-party bot protection was targeted in any session I read. Sessions 5 and 9 use local fixtures only.
- I installed nothing system-wide. For WebKit I unpacked Debian library packages into a folder next to the browser, and ran `apt-get update` once.
